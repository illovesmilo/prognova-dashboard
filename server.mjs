// PROGNOVA local server: serves the built dashboard (dist/) and a tiny JSON store (data/)
// so users, prediction history, datasets and the audit log are shared by every browser
// that opens http://localhost:PORT. No dependencies beyond Node.js 18+.
//
//   node server.mjs              -> http://localhost:4321
//   node server.mjs --port 8080
//   node server.mjs --lan        -> also reachable from other computers on the same network

import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const DIST = path.join(ROOT, "dist");
const DATA = path.join(ROOT, "data");
const args = process.argv.slice(2);
const PORT = Number(args[args.indexOf("--port") + 1]) || Number(process.env.PORT) || 4321;
const HOST = args.includes("--lan") ? "0.0.0.0" : "127.0.0.1";
const KEYS = new Set(["users", "predictions", "datasets", "audit", "settings"]);
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".ico": "image/x-icon",
  ".csv": "text/csv; charset=utf-8",
};

if (!fs.existsSync(path.join(DIST, "index.html"))) {
  console.error("dist/index.html tidak ditemukan. Jalankan `npm run build` terlebih dahulu.");
  process.exit(1);
}
fs.mkdirSync(DATA, { recursive: true });

function send(res, status, body, type = "application/json; charset=utf-8") {
  res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" });
  res.end(body);
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  const p = decodeURIComponent(url.pathname);

  if (p === "/api/health") return send(res, 200, JSON.stringify({ app: "prognova", version: "1.0.0" }));

  const m = p.match(/^\/api\/store\/([a-z]+)$/);
  if (m) {
    const key = m[1];
    if (!KEYS.has(key)) return send(res, 404, '{"error":"unknown key"}');
    const file = path.join(DATA, `${key}.json`);
    if (req.method === "GET") {
      if (!fs.existsSync(file)) return send(res, 404, '{"error":"empty"}');
      return send(res, 200, fs.readFileSync(file));
    }
    if (req.method === "PUT") {
      let size = 0;
      const chunks = [];
      req.on("data", (c) => {
        size += c.length;
        if (size > 20 * 1024 * 1024) req.destroy();
        else chunks.push(c);
      });
      req.on("end", () => {
        try {
          const body = Buffer.concat(chunks).toString("utf-8");
          JSON.parse(body);
          fs.writeFileSync(file + ".tmp", body);
          fs.renameSync(file + ".tmp", file);
          send(res, 200, '{"ok":true}');
        } catch {
          send(res, 400, '{"error":"invalid json"}');
        }
      });
      return;
    }
    return send(res, 405, '{"error":"method"}');
  }

  // static files with SPA fallback
  let filePath = path.normalize(path.join(DIST, p === "/" ? "index.html" : p));
  if (!filePath.startsWith(DIST)) return send(res, 403, "forbidden", "text/plain");
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) filePath = path.join(DIST, "index.html");
  const type = MIME[path.extname(filePath).toLowerCase()] || "application/octet-stream";
  res.writeHead(200, { "Content-Type": type, "Cache-Control": filePath.includes(`${path.sep}assets${path.sep}`) ? "public, max-age=31536000, immutable" : "no-cache" });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, HOST, () => {
  console.log("");
  console.log("  PROGNOVA · Analisis Kesintasan Pasien Kanker");
  console.log(`  Buka:  http://localhost:${PORT}`);
  if (HOST === "0.0.0.0") {
    for (const ifs of Object.values(os.networkInterfaces()))
      for (const i of ifs ?? []) if (i.family === "IPv4" && !i.internal) console.log(`  LAN:   http://${i.address}:${PORT}`);
  }
  console.log(`  Data:  ${DATA}`);
  console.log("  Tekan Ctrl+C untuk berhenti.");
  console.log("");
});
