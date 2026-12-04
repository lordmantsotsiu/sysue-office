/* -------------------------------------------------------------------------
   Vendor script loading.
   The conversion engines are UMD bundles served from this origin. They are
   injected on demand, once, and the request is cached so a second tool page in
   the same tab pays nothing.

   Mammoth and JSZip are only needed on this thread when the parse worker is
   unavailable, so the loader normally skips them here and reads them inside
   the worker instead.
   ---------------------------------------------------------------------- */

/* The only vendor path the page itself needs, because pdf.js is told where its
   worker lives rather than discovering it. */
export const PDF_WORKER_SRC = "/vendor/pdf.worker.min.js";

const pending = new Map();

/* Engines that only ever run inside the parse worker. Loading one of them here
   while a worker is available would put a second copy on the main thread,
   which is the thing the split exists to prevent, so it throws instead. */
const workerOnly = new Set();
let workerProbe = null;

export function markWorkerOnly(sources) {
  for (const src of sources) workerOnly.add(src);
}

export function setWorkerProbe(probe) {
  workerProbe = probe;
}

function assertPageEngine(src) {
  if (!workerOnly.has(src) || !workerProbe) return;
  let available = false;
  try {
    available = !!workerProbe();
  } catch (_) {
    available = false;
  }
  if (available) {
    throw new Error(
      `Refusing to load ${src} on the main thread: that engine is parsed in the worker and this copy would be wasted memory.`
    );
  }
}

export function loadVendor(src) {
  assertPageEngine(src);
  if (pending.has(src)) return pending.get(src);
  const request = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.onload = () => resolve(src);
    script.onerror = () => {
      pending.delete(src);
      reject(new Error("Could not load " + src));
    };
    document.head.appendChild(script);
  });
  pending.set(src, request);
  return request;
}

export function vendorLoaded(src) {
  return pending.has(src);
}
