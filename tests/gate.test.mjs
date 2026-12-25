// A paired PC and a page through the real website gate to the real AI service.
// The other sync tests connect the PC straight to the service, so they cannot
// see what the gate refuses or leaves out.
import { DatabaseSync } from "node:sqlite";
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID as uuid } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { setTimeout as delay } from "node:timers/promises";
import { Hub } from "../agent/hub.mjs";
import { stable } from "../agent/log.mjs";
import { Engine } from "../server/engine.mjs";
import { createPortal, digest, Fault } from "../enterprise/service.mjs";
import { rooms } from "../enterprise/rooms.mjs";
import { hasActiveRun } from "../ops/web/check-idle.mjs";
import { codexApp } from "./codex-app.mjs";

const project = "Cá nhân", email = "owner@example.test";
const token = () => randomBytes(32).toString("hex");
async function until(check, what = check) {
  for (let i = 0; i < 400; i++) {
    const v = await check();
    if (v) return v;
    await delay(25);
  }
  assert.fail("Waited too long: " + what);
}
// The website with one person signed in. `play(prompt)` is what the AIs answer.
async function site(t, play = () => "Xong.") {
  const dir = mkdtempSync(join(tmpdir(), "gate-")), key = randomBytes(32), actor = stable("finora:web:v1/" + email);
  const engine = new Engine(dir, token(), async (opts, seat, prompt) => ({ text: await play(prompt) }));
  const people = ["Mây", "Bơ"].map((name) => ({ id: uuid(), name, tag: name, agent: "codex", method: "device", state: "ready", enabled: true }));
  engine.scope(actor).save("profiles", people);
  // `cut(a)` is true for a request that never gets an answer, `hold(a)` lets one wait.
  const net = { editing: false, cut: () => false, hold: () => {}, asked: [] };
  const w = { dir, engine, people, net, ends: [], room: () => w.service.room(email) };
  const open = () => {
    w.portal = createPortal(dir, key, (d, k, db) => (w.service = rooms(d, k, db, async (actor, a) => {
      net.asked.push(a);
      await net.hold(a);
      if (net.cut(a)) throw new TypeError("fetch failed");
      // An approved edit holds the project the way the service marks it.
      if (net.editing) engine.jobs.set("held", { actor, project: "work-" + digest(project), id: "held", locks: true, status: "running", steps: [], at: Date.now() });
      else engine.jobs.delete("held");
      try {
        return Response.json(await engine.handle(actor, a));
      } catch (e) {
        return Response.json({ error: e.message, kind: e.kind, stale: e.stale, account: e.account }, { status: 400 });
      }
    })));
  };
  const close = async () => {
    const { log } = w.room().hub;
    await until(() => !log.saving && !log.syncing);
    w.portal.close();
  };
  // What an update does: the service stops, and the next one opens the same data.
  w.update = async (longest) => {
    const from = Date.now();
    await Promise.race([w.service.drain(longest), delay(9000, 0, { ref: false }).then(() => assert.fail("the service still waits"))]);
    const took = Date.now() - from;
    await close();
    open();
    return took;
  };
  open();
  t.after(async () => {
    for (const end of w.ends) await end();
    // After a failure something may still wait here, which would never end.
    Object.assign(net, { cut: () => false, hold: () => {} });
    for (const { id } of engine.jobs.values()) await engine.handle(actor, { op: "stop", project, job: id }).catch(() => {});
    await w.service.drain(0);
    engine.warm.end(() => true);
    await close();
    rmSync(dir, { recursive: true, force: true, maxRetries: 6 });
  });
  const ticket = token(), proof = token(), ctx = { ip: "127.0.0.1", setCookie(v) { this.cookie = v; } };
  w.portal.bootstrap(email, digest(ticket));
  w.act = (op, a) => w.portal.act({ op, ...a }, ctx);
  ctx.sid = (await w.act("activate", {
    email, ticket, proof, wrapped: randomBytes(100).toString("base64"), pub: randomBytes(65).toString("base64"),
  })).sid;
  w.enter = async () => (ctx.sid = (await w.act("login", { email, proof })).sid);
  w.page = (data) => w.act("hub", { data: { project, ...data } });
  w.pair = async (keep = true) => {
    const verifier = "1".repeat(64), { code } = await w.page({ op: "pairWindows", challenge: digest(verifier) });
    return w.portal.device({ op: "enroll", code, verifier, keep, name: "PC" }, { ip: "127.0.0.1" });
  };
  // A message as the page sends it.
  w.send = async (text, more) => {
    const m = { task: uuid(), id: uuid(), ...more };
    await w.page({ op: "run", new: true, text, members: [], ...m });
    return m;
  };
  w.rows = (task, type) => w.room().hub.log.rows(task).filter((e) => e.type === type);
  w.starts = () => net.asked.filter((a) => a.op === "start").length;
  return w;
}
// The same with a PC that syncs a folder.
async function world(t, play) {
  const w = await site(t, play), { dir } = w, s = await w.pair();
  const base = join(dir, "pc"), root = join(dir, "sync"), heard = [];
  mkdirSync(base);
  const hub = new Hub(base, async (path, body) => {
    const data = JSON.parse(body);
    try {
      return Response.json(await w.portal.device({ op: path.slice(5), data }, s));
    } catch (e) {
      // What enterprise/http.mjs answers.
      if (!(e instanceof Fault)) throw e;
      heard.push([data.op, e.status, e.more?.kind]);
      return Response.json({ error: e.message, ...e.more }, { status: e.status });
    }
  }, Buffer.from(s.vault, "hex"), true);
  hub.member = s.id;
  w.ends.push(async () => {
    hub.suspended = true;
    clearInterval(hub.poll); clearInterval(hub.heartbeat);
    clearTimeout(hub.timer); clearTimeout(hub.debounce);
    await hub.connector.mirror.ticking;
    await hub.log.syncing;
    while (hub.log.saving) await delay(20);
    hub.log.db.close();
  });
  const device = (data) => w.portal.device({ op: "hybrid", data: { project, ...data } }, s);
  const pc = {
    hub,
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
  return { ...w, device, pc, heard, stored: async () => (await device({ op: "download" })).files.find((f) => f.path === "a.js")?.text };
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

test("a message on its way to another machine is taken back from the page", async (t) => {
  const { page, device, service } = await world(t), machine = uuid(), task = uuid();
  // An invented machine. It only says that it is there.
  const beat = () => device({ op: "pulse", device: machine, name: "Máy tiệm", projects: [stable("workspace:" + project)], mirror: [] });
  const waiting = () => [...service.peers.users.values()].flatMap((u) => [...u.requests.values()]).filter((r) => r.to === machine);
  await beat();
  await page({ op: "hybrid", action: "configure", target: machine });
  const sent = page({ op: "run", task, id: uuid(), new: true, text: "Sửa giá trong a.js", members: [] });
  const refused = assert.rejects(sent, /rút lại/);
  while (!waiting().length) await new Promise((ok) => setTimeout(ok, 20));
  assert.deepEqual(await page({ op: "stop", task }), { withdrawn: true });
  await refused;
  assert.equal(waiting().length, 0);
  assert.equal((await beat()).item, undefined, "that machine never hears of it");
  assert.deepEqual((await page({ op: "view" })).tasks, []);
  // Nothing on its way: the answer is the usual one.
  const { task: quiet } = await page({ op: "note", text: "Nghỉ bán ngày rằm" });
  assert.deepEqual(await page({ op: "stop", task: quiet }), { ok: true });
});

test("a full storage still lets a PC delete, and tells it what helps", async (t) => {
  const { dir, pc, heard, room } = await world(t), { hub } = pc, web = room().hub, task = uuid();
  {
    // The owner of the VPS has no limit, so this person is a member.
    const web = new DatabaseSync(join(dir, "web.db"));
    web.exec("UPDATE users SET role='member'");
    web.close();
  }
  const view = () => hub.dispatch({ op: "view", project, seen: {} });
  hub.log.add(task, { project, type: "user", source: "Bạn", text: "Chuyện cũ" });
  await hub.sync();
  assert.equal(web.log.rows(task).length, 1);
  const { db } = web.log, prepare = db.prepare.bind(db), pages = { page_count: 600000, freelist_count: 0, page_size: 4096 };
  db.prepare = (sql) => {
    const name = sql.replace("PRAGMA ", "");
    return name in pages ? { get: () => ({ [name]: pages[name] }) } : prepare(sql);
  };
  await hub.dispatch({ op: "delete", project, task });
  await hub.sync();
  assert.deepEqual([web.log.rows(task), heard], [[], []]);
  await hub.dispatch({ op: "note", project, text: "Trà đào giá 35.000 đ" });
  await assert.rejects(hub.sync(), { kind: "full", message: /Mở trang web và xóa bớt cuộc trò chuyện cũ/ });
  assert.deepEqual(heard.at(-1), [undefined, 400, "full"]);
  let v = await view();
  assert.deepEqual([v.full, v.pending], [true, 1]);
  assert.match(v.issue, /Mở trang web/);
  // A message says so too, not that the network is down.
  const m = { task: uuid(), id: uuid() };
  await pc.act("configure", { target: "cloud" });
  await hub.dispatch({ op: "run", project, new: true, text: "Chào", members: [], ...m });
  await until(() => !hub.runs.size && hub.log.rows(m.task).some((e) => e.type === "finish"), "the end");
  const end = hub.log.rows(m.task).find((e) => e.type === "finish");
  assert.deepEqual([end.state, end.error], ["failed", "full"]);
  assert.match(end.text, /^Chỗ lưu của bạn trên web đã đầy/);
  // The owner made room there. The PC goes on by itself.
  pages.freelist_count = 200000;
  await hub.sync();
  v = await view();
  assert.deepEqual([v.full, v.issue, v.pending], [false, "", 0]);
  assert(web.log.all.some((e) => e.text === "Trà đào giá 35.000 đ"));
});

test("signing out ends the session that waited for the next message, and nothing waits for that", async (t) => {
  const w = await site(t), { apps, launch } = codexApp(({ text }) => (text.includes("chạy mãi") ? undefined : "Xong."));
  Object.assign(w.engine, { live: true, launch });
  w.ends.push(() => apps.forEach((a) => a.exit()));
  const ask = async (text) => {
    const m = await w.send(text);
    await until(() => w.rows(m.task, "finish").length, "an answer");
    return apps.at(-1);
  };
  const first = await ask("Chào bạn"), busy = await w.send("chạy mãi");
  await until(() => apps[1]?.texts.length, "the long run");
  assert.equal(first.running, true);
  await w.act("logout");
  await until(() => !first.running, "the session to end");
  // Whoever is at work goes on, and the answer is there after the next sign-in.
  assert.equal(apps[1].running, true);
  apps[1].tell("item/completed", { item: { type: "agentMessage", text: "Đã tính xong.", phase: null } });
  apps[1].end("completed");
  await w.enter();
  await until(() => w.rows(busy.task, "finish").length, "the long run to end");
  assert.deepEqual(w.rows(busy.task, "answer").map((e) => e.text), ["Đã tính xong."]);

  // A PC that signs out.
  const second = await ask("Còn ai không"), s = await w.pair();
  assert.equal(second.running, true);
  await w.portal.device({ op: "logout" }, s);
  await until(() => !second.running, "the session to end");
  // The AI service says nothing, or cannot be reached.
  for (const trouble of [{ hold: (a) => a.op === "rest" && new Promise(() => {}) }, { cut: (a) => a.op === "rest" }]) {
    Object.assign(w.net, { hold: () => {}, cut: () => false }, trouble);
    assert.deepEqual(await Promise.race([w.act("logout"), delay(3000, "still waits", { ref: false })]), {});
    await assert.rejects(w.act("sessions"), { status: 401 });
    await w.enter();
  }
});

test("an update waits for no run, and the next service writes its end, once", async (t) => {
  const asked = [], answer = Promise.withResolvers();
  const w = await site(t, (prompt) => (asked.push(prompt), answer.promise)), active = () => hasActiveRun(join(w.dir, "rooms"));
  const m = await w.send("Tính tổng ngày");
  // Stopped in the same moment, the service hands the message over first.
  assert(await w.update() < 3000);
  assert.deepEqual([w.starts(), active()], [1, true]);
  // The page asks on, and sees the run as before.
  const v = await w.page({ op: "view", task: m.task, seen: {} });
  assert.deepEqual([v.running.run, v.running.kind, v.tasks[0].state], [m.id, "room", "working"]);
  assert(await w.update() < 3000);
  answer.resolve("Tổng là 2 triệu.");
  await w.page({ op: "sync" });
  await until(() => w.rows(m.task, "finish").length && !w.room().hub.runs.size, "the end");
  assert.deepEqual(["user", "start", "answer", "finish"].map((type) => w.rows(m.task, type).length), [1, 1, 1, 1]);
  assert.deepEqual(w.rows(m.task, "answer").map((e) => [e.text, e.conclusion]), [["Tổng là 2 triệu.", true]]);
  assert.equal(w.rows(m.task, "finish")[0].state, "done");
  assert.deepEqual([w.starts(), asked.length], [1, 1]);
  await until(() => !active(), "the conversation to be free");
  // Nothing goes on, so nothing is waited for.
  assert(await w.update() < 3000);
  assert.equal(w.rows(m.task, "answer").length, 1);
});

test("a PC started a run and went away: the web takes it over, and an update in between loses nothing", async (t) => {
  const answer = Promise.withResolvers(), w = await world(t, () => answer.promise), { hub } = w.pc, m = { task: uuid(), id: uuid() };
  await w.pc.act("configure", { target: "cloud" });
  await hub.dispatch({ op: "run", project, new: true, text: "Tính tổng ngày", members: [], ...m });
  await until(() => hub.log.rows(m.task).some((e) => e.type === "start"), "the start");
  await hub.sync();
  hub.suspended = true;
  const web = () => w.room().hub, lapse = () => w.room().ledger.db.exec("UPDATE claims SET expires=1");
  await w.page({ op: "sync" });
  assert.deepEqual([web().runs.size, web().summary(project)[0].state], [0, "remote"]);
  lapse();
  for (let i = 0; i < 2; i++) await w.page({ op: "sync" });
  assert.deepEqual([web().runs.size, web().summary(project)[0].state], [1, "working"]);
  assert(await w.update() < 3000);
  await w.page({ op: "sync" });
  assert.equal(web().runs.size, 1);
  answer.resolve("Tổng là 2 triệu.");
  await until(() => w.rows(m.task, "finish").length && !web().runs.size, "the end");
  await w.page({ op: "sync" });
  assert.deepEqual(w.rows(m.task, "answer").map((e) => e.text), ["Tổng là 2 triệu."]);
  assert.deepEqual([w.starts(), web().log.lease(m.task), hasActiveRun(join(w.dir, "rooms"))], [1, null, false]);
  // The PC is back. It has the answer too, once, and holds nothing.
  hub.suspended = false;
  await until(() => !hub.runs.size, "the PC to hear of it");
  await hub.sync();
  assert.deepEqual(hub.log.rows(m.task).filter((e) => e.type === "answer").map((e) => e.text), ["Tổng là 2 triệu."]);
  assert.equal(hub.log.lease(m.task), null);
  await w.page({ op: "sync" });
  assert.deepEqual([w.rows(m.task, "answer").length, w.rows(m.task, "finish").length, w.starts()], [1, 1, 1]);
});

test("an update waits for the moments in which something would be lost or done twice", async (t) => {
  const answers = [], w = await site(t, () => {
    answers.push(Promise.withResolvers());
    return answers.at(-1).promise;
  });
  // The service is told to stop while `what(a)` is on its way to the AI service.
  const during = async (what, act) => {
    const gate = Promise.withResolvers(), there = Promise.withResolvers();
    let done = false;
    w.net.hold = (a) => what(a) && (there.resolve(), gate.promise);
    const v = act();
    await there.promise;
    const update = w.update().then(() => (done = true));
    await delay(600);
    const early = done;
    w.net.hold = () => {};
    gate.resolve();
    await update;
    assert.equal(early, false, "it did not wait");
    await w.page({ op: "sync" });
    return v;
  };
  // A message whose accounts are still looked up.
  const named = await during((a) => a.op === "info", () => w.send("Bơ ơi", { members: [w.people[1].id] }));
  assert.deepEqual([w.starts(), w.rows(named.task, "start").length], [1, 1]);
  await until(() => answers.length === 1, "the AI");
  answers[0].resolve("Bơ đây.");
  await until(() => w.rows(named.task, "finish").length, "the end");
  // One that the AI service does not have yet.
  const m = await during((a) => a.op === "start", () => w.send("Tính tổng ngày"));
  assert.deepEqual([w.starts(), w.rows(m.task, "start").length, w.room().hub.runs.size], [2, 1, 1]);
  // A stop it has not heard of.
  assert.deepEqual(await during((a) => a.op === "stop", () => w.page({ op: "stop", task: m.task })), { ok: true });
  assert.deepEqual([w.rows(m.task, "finish").map((e) => e.state), w.room().hub.runs.size], [["cancelled"], 0]);
  assert.equal([...w.engine.jobs.values()].find((j) => j.id === m.id).status, "cancelled");
  // A result that is being written, here a plan whose accounts are looked up.
  await w.page({ op: "hybrid", action: "upload", confirm: true, remove: [], base: (await w.page({ op: "hybrid", action: "info" })).revision, files: [{ path: "menu.mjs", text: "export const coffee = 25;\n" }] });
  const p = await during((a) => a.op === "info" && [...w.room().hub.runs.values()].some((r) => r.ending), async () => {
    const sent = await w.send("Tăng giá cà phê");
    await until(() => answers.length === 3, "the AI");
    answers[2].resolve("Giá nằm trong menu.mjs.\n```hub\n" + JSON.stringify({
      edit: { summary: "Tăng giá", work: [{ member: "@Mây", paths: ["menu.mjs"], task: "Đổi 25 thành 30" }], reviews: [{ member: "@Bơ", task: "Soát giá" }] },
    }) + "\n```");
    return sent;
  });
  assert.deepEqual([w.rows(p.task, "plan").length, w.rows(p.task, "finish").map((e) => e.state), w.room().hub.runs.size], [1, ["approval"], 0]);
  assert.equal(w.starts(), 3);
});

test("an update does not wait for an AI service that is gone, and the message says so", async (t) => {
  const w = await site(t);
  w.net.cut = (a) => ["start", "poll"].includes(a.op);
  const m = await w.send("Tính tổng ngày"), took = await w.update(700);
  assert(took >= 700 && took < 3000, took + " ms");
  w.net.cut = () => false;
  await w.page({ op: "sync" });
  await until(() => w.rows(m.task, "finish").length, "the end");
  const [end] = w.rows(m.task, "finish");
  assert.deepEqual([end.state, end.error], ["failed", "lost"]);
  assert.match(end.text, /Hãy gửi lại/);
  assert.equal(w.engine.jobs.size, 0);
  assert.equal(w.room().hub.log.lease(m.task), null);
});

test("a PC that waits for news holds up no update, and asks the next service", async (t) => {
  const answer = Promise.withResolvers(), w = await site(t, () => answer.promise), s = await w.pair(), m = await w.send("Tính tổng ngày");
  const ask = (more) => w.portal.device({ op: "hybrid", data: { op: "poll", project, job: m.id, ...more } }, s);
  await until(() => w.rows(m.task, "start").length, "the start");
  let now = await ask(), before;
  while (now.version !== before) now = await ask({ version: (before = now.version), wait: 400 });
  const refused = assert.rejects(ask({ version: now.version, wait: 20000 }), { status: 503 });
  await delay(100);
  assert(await w.update() < 3000);
  await refused;
  answer.resolve("Tổng là 2 triệu.");
  await until(async () => (await ask()).status === "done", "the result");
});
