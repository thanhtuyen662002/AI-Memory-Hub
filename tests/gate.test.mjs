// A paired PC and a page through the real website gate to the real AI service.
// The other sync tests connect the PC straight to the service, so they cannot
// see what the gate refuses or leaves out.
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { Hub } from "../agent/hub.mjs";
import { Engine } from "../server/engine.mjs";
import { createPortal, digest, Fault } from "../enterprise/service.mjs";
import { rooms } from "../enterprise/rooms.mjs";

const project = "Cá nhân";
async function world(t) {
  const dir = mkdtempSync(join(tmpdir(), "gate-")), token = () => randomBytes(32).toString("hex");
  const engine = new Engine(dir, token());
  // `cut(a)` is true for a request that never gets an answer.
  const net = { editing: false, cut: () => false };
  const portal = createPortal(dir, randomBytes(32), (d, k, db) =>
    rooms(d, k, db, async (actor, a) => {
      if (net.cut(a)) throw new TypeError("fetch failed");
      // An approved edit holds the project the way the service marks it.
      if (net.editing) engine.jobs.set("held", { actor, project: "work-" + digest(project), id: "held", locks: true, status: "running", steps: [], at: Date.now() });
      else engine.jobs.delete("held");
      try {
        return Response.json(await engine.handle(actor, a));
      } catch (e) {
        return Response.json({ error: e.message, kind: e.kind, stale: e.stale, account: e.account }, { status: 400 });
      }
    }));
  const ticket = token(), email = "owner@example.test";
  portal.bootstrap(email, digest(ticket));
  const ctx = { ip: "127.0.0.1", setCookie(v) { this.cookie = v; } };
  const act = (op, a) => portal.act({ op, ...a }, ctx);
  ctx.sid = (await act("activate", {
    email, ticket, proof: token(), wrapped: randomBytes(100).toString("base64"), pub: randomBytes(65).toString("base64"),
  })).sid;
  const page = (data) => act("hub", { data: { project, ...data } });
  const verifier = "1".repeat(64), { code } = await page({ op: "pairWindows", challenge: digest(verifier) });
  const s = await portal.device({ op: "enroll", code, verifier, keep: true, name: "PC" }, { ip: "127.0.0.1" });
  const base = join(dir, "pc"), root = join(dir, "sync"), heard = [];
  mkdirSync(base);
  const hub = new Hub(base, async (path, body) => {
    const data = JSON.parse(body);
    try {
      return Response.json(await portal.device({ op: path.slice(5), data }, s));
    } catch (e) {
      // What enterprise/http.mjs answers.
      if (!(e instanceof Fault)) throw e;
      heard.push([data.op, e.status, e.more?.kind]);
      return Response.json({ error: e.message, ...e.more }, { status: e.status });
    }
  }, Buffer.from(s.vault, "hex"), true);
  hub.member = s.id;
  t.after(async () => {
    clearInterval(hub.poll); clearInterval(hub.heartbeat);
    clearTimeout(hub.timer); clearTimeout(hub.debounce);
    await hub.connector.mirror.ticking;
    await hub.log.syncing;
    while (hub.log.saving) await new Promise((ok) => setTimeout(ok, 20));
    hub.log.db.close();
    portal.close();
    rmSync(dir, { recursive: true, force: true, maxRetries: 6 });
  });
  const device = (data) => portal.device({ op: "hybrid", data: { project, ...data } }, s);
  const pc = {
    act: (action, a = {}) => hub.dispatch({ op: "hybrid", project, action, ...a }),
    put(p, text) {
      const f = join(root, project, p), at = new Date(Date.now() - 60000);
      if (!existsSync(dirname(f))) mkdirSync(dirname(f), { recursive: true });
      writeFileSync(f, text);
      utimesSync(f, at, at);
    },
    async go(n = 1) {
      while (n--) { await hub.sync(); await hub.connector.mirror.tick(); }
    },
    state: () => hub.connector.root.describe().projects.find((x) => x.name === project).mirror,
  };
  await pc.act("rootSet", { folder: root });
  await pc.go(2);
  pc.put("a.js", "let a = 1;\n");
  await pc.go(2);
  assert.equal(pc.state().state, "ok");
  return { net, page, device, pc, heard, stored: async () => (await device({ op: "download" })).files.find((f) => f.path === "a.js")?.text };
}

test("a folder with a picture stays in sync, and the AIs hear its name", async (t) => {
  const { pc, device, heard } = await world(t);
  pc.put("logo.png", "png");
  await pc.go(3);
  assert.deepEqual([pc.state().state, pc.state().issue], ["ok", ""]);
  assert.deepEqual((await device({ op: "info" })).withheld.map((f) => f.path), ["logo.png"]);
  assert.deepEqual(heard, []);
});

test("what a page leaves out of an upload reaches the AIs as well", async (t) => {
  const { page, device } = await world(t);
  const { revision } = await device({ op: "info" });
  await page({
    op: "hybrid", action: "upload", confirm: true, base: revision, remove: [],
    files: [{ path: "b.js", text: "let b = 1;\n" }], withheld: [{ path: "bai.pdf", why: "Không phải tệp chữ" }],
  });
  assert.deepEqual((await device({ op: "info" })).withheld, [{ path: "bai.pdf", why: "Không phải tệp chữ" }]);
});

test("a file saved while the AIs edit waits and goes up afterwards", async (t) => {
  const { net, pc, heard, stored } = await world(t);
  net.editing = true;
  pc.put("a.js", "let a = 2;\n");
  await pc.go(2);
  assert.equal(pc.state().state, "wait");
  assert(heard.every(([, , kind]) => kind === "busy") && heard.length);
  net.editing = false;
  await pc.go(3);
  assert.equal(pc.state().state, "ok");
  assert.equal(await stored(), "let a = 2;\n");
});

test("one lost answer of the AI service is not a refusal", async (t) => {
  const { net, pc, heard, stored } = await world(t);
  net.cut = (a) => a.op === "upload";
  pc.put("a.js", "let a = 2;\n");
  await pc.go(1);
  assert.deepEqual(heard[0], ["upload", 503, undefined]);
  net.cut = () => false;
  await pc.go(3);
  assert.equal(pc.state().state, "ok");
  assert.equal(await stored(), "let a = 2;\n");
});
