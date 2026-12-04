/* -------------------------------------------------------------------------
   Tool dispatcher: one entry per tool id, wired to the local engines.

   Every handler receives (files, params, onProgress) and resolves to an array
   of { name, blob }. Nothing here touches the network: files arrive as File
   objects from the file picker and leave as Blobs handed to a download link.
   ---------------------------------------------------------------------- */

import { baseName, cellOf, fail, safeName, splitTableRegions } from "./util.js";
import { docxToBlocks, pptxToSlides, readWorkbook, sheetRows, sheetValues } from "./reader.js";
import { blocksToDocxBlob } from "./blocks.js";
import {
  compressPdf,
  mergePdfs,
  pdfToBlocks,
  pdfToCells,
  splitPdf,
  unlockPdf,
  watermarkPdf
} from "./pdf.js";
import { protectPdf } from "./protect.js";
import {
  blocksToPdfBlob,
  blocksToSlides,
  rowsToPdfBlob,
  rowsToWorkbookBlob,
  sheetsToSlides,
  slidesToPdfBlob,
  slidesToPptxBlob,
  tableSlidesToPptxBlob,
  workbookToCsvFiles
} from "./writer.js";

/* --------------------------------------------------------------- helpers -- */
/* Hand the main thread back between files so progress paints and taps stay
   responsive on a batch of documents. */
const yieldToUI = () => new Promise((resolve) => setTimeout(resolve, 0));

const report = (onProgress) => (pct, label) => {
  if (typeof onProgress === "function") onProgress(Math.max(0, Math.min(100, Math.round(pct))), label);
};

const stem = (name) => safeName(baseName(String(name || "document"))) || "document";

const named = (file, suffix, ext) => `${stem(file.name)}${suffix}.${ext}`;

const bytesOf = async (file) => new Uint8Array(await file.arrayBuffer());

const cellText = (cell) => cellOf(cell).text;

const runsOf = (text) => [{ text: String(text == null ? "" : text) }];

/* A block table cell keeps its span as well as its runs, so the .docx writer can
   emit a real merged w:tc instead of an empty neighbour. */
const tableBlock = (rows, opts = {}) => ({
  type: "table",
  header: opts.header !== false,
  rows: rows.map((row) =>
    row.map((cell) => {
      const parts = cellOf(cell);
      return { runs: runsOf(parts.text), colspan: parts.colspan, rowspan: parts.rowspan, covered: parts.covered };
    })
  )
});

/* --------------------------------------------------------- slide helpers -- */
const numericCell = (cell) => {
  const text = String(cell == null ? "" : cell).trim();
  return text !== "" && /^[-+]?[0-9][0-9\s.,]*%?$/.test(text);
};

/* A deck table's first row is a header when it is fully filled and holds no
   numbers. Without that signal the row is left as data, so a document does not
   gain bold shading it never had. */
const deckTableHeader = (rows) => {
  const first = (rows[0] || []).map((cell) => cellOf(cell)).filter((cell) => cell.colspan > 0);
  if (rows.length < 2 || !first.length) return false;
  /* a merged header only has to fill the columns it owns: the hMerge fillers
     beside it take no column, so they do not count as empty cells */
  if (first.some((cell) => !cell.text.trim())) return false;
  return !first.some((cell) => numericCell(cell.text));
};

function slidesToBlocks(slides, params = {}) {
  const blocks = [];
  slides.forEach((slide, i) => {
    const index = slide.index || i + 1;
    const title = slide.title || `Slide ${index}`;
    blocks.push({
      type: "heading",
      level: 1,
      runs: runsOf(params.numbers === false ? title : `${index}. ${title}`)
    });
    (slide.paragraphs || []).forEach((p) => {
      if (!p.text) return;
      blocks.push({ type: "list-item", level: Math.min(4, p.level || 0), runs: runsOf(p.text) });
    });
    /* Each deck table becomes one w:tbl. Two tables that touch would be welded
       into a single grid by Word, so an empty paragraph separates them. */
    (slide.tables || []).forEach((rows) => {
      const grid = (rows || []).filter((row) => Array.isArray(row));
      if (!grid.length) return;
      if (blocks.length && blocks[blocks.length - 1].type === "table") {
        blocks.push({ type: "paragraph", runs: runsOf("") });
      }
      blocks.push(tableBlock(grid, { header: deckTableHeader(grid) }));
    });
    if (params.notes !== false && slide.notes) {
      blocks.push({ type: "paragraph", runs: runsOf(`Notes: ${slide.notes}`) });
    }
  });
  return blocks;
}

/* The spreadsheet export is a text outline, so the grid is flattened here, on
   purpose, one line per row. The Word export keeps it a table instead. */
function slideLines(slide) {
  const lines = (slide.paragraphs || []).map((p) => ({ level: p.level || 0, text: p.text }));
  (slide.tables || []).forEach((rows) =>
    rows.forEach((row) => {
      const text = row.map((cell) => cellOf(cell).text).join(" · ");
      if (text) lines.push({ level: 0, text });
    })
  );
  return lines.filter((line) => line.text);
}

function slidesToRows(slides, params = {}) {
  const rows = [];
  if (params.structure === "textframe") {
    rows.push(["Slide", "Title", "Level", "Text", ...(params.notes !== false ? ["Notes"] : [])]);
    slides.forEach((slide, i) => {
      const index = slide.index || i + 1;
      const lines = slideLines(slide);
      if (!lines.length) {
        rows.push([index, slide.title || "", 0, "", ...(params.notes !== false ? [slide.notes || ""] : [])]);
        return;
      }
      lines.forEach((line) => {
        rows.push([index, slide.title || "", line.level, line.text, ...(params.notes !== false ? [slide.notes || ""] : [])]);
      });
    });
    return rows;
  }

  rows.push(["Slide", "Title", "Text", ...(params.notes !== false ? ["Notes"] : [])]);
  slides.forEach((slide, i) => {
    rows.push([
      slide.index || i + 1,
      slide.title || "",
      slideLines(slide)
        .map((line) => line.text)
        .join(" · "),
      params.notes !== false ? slide.notes || "" : ""
    ]);
  });
  return rows;
}

/* ------------------------------------------------------------ per-tool --- */
const HANDLERS = {
  /* ------------------------------------------------------------- PDF ---- */
  "merge-pdf": async (files, params, onProgress) => {
    const step = report(onProgress);
    step(8, "Reading documents");
    const blob = await mergePdfs(files, { bookmarks: params.bookmarks !== false });
    step(96, "Writing merged PDF");
    return [{ name: "merged-document.pdf", blob }];
  },

  "split-pdf": async (files, params, onProgress) => {
    report(onProgress)(10, "Reading pages");
    const results = await splitPdf(await bytesOf(files[0]), {
      mode: params.mode || "range",
      ranges: params.ranges || ""
    });
    report(onProgress)(96, "Writing PDFs");
    return results;
  },

  "compress-pdf": async (files, params, onProgress) => {
    const out = [];
    for (let i = 0; i < files.length; i++) {
      if (i) await yieldToUI();
      report(onProgress)((i / files.length) * 90 + 5, `Compressing ${files[i].name}`);
      const blob = await compressPdf(await bytesOf(files[i]), {
        stripMeta: params.stripMeta !== false,
        objectStreams: params.objectStreams !== false
      });
      out.push({ name: named(files[i], "-compressed", "pdf"), blob });
    }
    return out;
  },

  "watermark-pdf": async (files, params, onProgress) => {
    const out = [];
    for (let i = 0; i < files.length; i++) {
      if (i) await yieldToUI();
      report(onProgress)((i / files.length) * 90 + 5, `Watermarking ${files[i].name}`);
      const blob = await watermarkPdf(await bytesOf(files[i]), params);
      out.push({ name: named(files[i], "-watermarked", "pdf"), blob });
    }
    return out;
  },

  "protect-pdf": async (files, params, onProgress) => {
    const out = [];
    for (let i = 0; i < files.length; i++) {
      if (i) await yieldToUI();
      report(onProgress)((i / files.length) * 90 + 5, `Protecting ${files[i].name}`);
      const blob = await protectPdf(await bytesOf(files[i]), {
        userPassword: params.userPassword,
        ownerPassword: params.ownerPassword,
        allowPrint: params.allowPrint !== false,
        allowCopy: params.allowCopy !== false
      });
      out.push({ name: named(files[i], "-protected", "pdf"), blob });
    }
    return out;
  },

  "unlock-pdf": async (files, params, onProgress) => {
    const out = [];
    for (let i = 0; i < files.length; i++) {
      if (i) await yieldToUI();
      const base = (i / files.length) * 100;
      const span = 100 / files.length;
      const blob = await unlockPdf(
        await bytesOf(files[i]),
        { password: params.password || "", mode: params.mode || "text" },
        (pct, label) => report(onProgress)(base + (pct / 100) * span, label)
      );
      out.push({ name: named(files[i], "-unlocked", "pdf"), blob });
    }
    return out;
  },

  "pdf-to-word": async (files, params, onProgress) => {
    const out = [];
    for (let i = 0; i < files.length; i++) {
      if (i) await yieldToUI();
      report(onProgress)((i / files.length) * 90 + 5, `Reading ${files[i].name}`);
      const blocks = await pdfToBlocks(await bytesOf(files[i]), {
        mode: params.layout === "pages" ? "pages" : "flow"
      });
      const blob = await blocksToDocxBlob(blocks, {});
      out.push({ name: named(files[i], "", "docx"), blob });
    }
    return out;
  },

  "pdf-to-excel": async (files, params, onProgress) => {
    const out = [];
    for (let i = 0; i < files.length; i++) {
      if (i) await yieldToUI();
      report(onProgress)((i / files.length) * 90 + 5, `Reading ${files[i].name}`);
      const cells = await pdfToCells(await bytesOf(files[i]), {
        mode: params.mode || "columns",
        perSheet: params.perSheet === true
      });
      const sheets = Array.isArray(cells) && cells.length && cells[0] && cells[0].rows ? cells : [{ name: "Sheet1", rows: cells }];
      out.push({ name: named(files[i], "", "xlsx"), blob: rowsToWorkbookBlob(sheets) });
    }
    return out;
  },

  "pdf-to-powerpoint": async (files, params, onProgress) => {
    const out = [];
    for (let i = 0; i < files.length; i++) {
      if (i) await yieldToUI();
      report(onProgress)((i / files.length) * 90 + 5, `Reading ${files[i].name}`);
      const blocks = await pdfToBlocks(await bytesOf(files[i]), {
        mode: params.structure === "page" ? "pages" : "flow"
      });
      const slides = blocksToSlides(blocks, {
        split: "h1",
        bulletsPerSlide: params.bulletsPerSlide,
        theme: params.theme
      });
      const blob = await slidesToPptxBlob(slides, { theme: params.theme });
      out.push({ name: named(files[i], "", "pptx"), blob });
    }
    return out;
  },

  /* ------------------------------------------------------------ WORD ---- */
  "word-to-pdf": async (files, params, onProgress) => {
    const out = [];
    for (let i = 0; i < files.length; i++) {
      if (i) await yieldToUI();
      report(onProgress)((i / files.length) * 90 + 5, `Reading ${files[i].name}`);
      const blocks = await docxToBlocks(files[i]);
      const blob = await blocksToPdfBlob(blocks, {
        pageSize: params.pageSize || "a4",
        margin: params.margin
      });
      out.push({ name: named(files[i], "", "pdf"), blob });
    }
    return out;
  },

  "word-to-excel": async (files, params, onProgress) => {
    const out = [];
    for (let i = 0; i < files.length; i++) {
      if (i) await yieldToUI();
      report(onProgress)((i / files.length) * 90 + 5, `Reading ${files[i].name}`);
      const blocks = await docxToBlocks(files[i]);
      const tables = blocks.filter((b) => b.type === "table").map((b) => b.rows.map((row) => row.map(cellText)));
      const paragraphs = blocks.filter((b) => b.type === "paragraph" || b.type === "list-item").map((b) => (b.runs || []).map((r) => r.text).join(""));

      if (params.sheets === "all") {
        const rows = [];
        tables.forEach((table, t) => {
          if (t > 0) rows.push([]);
          table.forEach((row) => rows.push(row));
        });
        if (params.paragraphs) paragraphs.forEach((text) => rows.push([text]));
        if (!rows.length) fail("That Word document contains no tables to export.");
        out.push({ name: named(files[i], "", "xlsx"), blob: rowsToWorkbookBlob([{ name: "Document", rows }]) });
      } else {
        if (!tables.length) fail("That Word document contains no tables to export.", "Turn on paragraph export or choose a document with tables.");
        const sheets = tables.map((rows, t) => ({ name: `Table ${t + 1}`, rows }));
        if (params.paragraphs) sheets.push({ name: "Text", rows: paragraphs.map((text) => [text]) });
        out.push({ name: named(files[i], "", "xlsx"), blob: rowsToWorkbookBlob(sheets) });
      }
    }
    return out;
  },

  "word-to-powerpoint": async (files, params, onProgress) => {
    const out = [];
    for (let i = 0; i < files.length; i++) {
      if (i) await yieldToUI();
      report(onProgress)((i / files.length) * 90 + 5, `Reading ${files[i].name}`);
      const blocks = await docxToBlocks(files[i]);
      const slides = blocksToSlides(blocks, {
        split: params.split || "h1",
        bulletsPerSlide: params.bulletsPerSlide,
        theme: params.theme
      });
      const blob = await slidesToPptxBlob(slides, { theme: params.theme });
      out.push({ name: named(files[i], "", "pptx"), blob });
    }
    return out;
  },

  "merge-word": async (files, params, onProgress) => {
    const blocks = [];
    for (let i = 0; i < files.length; i++) {
      if (i) await yieldToUI();
      report(onProgress)((i / files.length) * 85 + 5, `Reading ${files[i].name}`);
      const part = await docxToBlocks(files[i]);
      if (i > 0) {
        if (params.pageBreak !== false) blocks.push({ type: "pagebreak" });
        else if (params.spacer !== false) blocks.push({ type: "paragraph", runs: [{ text: "" }] });
      }
      blocks.push(...part);
    }
    report(onProgress)(92, "Writing merged document");
    const blob = await blocksToDocxBlob(blocks, {});
    return [{ name: "merged-document.docx", blob }];
  },

  /* ----------------------------------------------------------- EXCEL ---- */
  "excel-to-word": async (files, params, onProgress) => {
    const out = [];
    for (let i = 0; i < files.length; i++) {
      if (i) await yieldToUI();
      report(onProgress)((i / files.length) * 90 + 5, `Reading ${files[i].name}`);
      const wb = await readWorkbook(files[i]);
      const names = params.sheet === "__all__" ? wb.SheetNames : [wb.SheetNames[0]];
      const blocks = [];
      if (params.title) blocks.push({ type: "heading", level: 1, runs: runsOf(params.title) });
      for (const name of names) {
        blocks.push({ type: "heading", level: 2, runs: runsOf(name) });
        /* A sheet can hold several tables separated by blank rows. Each one
           gets its own block, and the empty paragraph between them is what
           stops Word welding the two into a single table. */
        const regions = splitTableRegions(await sheetRows(wb, name));
        if (!regions.length) continue;
        regions.forEach((region, index) => {
          if (index) blocks.push({ type: "paragraph", runs: runsOf("") });
          blocks.push(tableBlock(region));
        });
        blocks.push({ type: "paragraph", runs: runsOf("") });
      }
      if (!blocks.length) fail("That workbook contains no rows to export.");
      const blob = await blocksToDocxBlob(blocks, {});
      out.push({ name: named(files[i], "", "docx"), blob });
    }
    return out;
  },

  "excel-to-powerpoint": async (files, params, onProgress) => {
    const out = [];
    for (let i = 0; i < files.length; i++) {
      if (i) await yieldToUI();
      report(onProgress)((i / files.length) * 90 + 5, `Reading ${files[i].name}`);
      const wb = await readWorkbook(files[i]);
      const names = params.sheet === "__first__" ? [wb.SheetNames[0]] : wb.SheetNames;
      const sheets = [];
      for (const name of names) {
        sheets.push({
          name,
          rows: params.mode === "chart" ? await sheetValues(wb, name) : await sheetRows(wb, name)
        });
      }
      const slides = sheetsToSlides(sheets, { mode: params.mode || "table", maxRows: params.maxRows });
      const blob = await tableSlidesToPptxBlob(slides, {});
      out.push({ name: named(files[i], "", "pptx"), blob });
    }
    return out;
  },

  "excel-to-pdf": async (files, params, onProgress) => {
    const out = [];
    for (let i = 0; i < files.length; i++) {
      if (i) await yieldToUI();
      report(onProgress)((i / files.length) * 90 + 5, `Reading ${files[i].name}`);
      const wb = await readWorkbook(files[i]);
      const sheets = [];
      for (const name of wb.SheetNames) sheets.push({ name, rows: await sheetRows(wb, name) });
      const blob = await rowsToPdfBlob(sheets, {
        orientation: params.orientation || "landscape",
        pageSize: params.pageSize || "a4",
        repeatHeader: params.repeatHeader !== false
      });
      out.push({ name: named(files[i], "", "pdf"), blob });
    }
    return out;
  },

  "excel-to-csv": async (files, params, onProgress) => {
    const out = [];
    for (let i = 0; i < files.length; i++) {
      if (i) await yieldToUI();
      report(onProgress)((i / files.length) * 90 + 5, `Reading ${files[i].name}`);
      const wb = await readWorkbook(files[i]);
      const filesOut = await workbookToCsvFiles(wb, {
        delimiter: params.delimiter,
        sheet: params.sheet === "__all__" ? "__all__" : "__first__",
        bom: params.bom !== false,
        base: baseName(files[i].name)
      });
      filesOut.forEach((f) => out.push(f));
    }
    return out;
  },

  /* ------------------------------------------------------ POWERPOINT ---- */
  "powerpoint-to-word": async (files, params, onProgress) => {
    const out = [];
    for (let i = 0; i < files.length; i++) {
      if (i) await yieldToUI();
      report(onProgress)((i / files.length) * 90 + 5, `Reading ${files[i].name}`);
      const slides = await pptxToSlides(files[i]);
      const blocks = slidesToBlocks(slides, { notes: params.notes, numbers: params.numbers });
      const blob = await blocksToDocxBlob(blocks, {});
      out.push({ name: named(files[i], "", "docx"), blob });
    }
    return out;
  },

  "powerpoint-to-excel": async (files, params, onProgress) => {
    const out = [];
    for (let i = 0; i < files.length; i++) {
      if (i) await yieldToUI();
      report(onProgress)((i / files.length) * 90 + 5, `Reading ${files[i].name}`);
      const slides = await pptxToSlides(files[i]);
      const rows = slidesToRows(slides, { structure: params.structure, notes: params.notes });
      out.push({ name: named(files[i], "", "xlsx"), blob: rowsToWorkbookBlob([{ name: "Slides", rows }]) });
    }
    return out;
  },

  "powerpoint-to-pdf": async (files, params, onProgress) => {
    const out = [];
    for (let i = 0; i < files.length; i++) {
      if (i) await yieldToUI();
      report(onProgress)((i / files.length) * 90 + 5, `Reading ${files[i].name}`);
      const slides = await pptxToSlides(files[i]);
      const blob = await slidesToPdfBlob(slides, {
        pageSize: params.pageSize || "a4-landscape",
        notes: params.notes === true,
        numbers: params.numbers !== false
      });
      out.push({ name: named(files[i], "", "pdf"), blob });
    }
    return out;
  }
};

export const TOOL_IDS = Object.keys(HANDLERS);

export async function runTool(toolId, files, params = {}, onProgress) {
  const handler = HANDLERS[toolId];
  if (!handler) fail("That tool is not available yet.", `No local engine is wired to “${toolId}”.`);
  if (!files || !files.length) fail("Choose at least one file first.");
  const results = await handler(files, params, onProgress);
  if (!results || !results.length) fail("The conversion produced no output.");
  return results;
}
