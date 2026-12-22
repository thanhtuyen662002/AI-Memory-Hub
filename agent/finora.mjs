// Optional Windows worker. No persistent network credentials or personal Hub profile.
import { createServer } from "node:http";
import { connect, createServer as listen } from "node:net";
import { request } from "node:https";
import { Resolver } from "node:dns/promises";
import { lookup } from "node:dns";
import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { join } from "node:path";
import { once } from "node:events";
import { readFileSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { prepare } from "./first.mjs";
import { Hub } from "./hub.mjs";
import { Semantic } from "./semantic.mjs";
import { probe } from "./probe.mjs";
import { createWebServer } from "./web.mjs";

const host = "memory.finora.io.vn";
const secret = () => randomBytes(32).toString("hex");
function openPage(url) {
  spawn("rundll32.exe", ["url.dll,FileProtocolHandler", url], {
    detached: true,
    windowsHide: true,
    stdio: "ignore",
  }).unref();
}
async function post(payload, session) {
  const body = JSON.stringify(payload);
  const resolver = new Resolver({ timeout: 3000, tries: 2 });
  resolver.setServers(["1.1.1.1", "1.0.0.1"]);
  return new Promise((resolve, reject) => {
    const req = request(
      {
        host,
        servername: host,
        path: "/device",
        method: "POST",
        signal: AbortSignal.timeout(45000),
        lookup: (name, options, cb) =>
          lookup(name, options, (err, ip, family) => {
            if (!err) return cb(null, ip, family);
            resolver.resolve4(name).then(
              (addresses) =>
                options.all
                  ? cb(
                      null,
                      addresses.map((address) => ({ address, family: 4 })),
                    )
                  : cb(null, addresses[0], 4),
              cb,
            );
          }),
        headers: {
          "Content-Type": "application/json",
          "X-Finora": "1",
          "Content-Length": Buffer.byteLength(body),
          ...(session
            ? {
                "X-Tab": session.sid,
                Authorization: "Device " + session.access,
              }
            : {}),
        },
      },
      (res) => {
        let result = "";
        res.setEncoding("utf8");
        res.on("data", (chunk) => {
          result += chunk;
          if (result.length > 16000000) res.destroy(Error());
        });
        res.on("error", reject);
        res.on("end", () =>
          resolve(
            new Response(result, {
              status: res.statusCode,
              headers: { "Content-Type": "application/json" },
            }),
          ),
        );
      },
    );
    req.on("error", reject);
    req.end(body);
  });
}
// One worker per Windows account. Opening the app again only shows its page,
// so nothing secret crosses this pipe. It answers "1" while there is a page.
const pipe =
  "\\\\.\\pipe\\finora-" +
  createHash("sha256")
    .update(process.env.LOCALAPPDATA.toLowerCase())
    .digest("hex")
    .slice(0, 32);
let current;
const claim = () =>
  new Promise((ok) => {
    const only = listen((c) => {
      c.on("error", () => {});
      c.end(current ? "1" : "");
      if (current) openPage(current);
    });
    only.once("error", () => ok(false));
    only.listen(pipe, () => ok(only.unref()));
  });
const wake = () =>
  new Promise((ok) => {
    let shown = false;
    const c = connect(pipe);
    c.on("data", () => (shown = true));
    c.on("error", () => ok(false));
    c.on("close", () => ok(shown));
  });
async function start(s) {
  const dir = join(process.env.LOCALAPPDATA, "AI-Memory-Hub", "finora", s.id);
  prepare(dir);
  let closed = false,
    granted = false;
  function quit() {
    if (closed) return;
    closed = true;
    hub.suspended = true;
    current = undefined;
    for (const run of hub.runs.values()) run.controller.abort();
    for (const peer of hub.peers) peer.end();
    setTimeout(() => process.exit(0), 800);
  }
  const call = async (path, raw) => {
    if (closed) throw Error("Phiên đã đóng.");
    const op = {
      "/api/sync": "sync",
      "/api/hybrid": "hybrid",
      "/api/status": "status",
    }[path];
    if (!op) throw Error("Thao tác không khả dụng.");
    const r = await post({ op, data: raw ? JSON.parse(raw) : undefined }, s);
    if (r.status === 401) quit();
    return r;
  };
  const hub = new Hub(dir, call, Buffer.from(s.vault, "hex"), true);
  hub.token = secret();
  hub.clientToken = secret();
  hub.member = s.id;
  hub.semantic = new Semantic(hub.log);
  hub.canReceive = () => granted && !closed;
  const sid = secret();
  const gate = {
    email: s.email,
    checked: true,
    valid: (req) =>
      !closed &&
      granted &&
      req.headers.cookie?.split("; ").includes("finora_worker=" + sid),
    async api(req, res) {
      const send = (status, v) => {
        res.writeHead(status, {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
        });
        res.end(JSON.stringify(v));
      };
      if (
        req.method !== "POST" ||
        req.headers.origin !== hub.origin ||
        req.headers["x-hub-session"] !== hub.token ||
        closed
      )
        return send(403, {});
      try {
        let raw = "";
        for await (const b of req) {
          raw += b;
          if (raw.length > 4096) return send(413, {});
        }
        const { op } = JSON.parse(raw);
        if (op === "state") {
          if (!granted) {
            res.setHeader(
              "Set-Cookie",
              "finora_worker=" +
                sid +
                "; Path=/; HttpOnly; SameSite=Strict; Max-Age=43200",
            );
            granted = true;
          } else if (!gate.valid(req)) return send(403, {});
          return send(200, {
            member: true,
            email: s.email,
            locked: false,
            companion: true,
          });
        }
        if (op === "logout" && gate.valid(req)) {
          post({ op: "logout" }, s).catch(() => {});
          send(200, { ok: true });
          quit();
          return;
        }
        return send(403, { error: "Quản lý phiên tại memory.finora.io.vn." });
      } catch {
        return send(400, {});
      }
    },
  };
  const server = createWebServer(hub, gate, call, probe);
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  hub.origin = "http://127.0.0.1:" + server.address().port;
  current = hub.origin + "/#unlock/" + hub.token;
  openPage(current);
  setInterval(() => {
    if (hub.canReceive()) hub.connector.pulse(true).catch(() => {});
  }, 6000);
  setInterval(() => {
    if (hub.canReceive()) void hub.connector.mirror.tick();
  }, 10000);
  setInterval(() => {
    if (hub.canReceive()) hub.inbox.tick().catch(() => {});
  }, 20000);
  setInterval(() => {
    if (hub.canReceive()) hub.inbox.desktop.tick().catch(() => {});
  }, 8000);
  setTimeout(quit, 43200000);
  hub.sync().catch(() => {});
}
const token = secret(),
  nonce = secret();
let pairing = false,
  origin;
const page = createServer(async (req, res) => {
  const reply = (code, text) => {
    res.writeHead(code, { "Content-Type": "text/plain; charset=utf-8" });
    res.end(text);
  };
  res.setHeader("Cache-Control", "no-store");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'none'; script-src 'nonce-" +
      nonce +
      "'; connect-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  );
  if ("http://" + req.headers.host !== origin || req.url !== "/")
    return reply(403, "");
  if (req.method === "GET") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    return res.end(
      readFileSync(new URL("./finora.html", import.meta.url), "utf8").replace(
        "NONCE",
        nonce,
      ),
    );
  }
  if (
    req.method !== "POST" ||
    req.headers.origin !== origin ||
    req.headers["x-link"] !== token ||
    pairing
  )
    return reply(403, "");
  pairing = true;
  try {
    let raw = "";
    for await (const b of req) {
      raw += b;
      if (raw.length > 1000) return reply(400, "");
    }
    const { code, email } = JSON.parse(raw);
    const response = await post({ op: "enroll", code, email }),
      s = await response.json();
    if (!response.ok) return reply(400, s.error || "Kiểm tra lại mã.");
    if (
      !/^[a-f0-9-]{36}$/.test(s.id) ||
      ![s.access, s.vault].every((v) => /^[0-9a-f]{64}$/.test(v))
    )
      throw Error();
    await start(s);
    page.close();
    reply(200, "Đã mở Hub Windows. Bạn có thể đóng thẻ này.");
  } catch {
    reply(400, "Kiểm tra mạng và quyền truy cập thư mục Windows.");
  } finally {
    pairing = false;
  }
});
// A worker that is closing still owns the pipe for a moment.
for (let i = 0; !(await claim()); i++) {
  if (await wake()) process.exit(0);
  if (i > 20) throw Error("Finora is still closing.");
  await delay(150);
}
page.listen(0, "127.0.0.1");
await once(page, "listening");
origin = "http://127.0.0.1:" + page.address().port;
current = origin + "/#" + token;
openPage(current);
// The launcher waits for this before it closes its window.
if (process.argv.includes("--hidden")) process.disconnect?.();
const waiting = current;
page.once("close", () => {
  if (current === waiting) current = undefined;
});
setTimeout(() => page.close(), 600000).unref();
