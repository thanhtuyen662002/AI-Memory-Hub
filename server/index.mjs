import { Ledger, relay } from "./ledger.mjs";
import http from "node:http";
import { readFileSync, writeFileSync, renameSync, statfsSync } from "node:fs";
import { totalmem, freemem, arch, availableParallelism, uptime } from "node:os";
import { decode } from "./schema.mjs";
const dir = process.env.STATE_DIRECTORY;
if (!dir) throw Error("Missing state directory");
const key = readFileSync(
  process.env.CREDENTIALS_DIRECTORY + "/access",
  "utf8",
).trim();
if (!/^[a-f0-9]{64}$/.test(key)) throw Error("Invalid configuration");
import { Accounts } from "./accounts.mjs";
const accounts = new Accounts(dir);
import { Bridge } from "./bridge.mjs";
const bridge = new Bridge(
  accounts,
  readFileSync(process.env.CREDENTIALS_DIRECTORY + "/engine", "utf8").trim(),
);
const ledger = new Ledger(dir);
const file = dir + "/windows.json";
const mime = {
  html: "text/html; charset=utf-8",
  js: "text/javascript",
  css: "text/css",
  svg: "image/svg+xml",
  woff2: "font/woff2",
};
const os =
  readFileSync("/etc/os-release", "utf8").match(/^PRETTY_NAME="(.+)"$/m)?.[1] ||
  "Linux";
function status() {
  let snapshot = null;
  try {
    snapshot = decode(readFileSync(file, "utf8"));
  } catch (e) {
    if (e.code !== "ENOENT") throw e;
  }
  const disk = statfsSync(dir);
  const available =
    Number(
      readFileSync("/proc/meminfo", "utf8").match(/MemAvailable:\s+(\d+)/)?.[1],
    ) * 1024 || freemem();
  return {
    snapshot,
    server: {
      at: Date.now(),
      os,
      arch: arch(),
      cpu: availableParallelism(),
      ram: totalmem(),
      available,
      disk: disk.blocks * disk.bsize,
      free: disk.bavail * disk.bsize,
      uptime: Math.floor(uptime()),
    },
  };
}
http
  .createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; img-src 'self' data:; font-src 'self' data:; style-src 'self' 'unsafe-inline'",
    );
    const fail = (n) => {
      res.writeHead(n);
      res.end();
    };
    const admin = req.headers.authorization === "Bearer " + key;
    const token = req.headers.authorization?.match(
      /^Member ([a-f0-9]{64})$/,
    )?.[1];
    if (req.url === "/api/account")
      return accounts.handle(req, res, admin, token);
    if (!admin) {
      const id = accounts.device(token);
      if (!id || id !== req.headers["x-hub-person"]) return fail(403);
      const actor = accounts.actor(id);
      if (req.url === "/api/hybrid") return bridge.handle(actor, req, res);
      if (req.url === "/api/sync")
        return relay(req, res, actor === "owner" ? ledger : accounts.store(id));
      if (req.url !== "/api/status" || req.method !== "GET") return fail(403);
    }
    if (req.url === "/api/hybrid") return bridge.handle("owner", req, res);
    if (req.url === "/api/sync") return relay(req, res, ledger);
    const path = req.url === "/" ? "/index.html" : req.url;
    try {
      if (path === "/api/status" && ["GET", "POST"].includes(req.method)) {
        if (req.method === "POST") {
          let raw = "",
            snapshot;
          try {
            for await (const chunk of req) {
              raw += chunk;
              if (raw.length > 4096) return fail(413);
            }
            snapshot = decode(raw);
          } catch {
            return fail(400);
          }
          if (status().snapshot?.at > snapshot.at) return fail(409);
          writeFileSync(file + ".next", JSON.stringify(snapshot), {
            mode: 0o600,
          });
          renameSync(file + ".next", file);
        }
        const body = JSON.stringify(
          admin ? status() : { snapshot: null, server: status().server },
        );
        res.writeHead(200, { "Content-Type": "application/json" });
        return res.end(body);
      }
      if (
        req.method !== "GET" ||
        !/^\/(index\.html|hub\.svg|assets\/[\w.-]+\.(css|js|woff2|svg))$/.test(
          path,
        )
      )
        return fail(404);
      const bytes = readFileSync("dist" + path);
      res.writeHead(200, { "Content-Type": mime[path.split(".").pop()] });
      res.end(bytes);
    } catch (e) {
      fail(e.code === "ENOENT" ? 404 : 500);
    }
  })
  .listen(47831, "127.0.0.1");
