/**
 * Serves the membrane and the experiences. It holds no cell state and no credential of its own.
 *
 *   node membrane/tools/serve.mjs --data /tmp/pantries-fixed --port 8820
 */
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Membrane, whoFromInvitation } from "../web/membrane.js";
import { byModel, byRules } from "./generate.mjs";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, "..");
const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const dataDir = path.resolve(arg("data", "/tmp/pantries-fixed"));
const port = Number(arg("port", 8820));
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json" };
const CSP = "default-src 'self'; script-src 'self'; worker-src blob:; connect-src *; frame-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; object-src 'none'; base-uri 'none'";

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://127.0.0.1");
  const send = (status, body, type = "application/json") => {
    res.writeHead(status, { "Content-Type": type, "Content-Security-Policy": CSP, "Cache-Control": "no-store" });
    res.end(body);
  };
  try {
    if (url.pathname === "/invitation") {
      return send(200, fs.readFileSync(path.join(dataDir, "invitations.json")));
    }
    if (url.pathname === "/generate" && req.method === "POST") {
      const body = JSON.parse(await read(req));
      const invitation = JSON.parse(fs.readFileSync(path.join(dataDir, "invitations.json"), "utf8"));
      const membrane = new Membrane(await whoFromInvitation(invitation, body.as || "coordinator"));
      await membrane.refresh();
      const discovery = membrane.discovery();
      const out = body.how === "model" ? await byModel(discovery, body.objective) : byRules(discovery, body.objective);
      return send(200, JSON.stringify(out));
    }
    const file = url.pathname === "/" ? "/web/index.html"
      : url.pathname.startsWith("/experiences/") ? url.pathname
      : `/web${url.pathname}`;
    const full = path.normalize(path.join(ROOT, file));
    if (!full.startsWith(ROOT) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) return send(404, "Not found", "text/plain");
    const csp = url.pathname === "/frame.html" || url.pathname === "/frame.js"
      ? "default-src 'none'; script-src 'self'; worker-src blob:"
      : CSP;
    res.writeHead(200, { "Content-Type": TYPES[path.extname(full)] ?? "application/octet-stream", "Content-Security-Policy": csp, "Cache-Control": "no-store" });
    return res.end(fs.readFileSync(full));
  } catch (err) {
    return send(500, JSON.stringify({ error: err.message }));
  }
});

function read(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

server.listen(port, "127.0.0.1", () => console.log(`Membrane at http://127.0.0.1:${port}/`));
