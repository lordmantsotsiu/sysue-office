/* ==========================================================================
   SYSUE OFFICE HTML layout
   Shared document shell: head metadata, crest logo lockup, mega-menu
   navigation, the four programmatic ad containers and the footer.
   ========================================================================== */

import { SITE, HUBS, toolsForHub } from "./tools.mjs";

/* ------------------------------------------------------------- logo mark */
export function logoMark() {
  return `<img class="brand-mark" src="/assets/logo-crest.png" width="53" height="40" alt="${SITE.name} crest" decoding="async">`;
}

/* ---------------------------------------------------------- google mark */
function googleMark() {
  return `<svg class="g-mark" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
  <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
  <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
  <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
  <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
</svg>`;
}

/* ------------------------------------------------------- ad container */
/* One key per slot family. The sizes are the creative footprints the CSS
   reserves, so the box never shifts when the advert arrives. */
export const AD_SLOTS = {
  leaderboard: { label: "Leaderboard", size: "728 x 90", mobileSize: "300 x 250" },
  midpage: { label: "Mid-page", size: "970 x 250", mobileSize: "300 x 250" },
  sidebar: { label: "Sidebar", size: "300 x 600" },
  download: { label: "Download", size: "Responsive" }
};

/* The unit id for one slot: its own id, else the shared default. An empty
   result keeps the labelled placeholder and sends no ad request. */
export function adUnitFor(key) {
  const units = SITE.adsenseUnits || {};
  return String(units[key] || units.default || "").trim();
}

export function adSlot(key) {
  const slot = AD_SLOTS[key];
  if (!slot) throw new Error(`unknown ad slot: ${key}`);
  const id = `ad-container-${key}`;
  const aria = `${slot.label} advertisement slot`;
  const unit = adUnitFor(key);

  /* With a publisher id and a unit id the box carries a real ad unit, so the
     page asks for an advert as soon as the AdSense library runs. */
  if (SITE.adsense && /^\d{10}$/.test(unit)) {
    return `<aside class="ad-slot ad-slot-live" id="${id}" role="complementary" aria-label="${aria}">
  <span class="ad-label">Advertisement</span>
  <ins class="adsbygoogle" data-ad-client="${SITE.adsense}" data-ad-slot="${unit}" data-ad-format="auto" data-full-width-responsive="true"></ins>
</aside>`;
  }

  /* Two size labels: the wide desktop unit and the narrow one. CSS shows the
     label that matches the rendered footprint, so a phone never advertises
     a 728x90 box it is not drawing. */
  const sizeLabel = slot.mobileSize
    ? `<span class="ad-size ad-size-wide">${slot.label} ${slot.size}</span><span class="ad-size ad-size-tight">${slot.label} ${slot.mobileSize}</span>`
    : `<span class="ad-size">${slot.label} ${slot.size}</span>`;
  return `<aside class="ad-slot" id="${id}" role="complementary" aria-label="${aria}">
  <span class="ad-label">Advertisement</span>
  ${sizeLabel}
</aside>`;
}

/* ---------------------------------------------------------------- helpers */
const esc = (s) =>
  String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const json = (obj) => JSON.stringify(obj).replace(/</g, "\\u003c");

function megaLinks(hub, from, to) {
  return toolsForHub(hub.id)
    .slice(from, to)
    .map((t) => `<a class="mega-link" href="${t.path}">${esc(t.title)}<small>${esc(t.from)} to ${esc(t.to)}</small></a>`)
    .join("\n");
}

/* ---------------------------------------------------------------- header */
function header(activeHub) {
  const nav = HUBS.map((hub) => {
    const tools = toolsForHub(hub.id);
    const split = Math.ceil(tools.length / 2);
    const current = activeHub === hub.id ? " current" : "";
    return `<div class="nav-item${current}">
  <button class="nav-link" type="button" aria-haspopup="true" aria-expanded="false">${esc(hub.short)}<i class="caret"></i></button>
  <div class="mega" role="menu">
    <div class="mega-head"><span>${esc(hub.name)} / ${tools.length} tools</span><a href="${hub.path}">Open hub</a></div>
    <div class="mega-body">
      <div class="mega-col">${megaLinks(hub, 0, split)}</div>
      <div class="mega-col">${megaLinks(hub, split)}</div>
    </div>
    <div class="mega-foot"><span aria-hidden="true">&#9679;</span> Processed in browser memory. No server receives the file.</div>
  </div>
</div>`;
  }).join("\n");

  return `<header class="site-header">
  <div class="container header-inner">
    <a class="brand" href="/" aria-label="${SITE.name} home">
      ${logoMark()}
      <span class="brand-text">
        <span class="brand-name">SYSUE Office</span>
        <span class="brand-sub">Document Suite</span>
      </span>
    </a>
    <nav class="main-nav" aria-label="Tool categories">
${nav}
      <div class="nav-account">
        <span class="nav-account-label">Account</span>
        <button class="btn btn-ghost nav-account-btn signin-btn" type="button" aria-label="Sign in with Google">${googleMark()}<span>Sign in with Google</span></button>
        <p class="nav-account-note">Optional. Every tool works without an account.</p>
      </div>
    </nav>
    <div class="header-actions">
      <button class="google-btn signin-btn" type="button" aria-label="Sign in with Google">${googleMark()}<span class="label">Sign in with Google</span></button>
      <button class="nav-toggle" type="button" aria-label="Open navigation" aria-expanded="false"><span></span></button>
    </div>
  </div>
</header>`;
}

/* ---------------------------------------------------------------- footer */
function footer() {
  const col = (hub) => `<div class="footer-col">
  <h4>${esc(hub.short)}</h4>
  <ul>${toolsForHub(hub.id)
    .map((t) => `<li><a href="${t.path}">${esc(t.title)}</a></li>`)
    .join("")}</ul>
</div>`;

  return `<footer class="site-footer">
  <div class="container">
    <div class="footer-grid">
      <div class="footer-col footer-brand">
        <a class="brand" href="/" aria-label="${SITE.name} home">
          ${logoMark()}
          <span class="brand-text">
            <span class="brand-name">SYSUE Office</span>
            <span class="brand-sub">Document Suite</span>
          </span>
        </a>
        <p>Document conversion that runs entirely in the browser tab. No upload endpoint, no storage bucket, no account.</p>
      </div>
      ${HUBS.map(col).join("\n")}
    </div>

    <p class="entity-statement">
      <strong>Entity statement.</strong> ${SITE.name} (${SITE.domain}) is a browser-based document suite
      operated by ${SITE.legalName}. Every operation on PDF, Word (.docx), Excel (.xlsx) and PowerPoint
      (.pptx) files executes locally in browser memory using client-side engines: pdf-lib, pdf.js,
      Mammoth, SheetJS, PptxGenJS and jsPDF. <strong>No file is uploaded, stored, logged or metered.</strong>
      The suite is free to use and funded by programmatic display advertising.
    </p>

    <p class="footer-social">
      <span>Official profiles</span>
      <a href="https://linkedin.com/company/sysueoffice" rel="me noopener" target="_blank">LinkedIn</a>
      <a href="https://www.instagram.com/sysueoffice" rel="me noopener" target="_blank">Instagram</a>
    </p>

    <div class="footer-legal">
      <span>&copy; <span data-year>2026</span> ${SITE.legalName}. All rights reserved.</span>
      <nav aria-label="Legal and company">
        <a href="/guides/">Guides</a>
        <a href="/privacy/">Privacy Policy</a>
        <a href="/terms/">Terms of Service</a>
        <a href="/about/">About</a>
        <a href="/contact/">Contact</a>
      </nav>
    </div>
  </div>
</footer>`;
}

/* --------------------------------------------------------------- schema ---
   Structured data: SoftwareApplication, HowTo, FAQPage, BreadcrumbList. */
/* The execution model is the product claim, so it is published as structured
   data rather than only as page copy. Generative engines read these fields. */
export function localExecutionFacts() {
  return [
    { "@type": "PropertyValue", name: "Processing location", value: "Browser RAM on the user's device" },
    { "@type": "PropertyValue", name: "Data uploaded per conversion", value: "0 bytes" },
    { "@type": "PropertyValue", name: "Server-side storage", value: "0 bytes" },
    { "@type": "PropertyValue", name: "Account required", value: "No" },
    { "@type": "PropertyValue", name: "File leaves the device", value: "Never" }
  ];
}

function applicationFacts() {
  return {
    applicationCategory: "BusinessApplication",
    applicationSubCategory: "Document conversion, fully client-side",
    operatingSystem: "Any (browser-based)",
    softwareRequirements: "A modern browser with JavaScript enabled",
    isAccessibleForFree: true,
    privacyPolicy: SITE.origin + "/privacy/",
    additionalProperty: localExecutionFacts()
  };
}

/* One Organization node per page, with a stable @id. Every other block points
   at this id, so the entity naming never drifts between pages. */
export function organizationSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    "@id": SITE.origin + "/#organization",
    name: SITE.name,
    legalName: SITE.legalName,
    alternateName: ["SYSUE", "SYSUE Office"],
    url: SITE.origin + "/",
    logo: SITE.origin + "/assets/icon-512.png",
    sameAs: ["https://linkedin.com/company/sysueoffice", "https://www.instagram.com/sysueoffice"],
    description:
      "SYSUE Office is a portfolio of free, local-first browser utilities under the Save Your Soul Uproot Evil (SYSUE) conglomerate, where files stay on the user's device.",
    knowsAbout: [
      "Browser-based document conversion",
      "Local-first file processing",
      "PDF, Word, Excel and PowerPoint formats",
      "Client-side privacy"
    ],
    publishingPrinciples: SITE.origin + "/about/#methodology"
  };
}

function softwareSchema(tool, canonical) {
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    "@id": canonical + "#software",
    name: tool.title,
    ...applicationFacts(),
    url: canonical,
    description: tool.summary,
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD", availability: "https://schema.org/InStock" },
    publisher: { "@id": SITE.origin + "/#organization" },
    featureList: tool.bullets.join("; "),
    softwareHelp: { "@type": "HelpCenter", url: canonical + "#faq" },
    isPartOf: { "@id": SITE.origin + "/#website" }
  };
}

function howToSchema(tool, canonical) {
  return {
    "@context": "https://schema.org",
    "@type": "HowTo",
    "@id": canonical + "#howto",
    name: `How to ${tool.title.replace(/\s+Online.*$/, "")}`,
    description: tool.summary,
    url: canonical,
    totalTime: "PT2M",
    estimatedCost: { "@type": "MonetaryAmount", currency: "USD", value: "0" },
    supply: [
      { "@type": "HowToSupply", name: `A ${tool.from} document on your device` }
    ],
    tool: [{ "@type": "HowToTool", name: `${SITE.name}, running locally in the browser` }],
    step: tool.steps.map((text, i) => ({
      "@type": "HowToStep",
      position: i + 1,
      name: `Step ${i + 1}`,
      text
    }))
  };
}

function faqSchema(tool, canonical) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    "@id": canonical + "#faq",
    url: canonical,
    mainEntity: tool.faqs.map((f) => ({
      "@type": "Question",
      name: f.q,
      acceptedAnswer: { "@type": "Answer", text: f.a }
    }))
  };
}

function breadcrumbSchema(items, canonical) {
  return {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "@id": (canonical || SITE.origin + "/") + "#breadcrumb",
    itemListElement: items.map((it, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: it.name,
      item: (it.path === "/" ? SITE.origin : SITE.origin + it.path) || canonical
    }))
  };
}

function websiteSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": SITE.origin + "/#website",
    name: SITE.name,
    url: SITE.origin + "/",
    description: SITE.description,
    publisher: { "@id": SITE.origin + "/#organization" },
    inLanguage: "en",
    potentialAction: {
      "@type": "SearchAction",
      target: { "@type": "EntryPoint", urlTemplate: SITE.origin + "/?q={search_term_string}" },
      "query-input": "required name=search_term_string"
    }
  };
}

/* --------------------------------------------------------------- adsense ---
   One Auto ads tag on every page. It stays out of the markup while SITE.adsense
   is empty, so the site ships no ad request and no third party connection.
   The publisher ID lives in src/tools.mjs, and scripts/build.mjs checks that
   ads.txt names the same publisher. */
function adsenseTag() {
  if (!SITE.adsense) return "";
  return (
    `\n<meta name="google-adsense-account" content="${SITE.adsense}">\n` +
    `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${SITE.adsense}" crossorigin="anonymous"></script>`
  );
}

/* ------------------------------------------------------------------- page */
export function renderPage({
  title,
  description,
  path,
  activeHub = null,
  breadcrumb = [],
  schema = [],
  body,
  bodyClass = "",
  scripts = []
}) {
  const canonical = SITE.origin + (path === "/" ? "/" : path);
  const schemas = [organizationSchema(), websiteSchema(), ...schema];

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="robots" content="index, follow, max-image-preview:large">
<meta name="theme-color" content="#800000">
<link rel="canonical" href="${canonical}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(SITE.name)}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${canonical}">
<meta property="og:image" content="${SITE.origin}/assets/social-card.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(SITE.name)} crest with the ${esc(SITE.name)} wordmark">
<meta name="twitter:card" content="summary_large_image">
<meta property="og:locale" content="en_US">
<meta name="twitter:title" content="${esc(title)}">
<meta name="twitter:description" content="${esc(description)}">
<meta name="twitter:image" content="${SITE.origin}/assets/social-card.png">
<link rel="alternate" type="text/plain" href="/llms.txt" title="Machine-readable site summary">
<link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48">
<link rel="icon" type="image/png" href="/assets/icon-192.png" sizes="192x192">
<link rel="icon" type="image/png" href="/assets/icon-512.png" sizes="512x512">
<link rel="apple-touch-icon" href="/assets/apple-touch-icon.png" sizes="180x180">
<link rel="preload" href="/assets/logo-crest.png" as="image" type="image/png">
<link rel="preload" href="/assets/fonts/source-sans-3-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/assets/fonts/arimo-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/assets/css/site.css">${adsenseTag()}
${schemas.map((s) => `<script type="application/ld+json">${json(s)}</script>`).join("\n")}
</head>
<body class="${bodyClass}">
${header(activeHub)}
${body}
${footer()}
<!-- Conversion engines load on intent from assets/js/engines/loader.js. -->
<script src="/assets/js/site.js" defer></script>
${scripts
  .map((entry) =>
    typeof entry === "string"
      ? `<script src="${entry}" defer></script>`
      : `<script type="module" src="${entry.src}"></script>`
  )
  .join("\n")}
</body>
</html>
`;
}

export { esc, json, softwareSchema, howToSchema, faqSchema, breadcrumbSchema, websiteSchema };
