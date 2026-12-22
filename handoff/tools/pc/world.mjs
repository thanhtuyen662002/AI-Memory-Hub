// Real Hubs of a PC with invented files, one pretend VPS in the same process,
// and pages on port 0. Nothing outside the temporary folder is touched.
import "./guard.mjs";
import { from } from "./base.mjs";
import { once } from "node:events";
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, unlinkSync, utimesSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { DatabaseSync } from "node:sqlite";

const { Hub } = await from("agent/hub.mjs");
const { createWebServer } = await from("agent/web.mjs");
const { Engine } = await from("server/engine.mjs");
const { Bridge } = await from("server/bridge.mjs");
const { Ledger } = await from("server/ledger.mjs");
const { Accounts } = await from("server/accounts.mjs");
const { Gate } = await from("agent/gate.mjs");

// These start real programs, windows or downloads on this PC, or ask the
// internet. Every page here gets invented answers instead.
const now = Date.now();
export const invented = {
  "settings/versions": () => [
    { id: "codex", current: "0.98.0", latest: "0.99.1", managed: false },
    { id: "antigravity", current: "1.6.3", latest: "1.6.3", managed: true },
    { id: "claudecode", current: "", latest: "2.4.7", managed: false },
  ],
  "settings/quotas": () => ({
    at: Date.now(),
    agents: [
      {
        id: "codex",
        installed: true,
        limits: [
          { name: "5 giờ", remaining: 64, reset: now + 2.4 * 3600000 },
          { name: "7 ngày", remaining: 18, reset: now + 3 * 86400000 },
        ],
        message: "",
      },
      { id: "antigravity", installed: true, limits: [], message: "Chưa có dữ liệu hạn mức. Kiểm tra đăng nhập CLI." },
      { id: "claudecode", limits: [], message: "Chưa cài CLI." },
    ],
  }),
  "settings/installCli": () => ({ ok: true }),
  "settings/loginCli": () => {},
  "settings/installAi": () => {},
  "settings/startup": () => {},
  "settings/extension": () => {},
  "settings/setup": () => {},
  "settings/pair": () => ({ data: "invented" }),
  "settings/folder": () => {},
  installModel: () => ({ state: "downloading" }),
  "hybrid/rootOpen": () => ({ ok: true }),
  "hybrid/chooseFolder": () => ({ folder: "" }),
};
// Every call is written down, so a script can tell what a button really asked.
export function safe(hub, given = {}, change = {}) {
  const real = hub.dispatch.bind(hub),
    asked = [];
  hub.dispatch = async (a, ...who) => {
    const id = ["settings", "hybrid"].includes(a.op) ? a.op + "/" + a.action : a.op;
    asked.push({ id, ...a });
    const answer = given[id] ?? invented[id];
    const v = answer ? await answer(a) : await real(a, ...who);
    return change[id] ? change[id](v, a) : v;
  };
  return asked;
}

export function world() {
  const dir = mkdtempSync(join(tmpdir(), "local-ui-")),
    key = randomBytes(32),
    actor = randomUUID();
  const engine = new Engine(dir, key.toString("hex")),
    ledger = new Ledger(dir),
    db = new DatabaseSync(":memory:"),
    bridge = new Bridge({ db }, "k");
  const hubs = [],
    servers = [],
    net = { down: false };
  const callFor = () => async (path, body) => {
    if (net.down) throw new TypeError("fetch failed");
    const a = JSON.parse(body || "{}");
    if (path === "/api/sync") return Response.json(ledger.sync(a));
    if (path === "/api/status") return Response.json({
        server: { os: "Oracle Linux 9.6", at: Date.now(), arch: "aarch64", cpu: 4, ram: 25165824000, available: 17179869184, disk: 214748364800, free: 150323855360, uptime: 1728000 },
      });
    try {
      return Response.json(
        ["pulse", "devices", "enqueue", "respond", "reply", "withdraw", "forget"].includes(a.op)
          ? bridge.peers(actor, a)
          : await engine.handle(actor, a),
      );
    } catch (e) {
      return Response.json({ error: e.message }, { status: 400 });
    }
  };
  async function machine(name, companion = true, given = {}, change = {}) {
    const base = join(dir, "profile-" + name),
      root = join(dir, "Finora-" + name),
      home = join(dir, "home-" + name);
    mkdirSync(base);
    mkdirSync(home);
    const call = callFor();
    if (!companion) writeFileSync(join(base, "vault.key"), key.toString("hex"));
    const hub = companion ? new Hub(base, call, key, true) : new Hub(base, call);
    hubs.push(hub);
    hub.inbox.home = home;
    if (companion) {
      hub.member = "account-1";
      hub.token = randomBytes(32).toString("hex");
    }
    hub.connector.cfg.name = name;
    // hub-data adds this field to the view.
    const asked = safe(hub, given, { view: (v) => ({ ...v, companion }), ...change });
    const file = (p) => join(root, p);
    const m = {
      hub, root, file, name, home, base, call, asked,
      act: (action, a = {}, project = "Cá nhân") => hub.dispatch({ op: "hybrid", project, action, ...a }),
      put(p, text) {
        mkdirSync(dirname(file(p)), { recursive: true });
        writeFileSync(file(p), text);
        const at = new Date(Date.now() - 60000);
        utimesSync(file(p), at, at);
      },
      get: (p) => (existsSync(file(p)) ? readFileSync(file(p), "utf8") : null),
      drop: (p) => unlinkSync(file(p)),
      async go(n = 1) {
        while (n--) {
          await hub.sync();
          await hub.connector.mirror.tick();
        }
        await hub.sync();
        await hub.connector.pulse(true).catch(() => {});
      },
      state: (p) => hub.connector.root.describe().projects.find((x) => x.name === p),
      // The page of this machine, as the Windows program serves it.
      async open(gate) {
        const cookie = randomBytes(8).toString("hex");
        const own = {
          email: "chu@finora.test",
          checked: true,
          closed: false,
          valid: (req) => !own.closed && !!req.headers.cookie?.includes("finora_worker=" + cookie),
          async api(req, res) {
            let raw = "";
            for await (const b of req) raw += b;
            const { op } = JSON.parse(raw);
            if (own.closed || req.headers["x-hub-session"] !== hub.token) {
              res.writeHead(403, { "Content-Type": "application/json" });
              return res.end("{}");
            }
            res.writeHead(200, {
              "Content-Type": "application/json",
              "Set-Cookie": "finora_worker=" + cookie + "; Path=/; HttpOnly; SameSite=Strict",
            });
            if (op === "logout") own.closed = true;
            res.end(JSON.stringify(op === "logout" ? { ok: true } : { member: true, email: own.email, locked: false, companion: true }));
          },
        };
        const server = createWebServer(hub, gate || own, call, async () => ({ at: Date.now(), sources: {} }));
        server.listen(0, "127.0.0.1");
        await once(server, "listening");
        servers.push(server);
        hub.origin = "http://127.0.0.1:" + server.address().port;
        return { url: hub.origin + "/#unlock/" + hub.token, gate: own, origin: hub.origin };
      },
    };
    return m;
  }
  // The Hub behind the website, for the same owner.
  async function web() {
    const base = join(dir, "web");
    mkdirSync(base);
    const hub = new Hub(base, callFor(), key);
    hubs.push(hub);
    await hub.sync();
    return hub;
  }
  async function close() {
    for (const s of servers) {
      s.closeAllConnections();
      s.close();
    }
    for (const h of hubs) {
      for (const run of h.runs.values()) run.controller.abort();
      for (let i = 0; h.runs.size && i < 150; i++) await new Promise((ok) => setTimeout(ok, 40));
      clearInterval(h.poll);
      clearInterval(h.heartbeat);
      clearTimeout(h.timer);
      clearTimeout(h.debounce);
      await h.connector.mirror.ticking;
      await h.log.syncing?.catch(() => {});
      for (let i = 0; h.log.saving && i < 100; i++) await new Promise((ok) => setTimeout(ok, 20));
      h.log.db.close();
    }
    ledger.db.close();
    db.close();
    rmSync(dir, { recursive: true, force: true, maxRetries: 6 });
  }
  return { dir, key, actor, machine, web, net, bridge, engine, ledger, close };
}
// A few projects, two machines, one that has been off since yesterday.
export async function sample() {
  const w = world();
  const pc = await w.machine("PC-01"),
    laptop = await w.machine("LAPTOP-MAI");
  await pc.hub.dispatch({ op: "project", project: "Website bán hàng" });
  await pc.hub.dispatch({ op: "project", project: "Công cụ kế toán" });
  const start = async (m) => {
    await m.act("rootSet", { folder: m.root });
    await m.go(2);
  };
  await start(pc);
  await start(laptop);
  pc.put("Cá nhân/ghi-chu.md", "# Việc tuần này\n\n- Gửi báo giá\n");
  pc.put("Website bán hàng/src/cart.mjs", "export function total(items) {\n  let sum = 0;\n  for (const item of items) sum += item.price * item.qty;\n  return sum;\n}\n");
  pc.put("Website bán hàng/src/coupon.mjs", "export const coupons = { TET10: 0.1 };\n");
  pc.put("Website bán hàng/README.md", "# Website bán hàng\n");
  for (let i = 1; i < 31; i++) pc.put("Công cụ kế toán/mau/phieu-" + String(i).padStart(2, "0") + ".txt", "Phiếu " + i + "\n");
  await pc.go(2);
  await laptop.go(3);
  await pc.go();
  const users = w.bridge.users.get(w.actor).devices;
  const old = randomUUID();
  users.set(old, { id: old, name: "MAY-XUONG", at: Date.now() - 20 * 3600000, projects: [], mirror: [{ project: randomUUID(), files: 34, waiting: 0, at: Date.now() - 20 * 3600000 }] });
  return { ...w, pc, laptop, old };
}
