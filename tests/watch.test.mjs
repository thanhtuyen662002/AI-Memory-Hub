// The long poll of the page: news at once, silence otherwise, only what changed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes, randomUUID as uuid } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import { Hub } from "../agent/hub.mjs";
import { Ledger } from "../server/ledger.mjs";

async function start(t, { profiles = [], devices = [], pc = false } = {}) {
  const dir = mkdtempSync(join(tmpdir(), "watch-")), vps = new Ledger(mkdtempSync(join(tmpdir(), "watch-vps-")));
  const world = { profiles, devices, asked: [] };
  const hub = new Hub(dir, async (path, body) => {
    const a = JSON.parse(body);
    if (path === "/api/sync") return Response.json(vps.sync(a));
    world.asked.push(a.op);
    if (a.op === "devices") return Response.json({ devices: world.devices });
    return Response.json({ profiles: world.profiles });
  }, randomBytes(32), pc);
  hub.patience = 1500;
  await hub.sync();
  t.after(() => {
    clearInterval(hub.poll);
    clearInterval(hub.heartbeat);
    hub.dismiss();
    clearTimeout(hub.timer);
    clearTimeout(hub.debounce);
    hub.log.db.close();
    vps.db.close();
  });
  // A page: it keeps what it has and asks for the rest.
  const page = (project, task = "") => {
    const self = { project, task, seen: {}, data: {} };
    self.ask = async () => {
      const d = await hub.dispatch({ op: "view", project: self.project, task: self.task, seen: self.seen });
      self.seen = d.seen;
      if (d.same) return d;
      const old = self.data;
      self.data = { ...old, ...d };
      if (d.rowsFrom) self.data.rows = [...old.rows.slice(0, d.rowsFrom), ...d.rows];
      return d;
    };
    return self;
  };
  const say = (task, text, more) => hub.log.add(task, { project: "Shop", type: "user", source: "Bạn", text, ...more });
  return { hub, world, page, say };
}
const took = async (job) => {
  const from = Date.now();
  return { value: await job, ms: Date.now() - from };
};

test("a page gets everything once, then silence, then only the news", async (t) => {
  const { hub, page, say } = await start(t);
  const task = uuid(), p = page("Shop", task);
  say(task, "Đổi màu nút đặt hàng");
  const first = await p.ask();
  assert.equal(first.rows.length, 1);
  assert.equal(first.tasks[0].title, "Đổi màu nút đặt hàng");
  assert.deepEqual(first.notes, []);
  assert.equal(first.running, null);
  assert.equal(first.approval, null);

  hub.patience = 700;
  const quiet = await took(p.ask());
  assert.equal(quiet.value.same, true);
  assert(quiet.ms >= 600, "waited " + quiet.ms);
  assert.equal(hub.waiting.size, 0);

  hub.patience = 5000;
  const next = took(p.ask());
  await wait(500);
  hub.log.add(task, { project: "Shop", type: "answer", source: "codex", alias: "Mây", text: "Đã đổi sang xanh." });
  const { value, ms } = await next;
  assert(ms < 1200, "answered after " + ms);
  assert.equal(value.rowsFrom, 1);
  assert.deepEqual(value.rows.map((e) => e.text), ["Đã đổi sang xanh."]);
  assert.equal(p.data.rows.length, 2);
  for (const part of ["projects", "models", "target", "notes", "hidden"]) assert(!(part in value), part + " did not change");
  assert.equal(value.tasks[0].id, task);
});

test("nothing internal travels, and a changed old row sends all rows", async (t) => {
  const { hub, page, say } = await start(t);
  const task = uuid(), p = page("Shop", task);
  say(task, "Hãy nhớ: giá không có số lẻ");
  hub.log.add(task, { project: "Shop", type: "artifact", name: "gia.csv", text: "Tệp đầu vào · gia.csv", data: "MTIz" });
  hub.log.add(task, { project: "Shop", type: "step", source: "codex", text: "Đang đọc" });
  const { id } = await hub.dispatch({ op: "note", project: "Shop", task, text: "Giá không có số lẻ" });
  hub.log.add(task, { project: "Shop", type: "answer", source: "codex", text: "Đã ghi nhớ.", remembered: [{ id, text: "cũ" }] });
  const first = await p.ask();
  assert.deepEqual(first.rows.map((e) => e.type), ["user", "artifact", "answer"]);
  for (const e of first.rows) for (const k of ["data", "device", "kind", "base"]) assert(!(k in e), k);
  assert.deepEqual(first.rows[2].remembered, [{ id, text: "Giá không có số lẻ" }]);
  await hub.dispatch({ op: "note", project: "Shop", id, remove: true });
  const next = await p.ask();
  assert.equal(next.rowsFrom, undefined);
  assert.equal(next.rows.length, 3);
  assert.deepEqual(next.rows[2].remembered, []);
  assert.deepEqual(next.notes, []);
});

test("removed memories travel only when the list of them changes", async (t) => {
  const { hub, page, say } = await start(t), p = page("Shop"), q = page("Khác");
  const { id } = await hub.dispatch({ op: "note", project: "Shop", text: "Xưng mình, gọi bạn", always: true });
  assert.deepEqual([(await p.ask()).dropped, (await q.ask()).dropped], [[], []]);
  await hub.dispatch({ op: "note", project: "Shop", id, remove: true });
  const gone = await p.ask();
  assert.deepEqual([gone.notes, gone.dropped.map((n) => [n.id, n.always])], [[], [[id, true]]]);
  say(uuid(), "Đổi màu nút");
  assert.equal("dropped" in (await p.ask()), false);
  await hub.dispatch({ op: "note", project: "Shop", id, remove: false });
  const back = await p.ask();
  assert.deepEqual([back.notes.map((n) => [n.id, n.always]), back.dropped], [[[id, true]], []]);
  // Nothing of it was for the other project.
  hub.patience = 300;
  const d = await q.ask();
  assert(!("dropped" in d) && !("notes" in d));
});

test("another project, a conversation of another project, a deleted one", async (t) => {
  const { hub, page, say } = await start(t);
  const task = uuid(), p = page("Shop", task);
  say(task, "Đổi màu nút");
  await p.ask();
  // What was seen belongs to the other place, so everything comes again.
  p.project = "Cá nhân";
  assert.equal((await p.ask()).found, "Shop");
  p.project = "Khác";
  p.task = "";
  const other = await p.ask();
  assert.deepEqual([other.tasks, other.rows], [[], []]);
  assert(other.projects.includes("Shop"));

  p.project = "Shop";
  p.task = task;
  await p.ask();
  await hub.dispatch({ op: "delete", project: "Shop", task });
  const gone = await p.ask();
  assert.equal(gone.gone, true);
  assert.deepEqual([gone.tasks, gone.rows], [[], []]);
  // A conversation that only holds memories is none.
  const { task: hidden } = await hub.dispatch({ op: "note", project: "Shop", text: "Xưng mình, gọi bạn" });
  assert.equal((await page("Shop", hidden).ask()).gone, true);
  hub.patience = 300;
  p.task = uuid();
  assert.equal((await p.ask()).gone, true);
  assert.equal((await p.ask()).same, true);
});

test("one page that looks through many conversations gets its news without a delay", async (t) => {
  const { hub, page, say } = await start(t), p = page("Shop"), list = Array.from({ length: 8 }, () => uuid());
  for (const id of list) say(id, "Việc " + id.slice(0, 4));
  await p.ask();
  // The waits of the conversations it left are still there, as on the website.
  const left = [];
  for (p.task of list) {
    await p.ask();
    left.push(hub.dispatch({ op: "view", project: "Shop", task: p.task, seen: p.seen }));
    p.seen = { id: p.seen.id };
  }
  p.task = list[0];
  await p.ask();
  assert.equal(hub.pages.size, 1);
  say(list[0], "Tin mới");
  await Promise.all(left);
  hub.log.add(list[0], { project: "Shop", type: "answer", source: "codex", text: "Xong." });
  hub.ping();
  const { ms } = await took(p.ask());
  assert(ms < 1000, "the page waited " + ms + " ms");
});

test("two pages at once, answers keep their distance, streaming text arrives", async (t) => {
  const { hub, page, say } = await start(t);
  const task = uuid(), a = page("Shop", task), b = page("Shop");
  say(task, "Viết bài giới thiệu");
  await Promise.all([a.ask(), b.ask()]);
  const run = { run: task, kind: "room", since: Date.now(), stage: "Mây đang viết", source: "codex", partial: "", step: "Mây đang viết", say() {}, controller: new AbortController() };
  hub.runs.set(task, run);
  let n = 0;
  const writing = setInterval(() => {
    run.live = { tag: "Mây", name: "Mây", agent: "codex", text: "chữ ".repeat(++n) };
    hub.ping();
  }, 60);
  const at = [];
  for (let i = 0; i < 4; i++) {
    const d = await a.ask();
    at.push(Date.now());
    assert.equal(d.running.canSay, true);
    assert.equal(d.running.stage, "Mây đang viết");
    assert(!("tasks" in d) || i === 0);
  }
  clearInterval(writing);
  for (let i = 1; i < at.length; i++) assert(at[i] - at[i - 1] >= 390, "only " + (at[i] - at[i - 1]) + " ms apart");
  assert(a.data.running.live.text.length > 40);
  assert.equal((await b.ask()).tasks[0].state, "working");
  // One login has 200 requests a minute for all its windows.
  const c = page("Shop", task), end = Date.now() + 4000;
  await c.ask();
  const writing2 = setInterval(() => {
    run.live = { ...run.live, text: "chữ ".repeat(++n) };
    hub.ping();
  }, 60);
  let answers = 0;
  await Promise.all([a, c].map(async (p) => {
    for (; Date.now() < end; answers++) await p.ask();
  }));
  clearInterval(writing2);
  assert(answers > 7 && answers < 13, answers + " answers in 4 seconds");
  // Finished: the text moves from the running part into a row, in one answer.
  hub.log.add(task, { project: "Shop", type: "answer", run: task, conclusion: true, source: "codex", text: "Xong bài." });
  hub.runs.delete(task);
  hub.ping();
  const last = await a.ask();
  assert.equal(last.running, null);
  assert.equal(last.rows.at(-1).text, "Xong bài.");
  assert.equal(last.tasks[0].state, "saved");
});

test("accounts and machines come from the VPS and wake the page when they change", async (t) => {
  const base = { agent: "codex", tag: "Mây", name: "Mây", model: "", method: "device", enabled: true, primary: true };
  const { hub, world, page } = await start(t, {
    profiles: [
      // As an older VPS sends it.
      { ...base, id: "a" },
      { ...base, id: "b", tag: "Bơ", state: "login" },
      { ...base, id: "c", tag: "Quế", state: "blocked", left: 0, reset: 9, method: "api" },
    ],
    devices: [{ id: "d1", name: "Máy bàn", at: Date.now(), live: true, projects: [], mirror: [{ files: 10, waiting: 1, at: 1 }, { files: 5, waiting: 0, at: 1, issue: "Ổ đĩa đầy" }] }],
  });
  const p = page("Shop");
  const { accounts, machines } = await p.ask();
  assert.deepEqual(accounts.map((x) => [x.state, x.left, x.reset]), [["ready", undefined, undefined], ["login", undefined, undefined], ["blocked", 0, 9]]);
  assert.deepEqual([machines[0].files, machines[0].waiting, machines[0].issue, machines[0].works], [15, 1, "Ổ đĩa đầy", false]);
  assert.equal(machines[0].at % 60000, 0);

  hub.patience = 5000;
  const next = took(p.ask());
  await wait(450);
  world.profiles = world.profiles.map((x) => ({ ...x, state: "ready" }));
  hub.renew("accounts");
  const { value, ms } = await next;
  assert(ms < 1000, "answered after " + ms);
  assert.deepEqual(value.accounts.map((x) => x.state), ["ready", "ready", "ready"]);
  assert(!("machines" in value));
  // Asking again and again is not needed while a page waits.
  const count = world.asked.length;
  hub.patience = 1200;
  await p.ask();
  assert(world.asked.length <= count + 1);
});

test("what a PC still has to send goes back to zero on the page", async (t) => {
  const { hub, page, say } = await start(t, { pc: true });
  const p = page("Shop");
  await p.ask();
  say(uuid(), "Vừa ghi, chưa gửi");
  clearTimeout(hub.timer);
  clearTimeout(hub.debounce);
  while (!p.data.pending) assert(!(await p.ask()).same);
  await hub.sync();
  while (p.data.pending) assert(!(await p.ask()).same);
});

test("a lock or a shutdown ends the waiting at once, without news", async (t) => {
  const { hub, page, say } = await start(t);
  const task = uuid(), p = page("Shop", task), q = page("Shop");
  say(task, "Đổi màu nút");
  await Promise.all([p.ask(), q.ask()]);
  hub.patience = 20000;
  const both = Promise.all([took(p.ask()), took(q.ask())]);
  await wait(600);
  assert.equal(hub.waiting.size, 2);
  say(task, "Tin sau khi khóa");
  hub.dismiss();
  for (const { value, ms } of await both) {
    assert.deepEqual(Object.keys(value).sort(), ["same", "seen"]);
    assert(ms < 1000);
  }
  assert.equal(hub.waiting.size, 0);
  // The next question gets the news as usual, unless this Hub is locked.
  hub.suspended = true;
  assert.equal((await p.ask()).same, true);
  hub.suspended = false;
  assert.equal((await p.ask()).rows.at(-1).text, "Tin sau khi khóa");
});
