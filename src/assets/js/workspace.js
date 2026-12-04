/* ==========================================================================
   SYSUE OFFICE tool workspace controller
   File queue, settings panel, per-file progress and download cards.
   Everything happens in this tab: no fetch, no upload.
   ========================================================================== */

import { formatBytes } from "./engines/util.js";
import { ensureEngines, warmEngines } from "./engines/loader.js";

const root = document.querySelector(".workspace");
if (root) init(root);

function init(workspace) {
  const toolId = workspace.dataset.tool;
  const multiple = workspace.dataset.multiple === "true";

  const dropzone = workspace.querySelector(".dropzone");
  const input = workspace.querySelector("[data-file-input]");
  const list = workspace.querySelector("[data-file-list]");
  const actions = workspace.querySelector("[data-actions]");
  const runBtn = workspace.querySelector("[data-run]");
  const resetBtn = workspace.querySelector("[data-reset]");
  const progress = workspace.querySelector("[data-progress]");
  const bar = workspace.querySelector("[data-progress-bar]");
  const progressText = workspace.querySelector("[data-progress-text]");
  const progressPct = workspace.querySelector("[data-progress-pct]");
  const resultHost = workspace.querySelector("[data-result]");
  const errorHost = workspace.querySelector("[data-error]");
  const params = Array.from(workspace.querySelectorAll("[data-param]"));
  const conditional = Array.from(workspace.querySelectorAll("[data-showif]"));

  let files = [];
  let urls = [];
  let busy = false;
  let rows = [];

  /* --------------------------------------------------------- settings --- */
  const valueOf = (key) => {
    const control = params.find((el) => el.dataset.param === key);
    if (!control) return null;
    return control.type === "checkbox" ? control.checked : control.value;
  };

  function applyConditions() {
    conditional.forEach((el) => {
      let rule;
      try {
        rule = JSON.parse(el.dataset.showif || "{}");
      } catch (_) {
        rule = {};
      }
      const visible = Object.keys(rule).every((key) => {
        const allowed = Array.isArray(rule[key]) ? rule[key] : [rule[key]];
        return allowed.some((v) => String(v) === String(valueOf(key)));
      });
      el.hidden = !visible;
      el.querySelectorAll("input, select, textarea").forEach((control) => {
        control.disabled = !visible;
      });
    });
  }

  params.forEach((control) => {
    control.addEventListener("change", applyConditions);
    control.addEventListener("input", applyConditions);
  });
  applyConditions();

  function collectParams() {
    const out = {};
    params.forEach((control) => {
      const key = control.dataset.param;
      if (!key) return;
      if (control.type === "checkbox") out[key] = control.checked;
      else if (control.type === "number") out[key] = control.value === "" ? "" : Number(control.value);
      else out[key] = control.value;
    });
    return out;
  }

  function missingRequired() {
    for (const control of params) {
      if (!control.required || control.disabled) continue;
      if (!String(control.value || "").trim()) {
        control.focus();
        return control;
      }
    }
    return null;
  }

  /* ------------------------------------------------------------ files --- */
  function extLabel(name) {
    const m = /\.([a-z0-9]{1,5})$/i.exec(name || "");
    return m ? m[1].toUpperCase() : "FILE";
  }

  function renderFiles() {
    list.innerHTML = "";
    rows = [];

    files.forEach((file, index) => {
      const item = document.createElement("li");
      item.className = "file-row";

      const badge = document.createElement("span");
      badge.className = "file-badge";
      badge.textContent = extLabel(file.name);

      const meta = document.createElement("div");
      meta.className = "file-meta";

      const name = document.createElement("div");
      name.className = "file-name";
      name.textContent = file.name;
      name.title = file.name;

      const size = document.createElement("div");
      size.className = "file-size";
      size.textContent = formatBytes(file.size);

      const track = document.createElement("div");
      track.className = "file-progress";
      const fill = document.createElement("span");
      track.append(fill);

      meta.append(name, size, track);

      const state = document.createElement("span");
      state.className = "file-state";
      state.textContent = "Queued";

      const buttons = document.createElement("div");
      buttons.className = "file-actions";
      const remove = document.createElement("button");
      remove.type = "button";
      remove.className = "icon-btn";
      remove.title = "Remove file";
      remove.setAttribute("aria-label", `Remove ${file.name}`);
      remove.textContent = "\u00d7";
      remove.addEventListener("click", () => {
        if (busy) return;
        files.splice(index, 1);
        clearResult();
        renderFiles();
      });
      buttons.append(remove);

      item.append(badge, meta, state, buttons);
      list.append(item);
      rows.push({ el: item, state, fill });
    });

    const has = files.length > 0;
    list.hidden = !has;
    actions.hidden = !has;
  }

  function setRowState(index, status) {
    const row = rows[index];
    if (!row) return;
    row.el.classList.remove("queued", "processing", "done", "failed");
    row.el.classList.add(status);
    row.state.textContent =
      status === "processing" ? "Working" : status === "done" ? "Complete" : status === "failed" ? "Failed" : "Queued";
    if (status === "done") row.fill.style.width = "100%";
  }

  function resetRowStates() {
    rows.forEach((row, i) => {
      setRowState(i, "queued");
      row.fill.style.width = "0";
    });
  }

  function markProgress(pct, label) {
    const text = String(label || "").toLowerCase();
    let active = -1;
    files.forEach((file, i) => {
      if (active === -1 && text.indexOf(file.name.toLowerCase()) !== -1) active = i;
    });
    if (active === -1) {
      active = files.findIndex((f, i) => !rows[i].el.classList.contains("done"));
      if (active === -1) active = files.length - 1;
    }
    for (let i = 0; i < files.length; i++) {
      if (i < active && !rows[i].el.classList.contains("done")) setRowState(i, "done");
    }
    if (rows[active] && !rows[active].el.classList.contains("done")) {
      setRowState(active, "processing");
      rows[active].fill.style.width = `${Math.min(100, Math.max(2, pct))}%`;
    }
  }

  function addFiles(incoming) {
    const picked = Array.from(incoming || []).filter(Boolean);
    if (!picked.length) return;
    warmEngines();
    files = multiple ? files.concat(picked) : picked.slice(0, 1);
    clearResult();
    clearError();
    renderFiles();
    resetRowStates();
  }

  /* Start fetching the engines on the first sign of intent, so the download
     overlaps with the visitor choosing files. */
  ["pointerdown", "focus"].forEach((type) =>
    dropzone.addEventListener(type, warmEngines, { once: true })
  );

  dropzone.addEventListener("click", () => input.click());
  dropzone.addEventListener("keydown", (event) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      input.click();
    }
  });
  input.addEventListener("change", () => {
    addFiles(input.files);
    input.value = "";
  });

  let dragDepth = 0;
  ["dragenter", "dragover"].forEach((type) =>
    dropzone.addEventListener(type, (event) => {
      event.preventDefault();
      if (type === "dragenter") dragDepth++;
      dropzone.classList.add("dragover");
    })
  );
  dropzone.addEventListener("dragleave", () => {
    dragDepth = Math.max(0, dragDepth - 1);
    if (!dragDepth) dropzone.classList.remove("dragover");
  });
  dropzone.addEventListener("drop", (event) => {
    event.preventDefault();
    dragDepth = 0;
    dropzone.classList.remove("dragover");
    addFiles(event.dataTransfer && event.dataTransfer.files);
  });
  window.addEventListener("dragover", (event) => {
    if (event.dataTransfer && Array.from(event.dataTransfer.types || []).includes("Files")) event.preventDefault();
  });
  window.addEventListener("drop", (event) => {
    if (!dropzone.contains(event.target)) event.preventDefault();
  });

  /* --------------------------------------------------------- progress --- */
  function setProgress(pct, label) {
    const value = Math.max(0, Math.min(100, Math.round(pct)));
    bar.style.width = `${value}%`;
    progressPct.textContent = `${value}%`;
    if (label) progressText.textContent = label;
    if (busy) markProgress(value, label);
  }

  function startProgress() {
    progress.hidden = false;
    setProgress(0, "Preparing");
  }

  /* ---------------------------------------------------------- results --- */
  function clearResult() {
    urls.forEach((url) => URL.revokeObjectURL(url));
    urls = [];
    resultHost.innerHTML = "";
  }

  function clearError() {
    errorHost.innerHTML = "";
  }

  function showError(message) {
    const card = document.createElement("div");
    card.className = "error-card";
    card.setAttribute("role", "alert");
    const title = document.createElement("b");
    title.textContent = "Conversion failed";
    const body = document.createElement("span");
    body.textContent = message;
    card.append(title, body);
    errorHost.innerHTML = "";
    errorHost.append(card);
  }

  function showResults(results) {
    clearResult();
    const card = document.createElement("div");
    card.className = "result-card";

    const head = document.createElement("div");
    head.className = "result-head";
    head.textContent = results.length === 1 ? "1 file ready" : `${results.length} files ready`;
    card.append(head);

    const items = document.createElement("ul");
    items.className = "result-list";

    results.forEach((result) => {
      const url = URL.createObjectURL(result.blob);
      urls.push(url);

      const item = document.createElement("li");
      item.className = "result-item";

      const badge = document.createElement("span");
      badge.className = "file-badge";
      badge.textContent = extLabel(result.name);

      const name = document.createElement("span");
      name.className = "name";
      name.textContent = result.name;
      name.title = result.name;

      const size = document.createElement("span");
      size.className = "size";
      size.textContent = formatBytes(result.blob.size);

      const link = document.createElement("a");
      link.className = "btn btn-download";
      link.href = url;
      link.download = result.name;
      link.textContent = "Download";

      item.append(badge, name, size, link);
      items.append(item);
    });

    card.append(items);

    const note = document.createElement("p");
    note.className = "hint";
    note.style.margin = "12px 0 0";
    note.textContent = "Written from this tab. Reloading the page discards the output.";
    card.append(note);

    resultHost.append(card);
  }

  /* -------------------------------------------------------------- run --- */
  runBtn.addEventListener("click", async () => {
    if (busy) return;
    if (!files.length) {
      showError("Choose a file first.");
      return;
    }

    const missing = missingRequired();
    if (missing) {
      const label = workspace.querySelector(`label[for="${missing.id}"]`);
      showError(`${label ? label.textContent.replace(/\s*\*$/, "") : "A required setting"} is required for this tool.`);
      return;
    }

    busy = true;
    runBtn.disabled = true;
    clearResult();
    clearError();
    resetRowStates();
    startProgress();

    try {
      setProgress(4, "Loading conversion engines");
      let runTool;
      try {
        await ensureEngines();
        /* The engine modules read the library globals at import time, so they
           are imported only once those libraries are on the page. */
        ({ runTool } = await import("./engines/dispatch.js"));
      } catch (loadError) {
        throw new Error("The conversion engines could not be downloaded. Check the connection and run the tool again.");
      }
      const results = await runTool(toolId, files, collectParams(), setProgress);
      setProgress(100, "Complete");
      rows.forEach((row, i) => setRowState(i, "done"));
      showResults(results);
    } catch (err) {
      const message = (err && err.message) || "The conversion failed for an unknown reason.";
      rows.forEach((row, i) => {
        if (!row.el.classList.contains("done")) setRowState(i, "failed");
      });
      showError(message);
    } finally {
      busy = false;
      runBtn.disabled = false;
      setTimeout(() => {
        if (!busy) progress.hidden = true;
      }, 1600);
    }
  });

  resetBtn.addEventListener("click", () => {
    if (busy) return;
    files = [];
    renderFiles();
    clearResult();
    clearError();
    progress.hidden = true;
    setProgress(0, "Preparing");
  });
}
