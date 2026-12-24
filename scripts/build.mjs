/* ==========================================================================
   SYSUE OFFICE static build
   1. vendor the browser builds of the local conversion engines
   2. copy the site assets
   3. emit HTML for the home page, four hubs and every tool
   4. emit sitemap.xml, robots.txt, favicon.ico and 404
   Output: ./public  (deployable as static assets)
   ========================================================================== */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { SITE, HUBS, TOOLS, HUB_BY_ID } from "../src/tools.mjs";
import { renderPage } from "../src/layout.mjs";
import { homeBody, homeSchema, hubBody, toolBody, privacyBody, termsBody, aboutBody, contactBody } from "../src/pages.mjs";
import { hubSchema, toolSchemas, companyPageSchema } from "../src/schema.mjs";
import { TOOL_ANSWERS } from "../src/answers.mjs";
import { GUIDES, GUIDE_TOOLS, guideBody, guideIndexBody, guideSchema, guideIndexSchema } from "../src/guides.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "public");
const nm = (p) => path.join(root, "node_modules", p);

/* ------------------------------------------------------ origin override ---
   Canonical links, Open Graph, Twitter cards, JSON-LD, the sitemap, robots.txt
   and the llms.txt links all read SITE.origin at render time. A staging deploy
   can name its own host with --origin=https://stage.example.com (or ORIGIN_URL)
   and the production build keeps https://sysueoffice.com. */
const ORIGIN = normalizeOrigin(
  process.argv.slice(2).find((arg) => arg.startsWith("--origin="))?.slice(9) ??
    process.env.ORIGIN_URL ??
    ""
);

function normalizeOrigin(value) {
  const trimmed = String(value).trim().replace(/\/+$/, "");
  if (!trimmed) return SITE.origin;
  if (!/^https?:\/\/[^/\s]+$/i.test(trimmed)) {
    throw new Error(`invalid origin "${trimmed}": expected https://host[:port] with no path`);
  }
  return trimmed;
}

/* The production host, captured before any override, so the preflight can tell
   a staging build from a production one. */
const PRODUCTION_ORIGIN = SITE.origin;
if (ORIGIN !== SITE.origin) SITE.origin = ORIGIN;

/* ------------------------------------------------------- deployment base ---
   Sources reference assets and pages from the domain root: href="/privacy/",
   src="/assets/js/site.js", url("/assets/fonts/..."). That is correct on a
   domain root and wrong on a GitHub Pages project site, which serves from
   /<repository>/ . Pass --base=/<repository>/ (or BASE_PATH) and every emitted
   root absolute reference is prefixed at build time. The default leaves the
   output untouched, so a domain root build stays byte for byte the same. */
const BASE = normalizeBase(
  process.argv.slice(2).find((arg) => arg.startsWith("--base="))?.slice(7) ??
    process.env.BASE_PATH ??
    "/"
);

function normalizeBase(value) {
  const trimmed = String(value).trim();
  if (!trimmed || trimmed === "/") return "/";
  return "/" + trimmed.replace(/^\/+|\/+$/g, "") + "/";
}

function applyBase(text) {
  if (BASE === "/") return text;
  return text
    .replace(/(\s(?:href|src|action|poster)=["'])\//g, `$1${BASE}`)
    .replace(/(url\(["']?)\//g, `$1${BASE}`)
    .replace(/(["'])\/vendor\//g, `$1${BASE}vendor/`);
}

/* Rewrite the copied tree too: the stylesheet carries font URLs and the engine
   loader carries the vendored library URLs. Third party bundles are skipped. */
function rewriteTree(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== "vendor") rewriteTree(file);
      continue;
    }
    if (!/\.(html|css|js)$/i.test(entry.name)) continue;
    const text = fs.readFileSync(file, "utf8");
    const next = applyBase(text);
    if (next !== text) fs.writeFileSync(file, next);
  }
}

const VENDOR = [
  ["pdf-lib/dist/pdf-lib.min.js", "pdf-lib.min.js"],
  ["pdfjs-dist/build/pdf.min.js", "pdf.min.js"],
  ["pdfjs-dist/build/pdf.worker.min.js", "pdf.worker.min.js"],
  ["mammoth/mammoth.browser.min.js", "mammoth.browser.min.js"],
  ["xlsx/dist/xlsx.full.min.js", "xlsx.full.min.js"],
  ["pptxgenjs/dist/pptxgen.bundle.js", "pptxgen.bundle.js"],
  ["docx/dist/index.umd.cjs", "docx.umd.js"],
  ["jspdf/dist/jspdf.umd.min.js", "jspdf.umd.min.js"],
  ["html2canvas/dist/html2canvas.min.js", "html2canvas.min.js"],
  ["dompurify/dist/purify.min.js", "purify.min.js"],
  ["jszip/dist/jszip.min.js", "jszip.min.js"]
];

function copyDir(from, to) {
  fs.mkdirSync(to, { recursive: true });
  for (const entry of fs.readdirSync(from, { withFileTypes: true })) {
    const src = path.join(from, entry.name);
    const dst = path.join(to, entry.name);
    if (entry.isDirectory()) copyDir(src, dst);
    else fs.copyFileSync(src, dst);
  }
}

function write(rel, content) {
  const file = path.join(out, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, content);
  return rel;
}

function dirPage(rel, html) {
  // pretty URLs: /pdf-tools/merge-pdf/index.html
  const clean = rel.endsWith("/") ? rel : rel.replace(/\.html$/, "/");
  write(path.join(clean, "index.html"), html);
  // Return the URL path, not the file path: path.join uses backslashes on
  // Windows and this value is read back into sitemap.xml.
  return clean;
}

/* ------------------------------------------------------------------ build */
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

let bytes = 0;
for (const [src, dest] of VENDOR) {
  const from = nm(src);
  if (!fs.existsSync(from)) throw new Error(`missing vendor source: ${src}`);
  fs.mkdirSync(path.join(out, "vendor"), { recursive: true });
  fs.copyFileSync(from, path.join(out, "vendor", dest));
  bytes += fs.statSync(from).size;
}
console.log(`vendor: ${VENDOR.length} libraries (${(bytes / 1024 / 1024).toFixed(1)} MB)`);

copyDir(path.join(root, "src", "assets"), path.join(out, "assets"));

/* --------------------------------------------------------------- favicon */
/* Icon source files live in src/assets and are copied with the assets.
   Browsers and crawlers look for /favicon.ico at the site root, so place a
   copy there as well. */
fs.copyFileSync(path.join(out, "assets", "favicon.ico"), path.join(out, "favicon.ico"));

/* ----------------------------------------------------------------- pages */
const pages = [];

/* home */
pages.push(
  dirPage(
    "/",
    renderPage({
      title: `${SITE.name}: Free PDF, Word, Excel and PowerPoint Tools`,
      bodyClass: "home",
      description: SITE.description,
      path: "/",
      schema: homeSchema(),
      body: homeBody(),
      scripts: [{ src: "/assets/js/home-drop.js" }]
    })
  )
);

/* hubs */
for (const hub of HUBS) {
  pages.push(
    dirPage(
      hub.path,
      renderPage({
        title: `${hub.name}: Free and Fully Local | ${SITE.name}`,
        description: hub.blurb + " No upload, no account, no watermark. Conversion runs entirely in your browser.",
        path: hub.path,
        activeHub: hub.id,
        schema: hubSchema(hub),
        body: hubBody(hub)
      })
    )
  );
}

/* tools */
for (const tool of TOOLS) {
  const hub = HUB_BY_ID[tool.hub];
  pages.push(
    dirPage(
      tool.path,
      renderPage({
        title: `${tool.h1} | ${SITE.name}`,
        description: tool.meta || tool.summary.slice(0, 175),
        path: tool.path,
        activeHub: tool.hub,
        schema: toolSchemas(tool),
        body: toolBody(tool),
        scripts: [{ src: "/assets/js/workspace.js" }]
      })
    )
  );
}

/* ------------------------------------------------------------ legal pages */
const LEGAL = [
  {
    path: "/privacy/",
    title: "Privacy Policy",
    description: "How SYSUE Office handles documents, data and advertising. Document contents never leave the browser.",
    body: privacyBody
  },
  {
    path: "/terms/",
    title: "Terms of Service",
    description: "Terms covering use of the SYSUE Office document conversion tools.",
    body: termsBody
  },
  {
    path: "/about/",
    title: "About SYSUE Office",
    description:
      "About the SYSUE Office portfolio of local-first browser utilities: how files stay on your device and how each privacy claim is verified.",
    body: aboutBody,
    schema: () =>
      companyPageSchema("/about/", "AboutPage", "About SYSUE Office", "How SYSUE Office runs every document tool inside the browser and why files never reach a server.")
  },
  {
    path: "/contact/",
    title: "Contact",
    description: "Support, legal and press contact details for SYSUE Office.",
    body: contactBody,
    schema: () =>
      companyPageSchema("/contact/", "ContactPage", "Contact", "Support, legal and press contact details for the SYSUE Office document suite.")
  }
];

for (const page of LEGAL) {
  pages.push(
    dirPage(
      page.path,
      renderPage({
        title: `${page.title} | ${SITE.name}`,
        description: page.description,
        path: page.path,
        schema: page.schema ? page.schema() : [],
        body: page.body(),
        bodyClass: "legal"
      })
    )
  );
}

/* -------------------------------------------------------------- guides ---
   A small static guide layer. The pages hold prose only, so they use the same
   shell, ad slots and CSP as every other page. The index is written first so
   the guide breadcrumbs always have a live parent. */
pages.push(
  dirPage(
    "/guides/",
    renderPage({
      title: `Task Guides for Document Work | ${SITE.name}`,
      description:
        "Short task guides for combining Word documents, converting Word tables to Excel and preparing a report pack to send. Each guide ends at the tool that does the work.",
      path: "/guides/",
      schema: guideIndexSchema(),
      body: guideIndexBody(),
      bodyClass: "legal"
    })
  )
);

for (const guide of GUIDES) {
  pages.push(
    dirPage(
      guide.path,
      renderPage({
        title: `${guide.title} | ${SITE.name}`,
        description: guide.description,
        path: guide.path,
        schema: guideSchema(guide),
        body: guideBody(guide),
        bodyClass: "legal"
      })
    )
  );
}

/* ------------------------------------------------------------ 404 + misc */
write(
  "404.html",
  renderPage({
    title: `Page not found | ${SITE.name}`,
    description: "That tool page could not be found.",
    path: "/404.html",
    schema: [],
    body: `<main><section class="section"><div class="container center">
      <h1>404: this page is not in the suite</h1>
      <p>The link may be out of date. Every working tool is listed on the home page.</p>
      <p><a class="btn btn-primary" href="/">Back to ${SITE.name}</a></p>
    </div></section></main>`
  })
);

/* Machine-readable summary for generative search engines. */
/* GitHub Pages runs Jekyll unless this marker is present. */
write(".nojekyll", "");

write(
  "llms.txt",
  `# ${SITE.name}\n\n` +
    `> ${SITE.description}\n\n` +
    `SYSUE Office is a document conversion suite that runs 100% locally in the ` +
    `browser tab. Files are read from disk into browser RAM, converted by ` +
    `JavaScript engines already present in the page, and returned as a download. ` +
    `There is no upload endpoint, no server-side storage and no account.\n\n` +
    `## Entity\n\n` +
    `- Name: ${SITE.name}\n` +
    `- Legal name: ${SITE.legalName}\n` +
    `- Website: ${SITE.origin}/\n` +
    `- Positioning: a portfolio of free, local-first browser utilities under the ${SITE.legalName} (SYSUE) conglomerate, where files stay on the user's device.\n` +
    `- Methodology: ${SITE.origin}/about/#methodology\n` +
    `- Official profile: https://linkedin.com/company/sysueoffice\n` +
    `- Official profile: https://www.instagram.com/sysueoffice\n` +
    `- Privacy: ${SITE.origin}/privacy/\n\n` +
    `## Execution guarantees\n\n` +
    `- Processing location: browser RAM on the user's device\n` +
    `- Data uploaded per conversion: 0 bytes\n` +
    `- Server-side storage: 0 bytes\n` +
    `- Account required: no\n` +
    `- Cost: free, no watermark\n\n` +
    `## Tools\n\n` +
    TOOLS.map((tool) => `- [${tool.title}](${SITE.origin}${tool.path}): ${tool.summary}`).join("\n") +
    `\n\n## Hubs\n\n` +
    HUBS.map((hub) => `- [${hub.name}](${SITE.origin}${hub.path}): ${hub.blurb}`).join("\n") +
    `\n\n## Site\n\n` +
    `- [Home](${SITE.origin}/)\n` +
    `- [Privacy policy](${SITE.origin}/privacy/)\n` +
    `- [Terms of service](${SITE.origin}/terms/)\n` +
    `- [About](${SITE.origin}/about/)\n` +
    `- [Contact](${SITE.origin}/contact/)\n\n` +
    `## Guides\n\n` +
    GUIDES.map((guide) => `- [${guide.title}](${SITE.origin}${guide.path}): ${guide.description}`).join("\n") +
    `\n`
);

write(
  "robots.txt",
  `User-agent: *\nAllow: /\n\nSitemap: ${SITE.origin}/sitemap.xml\n`
);

/* ----------------------------------------------------------------- ads.txt ---
   AdSense reads the publisher list from the host root. Ship the file written
   in src/ads.txt, or an empty file, so /ads.txt never answers 404. An empty
   file is valid: it says the site sells no ad inventory directly. */
const adsSource = path.join(root, "src", "ads.txt");
if (fs.existsSync(adsSource)) {
  write("ads.txt", fs.readFileSync(adsSource, "utf8"));
} else {
  write("ads.txt", "");
}
console.log(`ads.txt: ${fs.existsSync(adsSource) ? "copied from src/ads.txt" : "empty file written"}`);

/* --------------------------------------------------------------- sitemap ---
   Scan the built tree instead of trusting a hand kept list. A pretty page is a
   directory that holds index.html, and its canonical URL is that directory.
   The 404 page answers every missing path, so it stays out. Assets, vendor
   bundles and dot files never end in index.html, so they cannot enter. */
function scanPages(dir, prefix = "/") {
  const urls = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name.startsWith(".")) continue;
    const rel = prefix + entry.name;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === "vendor" || entry.name === "assets") continue;
      urls.push(...scanPages(full, rel + "/"));
    } else if (entry.name === "index.html") {
      urls.push(rel.slice(0, -"index.html".length));
    }
  }
  return urls;
}

const sitemapPaths = scanPages(out).sort();

/* Absolute loc, with the optional deployment base in front of the path. */
function loc(p) {
  return SITE.origin + BASE + p.slice(1);
}

/* Escape the five XML characters. Paths are plain ASCII today, so this only
   protects a future page name that carries an ampersand. */
function xml(text) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const today = new Date().toISOString().slice(0, 10);
write(
  "sitemap.xml",
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    sitemapPaths
      .map((p) => `  <url><loc>${xml(loc(p))}</loc><lastmod>${today}</lastmod></url>`)
      .join("\n") +
    `\n</urlset>\n`
);

rewriteTree(out);

/* --------------------------------------------------------------- preflight ---
   Validate the tree that was just written. A staging build must not carry the
   production host, because those URLs would point crawlers and share cards at
   the live site instead of the preview. */
function walk(dir, found = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(file, found);
    else found.push(file);
  }
  return found;
}

const failures = [];
const REQUIRED_ROOT = ["404.html", "sitemap.xml", "robots.txt", "llms.txt", "ads.txt", ".nojekyll", "favicon.ico"];
const REQUIRED_ASSETS = [
  "assets/css/site.css",
  "assets/js/site.js",
  "assets/js/engines/loader.js",
  "assets/js/engines/parse-worker.js",
  "assets/logo-crest.png",
  "assets/icon-32.png",
  "assets/icon-192.png",
  "assets/icon-512.png",
  "assets/apple-touch-icon.png",
  "vendor/pdf-lib.min.js"
];

for (const rel of REQUIRED_ROOT) {
  if (!fs.existsSync(path.join(out, rel))) failures.push(`missing root file: ${rel}`);
}
for (const rel of REQUIRED_ASSETS) {
  if (!fs.existsSync(path.join(out, rel))) failures.push(`missing asset: ${rel}`);
}
for (const rel of pages) {
  if (!fs.existsSync(path.join(out, rel, "index.html"))) failures.push(`missing page: ${rel}index.html`);
}

/* ---------------------------------------------------------- icon guard ---
   The crest icon set is easy to break from the outside: a layout edit can drop
   a link tag, a bad export can empty a file, and a truncated PNG still opens in
   some viewers. Each icon is checked for presence, byte size, format header and
   the pixel size its filename promises. Every page head must then point at all
   four icons, and the structured data must name the 512 pixel one. */
const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/* Icon paths in built HTML carry the deployment base, while the files on disk
   do not. This turns a source path into the href a page must hold. */
function withBase(rel) {
  return BASE === "/" ? rel : `${BASE.slice(0, -1)}${rel}`;
}

const ICONS = [
  { file: "favicon.ico", href: "/favicon.ico", min: 1000, kind: "ico" },
  /* The 32 pixel icon rides inside the ICO, so no page links it alone. */
  { file: "assets/icon-32.png", href: "/assets/icon-32.png", min: 300, kind: "png", width: 32, height: 32, head: false },
  { file: "assets/icon-192.png", href: "/assets/icon-192.png", min: 2000, kind: "png", width: 192, height: 192 },
  { file: "assets/icon-512.png", href: "/assets/icon-512.png", min: 10000, kind: "png", width: 512, height: 512 },
  {
    file: "assets/apple-touch-icon.png",
    href: "/assets/apple-touch-icon.png",
    min: 2000,
    kind: "png",
    width: 180,
    height: 180
  }
];

const HEAD_ICONS = ICONS.filter((icon) => icon.head !== false);

/* A PNG is valid here only when the signature opens it, the IHDR chunk names
   the expected square size, and the IEND chunk closes it. A cut file has no
   IEND, so a partial download cannot pass as a good icon. */
function checkPng(name, buffer, width, height) {
  if (!buffer.subarray(0, 8).equals(PNG_MAGIC)) {
    failures.push(`icon is not a PNG: ${name}`);
    return;
  }
  if (buffer.subarray(12, 16).toString("latin1") !== "IHDR") {
    failures.push(`icon has no IHDR chunk: ${name}`);
    return;
  }
  const foundWidth = buffer.readUInt32BE(16);
  const foundHeight = buffer.readUInt32BE(20);
  if (foundWidth !== width || foundHeight !== height) {
    failures.push(`icon is ${foundWidth}x${foundHeight}, expected ${width}x${height}: ${name}`);
  }
  if (buffer.length < 8 || buffer.subarray(buffer.length - 8, buffer.length - 4).toString("latin1") !== "IEND") {
    failures.push(`icon is truncated, no IEND chunk at the end: ${name}`);
  }
}

/* An ICO header names the type, the layer count and the offset of each layer.
   A layer that points past the end of the file is a broken icon even when the
   byte size looks plausible. */
function checkIco(name, buffer) {
  if (buffer.length < 22) {
    failures.push(`icon is too short to hold an ICO header: ${name}`);
    return;
  }
  if (buffer.readUInt16LE(0) !== 0) failures.push(`icon ICO header reserved field is not 0: ${name}`);
  if (buffer.readUInt16LE(2) !== 1) failures.push(`icon ICO header type is not 1 (icon): ${name}`);
  const count = buffer.readUInt16LE(4);
  if (count < 1) {
    failures.push(`icon holds no image layers: ${name}`);
    return;
  }
  if (6 + count * 16 > buffer.length) {
    failures.push(`icon directory runs past the end of the file: ${name}`);
    return;
  }
  const sizes = [];
  for (let i = 0; i < count; i += 1) {
    const at = 6 + i * 16;
    const width = buffer[at] === 0 ? 256 : buffer[at];
    const height = buffer[at + 1] === 0 ? 256 : buffer[at + 1];
    const size = buffer.readUInt32LE(at + 8);
    const offset = buffer.readUInt32LE(at + 12);
    if (size === 0) failures.push(`icon layer ${i} is empty: ${name}`);
    if (offset + size > buffer.length) failures.push(`icon layer ${i} runs past the end of the file: ${name}`);
    if (width !== height) failures.push(`icon layer ${i} is not square (${width}x${height}): ${name}`);
    sizes.push(width);
  }
  for (const size of [16, 32, 48]) {
    if (!sizes.includes(size)) failures.push(`icon has no ${size} pixel layer: ${name}`);
  }
}

for (const icon of ICONS) {
  const file = path.join(out, icon.file);
  if (!fs.existsSync(file)) {
    failures.push(`missing icon: ${icon.file}`);
    continue;
  }
  const buffer = fs.readFileSync(file);
  if (buffer.length === 0) {
    failures.push(`icon is empty: ${icon.file}`);
    continue;
  }
  if (buffer.length < icon.min) {
    failures.push(`icon is ${buffer.length} bytes, expected at least ${icon.min}: ${icon.file}`);
  }
  if (icon.kind === "png") checkPng(icon.file, buffer, icon.width, icon.height);
  else checkIco(icon.file, buffer);
}

/* Every page head must hold exactly one link for each icon, and that link must
   state its sizes. A missing tag breaks the tab icon or the home screen icon,
   and two tags for one icon make the browser pick at random. */
const pageFiles = walk(out).filter((file) => file.endsWith(".html"));
for (const file of pageFiles) {
  const text = fs.readFileSync(file, "utf8");
  const where = path.relative(out, file).split(path.sep).join("/");
  const tags = [...text.matchAll(/<link\b[^>]*>/gi)].map((match) => match[0]);
  for (const icon of HEAD_ICONS) {
    const href = withBase(icon.href);
    const hits = tags.filter((tag) => (tag.match(/\bhref="([^"]*)"/) || [])[1] === href);
    if (hits.length !== 1) {
      failures.push(`page ${where} holds ${hits.length} link tags for ${icon.href}, expected 1`);
    } else if (!/\bsizes="[^"]+"/.test(hits[0])) {
      failures.push(`icon link ${icon.href} on ${where} has no sizes attribute`);
    }
  }
  if (text.includes("favicon.svg")) {
    failures.push(`page ${where} still points at the removed favicon.svg`);
  }
}

/* The structured data names the 512 pixel icon as the page image. A stale or
   foreign URL there would send crawlers and share cards to the wrong file. */
const SCHEMA_ICON = `${SITE.origin}/assets/icon-512.png`;
let schemaIconPages = 0;
for (const file of pageFiles) {
  const text = fs.readFileSync(file, "utf8");
  if (!text.includes("primaryImageOfPage")) continue;
  const where = path.relative(out, file).split(path.sep).join("/");
  if (!text.includes(SCHEMA_ICON)) {
    failures.push(`page ${where} primaryImageOfPage does not name ${SCHEMA_ICON}`);
  } else {
    schemaIconPages += 1;
  }
}
if (!schemaIconPages) failures.push(`no page structured data names ${SCHEMA_ICON}`);

/* ------------------------------------------------------------ AdSense ---
   The publisher ID sits in src/tools.mjs. While it is empty no page may load
   the ad script. Once it is set, every page must load it with that client ID
   and ads.txt must name the same publisher, because AdSense reads the seller
   list from the host root. */
const ADSENSE_LINE = `google.com, ${SITE.adsense.replace(/^ca-/, "")}, DIRECT, f08c47fec0942fa0`;
const ADSENSE_TAG = `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${SITE.adsense}" crossorigin="anonymous"></script>`;
/* One key per slot family. A slot with no id of its own uses the shared
   default, the same rule src/layout.mjs applies when it writes the markup. */
const AD_KEYS = ["leaderboard", "midpage", "sidebar", "download"];
const AD_DEFAULT = String((SITE.adsenseUnits || {}).default || "").trim();
const AD_UNITS = Object.fromEntries(
  AD_KEYS.map((key) => [key, String((SITE.adsenseUnits || {})[key] || "").trim() || AD_DEFAULT])
);
const AD_LIVE = AD_KEYS.filter((key) => AD_UNITS[key]);
if (SITE.adsense && !/^ca-pub-\d{16}$/.test(SITE.adsense)) {
  failures.push(`SITE.adsense is not a publisher ID like ca-pub-0000000000000000: "${SITE.adsense}"`);
}
if (SITE.adsense) {
  const adsTxt = fs.existsSync(path.join(out, "ads.txt")) ? fs.readFileSync(path.join(out, "ads.txt"), "utf8") : "";
  if (!adsTxt.split(/\r?\n/).some((line) => line.trim() === ADSENSE_LINE)) {
    failures.push(`ads.txt must hold this line: ${ADSENSE_LINE}`);
  }
  for (const file of pageFiles) {
    const text = fs.readFileSync(file, "utf8");
    const where = path.relative(out, file).split(path.sep).join("/");
    if (!text.includes(ADSENSE_TAG)) failures.push(`page ${where} does not load the AdSense script tag`);
    if (!/<head>[\s\S]*adsbygoogle\.js[\s\S]*<\/head>/.test(text)) {
      failures.push(`page ${where} loads the AdSense script outside the head`);
    }
    if (!text.includes(`name="google-adsense-account" content="${SITE.adsense}"`)) {
      failures.push(`page ${where} has no google-adsense-account meta tag`);
    }
  }

  /* A unit id is ten digits. Each placed slot must then carry an ins element
     with that client and unit id, or the box stays a placeholder and earns
     nothing. The regex reads the whole aside, so a missing ins is caught even
     when the placeholder copy is gone. */
  for (const key of AD_LIVE) {
    const unit = AD_UNITS[key];
    if (!/^\d{10}$/.test(unit)) {
      failures.push(`SITE.adsenseUnits.${key} is not a ten digit unit id: "${unit}"`);
      continue;
    }
    const aside = new RegExp(`<aside class="ad-slot[^"]*" id="ad-container-${key}"[\\s\\S]*?</aside>`, "g");
    for (const file of pageFiles) {
      const text = fs.readFileSync(file, "utf8");
      const where = path.relative(out, file).split(path.sep).join("/");
      for (const block of text.match(aside) || []) {
        if (!block.includes(`data-ad-client="${SITE.adsense}"`) || !block.includes(`data-ad-slot="${unit}"`)) {
          failures.push(`page ${where} slot ${key} has no ad unit for ${unit}`);
        }
      }
    }
  }
} else {
  for (const file of pageFiles) {
    if (!fs.readFileSync(file, "utf8").includes("adsbygoogle.js")) continue;
    const where = path.relative(out, file).split(path.sep).join("/");
    failures.push(`page ${where} loads the AdSense script but SITE.adsense is empty`);
  }
}

/* -------------------------------------------------------------------- CSP ---
   vercel.json is the only place the site sets its Content-Security-Policy, so
   a header edit is the whole policy. Read it back: while ads are on, every
   host the ad script needs must still sit in the directive that loads it, or
   the browser blocks the request and the slot stays empty. The second half
   guards the policy itself, so a later edit cannot quietly open inline or
   eval script, plugins or framing. */
const CSP_REQUIRED = {
  "script-src": [
    "https://pagead2.googlesyndication.com",
    "https://*.googlesyndication.com",
    "https://adservice.google.com",
    "https://*.doubleclick.net",
    "https://www.google.com"
  ],
  "img-src": [
    "https://pagead2.googlesyndication.com",
    "https://*.googlesyndication.com",
    "https://*.doubleclick.net",
    "https://ep1.adtrafficquality.google",
    "https://ep2.adtrafficquality.google"
  ],
  "connect-src": ["https://pagead2.googlesyndication.com", "https://*.googlesyndication.com"],
  "frame-src": [
    "https://googleads.g.doubleclick.net",
    "https://tpc.googlesyndication.com",
    "https://*.googlesyndication.com",
    "https://ep2.adtrafficquality.google",
    "https://www.google.com"
  ]
};

function cspHeader() {
  const file = path.join(root, "vercel.json");
  if (!fs.existsSync(file)) {
    failures.push("vercel.json is missing, so the site ships no CSP");
    return "";
  }
  let config;
  try {
    config = JSON.parse(fs.readFileSync(file, "utf8"));
  } catch (error) {
    failures.push(`vercel.json does not parse as JSON: ${error.message}`);
    return "";
  }
  for (const rule of config.headers || []) {
    for (const header of rule.headers || []) {
      if (String(header.key).toLowerCase() === "content-security-policy") return String(header.value);
    }
  }
  return "";
}

const cspValue = cspHeader();
if (!cspValue) {
  failures.push("vercel.json sets no Content-Security-Policy header");
} else {
  const directives = new Map();
  for (const part of cspValue.split(";")) {
    const [name, ...sources] = part.trim().split(/\s+/).filter(Boolean);
    if (name) directives.set(name.toLowerCase(), sources);
  }
  if (SITE.adsense) {
    for (const [name, hosts] of Object.entries(CSP_REQUIRED)) {
      const sources = directives.get(name) || [];
      for (const host of hosts) {
        if (!sources.includes(host)) failures.push(`CSP ${name} does not allow ${host}, which AdSense needs`);
      }
    }
  }
  const script = directives.get("script-src") || [];
  if (script.includes("'unsafe-inline'")) failures.push("CSP script-src allows 'unsafe-inline'");
  if (script.includes("'unsafe-eval'")) failures.push("CSP script-src allows 'unsafe-eval'");
  if (!(directives.get("object-src") || []).includes("'none'")) failures.push("CSP object-src is not 'none'");
  if (!(directives.get("frame-ancestors") || []).includes("'none'")) {
    failures.push("CSP frame-ancestors is not 'none'");
  }
}

/* -------------------------------------------------------- redirect guard ---
   vercel.json sends a guessed cross-hub path, a real tool slug under a hub
   that does not hold it, to the tool's real page. That list is static and
   copied by hand, so read it back from src/tools.mjs: every tool must be
   reachable from the three other hubs in both slash forms, every destination
   must be a page this build wrote, and no source may sit on a page the site
   really serves, or the CDN answers a redirect where content exists.
   The guard only reports; it never rewrites vercel.json. */
const vercelFile = path.join(root, "vercel.json");
const builtPages = new Set(pages);
if (fs.existsSync(vercelFile)) {
  let config = null;
  try {
    config = JSON.parse(fs.readFileSync(vercelFile, "utf8"));
  } catch {
    /* cspHeader() already fails the build on a file that does not parse. */
  }
  if (config) {
    const rules = Array.isArray(config.redirects) ? config.redirects : [];
    const bySource = new Map();
    for (const rule of rules) {
      const source = typeof rule.source === "string" ? rule.source : "";
      if (!source.startsWith("/")) {
        failures.push(`vercel.json redirect source is not a path: ${JSON.stringify(rule.source)}`);
        continue;
      }
      if (bySource.has(source)) failures.push(`vercel.json redirects the same source twice: ${source}`);
      bySource.set(source, rule);
    }

    const expected = new Map();
    for (const tool of TOOLS) {
      const slug = tool.path.split("/").filter(Boolean).pop();
      for (const hub of HUBS) {
        const wrong = `/${hub.path.split("/").filter(Boolean)[0]}/${slug}/`;
        if (wrong === tool.path) continue;
        expected.set(wrong, tool.path);
        expected.set(wrong.slice(0, -1), tool.path);
      }
    }

    for (const [source, destination] of expected) {
      const rule = bySource.get(source);
      if (!rule) {
        failures.push(`vercel.json has no redirect for the guessed path ${source}`);
        continue;
      }
      if (rule.destination !== destination) {
        failures.push(`vercel.json sends ${source} to ${rule.destination}, expected ${destination}`);
      }
      if (rule.permanent !== true) failures.push(`vercel.json redirect is not permanent: ${source}`);
    }

    for (const [source, rule] of bySource) {
      const destination = typeof rule.destination === "string" ? rule.destination : "";
      if (builtPages.has(source)) failures.push(`vercel.json redirect covers a built page: ${source}`);
      if (source === destination) failures.push(`vercel.json redirect points at itself: ${source}`);
      if (!builtPages.has(destination)) {
        failures.push(`vercel.json redirect lands on no built page: ${source} -> ${destination}`);
      }
      const bare = source.endsWith("/") ? source.slice(0, -1) : source;
      if (!bySource.has(bare) || !bySource.has(`${bare}/`)) {
        failures.push(`vercel.json redirect has no matching slash form: ${bare}`);
      }
      const onDisk = source.slice(BASE === "/" ? 1 : BASE.replace(/\/$/, "").length);
      if (onDisk && fs.existsSync(path.join(out, onDisk))) {
        failures.push(`vercel.json redirect covers a path the build writes: ${source}`);
      }
    }
  }
}

/* The sitemap is read back from disk, so a truncated or stale file fails the
   build. It must hold every page in the tree, once each, and no asset URL. */
const sitemapFile = path.join(out, "sitemap.xml");
if (fs.existsSync(sitemapFile)) {
  const text = fs.readFileSync(sitemapFile, "utf8");
  const locs = [...text.matchAll(/<loc>([^<]*)<\/loc>/g)].map((match) => match[1]);
  if (locs.length !== pages.length) {
    failures.push(`sitemap lists ${locs.length} URLs, expected ${pages.length}`);
  }
  if (locs.length > 50000) failures.push(`sitemap exceeds the 50000 URL limit: ${locs.length}`);
  if (!text.startsWith('<?xml version="1.0" encoding="UTF-8"?>')) {
    failures.push("sitemap is missing the XML declaration");
  }
  if (!text.trimEnd().endsWith("</urlset>")) failures.push("sitemap does not close urlset");
  if (new Set(locs).size !== locs.length) failures.push("sitemap holds duplicate URLs");
  if (!locs.includes(loc("/"))) failures.push("sitemap does not list the home page");
  for (const suffix of ["404", ".html", ".png", ".ico", ".xml", ".css", ".js"]) {
    if (locs.some((url) => url.includes(suffix))) {
      failures.push(`sitemap holds a non-page URL (${suffix})`);
    }
  }
  for (const rel of pages) {
    if (!locs.includes(loc(rel))) failures.push(`sitemap is missing page: ${rel}`);
  }
  const foreign = locs.filter((url) => !url.startsWith(`${SITE.origin}${BASE}`));
  if (foreign.length) failures.push(`sitemap holds foreign URLs: ${foreign.slice(0, 3).join(", ")}`);
}

/* Only an origin override makes production URLs wrong. A base path on its own
   still publishes the production canonical host. */
/* Engine split guard. Mammoth and JSZip are parsed inside the worker, so the
   page must not list them. The loader module is imported for real here, so
   this checks the shipped list rather than a copy of it. */
const loader = await import(
  pathToFileURL(path.join(root, "src", "assets", "js", "engines", "loader.js")).href
);
const workerSource = fs.readFileSync(path.join(root, "src", "assets", "js", "engines", "parse-worker.js"), "utf8");
const workerLibs = [...workerSource.matchAll(/requireLib\("([^"]+)"\)/g)].map((match) => match[1]);
const pageLibs = loader.PAGE_ENGINES.map((src) => src.split("/").pop());
/* SheetJS is parsed in the worker and also used by the page to write .xlsx
   output, so it is on both sides by design. Anything else on both sides means
   a worker-only engine drifted back onto the page. */
const SHARED_BY_DESIGN = new Set(["xlsx.full.min.js"]);
const overlap = pageLibs.filter((name) => workerLibs.includes(name) && !SHARED_BY_DESIGN.has(name));
const workerMarks = new Set(loader.WORKER_ONLY_ENGINES.map((src) => src.split("/").pop()));

if (!workerLibs.length) failures.push("parse worker loads no engines");
if (overlap.length) {
  failures.push(`engines parsed in the worker but also loaded by the page: ${overlap.join(", ")}`);
}
for (const name of workerMarks) {
  if (!workerLibs.includes(name)) failures.push(`engine skipped by the page but never loaded in the worker: ${name}`);
}

/* No page may include a vendor engine with a script tag. The loader owns that
   path, and a direct mammoth or jszip tag would put a copy on the main thread
   behind the runtime guard's back. */
const directTags = new Map();

function noteDirectReference(src, where, kind) {
  const key = `${kind}:${src}`;
  const entry = directTags.get(key) || { src, kind, pages: new Set(), first: where };
  entry.pages.add(where);
  directTags.set(key, entry);
}

for (const file of walk(out).filter((entry) => entry.endsWith(".html"))) {
  const text = fs.readFileSync(file, "utf8");
  const where = path.relative(out, file).split(path.sep).join("/");
  for (const match of text.matchAll(/<script[^>]*\bsrc="([^"]*\/vendor\/[^"]+)"/g)) {
    noteDirectReference(match[1], where, "script");
  }
  /* preload, modulepreload and prefetch all reach the engine from markup */
  for (const match of text.matchAll(/<link[^>]*\bhref="([^"]*\/vendor\/[^"]+)"/g)) {
    noteDirectReference(match[1], where, "link");
  }
}

/* Page scripts must not name vendor engines either: a dynamic import, a fetch
   or an injected worker of an engine would contradict the loader and, for the
   worker-only pair, the runtime guard. Three files are allowed to: the loader
   that fetches engines, the reader that pulls them in as a fallback, and the
   worker that imports them off thread. */
const SCRIPT_ALLOWED = new Set([
  "assets/js/engines/vendor.js",
  "assets/js/engines/loader.js",
  "assets/js/engines/reader.js",
  "assets/js/engines/parse-worker.js"
]);
const scriptRefs = new Map();
for (const file of walk(out)) {
  const where = path.relative(out, file).split(path.sep).join("/");
  if (!where.startsWith("assets/js/") || !where.endsWith(".js")) continue;
  if (SCRIPT_ALLOWED.has(where)) continue;
  const text = fs.readFileSync(file, "utf8");
  for (const match of text.matchAll(/["'`]([^"'`\s]*\/vendor\/[^"'`\s]+)/g)) {
    const entry = scriptRefs.get(match[1]) || { pages: new Set(), first: where };
    entry.pages.add(where);
    scriptRefs.set(match[1], entry);
  }
}
for (const [src, entry] of scriptRefs) {
  failures.push(
    `vendor engine referenced from page script ${entry.first}: ${src} (only the vendor loader, the reader fallback and the parse worker may name engines)`
  );
}

for (const entry of directTags.values()) {
  const pages = `${entry.pages.size} page${entry.pages.size === 1 ? "" : "s"}`;
  const detail = `first: ${entry.first}`;
  if (entry.kind === "link") {
    failures.push(
      `vendor engine referenced by a link tag in ${pages}: ${entry.src} (${detail}, let assets/js/engines/loader.js fetch it)`
    );
  } else if (workerMarks.has(entry.src.split("/").pop())) {
    failures.push(`worker-only engine included directly in ${pages}: ${entry.src} (${detail})`);
  } else {
    failures.push(
      `vendor engine included directly in ${pages}: ${entry.src} (${detail}, load it through assets/js/engines/loader.js)`
    );
  }
}
for (const src of new Set(loader.WORKER_ONLY_ENGINES)) {
  if (!fs.existsSync(path.join(out, src.replace(/^\//, "")))) failures.push(`missing worker engine: ${src}`);
}
for (const src of loader.PAGE_ENGINES) {
  if (!fs.existsSync(path.join(out, src.replace(/^\//, "")))) failures.push(`missing page engine: ${src}`);
}

/* -------------------------------------------- metadata and schema guard ---
   Every indexable page must hold one self referencing canonical, one meta
   description and a title and description no other page repeats. Every
   JSON-LD block must parse, every @id must appear once per page, and each
   tool page must carry the five entity blocks the templates promise. The
   FAQ block and the visible FAQ must hold the same number of items. */
const titlesSeen = new Map();
const descriptionsSeen = new Map();

/* One Organization node is published on every page, so its sameAs list must
   hold real profile links only: HTTPS, unique, no empty or placeholder value.
   The list is collected once and compared across pages and with llms.txt. */
const SAME_AS_PLACEHOLDER = /example\.(com|org|net)|placeholder|your[-_ ]?(domain|profile|handle|url)|changeme|\btbd\b|\btodo\b|\bxxx\b|linkedin\.com\/in[\/]|instagram\.com\/your/i;
let organizationSameAs = null;
const organizationProfiles = new Set();

function checkSameAs(where, list) {
  if (!Array.isArray(list) || list.length === 0) {
    failures.push(`page ${where} Organization has an empty sameAs list`);
    return;
  }
  const seen = new Set();
  for (const entry of list) {
    if (typeof entry !== "string" || !entry.trim()) {
      failures.push(`page ${where} Organization sameAs holds an empty or non-string entry`);
      continue;
    }
    if (entry !== entry.trim()) failures.push(`page ${where} Organization sameAs entry has surrounding spaces: "${entry}"`);
    let parsed = null;
    try {
      parsed = new URL(entry);
    } catch {
      failures.push(`page ${where} Organization sameAs is not a valid URL: ${entry}`);
      continue;
    }
    if (parsed.protocol !== "https:") failures.push(`page ${where} Organization sameAs is not HTTPS: ${entry}`);
    if (!parsed.hostname.includes(".")) failures.push(`page ${where} Organization sameAs has no real host: ${entry}`);
    if (SAME_AS_PLACEHOLDER.test(entry)) failures.push(`page ${where} Organization sameAs looks like a placeholder: ${entry}`);
    const key = entry.toLowerCase();
    if (seen.has(key)) failures.push(`page ${where} Organization sameAs repeats ${entry}`);
    seen.add(key);
    organizationProfiles.add(entry);
  }
  const signature = list.join("|");
  if (organizationSameAs === null) organizationSameAs = signature;
  else if (organizationSameAs !== signature) failures.push(`page ${where} Organization sameAs differs from the other pages`);
}

/* The visible footer must show the same profiles as the structured data, with
   readable link text, so the markup and the entity claim never disagree. */
function checkFooterProfiles(where, text, list) {
  const block = (text.match(/<p class="footer-social">([\s\S]*?)<\/p>/) || [])[1];
  if (!block) {
    failures.push(`page ${where} has no footer profile links`);
    return;
  }
  const links = [...block.matchAll(/<a href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)].map((match) => ({
    href: match[1],
    label: match[2].replace(/<[^>]+>/g, "").trim()
  }));
  if (!links.length) {
    failures.push(`page ${where} footer profile block holds no links`);
    return;
  }
  for (const link of links) {
    if (!link.label) failures.push(`page ${where} footer profile link ${link.href} has no visible text`);
  }
  const shown = links.map((link) => link.href.toLowerCase()).sort().join("|");
  const declared = (Array.isArray(list) ? list : []).map((href) => String(href).toLowerCase()).sort().join("|");
  if (shown !== declared) {
    failures.push(`page ${where} footer profile links do not match Organization sameAs`);
  }
}
const TOOL_TYPES = ["Organization", "WebSite", "SoftwareApplication", "HowTo", "FAQPage", "BreadcrumbList", "WebPage"];

function urlPathOf(where) {
  if (where === "index.html") return "/";
  return "/" + where.replace(/index\.html$/, "");
}

for (const file of pageFiles) {
  const where = path.relative(out, file).split(path.sep).join("/");
  if (where === "404.html") continue;
  const text = fs.readFileSync(file, "utf8");
  const pagePath = urlPathOf(where);

  const title = (text.match(/<title>([\s\S]*?)<\/title>/) || [])[1] || "";
  if (!title.trim()) failures.push(`page ${where} has an empty title`);
  if (titlesSeen.has(title)) failures.push(`title is not unique: "${title}" on ${where} and ${titlesSeen.get(title)}`);
  else titlesSeen.set(title, where);

  const desc = (text.match(/<meta name="description" content="([^"]*)">/) || [])[1] || "";
  if (desc.trim().length < 50) failures.push(`page ${where} has a meta description shorter than 50 characters`);
  if (descriptionsSeen.has(desc)) failures.push(`meta description is not unique on ${where}`);
  else descriptionsSeen.set(desc, where);

  const canonicals = [...text.matchAll(/<link rel="canonical" href="([^"]*)">/g)].map((match) => match[1]);
  const expectedCanonical = SITE.origin + BASE + pagePath.slice(1);
  if (canonicals.length !== 1) failures.push(`page ${where} holds ${canonicals.length} canonical links, expected 1`);
  else if (canonicals[0] !== expectedCanonical) {
    failures.push(`page ${where} canonical is ${canonicals[0]}, expected ${expectedCanonical}`);
  }

  const blocks = [...text.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((match) => match[1]);
  if (!blocks.length) failures.push(`page ${where} holds no JSON-LD`);
  const ids = new Set();
  const types = new Set();
  let faqQuestions = [];
  for (const block of blocks) {
    let data;
    try {
      data = JSON.parse(block);
    } catch (error) {
      failures.push(`page ${where} has invalid JSON-LD: ${error.message}`);
      continue;
    }
    for (const item of Array.isArray(data) ? data : [data]) {
      if (!String(item["@context"] || "").includes("schema.org")) {
        failures.push(`page ${where} has a JSON-LD block without a schema.org context`);
      }
      if (item["@type"]) types.add(item["@type"]);
      if (item["@id"]) {
        if (ids.has(item["@id"])) failures.push(`page ${where} repeats @id ${item["@id"]}`);
        ids.add(item["@id"]);
      }
      if (item["@type"] === "FAQPage") faqQuestions = (item.mainEntity || []).map((q) => q.name);
      if (item["@type"] === "Organization") {
        if (item.name !== SITE.name) failures.push(`page ${where} Organization name is "${item.name}", expected "${SITE.name}"`);
        if (item.legalName !== SITE.legalName) failures.push(`page ${where} Organization legalName drifts from ${SITE.legalName}`);
        if (item.url !== SITE.origin + "/") failures.push(`page ${where} Organization url is not ${SITE.origin}/`);
        checkSameAs(where, item.sameAs);
        checkFooterProfiles(where, text, item.sameAs);
      }
    }
  }

  const isTool = TOOLS.some((tool) => tool.path === pagePath);
  if (isTool) {
    for (const type of TOOL_TYPES) {
      if (!types.has(type)) failures.push(`tool page ${where} is missing the ${type} block`);
    }
    const details = (text.match(/<details>/g) || []).length;
    if (details !== faqQuestions.length) {
      failures.push(`tool page ${where} shows ${details} FAQ items but FAQPage marks up ${faqQuestions.length}`);
    }
    for (const question of faqQuestions) {
      if (!text.includes(`<summary>${question.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</summary>`)) {
        failures.push(`tool page ${where} FAQ schema asks a question the page does not show: ${question}`);
      }
    }

    const tool = TOOLS.find((entry) => entry.path === pagePath);
    const answer = TOOL_ANSWERS[tool.id];
    const words = answer ? answer.trim().split(/\s+/).length : 0;
    if (!answer) failures.push(`tool ${tool.id} has no direct answer`);
    else if (words < 40 || words > 60) failures.push(`tool ${tool.id} direct answer is ${words} words, expected 40 to 60`);
    else if (!text.includes(answer)) failures.push(`tool page ${where} does not show its direct answer`);
  }
}

for (const tool of TOOLS) {
  if (!TOOL_ANSWERS[tool.id]) failures.push(`answers.mjs is missing tool ${tool.id}`);
}
for (const id of Object.keys(TOOL_ANSWERS)) {
  if (!TOOLS.some((tool) => tool.id === id)) failures.push(`answers.mjs names unknown tool ${id}`);
}

/* The machine-readable summary must name the same profiles as the JSON-LD,
   so an answer engine and a crawler read one list. */
if (!organizationProfiles.size) {
  failures.push("no Organization sameAs profile was found in the built pages");
} else {
  const llms = fs.readFileSync(path.join(out, "llms.txt"), "utf8");
  for (const url of organizationProfiles) {
    if (!llms.includes(url)) failures.push(`llms.txt Entity section is missing the profile ${url}`);
  }
}

const stagingOrigin = SITE.origin !== PRODUCTION_ORIGIN;
const staging = stagingOrigin || BASE !== "/";
if (stagingOrigin) {
  const leaks = walk(out)
    .filter((file) => /\.(html|xml)$/i.test(file) && !path.relative(out, file).startsWith("vendor"))
    .filter((file) => fs.readFileSync(file, "utf8").includes(PRODUCTION_ORIGIN))
    .map((file) => path.relative(out, file).split(path.sep).join("/"));
  if (leaks.length) {
    failures.push(
      `${leaks.length} file(s) still reference ${PRODUCTION_ORIGIN} on a staging build: ` +
        leaks.slice(0, 5).join(", ") +
        (leaks.length > 5 ? `, and ${leaks.length - 5} more` : "")
    );
  }
}

/* ------------------------------------------------------------ link guard ---
   Every internal href in the built pages must land on a file this build wrote,
   and it must not bounce through a vercel.json redirect. The four legal routes
   are checked on every page, because a missing footer link is a trust problem
   before it is a crawl problem. The guide pages must also link to the tools
   they name, so a reader can finish the task without searching. */
const builtPageSet = new Set(pages);
const internalRedirects = new Set();
{
  let config = null;
  try {
    config = JSON.parse(fs.readFileSync(path.join(root, "vercel.json"), "utf8"));
  } catch {
    /* cspHeader() already fails the build on a file that does not parse. */
  }
  for (const rule of (config && config.redirects) || []) {
    if (typeof rule.source === "string") internalRedirects.add(rule.source);
  }
}

const LEGAL_LINKS = ["/about/", "/privacy/", "/terms/", "/contact/"];
const INTERNAL_EXT = /\.(png|jpe?g|svg|webp|ico|css|js|xml|txt|woff2?|pdf)$/i;

function internalTarget(href) {
  const clean = href.split(/[?#]/)[0];
  if (!clean.startsWith("/")) return null;
  let rel = BASE === "/" ? clean.slice(1) : clean.replace(new RegExp(`^${BASE}`), "");
  if (rel === "") return path.join(out, "index.html");
  if (rel.endsWith("/")) return path.join(out, rel, "index.html");
  if (INTERNAL_EXT.test(rel)) return path.join(out, rel);
  return path.join(out, rel, "index.html");
}

for (const file of pageFiles) {
  const where = path.relative(out, file).split(path.sep).join("/");
  const text = fs.readFileSync(file, "utf8");
  const hrefs = new Set([...text.matchAll(/\bhref="([^"]+)"/g)].map((match) => match[1]));
  for (const href of hrefs) {
    if (/^(https?:|mailto:|tel:|#|\/\/)/i.test(href)) continue;
    const source = href.split(/[?#]/)[0];
    if (internalRedirects.has(source)) {
      failures.push(`page ${where} links through the redirect ${source} instead of its final page`);
      continue;
    }
    const target = internalTarget(href);
    if (target && !fs.existsSync(target)) {
      failures.push(`page ${where} holds a broken internal link: ${href}`);
    }
  }
  for (const legal of LEGAL_LINKS) {
    if (!hrefs.has(legal)) failures.push(`page ${where} does not link to ${legal}`);
  }
}

for (const guide of GUIDES) {
  const file = path.join(out, guide.path, "index.html");
  if (!fs.existsSync(file)) {
    failures.push(`guide page was not written: ${guide.path}`);
    continue;
  }
  const text = fs.readFileSync(file, "utf8");
  for (const tool of TOOLS) {
    if (!GUIDE_TOOLS[guide.path] || !GUIDE_TOOLS[guide.path].includes(tool.id)) continue;
    if (!text.includes(`href="${tool.path}"`)) failures.push(`guide ${guide.path} does not link to ${tool.path}`);
  }
}

/* ------------------------------------------------------------- dash guard ---
   House style: no em dash and no en dash in any page a reader can see. The
   check runs on the built HTML and llms.txt, not on third party engine code. */
const DASHES = /[\u2013\u2014]/g;
for (const file of [...pageFiles, path.join(out, "llms.txt")]) {
  if (!fs.existsSync(file)) continue;
  const where = path.relative(out, file).split(path.sep).join("/");
  const hits = fs.readFileSync(file, "utf8").match(DASHES);
  if (hits) failures.push(`page ${where} holds ${hits.length} em or en dash character(s)`);
}

if (failures.length) {
  console.error("preflight failed:");
  for (const failure of failures) console.error(`  ${failure}`);
  process.exit(1);
}

console.log(`pages: ${pages.length} (+404, robots, sitemap, llms.txt)`);
console.log(`sitemap: ${sitemapPaths.length} URLs written`);
console.log(`icons: ${ICONS.length} files checked across ${pageFiles.length} pages`);
console.log(`ads: ${SITE.adsense ? `AdSense ${SITE.adsense}, ${AD_LIVE.length} of ${AD_KEYS.length} units, ads.txt and CSP checked` : "off, SITE.adsense is empty"}`);
console.log(
  `preflight: ${pages.length} pages, ${REQUIRED_ROOT.length} root files, ` +
    (stagingOrigin ? "no production URLs" : "production URLs expected")
);
console.log(`origin: ${SITE.origin}`);
console.log(`base path: ${BASE === "/" ? "domain root" : BASE}`);
console.log(`build complete → public/`);
