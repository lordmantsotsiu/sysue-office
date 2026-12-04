/* Tiny static file server for local preview of the built site.
   Usage: node scripts/serve.mjs [port]   (default 4173) */

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "public");
const port = Number(process.argv[2] || process.env.PORT || 4173);

/* Optional mount prefix, so a build made with --base=/<repository>/ can be
   previewed exactly as GitHub Pages serves it.
   Usage: node scripts/serve.mjs 4174 /<repository>/ */
const base = (() => {
  const raw = process.argv[3] || process.env.BASE_PATH || "/";
  if (!raw || raw === "/") return "/";
  return "/" + raw.replace(/^\/+|\/+$/g, "") + "/";
})();

const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".xml": "application/xml; charset=utf-8",
  ".map": "application/json; charset=utf-8",
  ".woff2": "font/woff2",
  ".pdf": "application/pdf"
};

function resolve(urlPath) {
  let rel = decodeURIComponent(urlPath.split("?")[0]);
  if (rel.endsWith("/")) rel += "index.html";
  const file = path.join(root, path.normalize(rel).replace(/^(\.\.[/\\])+/, ""));
  if (!file.startsWith(root)) return null;
  if (fs.existsSync(file) && fs.statSync(file).isDirectory()) return path.join(file, "index.html");
  if (fs.existsSync(file)) return file;
  if (!path.extname(file) && fs.existsSync(file + "/index.html")) return file + "/index.html";
  return null;
}

const server = http.createServer((req, res) => {
  let urlPath = req.url || "/";
  if (base !== "/") {
    const bare = base.replace(/\/$/, "");
    if (urlPath === bare) {
      res.writeHead(301, { location: base });
      res.end();
      return;
    }
    if (!urlPath.startsWith(base)) {
      res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
      res.end("Not found. This build is mounted at " + base);
      return;
    }
    urlPath = "/" + urlPath.slice(base.length);
  }
  const file = resolve(urlPath);
  if (!file) {
    const notFound = path.join(root, "404.html");
    const body = fs.existsSync(notFound) ? fs.readFileSync(notFound) : "404";
    res.writeHead(404, { "content-type": "text/html; charset=utf-8" });
    res.end(body);
    return;
  }
  const type = TYPES[path.extname(file).toLowerCase()] || "application/octet-stream";
  const cache = "no-cache";
  res.writeHead(200, { "content-type": type, "cache-control": cache });
  fs.createReadStream(file).pipe(res);
});

server.listen(port, "127.0.0.1", () => {
  console.log(`SYSUE Office preview → http://127.0.0.1:${port}${base}`);
});
