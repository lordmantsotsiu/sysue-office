/* -------------------------------------------------------------------------
   PDF engines
   Reading  : pdf.js  (text geometry, raster rendering, decryption)
   Writing  : pdf-lib (merge, split, compress, watermark, rebuild, protect)
   ---------------------------------------------------------------------- */

import { baseName, fail, blobFromBytes } from "./util.js";
import { PDF_WORKER_SRC } from "./vendor.js";

const PAGE_PT = {
  a4: [595.28, 841.89],
  letter: [612, 792]
};

export { PAGE_PT };

export function ensurePdfWorker() {
  if (window.pdfjsLib && !window.pdfjsLib.GlobalWorkerOptions.workerSrc) {
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDF_WORKER_SRC;
  }
}

/* ---------------------------------------------------------------- reading */
async function openDocument(bytes, password) {
  ensurePdfWorker();
  const task = window.pdfjsLib.getDocument({
    data: bytes.slice(0),
    password: password || undefined,
    isEvalSupported: false,
    disableFontFace: true
  });
  return task.promise;
}

export async function probeEncrypted(bytes) {
  try {
    const doc = await openDocument(bytes, "");
    await doc.destroy();
    return { encrypted: false };
  } catch (err) {
    if (err && err.name === "PasswordException") {
      return { encrypted: true, needsPassword: err.code === 2 };
    }
    throw err;
  }
}

/* Group raw text items into visual lines (y-clustered, x-sorted). */
function toLines(items) {
  const usable = items
    .filter((it) => it.str && it.str.trim())
    .map((it) => {
      const t = it.transform || [1, 0, 0, 1, 0, 0];
      const size = Math.hypot(t[2], t[3]) || t[3] || t[0] || 10;
      return { text: it.str, x: t[4], y: t[5], w: it.width || 0, size, rot: t[1] || t[2] || 0 };
    });

  usable.sort((a, b) => (b.y - a.y) || (a.x - b.x));

  const lines = [];
  for (const item of usable) {
    const line = lines[lines.length - 1];
    const tol = Math.max(2.5, item.size * 0.4);
    if (line && Math.abs(line.y - item.y) <= tol) {
      line.items.push(item);
      line.size = Math.max(line.size, item.size);
      line.y = Math.max(line.y, item.y);
    } else {
      lines.push({ y: item.y, size: item.size, items: [item] });
    }
  }

  lines.forEach((line) => {
    line.items.sort((a, b) => a.x - b.x);
    let text = "";
    let prevEnd = null;
    for (const item of line.items) {
      if (prevEnd !== null && item.x - prevEnd > item.size * 0.28) text += " ";
      text += item.text;
      prevEnd = item.x + item.w;
    }
    line.text = text.replace(/\s+/g, " ").trim();
  });
  return lines.filter((l) => l.text);
}

export async function extractPdfLines(bytes, password) {
  const doc = await openDocument(bytes, password);
  const pages = [];
  try {
    for (let i = 1; i <= doc.numPages; i++) {
      const page = await doc.getPage(i);
      const content = await page.getTextContent({ includeMarkedContent: false, disableNormalization: true });
      const viewport = page.getViewport({ scale: 1 });
      pages.push({ index: i, width: viewport.width, height: viewport.height, lines: toLines(content.items) });
      page.cleanup();
    }
  } finally {
    await doc.destroy();
  }
  return pages;
}

/* pdf.js pages → the shared block representation */
export async function pdfToBlocks(bytes, opts = {}) {
  const pages = await extractPdfLines(bytes, opts.password);
  const sizes = [];
  pages.forEach((p) => p.lines.forEach((l) => { if (l.text.length > 3) sizes.push(l.size); }));
  sizes.sort((a, b) => a - b);
  const bodySize = sizes.length ? sizes[Math.floor(sizes.length / 2)] : 11;

  const blocks = [];
  let emptyPages = 0;
  pages.forEach((page) => {
    if (!page.lines.length) emptyPages++;
    let prevY = null;
    page.lines.forEach((line) => {
      const ratio = line.size / bodySize;
      const gap = prevY === null ? 0 : prevY - line.y;
      const newPara = prevY !== null && gap > line.size * 1.55;
      if (ratio >= 1.18 && line.text.length < 120) {
        const level = ratio >= 1.55 ? 1 : ratio >= 1.32 ? 2 : 3;
        blocks.push({ type: "heading", level, runs: [{ text: line.text }] });
      } else if (newPara) {
        blocks.push({ type: "paragraph", runs: [{ text: line.text }] });
      } else if (blocks.length && blocks[blocks.length - 1].type === "paragraph") {
        blocks[blocks.length - 1].runs[0].text += (blocks[blocks.length - 1].runs[0].text ? " " : "") + line.text;
      } else {
        blocks.push({ type: "paragraph", runs: [{ text: line.text }] });
      }
      prevY = line.y;
    });
    if (opts.mode === "pages") blocks.push({ type: "pagebreak" });
  });

  if (emptyPages === pages.length) {
    fail("No selectable text was found in this PDF.", "Scanned or image-only pages need an OCR pass before conversion.");
  }
  return blocks;
}

/* pdf.js pages → spreadsheet cells (column detection from x geometry) */
export async function pdfToCells(bytes, opts = {}) {
  const pages = await extractPdfLines(bytes, opts.password);

  if (opts.mode === "lines") {
  if (opts.perSheet && pages.length > 1) {
    return pages.map((page, i) => ({ name: `Page ${i + 1}`, rows: page.lines.map((line) => [line.text]) }));
  }
  const rows = [];
  pages.forEach((page) => page.lines.forEach((line) => rows.push([line.text])));
  return rows;
}

  const allRows = [];
  pages.forEach((page) => {
    page.lines.forEach((line) => {
      const cells = [];
      let prev = null;
      line.items.forEach((item) => {
        const gap = prev ? item.x - prev : 0;
        if (!prev || gap > Math.max(3, item.size * 0.55)) cells.push({ x: item.x, text: item.text });
        else cells[cells.length - 1].text += (item.text.startsWith(" ") ? "" : " ") + item.text;
        prev = item.x + item.w;
      });
      allRows.push({ page: page.index, cells });
    });
  });

  const starts = [];
  allRows.forEach((row) => row.cells.forEach((cell) => starts.push(cell.x)));
  starts.sort((a, b) => a - b);
  const clusters = [];
  starts.forEach((x) => {
    const last = clusters[clusters.length - 1];
    if (!last || x - last.value > 6) clusters.push({ value: x, count: 1 });
    else { last.value = (last.value * last.count + x) / (last.count + 1); last.count++; }
  });

  const rows = allRows.map((row) => {
    const out = new Array(clusters.length).fill("");
    row.cells.forEach((cell) => {
      let best = 0;
      let bestDist = Infinity;
      clusters.forEach((c, i) => {
        const d = Math.abs(c.value - cell.x);
        if (d < bestDist) { bestDist = d; best = i; }
      });
      out[best] = out[best] ? `${out[best]} ${cell.text}` : cell.text;
    });
    return out;
  });

  const pageBreaks = allRows.some((r, i) => i > 0 && r.page !== allRows[i - 1].page);
  if (opts.perSheet && pageBreaks) {
    const sheets = [];
    let current = null;
    allRows.forEach((row, i) => {
      if (!current || row.page !== allRows[i - 1].page) {
        current = { name: `Page ${row.page}`, rows: [] };
        sheets.push(current);
      }
      const out = new Array(clusters.length).fill("");
      row.cells.forEach((cell) => {
        let best = 0, bestDist = Infinity;
        clusters.forEach((c, k) => {
          const d = Math.abs(c.value - cell.x);
          if (d < bestDist) { bestDist = d; best = k; }
        });
        out[best] = out[best] ? `${out[best]} ${cell.text}` : cell.text;
      });
      current.rows.push(out);
    });
    return sheets;
  }
  return rows;
}

/* ---------------------------------------------------------------- writing */
export async function openPdfDoc(bytes) {
  return PDFLib.PDFDocument.load(bytes, { updateMetadata: false, throwOnInvalidObject: false });
}

/* One bookmark per source document, pointing at its first page. */
function addOutlines(doc, sections) {
  const context = doc.context;
  const pages = doc.getPages();
  const outline = context.obj({ Type: "Outlines", Count: sections.length });
  const outlineRef = context.register(outline);

  const items = sections.map((section) => {
    const page = pages[section.start];
    const dest = context.obj([
      page.ref,
      PDFLib.PDFName.of("XYZ"),
      PDFLib.PDFNumber.of(0),
      PDFLib.PDFNumber.of(page.getHeight()),
      PDFLib.PDFNull
    ]);
    const item = context.obj({ Title: PDFLib.PDFString.of(section.title), Parent: outlineRef, Dest: dest });
    return { item, ref: context.register(item) };
  });

  items.forEach((entry, i) => {
    if (i > 0) entry.item.set(PDFLib.PDFName.of("Prev"), items[i - 1].ref);
    if (i < items.length - 1) entry.item.set(PDFLib.PDFName.of("Next"), items[i + 1].ref);
  });
  outline.set(PDFLib.PDFName.of("First"), items[0].ref);
  outline.set(PDFLib.PDFName.of("Last"), items[items.length - 1].ref);
  doc.catalog.set(PDFLib.PDFName.of("Outlines"), outlineRef);
}

export async function mergePdfs(files, opts = {}) {
  const out = await PDFLib.PDFDocument.create();
  const sections = [];
  for (let i = 0; i < files.length; i++) {
    let src;
    try {
      src = await openPdfDoc(await files[i].arrayBuffer());
    } catch (err) {
      const message = String((err && err.message) || "");
      if (/encrypt/i.test(message)) {
        fail(`“${files[i].name}” is password-protected.`, "Unlock it with the Unlock PDF tool first, then merge.");
      }
      fail(`“${files[i].name}” could not be opened.`, message);
    }
    const start = out.getPageCount();
    const pages = await out.copyPages(src, src.getPageIndices());
    pages.forEach((p) => out.addPage(p));
    if (pages.length) {
      sections.push({ title: baseName(String(files[i].name || `Document ${i + 1}`)), start });
    }
  }

  if (opts.bookmarks !== false && sections.length > 1) addOutlines(out, sections);

  if (opts.pageNumbers) {
    const font = await out.embedFont(PDFLib.StandardFonts.Helvetica);
    const pages = out.getPages();
    pages.forEach((page, i) => {
      const label = `${i + 1} / ${pages.length}`;
      const { width } = page.getSize();
      const w = font.widthOfTextAtSize(label, 10);
      page.drawText(label, {
        x: (width - w) / 2,
        y: 18,
        size: 10,
        font,
        color: PDFLib.rgb(0.35, 0.35, 0.35)
      });
    });
  }
  return blobFromBytes(await out.save({ useObjectStreams: true }), "application/pdf");
}

/* Parse "1-3, 7, 11-14" into zero-based page indices. */
export function parseRanges(input, pageCount) {
  const text = String(input || "").trim();
  if (!text) return null;
  const indices = [];
  for (const part of text.split(",")) {
    const chunk = part.trim();
    if (!chunk) continue;
    const m = /^(\d+)\s*(?:-\s*(\d+))?$/.exec(chunk);
    if (!m) return null;
    let from = parseInt(m[1], 10);
    let to = m[2] ? parseInt(m[2], 10) : from;
    if (from > to) [from, to] = [to, from];
    for (let p = from; p <= to; p++) if (p >= 1 && p <= pageCount) indices.push(p - 1);
  }
  return indices.length ? Array.from(new Set(indices)) : null;
}

export async function splitPdf(bytes, opts) {
  const src = await openPdfDoc(bytes);
  const total = src.getPageCount();

  const make = async (indices) => {
    const out = await PDFLib.PDFDocument.create();
    const pages = await out.copyPages(src, indices);
    pages.forEach((p) => out.addPage(p));
    return blobFromBytes(await out.save({ useObjectStreams: true }), "application/pdf");
  };

  if (opts.mode === "every") {
    const results = [];
    for (let i = 0; i < total; i++) {
      results.push({ name: `page-${i + 1}.pdf`, blob: await make([i]) });
    }
    return results;
  }

  const indices = parseRanges(opts.ranges, total) || fail(
    "That page range could not be read.",
    `Use numbers between 1 and ${total}, for example 1-3, 7.`
  );

  if (opts.mode === "extract") {
    return [{ name: `pages-${opts.ranges.replace(/[^\d-]+/g, "-")}.pdf`, blob: await make(indices) }];
  }

  const results = [];
  for (let i = 0; i < indices.length; i++) {
    results.push({ name: `page-${indices[i] + 1}.pdf`, blob: await make([indices[i]]) });
  }
  return results;
}

export async function compressPdf(bytes, opts = {}) {
  const doc = await openPdfDoc(bytes);
  if (opts.stripMeta) {
    doc.setTitle("");
    doc.setAuthor("");
    doc.setSubject("");
    doc.setKeywords([]);
    doc.setProducer("SYSUE Office");
    doc.setCreator("SYSUE Office");
    doc.setCreationDate(new Date());
    doc.setModificationDate(new Date());
  }
  const saved = await doc.save({
    useObjectStreams: opts.objectStreams !== false,
    addDefaultPage: false,
    updateFieldAppearances: false
  });
  return blobFromBytes(saved, "application/pdf");
}

export async function watermarkPdf(bytes, opts = {}) {
  const doc = await openPdfDoc(bytes);
  const font = await doc.embedFont(PDFLib.StandardFonts.HelveticaBold);
  const text = String(opts.text || "CONFIDENTIAL").slice(0, 80);
  const size = Number(opts.size) || 48;
  const opacity = Number(opts.opacity) || 0.18;
  const pages = doc.getPages();

  pages.forEach((page) => {
    const { width, height } = page.getSize();
    const run = (x, y, rotate) =>
      page.drawText(text, { x, y, size, font, color: PDFLib.rgb(0.5, 0, 0), opacity, rotate });

    if (opts.position === "center") {
      const w = font.widthOfTextAtSize(text, size);
      run(Math.max(10, (width - w) / 2), height / 2, PDFLib.degrees(0));
    } else if (opts.position === "bottom") {
      run(24, 18, PDFLib.degrees(0));
    } else {
      const w = font.widthOfTextAtSize(text, size);
      const diag = Math.sqrt(width * width + height * height);
      const steps = Math.max(1, Math.floor(diag / (size * Math.max(3, text.length * 0.62))));
      for (let i = 1; i <= steps; i++) {
        const y = (height / (steps + 1)) * i;
        const x = (width - w) / 2;
        run(Math.max(8, x), y, PDFLib.degrees(35));
      }
    }
  });

  return blobFromBytes(await doc.save({ useObjectStreams: true }), "application/pdf");
}

/* Unlock: pdf.js decrypts for us; the pages are then rebuilt unencrypted.
   Text mode redraws text at its original coordinates (searchable output);
   image mode rasterises each page for pixel-perfect appearance. */
export async function unlockPdf(bytes, opts = {}, onProgress) {
  const task = window.pdfjsLib.getDocument({
    data: bytes.slice(0),
    password: opts.password || undefined,
    isEvalSupported: false,
    disableFontFace: true
  });

  let pdf;
  try {
    pdf = await task.promise;
  } catch (err) {
    if (err && err.name === "PasswordException") {
      fail(
        err.code === 2 ? "This PDF needs a password to open." : "That password did not unlock the document.",
        "Enter the password the document asks for, or leave it blank for permission-only locks."
      );
    }
    throw err;
  }

  const out = await PDFLib.PDFDocument.create();
  const font = await out.embedFont(PDFLib.StandardFonts.Helvetica);
  const total = pdf.numPages;

  for (let i = 1; i <= total; i++) {
    onProgress && onProgress(Math.round(((i - 1) / total) * 100), `Unlocking page ${i} of ${total}`);
    const page = await pdf.getPage(i);
    const viewport = page.getViewport({ scale: 1 });

    if (opts.mode === "image") {
      const scale = Math.min(2.8, 200 / 72);
      const renderViewport = page.getViewport({ scale });
      const canvas = document.createElement("canvas");
      canvas.width = Math.floor(renderViewport.width);
      canvas.height = Math.floor(renderViewport.height);
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: renderViewport }).promise;
      const dataUrl = canvas.toDataURL("image/jpeg", 0.88);
      const jpg = await out.embedJpg(dataUrl);
      const newPage = out.addPage([viewport.width, viewport.height]);
      newPage.drawImage(jpg, { x: 0, y: 0, width: viewport.width, height: viewport.height });
    } else {
      const newPage = out.addPage([viewport.width, viewport.height]);
      const content = await page.getTextContent({ includeMarkedContent: false, disableNormalization: true });
      content.items.forEach((item) => {
        if (!item.str || !item.str.trim()) return;
        const t = item.transform || [1, 0, 0, 1, 0, 0];
        const size = Math.hypot(t[2], t[3]) || t[3] || 10;
        if (!Number.isFinite(size) || size <= 0.5) return;
        if (Math.abs(t[1]) > 0.01 || Math.abs(t[2]) > 0.01) return; // skip rotated runs
        const text = sanitize(item.str);
        if (!text) return;
        try {
          newPage.drawText(text, { x: t[4], y: t[5], size, font, color: PDFLib.rgb(0, 0, 0) });
        } catch (_) { /* skip glyphs the base font cannot represent */ }
      });
    }
    page.cleanup();
  }

  await pdf.destroy();
  onProgress && onProgress(100, "Writing unlocked document");
  return blobFromBytes(await out.save({ useObjectStreams: true }), "application/pdf");
}

const WIN_ANSI_EXTRA = /[’‘“”–\u2014…™€ƒ•]/;
export function sanitize(text) {
  let out = "";
  for (const ch of String(text)) {
    const code = ch.codePointAt(0);
    if (code >= 32 && code < 256) out += ch;
    else if (WIN_ANSI_EXTRA.test(ch)) out += ch;
    else if (ch === "\n" || ch === "\t") out += " ";
  }
  return out;
}
