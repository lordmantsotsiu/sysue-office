/* ==========================================================================
   SYSUE OFFICE parse worker
   Word, spreadsheet and presentation parsing runs here, off the main thread,
   so a large or malformed file cannot freeze the interface. Nothing leaves the
   device: the file bytes are copied into this worker, parsed, and only plain
   data is posted back.

   This is a classic worker on purpose. importScripts is unavailable in module
   workers, and the engines are UMD bundles that attach themselves to self.

   Requests carry an id and are answered with { id, ok, result } or
   { id, ok: false, error }. Workbooks stay resident here so only the rows a
   caller actually needs cross the boundary.
   ========================================================================== */

"use strict";

var VENDOR = "/vendor/";
var loaded = Object.create(null);

function requireLib(file) {
  if (loaded[file]) return;
  importScripts(VENDOR + file);
  loaded[file] = true;
}

function fail(message, detail) {
  var error = new Error(detail ? message + " " + detail : message);
  error.detail = detail || "";
  throw error;
}

/* --------------------------------------------------------------- docx ---- */
async function parseDocx(buffer) {
  requireLib("mammoth.browser.min.js");
  var options = {};
  if (self.mammoth && self.mammoth.images && self.mammoth.images.dataUri) {
    options.images = self.mammoth.images.dataUri;
  }
  var result;
  try {
    result = await self.mammoth.convertToHtml({ arrayBuffer: buffer }, options);
  } catch (err) {
    fail("That Word document could not be read.", err && err.message ? err.message : "");
  }
  if (!result || !result.value) fail("That Word document contained no readable content.");
  return { html: result.value };
}

/* --------------------------------------------------------------- xlsx ---- */
var MAX_BOOKS = 4;
var books = new Map();
var nextBookId = 1;

function parseXlsx(buffer) {
  requireLib("xlsx.full.min.js");
  var wb;
  try {
    wb = self.XLSX.read(new Uint8Array(buffer), {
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

  var id = nextBookId++;
  books.set(id, wb);
  while (books.size > MAX_BOOKS) {
    books.delete(books.keys().next().value);
  }
  return { id: id, sheetNames: wb.SheetNames.slice() };
}

function bookFor(id) {
  var wb = books.get(id);
  if (!wb) fail("That workbook is no longer available.", "Reload the page and try the conversion again.");
  return wb;
}

function blankCell(value) {
  return value === undefined || value === null || String(value).trim() === "";
}

function sheetRows(id, sheetName, raw) {
  var ws = bookFor(id).Sheets[sheetName];
  if (!ws || !ws["!ref"]) return { rows: [] };
  var XLSX = self.XLSX;
  /* Blank rows are kept on purpose: they mark where one table ends and the
     next begins, and dropping them welds the two tables into one. */
  var rows = XLSX.utils.sheet_to_json(ws, {
    header: 1,
    raw: !!raw,
    defval: "",
    blankrows: true
  });
  /* One column count for the whole sheet, so every row carries every cell and
     the grid geometry survives the trip to docx or pdf. */
  var range = XLSX.utils.decode_range(ws["!ref"]);
  var columns = Math.max(0, range.e.c - range.s.c + 1);
  rows.forEach(function (row) {
    if (row.length > columns) columns = row.length;
  });
  rows = rows.map(function (row) {
    var out = row.slice(0, columns);
    while (out.length < columns) out.push("");
    return out;
  });
  while (rows.length && rows[rows.length - 1].every(blankCell)) rows.pop();
  return { rows: rows };
}

function sheetCsv(id, sheetName, delimiter) {
  var ws = bookFor(id).Sheets[sheetName];
  if (!ws) return { csv: "" };
  return { csv: self.XLSX.utils.sheet_to_csv(ws, { FS: delimiter === undefined ? "," : delimiter }) };
}

/* ---------------------------------------------------------------- xml ---- */
/* DOMParser does not exist in workers, and a presentation is a handful of
   small, machine generated XML parts, so a compact scanner builds just enough
   of a tree to read text, attributes and the few elements we walk. */

function decodeEntities(text) {
  if (text.indexOf("&") === -1) return text;
  return text.replace(/&(#x?[0-9a-fA-F]+|amp|lt|gt|quot|apos);/g, function (match, body) {
    if (body === "amp") return "&";
    if (body === "lt") return "<";
    if (body === "gt") return ">";
    if (body === "quot") return '"';
    if (body === "apos") return "'";
    var code = body.charAt(1) === "x" || body.charAt(1) === "X"
      ? parseInt(body.slice(2), 16)
      : parseInt(body.slice(1), 10);
    return Number.isFinite(code) ? String.fromCodePoint(code) : match;
  });
}

function parseAttrs(source) {
  var attrs = {};
  var re = /([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  var m;
  while ((m = re.exec(source || ""))) {
    attrs[m[1]] = decodeEntities(m[2] === undefined ? m[3] : m[2]);
  }
  return attrs;
}

function parseXml(source) {
  var root = { name: "#document", attrs: {}, children: [], text: "" };
  var stack = [root];
  var re = /<!\[CDATA\[([\s\S]*?)\]\]>|<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<\/([\w:.-]+)\s*>|<([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|([^<]+)/g;
  var m;
  while ((m = re.exec(source))) {
    if (m[1] !== undefined) {
      stack[stack.length - 1].text += m[1];
    } else if (m[2]) {
      if (stack.length > 1) stack.pop();
    } else if (m[3]) {
      var node = { name: m[3], attrs: parseAttrs(m[4]), children: [], text: "" };
      stack[stack.length - 1].children.push(node);
      if (!m[5]) stack.push(node);
    } else if (m[6]) {
      stack[stack.length - 1].text += decodeEntities(m[6]);
    }
  }
  return root;
}

var localName = function (name) {
  var cut = name.indexOf(":");
  return cut === -1 ? name : name.slice(cut + 1);
};

function collect(node, wanted, out) {
  for (var i = 0; i < node.children.length; i += 1) {
    var child = node.children[i];
    if (localName(child.name) === wanted) out.push(child);
    collect(child, wanted, out);
  }
  return out;
}

function all(node, wanted) {
  return collect(node, wanted, []);
}

function firstEl(node, wanted) {
  return all(node, wanted)[0] || null;
}

/* Prefixed attributes win: <p:sldId id="256" r:id="rId2"/> carries both, and
   the relationship is the one that addresses the slide. */
function attrOf(node, wanted) {
  if (!node) return null;
  var plain = null;
  for (var key in node.attrs) {
    if (localName(key) !== wanted) continue;
    if (key.indexOf(":") !== -1) return node.attrs[key];
    if (plain === null) plain = node.attrs[key];
  }
  return plain;
}

function textOf(node) {
  if (!node) return "";
  var parts = all(node, "t");
  var text = "";
  for (var i = 0; i < parts.length; i += 1) text += parts[i].text;
  return text.replace(/\s+/g, " ").trim();
}

function paragraphsOf(txBody) {
  var out = [];
  if (!txBody) return out;
  var paragraphs = all(txBody, "p");
  for (var i = 0; i < paragraphs.length; i += 1) {
    var pPr = firstEl(paragraphs[i], "pPr");
    var level = pPr && attrOf(pPr, "lvl") ? Number(attrOf(pPr, "lvl")) : 0;
    var text = textOf(paragraphs[i]);
    if (text) out.push({ level: level || 0, text: text });
  }
  return out;
}

function shapeInfo(sp) {
  var ph = firstEl(sp, "ph");
  var type = ph ? attrOf(ph, "type") || "body" : null;
  var txBody = firstEl(sp, "txBody");
  return { phType: type, paragraphs: paragraphsOf(txBody), text: textOf(txBody) };
}

/* A slide table cell can hold several paragraphs. They are joined with a line
   break and their spacing is kept, so two paragraphs never weld into one and a
   padded cell does not lose the spaces around its numbers. */
function cellText(node) {
  if (!node) return "";
  var paragraphs = all(node, "p").map(function (p) {
    var parts = all(p, "t");
    var text = "";
    for (var i = 0; i < parts.length; i += 1) text += parts[i].text;
    return text.replace(/[\r\n\t]+/g, " ");
  }).filter(function (text) {
    return text.trim() !== "";
  });
  return paragraphs.join("\n");
}

/* A merged run is a cell carrying gridSpan and rowSpan plus one filler per
   covered slot: an hMerge cell for each column to its right, a vMerge cell for
   each row below. Horizontal fillers become colspan 0 so they take no width;
   vertical fillers keep their column but are marked covered so nothing is drawn
   twice and the rows below them do not shift. */
function tablesOf(node) {
  return all(node, "tbl").map(function (tbl) {
    return all(tbl, "tr").map(function (tr) {
      return all(tr, "tc").map(function (tc) {
        var span = Number(attrOf(tc, "gridSpan")) || 1;
        var rows = Number(attrOf(tc, "rowSpan")) || 1;
        if (attrOf(tc, "hMerge") === "1") return { text: "", colspan: 0, covered: true };
        if (attrOf(tc, "vMerge") === "1") return { text: "", colspan: span, covered: true };
        if (span > 1 || rows > 1) {
          return { text: cellText(tc), colspan: span, rowspan: rows, covered: false };
        }
        return cellText(tc);
      });
    });
  });
}

/* --------------------------------------------------------------- pptx ---- */
async function parsePptx(buffer) {
  requireLib("jszip.min.js");
  var zip;
  try {
    zip = await self.JSZip.loadAsync(buffer);
  } catch (err) {
    fail("That presentation could not be unpacked.", err && err.message ? err.message : "");
  }
  if (!zip.file("ppt/presentation.xml")) {
    fail("That file is not a modern .pptx presentation.", "Export legacy .ppt as .pptx first.");
  }

  var order = await slideOrder(zip);
  if (!order.length) fail("That presentation contains no slides.");

  var slides = [];
  for (var i = 0; i < order.length; i += 1) {
    var path = order[i];
    var entry = zip.file(path);
    if (!entry) continue;
    var doc = parseXml(await entry.async("string"));
    var spTree = firstEl(doc, "spTree");
    if (!spTree) continue;

    var slide = { index: i + 1, title: "", paragraphs: [], tables: [], notes: "" };

    for (var c = 0; c < spTree.children.length; c += 1) {
      var child = spTree.children[c];
      var local = localName(child.name);
      if (local === "sp") {
        var info = shapeInfo(child);
        if (!info.paragraphs.length && !info.text) continue;
        if ((info.phType === "title" || info.phType === "ctrTitle") && !slide.title) {
          slide.title = info.text;
        } else if (!slide.title && !slide.paragraphs.length && !slide.tables.length && !info.paragraphs.some(function (p) { return p.level > 0; })) {
          /* first plain text frame doubles as the title when none is tagged */
          slide.title = info.text;
        } else {
          slide.paragraphs.push.apply(slide.paragraphs, info.paragraphs);
        }
      } else if (local === "graphicFrame" || local === "pic") {
        /* Table cells stay a grid. They used to be flattened into body
           paragraphs as "a \u00b7 b \u00b7 c", which turned every Word export into
           text rows and duplicated the table in PDF and PPTX output. */
        var tables = tablesOf(child);
        if (tables.length) {
          tables.forEach(function (rows) {
            slide.tables.push(rows);
          });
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
  return { slides: slides };
}

async function relTargets(zip, relsPath) {
  var file = zip.file(relsPath);
  if (!file) return {};
  var doc = parseXml(await file.async("string"));
  var map = {};
  var rels = all(doc, "Relationship");
  for (var i = 0; i < rels.length; i += 1) {
    map[attrOf(rels[i], "Id")] = attrOf(rels[i], "Target");
  }
  return map;
}

async function slideOrder(zip) {
  try {
    var pres = parseXml(await zip.file("ppt/presentation.xml").async("string"));
    var rels = await relTargets(zip, "ppt/_rels/presentation.xml.rels");
    var ids = all(pres, "sldId");
    var order = [];
    ids.forEach(function (el) {
      var target = rels[attrOf(el, "id")];
      if (target) order.push("ppt/" + target.replace(/^\.\//, "").replace(/\.\.\//g, ""));
    });
    if (order.length) return order;
  } catch (_) {
    /* fall through to the filename order below */
  }
  return Object.keys(zip.files)
    .filter(function (name) {
      return /^ppt\/slides\/slide\d+\.xml$/.test(name);
    })
    .sort(function (a, b) {
      return Number(/slide(\d+)/.exec(a)[1]) - Number(/slide(\d+)/.exec(b)[1]);
    });
}

async function notesFor(zip, slidePath) {
  try {
    var rels = await relTargets(zip, slidePath.replace(/slides\//, "slides/_rels/") + ".rels");
    var target = null;
    for (var key in rels) {
      if (/notesSlide\d+\.xml$/.test(rels[key])) target = rels[key];
    }
    if (!target) return "";
    var base = slidePath.replace(/slides\/[^/]+$/, "");
    var path = (base + target).replace(/ppt\/\.\.\//g, "ppt/").replace(/[^/]+\/\.\.\//g, "");
    var file = zip.file(path);
    if (!file) return "";
    var doc = parseXml(await file.async("string"));
    /* the slide-image placeholder carries no notes; the body placeholder does */
    var shapes = all(doc, "sp");
    for (var i = 0; i < shapes.length; i += 1) {
      var info = shapeInfo(shapes[i]);
      if (info.phType && info.phType !== "sldImg" && info.phType !== "sldNum" && info.text) {
        return info.text;
      }
    }
  } catch (_) {
    /* notes are optional */
  }
  return "";
}

/* ------------------------------------------------------------- dispatch --- */
async function handle(msg) {
  switch (msg.op) {
    case "docx":
      return parseDocx(msg.buffer);
    case "xlsx":
      return parseXlsx(msg.buffer);
    case "rows":
      return sheetRows(msg.bookId, msg.sheet, msg.raw);
    case "values":
      return sheetRows(msg.bookId, msg.sheet, true);
    case "csv":
      return sheetCsv(msg.bookId, msg.sheet, msg.delimiter);
    case "pptx":
      return parsePptx(msg.buffer);
    default:
      fail("Unknown parse request.");
  }
}

self.onmessage = function (event) {
  var msg = event.data || {};
  handle(msg).then(
    function (result) {
      self.postMessage({ id: msg.id, ok: true, result: result });
    },
    function (error) {
      self.postMessage({
        id: msg.id,
        ok: false,
        error: { message: (error && error.message) || "The file could not be read.", detail: (error && error.detail) || "" }
      });
    }
  );
};
