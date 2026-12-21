import { createHmac } from "node:crypto";
import { Semantic } from "./semantic.mjs";
import { Hub } from "./hub.mjs";
import { drain } from "./hook.mjs";
import http from "node:http";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { probe } from "./probe.mjs";
import { setTimeout as delay } from "node:timers/promises";
const dir = join(process.env.LOCALAPPDATA, "AI-Memory-Hub");
import { Gate } from "./gate.mjs";
import { MemberLink } from "./member.mjs";
const profile = JSON.parse(
  readFileSync(join(dir, "profile.json"), "utf8").replace(/^\uFEFF/, ""),
);
const { ip, key, member } = profile;
const link = member ? new MemberLink(dir, ip) : null;
const secret = readFileSync(join(dir, "access"), "utf8").trim();
if (!/^\d+\.\d+\.\d+\.\d+$/.test(ip) || !/^[a-f0-9]{64}$/.test(secret))
  throw Error("Invalid configuration");
const origin = "http://127.0.0.1:47830";
const remote = "http://127.0.0.1:47832";
let localStatus;
let busy = false,
  closing = false,
  ssh,
  ready = false;
const auth = { Authorization: "Bearer " + secret };
function connect() {
  ready = false;
  ssh = spawn(
    join(process.env.SystemRoot, "System32", "OpenSSH", "ssh.exe"),
    [
      "-N",
      "-T",
      "-a",
      "-i",
      key,
      "-o",
      "ConnectTimeout=8",
      "-o",
      "BatchMode=yes",
      "-o",
      "IdentitiesOnly=yes",
      "-o",
      "StrictHostKeyChecking=yes",
      "-o",
      "HostKeyAlgorithms=ssh-ed25519",
      "-o",
      "UserKnownHostsFile=" + join(dir, "oracle_hosts"),
      "-o",
      "ServerAliveInterval=15",
      "-o",
      "ServerAliveCountMax=2",
      "-o",
      "ExitOnForwardFailure=yes",
      "-L",
      "127.0.0.1:47832:127.0.0.1:47831",
      "opc@" + ip,
    ],
    { windowsHide: true, stdio: "ignore" },
  );
  const child = ssh;
  child.once("close", () => {
    ready = false;
    if (!closing) setTimeout(connect, 5000);
  });
  child.once("error", () => {
    ready = false;
  });
  // Wait for the SSH client to establish the local listener before sending data.
  (async () => {
    for (let i = 0; i < 32 && child.exitCode === null && ssh === child; i++) {
      await delay(400);
      try {
        const r = await fetch(remote + "/", {
          signal: AbortSignal.timeout(2000),
          redirect: "error",
        });
        if (r.status === 403 && child.exitCode === null && child === ssh) {
          ready = true;
          return;
        }
      } catch {}
    }
    if (child === ssh && !ready) child.kill();
  })();
}
async function call(path, data) {
  if (link) {
    const deviceToken = readFileSync(join(dir, "access"), "utf8").trim();
    if (path === "/api/sync" && hub.suspended)
      return new Response(null, { status: 403 });
    const r = await link.call(path, data, deviceToken);
    if (
      path === "/api/sync" &&
      r.status === 403 &&
      deviceToken === readFileSync(join(dir, "access"), "utf8").trim()
    ) {
      hub.suspended = true;
      gate.lock();
    }
    return r;
  }
  if (!ready) throw Error("Tunnel offline");
  return fetch(remote + path, {
    method: data ? "POST" : "GET",
    headers: auth,
    body: data,
    redirect: "error",
    signal: AbortSignal.timeout(path === "/api/hybrid" ? 40000 : 10000),
  });
}
const hub = new Hub(dir, call);
hub.member = member;
hub.suspended = !!member && /^0{64}$/.test(secret);
const gate = new Gate(hub, profile, call);
hub.semantic = new Semantic(hub.log);
setInterval(() => !hub.suspended && drain().catch(() => {}), 45000);
const server = http.createServer(async (req, res) => {
  const fail = (n) => {
    res.writeHead(n, { "Content-Type": "text/plain; charset=utf-8" });
    res.end(
      n === 503
        ? "Chưa nối được VPS. Kiểm tra mạng rồi tải lại trang."
        : "Yêu cầu không hợp lệ.",
    );
  };
  if (
    req.headers.host !== "127.0.0.1:47830" ||
    (req.headers.origin && req.headers.origin !== origin) ||
    (!["same-origin", "none", undefined].includes(
      req.headers["sec-fetch-site"],
    ) &&
      !(
        req.method === "GET" &&
        req.url === "/" &&
        req.headers["sec-fetch-mode"] === "navigate" &&
        req.headers["sec-fetch-dest"] === "document"
      ))
  )
    return fail(403);
  const path = req.url;
  if (path === "/hub/ready" && req.method === "POST") {
    let n = "";
    for await (const b of req) {
      n += b;
      if (n.length > 36) return fail(400);
    }
    if (!/^[a-f0-9-]{36}$/.test(n)) return fail(400);
    return res.end(createHmac("sha256", hub.token).update(n).digest("hex"));
  }
  if (path === "/hub/account") return gate.api(req, res);
  if (hub.suspended && path.startsWith("/hub/")) return fail(403);
  if (
    (path.startsWith("/hub/") || path === "/api/status") &&
    !(
      req.headers.authorization === "Bearer " + hub.clientToken &&
      !req.headers.origin &&
      path === "/hub/action"
    )
  ) {
    if (!gate.checked) {
      try {
        await gate.boot();
      } catch {
        return fail(503);
      }
    }
    if (gate.email && !gate.valid(req)) return fail(403);
  }
  if (path.startsWith("/hub/")) return hub.api(req, res);
  const scan = req.method === "POST" && path === "/api/status";
  if (
    !/^\/(|hub\.svg|assets\/[\w.-]+\.(css|js|woff2|svg)|api\/status)$/.test(
      path,
    )
  )
    return fail(404);
  if (
    scan &&
    (req.headers.origin !== origin || req.headers["x-hub-scan"] !== "1")
  )
    return fail(403);
  if (!scan && req.method !== "GET") return fail(405);
  if (scan && busy) return fail(409);
  if (!scan && path !== "/api/status") {
    try {
      const name = path === "/" ? "index.html" : path.slice(1);
      const mime = {
        html: "text/html; charset=utf-8",
        js: "text/javascript",
        css: "text/css",
        svg: "image/svg+xml",
        woff2: "font/woff2",
      };
      const bytes = readFileSync(join(process.cwd(), "dist", name));
      res.writeHead(200, {
        "Content-Type": mime[name.split(".").pop()],
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy":
          "default-src 'self'; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; img-src 'self' data:; font-src 'self' data:; style-src 'self' 'unsafe-inline'",
      });
      return res.end(bytes);
    } catch {
      return fail(404);
    }
  }
  if (scan) busy = true;
  try {
    if (scan || !localStatus) localStatus = await probe();
    const r = await call(path);
    const bytes = r.ok
      ? Buffer.from(
          JSON.stringify({ ...(await r.json()), snapshot: localStatus }),
        )
      : Buffer.from(await r.arrayBuffer());
    for (const name of [
      "content-type",
      "cache-control",
      "content-security-policy",
      "x-content-type-options",
    ])
      if (r.headers.has(name)) res.setHeader(name, r.headers.get(name));
    res.writeHead(r.status);
    res.end(bytes);
  } catch {
    fail(503);
  } finally {
    if (scan) busy = false;
  }
});
server.on("error", () => process.exit(1));
server.listen(47830, "127.0.0.1", async () => {
  if (link) ready = true;
  else connect();
  setInterval(() => {
    for (const [id, t] of gate.sessions)
      if (t <= Date.now()) gate.sessions.delete(id);
    if (gate.email && !gate.sessions.size) gate.lock();
  }, 10000);
  const tick = () =>
    !hub.suspended &&
    hub.inbox.tick().catch(() => console.error("Inbox unavailable"));
  setInterval(tick, 20000);
  setInterval(() => {
    if (!gate.email || gate.sessions.size)
      hub.connector.pulse().catch(() => {});
  }, 6000);
  setInterval(
    () => !hub.suspended && hub.inbox.desktop.tick().catch(() => {}),
    8000,
  );
  setTimeout(tick, 4000);
  console.log(origin);
  drain().catch(() => {});
  for (let i = 0; i < 45 && !ready; i++) await delay(400);
  if (ready) {
    try {
      await gate.boot();
      hub.sync().catch(() => {});
      localStatus = await probe();
      const r = await call("/api/status");
      console.log("Initial scan", r.status);
    } catch {
      console.error("Scan failed");
    }
  }
});
function close() {
  closing = true;
  link?.close();
  ssh?.kill();
  server.close();
  process.exit();
}
for (const sig of ["SIGINT", "SIGTERM"]) process.once(sig, close);
