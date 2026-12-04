/* -------------------------------------------------------------------------
   Output writers: everything runs in the tab.
     blocks → PDF   (jsPDF typesetting: flow, tables, slides)
     rows   → XLSX  (SheetJS)
     rows   → CSV   (SheetJS)
     blocks / slides / sheets → PPTX (PptxGenJS)
   ---------------------------------------------------------------------- */

import { fail, baseName, safeName, uniqueNames, extToType, splitTableRegions, cellAlignment, cellOf, isNumericCell, tableColumnShares, TABLE_GEOMETRY } from "./util.js";
import { workbookCsv } from "./reader.js";

const THEMES = {
  crimson: { accent: "800000", dark: "2B0A0A", tint: "F5E9E9" },
  slate: { accent: "44546A", dark: "1F2933", tint: "EEF1F5" },
  plain: { accent: "5A5A5A", dark: "222222", tint: "F3F3F3" }
};

export const PAGE_FORMATS = {
  a4: [210, 297],
  letter: [215.9, 279.4],
  "a4-landscape": [297, 210],
  "letter-landscape": [279.4, 215.9],
  slide: [338.67, 190.5]
};

const jsPDFClass = () => (globalThis.jspdf && globalThis.jspdf.jsPDF) || null;

function newDoc(pageSize, orientation) {
  const Ctor = jsPDFClass();
  if (!Ctor) fail("The PDF layout engine did not load.", "Reload the page and try again.");
  const base = PAGE_FORMATS[pageSize] || PAGE_FORMATS.a4;
  const landscape = orientation === "landscape" || base[0] > base[1];
  const format = landscape ? [Math.max(base[0], base[1]), Math.min(base[0], base[1])] : [Math.min(base[0], base[1]), Math.max(base[0], base[1])];
  return new Ctor({ unit: "mm", format, orientation: landscape ? "l" : "p", compress: true });
}

/* ============================================================== PDF flow == */
const HEADING_SIZE = [19, 16, 13.5, 12, 11, 10.5];
const BODY_SIZE = { 10: 10, 11: 11, 12: 12 };

const familyOf = (run) => (run.mono ? "courier" : "helvetica");
const styleOf = (run) =>
  run.bold && run.italic ? "bolditalic" : run.bold ? "bold" : run.italic ? "italic" : "normal";

/* Rich inline runs laid out on a fixed measure: greedy line breaking with
   per-run font metrics, so emphasis survives the trip to PDF. */
function flowRuns(doc, runs, flow, opts = {}) {
  const size = opts.size || 11;
  const indent = opts.indent || 0;
  const width = flow.contentW - indent;
  const spaceW = (() => {
    doc.setFont("helvetica", "normal");
    doc.setFontSize(size);
    return doc.getTextWidth(" ");
  })();

  let line = [];
  let lineWidth = 0;

  const measure = (text, run) => {
    doc.setFont(familyOf(run), styleOf(run));
    doc.setFontSize(size);
    return doc.getTextWidth(text);
  };

  const flushLine = () => {
    if (!line.length) return;
    let x = flow.x + indent;
    const baseline = flow.y + size * 0.36;
    line.forEach((piece) => {
      doc.setFont(familyOf(piece.run), styleOf(piece.run));
      doc.setFontSize(size);
      doc.text(piece.text, x, baseline);
      if (piece.run.underline || piece.run.strike) {
        const w = doc.getTextWidth(piece.text);
        const uy = baseline + (piece.run.underline ? 0.9 : -2.6);
        doc.setDrawColor(40, 40, 40);
        doc.setLineWidth(0.15);
        doc.line(x, uy, x + w, uy);
      }
      x += piece.w;
    });
    line = [];
    lineWidth = 0;
    flow.y += size * 0.48;
  };

  const newLine = () => {
    flushLine();
    if (flow.y + size > flow.bottom) flow.pageBreak();
  };

  const pushWord = (text, run) => {
    if (!text) return;
    const w = measure(text, run);
    if (lineWidth + w <= width) {
      const spacer = line.length ? spaceW : 0;
      if (lineWidth + spacer + w > width) { newLine(); pushWord(text, run); return; }
      if (line.length) { line[line.length - 1].w += spacer; lineWidth += spacer; }
      line.push({ text, run, w });
      lineWidth += w;
      return;
    }
    /* word does not fit: break it across lines when it is longer than measure */
    if (w <= width) { newLine(); pushWord(text, run); return; }
    let chunk = "";
    for (const ch of text) {
      if (measure(chunk + ch, run) > width && chunk) {
        line.push({ text: chunk, run, w: measure(chunk, run) });
        newLine();
        chunk = ch;
      } else chunk += ch;
    }
    if (chunk) pushWord(chunk, run);
  };

  runs.forEach((run) => {
    const parts = String(run.text || "").split(/(\n)/);
    parts.forEach((part) => {
      if (!part) return;
      if (part === "\n") { newLine(); return; }
      part.split(/\s+/).filter(Boolean).forEach((word) => pushWord(word, run));
    });
  });
  flushLine();
  return size * 0.48;
}

function makeFlow(doc, opts) {
  const [w, h] = doc.internal.pageSize.getWidth() && [doc.internal.pageSize.getWidth(), doc.internal.pageSize.getHeight()];
  const margin = opts.margin;
  const flow = {
    doc,
    contentW: w - margin * 2,
    x: margin,
    y: margin,
    bottom: h - margin,
    pageHeight: h,
    margin,
    first: true,
    pageBreak() {
      doc.addPage();
      flow.y = flow.margin;
    },
    ensure(height) {
      if (flow.y + height > flow.bottom) flow.pageBreak();
    },
    space(mm) {
      flow.y += mm;
      if (flow.y > flow.bottom) flow.pageBreak();
    }
  };
  return flow;
}

/* ------------------------------------------------------------ table flow - */
/* One table is drawn as a closed grid: every row is boxed, every column
   boundary is a line, and each cell is aligned by type so the printed table
   still reads like the sheet. A table that runs past the page bottom starts a
   new page with its header row repeated. */
function drawTable(doc, flow, rows, opts = {}) {
  if (!rows || !rows.length) return;
  /* padding and pitch come from TABLE_GEOMETRY, the same box the Word table
     converts to twips, so one sheet's rows are as tall in either file */
  const padX = TABLE_GEOMETRY.padX;
  const padY = TABLE_GEOMETRY.padY;
  const size = opts.size || TABLE_GEOMETRY.size;
  const lineH = size * TABLE_GEOMETRY.leading;
  const cols = Math.max(1, ...rows.map((r) => r.length));
  const grid = rows.map((row) => {
    const out = (row || []).slice(0, cols);
    while (out.length < cols) out.push("");
    return out;
  });

  /* column widths from content, normalised to the available measure; the shares
     come from tableColumnShares, the same source the Word table reads, so one
     sheet splits its columns the same way in the PDF and in the .docx */
  const shares = tableColumnShares(
    grid.map((cells) => cells.map((text) => ({ text, colspan: 1 }))),
    cols
  );
  const colW = shares.map((share) => share * flow.contentW);

  const wrapped = (cells, bold) =>
    cells.map((text, i) => {
      doc.setFont("helvetica", bold ? "bold" : "normal");
      doc.setFontSize(size);
      return doc.splitTextToSize(text, Math.max(6, colW[i] - padX * 2));
    });

  const heightOf = (cells, bold) =>
    Math.max(1, ...wrapped(cells, bold).map((l) => l.length)) * lineH + padY * 2;

  const paint = (cells, bold, shade) => {
    const lines = wrapped(cells, bold);
    const h = Math.max(1, ...lines.map((l) => l.length)) * lineH + padY * 2;
    if (shade) {
      doc.setFillColor(shade[0], shade[1], shade[2]);
      doc.rect(flow.x, flow.y, flow.contentW, h, "F");
    }
    doc.setDrawColor(176, 176, 176);
    doc.setLineWidth(0.12);
    doc.rect(flow.x, flow.y, flow.contentW, h, "S");
    let x = flow.x;
    colW.forEach((w, i) => {
      if (i) doc.line(x, flow.y, x, flow.y + h);
      doc.setFont("helvetica", bold ? "bold" : "normal");
      doc.setFontSize(size);
      doc.setTextColor(24, 24, 24);
      const where = cellAlignment(cells[i]);
      lines[i].forEach((line, li) => {
        const y = flow.y + padY + size * 0.34 + li * lineH;
        if (where === "right") doc.text(line, x + w - padX, y, { align: "right" });
        else if (where === "center") doc.text(line, x + w / 2, y, { align: "center" });
        else doc.text(line, x + padX, y);
      });
      x += w;
    });
    flow.y += h;
  };

  const header = opts.header === false ? null : grid[0];
  const body = header ? grid.slice(1) : grid;
  const shade = [244, 244, 244];
  const repeatHeader = opts.repeatHeader !== false;

  if (header) {
    flow.ensure(heightOf(header, true));
    paint(header, true, shade);
  }
  body.forEach((cells) => {
    if (flow.y + heightOf(cells, false) > flow.bottom + 0.01) {
      flow.pageBreak();
      if (header && repeatHeader) paint(header, true, shade);
    }
    paint(cells, false, null);
  });
}

/* ---------------------------------------------------------- blocks → pdf - */
export async function blocksToPdfBlob(blocks, opts = {}) {
  const doc = newDoc(opts.pageSize || "a4", opts.orientation);
  const margin = Number(opts.margin) || 16;
  const flow = makeFlow(doc, { margin });
  const bodySize = BODY_SIZE[String(opts.fontSize)] || 11;
  let orderedCounters = [0, 0, 0];

  for (const block of blocks) {
    if (block.type === "pagebreak") {
      flow.pageBreak();
      continue;
    }

    if (block.type === "heading") {
      const size = HEADING_SIZE[Math.min(block.level, 6) - 1];
      flow.ensure(size * 0.9 + 4);
      flow.space(size * 0.32);
      flowRuns(doc, block.runs || [], flow, { size });
      flow.space(size * 0.3);
    } else if (block.type === "paragraph") {
      flow.ensure(bodySize * 0.5);
      flowRuns(doc, block.runs || [], flow, { size: bodySize });
      flow.space(bodySize * 0.42);
    } else if (block.type === "code") {
      const text = (block.runs || []).map((r) => r.text).join("");
      doc.setFont("courier", "normal");
      doc.setFontSize(9);
      const lines = doc.splitTextToSize(text, flow.contentW - 6);
      flow.ensure(lines.length * 4.4 + 4);
      doc.setFillColor(242, 242, 242);
      doc.rect(flow.x, flow.y, flow.contentW, lines.length * 4.4 + 3.4, "F");
      doc.setTextColor(30, 30, 30);
      lines.forEach((line) => {
        doc.text(line, flow.x + 3, flow.y + 4.4);
        flow.y += 4.4;
      });
      flow.space(4);
    } else if (block.type === "rule") {
      flow.ensure(4);
      doc.setDrawColor(190, 190, 190);
      doc.setLineWidth(0.3);
      doc.line(flow.x, flow.y + 2, flow.x + flow.contentW, flow.y + 2);
      flow.space(4);
    } else if (block.type === "list-item") {
      const level = Math.min(block.level || 0, 4);
      const indent = 4 + level * 5;
      let marker = "•";
      if (block.ordered) {
        orderedCounters[level] = (orderedCounters[level] || 0) + 1;
        for (let i = level + 1; i < 5; i++) orderedCounters[i] = 0;
        marker = `${orderedCounters[level]}.`;
      } else if (level >= 2) marker = "–";

      doc.setFont("helvetica", "normal");
      doc.setFontSize(bodySize);
      const markerW = doc.getTextWidth(marker) + 1.4;
      flow.ensure(bodySize * 0.6);
      const yStart = flow.y;
      flowRuns(doc, block.runs || [], flow, { size: bodySize, indent: markerW });
      doc.setFont("helvetica", "normal");
      doc.setFontSize(bodySize);
      doc.text(marker, flow.x + indent, yStart + bodySize * 0.36);
      flow.space(bodySize * 0.3);
    } else if (block.type === "table") {
      const rows = block.rows.map((row) => row.map((cell) => cellOf(cell).text));
      drawTable(doc, flow, rows, { size: 9, header: block.header !== false, repeatHeader: opts.repeatHeader });
      flow.space(4);
    } else if (block.type === "image" && block.src) {
      try {
        const props = doc.getImageProperties(block.src);
        const scale = Math.min(1, flow.contentW / props.width);
        const w = props.width * scale;
        const h = props.height * scale;
        flow.ensure(h + 4);
        doc.addImage(block.src, props.format || "PNG", flow.x, flow.y, w, h);
        flow.y += h + 4;
      } catch (_) {
        /* unreadable image: skip rather than abort the conversion */
      }
    }
  }

  return doc.output("blob");
}

/* -------------------------------------------------------- sheets → pdf --- */
export async function rowsToPdfBlob(sheets, opts = {}) {
  const doc = newDoc(opts.pageSize || "a4", opts.orientation);
  const margin = 12;
  const flow = makeFlow(doc, { margin });
  const title = opts.title;

  sheets.forEach((sheet, index) => {
    if (index > 0) flow.pageBreak();
    if (title) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(14);
      doc.setTextColor(0x80, 0, 0);
      doc.text(String(sheet.name || title), flow.x, flow.y + 6);
      flow.y += 11;
    }
    /* Each blank-row separated region is a table of its own: drawn one after
       another with a gap between them, never as one continuous grid. */
    const regions = splitTableRegions(sheet.rows);
    regions.forEach((region, i) => {
      if (i) flow.space(5);
      drawTable(doc, flow, region, { size: opts.fontSize || TABLE_GEOMETRY.size, repeatHeader: opts.repeatHeader });
    });
    flow.space(6);
  });

  if (!sheets.length) fail("That workbook contains no rows to export.");
  return doc.output("blob");
}

/* ------------------------------------------------------- slides → pdf ---- */
export async function slidesToPdfBlob(slides, opts = {}) {
  const doc = newDoc(opts.pageSize || "a4-landscape", "landscape");
  const [pw, ph] = [doc.internal.pageSize.getWidth(), doc.internal.pageSize.getHeight()];
  const theme = THEMES[opts.theme] || THEMES.crimson;
  const margin = 14;
  const numberSlides = opts.numbers !== false;
  /* air between the last line of body text and a table header. The bullet loop
     already leaves 8pt of baseline advance, which put a 13pt descender within a
     point of the 9pt header cap. */
  const tableGap = 4;

  if (!slides.length) fail("That presentation contains no slides to export.");

  slides.forEach((slide, i) => {
    if (i > 0) doc.addPage();
    const inner = pw - margin * 2;

    const stampNumber = () => {
      if (!numberSlides) return;
      doc.setFontSize(9);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(0x88, 0x88, 0x88);
      const label = `${i + 1} / ${slides.length}`;
      doc.text(label, pw - margin - doc.getTextWidth(label), ph - 8);
    };

    doc.setFillColor(0x80, 0, 0);
    doc.rect(0, 0, pw, 3, "F");
    /* the number goes on every page of the slide, so the first page of a slide
       that spans two is labelled like the continuation page that follows it */
    stampNumber();

    doc.setFont("helvetica", "bold");
    doc.setFontSize(22);
    doc.setTextColor(0x2b, 0x0a, 0x0a);
    const title = String(slide.title || `Slide ${i + 1}`);
    const titleLines = doc.splitTextToSize(title, inner);
    let y = margin + 9;
    titleLines.slice(0, 2).forEach((line) => {
      doc.text(line, margin, y);
      y += 9;
    });

    y += 3;
    doc.setFontSize(13);
    doc.setFont("helvetica", "normal");
    doc.setTextColor(0x22, 0x22, 0x22);
    const bullets = slide.paragraphs || [];
    const maxBottom = ph - margin - (opts.notes ? 34 : 8);

    /* A slide that runs past the text measure continues on a fresh page. The
       old guards returned early, so a long bullet list cut the last lines off
       and then skipped the table outright, with nothing said about it. */
    const fits = (height) => y + height <= maxBottom;
    const nextPage = () => {
      doc.addPage();
      doc.setFillColor(0x80, 0, 0);
      doc.rect(0, 0, pw, 3, "F");
      /* a continuation page keeps the slide number of the slide it continues */
      stampNumber();
      doc.setTextColor(0x22, 0x22, 0x22);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(13);
      y = margin + 6;
    };

    bullets.forEach((p) => {
      const level = Math.min(p.level || 0, 4);
      const x = margin + level * 7;
      const lines = doc.splitTextToSize(p.text, pw - margin - x - 6);
      lines.forEach((line, li) => {
        if (!fits(6.4)) nextPage();
        if (li === 0) {
          doc.setFont("helvetica", "bold");
          doc.setFontSize(13);
          doc.text(level ? "–" : "•", x, y);
          doc.setFont("helvetica", "normal");
          doc.setFontSize(13);
        }
        doc.text(line, x + 5, y);
        y += 6.4;
      });
      y += 1.6;
    });

    (slide.tables || []).forEach((rows) => {
      const flat = (rows || []).map((r) => r.map((cell) => cellOf(cell)));
      if (!flat.length) return;
      y += tableGap;
      doc.setFontSize(9);
      doc.setFont("helvetica", "normal");
      /* a merged cell covers several columns, so the grid is the widest sum of
         colspans in a row rather than the number of cells */
      const columns = Math.max(
        1,
        ...flat.map((row) => row.reduce((total, cell) => total + cell.colspan, 0))
      );
      const colW = Math.min(60, inner / columns);
      const lineH = 4;
      const rowPad = 1.2;
      /* half the air a cell keeps on each side, which is also the inset a right
         aligned quantity stops short of */
      const cellPad = 1.5;

      /* The rules match the Word path: 0.25 pt inside, 0.5 pt around, a
         BFBFBF hairline grid inside an A6A6A6 frame, with the F4F4F4 header
         band and bold header text the .docx table already has. jsPDF here is
         in mm, so 0.25 pt is 0.09 and 0.5 pt is 0.18. */
      const rule = { inside: [0xbf, 0xbf, 0xbf], outer: [0xa6, 0xa6, 0xa6], thin: 0.09, thick: 0.18 };
      const shade = [0xf4, 0xf4, 0xf4];
      const tableW = colW * columns;
      /* a band begins this far above its first baseline, leaving the rest of
         the 1.2 mm pad as descender room under the last line, so consecutive
         bands meet exactly and the grid has no gaps */
      const bandTop = lineH - rowPad / 2;

      /* Every paragraph inside a cell is kept and wrapped to the column. Taking
         splitTextToSize(cell)[0] dropped a cell's second paragraph and cut long
         text off mid sentence with nothing to show it had happened. */
      const measureRow = (row, bold) => {
        doc.setFont("helvetica", bold ? "bold" : "normal");
        const cells = row.map((cell) => {
          if (cell.colspan === 0) return { lines: [], span: 0, down: 0 };
          /* a vMerge filler keeps its column width so the cells beside it stay
             aligned, but its text belongs to the cell above */
          if (cell.covered) return { lines: [], span: cell.colspan, down: 0 };
          const width = colW * cell.colspan - cellPad * 2;
          const lines = cell.text
            .split(/\r?\n/)
            .flatMap((paragraph) => (paragraph.trim() ? doc.splitTextToSize(paragraph, width) : [""]));
          /* how many bands below this one the cell still covers, so a header
             merged downwards can be shaded for its whole span; a quantity gets
             a right edge instead of the left margin, so a column of figures
             lines up on the last digit the way it would in Word */
          return {
            lines,
            span: cell.colspan,
            down: Math.max((cell.rowspan || 1) - 1, 0),
            numeric: lines.length === 1 && isNumericCell(cell.text)
          };
        });
        const lines = Math.max(1, ...cells.map((cell) => cell.lines.length));
        return { cells, height: lines * lineH + rowPad };
      };

      /* A cell that runs on into the band below has no rule drawn under it, so
         the grid stops at the edge of a vertical merge instead of cutting
         through it. Walking the rows keeps a countdown per column slot of the
         bands still covered, which is what makes the blocked x range carry from
         the merged cell down to the last row it covers. */
      const blocked = [];
      const remain = new Array(columns).fill(0);
      flat.forEach((row) => {
        const ranges = [];
        let slot = 0;
        row.forEach((cell) => {
          /* an hMerge filler sits in a column the cell before it already took */
          if (cell.colspan <= 0) return;
          const span = Math.min(cell.colspan, columns - slot);
          if (!span) return;
          const down = cell.covered
            ? Math.max(remain[slot] - 1, 0)
            : Math.max((cell.rowspan || 1) - 1, 0);
          if (down > 0) ranges.push([slot, slot + span]);
          for (let c = slot; c < slot + span; c += 1) remain[c] = down;
          slot += span;
        });
        for (; slot < columns; slot += 1) remain[slot] = Math.max(remain[slot] - 1, 0);
        blocked.push(ranges);
      });

      /* Each band carries its own vertical rules, so a merged cell simply has
         none across the columns it covers, and the frame of the block this page
         drew is stroked after it, which is what makes a table split over two
         pages close on both. */
      const drawRow = (row, header, band) => {
        const top = y - bandTop;
        if (header) {
          doc.setFillColor(shade[0], shade[1], shade[2]);
          doc.rect(margin, top, tableW, row.height, "F");
          /* A header cell merged into the rows below takes its shading with it:
             without this the band stopped at the first row while the grid line
             under it was suppressed, and the two stopped agreeing. */
          let fillX = margin;
          row.cells.forEach((cell) => {
            if (cell.span > 0 && cell.down > 0) {
              let extra = 0;
              for (let b = 1; b <= cell.down; b += 1) extra += (measured[band + b] || { height: 0 }).height;
              if (extra > 0) doc.rect(fillX, top + row.height, colW * cell.span, extra, "F");
            }
            fillX += colW * cell.span;
          });
        }
        doc.setDrawColor(rule.inside[0], rule.inside[1], rule.inside[2]);
        doc.setLineWidth(rule.thin);
        let segment = 0;
        const segments = [];
        (blocked[band] || []).forEach(([from, to]) => {
          if (from > segment) segments.push([segment, from]);
          segment = Math.max(segment, to);
        });
        if (segment < columns) segments.push([segment, columns]);
        segments.forEach(([from, to]) =>
          doc.line(margin + from * colW, top + row.height, margin + to * colW, top + row.height)
        );
        doc.setFont("helvetica", header ? "bold" : "normal");
        let x = margin;
        row.cells.forEach((cell) => {
          if (x > margin && x < margin + tableW) doc.line(x, top, x, top + row.height);
          const right = x + colW * cell.span - cellPad;
          cell.lines.forEach((line, li) =>
            cell.numeric
              ? doc.text(String(line), right, y + lineH * li, { align: "right" })
              : doc.text(String(line), x, y + lineH * li)
          );
          x += colW * cell.span;
        });
        y += row.height;
      };

      const headerBold = flat.length > 1;
      const measured = flat.map((row, index) => measureRow(row, headerBold && index === 0));
      const headerRow = headerBold ? measured[0] : null;
      const bodyRows = headerRow ? measured.slice(1) : measured;
      const headerCost = headerRow ? headerRow.height : 0;

      /* rows are no longer one height, so the page plan counts real heights */
      const rowsAvailable = (start) => {
        let room = maxBottom - y - headerCost;
        if (room <= 0) return 0;
        let count = 0;
        while (start + count < bodyRows.length && bodyRows[start + count].height <= room) {
          room -= bodyRows[start + count].height;
          count += 1;
        }
        return count;
      };

      /* A table keeps its header with at least two rows: it starts on a fresh
         page rather than leave the header stranded above the page break, and it
         never breaks in a way that leaves one row alone on either side. When it
         does span pages the header repeats, so the columns stay labelled. */
      if (bodyRows.length > 1 && rowsAvailable(0) < 2) {
        nextPage();
        doc.setFontSize(9);
      }

      let index = 0;
      while (index < bodyRows.length) {
        let take = rowsAvailable(index);
        if (take === 0) {
          nextPage();
          doc.setFontSize(9);
          /* a row taller than a whole page still has to land somewhere */
          take = rowsAvailable(index) || 1;
        }
        const left = bodyRows.length - index;
        /* if exactly one row would carry over, send two instead of one */
        if (left - take === 1 && take > 1) take -= 1;
        const blockTop = y - bandTop;
        const firstBand = headerBold ? 1 : 0;
        if (headerRow) drawRow(headerRow, true, 0);
        for (let k = 0; k < take; k += 1) drawRow(bodyRows[index + k], false, index + k + firstBand);
        doc.setDrawColor(rule.outer[0], rule.outer[1], rule.outer[2]);
        doc.setLineWidth(rule.thick);
        doc.rect(margin, blockTop, tableW, y - bandTop - blockTop, "S");
        index += take;
        if (index < bodyRows.length) {
          nextPage();
          doc.setFontSize(9);
        }
      }
      y += 3;
    });

    if (opts.notes && slide.notes) {
      const noteTop = ph - margin - 26;
      doc.setFillColor(theme.tint === "F5E9E9" ? 0xf5 : 0xf3, theme.tint === "F5E9E9" ? 0xe9 : 0xf3, theme.tint === "F5E9E9" ? 0xe9 : 0xf3);
      doc.rect(margin, noteTop, inner, 24, "F");
      doc.setFontSize(9);
      doc.setFont("helvetica", "italic");
      doc.setTextColor(0x55, 0x55, 0x55);
      doc.splitTextToSize(`Notes: ${slide.notes}`, inner - 8).slice(0, 4).forEach((line, li) => {
        doc.text(line, margin + 4, noteTop + 5 + li * 4.2);
      });
    }
  });

  return doc.output("blob");
}

/* ============================================================== XLSX ====== */
const cleanSheetName = (name, fallback) =>
  safeName(String(name || fallback || "Sheet")).replace(/[[\]:*?/\\]/g, "").slice(0, 31) || "Sheet";

export function aoaToSheet(rows, opts = {}) {
  const sheet = globalThis.XLSX.utils.aoa_to_sheet(rows);
  const widths = [];
  rows.forEach((row) =>
    row.forEach((cell, i) => {
      const len = String(cell == null ? "" : cell).length;
      widths[i] = Math.min(60, Math.max(widths[i] || 8, len + 2));
    })
  );
  sheet["!cols"] = widths.map((wch) => ({ wch }));
  void opts;
  return sheet;
}

export function rowsToWorkbookBlob(sheets) {
  const XLSX = globalThis.XLSX;
  if (!XLSX) fail("The spreadsheet engine did not load.", "Reload the page and try again.");
  const wb = XLSX.utils.book_new();
  const names = uniqueNames(sheets.map((s, i) => cleanSheetName(s.name, `Sheet${i + 1}`)));
  sheets.forEach((sheet, i) => {
    XLSX.utils.book_append_sheet(wb, aoaToSheet(sheet.rows), names[i]);
  });
  const out = XLSX.write(wb, { bookType: "xlsx", type: "array" });
  return new Blob([out], { type: extToType("xlsx") });
}

/* Async because the workbook may be resident in the parse worker. The comma
   placement still comes from SheetJS, not from re-serialised rows. */
export async function workbookToCsvFiles(wb, opts = {}) {
  const delimiter = opts.delimiter === undefined ? "," : opts.delimiter;
  const pick =
    opts.sheet === "__all__"
      ? wb.SheetNames
      : [wb.SheetNames[0]];

  const files = [];
  for (const name of pick) {
    const csv = await workbookCsv(wb, name, delimiter);
    const text = opts.bom === false ? csv : "\ufeff" + csv;
    files.push({
      name: `${safeName(baseName(opts.base || "converted"))}${pick.length > 1 ? "-" + safeName(name) : ""}.csv`,
      blob: new Blob([text], { type: extToType("csv") })
    });
  }
  if (!files.length) fail("That workbook contains no worksheets.");
  return files;
}

/* ============================================================== PPTX ====== */
const SLIDE_W = 10;
const SLIDE_H = 5.63;

/* A slide table follows the same rules as the PDF and .docx tables: a 0.5 pt
   A6A6A6 frame around the block, a 0.25 pt BFBFBF line between cells, and a
   cell aligned by its content, so a column of figures keeps its right edge and
   the deck looks the same whichever export it came from. PptxGenJS takes the
   four sides of a cell border in [top, right, bottom, left] order. */
const PPTX_FRAME = { type: "solid", pt: 0.5, color: "A6A6A6" };
const PPTX_RULE = { type: "solid", pt: 0.25, color: "BFBFBF" };

function pptxCellBorders(row, col, rowCount, colCount) {
  return [
    row === 0 ? PPTX_FRAME : PPTX_RULE,
    col === colCount - 1 ? PPTX_FRAME : PPTX_RULE,
    row === rowCount - 1 ? PPTX_FRAME : PPTX_RULE,
    col === 0 ? PPTX_FRAME : PPTX_RULE
  ];
}

function newDeck() {
  const PptxGenJS = globalThis.PptxGenJS;
  if (!PptxGenJS) fail("The presentation engine did not load.", "Reload the page and try again.");
  const pptx = new PptxGenJS();
  pptx.layout = "LAYOUT_16x9";
  pptx.author = "SYSUE Office";
  pptx.company = "SYSUE Office";
  return pptx;
}

function addTitleBar(pptx, slide, title, theme) {
  slide.addShape(pptx.ShapeType.rect, { x: 0, y: 0, w: 0.14, h: SLIDE_H, fill: { color: theme.accent } });
  slide.addText(title || "", {
    x: 0.45,
    y: 0.22,
    w: SLIDE_W - 0.9,
    h: 0.75,
    fontSize: 26,
    bold: true,
    color: theme.dark,
    fontFace: "Arial",
    valign: "top",
    wrap: true
  });
}

/* blocks → slides (used by Word and PDF → PowerPoint) */
export function blocksToSlides(blocks, opts = {}) {
  const theme = THEMES[opts.theme] || THEMES.crimson;
  const level = opts.split === "h2" ? 2 : 1;
  const cap = Number(opts.bulletsPerSlide) || 7;
  const slides = [];
  let current = null;
  let bodyCount = 0;

  const push = () => {
    current = null;
  };

  blocks.forEach((block) => {
    if (block.type === "pagebreak") { push(); return; }

    if (block.type === "heading" && block.level <= level) {
      current = { title: (block.runs || []).map((r) => r.text).join(""), paragraphs: [], notes: "" };
      slides.push(current);
      bodyCount = 0;
      return;
    }
    if (!current) {
      current = { title: "", paragraphs: [], notes: "" };
      slides.push(current);
      bodyCount = 0;
    }
    if (block.type === "heading") {
      const text = (block.runs || []).map((r) => r.text).join("");
      if (bodyCount < cap) current.paragraphs.push({ level: 0, text });
      bodyCount++;
      return;
    }
    if (block.type === "table") {
      block.rows.forEach((row) => {
        if (bodyCount >= cap) return;
        current.paragraphs.push({ level: 1, text: row.map((c) => cellOf(c).text).join(" · ") });
        bodyCount++;
      });
      return;
    }
    if (block.type === "list-item") {
      if (bodyCount < cap) current.paragraphs.push({ level: Math.min(2, (block.level || 0) + 1), text: (block.runs || []).map((r) => r.text).join("") });
      bodyCount++;
      return;
    }
    if (block.type === "image") return;
    const text = (block.runs || []).map((r) => r.text).join("").trim();
    if (!text) return;
    if (bodyCount >= cap) {
      push();
      current = { title: "", paragraphs: [], notes: "" };
      slides.push(current);
      bodyCount = 0;
    }
    current.paragraphs.push({ level: 0, text });
    bodyCount++;
  });

  const usable = slides.filter((s) => s.title || s.paragraphs.length);
  if (!usable.length) fail("No convertible text was found in that document.");
  return usable.map((s) => ({ ...s, theme }));
}

/* slides → .pptx */
export async function slidesToPptxBlob(slides, opts = {}) {
  const theme = THEMES[opts.theme] || THEMES.crimson;
  const pptx = newDeck();

  slides.forEach((slide, i) => {
    const page = pptx.addSlide();
    page.background = { color: "FFFFFF" };
    addTitleBar(pptx, page, slide.title, theme);

    const body = (slide.paragraphs || []).map((p, idx) => ({
      text: p.text,
      options: {
        bullet: p.level ? { indent: 12 * p.level } : true,
        breakLine: idx < (slide.paragraphs || []).length - 1,
        fontSize: 16,
        color: "333333"
      }
    }));

    if (body.length) {
      page.addText(body, {
        x: 0.5,
        y: 1.15,
        w: SLIDE_W - 1,
        h: 3.6,
        fontFace: "Arial",
        fontSize: 16,
        color: "333333",
        valign: "top",
        wrap: true,
        lineSpacing: 22
      });
    }

    if (slide.tables && slide.tables.length) {
      let y = 1.15;
      slide.tables.slice(0, 1).forEach((rows) => {
        const cells = rows.map((row) => row.map((cell) => cellOf(cell).text));
        /* a ragged row would leave the frame open on the right, so every row is
           padded to the widest one before the borders are placed */
        const cols = Math.max(1, ...cells.map((row) => row.length));
        const tableRows = cells.map((row, ri) => {
          const filled = row.slice(0, cols);
          while (filled.length < cols) filled.push("");
          return filled.map((text, ci) => ({
            text,
            options: {
              bold: ri === 0,
              color: ri === 0 ? theme.accent : "333333",
              align: cellAlignment(text),
              border: pptxCellBorders(ri, ci, cells.length, cols)
            }
          }));
        });
        page.addTable(tableRows, {
          x: 0.5,
          y,
          w: SLIDE_W - 1,
          fontSize: 11,
          fontFace: "Arial",
          fill: { color: "FFFFFF" },
          autoPage: false
        });
        y += 0.5 + tableRows.length * 0.28;
      });
    }

    if (opts.notes && slide.notes) {
      page.addText(`Notes: ${slide.notes}`, {
        x: 0.5,
        y: 4.85,
        w: SLIDE_W - 1.6,
        h: 0.6,
        fontSize: 10,
        italic: true,
        color: theme.accent,
        fontFace: "Arial"
      });
    }

    if (opts.numbers !== false) {
      page.addText(String(i + 1), {
        x: SLIDE_W - 0.9,
        y: SLIDE_H - 0.5,
        w: 0.5,
        h: 0.3,
        fontSize: 10,
        align: "right",
        color: "999999",
        fontFace: "Arial"
      });
    }
  });

  const result = await pptx.write({ outputType: "blob" });
  return result instanceof Blob ? result : new Blob([result], { type: extToType("pptx") });
}

/* worksheet → table / chart slides */
export function sheetsToSlides(sheets, opts = {}) {
  const mode = opts.mode || "table";
  const cap = Number(opts.maxRows) || 12;
  const slides = [];

  sheets.forEach((sheet, i) => {
    const rows = (sheet.rows || [])
      .filter((row) => (row || []).some((cell) => String(cell == null ? "" : cell).trim() !== ""))
      .slice(0, cap + 1);
    if (!rows.length) return;

    if (mode === "chart") {
      const header = rows[0];
      const body = rows.slice(1);
      const numericCol = header.findIndex((_, col) =>
        body.length && body.some((r) => typeof r[col] === "number" && Number.isFinite(r[col]))
      );
      const valuesCol = numericCol >= 0 ? numericCol : header.findIndex((_, c) => c > 0);
      const labels = body.map((r) => String(r[0] == null ? "" : r[0]));
      const values = body.map((r) => {
        const v = valuesCol >= 0 ? r[valuesCol] : 0;
        const n = Number(v);
        return Number.isFinite(n) ? n : 0;
      });
      if (!labels.length || valuesCol < 0) return;
      slides.push({
        title: sheet.name || `Chart ${i + 1}`,
        chart: { labels, values, series: String(header[valuesCol] || "Value") },
        paragraphs: [],
        notes: ""
      });
      return;
    }

    slides.push({
      title: sheet.name || `Sheet ${i + 1}`,
      table: rows,
      paragraphs: [],
      notes: ""
    });
  });

  if (!slides.length) fail("No rows were found to place on a slide.");
  return slides;
}

export async function tableSlidesToPptxBlob(slides, opts = {}) {
  const theme = THEMES[opts.theme] || THEMES.crimson;
  const pptx = newDeck();

  slides.forEach((slide, i) => {
    const page = pptx.addSlide();
    page.background = { color: "FFFFFF" };
    addTitleBar(pptx, page, slide.title, theme);

    if (slide.chart) {
      page.addChart(
        pptx.ChartType.bar,
        [{ name: slide.chart.series, labels: slide.chart.labels, values: slide.chart.values }],
        {
          x: 0.6,
          y: 1.15,
          w: SLIDE_W - 1.2,
          h: 3.9,
          barDir: "col",
          chartColors: [theme.accent],
          showValue: true,
          catAxisLabelFontFace: "Arial",
          valAxisLabelFontFace: "Arial",
          dataLabelFontFace: "Arial"
        }
      );
    } else if (slide.table && slide.table.length) {
      const maxCols = Math.max(...slide.table.map((r) => r.length));
      const rows = slide.table.map((row, ri) => {
        const filled = row.slice();
        while (filled.length < maxCols) filled.push("");
        return filled.map((cell, ci) => ({
          text: cell,
          options: {
            bold: ri === 0,
            color: ri === 0 ? theme.accent : "333333",
            fill: ri === 0 ? theme.tint : "FFFFFF",
            align: cellAlignment(cell),
            border: pptxCellBorders(ri, ci, slide.table.length, maxCols)
          }
        }));
      });
      page.addTable(rows, {
        x: 0.45,
        y: 1.15,
        w: SLIDE_W - 0.9,
        fontSize: 11,
        fontFace: "Arial",
        autoPage: false,
        colW: Array(maxCols).fill((SLIDE_W - 0.9) / maxCols)
      });
    }

    if (opts.numbers !== false) {
      page.addText(String(i + 1), {
        x: SLIDE_W - 0.9,
        y: SLIDE_H - 0.5,
        w: 0.5,
        h: 0.3,
        fontSize: 10,
        align: "right",
        color: "999999",
        fontFace: "Arial"
      });
    }
  });

  const result = await pptx.write({ outputType: "blob" });
  return result instanceof Blob ? result : new Blob([result], { type: extToType("pptx") });
}

/* ============================================================ docx extras = */
/* Data rows / slide outlines are rebuilt as blocks so the shared .docx
   writer can render them without a second code path. */
export function textBlocksToDocxInput(blocks) {
  return blocks;
}
