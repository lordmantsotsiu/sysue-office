/* ==========================================================================
   SYSUE OFFICE webfont fetch (one time, not part of the build)

   Adobe Clean and Helvetica World are proprietary faces and cannot be
   redistributed with a static site. The interfaces are declared with the real
   family names first, then fall back to two licensed faces that carry the same
   skeleton:

     Adobe Clean      -> Source Sans 3   (Adobe, SIL OFL 1.1)
     Helvetica World  -> Arimo           (Helvetica/Arial metrics, SIL OFL 1.1)

   This script downloads the latin subset of each variable face from Google
   Fonts, verifies the woff2 signature, and stores it in src/assets/fonts so the
   build serves the fonts from our own origin. No third party is contacted at
   runtime. Replace the two files with licensed woff2 binaries to make the match
   exact; no CSS change is needed beyond the format.

   Run: node scripts/fetch-fonts.mjs
   ========================================================================== */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = path.join(root, "src", "assets", "fonts");

const UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 " +
  "(KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

const FAMILIES = [
  {
    id: "source-sans-3",
    label: "Source Sans 3",
    query: "Source+Sans+3:wght@200..900",
    license: "https://raw.githubusercontent.com/google/fonts/main/ofl/sourcesans3/OFL.txt",
    licenseFile: "OFL-SourceSans3.txt"
  },
  {
    id: "source-sans-3-italic",
    label: "Source Sans 3 Italic",
    query: "Source+Sans+3:ital,wght@1,200..900",
    license: null,
    licenseFile: "OFL-SourceSans3.txt"
  },
  {
    id: "arimo",
    label: "Arimo",
    query: "Arimo:wght@400..700",
    license: "https://raw.githubusercontent.com/google/fonts/main/ofl/arimo/OFL.txt",
    licenseFile: "OFL-Arimo.txt"
  }
];

async function fetchText(url) {
  const res = await fetch(url, { headers: { "User-Agent": UA } });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url}`);
  return res.text();
}

async function fetchBuffer(url) {
  const res = await fetch(url, { headers: { "User-Agent": UA } });
  if (!res.ok) throw new Error(`${res.status} ${res.statusText} for ${url}`);
  return Buffer.from(await res.arrayBuffer());
}

/* Pull the latin block out of a Google Fonts stylesheet. */
function latinFace(css, label) {
  const blockRe = /\/\*\s*([a-z-]+)\s*\*\/\s*@font-face\s*\{([^}]*)\}/g;
  let match;
  while ((match = blockRe.exec(css))) {
    const subset = match[1];
    const body = match[2];
    if (subset !== "latin") continue;
    const url = /url\((https:[^)]+)\)/.exec(body);
    const weight = /font-weight:\s*([^;]+);/.exec(body);
    if (!url) throw new Error(`no url in latin block for ${label}`);
    return { url: url[1], weight: weight ? weight[1].trim() : "400" };
  }
  throw new Error(`no latin subset found for ${label}`);
}

async function main() {
  fs.mkdirSync(dir, { recursive: true });

  for (const fam of FAMILIES) {
    const css = await fetchText(
      `https://fonts.googleapis.com/css2?family=${fam.query}&display=swap`
    );
    const face = latinFace(css, fam.label);
    const bytes = await fetchBuffer(face.url);

    if (bytes.subarray(0, 4).toString("latin1") !== "wOF2") {
      throw new Error(`${fam.label}: response is not a woff2 binary`);
    }

    const file = path.join(dir, `${fam.id}-latin.woff2`);
    fs.writeFileSync(file, bytes);

    let licenceNote = "shares OFL-SourceSans3.txt";
    if (fam.license) {
      try {
        const licence = await fetchText(fam.license);
        fs.writeFileSync(path.join(dir, fam.licenseFile), licence);
        licenceNote = `license ${fam.licenseFile}`;
      } catch (err) {
        licenceNote = `license fetch failed (${err.message})`;
      }
    }

    console.log(
      `${fam.id}-latin.woff2  ${(bytes.length / 1024).toFixed(1)} KB  ` +
        `weight ${face.weight}  ${licenceNote}`
    );
  }

  console.log(`fonts written to src/assets/fonts`);
}

main().catch((err) => {
  console.error("font fetch failed:", err.message);
  process.exit(1);
});
