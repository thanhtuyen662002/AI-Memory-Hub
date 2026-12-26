// Optional Windows worker, apart from the personal Hub profile. The paired session
// stays on disk only when the user asks for it at pairing, encrypted by Windows.
import { createServer } from "node:http";
import { connect, createServer as listen } from "node:net";
import { request } from "node:https";
import { Resolver } from "node:dns/promises";
import { lookup } from "node:dns";
import { execFile, execFileSync, spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { join, normalize } from "node:path";
import { once } from "node:events";
import { hostname } from "node:os";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";
import { prepare } from "./first.mjs";
import { Hub } from "./hub.mjs";
import { engine } from "./model.mjs";
import { Semantic } from "./semantic.mjs";
import { probe } from "./probe.mjs";
import { createWebServer } from "./web.mjs";
import { bare, checkRoot, lastRoot, suggestRoot } from "./root.mjs";
import { choosePath } from "./picker.mjs";
import { dress } from "./look.mjs";
import { askMove, askTidy, describe, dropOld, homeOf, meaningOf, memoryOf, missing, move, oldOnes, placeOf, retire, settled, tidy, untidy } from "./place.mjs";
import { awake, release, Update, updateBusy } from "./update.mjs";
import {
  dropSession,
  listInStart,
  loadSession,
  openAtSignIn,
  pipe,
  root,
  saveSession,
  stayClosed,
  whole,
} from "./keep.mjs";

// An update asks first whether all of its parts are there.
if (process.argv.includes("--check")) process.exit(0);
const host = "memory.finora.io.vn";
const base = join(process.env.LOCALAPPDATA, "AI-Memory-Hub", "finora");
// The folder the owner chose, known once this is the only Hub.
let home = homeOf(base);
const background = process.argv.includes("--background");
const hidden = process.argv.includes("--hidden");
// Connected before, and not any more: opened by itself to say so.
const ended = background || process.argv.includes("--ended");
const secret = () => randomBytes(32).toString("hex");
// After an update the page that is open goes on: same address, same keys.
let resume = {};
try {
  resume = JSON.parse(process.env.FINORA_RESUME);
} catch {}
delete process.env.FINORA_RESUME;
// Without a page there is only a box of Windows.
function complain(text) {
  const code = Buffer.from(text).toString("base64");
  spawn(join(process.env.SystemRoot, "System32", "WindowsPowerShell", "v1.0", "powershell.exe"), ["-NoProfile", "-Command",
    "Add-Type -AssemblyName System.Windows.Forms;[void][Windows.Forms.MessageBox]::Show([Text.Encoding]::UTF8.GetString([Convert]::FromBase64String('" + code + "')),'Hub Windows')"],
  { detached: true, windowsHide: true, stdio: "ignore" }).unref();
}
function openPage(url) {
  spawn("rundll32.exe", ["url.dll,FileProtocolHandler", url], {
    detached: true,
    windowsHide: true,
    stdio: "ignore",
  }).unref();
}
async function post(payload, session, time = 45000, idle = 0) {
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
        signal: AbortSignal.timeout(time),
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
        const parts = [];
        let size = 0;
        res.on("data", (chunk) => {
          parts.push(chunk);
          if ((size += chunk.length) > 48000000) res.destroy(Error());
        });
        res.on("error", reject);
        res.on("end", () =>
          resolve(
            new Response(Buffer.concat(parts), {
              status: res.statusCode,
              headers: { "Content-Type": res.headers["content-type"] || "application/json" },
            }),
          ),
        );
      },
    );
    req.on("error", reject);
    if (idle) awake(req, idle);
    req.end(body);
  });
}
// One worker per Windows account. Opening the app again only shows its page,
// so nothing secret crosses this pipe. It answers "1" while there is a page.
// Another package takes over without pairing again, also one that was unpacked
// over the files of the running one. So a program is its folder and its files.
const files = createHash("sha256");
for (const dir of ["agent", "server", "src"])
  for (const name of readdirSync(join(root, dir)).filter((x) => x.endsWith(".mjs")).sort())
    files.update(readFileSync(join(root, dir, name)));
// A release may differ in its pages only.
const me = root + "|" + files.digest("hex").slice(0, 16) + "|" + (release(root)?.at || "");
let current,
  handOver = () => false,
  // Taken off this machine. A Hub that is not connected yet has nothing to finish.
  leave = () => (setTimeout(() => process.exit(0), 100), true),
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
        let from, quiet, close;
        try {
          ({ from, quiet, close } = JSON.parse(asked));
        } catch {
          return c.destroy();
        }
        // Only the Hub of that folder, and "1" while an AI is at work.
        if (close) return c.end(close === root && !leave() ? "1" : "");
        if (from !== me && handOver()) return c.end();
        c.end(current ? "1" : "");
        if (current && !quiet) {
          again();
          openPage(current);
        }
      });
    });
    only.once("error", () => ok(false));
    only.listen(pipe(), () => ok(only.unref()));
  });
const wake = () =>
  new Promise((ok) => {
    let shown = false;
    const c = connect(pipe(), () =>
      c.write(JSON.stringify({ from: me, quiet: background }) + "\n"),
    );
    c.on("data", () => (shown = true));
    c.on("error", () => ok(false));
    c.on("close", () => ok(shown));
  });
async function start(s) {
  const dir = memoryOf(home, s.id, s.email);
  if (home !== base) prepare(home);
  prepare(dir);
  let closed = false,
    granted = !!resume.granted,
    // Each time the app opens the page, one browser may receive the cookie.
    openings = 1;
  function quit() {
    if (closed) return;
    closed = true;
    hub.suspended = true;
    current = undefined;
    for (const run of hub.runs.values()) run.controller.abort();
    for (const peer of hub.peers) peer.end();
    hub.connector.desk.close();
    setTimeout(() => process.exit(0), 800);
  }
  const hide = (off) => {
    try {
      hub.connector.share.hide(off);
    } catch {} // The next start tries again.
  };
  // One refusal can come from a service that is just being updated. The
  // connection is over only when the answer stays the same.
  let doubt = false;
  async function recheck() {
    doubt = true;
    for (const wait of [2000, 3000]) {
      await delay(wait);
      const r = await post({ op: "status" }, s).catch(() => {});
      if (closed || r?.status !== 401) return (doubt = false);
    }
    // What this machine may not know any more leaves the project folders too.
    hide();
    quit();
    if (!s.keep) return;
    dropSession(home);
    // Sync must not stop in silence. Ask to connect again.
    spawn(process.execPath, [fileURLToPath(import.meta.url), "--ended"], {
      detached: true,
      windowsHide: true,
      stdio: "ignore",
    }).unref();
  }
  const call = async (path, raw) => {
    if (closed) throw Error("Phiên đã đóng.");
    const op = {
      "/api/sync": "sync",
      "/api/hybrid": "hybrid",
      "/api/attachment":"attachment",
      "/api/status": "status",
    }[path];
    if (!op) throw Error("Thao tác không khả dụng.");
    const r = await post({ op, data: raw ? JSON.parse(raw) : undefined }, s);
    if (r.status === 401 && !closed && !doubt) void recheck();
    return r;
  };
  const hub = new Hub(dir, call, Buffer.from(s.vault, "hex"), true, true);
  hub.token = resume.token || secret();
  hub.clientToken = secret();
  hub.member = s.id;
  const meaning = meaningOf(home);
  // One engine and one model for every account on this PC.
  hub.semantic = new Semantic(hub.log, join(meaning, "model-e5-v1"), undefined, {
    dir: join(meaning, engine.name),
    load: async () => {
      const r = await post({ op: "windowsSearch" }, s, 900000, 20000);
      if (!r.ok || r.headers.get("content-type") !== "application/octet-stream") throw Error("No engine");
      return Buffer.from(await r.arrayBuffer());
    },
  });
  if (hub.connector.cfg.noMeaning) hub.semantic.turn(false);
  // A kept device works on its own. Otherwise it waits for its page to open.
  hub.canReceive = () => (granted || !!s.keep) && !closed && !hub.updating;
  handOver = () => {
    if (!s.keep || closed || updateBusy(hub) || !update.give()) return false;
    quit();
    return true;
  };
  leave = () => {
    if (closed) return true;
    if (updateBusy(hub) || !update.give()) return false;
    // What this machine will not keep up to date leaves the project folders.
    hide();
    quit();
    return true;
  };
  again = () => openings++;
  const sid = resume.sid || secret();
  const update = new Update(root, home, {
    ask: async () => {
      const r = await post({ op: "windowsRelease" }, s, 20000);
      if (!r.ok) throw Error("No release");
      return r.json();
    },
    load: async () => {
      const r = await post({ op: "windowsPackage" }, s, 900000, 20000);
      if (!r.ok) throw Error("No package");
      return Buffer.from(await r.arrayBuffer());
    },
    busy: () => updateBusy(hub),
    hold: (on) => (hub.updating = on),
    start: (watch) => {
      const child = spawn(process.execPath, [watch, root], {
        cwd: home,
        detached: true,
        windowsHide: true,
        stdio: "ignore",
        env: { ...process.env, FINORA_RESUME: JSON.stringify({ port: server.address().port, token: hub.token, sid, granted }) },
      });
      child.on("error", () => {});
      child.unref();
      return child;
    },
  });
  hub.connector.update = update;
  update.enabled=!!s.keep;
  hub.connector.desk.settle(settled(base));
  try {
    const { root: folders, desk: { storage } } = hub.connector;
    storage.follow();
    // Nothing of the owner lies in there yet, so it comes along without a question.
    if (settled(base, "projects") && folders.beside()?.to && bare(folders.folder)) storage.gather();
  } catch (e) {
    console.warn("gather", e.code || e.message);
  }
  // Closes this Hub and opens the one of the folder it has now, for the same page.
  const over = () => {
    next(root, { port: server.address().port, token: hub.token, sid, granted });
    quit();
  };
  const drop = async (same) => {
    const old = oldOnes(base, same);
    if (old.some((x) => x.toLowerCase() === normalize(root).toLowerCase())) throw Error("Hub đang chạy từ bản cũ. Tắt Hub, mở lại từ biểu tượng rồi xóa.");
    // Its entry in the list of programs goes first, while its files are there.
    // It asks this Hub over the pipe, so this one has to stay able to answer.
    for (const x of old) if (existsSync(join(x, "agent", "install.mjs"))) await new Promise((ok) => {
      try {
        execFile(process.execPath, [join(x, "agent", "install.mjs"), "out"], { windowsHide: true, timeout: 60000 }, () => ok());
      } catch {
        ok();
      }
    });
    dropOld(base, same);
  };
  // The names from before get their turn when this version has shown that it works
  // and nobody needs the Hub. Then the program under its old name goes.
  if (s.keep) setInterval(() => {
    if (closed || update.working || updateBusy(hub)) return;
    if (oldOnes(base, true).length) return void drop(true).catch(() => {});
    if (!untidy(base)) return;
    askTidy(base);
    over();
  }, 30000);
  hub.connector.desk.storage.place = {
    meaning,
    describe: () => describe(base, root),
    dropOld: () => drop(false),
    move: (folder, more) => {
      if (closed || !s.keep || updateBusy(hub) || !update.give()) throw Error("Hub đang bận. Đợi một lát rồi chuyển.");
      const { to, need } = askMove(base, folder, { ...more, root, people: { [s.id]: s.email }, packed: !!release(root) });
      // The answer reaches the page first. The new Hub waits for this one to end.
      setTimeout(over, 300);
      return { to, need };
    },
  };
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
        const input=JSON.parse(raw),{op}=input;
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
            build: update.own?.at,
          });
        }
        if(["projectChallenge","projectAccess","undoDirect","database","workload","extensions"].includes(op) && gate.valid(req)){
          const desk=hub.connector.desk;
          if(hub.suspended || hub.updating || !desk.live)return send(403,{});
          try{
            if(op==="workload")return send(200,desk.workload(input));
            if(op==="database")return send(200,desk.sql(input));
            if(op==="projectChallenge"){
              if(input.project && (!hub.connector.here(input.project) || !hub.connector.binding(input.project)))
                return send(400,{error:"Hãy chọn thư mục trên máy."});
              const r=await post({op},s);
              if(!r.ok || !gate.valid(req))return send(403,{error:"Cần xác nhận lại tài khoản."});
              const {salt,email,otp}=await r.json();
              const bytes=input.project?(await desk.directCopy(input.project,"size")).bytes:0;
              return send(200,{salt,email,otp,device:hub.log.device,bytes});
            }
            if(op==="undoDirect" && input.recover===true && input.confirmed===true){
              if(desk.busy || hub.runs.size || input.folder!==hub.connector.binding(input.project) ||
                input.device!==hub.log.device || !desk.accessStatus(input.project).recover)return send(403,{});
              const job=desk.direct={project:input.project,folder:input.folder};
              try{return send(200,await desk.directCopy(input.project,"after",job));}
              finally{delete desk.direct;hub.ping();}
            }
            if(op==="undoDirect")return input.confirmed===true?send(200,desk.undoDirect(input)):send(403,{});
            const method=op==="extensions"?"extensions":"selectAccess";
            return send(200,await desk[method](input,async()=>{
              const r=await post({op:"confirmProject",proof:input.proof,code:input.code},s);
              const data=await r.json();
              if(!r.ok)throw Error(data.error || "Chưa xác nhận được tài khoản.");
              return data.verified===true && gate.valid(req) && !hub.suspended && !hub.updating;
            }));
          }catch(e){return send(400,{error:e.code?"Chưa thực hiện được trên máy này.":e.message});}
        }
        if (op === "logout" && gate.valid(req)) {
          hide(true);
          if (s.keep) {
            dropSession(home);
            stayClosed();
          }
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
  // The Hub before this one needs a moment to let go of the address.
  for (let i = 0; ; i++)
    try {
      server.listen(i < 20 ? resume.port || 0 : 0, "127.0.0.1");
      await once(server, "listening");
      break;
    } catch (e) {
      if (i > 20) throw e;
      await delay(200);
    }
  resume = {};
  hub.origin = "http://127.0.0.1:" + server.address().port;
  current = hub.origin + "/#unlock/" + hub.token;
  // The first time, the page that connected this machine moves on by itself.
  if (s.folder)
    try {
      hub.connector.root.set(s.folder);
    } catch (e) {
      // For example the folder of another account. The Hub says it and asks.
      hub.connector.root.refused = e.message;
    }
  else if (!background) openPage(current);
  setInterval(() => {
    if (hub.canReceive()) hub.connector.pulse(true).catch(() => {});
  }, 6000);
  setInterval(() => {
    if (hub.canReceive()) void hub.connector.mirror.tick();
    if (!closed) hub.connector.share.tick();
  }, 10000);
  setInterval(() => {
    if (hub.canReceive()) hub.inbox.tick().catch(() => {});
  }, 20000);
  setInterval(() => {
    if (hub.canReceive()) hub.inbox.desktop.tick().catch(() => {});
  }, 8000);
  if (!s.keep) setTimeout(quit, 43200000);
  else setInterval(() => !closed && void update.tick(), 15000);
  setTimeout(() => !closed && update.settled(), 3000);
  hub.sync().catch(() => {});
}
const token = secret(),
  nonce = secret(),
  name = hostname().slice(0, 48);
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
    const before = lastRoot(home);
    res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    return res.end(
      dress(readFileSync(new URL("./finora.html", import.meta.url), "utf8"), req.headers.cookie)
        .replace("NONCE", nonce)
        .replaceAll("ENDED", ended ? "" : "hidden")
        .replace(
          "HINT",
          before
            ? "Giữ thư mục đã dùng để tiếp tục như trước, hoặc chọn một thư mục trống."
            : "Chọn một thư mục trống. Mỗi dự án là một thư mục con, giống nhau trên mọi máy.",
        )
        .replace("FOLDER", () => escape(asked?.folder || before || suggestRoot(home))),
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
    // Back from the web, the page only knows the key of its own request.
    if (link !== token && !(asked && link === asked.state)) return reply(403);
    if (a.op === "choose") return reply(200, { folder: await choosePath("sync") });
    if (a.op === "leave" && ended) {
      stayClosed();
      reply(200);
      return page.close();
    }
    if (a.op === "begin") {
      asked = {
        folder: checkRoot(a.folder, home, "", lastRoot(home)),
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
          encodeURIComponent(name),
      });
    }
    if (a.op !== "finish" || link !== asked?.state || working) return reply(403);
    working = true;
    try {
      await finish(a.code);
    } finally {
      working = false;
    }
    reply(200, { to: current });
    page.close();
  } catch (e) {
    // What Windows says comes with a code and in English.
    reply(400, {
      error: e.code ? "Chưa làm được trên máy này. Mở lại Hub Windows rồi thử lại." : e.message,
    });
  }
});
async function finish(code) {
  const { folder, verifier } = asked;
  const r = await post({ op: "enroll", code, verifier, name, keep: true }).catch(() => {}),
    s = await r?.json().catch(() => ({}));
  if (!r?.ok || !whole(s))
    throw Error(
      (r ? s.error || "Finora chưa trả lời đúng." : "Chưa kết nối được. Kiểm tra mạng.") +
        " Bấm Kết nối máy này để thử lại.",
    );
  try {
    prepare(home);
    saveSession(home, s);
    s.keep = true;
    openAtSignIn();
    listInStart();
  } catch {} // Sync still works now. Only the next start asks again.
  await start({ ...s, folder });
}
// Opens the Hub of a folder in place of this one.
function next(folder, resume) {
  const own = join(folder, "node", "node.exe");
  const child = spawn(existsSync(own) ? own : process.execPath, [join(folder, "agent", "finora.mjs"), "--background"], {
    cwd: folder, detached: true, windowsHide: true, stdio: "ignore", env: { ...process.env, FINORA_RESUME: JSON.stringify(resume) },
  });
  child.on("error", () => {});
  child.unref();
}
// A worker that is closing still owns the pipe for a moment.
for (let i = 0; !(await claim()); i++) {
  if (await wake()) process.exit(0);
  if (i > 20) throw Error("Finora is still closing.");
  await delay(150);
}
// Nothing is open yet, so this is the moment to move.
const moved = [move(base, undefined, prepare), tidy(base)].some(Boolean), place = placeOf(base);
home = homeOf(base);
if (missing(base)) {
  // Better no Hub than one that starts from nothing while the drive is away.
  complain(missing(base));
  process.exit(1);
}
retire(base);
if (place.program && place.program !== root && release(root) && existsSync(join(place.program, "agent", "finora.mjs"))) {
  // The program has moved too. Its icons and its entry follow.
  if (moved) try {
    execFileSync(process.execPath, [join(place.program, "agent", "install.mjs"), "in"], { windowsHide: true, stdio: "ignore", timeout: 60000 });
  } catch {}
  if (moved || !(release(root).at > (release(place.program)?.at || 0))) {
    next(place.program, resume);
    if (hidden) process.disconnect?.();
    await delay(300);
    process.exit(0);
  }
}
// Right after signing in Windows can be too slow for the first try. When it
// stays unreadable, for example after a password reset, connect again.
let saved = null;
for (let i = 0; i < 2 && !saved; i++)
  try {
    saved = loadSession(home);
  } catch {}
if (saved) {
  await start({ ...saved, keep: true });
  try {
    openAtSignIn();
    listInStart();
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
  // Nobody may be here when the connection ends, so that page stays open.
  if (!ended) setTimeout(() => page.close(), 43200000).unref();
}
// The launcher waits for this before it closes its window.
if (hidden) process.disconnect?.();
