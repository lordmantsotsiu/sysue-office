/* ==========================================================================
   SYSUE OFFICE engine loader
   The conversion libraries are not part of the initial page. Each one is a
   vendored UMD bundle that is injected the first time a visitor shows intent
   (a pointer or focus on a dropzone, or a file added to the queue), so the
   first paint carries markup and CSS only.

   Mammoth and JSZip are parse only, and parsing happens inside the worker, so
   the page skips its own copies. That keeps one copy of each engine per tab
   instead of two, and it means a tool page that never opens a Word or
   PowerPoint file never fetches them at all. reader.js loads them on demand if
   the worker turns out to be unavailable.

   Every request resolves from a cache, so a second tool page in the same tab
   pays nothing. Nothing leaves the device: these are static files served from
   this origin.
   ========================================================================== */

import { loadVendor, markWorkerOnly, PDF_WORKER_SRC } from "./vendor.js";

const LIBS = [
  ["pdf-lib", "/vendor/pdf-lib.min.js"],
  ["pdfjs", "/vendor/pdf.min.js"],
  ["mammoth", "/vendor/mammoth.browser.min.js"],
  ["xlsx", "/vendor/xlsx.full.min.js"],
  ["jszip", "/vendor/jszip.min.js"],
  ["pptxgen", "/vendor/pptxgen.bundle.js"],
  ["docx", "/vendor/docx.umd.js"],
  ["jspdf", "/vendor/jspdf.umd.min.js"],
  ["html2canvas", "/vendor/html2canvas.min.js"],
  ["purify", "/vendor/purify.min.js"]
];

const WORKER_ONLY = new Set(["/vendor/mammoth.browser.min.js", "/vendor/jszip.min.js"]);

/* Exported so the build can prove the split still holds. If a worker-only
   engine ever drifts back into the page list, the build fails instead of the
   duplicate quietly returning. */
export const WORKER_ONLY_ENGINES = Array.from(WORKER_ONLY);
export const PAGE_ENGINES = LIBS.map((entry) => entry[1]).filter((src) => !WORKER_ONLY.has(src));

markWorkerOnly(WORKER_ONLY_ENGINES);

let all = null;

function configure() {
  if (window.pdfjsLib && !window.pdfjsLib.GlobalWorkerOptions.workerSrc) {
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDF_WORKER_SRC;
  }
}

export function ensureEngines() {
  if (!all) {
    all = Promise.all(PAGE_ENGINES.map((src) => loadVendor(src)))
      .then(() => {
        configure();
        return true;
      })
      .catch((err) => {
        all = null;
        throw err;
      });
  }
  return all;
}

/* Fire and forget warm start: the download overlaps with the visitor picking
   files, so pressing the run button rarely waits. */
export function warmEngines() {
  ensureEngines().catch(() => {});
}
