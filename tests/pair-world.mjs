// Two real Hubs of one person, the real website gate in front of the real AI
// service, and folders on disk. No AI starts here.
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, unlinkSync, utimesSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { Hub } from "../agent/hub.mjs";
import { Engine } from "../server/engine.mjs";
import { createPortal, digest, Fault } from "../enterprise/service.mjs";
import { rooms } from "../enterprise/rooms.mjs";

export async function world(t, WindowsHub = Hub, memoryOnly = false, chosen = false) {
  const dir = mkdtempSync(join(tmpdir(), "hub-root-")), token = () => randomBytes(32).toString("hex");
  const engine = new Engine(dir, token()), key = randomBytes(32), hubs = new Set(), calls = [];
  // `editing` names the project the AIs change now. `refuse(a)` answers instead of the VPS.
  const net = { down: false, editing: "", refuse: () => "" };
  let portal, service;
  const boot = () => {
    portal?.close();
    portal = createPortal(dir, key, (d, k, db) =>
      (service = rooms(d, k, db, async (actor, a) => {
        const error = net.refuse(a);
        if (error) return Response.json({ error }, { status: 400 });
        // An approved edit holds the project the way the service marks it.
        if (net.editing) engine.jobs.set("held", { actor, project: "work-" + digest(net.editing), id: "held", locks: true, status: "running", steps: [], at: Date.now() });
        else engine.jobs.delete("held");
        try {
          return Response.json(await engine.handle(actor, a));
        } catch (e) {
          return Response.json({ error: e.message, kind: e.kind, stale: e.stale, account: e.account }, { status: 400 });
        }
      }, undefined, undefined, undefined, { memoryOnly, clock: () => Date.now() + (net.later || 0) })));
  };
  boot();
  const ticket = token(), email = "owner@example.test", ip = "127.0.0.1";
  portal.bootstrap(email, digest(ticket));
  const ctx = { ip, setCookie(v) { this.cookie = v; } };
  ctx.sid = (await portal.act({
    op: "activate", email, ticket, proof: token(),
    wrapped: randomBytes(100).toString("base64"), pub: randomBytes(65).toString("base64"),
  }, ctx)).sid;
  const paired = {};
  for (const name of ["pc", "laptop"]) {
    const verifier = token();
    const { code } = await portal.act({ op: "hub", data: { op: "pairWindows", challenge: digest(verifier) } }, ctx);
    paired[name] = await portal.device({ op: "enroll", code, verifier, keep: true, name }, { ip });
  }
  const actor = paired.pc.id;
  async function close(h) {
    clearInterval(h.poll); clearInterval(h.heartbeat);
    clearTimeout(h.timer); clearTimeout(h.debounce);
    // A round or a daily copy may still be running in the background.
    h.connector.desk.close();
    await h.connector.mirror.ticking;
    await h.log.syncing;
    while (h.log.saving) await new Promise((ok) => setTimeout(ok, 20));
    h.log.db.close();
    hubs.delete(h);
  }
  t.after(async () => {
    for (const h of hubs) await close(h);
    portal.close();
    rmSync(dir, { recursive: true, force: true, maxRetries: 14 });
  });
  const machine = (name) => {
    // `chosen`: laid out as on a PC whose owner chose a place for the Hub.
    const base = join(dir, "profile-" + name, chosen ? "Memory" : ""), root = join(dir, "sync-" + name), s = paired[name];
    mkdirSync(base, { recursive: true });
    const hub = new WindowsHub(base, async (path, body) => {
      if (net.down) throw new TypeError("fetch failed");
      const op = path.slice(5), data = JSON.parse(body);
      if (op === "hybrid") calls.push(name + ":" + data.op);
      try {
        return Response.json(await portal.device({ op, data }, s));
      } catch (e) {
        // What enterprise/http.mjs answers.
        if (!(e instanceof Fault)) throw e;
        return Response.json({ error: e.message, ...e.more }, { status: e.status });
      }
    }, Buffer.from(s.vault, "hex"), true, memoryOnly);
    hubs.add(hub);
    hub.member = s.id;
    // Never the programs of the person who runs the tests.
    const home = join(dir, "home-" + name);
    mkdirSync(home, { recursive: true });
    hub.connector.share.home = hub.inbox.home = home;
    const file = (p) => join(root, p);
    const act = (action, a = {}, project = "Cá nhân") =>
      hub.dispatch({ op: "hybrid", project, action, ...a });
    return {
      hub, root, act, file, home,
      put(p, text) {
        mkdirSync(dirname(file(p)), { recursive: true });
        writeFileSync(file(p), text);
        const at = new Date(Date.now() - 60000);
        utimesSync(file(p), at, at);
      },
      get: (p) => (existsSync(file(p)) ? readFileSync(file(p), "utf8") : null),
      drop: (p) => unlinkSync(file(p)),
      async go(n = 1) {
        while (n--) { await hub.sync(); await hub.connector.mirror.tick(); }
        await hub.sync();
      },
      state: (project = "Cá nhân") => hub.connector.root.describe().projects.find((x) => x.name === project),
      restart: async () => (await close(hub), machine(name)),
    };
  };
  const cloud = async (path, project = "Cá nhân") =>
    (await engine.handle(actor, { op: "download", project })).files.find((f) => f.path === path)?.text ?? null;
  const names = async (project = "Cá nhân") =>
    (await engine.handle(actor, { op: "download", project })).files.map((f) => f.path).sort();
  return { dir, machine, calls, net, engine, actor, boot, cloud, names, room: () => service.room(email), status: () => portal.act({ op: "infra" }, ctx), web:data=>portal.act({op:"hub",data},ctx) };
}
export const start = async (m) => { await m.act("rootSet", { folder: m.root }); await m.go(2); };
