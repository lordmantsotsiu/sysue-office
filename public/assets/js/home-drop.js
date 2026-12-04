/* ==========================================================================
   SYSUE OFFICE home dropzone
   Detects the format of a dropped or selected document and reveals the
   conversions that apply to it. Nothing is read, parsed or uploaded: the file
   handle stays in this tab, and the chosen option opens the workspace for that
   conversion.
   ========================================================================== */

const FORMATS = { pdf: "PDF", docx: "DOCX", xlsx: "XLSX", pptx: "PPTX" };
const ALSO_ACCEPTED = { doc: "docx", xls: "xlsx", csv: "xlsx", ppt: "pptx" };

const card = document.querySelector("[data-home-drop]");
if (card) init(card);

function formatOf(name) {
  const match = /\.([a-z0-9]+)$/i.exec(String(name || ""));
  return match ? match[1].toLowerCase() : "";
}

function formatBytes(bytes) {
  if (!bytes) return "0 KB";
  const units = ["bytes", "KB", "MB", "GB"];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return (bytes / Math.pow(1024, i)).toFixed(i ? 1 : 0) + " " + units[i];
}

function init(root) {
  const zone = root.querySelector("[data-drop-target]");
  const input = root.querySelector("[data-drop-input]");
  const result = root.querySelector("[data-drop-result]");
  const state = root.querySelector("[data-drop-state]");
  const badge = root.querySelector("[data-drop-badge]");
  const nameEl = root.querySelector("[data-drop-name]");
  const sizeEl = root.querySelector("[data-drop-size]");
  const errorEl = root.querySelector("[data-drop-error]");
  const groups = Array.from(root.querySelectorAll("[data-drop-group]"));
  const reset = root.querySelector("[data-drop-reset]");

  const openPicker = () => input.click();

  zone.addEventListener("click", openPicker);
  zone.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      openPicker();
    }
  });

  let depth = 0;
  zone.addEventListener("dragenter", (event) => {
    event.preventDefault();
    depth += 1;
    zone.classList.add("is-over");
  });
  zone.addEventListener("dragover", (event) => {
    event.preventDefault();
    zone.classList.add("is-over");
  });
  zone.addEventListener("dragleave", () => {
    depth = Math.max(0, depth - 1);
    if (!depth) zone.classList.remove("is-over");
  });
  zone.addEventListener("drop", (event) => {
    event.preventDefault();
    depth = 0;
    zone.classList.remove("is-over");
    handle(Array.from(event.dataTransfer.files || []));
  });

  input.addEventListener("change", () => {
    handle(Array.from(input.files || []));
    input.value = "";
  });

  if (reset) {
    reset.addEventListener("click", () => {
      result.hidden = true;
      zone.hidden = false;
      state.textContent = "Ready";
      groups.forEach((group) => {
        group.hidden = true;
      });
      if (errorEl) errorEl.hidden = true;
      zone.focus();
    });
  }

  /* A drop outside the zone would make the browser open the file. */
  ["dragover", "drop"].forEach((type) => {
    window.addEventListener(type, (event) => {
      if (event.target.closest("[data-drop-target]")) return;
      event.preventDefault();
    });
  });

  function handle(files) {
    if (!files.length) return;
    const first = files[0];
    const ext = formatOf(first.name);
    const key = Object.prototype.hasOwnProperty.call(FORMATS, ext)
      ? ext
      : ALSO_ACCEPTED[ext];

    if (!key) {
      showError(
        "That file type is not supported yet. Drop a PDF, DOCX, XLSX or PPTX document, or save it to one of those formats first."
      );
      return;
    }

    if (errorEl) errorEl.hidden = true;
    badge.textContent = FORMATS[key];
    nameEl.textContent =
      files.length > 1 ? first.name + " and " + (files.length - 1) + " more" : first.name;
    sizeEl.textContent =
      FORMATS[key] + " document, " + formatBytes(first.size) + (files.length > 1 ? ", multiple selected" : "");

    groups.forEach((group) => {
      group.hidden = group.dataset.dropGroup !== key;
    });

    zone.hidden = true;
    result.hidden = false;
    state.textContent = FORMATS[key] + " detected";
  }

  function showError(message) {
    if (!errorEl) return;
    errorEl.textContent = message;
    errorEl.hidden = false;
    result.hidden = false;
    zone.hidden = true;
  }
}
