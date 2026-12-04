/* -------------------------------------------------------------------------
   Document "blocks": the common intermediate representation.
   Word files (via Mammoth) become blocks; blocks are then written out as
   .docx (docx lib), slides (PptxGenJS), tables (SheetJS) or typeset PDF
   pages (jsPDF). Keeping one representation keeps the conversion matrix
   small and consistent.
   ---------------------------------------------------------------------- */

import { cellAlignment, cellOf, tableColumnShares, TABLE_GEOMETRY, twipsFromMm } from "./util.js";

const HEADING_TAGS = { H1: 1, H2: 2, H3: 3, H4: 4, H5: 5, H6: 6 };

/* One type system for the whole document: body text, headings and table cells
   all name the same family, so Word never falls back to its theme fonts. */
const DOC_FONT = "Arial";
const MONO_FONT = "Consolas";
const CODE_SIZE = 20;      /* half points, so 10 pt: a code block keeps its size */
const BODY_SIZE = 22;      /* half points, so 11 pt */
/* Word works in half points and twips, the table geometry in points and
   millimetres: these convert it instead of restating its numbers. The line rule
   is exact so the pitch cannot drift with the font, and 8.5 pt of leading on
   8.5 pt text leaves room above the glyphs, so no Word cell clips them. */
const TABLE_SIZE = Math.round(TABLE_GEOMETRY.size * 2);
const TABLE_PAD_X = twipsFromMm(TABLE_GEOMETRY.padX);
const TABLE_PAD_Y = twipsFromMm(TABLE_GEOMETRY.padY);
const TABLE_LINE = twipsFromMm(TABLE_GEOMETRY.size * TABLE_GEOMETRY.leading);
const HEADING_SIZES = [32, 28, 26, 24, 22, 22];
const INK = "1A1A1A";

/* With no styles block Word takes body text from the theme, which is how one
   document ended up mixing Calibri, Cambria and Times. This names a single
   family for body, headings and table cells, with explicit half point sizes. */
function documentStyles() {
  const heading = {};
  HEADING_SIZES.forEach((size, index) => {
    heading[`heading${index + 1}`] = {
      run: { font: DOC_FONT, size, bold: true, color: INK },
      paragraph: { spacing: { before: 260, after: 120, line: 276 } }
    };
  });
  return {
    default: {
      document: {
        run: { font: DOC_FONT, size: BODY_SIZE, color: INK },
        paragraph: { spacing: { after: 140, line: 276 } }
      },
      ...heading
    },
    paragraphStyles: [
      {
        id: "TableText",
        name: "Table Text",
        basedOn: "Normal",
        next: "TableText",
        quickFormat: true,
        /* the cell paragraph states its own spacing, so it is not repeated here */
        run: { font: DOC_FONT, size: TABLE_SIZE, color: INK }
      }
    ]
  };
}

function runAttrs(node, state) {
  const tag = node.tagName;
  return {
    bold: state.bold || tag === "B" || tag === "STRONG",
    italic: state.italic || tag === "I" || tag === "EM",
    underline: state.underline || tag === "U",
    strike: state.strike || tag === "S" || tag === "STRIKE" || tag === "DEL",
    mono: state.mono || tag === "CODE" || tag === "PRE"
  };
}

function sameRun(a, b) {
  return (
    a.bold === b.bold && a.italic === b.italic && a.underline === b.underline &&
    a.strike === b.strike && a.mono === b.mono
  );
}

/* Inline text runs of a DOM subtree, preserving emphasis. */
export function inlineRuns(node, state = {}) {
  const runs = [];
  const push = (run) => {
    const prev = runs[runs.length - 1];
    if (prev && sameRun(prev, run)) prev.text += run.text;
    else runs.push(run);
  };

  for (const child of node.childNodes) {
    if (child.nodeType === Node.TEXT_NODE) {
      /* Only line breaks collapse: runs of spaces, and the spaces around a
         number, a phone number or a URL, have to survive into the document. */
      const text = child.nodeValue.replace(/[\r\n\t]+/g, " ");
      if (text) push({ text, ...state, bold: !!state.bold, italic: !!state.italic, underline: !!state.underline, strike: !!state.strike, mono: !!state.mono });
    } else if (child.nodeType === Node.ELEMENT_NODE) {
      const tag = child.tagName;
      if (tag === "BR") {
        push({ text: "\n", ...state });
      } else if (tag === "IMG") {
        /* images are attached by the caller when it is the only child */
      } else {
        inlineRuns(child, runAttrs(child, state)).forEach(push);
      }
    }
  }
  return runs;
}

export const runsText = (runs) => runs.map((r) => r.text).join("");

/* Word puts one paragraph per cell in the HTML, so a cell with two paragraphs
   used to weld both sentences together. A line break keeps them apart. */
const BLOCK_TAGS = new Set(["P", "DIV", "LI", "UL", "OL", "H1", "H2", "H3", "H4", "H5", "H6", "SECTION", "PRE"]);

function cellRuns(cell) {
  const parts = [];
  Array.from(cell.children).forEach((child) => {
    if (!BLOCK_TAGS.has(child.tagName)) return;
    const runs = inlineRuns(child);
    if (!runsText(runs).trim()) return;
    if (parts.length) parts.push({ text: "\n" });
    runs.forEach((run) => parts.push(run));
  });
  return parts.length ? parts : inlineRuns(cell);
}

export function parseBlocks(html) {
  const doc = new DOMParser().parseFromString(html || "", "text/html");
  const blocks = [];

  const listDepth = (el) => {
    let depth = 0;
    for (let p = el.parentElement; p; p = p.parentElement) {
      if (p.tagName === "UL" || p.tagName === "OL") depth++;
    }
    return Math.max(0, depth - 1);
  };

  const walkList = (listEl, ordered) => {
    for (const li of listEl.children) {
      if (li.tagName !== "LI") continue;
      for (const child of li.children.length ? Array.from(li.children) : [li]) {
        if (child.tagName === "UL" || child.tagName === "OL") {
          walkList(child, child.tagName === "OL");
          continue;
        }
        const runs = inlineRuns(child);
        if (!runsText(runs).trim()) continue;
        blocks.push({ type: "list-item", ordered, level: listDepth(li), runs });
      }
      if (!li.children.length) {
        const runs = inlineRuns(li);
        if (runsText(runs).trim()) blocks.push({ type: "list-item", ordered, level: listDepth(li), runs });
      }
    }
  };

  for (const el of Array.from(doc.body.children)) {
    const tag = el.tagName;
    if (HEADING_TAGS[tag]) {
      const runs = inlineRuns(el);
      if (runsText(runs).trim()) blocks.push({ type: "heading", level: HEADING_TAGS[tag], runs });
    } else if (tag === "P") {
      const img = el.querySelectorAll("img");
      const text = inlineRuns(el);
      if (img.length && !runsText(text).trim()) {
        img.forEach((i) => blocks.push({ type: "image", src: i.getAttribute("src"), alt: i.getAttribute("alt") || "" }));
      } else if (runsText(text).trim()) {
        blocks.push({ type: "paragraph", runs: text });
      }
    } else if (tag === "UL" || tag === "OL") {
      walkList(el, tag === "OL");
    } else if (tag === "TABLE") {
      const rows = Array.from(el.rows).map((tr) =>
        Array.from(tr.cells).map((cell) => cellRuns(cell))
      );
      if (rows.length) blocks.push({ type: "table", rows });
    } else if (tag === "HR") {
      blocks.push({ type: "rule" });
    } else if (tag === "PRE") {
      blocks.push({ type: "code", runs: inlineRuns(el) });
    } else if (tag === "IMG") {
      blocks.push({ type: "image", src: el.getAttribute("src"), alt: el.getAttribute("alt") || "" });
    } else if (tag === "DIV" || tag === "SECTION") {
      const runs = inlineRuns(el);
      if (runsText(runs).trim()) blocks.push({ type: "paragraph", runs });
    }
  }
  return blocks;
}

/* ------------------------------------------------------------- docx output */
/* Every run states its own family, and its size when the caller knows it, so a
   run never inherits a stray theme font from Word. */
function makeRuns(runs, opts = {}) {
  const out = [];
  const size = opts.size;
  (runs || []).forEach((r) => {
    const pieces = String(r.text == null ? "" : r.text).split("\n");
    pieces.forEach((piece, index) => {
      out.push(
        new docx.TextRun({
          text: piece,
          /* Only emit emphasis when it is asked for. Writing bold: false makes
             the run spell out w:b val="false", which overrode the bold that
             every heading style supplies. */
          bold: r.bold ? true : undefined,
          italics: r.italic ? true : undefined,
          underline: r.underline ? {} : undefined,
          strike: r.strike ? true : undefined,
          font: r.mono ? MONO_FONT : opts.font || DOC_FONT,
          size: size || undefined
        })
      );
      if (index < pieces.length - 1) out.push(new docx.TextRun({ break: 1, font: DOC_FONT }));
    });
  });
  return out;
}

/* Read from the global at call time, not at import time: this module is
   imported by the reader before the engines finish loading. */
function headingLevel(level) {
  const headings = [
    docx.HeadingLevel.HEADING_1,
    docx.HeadingLevel.HEADING_2,
    docx.HeadingLevel.HEADING_3,
    docx.HeadingLevel.HEADING_4,
    docx.HeadingLevel.HEADING_5,
    docx.HeadingLevel.HEADING_6
  ];
  return headings[Math.min(level, 6) - 1];
}

async function imageRun(src, maxWidth = 560) {
  const match = /^data:image\/(png|jpeg|jpg|gif);base64,(.+)$/.exec(src || "");
  if (!match) return null;
  const bytes = Uint8Array.from(atob(match[2]), (c) => c.charCodeAt(0));
  const dims = await new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => resolve(null);
    img.src = src;
  });
  if (!dims || !dims.w) return null;
  const scale = Math.min(1, maxWidth / dims.w);
  return new docx.ImageRun({
    type: match[1] === "jpeg" ? "jpg" : match[1],
    data: bytes,
    transformation: { width: Math.round(dims.w * scale), height: Math.round(dims.h * scale) }
  });
}

/* A block cell keeps its runs, so bold and italic inside a table cell survive.
   Merged cells carry colspan and rowspan; a vMerge filler is continued by the
   cell above it and an hMerge filler takes no column at all. */
const runsFor = (cell) => {
  if (Array.isArray(cell)) return cell;
  if (cell && Array.isArray(cell.runs)) return cell.runs;
  return [{ text: cellOf(cell).text }];
};

/* One table block becomes one w:tbl with an explicit grid: a fixed layout, a
   declared width per column, every row padded to the same number of grid slots,
   and the header row marked instead of guessed from its content. */
function docxTable(block) {
  const rows = (block.rows || [])
    .filter((row) => Array.isArray(row))
    .map((row) => row.map((cell) => ({ ...cellOf(cell), runs: runsFor(cell) })));
  if (!rows.length) return null;
  const columns = Math.max(1, ...rows.map((row) => row.reduce((total, cell) => total + cell.colspan, 0)));
  const hasContent = rows.some((cells) => cells.some((cell) => cell.text.trim()));
  if (!hasContent) return null;

  /* Which columns a vertical merge holds in each row, and whether that merge
     began in the header row, so a continued cell is shaded like the cell it
     follows. The rowspan is counted down here rather than handed to the
     document library as rowSpan: the library inserts its continuation cells at
     the column index it derives from the row above, which lands beside this
     row's own cells and leaves four cells in a three column row. */
  const shadedFromAbove = rows.map(() => new Array(columns).fill(false));
  const open = new Array(columns).fill(0);
  const origin = new Array(columns).fill(-1);
  rows.forEach((cells, r) => {
    const held = open.map((count) => count > 0);
    /* a column held open by a merge that began in the first row keeps that
       row's shading for the whole span */
    for (let c = 0; c < columns; c += 1) shadedFromAbove[r][c] = held[c] && origin[c] === 0;
    let slot = 0;
    cells.forEach((cell) => {
      if (cell.colspan === 0) return;
      const span = Math.min(cell.colspan, columns - slot);
      if (!span) return;
      if (!cell.covered) {
        for (let k = 0; k < span; k += 1) {
          open[slot + k] = cell.rowspan > 1 ? cell.rowspan - 1 : 0;
          origin[slot + k] = r;
        }
      }
      slot += span;
    });
    for (let c = 0; c < columns; c += 1) if (held[c]) open[c] -= 1;
  });

  const alignmentOf = (cell) => {
    const where = cellAlignment(cell.text);
    if (where === "right") return docx.AlignmentType.RIGHT;
    if (where === "center") return docx.AlignmentType.CENTER;
    return docx.AlignmentType.LEFT;
  };

  /* Only the cell that owns the text carries the text. A horizontal filler takes
     no column, and a vertical filler becomes the w:vMerge continuation of the
     cell above it, one w:tc per row of the merge. */
  const slots = (cells, r, isHeader) => {
    const out = [];
    let slot = 0;
    cells.forEach((cell) => {
      if (cell.colspan === 0) return;
      const span = Math.min(cell.colspan, columns - slot);
      if (!span) return;
      if (cell.covered) {
        out.push({ runs: [], colspan: span, merge: "continue", shaded: shadedFromAbove[r][slot] });
      } else {
        out.push({
          runs: cell.runs,
          colspan: span,
          merge: cell.rowspan > 1 ? "restart" : null,
          shaded: isHeader,
          align: cell
        });
      }
      slot += span;
    });
    /* a ragged row from a spreadsheet still fills every column */
    while (slot < columns) {
      out.push({ runs: [], colspan: 1, merge: null, shaded: isHeader });
      slot += 1;
    }
    return out;
  };

  const cell = (part) =>
    new docx.TableCell({
      children: [
        new docx.Paragraph({
          style: "TableText",
          spacing: { before: 0, after: 0, line: TABLE_LINE, lineRule: docx.LineRuleType.EXACT },
          alignment: part.align ? alignmentOf(part.align) : docx.AlignmentType.LEFT,
          children: makeRuns(
            part.shaded && part.runs.length ? part.runs.map((run) => ({ ...run, bold: true })) : part.runs,
            { size: TABLE_SIZE }
          )
        })
      ],
      /* Top anchored, like the PDF tables: a tall row and a one line row in the
         same grid should start on the same baseline, not float in the middle. */
      verticalAlign: docx.VerticalAlign.TOP,
      shading: part.shaded ? { fill: "F4F4F4" } : undefined,
      columnSpan: part.colspan > 1 ? part.colspan : undefined,
      verticalMerge:
        part.merge === "restart"
          ? docx.VerticalMergeType.RESTART
          : part.merge === "continue"
            ? docx.VerticalMergeType.CONTINUE
            : undefined,
      margins: { top: TABLE_PAD_Y, bottom: TABLE_PAD_Y, left: TABLE_PAD_X, right: TABLE_PAD_X }
    });

  const tableRow = (cells, r, isHeader) =>
    new docx.TableRow({
      children: slots(cells, r, isHeader).map((part) => cell(part)),
      tableHeader: isHeader && repeatHeader ? true : undefined
    });

  /* Column widths from content width, in the same shares the PDF table uses
     (see tableColumnShares): the grid is 9000 twips, the width Word gives a
     6.25 inch text measure, and the fixed layout keeps those shapes rather than
     letting Word reflow them around the content. */
  const columnWidths = tableColumnShares(rows, columns).map((share) => Math.max(1, Math.round(share * 9000)));

  /* The header is the first row and nothing else: it is marked as a repeating
     header row, stripped of data rows, and never merged with the row below. */
  const headerHasText = (rows[0] || []).some((cell) => cell.text.trim());
  const headerRow = block.header === false || !headerHasText ? null : rows[0];
  const body = headerRow ? rows.slice(1) : rows;
  /* Word greys out "repeat as header row" for a row that holds a vertically
     merged cell, and with reason: repeating such a row drags the merge and every
     row it covers onto the next page. A deck whose header cell runs into the
     rows below therefore keeps one header instead of a repeated one. */
  const repeatHeader = !(headerRow || []).some((cell) => !cell.covered && cell.rowspan > 1);
  const line = (size, color) => ({ style: docx.BorderStyle.SINGLE, size, color });

  return new docx.Table({
    width: { size: 100, type: docx.WidthType.PERCENTAGE },
    columnWidths,
    layout: docx.TableLayoutType.FIXED,
    borders: {
      top: line(4, "A6A6A6"),
      bottom: line(4, "A6A6A6"),
      left: line(4, "A6A6A6"),
      right: line(4, "A6A6A6"),
      insideHorizontal: line(2, "BFBFBF"),
      insideVertical: line(2, "BFBFBF")
    },
    rows: [
      ...(headerRow ? [tableRow(headerRow, 0, true)] : []),
      ...body.map((cells, i) => tableRow(cells, (headerRow ? 1 : 0) + i, false))
    ]
  });
}

export async function blocksToDocx(blocks, opts = {}) {
  const children = [];
  for (const block of blocks) {
    if (block.type === "heading") {
      /* the heading style supplies the size, so the run only fixes the family */
      children.push(new docx.Paragraph({ heading: headingLevel(block.level), children: makeRuns(block.runs) }));
    } else if (block.type === "paragraph") {
      children.push(new docx.Paragraph({ children: makeRuns(block.runs, { size: BODY_SIZE }) }));
    } else if (block.type === "list-item") {
      children.push(
        new docx.Paragraph({
          children: makeRuns(block.runs, { size: BODY_SIZE }),
          bullet: block.ordered ? undefined : { level: Math.min(block.level, 4) },
          numbering: block.ordered ? { reference: "ordered-list", level: Math.min(block.level, 2) } : undefined
        })
      );
    } else if (block.type === "rule") {
      children.push(new docx.Paragraph({ border: { bottom: { style: docx.BorderStyle.SINGLE, size: 6, color: "999999" } }, children: [] }));
    } else if (block.type === "code") {
      children.push(
        new docx.Paragraph({
          shading: { fill: "F2F2F2" },
          children: [new docx.TextRun({ text: runsText(block.runs), font: MONO_FONT, size: CODE_SIZE })]
        })
      );
    } else if (block.type === "image") {
      const run = await imageRun(block.src);
      if (run) children.push(new docx.Paragraph({ children: [run] }));
    } else if (block.type === "table") {
      const table = docxTable(block);
      if (table) {
        children.push(table);
        /* The empty paragraph is the boundary Word needs: two w:tbl elements
           with nothing between them render as a single table. */
        children.push(new docx.Paragraph({ children: [] }));
      }
    }
  }

  const numbering = {
    config: [
      {
        reference: "ordered-list",
        levels: [0, 1, 2].map((level) => ({
          level,
          format: docx.NumberFormat.DECIMAL,
          text: `${level + 1}.`,
          alignment: docx.AlignmentType.START,
          style: { paragraph: { indent: { left: 720 * (level + 1), hanging: 360 } } }
        }))
      }
    ]
  };

  const doc = new docx.Document({
    creator: opts.creator || "SYSUE Office",
    description: opts.description || "Created locally with SYSUE Office (sysueoffice.com)",
    numbering,
    styles: documentStyles(),
    sections: [{ properties: {}, children }]
  });
  return doc;
}

export async function blocksToDocxBlob(blocks, opts) {
  const doc = await blocksToDocx(blocks, opts);
  return docx.Packer.toBlob(doc);
}

/* ------------------------------------------------------------ sheet output */
export function tableToSheet(rows, opts = {}) {
  const useHeader = opts.header !== false;
  const coerce = opts.coerce !== false;
  const aoa = rows.map((row) =>
    row.map((cell) => {
      const text = runsText(cell).trim();
      return coerce ? coerceSheet(text) : text;
    })
  );
  const sheet = XLSX.utils.aoa_to_sheet(aoa);
  if (!sheet["!cols"]) sheet["!cols"] = [];
  const widths = [];
  aoa.forEach((row) =>
    row.forEach((cell, i) => {
      widths[i] = Math.min(60, Math.max(widths[i] || 10, String(cell == null ? "" : cell).length + 2));
    })
  );
  sheet["!cols"] = widths.map((w) => ({ wch: w }));
  void useHeader;
  return sheet;
}

function coerceSheet(text) {
  if (text === "") return "";
  const numeric = text.replace(/\s|\u00a0/g, "");
  if (/^-?[\d,]+(\.\d+)?$/.test(numeric)) {
    const n = Number(numeric.replace(/,/g, ""));
    if (Number.isFinite(n)) return n;
  }
  if (/^-?\d+(\.\d+)?%$/.test(numeric)) {
    const n = Number(numeric.replace("%", "")) / 100;
    if (Number.isFinite(n)) return n;
  }
  return text;
}

/* -------------------------------------------------------- html table input */
export function htmlTablesToAoa(html) {
  const doc = new DOMParser().parseFromString(html || "", "text/html");
  return Array.from(doc.querySelectorAll("table")).map((table) =>
    Array.from(table.rows).map((tr) =>
      Array.from(tr.cells).map((cell) => cell.textContent.replace(/\s+/g, " ").trim())
    )
  );
}

export function htmlToBlocksSource(html) {
  return parseBlocks(html);
}
