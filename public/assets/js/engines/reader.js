/* -------------------------------------------------------------------------
   Format readers, worker first.
     .docx  -> Mammoth             (parse-worker.js)
     .xlsx  -> SheetJS             (parse-worker.js, workbook stays resident)
     .pptx  -> jszip + XML scanner (parse-worker.js)

   Parsing runs off the main thread so a large or malformed file cannot freeze
   the interface. When a worker cannot be created at all (an old browser, or a
   host whose policy forbids workers) the local implementations take over, so
   the conversion matrix keeps working. The local slide and spreadsheet paths
   live in reader-local.js.
   ---------------------------------------------------------------------- */

import { cleanCellText, fail } from "./util.js";
import { parseBlocks } from "./blocks.js";
import { loadVendor, setWorkerProbe } from "./vendor.js";
import * as local from "./reader-local.js";

/* The main thread only keeps Mammoth and JSZip when it has to parse itself,
   so the fallback pulls them in on demand. */
const LOCAL_LIBS = {
  mammoth: ["window", "mammoth", "/vendor/mammoth.browser.min.js"],
  jszip: ["window", "JSZip", "/vendor/jszip.min.js"],
  xlsx: ["globalThis", "XLSX", "/vendor/xlsx.full.min.js"]
};

let localLibs = null;

function ensureLocalLibs() {
  if (!localLibs) {
    const missing = Object.values(LOCAL_LIBS)
      .filter(([, name]) => !globalThis[name])
      .map(([, , src]) => src);
    localLibs = Promise.all(missing.map((src) => loadVendor(src)))
      .then(() => true)
      .catch((err) => {
        localLibs = null;
        throw err;
      });
  }
  return localLibs;
}

/* ------------------------------------------------------------- transport */
class WorkerUnavailable extends Error {}

let worker = null;
let disabled = false;
let sequence = 0;
const pending = new Map();

function retire(reason) {
  disabled = true;
  const dead = pending;
  pending.clear();
  worker = null;
  dead.forEach((entry) => entry.reject(new WorkerUnavailable(reason)));
  /* Parsing now has to happen here, so start pulling the engines in. */
  ensureLocalLibs().catch(() => {});
}

function getWorker() {
  if (disabled) return null;
  if (worker) return worker;
  try {
    worker = new Worker(new URL("./parse-worker.js", import.meta.url));
    worker.onmessage = (event) => {
      const message = event.data || {};
      const entry = pending.get(message.id);
      if (!entry) return;
      pending.delete(message.id);
      if (message.ok) entry.resolve(message.result);
      else {
        const error = message.error || {};
        entry.reject(new Error(error.detail ? `${error.message} ${error.detail}` : error.message));
      }
    };
    worker.onerror = () => retire("parse worker failed");
  } catch (_) {
    worker = null;
    disabled = true;
  }
  return worker;
}

/* Allows the loader to decide which engines this thread needs at all. */
export function parseWorkerAvailable() {
  return !!getWorker();
}

/* The vendor loader refuses worker-only engines while this is true, so an
   accidental second copy on the main thread fails loudly. */
setWorkerProbe(parseWorkerAvailable);

function request(message, transfer) {
  const active = getWorker();
  if (!active) return Promise.reject(new WorkerUnavailable("no worker"));
  sequence += 1;
  const id = sequence;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    try {
      active.postMessage({ ...message, id }, transfer || []);
    } catch (err) {
      pending.delete(id);
      reject(new WorkerUnavailable(err && err.message ? err.message : "post failed"));
    }
  });
}

/* Returns null when no worker is available, so the caller can fall back. Parse
   errors raised inside the worker are rethrown with their user facing text. */
async function tryWorker(message, transfer) {
  try {
    return await request(message, transfer);
  } catch (err) {
    if (err instanceof WorkerUnavailable) return null;
    throw err;
  }
}

/* ---------------------------------------------------------------- docx --- */
export async function docxToHtml(file) {
  const buffer = await file.arrayBuffer();
  const result = await tryWorker({ op: "docx", buffer }, [buffer]);
  if (result) return result.html;
  await ensureLocalLibs();
  return local.docxToHtml(file);
}

export async function docxToBlocks(file) {
  const html = await docxToHtml(file);
  const blocks = parseBlocks(html);
  if (!blocks.length) fail("That Word document contained no readable content.");
  return blocks;
}

/* --------------------------------------------------------------- xlsx --- */
/* A worker backed workbook is a handle: SheetNames plus the id the worker
   keeps the parsed book under. Rows are requested per sheet, so a 50 MB
   workbook never has to cross the boundary in one piece. */
export async function readWorkbook(file) {
  const buffer = await file.arrayBuffer();
  const result = await tryWorker({ op: "xlsx", buffer }, [buffer]);
  if (result) return { SheetNames: result.sheetNames, book: result.id };
  await ensureLocalLibs();
  return local.readWorkbook(file);
}

/* Display strings are what the sheet shows, and one mark they can carry is not
   a value at all: a grouping format still prints its thousand separator for a
   figure with no group, so 5.50 under #'##0.00 arrives as "'5.50". Dropping it
   here, where both the worker and local paths meet, means every export draws
   the figure the way Excel does. Raw values (sheetValues) are left alone. */
const displayRows = (rows) =>
  (rows || []).map((row) =>
    Array.isArray(row) ? row.map((cell) => (typeof cell === "string" ? cleanCellText(cell) : cell)) : row
  );

export async function sheetRows(wb, sheetName) {
  if (!wb || !wb.book) return displayRows(local.sheetRows(wb, sheetName));
  const result = await request({ op: "rows", bookId: wb.book, sheet: sheetName, raw: false });
  return displayRows(result.rows);
}

export async function sheetValues(wb, sheetName) {
  if (!wb || !wb.book) return local.sheetValues(wb, sheetName);
  const result = await request({ op: "values", bookId: wb.book, sheet: sheetName, raw: true });
  return result.rows;
}

/* CSV export reads the resident workbook directly, so the comma placement and
   number formatting come from SheetJS rather than from re-serialised rows. */
export async function workbookCsv(wb, sheetName, delimiter) {
  if (!wb || !wb.book) {
    const XLSX = globalThis.XLSX;
    const ws = wb.Sheets[sheetName];
    return ws ? XLSX.utils.sheet_to_csv(ws, { FS: delimiter === undefined ? "," : delimiter }) : "";
  }
  const result = await request({ op: "csv", bookId: wb.book, sheet: sheetName, delimiter });
  return result.csv;
}

/* --------------------------------------------------------------- pptx --- */
export async function pptxToSlides(file) {
  const buffer = await file.arrayBuffer();
  const result = await tryWorker({ op: "pptx", buffer }, [buffer]);
  if (result) return result.slides;
  await ensureLocalLibs();
  return local.pptxToSlides(file);
}
