// Optional Windows worker, apart from the personal Hub profile. The paired session
// stays on disk only when the user asks for it at pairing, encrypted by Windows.
import { createServer } from "node:http";
import { connect, createServer as listen } from "node:net";
import { request } from "node:https";
import { Resolver } from "node:dns/promises";
import { lookup } from "node:dns";
import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { join } from "node:path";
import { once } from "node:events";
import { hostname } from "node:os";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { prepare } from "./first.mjs";
import { Hub } from "./hub.mjs";
import { Semantic } from "./semantic.mjs";
import { probe } from "./probe.mjs";
import { createWebServer } from "./web.mjs";
import { checkRoot, suggestRoot } from "./root.mjs";
import { choosePath } from "./picker.mjs";
import {
  dropSession,
  loadSession,
  openAtSignIn,
  root,
  saveSession,
  whole,
} from "./keep.mjs";

const host = "memory.finora.io.vn";
const home = join(process.env.LOCALAPPDATA, "AI-Memory-Hub", "finora");
const background = process.argv.includes("--background");
const hidden = process.argv.includes("--hidden");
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
// A newer package in another folder takes over without pairing again.
const pipe =
  "\\\\.\\pipe\\finora-" +
  createHash("sha256")
    .update(process.env.LOCALAPPDATA.toLowerCase())
    .digest("hex")
    .slice(0, 32);
let current,
  handOver = () => false,
  again = () => {};
const claim = () =>
  new Promise((ok) => {
    const only = listen((c) => {
      let asked = "";
      c.setEncoding("utf8");
      c.setTimeout(3000, () => c.destroy());
      c.on("error", () => {});
      c.on("data", (t) => {
        asked += t;
        if (asked.length > 2000) return c.destroy();
        if (!asked.endsWith("\n")) return;
        let from, quiet;
        try {
          ({ from, quiet } = JSON.parse(asked));
        } catch {
          return c.destroy();
        }
        if (from !== root && handOver()) return c.end();
        c.end(current ? "1" : "");
        if (current && !quiet) {
          again();
          openPage(current);
        }
      });
    });
    only.once("error", () => ok(false));
    only.listen(pipe, () => ok(only.unref()));
  });
const wake = () =>
  new Promise((ok) => {
    let shown = false;
    const c = connect(pipe, () =>
      c.write(JSON.stringify({ from: root, quiet: background }) + "\n"),
    );
    c.on("data", () => (shown = true));
    c.on("error", () => ok(false));
    c.on("close", () => ok(shown));
  });
async function start(s) {
  const dir = join(home, s.id);
  prepare(dir);
  let closed = false,
    granted = false,
    // Each time the app opens the page, one browser may receive the cookie.
    openings = 1;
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
    if (r.status === 401 && !closed) {
      quit();
      if (s.keep) {
        dropSession(home);
        // Sync must not stop in silence. Ask to pair again once.
        spawn(
          process.execPath,
          [fileURLToPath(import.meta.url), "--ended"],
          { detached: true, windowsHide: true, stdio: "ignore" },
        ).unref();
      }
    }
    return r;
  };
  const hub = new Hub(dir, call, Buffer.from(s.vault, "hex"), true);
  hub.token = secret();
  hub.clientToken = secret();
  hub.member = s.id;
  hub.semantic = new Semantic(hub.log);
  // A kept device works on its own. Otherwise it waits for its page to open.
  hub.canReceive = () => (granted || !!s.keep) && !closed;
  handOver = () => {
    if (!s.keep || closed || hub.runs.size) return false;
    quit();
    return true;
  };
  again = () => openings++;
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
          const known = gate.valid(req);
          if (!known) {
            if (openings < 1) return send(403, {});
            openings--;
            granted = true;
          }
          if (!known || s.keep)
            res.setHeader(
              "Set-Cookie",
              "finora_worker=" +
                sid +
                "; Path=/; HttpOnly; SameSite=Strict; Max-Age=43200",
            );
          return send(200, {
            member: true,
            email: s.email,
            locked: false,
            companion: true,
          });
        }
        if (op === "logout" && gate.valid(req)) {
          if (s.keep) dropSession(home);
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
  // The first time, the page that connected this machine moves on by itself.
  if (s.folder)
    try {
      hub.connector.root.set(s.folder);
    } catch {} // The Hub asks for another folder on its sync screen.
  else if (!background || !s.keep)
    openPage(current + (hub.connector.root.folder ? "" : "/sync"));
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
  if (!s.keep) setTimeout(quit, 43200000);
  hub.sync().catch(() => {});
}
const token = secret(),
  nonce = secret();
let working = false,
  asked,
  origin;
const escape = (x) =>
  x.replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");
// Choose a folder here, allow this machine once on the web, then come back.
// The code that returns is useless without the verifier, which never leaves.
const page = createServer(async (req, res) => {
  const reply = (code, v = {}) => {
    res.writeHead(code, { "Content-Type": "application/json" });
    res.end(JSON.stringify(v));
  };
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'none'; script-src 'nonce-" +
      nonce +
      "'; connect-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
  );
  if ("http://" + req.headers.host !== origin || req.url !== "/")
    return reply(403);
  if (req.method === "GET") {
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    return res.end(
      readFileSync(new URL("./finora.html", import.meta.url), "utf8")
        .replace("NONCE", nonce)
        .replace("ENDED", process.argv.includes("--ended") ? "" : "hidden")
        .replace("FOLDER", () => escape(asked?.folder || suggestRoot(home))),
    );
  }
  if (req.method !== "POST" || req.headers.origin !== origin)
    return reply(403);
  try {
    let raw = "";
    for await (const b of req) {
      raw += b;
      if (raw.length > 2000) return reply(400);
    }
    const a = JSON.parse(raw),
      link = req.headers["x-link"];
    if (a.op === "choose" && link === token)
      return reply(200, { folder: await choosePath("folder") });
    if (a.op === "begin" && link === token) {
      asked = {
        folder: checkRoot(a.folder, home),
        state: secret(),
        verifier: secret(),
      };
      const challenge = createHash("sha256")
        .update(asked.verifier)
        .digest("hex");
      return reply(200, {
        to:
          "https://" +
          host +
          "/#connect=" +
          [page.address().port, asked.state, challenge].join(".") +
          "." +
          encodeURIComponent(hostname().slice(0, 48)),
      });
    }
    if (a.op !== "finish" || !asked || link !== asked.state || working)
      return reply(403);
    working = true;
    const { folder, verifier } = asked;
    const response = await post({
        op: "enroll",
        code: a.code,
        verifier,
        keep: true,
      }),
      s = await response.json();
    if (!response.ok)
      return reply(400, {
        error: (s.error || "Chưa kết nối được.") + " Mở lại Finora-Windows.cmd để thử lại.",
      });
    if (!whole(s)) throw Error("Finora trả lời không đúng. Hãy thử lại.");
    try {
      prepare(home);
      saveSession(home, s);
      s.keep = true;
      openAtSignIn();
    } catch {} // Sync still works now. Only the next start asks again.
    try {
      checkRoot(folder, home, s.id);
      s.folder = folder;
    } catch {} // Used by another account. The Hub asks for a folder instead.
    await start(s);
    reply(200, { to: current + "/sync" });
    page.close();
  } catch (e) {
    reply(400, {
      error: e.code
        ? "Kiểm tra mạng và quyền truy cập thư mục trên máy này."
        : e.message,
    });
  } finally {
    working = false;
  }
});
// A worker that is closing still owns the pipe for a moment.
for (let i = 0; !(await claim()); i++) {
  if (await wake()) process.exit(0);
  if (i > 20) throw Error("Finora is still closing.");
  await delay(150);
}
let saved = null;
try {
  saved = loadSession(home);
} catch {
  // Unreadable here, for example after a Windows password reset. Pair again.
}
if (saved) {
  await start({ ...saved, keep: true });
  try {
    openAtSignIn();
  } catch {}
} else {
  page.listen(0, "127.0.0.1");
  await once(page, "listening");
  origin = "http://127.0.0.1:" + page.address().port;
  current = origin + "/#" + token;
  openPage(current);
  const waiting = current;
  page.once("close", () => {
    if (current === waiting) current = undefined;
  });
  setTimeout(() => page.close(), 3600000).unref();
}
// The launcher waits for this before it closes its window.
if (hidden) process.disconnect?.();
