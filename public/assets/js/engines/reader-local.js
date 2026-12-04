/* -------------------------------------------------------------------------
   Format readers on the main thread: the fallback used only when the parse
   worker cannot be created. reader.js is the entry point the rest of the
   suite imports.
     .docx  → Mammoth  → HTML → shared blocks
     .xlsx  → SheetJS  → workbooks / rows
     .pptx  → jszip + XML → slide outlines
   ---------------------------------------------------------------------- */

import { fail } from "./util.js";
import { parseBlocks } from "./blocks.js";

/* ---------------------------------------------------------------- docx --- */
export async function docxToHtml(file) {
  const buffer = await file.arrayBuffer();
  const options = {};
  if (window.mammoth && window.mammoth.images && window.mammoth.images.dataUri) {
    options.images = window.mammoth.images.dataUri;
  }
  let result;
  try {
    result = await window.mammoth.convertToHtml({ arrayBuffer: buffer }, options);
  } catch (err) {
    fail("That Word document could not be read.", err && err.message ? err.message : "");
  }
  if (!result || !result.value) fail("That Word document contained no readable content.");
  return result.value;
}

export async function docxToBlocks(file) {
  const html = await docxToHtml(file);
  const blocks = parseBlocks(html);
  if (!blocks.length) fail("That Word document contained no readable content.");
  return blocks;
}

/* --------------------------------------------------------------- xlsx --- */
export async function readWorkbook(file) {
  let wb;
  try {
    wb = window.XLSX.read(new Uint8Array(await file.arrayBuffer()), {
      type: "array",
      cellFormula: true,
      cellNF: false,
      cellStyles: false,
      cellDates: false
    });
  } catch (err) {
    fail("That spreadsheet could not be opened.", err && err.message ? err.message : "");
  }
  if (!wb || !wb.SheetNames.length) fail("That workbook contains no worksheets.");
  return wb;
}

/* Rows as display strings (what the user sees in Excel). */
export function sheetRows(wb, sheetName) {
  const ws = wb.Sheets[sheetName];
  if (!ws || !ws["!ref"]) return [];
  const XLSX = window.XLSX;
  /* Same contract as the worker path: blank rows stay, because they are the
     boundary between two tables, and every row is padded to the sheet width
     so the grid does not collapse to ragged rows. */
  const rows = XLSX.utils.sheet_to_json(ws, {
    header: 1,
    raw: false,
    defval: "",
    blankrows: true
  });
  const range = XLSX.utils.decode_range(ws["!ref"]);
  const columns = rows.reduce((n, row) => Math.max(n, row.length), Math.max(0, range.e.c - range.s.c + 1));
  const grid = rows.map((row) => {
    const out = row.slice(0, columns);
    while (out.length < columns) out.push("");
    return out;
  });
  const blank = (row) => row.every((cell) => String(cell == null ? "" : cell).trim() === "");
  while (grid.length && blank(grid[grid.length - 1])) grid.pop();
  return grid;
}

/* Rows as real cell values, used when the numbers matter downstream. */
export function sheetValues(wb, sheetName) {
  const ws = wb.Sheets[sheetName];
  if (!ws || !ws["!ref"]) return [];
  return window.XLSX.utils.sheet_to_json(ws, {
    header: 1,
    raw: true,
    defval: "",
    blankrows: false
  });
}

/* -------------------------------------------------------------- pptx --- */
const XML_NS = {
  a: "http://schemas.openxmlformats.org/drawingml/2006/main",
  p: "http://schemas.openxmlformats.org/presentationml/2006/main",
  r: "http://schemas.openxmlformats.org/package/2006/relationships"
};

function parseXml(text, what) {
  const doc = new DOMParser().parseFromString(text, "application/xml");
  if (!doc || doc.getElementsByTagName("parsererror").length) {
    fail(`The ${what} inside this presentation could not be parsed.`);
  }
  return doc;
}

const els = (root, ns, local) => Array.from(root.getElementsByTagNameNS(ns, local));
const first = (root, ns, local) => els(root, ns, local)[0] || null;

function textOf(node) {
  if (!node) return "";
  return els(node, XML_NS.a, "t")
    .map((t) => t.textContent)
    .join("")
    .replace(/\s+/g, " ")
    .trim();
}

function paragraphsOf(txBody) {
  const out = [];
  if (!txBody) return out;
  for (const p of els(txBody, XML_NS.a, "p")) {
    const pPr = first(p, XML_NS.a, "pPr");
    const level = pPr && pPr.getAttribute("lvl") ? Number(pPr.getAttribute("lvl")) : 0;
    const text = textOf(p);
    if (text) out.push({ level: level || 0, text });
  }
  return out;
}

function shapeInfo(sp) {
  const ph = first(sp, XML_NS.p, "ph");
  const type = ph ? ph.getAttribute("type") || "body" : null;
  const txBody = first(sp, XML_NS.p, "txBody");
  return { phType: type, paragraphs: paragraphsOf(txBody), text: textOf(txBody) };
}

/* gridSpan and rowSpan on a cell, with an hMerge filler per covered column and
   a vMerge filler per covered row. Horizontal fillers take no width, vertical
   fillers keep their column but draw nothing. */
function tablesOf(node) {
  return els(node, XML_NS.a, "tbl").map((tbl) =>
    els(tbl, XML_NS.a, "tr").map((tr) =>
      els(tr, XML_NS.a, "tc").map((tc) => {
        const span = Number(tc.getAttribute("gridSpan")) || 1;
        const rows = Number(tc.getAttribute("rowSpan")) || 1;
        if (tc.getAttribute("hMerge") === "1") return { text: "", colspan: 0, covered: true };
        if (tc.getAttribute("vMerge") === "1") return { text: "", colspan: span, covered: true };
        if (span > 1 || rows > 1) return { text: textOf(tc), colspan: span, rowspan: rows, covered: false };
        return textOf(tc);
      })
    )
  );
}

async function relTargets(zip, relsPath) {
  const file = zip.file(relsPath);
  if (!file) return {};
  const doc = parseXml(await file.async("string"), "relationship map");
  const map = {};
  for (const rel of Array.from(doc.getElementsByTagName("Relationship"))) {
    map[rel.getAttribute("Id")] = rel.getAttribute("Target");
  }
  return map;
}

async function slideOrder(zip) {
  try {
    const pres = parseXml(await zip.file("ppt/presentation.xml").async("string"), "presentation");
    const rels = await relTargets(zip, "ppt/_rels/presentation.xml.rels");
    const ids = els(pres, XML_NS.p, "sldId");
    const order = [];
    ids.forEach((el, i) => {
      const target = rels[el.getAttribute("r:id")];
      if (target) order.push("ppt/" + target.replace(/^\.\//, "").replace(/\.\.\//g, ""));
    });
    if (order.length) return order;
  } catch (_) {
    /* fall through to the filename order below */
  }
  return Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/.test(name))
    .sort((a, b) => Number(/slide(\d+)/.exec(a)[1]) - Number(/slide(\d+)/.exec(b)[1]));
}

async function notesFor(zip, slidePath) {
  try {
    const rels = await relTargets(zip, slidePath.replace(/slides\//, "slides/_rels/") + ".rels");
    const target = Object.values(rels).find((t) => /notesSlide\d+\.xml$/.test(t));
    if (!target) return "";
    const base = slidePath.replace(/slides\/[^/]+$/, "");
    const path = (base + target).replace(/ppt\/\.\.\//g, "ppt/").replace(/[^/]+\/\.\.\//g, "");
    const file = zip.file(path) || zip.file(path.replace(/ppt\//, "ppt/"));
    if (!file) return "";
    const doc = parseXml(await file.async("string"), "speaker notes");
    /* the slide-image placeholder carries no notes; the body placeholder does */
    for (const sp of Array.from(doc.getElementsByTagNameNS(XML_NS.p, "sp"))) {
      const info = shapeInfo(sp);
      if (info.phType && info.phType !== "sldImg" && info.phType !== "sldNum" && info.text) {
        return info.text;
      }
    }
  } catch (_) {
    /* notes are optional */
  }
  return "";
}

export async function pptxToSlides(file) {
  let zip;
  try {
    zip = await window.JSZip.loadAsync(await file.arrayBuffer());
  } catch (err) {
    fail("That presentation could not be unpacked.", err && err.message ? err.message : "");
  }
  if (!zip.file("ppt/presentation.xml")) {
    fail("That file is not a modern .pptx presentation.", "Export legacy .ppt as .pptx first.");
  }

  const order = await slideOrder(zip);
  if (!order.length) fail("That presentation contains no slides.");

  const slides = [];
  for (let i = 0; i < order.length; i++) {
    const path = order[i];
    const entry = zip.file(path);
    if (!entry) continue;
    const doc = parseXml(await entry.async("string"), "slide");
    const spTree = first(doc, XML_NS.p, "spTree");
    if (!spTree) continue;

    const slide = { index: i + 1, title: "", paragraphs: [], tables: [], notes: "" };

    for (const child of Array.from(spTree.children)) {
      const local = child.localName;
      if (local === "sp") {
        const info = shapeInfo(child);
        if (!info.paragraphs.length && !info.text) continue;
        if ((info.phType === "title" || info.phType === "ctrTitle") && !slide.title) {
          slide.title = info.text;
        } else if (!slide.title && !slide.paragraphs.length && !slide.tables.length && !info.paragraphs.some((p) => p.level > 0)) {
          /* first plain text frame doubles as the title when none is tagged */
          slide.title = info.text;
        } else {
          slide.paragraphs.push(...info.paragraphs);
        }
      } else if (local === "graphicFrame" || local === "pic") {
        /* Cells stay a grid; flattening them here is what made every Word
           export arrive as "a · b · c" text rows. */
        const tables = tablesOf(child);
        if (tables.length) {
          tables.forEach((rows) => slide.tables.push(rows));
        }
      }
    }

    if (!slide.title && slide.paragraphs.length) {
      slide.title = slide.paragraphs.shift().text;
    }
    slide.notes = await notesFor(zip, path);
    slides.push(slide);
  }

  if (!slides.length) fail("That presentation contains no readable text.");
  return slides;
}
