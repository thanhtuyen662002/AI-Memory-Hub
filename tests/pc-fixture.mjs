// Personal Hubs on several PCs and the VPS they share, for the screen tests. The
// Hub, its sign-in, the accounts, the ledger, the bridge and the engine are the
// real ones. AI programs, ssh and Windows' own windows are played here, and
// nothing outside a temporary folder and 127.0.0.1 can be reached.
import cp from "node:child_process";
import { syncBuiltinESMExports } from "node:module";
import { EventEmitter, once } from "node:events";
import { PassThrough } from "node:stream";
import { createInterface } from "node:readline";
import { promisify } from "node:util";
import http from "node:http";
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
import { AxeBuilder } from "@axe-core/playwright";
import ssh2 from "ssh2";
import { fits, themes } from "./ui.mjs";

// The Hub looks both up while it is loaded. Its switch "open with Windows"
// writes into the second one.
const base = mkdtempSync(join(tmpdir(), "hub-pc-"));
process.env.LOCALAPPDATA = join(base, "local");
process.env.APPDATA = join(base, "roaming");
delete process.env.GEMINI_API_KEY;
delete process.env.HUB_GEMINI_MODEL;
delete process.env.AIMH_PRIMARY;

// ---- What may start, and what is played

const machines = new Map(), refused = [];
const may = (file, args) =>
  /(^|[\\/])(git|msedge|taskkill|whoami|icacls|ssh-keygen)(\.exe)?$/i.test(file) ||
  /^taskkill /i.test(file) ||
  (file === process.execPath && (args.includes("--test") || args[0] === "agent/setup-project.mjs" || args.includes("agent/mcp.mjs")));
for (const name of ["spawn", "spawnSync", "exec", "execSync", "execFile", "execFileSync", "fork"]) {
  const real = cp[name];
  const check = (file, args) => {
    args = Array.isArray(args) ? args : [];
    if (may(String(file), args)) return;
    // Asking Windows for an app is harmless, but slow and different on each PC.
    if (!args.some((x) => String(x).includes("Get-AppxPackage"))) refused.push(name + " " + file);
    throw Error("Không được chạy trong bản thử.");
  };
  cp[name] = (file, args, ...rest) => {
    if (name === "spawn" && /[\\/]ssh\.exe$/i.test(file)) return ssh(args);
    check(file, args);
    return real(file, args, ...rest);
  };
  if (real[promisify.custom]) cp[name][promisify.custom] = (file, args, ...rest) => (check(file, args), real[promisify.custom](file, args, ...rest));
}
syncBuiltinESMExports();
const fetched = globalThis.fetch;
globalThis.fetch = (url, options) => {
  const { origin, port, hostname, protocol } = new URL(url?.url || url);
  // The bridge hands the work of the AIs to a service of its own.
  if (origin === "http://127.0.0.1:47833") return engines.get(options.headers.Authorization)(JSON.parse(options.body));
  if (hostname === "127.0.0.1" && protocol === "http:" && port !== "47830") return fetched(url, options);
  refused.push("fetch " + origin);
  throw TypeError("fetch failed");
};
const engines = new Map();

// Two programs of ssh are used: the owner enters a key for an account, and a
// machine talks to its account over the key that was entered for it.
function ssh(args) {
  const child = Object.assign(new EventEmitter(), { stdin: new PassThrough(), stdout: new PassThrough(), stderr: new PassThrough() });
  const end = (code) => {
    if (child.over) return;
    child.over = true;
    child.stdout.end();
    setImmediate(() => child.emit("close", code));
  };
  child.kill = () => (end(null), true);
  const [user, ip] = args.find((a) => /^(opc|aimh-link)@/.test(a)).split("@"), vps = machines.get(ip);
  const file = args[args.indexOf("-i") + 1], lines = createInterface({ input: child.stdin });
  if (user === "opc")
    lines.once("line", (line) => {
      const [id, pub] = line.split(" ");
      const right = file === vps.key && args.at(-1).endsWith("/server/authorize.sh") && /^[a-f0-9-]{36}$/.test(id) && (pub === "remove" || /^[A-Za-z0-9+/]{68}$/.test(pub));
      if (!right || vps.net.down) return end(1);
      if (pub === "remove") vps.keys.delete(id);
      else vps.keys.set(id, pub);
      end(0);
    });
  else {
    const mine = ssh2.utils.parseKey(readFileSync(file)).getPublicSSH().toString("base64"), id = [...vps.keys].find(([, k]) => k === mine)?.[0];
    if (!id || vps.net.down) end(255);
    lines.on("line", async (line) => {
      const { seq, path, body, token } = JSON.parse(line);
      if (vps.net.down) return end(255);
      const account = path === "/api/account";
      const r = await fetched(vps.url + path, {
        method: path === "/api/status" ? "GET" : "POST",
        headers: { "X-Hub-Person": id, Authorization: "Member " + token },
        body: path === "/api/status" ? undefined : account ? JSON.stringify({ ...JSON.parse(body), id }) : body,
      }).catch(() => ({ status: 503, text: () => "" }));
      child.stdout.write(JSON.stringify({ seq, status: r.status, body: await r.text() }) + "\n");
    });
  }
  return child;
}

const { Hub } = await import("../agent/hub.mjs");
const { Gate } = await import("../agent/gate.mjs");
const { MemberLink } = await import("../agent/member.mjs");
const { createWebServer } = await import("../agent/web.mjs");
const { first } = await import("../agent/first.mjs");
const { directSession } = await import("../agent/direct.mjs");
const { stable } = await import("../agent/log.mjs");
const { Accounts } = await import("../server/accounts.mjs");
const { Bridge } = await import("../server/bridge.mjs");
const { Engine } = await import("../server/engine.mjs");
const { Ledger, relay } = await import("../server/ledger.mjs");

export { stable };
export const workspace = (project) => stable("workspace:" + project);
export const until = async (test, what, ms = 30000) => {
  for (const end = Date.now() + ms; Date.now() < end; await new Promise((done) => setTimeout(done, 40))) {
    const v = await test();
    if (v) return v;
  }
  throw Error("Waited too long for " + what);
};

// ---- The VPS

// `answer(who, prompt)` is what the invented AIs on it say.
let count = 0;
export async function world({ answer = async () => ({ text: "Đã xem." }) } = {}) {
  const dir = mkdtempSync(join(base, "world-")), ip = "192.0.2." + ++count, access = randomBytes(32).toString("hex"), pass = randomBytes(8).toString("hex");
  const accounts = new Accounts(dir), ledger = new Ledger(dir), bridge = new Bridge(accounts, pass);
  const engine = new Engine(dir, randomBytes(32).toString("hex"), async (options, seat, prompt) => answer(options, prompt));
  // Real ones would start programs or ask the providers.
  engine.checkKey = async () => {};
  const started = [];
  engine.launch = ({ id, params }) => {
    const child = Object.assign(new EventEmitter(), { id, params, stdin: new PassThrough(), stdout: new PassThrough(), stderr: new PassThrough(), read: "" });
    child.end = (code) => {
      if (!child.over) setImmediate(() => child.emit("close", code));
      child.over = true;
    };
    child.kill = () => child.end(null);
    child.stdin.on("data", (x) => (child.read += x));
    // Asked what is left of an account, they say nothing. Only sign-ins are played.
    if (params[0] !== "login") return (child.end(1), child);
    started.push(child);
    if (id === "codex") child.stdout.write("Open https://auth.openai.com/codex/device\nand enter KX4P-9TQZ" + started.length + "\n");
    if (id === "antigravity") child.stdout.write("Visit https://accounts.google.com/o/oauth2/auth?client_id=test\n");
    return child;
  };
  engines.set("Bearer " + pass, async ({ actor, a }) => {
    try {
      return Response.json(await engine.handle(actor, a));
    } catch (e) {
      return Response.json({ error: e.message, ...(e.stale && { stale: e.stale }), ...(e.kind && { kind: e.kind }) }, { status: 400 });
    }
  });
  // Who may do what is decided here as in server/index.mjs, which needs Linux.
  const server = http.createServer((req, res) => {
    const fail = (n) => (res.writeHead(n), res.end());
    const admin = req.headers.authorization === "Bearer " + access, token = req.headers.authorization?.match(/^Member ([a-f0-9]{64})$/)?.[1];
    if (req.url === "/api/account") return accounts.handle(req, res, admin, token);
    const id = admin ? "" : accounts.device(token);
    if (!admin && (!id || id !== req.headers["x-hub-person"])) return fail(403);
    const actor = admin ? "owner" : accounts.actor(id);
    if (req.url === "/api/hybrid") return bridge.handle(actor, req, res);
    if (req.url === "/api/sync") return relay(req, res, actor === "owner" ? ledger : accounts.store(id));
    if (req.url !== "/api/status") return fail(404);
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ server: { at: Date.now(), os: "Oracle Linux 9.6", arch: "aarch64", cpu: 4, ram: 24e9, available: 16e9, disk: 2e11, free: 1.4e11, uptime: 1728000 } }));
  });
  // A connection that is closed while it is used again would look like a lost network.
  server.keepAliveTimeout = 0;
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const known = ip + " ssh-ed25519 " + "A".repeat(68), pcs = [], pages = [];
  const w = {
    dir, ip, known, accounts, ledger, bridge, engine, started, refused,
    key: join(dir, "owner.key"),
    url: "http://127.0.0.1:" + server.address().port,
    keys: new Map(),
    net: { down: false },
    // The sealed key that a further PC can be given with a password.
    sealed: null,
    async store(expected, next) {
      if (expected !== undefined) {
        assert.equal(expected, revision(w.sealed));
        w.sealed = next;
      }
      return w.sealed;
    },
    // The owner asks through the tunnel of the main PC.
    async admin(path, body) {
      if (w.net.down) throw Error("Tunnel offline");
      return fetched(w.url + path, { method: body ? "POST" : "GET", headers: { Authorization: "Bearer " + access }, body });
    },
    // What a new PC does with the VPS key itself, without the connection of ssh.
    direct: () => ({
      ip, known,
      store: w.store,
      async admin(path, body) {
        const v = await w.admin(path, body), out = await v.json();
        if (out.members) out.members = out.members.filter((m) => m.email === "may-" + m.id.slice(0, 12) + "@device.local" && !w.keys.has(m.id));
        return Response.json(out, { status: v.status });
      },
      member: (token = "") => (path, body) =>
        fetched(w.url + path, { method: "POST", headers: { "X-Hub-Person": JSON.parse(body).id, Authorization: "Member " + token }, body }),
      async authorize(id, pub, action = "add") {
        if (action === "remove") return void (w.keys.get(id) === pub && w.keys.delete(id));
        assert(!w.keys.has(id), "a key of somebody else is never replaced");
        w.keys.set(id, pub);
      },
      close() {},
    }),
    folder: (name) => join(dir, name),
    // The page that a PC without a Hub opens. `key`: it has the VPS key.
    async setup(name, key = true) {
      const folder = join(dir, name);
      const session = directSession(folder, async () => w.direct(), (path) => {
        if (!key || path !== "D:\\Keys\\VPS") throw Error("Thư mục này không có khóa SSH và thông tin VPS.");
        return { host: ip, pin: "SHA256:" + "a".repeat(43), key: { getPublicSSH: () => Buffer.from("k") } };
      }, false);
      const page = await first(folder, false, session);
      pages.push(page.server);
      return { ...page, folder, url: page.origin + "/#" + page.token };
    },
    // The main PC of the owner has the VPS key. `usual`: at the place where a
    // program that the Hub starts looks for it. Only one can be there.
    main(name = "PC-01", { usual, ...more } = {}) {
      const folder = usual ? join(process.env.LOCALAPPDATA, "AI-Memory-Hub") : join(dir, name);
      mkdirSync(folder, { recursive: true });
      writeFileSync(join(folder, "profile.json"), JSON.stringify({ ip, key: w.key }));
      writeFileSync(join(folder, "oracle_hosts"), known + "\n");
      writeFileSync(join(folder, "access"), access);
      return w.start(name, folder, more);
    },
    // A Hub on a PC that is connected, as agent/launch.mjs starts it.
    async start(name, folder, { given = {}, play = async () => ({ text: "Đã xem." }), programs = ["codex", "antigravity"] } = {}) {
      const profile = JSON.parse(readFileSync(join(folder, "profile.json"), "utf8")), link = profile.member && new MemberLink(folder, profile.ip);
      const token = () => readFileSync(join(folder, "access"), "utf8").trim();
      const call = !link ? w.admin : async (path, body) => {
        const sent = token();
        if (path === "/api/sync" && hub.suspended) return new Response(null, { status: 403 });
        const r = await link.call(path, body, sent);
        if (path === "/api/sync" && r.status === 403 && sent === token()) {
          hub.suspended = true;
          gate.lock();
        }
        return r;
      };
      const hub = new Hub(folder, call), home = join(dir, "home-" + pcs.length);
      mkdirSync(home);
      hub.member = profile.member;
      hub.inbox.home = home;
      hub.connector.cfg.name = name;
      const did = [];
      hub.installed = (id) => programs.includes(id);
      const { sampleNode } = await import("./sample-node.mjs");
      const program = (o) => sampleNode(hub.connector.binding(o.project),"gia.test.mjs",
        'import test from "node:test";\ntest("giá trên ' + name + '", () => {});\n')(o);
      hub.program = async (o) => {
        did.push(o.id + (o.write ? " writes" : ""));
        // The second one is what really runs a test of the project.
        return play(o, program);
      };
      const gate = new Gate(hub, profile, call, async () => ({ known, store: w.store, close() {} }));
      const asked = watch(hub, given, programs);
      const server = createWebServer(hub, gate, call, async () => ({ at: Date.now(), sources: {} }));
      server.listen(0, "127.0.0.1");
      await once(server, "listening");
      hub.origin = "http://127.0.0.1:" + server.address().port;
      const m = {
        name, folder, home, hub, gate, link, server, asked, did,
        url: hub.origin + "/#unlock/" + hub.token,
        origin: hub.origin,
        act: (action, a = {}, project = "Cá nhân") => hub.dispatch({ op: "hybrid", project, action, ...a }),
        project: (project) => hub.dispatch({ op: "project", project }),
        read: (file) => readFileSync(join(folder, file), "utf8"),
        // The rounds that the program makes every few seconds, made faster.
        live() {
          m.rounds = setInterval(() => {
            if (hub.suspended) return;
            if (hub.canReceive()) hub.connector.pulse().catch(() => {});
            hub.sync().catch(() => {});
          }, 400);
        },
      };
      pcs.push(m);
      return m;
    },
    async close() {
      for (const s of [server, ...pages, ...pcs.map((m) => m.server)]) {
        s.closeAllConnections();
        s.close();
      }
      for (const { hub, link, rounds } of pcs) {
        clearInterval(rounds);
        for (const run of hub.runs.values()) run.controller.abort();
        hub.dismiss();
        for (let i = 0; hub.runs.size && i < 100; i++) await new Promise((done) => setTimeout(done, 40));
        for (const t of [hub.poll, hub.heartbeat]) clearInterval(t);
        for (const t of [hub.timer, hub.debounce]) clearTimeout(t);
        await hub.connector.mirror.ticking;
        await hub.log.syncing?.catch(() => {});
        for (let i = 0; hub.log.saving && i < 100; i++) await new Promise((done) => setTimeout(done, 20));
        link?.close();
        hub.log.db.close();
      }
      for (const l of [ledger, ...accounts.ledgers.values()]) l.db.close();
      accounts.db.close();
      machines.delete(ip);
      rmSync(dir, { recursive: true, force: true, maxRetries: 6 });
    },
  };
  machines.set(ip, w);
  return w;
}
const { revision } = await import("../agent/vault-recovery.mjs");
const clean = () => {
  try {
    rmSync(base, { recursive: true, force: true, maxRetries: 6 });
  } catch {}
};

// These open windows, start programs or ask the internet. Here they are only
// written down. `given` has answers of a test, by the name in the list.
const invented = {
  "settings/versions": () => [
    { id: "codex", current: "0.98.0", latest: "0.99.1", managed: false },
    { id: "antigravity", current: "1.6.3", latest: "1.6.3", managed: true },
    { id: "claudecode", current: "", latest: "2.4.7", managed: false },
  ],
  "settings/quotas": () => ({ at: Date.now(), agents: [{ id: "codex", installed: true, limits: [{ name: "5 giờ", remaining: 64, reset: Date.now() + 9e6 }], message: "" }] }),
  "settings/installCli": () => ({ ok: true }),
  "settings/loginCli": () => {},
  "settings/installAi": () => {},
  "settings/extension": () => {},
  "settings/folder": () => {},
  "hybrid/chooseFolder": () => ({ folder: "" }),
  "hybrid/versions": () => ({ cli: [] }),
};
function watch(hub, given, programs) {
  const real = hub.dispatch.bind(hub), asked = [];
  hub.dispatch = async (a, ...who) => {
    const id = ["settings", "hybrid"].includes(a.op) ? a.op + "/" + a.action : a.op, answer = given[id] ?? invented[id];
    asked.push({ id, ...a });
    const v = answer ? await answer(a) : await real(a, ...who);
    // What is installed is different on each PC.
    return id === "settings/state" ? { ...v, programs: [...programs, ...(v.programs.includes("gemini") ? ["gemini"] : [])] } : v;
  };
  return asked;
}

// ---- Files

export function put(folder, files) {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(folder, path)), { recursive: true });
    writeFileSync(join(folder, path), text);
  }
  return folder;
}
// Everything a Hub wrote on a PC, to look for something that must not be there.
export function everything(folder) {
  return readdirSync(folder, { recursive: true }).map((n) => join(folder, n)).filter((p) => existsSync(p) && statSync(p).isFile())
    .map((p) => readFileSync(p).toString("latin1")).join("\n");
}
// `git` of the test itself, so a project can be changed and compared.
export function git(folder) {
  const run = (...a) => cp.execFileSync("git", ["-C", folder, "-c", "user.name=a", "-c", "user.email=a@example.test", ...a], { windowsHide: true });
  run("init", "-q");
  run("add", ".");
  run("commit", "-qm", "a");
  return run;
}

// ---- Windows of a browser

export async function visit(browser, url, suite) {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" }), p = await context.newPage(), problems = [];
  // Long, because several suites may share a busy PC. Nothing waits longer than it has to.
  p.setDefaultTimeout(20000);
  // Pages of others are only written down.
  await context.addInitScript(() => {
    window.opened = [];
    window.open = (url) => (window.opened.push(String(url)), null);
    // A message is gone after some seconds, which a busy PC may sleep through.
    window.said = [];
    new MutationObserver((all) => {
      for (const n of all.flatMap((m) => [...m.addedNodes])) if (n.matches?.(".toast")) window.said.push(n.textContent);
    }).observe(document, { childList: true, subtree: true });
  });
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  p.on("pageerror", (e) => problems.push(e.message));
  p.on("request", (r) => {
    const { protocol, hostname } = new URL(r.url());
    if (!["data:", "blob:"].includes(protocol) && hostname !== "127.0.0.1") problems.push("outside: " + r.url());
  });
  const button = (name, where = p) => where.getByRole("button", { name, exact: true });
  const t = {
    p, context, problems, button,
    label: (name, where = p) => where.getByLabel(name, { exact: true }),
    text: (value, where = p) => where.getByText(value, { exact: typeof value === "string" }),
    line: (text) => p.locator("li").filter({ hasText: text }).last(),
    dialog: (name) => p.getByRole("dialog", name && { name }).last(),
    // Each message counts once, in the order in which they were shown.
    toast: (text) => p.waitForFunction((text) => {
      const at = window.said.findIndex((x) => (text.test ? text.test(x) : x.includes(text)));
      return at >= 0 && window.said.splice(0, at + 1);
    }, text),
    shot: async (name) => {
      if (!process.env.HUB_SHOTS) return;
      mkdirSync(process.env.HUB_SHOTS, { recursive: true });
      await p.screenshot({ path: join(process.env.HUB_SHOTS, suite + "-" + name + ".png"), animations: "disabled" });
    },
    // Opens a section of the settings by its name in the list.
    async settings(name) {
      const nav = p.getByRole("navigation", { name: "Các mục cài đặt" });
      // After a reload the settings open by themselves, a moment later.
      if (new URL(p.url()).hash.startsWith("#settings")) await nav.waitFor();
      else await p.getByRole("button", { name: /^Cài đặt/ }).first().click();
      await button(name, nav).click();
    },
    async file(press) {
      const [got] = await Promise.all([p.waitForEvent("download"), press()]);
      return { name: got.suggestedFilename(), text: readFileSync(await got.path(), "utf8") };
    },
    async size(width, height = 844) {
      await p.setViewportSize({ width, height });
    },
    // Readable in both themes, and nothing cut off on any window.
    async look(name, widths = [390], where) {
      await themes(p, async (scheme) => {
        await p.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))));
        const axe = new AxeBuilder({ page: p }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]);
        const { violations } = await (where ? axe.include(where) : axe).analyze();
        assert.deepEqual(violations.map((v) => v.id + " " + v.nodes[0].target), [], name + " " + scheme);
        await t.shot(name + "-" + scheme);
      });
      const before = p.viewportSize();
      for (const width of widths) {
        await t.size(width);
        await fits(p, name + " " + width);
        if (width === 390) await t.shot(name + "-390");
      }
      await p.setViewportSize(before);
    },
  };
  await p.goto(url);
  return t;
}

// Runs every part, or only the named one. Each has a world of its own, so three
// go on at the same time, in one browser.
export async function parts(suite, list) {
  const { chromium } = await import("playwright-core"), only = process.argv[2], from = Date.now();
  const rest = Object.entries(list).filter(([name]) => !only || name === only), failed = [];
  assert(rest.length, "no part " + only);
  const browser = await chromium.launch({ channel: "msedge" });
  // Only now, so the browser is ended before its files are deleted.
  process.on("exit", clean);
  async function one(name, run) {
    const begin = Date.now(), open = [], worlds = [];
    try {
      await run({
        world: async (o) => worlds[worlds.push(await world(o)) - 1],
        visit: async (url) => open[open.push(await visit(browser, url, suite)) - 1],
      });
      assert.deepEqual(open.flatMap((t) => t.problems), []);
      assert.deepEqual(refused, []);
      console.log("ok · " + name + " · " + ((Date.now() - begin) / 1000).toFixed(1) + " s");
    } catch (e) {
      failed.push(name);
      console.error("FAILED · " + name + "\n", e);
      for (const [i, t] of open.entries()) await t.shot("failed-" + name + "-" + i).catch(() => {});
    }
    for (const t of open) await t.context.close();
    for (const w of worlds) await w.close();
  }
  await Promise.all([1, 2, 3].map(async () => {
    while (rest.length) await one(...rest.shift());
  }));
  const all = ((Date.now() - from) / 1000).toFixed(1) + " s";
  console.log(failed.length ? "FAILED · " + suite + " · " + failed.join(", ") : "PASS · " + suite + " · " + all);
  // Edge can take half a minute to close. It is ended together with this program.
  await Promise.race([browser.close(), new Promise((done) => setTimeout(done, 1500))]);
  process.exit(failed.length ? 1 : 0);
}
