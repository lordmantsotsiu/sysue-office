/* ==========================================================================
   SYSUE OFFICE page bodies
   Home, hub, tool and legal page markup. HTML only: navigation, ads and the
   workspace are wired up by /assets/js/site.js and /assets/js/workspace.js.
   ========================================================================== */

import { SITE, HUBS, TOOLS, toolsForHub, relatedTools, HUB_BY_ID } from "./tools.mjs";
import { TOOL_ANSWERS } from "./answers.mjs";
import { GUIDES, GUIDE_FOR_TOOL, GUIDE_BY_PATH } from "./guides.mjs";
import { adSlot, esc } from "./layout.mjs";

/* ------------------------------------------------------------- primitives */
const firstSentence = (text) => {
  const cut = String(text).split(". ")[0].trim();
  return /[.!?]$/.test(cut) ? cut : cut + ".";
};

const toolCard = (t) => `<a class="card" href="${t.path}">
  <span class="ico">${esc(t.from)} / ${esc(t.to)}</span>
  <h3>${esc(t.title)}</h3>
  <p>${esc(firstSentence(t.summary))}</p>
  <span class="go">Open tool</span>
</a>`;

const hubCard = (hub) => `<div class="hub-card">
  <span class="hub-meta">${toolsForHub(hub.id).length} tools</span>
  <h3>${esc(hub.name)}</h3>
  <p class="small">${esc(hub.blurb)}</p>
  <ul>${toolsForHub(hub)
    .slice(0, 5)
    .map((t) => `<li><a href="${t.path}">${esc(t.title)}</a></li>`)
    .join("")}</ul>
  <p style="margin:14px 0 0"><a href="${hub.path}"><strong>Open ${esc(hub.short)} suite</strong></a></p>
</div>`;

const faqBlock = (faqs) => `<div class="faq">${faqs
  .map((f) => `<details>
  <summary>${esc(f.q)}</summary>
  <p>${esc(f.a)}</p>
</details>`)
  .join("\n")}</div>`;

const breadcrumbBlock = (items) => `<nav class="breadcrumb" aria-label="Breadcrumb">
  ${items
    .map((it, i) =>
      i === items.length - 1
        ? `<span class="crumb-current" aria-current="page">${esc(it.name)}</span>`
        : `<a class="crumb" href="${it.path}">${esc(it.name)}</a><span class="crumb-sep" aria-hidden="true">/</span>`
    )
    .join(" ")}
</nav>`;

const sectionKicker = (text) => `<span class="kicker section-kicker">${esc(text)}</span>`;

/* Answer engine block: one plain paragraph that answers the page question
   before any marketing copy. It sits under the workspace, so it never pushes
   the tool down the page. */
const answerBlock = (tool) => {
  const answer = TOOL_ANSWERS[tool.id];
  if (!answer) return "";
  return `<section class="answer" id="answer">
  <span class="kicker section-kicker">Direct answer</span>
  <h2>${esc(tool.title)}: the short answer</h2>
  <p>${esc(answer)}</p>
  <p class="answer-note">This answer describes the tool on this page. The <a href="/about/#methodology">methodology notes</a> explain how the local execution claim is checked.</p>
</section>`;
};

/* Generative engine block: a comparison an engine can quote, with only
   claims the code proves. The rows are identical on every tool page. */
const COMPARE_ROWS = [
  ["Where the file is processed", "Inside this browser tab, in device memory", "On a remote server you cannot see"],
  ["Upload step", "None. The picker or drop zone reads the file straight into memory", "The file is sent over the network before work starts"],
  ["Server copy of the file", "0 bytes. No bucket, no queue, no content log", "A copy exists on the provider infrastructure"],
  ["Account needed", "Not required", "Often required, sometimes with a daily limit"],
  ["Works offline", "Yes, once the page has loaded", "No. The conversion needs a connection"],
  ["Cost", "Free. Funded by labelled display ads", "Free tier with limits, or a paid plan"]
];

const compareBlock = (tool) => `<section class="section" id="compare">
  <div class="section-head">
    ${sectionKicker("Comparison")}
    <h2>Local-first vs cloud upload</h2>
    <p>${esc(tool.title)} runs on your device. The table shows what changes when a converter uploads the file instead.</p>
  </div>
  <div class="compare-wrap">
    <table class="compare">
      <caption class="sr-only">Local browser processing compared with a cloud upload converter</caption>
      <thead><tr><th scope="col">Item</th><th scope="col">SYSUE Office (local-first)</th><th scope="col">Cloud upload converter</th></tr></thead>
      <tbody>${COMPARE_ROWS.map(
        ([item, local, cloud]) =>
          `<tr><th scope="row">${esc(item)}</th><td class="local">${esc(local)}</td><td>${esc(cloud)}</td></tr>`
      ).join("\n        ")}</tbody>
    </table>
  </div>
</section>`;

/* ------------------------------------------------------------------ param */
function paramField(p) {
  const id = `p-${p.key}`;
  const show = p.showIf ? ` data-showif='${JSON.stringify(p.showIf)}'` : "";

  if (p.type === "checkbox") {
    return `<label class="check" for="${id}"${show}>
  <input type="checkbox" id="${id}" data-param="${p.key}"${p.default ? " checked" : ""}>
  <span>${esc(p.label)}${p.hint ? `<br><span class="hint">${esc(p.hint)}</span>` : ""}</span>
</label>`;
  }

  const control =
    p.type === "select"
      ? `<select class="field" id="${id}" data-param="${p.key}">${p.options
          .map((o) => `<option value="${esc(o.value)}"${String(o.value) === String(p.default) ? " selected" : ""}>${esc(o.label)}</option>`)
          .join("")}</select>`
      : p.type === "number"
      ? `<input class="field" type="number" id="${id}" data-param="${p.key}" value="${esc(p.default)}" min="${p.min ?? 1}" max="${p.max ?? 999}">`
      : `<input class="field" type="${p.type === "password" ? "password" : "text"}" id="${id}" data-param="${p.key}" value="${esc(p.default || "")}"${p.required ? " required" : ""} autocomplete="off">`;

  return `<div class="param-group"${show}>
  <label class="param-label" for="${id}">${esc(p.label)}${p.required ? " *" : ""}</label>
  ${control}
  ${p.hint ? `<span class="hint">${esc(p.hint)}</span>` : ""}
</div>`;
}

/* -------------------------------------------------------------- workspace */
function workspace(tool) {
  const accept =
    tool.hub === "pdf"
      ? ".pdf,application/pdf"
      : tool.hub === "word"
      ? ".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      : tool.hub === "excel"
      ? ".xlsx,.xls,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      : ".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation";

  const runLabel = tool.id.startsWith("merge")
    ? `Merge ${tool.from === "DOCX" ? "Word documents" : "files"}`
    : tool.id === "split-pdf"
    ? "Split PDF"
    : tool.id === "protect-pdf"
    ? "Protect PDF"
    : tool.id === "unlock-pdf"
    ? "Unlock PDF"
    : tool.id === "watermark-pdf"
    ? "Watermark PDF"
    : tool.id === "compress-pdf"
    ? "Compress PDF"
    : `Convert to ${tool.to === "DOCX" ? "Word" : tool.to === "XLSX" ? "Excel" : tool.to === "PPTX" ? "PowerPoint" : tool.to === "CSV" ? "CSV" : "PDF"}`;

  const multiple = tool.multiple;
  const exts =
    tool.hub === "pdf" ? "PDF" : tool.hub === "word" ? "DOCX" : tool.hub === "excel" ? "XLSX, XLS" : "PPTX";

  return `<section class="workspace" data-tool="${tool.id}" data-multiple="${multiple}" data-run-label="${esc(runLabel)}">
  <div class="workspace-body">
    <div class="workspace-main">
      <div class="dropzone" role="button" tabindex="0" aria-label="Choose files or drop them here">
        <div class="dz-ico" aria-hidden="true">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="square"><path d="M12 16V4"/><path d="m7 9 5-5 5 5"/><path d="M3 16v4h18v-4"/></svg>
        </div>
        <h3><span class="drop-only">Drop ${multiple ? "files" : "a file"} into this panel</span><span class="tap-only">Tap to select ${multiple ? "documents" : "a document"}</span></h3>
        <p><span class="drop-only">Or click to select from your device. Files are read locally and never transmitted.</span><span class="tap-only">Opens your device file picker. Files are read locally and never transmitted.</span></p>
        <div class="formats"><span>${esc(exts)}</span><span>${multiple ? "Multiple files" : "Single file"}</span><span>No size limit</span></div>
      </div>
      <input type="file" hidden data-file-input accept="${accept}"${multiple ? " multiple" : ""}>
      <ul class="file-list" data-file-list hidden></ul>

      <div class="workspace-actions" data-actions hidden>
        <button class="btn btn-primary btn-lg" type="button" data-run>${esc(runLabel)}</button>
        <button class="btn btn-ghost btn-lg" type="button" data-reset>Clear queue</button>
      </div>

      <div class="progress-wrap" data-progress hidden>
        <div class="progress-track"><div class="progress-bar" data-progress-bar></div></div>
        <div class="progress-label"><span data-progress-text>Preparing</span><span data-progress-pct>0%</span></div>
      </div>

      <div data-result></div>
      <div data-error></div>
    </div>

    <aside class="workspace-side">
      <div class="panel">
        <h3>Settings</h3>
        <div data-params>
          ${
            tool.params && tool.params.length
              ? tool.params.map(paramField).join("\n")
              : '<p class="hint" style="margin:0">No settings for this tool. Add files and run.</p>'
          }
        </div>
      </div>

      <div class="privacy-note">
        <span class="mark" aria-hidden="true">Local</span>
        <span><b>In-tab processing.</b> ${esc(tool.title)} runs against files already in this tab. Nothing is uploaded, stored or shared.</span>
      </div>

      ${adSlot("sidebar")}
    </aside>
  </div>
</section>`;
}

/* -------------------------------------------------------------------- home */
const siteFaqs = [
  {
    q: "Where do my files go?",
    a: "Nowhere. The browser reads the file from disk into memory, the conversion engines run against that buffer, and the result is written to a temporary URL that exists only in this tab. Closing or reloading the page discards everything."
  },
  {
    q: "Do I need an account or a subscription?",
    a: "No. Every tool is free, unwatermarked and unlimited. The suite is funded by the advertising slots placed around the workspace, not by user data."
  },
  {
    q: "Which formats are supported?",
    a: "PDF, Word (.docx), Excel (.xlsx, .xls, .csv) and PowerPoint (.pptx). The suite converts between those formats, merges, splits, compresses, watermarks, protects and unlocks PDFs, and exports spreadsheets to CSV."
  },
  {
    q: "How large can a file be?",
    a: "There is no server limit because no server receives the file. The practical ceiling is the memory available to your browser tab, which handles documents of tens of megabytes on a current laptop."
  },
  {
    q: "Does anything break if the connection drops?",
    a: "No. Every engine is loaded with the page, so conversions keep working offline. Nothing in the workspace makes a network request."
  }
];

/* ------------------------------------------------------------- home hero */
const DROP_FORMATS = [
  { key: "pdf", from: "PDF", hub: "/pdf-tools/" },
  { key: "docx", from: "DOCX", hub: "/word-tools/" },
  { key: "xlsx", from: "XLSX", hub: "/excel-tools/" },
  { key: "pptx", from: "PPTX", hub: "/powerpoint-tools/" }
];

/* Formats read in consumer terms, not as file extensions. */
const DROP_NAMES = { PDF: "PDF", DOCX: "Word", XLSX: "Excel", PPTX: "PowerPoint", CSV: "CSV" };

/* Same-format operations read better as a task than as a pair of formats. */
const DROP_TASKS = {
  "merge-pdf": "Combine files",
  "merge-word": "Combine documents",
  "split-pdf": "Extract pages",
  "compress-pdf": "Reduce size",
  "watermark-pdf": "Add a watermark",
  "protect-pdf": "Add a password",
  "unlock-pdf": "Remove a password"
};

function dropIcon() {
  return `<svg class="drop-ico" width="34" height="34" viewBox="0 0 24 24" fill="none" aria-hidden="true" focusable="false">
          <path d="M13.5 2.5H6.5A1.5 1.5 0 0 0 5 4v16a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 20V8z" stroke="currentColor" stroke-width="1.2"/>
          <path d="M13.5 2.5V8H19" stroke="currentColor" stroke-width="1.2"/>
          <path d="M12 17v-5m0 0-2.2 2.2M12 12l2.2 2.2" stroke="currentColor" stroke-width="1.2"/>
        </svg>`;
}

function dropGroup(fmt) {
  const tools = TOOLS.filter((t) => t.from === fmt.from);
  const ordered = tools.filter((t) => t.to !== t.from).concat(tools.filter((t) => t.to === t.from));
  const shown = ordered.slice(0, 6);

  const options = shown
    .map((tool) => {
      const label =
        DROP_TASKS[tool.id] ||
        (DROP_NAMES[tool.from] || tool.from) + " to " + (DROP_NAMES[tool.to] || tool.to);
      return `<a class="drop-option" href="${tool.path}"><span class="drop-option-label">${esc(label)}</span><span class="drop-option-out">${esc(tool.to)}</span></a>`;
    })
    .join("");

  const more =
    ordered.length > shown.length
      ? `<a class="drop-option drop-option-more" href="${fmt.hub}"><span class="drop-option-label">All ${esc(fmt.from)} tools</span><span class="drop-option-out">${tools.length}</span></a>`
      : "";

  return `<div class="drop-group" data-drop-group="${fmt.key}" hidden>${options}${more}</div>`;
}

function trustBadges() {
  const items = [
    { label: "100% client-side", sub: "Every engine runs in the tab" },
    { label: "Zero server storage", sub: "No file is retained anywhere" },
    { label: "Memory only", sub: "Nothing is written to disk" }
  ];

  return `<ul class="trust-badges">
          ${items
            .map(
              (item) => `<li class="trust-badge">
            <span class="trust-mark" aria-hidden="true"></span>
            <span class="trust-label">${esc(item.label)}</span>
            <span class="trust-sub">${esc(item.sub)}</span>
          </li>`
            )
            .join("\n          ")}
        </ul>`;
}

export function homeBody() {
  return `<main>
<section class="hero">
  <div class="container hero-grid">
    <div class="hero-copy">
      <span class="eyebrow">Private by design</span>
      <h1>Every document tool, in one browser tab</h1>
      <p class="hero-lead">
        Convert, merge, split and protect PDF, Word, Excel and PowerPoint files without an upload
        queue. Drop a document and the suite reads its format, then offers the conversions that
        apply to it.
      </p>
      <div class="hero-cta">
        <a class="btn btn-ghost btn-lg" href="#all-tools">Browse all twenty tools</a>
      </div>
      <p class="hero-note">No account, no watermark, and no file size ceiling set by a server quota.</p>
    </div>

    <div class="hero-stage">
      <div class="drop-card" data-home-drop>
        <div class="drop-head">
          <span class="drop-head-kicker">Start a conversion</span>
          <span class="drop-head-state" data-drop-state aria-live="polite">Ready</span>
        </div>

        <div class="drop-zone" data-drop-target role="button" tabindex="0" aria-label="Choose a document or drop it here">
          ${dropIcon()}
          <p class="drop-title drop-only">Drop a document here</p>
          <p class="drop-title tap-only">Tap to select a document</p>
          <p class="drop-sub drop-only">PDF, DOCX, XLSX or PPTX. Detected in this tab, never uploaded.</p>
          <p class="drop-sub tap-only">PDF, DOCX, XLSX or PPTX from your device. Detected in this tab, never uploaded.</p>
          <span class="btn btn-primary drop-cta"><span class="drop-only">Choose a file</span><span class="tap-only">Select a file</span></span>
          <input class="drop-input" type="file" accept=".pdf,.docx,.xlsx,.pptx" multiple data-drop-input>
        </div>

        <div class="drop-detect" data-drop-result hidden>
          <div class="drop-file">
            <span class="file-badge" data-drop-badge>PDF</span>
            <div class="drop-file-meta">
              <div class="file-name" data-drop-name></div>
              <div class="file-size" data-drop-size></div>
            </div>
          </div>
          <p class="drop-prompt">Choose a conversion</p>
          <div class="drop-options">${DROP_FORMATS.map(dropGroup).join("\n            ")}</div>
          <p class="drop-error" data-drop-error hidden></p>
          <button class="btn btn-quiet drop-reset" type="button" data-drop-reset>Choose a different file</button>
        </div>
      </div>

      ${trustBadges()}
    </div>
  </div>
</section>

<div class="container">
  <div class="stat-bar">
    <div class="stat"><div class="stat-v">20</div><div class="stat-k">Tools</div></div>
    <div class="stat"><div class="stat-v">4</div><div class="stat-k">Format families</div></div>
    <div class="stat"><div class="stat-v">0 B</div><div class="stat-k">Uploaded per file</div></div>
    <div class="stat"><div class="stat-v">0</div><div class="stat-k">Accounts required</div></div>
  </div>
</div>

<div class="container">${adSlot("leaderboard")}</div>

<section class="section">
  <div class="container">
    <div class="section-head">
      ${sectionKicker("Suites")}
      <h2>Four suites, twenty tools, one execution model</h2>
      <p>Each suite groups the operations performed most often, with contextual settings in the workspace panel and a direct download when processing finishes.</p>
    </div>
    <div class="hub-grid">${HUBS.map(hubCard).join("\n")}</div>
  </div>
</section>

<div class="container">${adSlot("midpage")}</div>

<section class="section section-alt">
  <div class="container">
    <div class="section-head">
      ${sectionKicker("Architecture")}
      <h2>How in-tab conversion works</h2>
      <p>Three stages, none of which puts your document on a network.</p>
    </div>
    <div class="card-grid">
      <div class="card"><span class="ico">01</span><h3>File enters memory</h3><p>The picker or drop handler hands the bytes to JavaScript as an ArrayBuffer. There is no multipart form and no storage bucket in the path.</p></div>
      <div class="card"><span class="ico">02</span><h3>Engine processes it</h3><p>pdf-lib, pdf.js, Mammoth, SheetJS, PptxGenJS and jsPDF operate on that buffer inside the tab, with progress reported per file.</p></div>
      <div class="card"><span class="ico">03</span><h3>You take the result</h3><p>The output is written to a local object URL and downloaded from this tab. Reloading the page removes every trace of it.</p></div>
    </div>
  </div>
</section>

<section class="section" id="all-tools">
  <div class="container">
    <div class="section-head">
      ${sectionKicker("Tool index")}
      <h2>Every tool in the suite</h2>
      <p>Twenty tools, all free, all unwatermarked, all executed on your device.</p>
    </div>
    <div class="tool-cards">${TOOLS.map(toolCard).join("\n")}</div>
  </div>
</section>

<section class="section" id="guides">
  <div class="container">
    <div class="section-head">
      ${sectionKicker("Guides")}
      <h2>Task guides for the jobs that bring people here</h2>
      <p>Each guide answers a workflow question in full paragraphs, then opens the tool that performs the work.</p>
    </div>
    <div class="card-grid">
      ${GUIDES.map(
        (guide) => `<a class="card" href="${guide.path}">
  <span class="ico">Guide</span>
  <h3>${esc(guide.title)}</h3>
  <p>${esc(guide.description)}</p>
  <span class="go">Read guide</span>
</a>`
      ).join("\n")}
    </div>
  </div>
</section>

<section class="section" id="under-the-hood">
  <div class="container">
    <div class="section-head">
      ${sectionKicker("Under the hood")}
      <h2>Architecture and security, in inspectable detail</h2>
      <p>The guarantees are built into the page, not promised in a policy. Expand an item to read how execution, retention and the attack surface actually work.</p>
    </div>
    <div class="arch">
      <details class="arch-item">
        <summary>
          <span class="arch-index">01</span>
          <span class="arch-main"><span class="arch-title">Processing model</span><span class="arch-hint">Six engines loaded with the page, no network calls</span></span>
          <span class="arch-toggle" aria-hidden="true"></span>
        </summary>
        <div class="arch-body">
          <div class="engine-table">
            <div class="engine-row"><b>PDF read and write</b><span>pdf-lib, pdf.js</span></div>
            <div class="engine-row"><b>Word read</b><span>Mammoth</span></div>
            <div class="engine-row"><b>Word write</b><span>docx</span></div>
            <div class="engine-row"><b>Excel</b><span>SheetJS</span></div>
            <div class="engine-row"><b>PowerPoint write</b><span>PptxGenJS</span></div>
            <div class="engine-row"><b>PDF typesetting</b><span>jsPDF</span></div>
            <div class="engine-row accent"><b>Network transfer per conversion</b><span>0 bytes</span></div>
          </div>
        </div>
      </details>
      <details class="arch-item">
        <summary>
          <span class="arch-index">02</span>
          <span class="arch-main"><span class="arch-title">Storage and retention</span><span class="arch-hint">What exists on the server, and what happens to a file</span></span>
          <span class="arch-toggle" aria-hidden="true"></span>
        </summary>
        <div class="arch-body">
          <div class="spec-rows">
            <div class="spec-row"><span class="spec-k">Upload endpoints</span><span class="spec-v">0</span></div>
            <div class="spec-row"><span class="spec-k">Server-side storage</span><span class="spec-v">0 bytes</span></div>
            <div class="spec-row"><span class="spec-k">Accounts, quotas, watermarks</span><span class="spec-v">None</span></div>
            <div class="spec-row"><span class="spec-k">Server logs of document content</span><span class="spec-v">None</span></div>
          </div>
          <p style="margin-top:16px">A file is read from disk into an ArrayBuffer inside the tab, converted against that buffer, and handed back as a local object URL. Reloading or closing the page releases every trace of it.</p>
        </div>
      </details>
      <details class="arch-item">
        <summary>
          <span class="arch-index">03</span>
          <span class="arch-main"><span class="arch-title">Security posture</span><span class="arch-hint">Why there is no document store to breach</span></span>
          <span class="arch-toggle" aria-hidden="true"></span>
        </summary>
        <div class="arch-body">
          <p>There is no upload form, no object bucket and no database of documents, so a breach has no file archive to reach. The suite is served as static assets, which means the only data on the server is the page itself.</p>
          <p>Conversion code runs in the browser sandbox under the same-origin rules of the tab. Documents never cross the network, so there is no transport layer to intercept and no queue where a file could wait.</p>
        </div>
      </details>
    </div>
  </div>
</section>

<section class="section section-alt">
  <div class="container">
    <div class="section-head">
      ${sectionKicker("Operations")}
      <h2>Questions that decide whether a converter is usable</h2>
    </div>
    ${faqBlock(siteFaqs)}
    <div class="format-strip" style="margin-top:26px">
      <span class="format-chip"><b>PDF</b> merge, split, compress, protect, unlock, watermark</span>
      <span class="format-chip"><b>DOCX</b> to PDF, Excel, PowerPoint, merge</span>
      <span class="format-chip"><b>XLSX</b> to Word, PowerPoint, PDF, CSV</span>
      <span class="format-chip"><b>PPTX</b> to Word, Excel, PDF</span>
    </div>
  </div>
</section>
</main>`;
}

export function homeSchema() {
  return [
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      "@id": SITE.origin + "/#faq",
      url: SITE.origin + "/",
      mainEntity: siteFaqs.map((f) => ({
        "@type": "Question",
        name: f.q,
        acceptedAnswer: { "@type": "Answer", text: f.a }
      }))
    },
    {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: SITE.name,
      applicationCategory: "BusinessApplication",
      operatingSystem: "Any (browser-based)",
      url: SITE.origin + "/",
      description: SITE.description,
      offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      publisher: { "@id": SITE.origin + "/#organization" },
      inLanguage: "en"
    }
  ];
}

/* -------------------------------------------------------------------- hub */
export function hubBody(hub) {
  const tools = toolsForHub(hub.id);

  return `<main>
<div class="container crumb-bar">${breadcrumbBlock([{ name: "Home", path: "/" }, { name: hub.name }])}</div>

<section class="section" style="padding-top:6px">
  <div class="container">
    <div class="tool-head">
      <span class="eyebrow">${esc(hub.name)} / ${tools.length} tools</span>
      <h1>${esc(hub.name)}</h1>
      <p>${esc(hub.blurb)} Every operation runs in this tab: no upload, no storage, no account.</p>
      <div class="tool-tags">${hub.keywords.map((k) => `<span class="tag">${esc(k)}</span>`).join("")}<span class="tag local">Zero upload</span></div>
    </div>

    ${adSlot("leaderboard")}

    <div class="tool-cards" style="margin-top:26px">${tools.map(toolCard).join("\n")}</div>

    ${adSlot("midpage")}

    <div class="section-head" style="margin-top:38px">
      ${sectionKicker("Operating principles")}
      <h2>Why ${esc(hub.short.toLowerCase())} workflows run here</h2>
      <p>${esc(SITE.description)}</p>
    </div>

    <div class="card-grid">
      <div class="card"><span class="ico">Data</span><h3>No endpoint to breach</h3><p>The application has no upload route, no document database and no retention window. There is nothing to subpoena or misconfigure.</p></div>
      <div class="card"><span class="ico">Speed</span><h3>No queue to wait in</h3><p>Processing starts when the file is selected, because the only machine in the path is the one on your desk.</p></div>
      <div class="card"><span class="ico">Cost</span><h3>No bandwidth to charge for</h3><p>Advertising covers hosting. Conversion cost lands on the device doing the work, which keeps the tools free.</p></div>
    </div>
  </div>
</section>
</main>`;
}

/* -------------------------------------------------------------------- tool */
export function toolBody(tool) {
  const hub = HUB_BY_ID[tool.hub];
  const related = relatedTools(tool, 6);

  return `<main>
<div class="container crumb-bar">
  ${breadcrumbBlock([
    { name: "Home", path: "/" },
    { name: hub.name, path: hub.path },
    { name: tool.title }
  ])}
</div>

<section class="section" style="padding-top:8px">
  <div class="container tool-layout">
    <div class="tool-main">
      <div class="tool-head">
        <h1>${esc(tool.h1)}</h1>
        <p>${esc(tool.summary)}</p>
        <div class="tool-tags">
          <span class="tag">${esc(tool.from)} to ${esc(tool.to)}</span>
          <span class="tag">Free</span>
          <span class="tag">No watermark</span>
          <span class="tag">No account</span>
          <span class="tag local">Files stay on this device</span>
        </div>
      </div>

      ${workspace(tool)}

      ${answerBlock(tool)}

      ${adSlot("download")}

      <section class="section" style="padding:36px 0 0" id="how">
        <div class="section-head">${sectionKicker("Procedure")}<h2>How to ${esc(tool.title.replace(/ Online.*$/, "").toLowerCase())}</h2></div>
        <div class="card-grid">
          ${tool.steps
            .map((s, i) => `<div class="card"><span class="ico">0${i + 1}</span><h3>Step ${i + 1}</h3><p>${esc(s)}</p></div>`)
            .join("")}
        </div>
      </section>

      ${compareBlock(tool)}

      ${adSlot("leaderboard")}

      <section class="section" style="padding:36px 0 0" id="faq">
        <div class="section-head">${sectionKicker("Reference")}<h2>${esc(tool.title)}: questions and answers</h2></div>
        ${faqBlock(tool.faqs)}
      </section>

      <section class="section" style="padding:36px 0 0">
        <div class="section-head">
          <h2>Related tools</h2>
          <p>More ${esc(hub.short)} operations, each with the same on-device processing. <a href="${hub.path}">See all ${esc(hub.short)} tools</a>.</p>
        </div>
        <div class="related">${related.map((t) => `<a href="${t.path}">${esc(t.title)}</a>`).join("")}</div>
        ${toolGuide(tool)}
        <p class="small" style="margin-top:18px">Result wrong or the file failed? <a href="/contact/">Send feedback</a> with the tool name and browser version.</p>
      </section>
    </div>

    <aside class="tool-aside">
      <div class="panel">
        <h3>Privacy guarantee</h3>
        <p class="small" style="margin:0">
          <strong>${esc(tool.title)}</strong> executes entirely in this browser tab. The file is read from
          disk into memory, converted by JavaScript engines, and written back to a local download link.
          No byte leaves your machine.
        </p>
      </div>
      <div class="panel">
        <h3>${esc(hub.name)}</h3>
        <ul>
          ${toolsForHub(hub.id)
            .map(
              (t) =>
                `<li><a href="${t.path}"${t.id === tool.id ? ' aria-current="page"' : ""}>${esc(t.title)}</a></li>`
            )
            .join("")}
        </ul>
      </div>
      <div class="panel">
        <h3>Other suites</h3>
        <ul>
          ${HUBS.filter((h) => h.id !== hub.id)
            .map((h) => `<li><a href="${h.path}">${esc(h.name)}</a></li>`)
            .join("")}
        </ul>
      </div>
    </aside>
  </div>
</section>
</main>`;
}

/* One guide link on the tool page, for tasks that have a written workflow.
   The map lives in guides.mjs, so the guide and the tool cannot drift. */
function toolGuide(tool) {
  const path = GUIDE_FOR_TOOL[tool.id];
  const guide = path ? GUIDE_BY_PATH[path] : null;
  if (!guide) return "";
  return `<p class="small" style="margin-top:18px">Read the task guide: <a href="${guide.path}">${esc(guide.title)}</a></p>`;
}

/* ------------------------------------------------------------ legal pages */
function legalShell(kicker, title, description, updated, body) {
  return `<main>
<div class="container crumb-bar">${breadcrumbBlock([{ name: "Home", path: "/" }, { name: title }])}</div>
<section class="section" style="padding-top:6px">
  <div class="container">
    <div class="section-head">
      ${sectionKicker(kicker)}
      <h1>${esc(title)}</h1>
      <p>${esc(description)}</p>
    </div>
    <div class="legal-doc">
      <div class="legal-meta">Effective ${esc(updated)} / ${esc(SITE.legalName)}</div>
      ${body}
    </div>
  </div>
</section>
</main>`;
}

export function privacyBody() {
  return legalShell(
    "Legal",
    "Privacy Policy",
    "What this site can and cannot see, written against the architecture rather than a retention schedule.",
    "13 December 2026",
    `<h2>1. Document contents</h2>
      <p>Documents opened in any SYSUE Office tool are read from your device into browser memory. They are not transmitted, because the application contains no upload endpoint. There is no document database, object store or log that could hold your file, and no employee or contractor of ${esc(SITE.legalName)} can access it.</p>
      <h2>2. What leaves your browser</h2>
      <ul>
        <li>Requests for the page, stylesheet, scripts and advertising units. These carry standard web metadata such as IP address, user agent and the page requested.</li>
        <li>Advertising requests placed by Google AdSense inside the labelled slots on each page.</li>
      </ul>
      <p>No request carries file names, file contents, thumbnails or conversion output. Conversion runs inside your browser tab, so the privacy guarantee above holds whether ads load or not.</p>
      <h2>3. Google AdSense display advertising</h2>
      <p>This site is funded by display advertising. We use Google AdSense, publisher ID <code>ca-pub-7041956902065638</code> (<code>pub-7041956902065638</code>), to serve manual responsive display ad units. One responsive unit, unit ID <code>7772529179</code>, is placed in each labelled ad slot on the page. Auto ads are switched off, so Google does not insert ads anywhere outside those slots.</p>
      <p>Google loads its ad script from its own servers when a page loads. That script reads the page address and then requests an ad from Google. Google and its advertising partners choose the ad, serve it and measure it. We do not receive your personal data from Google, and we cannot see which ad you were shown.</p>
      <p>Advertisements are labelled. They are not endorsed by us and they are not part of any tool.</p>
      <h2>4. Cookies and browser storage used for ads</h2>
      <p>The conversion tools do not set cookies and do not require an account. The ad code is different. Google and its partners may store and read cookies, local storage, or similar identifiers in your browser to do these jobs:</p>
      <ul>
        <li><strong>Deliver ads.</strong> Choose which ad to show, and limit how often the same ad repeats.</li>
        <li><strong>Personalise ads.</strong> Use earlier visits to other sites to pick ads that may interest you, where the law allows it and where you have not opted out.</li>
        <li><strong>Measure performance.</strong> Count impressions and clicks, and report on how a campaign performed.</li>
        <li><strong>Prevent fraud and invalid traffic.</strong> Detect automated requests and other activity that would make ad statistics unreliable.</li>
      </ul>
      <p>These identifiers belong to Google and its partners, not to us. We do not read them, we do not join them to anything, and we keep no profile of you. Where the law requires consent, usually in the European Economic Area, the United Kingdom and Switzerland, Google shows a consent message before it serves personalised ads. Blocking or clearing the ad cookies does not affect any conversion tool.</p>
      <h2>5. How to manage ad and cookie choices</h2>
      <ul>
        <li><strong>Google ad settings.</strong> Turn off personalised advertising, or see and remove the interest categories linked to your Google account, in My Ad Center at <a href="https://myadcenter.google.com/" rel="nofollow noopener" target="_blank">myadcenter.google.com</a>, or in Ad Settings at <a href="https://adssettings.google.com/" rel="nofollow noopener" target="_blank">adssettings.google.com</a>.</li>
        <li><strong>Google ad cookies and partner opt out.</strong> Google explains how it uses cookies in advertising, and how to opt out of personalised ads from Google and from many of its partners, at <a href="https://policies.google.com/technologies/ads" rel="nofollow noopener" target="_blank">policies.google.com/technologies/ads</a>.</li>
        <li><strong>Your browser.</strong> Every major browser lets you block third party cookies, delete stored cookies and site data, and browse in a private window that clears them when it closes. Your browser help pages describe the exact steps.</li>
        <li><strong>Ad blockers.</strong> An ad blocker that stops the Google ad script will stop the ads. Every tool keeps working.</li>
      </ul>
      <p>If you opt out of personalised advertising you may still see ads. They are then chosen from context, such as the page you are on, rather than from your history.</p>
      <h2>6. Google sign in</h2>
      <p>Sign in with Google is optional. Every tool works without an account. The Google sign in script loads only after you click the sign in button. Your browser then talks to Google, and Google returns an ID token. The page decodes the basic profile fields from that token inside your browser. No call about your account is made to us.</p>
      <ul>
        <li><strong>Fields stored.</strong> Name, email address, profile picture link and the token expiry time.</li>
        <li><strong>Where it is stored.</strong> In your browser local storage, under the key <code>sysue.auth</code>, for this site only. The site keeps no server database, so none of these fields is written to a server or copied to us.</li>
        <li><strong>When it is deleted.</strong> The stored session is removed when the expiry time passes, when you click the signed in button to sign out, or when you clear site data in your browser.</li>
      </ul>
      <p>The token is decoded for display only. The signed in state changes the button label and nothing else. No document name, document content or conversion output is added to the stored session.</p>
      <h2>7. Retention</h2>
      <p>Converted files exist only as temporary object URLs inside the tab that created them. Reloading or closing the page discards them. We retain no copy at any point.</p>
      <h2>8. Your rights</h2>
      <p>Because document data never reaches us, access, correction, portability and erasure requests cannot apply to it. For advertising data, the controller is Google. Use the ad settings and opt out links in section 5, or write to <a href="/contact/">the contact address</a> for questions about the pages you visited or the advertising served. We will respond within a reasonable period.</p>
      <h2>9. Changes</h2>
      <p>Material changes to this policy will be published on this page with a new effective date.</p>`
  );
}

export function termsBody() {
  return legalShell(
    "Legal",
    "Terms of Service",
    "The conditions that apply when you use the SYSUE Office tools.",
    "10 December 2026",
    `<h2>1. Acceptance of these terms</h2>
      <p>By using ${esc(SITE.name)} you accept these terms. If you do not accept them, do not use the site. These terms apply to every page and every tool in the suite.</p>
      <h2>2. Licence</h2>
      <p>We grant you a personal, non-exclusive, revocable licence to use the tools for lawful document processing. You may use the output commercially. You may not resell the service itself, attempt to place it behind a metered paywall, or present it as your own product.</p>
      <h2>3. Files stay in your browser</h2>
      <p>Every conversion runs inside your browser tab. The tools read your file from your device, convert it in browser memory and return a download. No file is sent to us, and no copy is stored on a server. This is also why we cannot recover a file, inspect a conversion or restore lost output.</p>
      <ul>
        <li><strong>Your responsibility.</strong> You must keep your own copy of every source file and every result. The tab can run out of memory, and a reload discards all output.</li>
        <li><strong>Your rights.</strong> You must have the right to open, convert and use each file you process.</li>
        <li><strong>Check the output.</strong> Conversion fidelity is approximate for complex layouts. Review the result before you rely on it.</li>
      </ul>
      <h2>4. Google sign in</h2>
      <p>Sign in with Google is optional. Every tool works without an account. If you sign in, Google returns an ID token and the page stores the basic profile fields in your browser local storage under the key <code>sysue.auth</code>. The stored fields are your name, email address, profile picture link and the token expiry time. The session is removed when it expires, when you sign out, or when you clear site data. The site keeps no server database. The <a href="/privacy/">Privacy Policy</a> describes this in full.</p>
      <h2>5. Acceptable use</h2>
      <ul>
        <li>Do not process material you have no right to access, including documents protected by a password you were not given.</li>
        <li>Do not use the tools to infringe copyright, distribute unlawful content or circumvent a technical measure you are not authorised to remove.</li>
        <li>Do not attempt to interfere with the site, its advertising or other users.</li>
      </ul>
      <h2>6. No warranty</h2>
      <p>The tools are provided on an as-is basis. Conversion fidelity depends on the source document and on browser memory. We do not warrant that output will be byte-identical to the original layout or suitable for a particular regulatory purpose. Keep your source files.</p>
      <h2>7. Limitation of liability</h2>
      <p>To the maximum extent permitted by law, ${esc(SITE.legalName)} is not liable for indirect or consequential loss, loss of data or loss of profit arising from use of the site. Nothing in these terms limits liability that cannot lawfully be limited.</p>
      <h2>8. Advertising</h2>
      <p>The service is funded by display advertising. Advertisements are placed in labelled slots and are not endorsed by us.</p>
      <h2>9. Changes to these terms</h2>
      <p>We may update these terms. A material change is published on this page with a new effective date. If you keep using the site after that date, the new terms apply.</p>
      <h2>10. Governing law</h2>
      <p>These terms are governed by the laws of the Republic of South Africa. Disputes are subject to the jurisdiction of its courts.</p>`
  );
}

export function aboutBody() {
  return legalShell(
    "Company",
    "About SYSUE Office",
    "A document suite built on one constraint: the file never leaves the machine that opened it.",
    "11 November 2026",
    `<h2>What this is</h2>
      <p>${esc(SITE.name)} (${esc(SITE.domain)}) is a portfolio of free, local-first browser utilities under ${esc(SITE.legalName)}, the SYSUE conglomerate. It covers twenty operations across PDF, Word, Excel and PowerPoint, from merging contracts to exporting a spreadsheet as CSV, and every file stays on the user's device.</p>
      <h2>Why it exists</h2>
      <p>Most online converters work by uploading your file to a server, converting it there and returning a link. That model requires trust in a retention policy, a deletion schedule and the security of somebody else's infrastructure. It also creates a copy of your document you cannot see.</p>
      <p>This suite removes the upload step. Parsing, conversion and file writing are performed by JavaScript engines loaded with the page. The only copy of the file is the one your browser holds while the tab is open.</p>
      <h2>How it is built</h2>
      <ul>
        <li><strong>Static delivery.</strong> The site is prerendered HTML, one stylesheet and pre-bundled engines. There is no application server and no database.</li>
        <li><strong>Client engines.</strong> pdf-lib and pdf.js for PDF, Mammoth and docx for Word, SheetJS for Excel, PptxGenJS for PowerPoint, jsPDF for typesetting.</li>
        <li><strong>Structural advertising.</strong> Labelled ad slots with reserved dimensions, placed outside the interaction path so the workspace never shifts.</li>
      </ul>
      <h2 id="methodology">Methodology</h2>
      <p>Each claim on this site is testable from the page itself.</p>
      <ul>
        <li><strong>No upload endpoint.</strong> The application has no route that accepts a file. Open the browser developer tools, select the Network panel, then run a conversion. It shows no document request.</li>
        <li><strong>Local engines.</strong> The conversion libraries ship with the page from this domain and run against an in-memory copy of the file. Their names are listed above and in the home page architecture section.</li>
        <li><strong>No retention.</strong> The output is a temporary object URL inside the tab. Reloading or closing the page ends it, and nothing is written to a server.</li>
        <li><strong>Visible limits.</strong> Where a format cannot be read, such as a scanned PDF without a text layer, the workspace reports it. The copy does not claim OCR that the code does not run.</li>
      </ul>
      <p>Advertising and Google sign in are the only third party services. The ad slots are labelled, and the <a href="/privacy/">Privacy Policy</a> explains what those services receive.</p>
      <h2>Limits we state plainly</h2>
      <p>Scanned PDFs without a text layer cannot be converted to text or spreadsheets without OCR, and the tools report that instead of inventing content. Layout fidelity for complex Word and PowerPoint files is approximate, because a browser engine re-typesets what it reads. Documents that require more memory than the tab can allocate will fail, and the workspace says so.</p>
      <h2>Company</h2>
      <p>${esc(SITE.legalName)}, trading as ${esc(SITE.name)}. Correspondence is handled through the <a href="/contact/">contact page</a>.</p>`
  );
}

export function contactBody() {
  return legalShell(
    "Company",
    "Contact",
    "Support, corrections and legal correspondence for SYSUE Office.",
    "11 November 2026",
    `<h2>Support</h2>
      <p>Email <a href="mailto:admin@sysueoffice.com">admin@sysueoffice.com</a> with the tool name, the browser and version, and the error text shown in the workspace. Do not attach confidential documents; describe the problem instead.</p>
      <h2>What we can help with</h2>
      <ul>
        <li>Conversions that fail or produce an unexpected file type.</li>
        <li>Password-protected PDFs where the password is known to you.</li>
        <li>Accessibility problems in the workspace interface.</li>
        <li>Advertising, privacy and data questions.</li>
      </ul>
      <h2>What we cannot help with</h2>
      <p>We cannot recover a lost PDF password, and we cannot inspect a file you converted, because no copy of it exists outside your browser.</p>
      <h2>Legal and press</h2>
      <p>Legal notices and press enquiries go to the same address with the subject line <em>Legal</em> or <em>Press</em>. ${esc(SITE.legalName)} responds to formal notices within five business days.</p>
      <h2>Operator</h2>
      <p>${esc(SITE.legalName)}<br>${esc(SITE.domain)}</p>`
  );
}
