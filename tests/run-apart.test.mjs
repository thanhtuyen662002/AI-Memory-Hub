// Two machines of one person, replies that get lost, and what the AIs who write
// and review files are told.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID as uuid } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import { stable } from "../agent/log.mjs";
import { project, until, start, plan, planned, block, edit, edits, shop, told, agreed, saved } from "./run-world.mjs";

const grant = (hub, p) => hub.dispatch({ op: "grant", project, task: p.task, id: p.plan.id, confirmed: true });
const quiet = (hub) => until(() => !hub.runs.size, "the run to end");
const rows = (hub, task, type) => hub.log.rows(task).filter((e) => e.type === type);
// The clock of the ledger: the machine that holds this conversation was heard
// of last so many seconds ago.
const silent = (w, task, seconds) => w.ledger.db.prepare("UPDATE claims SET expires=? WHERE task=?").run(Date.now() + 900000 - seconds * 1000, task);

test("an approval on a machine that lags behind finds the plan answered already", async (t) => {
  const w = start(t), { vps } = w, p = await planned(w), q = await planned(w), late = [[w.pc(), p], [w.pc(), q]];
  await w.hub.sync();
  for (const [pc] of late) await pc.sync();
  await w.op("decline", { task: p.task, id: p.plan.id });
  await w.send("Lập lại, thêm cả trà", { task: q.task });
  (await w.started(3)).answer("Đã xem lại.");
  await w.idle();
  await w.hub.sync();
  for (const [pc, v] of late) {
    assert.equal(pc.state(project, v.task).approval?.id, v.plan.id, "the page of the PC still asks");
    await assert.rejects(grant(pc, v), /không còn chờ duyệt/);
    await quiet(pc);
    assert.equal(pc.log.lease(v.task), null);
  }
  assert.equal(vps.starts.length, 3, "no build began");
});

test("“Không làm” and “Bỏ bản nháp” do not deny what another machine does or has saved", async (t) => {
  const w = start(t), { vps } = w, pc = w.pc(), p = await planned(w);
  await w.hub.sync();
  await pc.sync();
  const no = (hub, id) => hub.dispatch({ op: "decline", project, task: p.task, id }), drop = (hub, id) => hub.dispatch({ op: "dropDraft", project, task: p.task, id });
  await grant(pc, p);
  // This page has not heard of it yet.
  await assert.rejects(no(w.hub, p.plan.id), /vừa được duyệt\. Bấm Dừng/);
  vps.draft = p.plan.id;
  vps.job.set({ status: "done", summary: { applied: false, draft: p.plan.id, error: "test", problems: ["menu.test.js"], paths: ["menu.js"], turns: 6, people: 2, text: "Chưa lưu." } });
  await quiet(pc);
  await pc.sync();
  await assert.rejects(no(w.hub, p.plan.id), /không còn chờ duyệt/);

  const draft = w.rows(p.task, "finish").at(-1);
  await pc.dispatch({ op: "resume", project, task: p.task, id: draft.id, confirmed: true });
  await assert.rejects(drop(w.hub, draft.id), /vừa được làm tiếp\. Bấm Dừng/);
  vps.job.set({ status: "done", summary: { applied: true, paths: ["menu.js"], save: draft.id, turns: 2, people: 2, revision: "r2", text: "Đã lưu 1 tệp." } });
  await quiet(pc);
  await pc.sync();
  await assert.rejects(drop(w.hub, draft.id), /đã được làm tiếp hoặc đã bỏ/);
  assert.equal(vps.asked.filter((a) => a.op === "dropDraft").length, 0);
  const last = w.rows(p.task, "finish").at(-1);
  assert.deepEqual([last.state, last.text], ["done", "Đã lưu 1 tệp."]);
  assert.equal(w.rows(p.task, "decision").some((e) => e.state === "declined"), false);
  // Without a network nobody can know, so nothing is written.
  const q = await planned(w), { send } = w.hub;
  w.hub.send = async () => { throw new TypeError("fetch failed"); };
  await assert.rejects(no(w.hub, q.plan.id), /Không kết nối được VPS/);
  w.hub.send = send;
  await w.op("decline", { task: q.task, id: q.plan.id });
  assert.equal(w.rows(q.task, "finish").at(-1).state, "declined");
});

test("a Hub that closed right after storing a message says so when it opens again", async (t) => {
  const w = start(t), pc = w.pc(), { task } = await w.send("Chào bạn"), old = uuid(), local = uuid(), read = uuid();
  (await w.started()).answer("Chào bạn.");
  await w.idle();
  const add = (task, more) => w.hub.log.add(task, { project, type: "user", source: "Bạn", text: "Viết lời chào", title: "Viết lời chào", ...more });
  add(old, { at: Date.now() - 3 * 86400000 });
  // For the programs of a PC, and read from the history of another app.
  add(local, { flow: ["codex"] });
  add(read, { title: undefined });
  await w.hub.sync();
  const gate = Promise.withResolvers();
  w.hub.send = () => gate.promise;
  await w.send("Viết lời chào", { task });
  assert.equal(w.hub.runs.size, 1);
  // Another machine writes here later. That does not answer the message.
  await pc.sync();
  pc.log.add(task, { project, type: "rename", text: "Lời chào" });
  await pc.sync();
  const closed = w.close(w.hub);
  gate.reject(new TypeError("fetch failed"));
  await closed;
  w.hub = w.open();
  await w.hub.sync();
  const [asked, end] = w.rows(task).filter((e) => e.type !== "rename").slice(-2);
  assert.deepEqual([asked.text, end.type, end.run, end.state, end.error, end.text], ["Viết lời chào", "finish", asked.id, "failed", "lost", "Hub đã đóng trước khi gửi tin này."]);
  for (const other of [old, local, read]) assert.equal(w.rows(other, "finish").length, 0);
  // The message of another machine is not ours to judge, and one end is enough.
  await w.hub.sync();
  await pc.sync();
  assert.equal(rows(pc, task, "finish").length, 2);
  await w.close(w.hub);
  w.hub = w.open();
  await w.hub.sync();
  assert.equal(w.rows(task, "finish").length, 2);
});

test("a word into the run counts once, although the first reply was lost", async (t) => {
  const w = start(t), { vps } = w, m = await w.send("Đề xuất món mới"), job = await w.started(), id = uuid();
  await until(() => w.rows(m.task, "start").length);
  const handle = vps.handle.bind(vps);
  let lost = 0;
  vps.handle = async (a) => {
    const v = await handle(a);
    if (a.op === "say" && !lost++) throw new TypeError("fetch failed");
    return v;
  };
  assert.deepEqual(await w.op("say", { task: m.task, id, text: "Thêm món trà đào" }), { ok: true });
  assert.deepEqual(job.heard, [["Thêm món trà đào", undefined]]);
  assert.equal(w.rows(m.task).find((e) => e.id === id).live, true);
  job.answer("Trà đào.");
});

test("a word into the run survives a short gap in the network", async (t) => {
  const w = start(t), { vps } = w, m = await w.send("Đề xuất món mới"), job = await w.started(), id = uuid();
  await until(() => w.rows(m.task, "start").length);
  const handle = vps.handle.bind(vps);
  let once = 0;
  vps.handle = async (a) => {
    const v = await handle(a);
    if (a.op === "say" && !once++) {
      vps.down = true;
      setTimeout(() => (vps.down = false), 1500);
    }
    return v;
  };
  assert.deepEqual(await w.op("say", { task: m.task, id, text: "Thêm món trà đào" }), { ok: true });
  assert.ok(w.hub.log.events.has(id));
  job.answer("Trà đào.");
  await w.idle();
});

test("“Không làm” between the last look and the lease still counts", async (t) => {
  const w = start(t), { vps } = w, p = await planned(w), pc = w.pc();
  await w.hub.sync();
  await pc.sync();
  const { send } = pc;
  pc.send = async (body) => {
    if (body.batch?.[0]?.kind === "claim") {
      pc.send = send;
      await w.op("decline", { task: p.task, id: p.plan.id });
      await w.hub.sync();
    }
    return send(body);
  };
  await assert.rejects(grant(pc, p), /không còn chờ duyệt/);
  await quiet(pc);
  assert.equal(vps.starts.filter((s) => s.teamBuild).length, 0);
});

test("“Dừng” on two machines at once leaves nothing to compare", async (t) => {
  const w = start(t), pc = w.pc(), two = w.pc(), task = uuid();
  await pc.dispatch({ op: "run", project, task, id: uuid(), new: true, text: "Viết thực đơn", members: [] });
  await w.started();
  await until(() => pc.log.rows(task).some((e) => e.type === "start"));
  for (const hub of [pc, w.hub, two]) await hub.sync();
  await Promise.all([w.hub, two].map((hub) => hub.dispatch({ op: "stop", project, task })));
  await until(() => !pc.runs.size && !w.hub.runs.size);
  for (const hub of [pc, w.hub, two, pc, w.hub]) await hub.sync();
  assert.deepEqual(w.rows(task).filter((e) => e.type === "conflict"), []);
});

test("a draft that was dropped meanwhile gets no buttons back", async (t) => {
  const w = start(t), { vps } = w, p = await planned(w);
  await grant(w.hub, p);
  vps.draft = p.plan.id;
  vps.job.set({ status: "done", summary: { applied: false, draft: p.plan.id, error: "test", problems: ["menu.test.js"], paths: ["menu.js"], turns: 6, people: 2, text: "Chưa lưu." } });
  await w.idle();
  const from = w.rows(p.task, "finish").at(-1), { Build } = await import("../agent/team-work.mjs");
  const build = new Build(w.hub, p.plan, from);
  build.unwatched = true;
  await w.op("dropDraft", { task: p.task, id: from.id });
  await build.end(undefined, Error("Bản nháp này đã được làm tiếp hoặc đã bỏ."));
  assert.equal(w.rows(p.task, "finish").at(-1).draft, undefined);
});

test("a draft keeps its buttons when going on is refused late", async (t) => {
  const w = start(t), { vps } = w, p = await planned(w);
  await grant(w.hub, p);
  vps.job.set({ status: "done", summary: { applied: false, draft: p.plan.id, error: "test", problems: ["menu.test.js"], paths: ["menu.js"], turns: 6, people: 2, text: "Chưa lưu." } });
  await w.idle();
  const from = w.rows(p.task, "finish").at(-1), { Build } = await import("../agent/team-work.mjs");
  // What `resume` does when the VPS takes longer than the page waits.
  const build = new Build(w.hub, p.plan, from);
  build.unwatched = true;
  await build.end(undefined, Object.assign(Error("VPS không phản hồi."), { transient: true }));
  const end = w.rows(p.task, "finish").at(-1);
  assert.deepEqual([end.state, end.error, end.ref, end.draft, end.missing], ["failed", "lost", p.plan.id, p.plan.id, ["menu.test.js"]]);
  await w.op("resume", { task: p.task, id: end.id, confirmed: true });
  assert.equal(vps.starts.at(-1).teamBuild.draft, p.plan.id);
});

test("“Dừng” on another machine also stops what the VPS does not have yet", async (t) => {
  const w = start(t), { vps } = w, pc = w.pc(), gate = Promise.withResolvers(), handle = vps.handle.bind(vps);
  vps.handle = async (a) => {
    if (a.op === "info") await gate.promise;
    return handle(a);
  };
  const m = { task: uuid(), id: uuid(), new: true, text: "Viết thực đơn", members: [] };
  await pc.dispatch({ op: "run", project, ...m });
  await until(() => pc.runs.get(m.task)?.ticket, "the lease");
  await w.hub.sync();
  const stop = w.op("stop", { task: m.task });
  await until(() => w.rows(m.task, "step").length && !w.hub.log.pending, "the wish");
  await pc.sync();
  gate.resolve();
  await stop;
  await quiet(pc);
  assert.equal(vps.starts.length, 0);
  assert.deepEqual(rows(pc, m.task, "finish").map((e) => [e.state, e.text]), [["cancelled", "Đã dừng."]]);
  assert.equal(w.hub.log.lease(m.task), null);
});

test("“Dừng” finds the run of a program from before this version", async (t) => {
  const w = start(t), { vps } = w, pc = w.pc(), task = uuid(), job = uuid();
  // Its lease has the name of the VPS, but not the run.
  const hold = async () => {
    const lease = pc.log.make(task, { project, type: "lease", machine: "Oracle VPS" }, { kind: "claim", id: uuid(), base: 0 });
    pc.log.record(lease, (await pc.send({ cursor: pc.log.cursor, batch: [lease] })).ack[0].seq);
    return lease;
  };
  pc.log.add(task, { project, type: "user", source: "Bạn", text: "Xem giúp trang chủ" });
  await pc.sync();
  const lease = await hold();
  vps.info.jobs = [{ id: uuid(), task: uuid(), status: "running" }, { id: job, task, status: "running" }];
  const handle = vps.handle.bind(vps);
  let stopped;
  vps.handle = async (a) => {
    if (a.op !== "stop") return handle(a);
    stopped = a.job;
    // It polls its job, sees the stop and frees the conversation by itself.
    pc.log.add(task, { project, type: "unlease" }, { kind: "release", id: lease.id.slice(0, 24) + uuid().slice(24) });
    await pc.sync();
    return { id: a.job, status: "cancelled", events: [] };
  };
  await w.hub.sync();
  await w.op("stop", { task });
  assert.equal(stopped, job);
  assert.equal(w.hub.log.lease(task), null);
});

test("the PC went to sleep: the web Hub brings the answer, and nothing is told twice", async (t) => {
  const w = start(t), { vps } = w, pc = w.pc(), m = { task: uuid(), id: uuid(), new: true, text: "Viết thực đơn mùa hè", members: [] };
  await pc.dispatch({ op: "run", project, ...m });
  const job = await w.started(), [lead] = job.view.crew.members;
  job.say(lead, "Đang chọn món", { kind: "note" });
  await until(() => rows(pc, m.task, "step").length);
  await pc.sync();
  // Asleep. Its own copy of the run waits for an answer that does not come.
  const { send, call } = pc;
  pc.send = pc.call = async () => { throw new TypeError("fetch failed"); };
  silent(w, m.task, 60);
  await w.hub.sync();
  await wait(100);
  assert.deepEqual([w.hub.runs.size, w.hub.summary(project)[0].state, w.hub.summary(project)[0].vps], [0, "waiting", true]);
  // Nobody may take what it holds, except the one that brings the result.
  await assert.rejects(w.op("release", { task: m.task }), /Máy khác còn giữ lượt này/);
  job.say(lead, "Trà đào hợp mùa hè.");
  silent(w, m.task, 100);
  await w.hub.sync();
  await until(() => w.hub.runs.size, "the web Hub to follow the run");
  job.answer("Thực đơn: trà đào, chanh dây.");
  await w.idle();
  await w.hub.sync();
  const all = told(w, m.task);
  assert.deepEqual(all.filter((s) => /^(answer|finish)/.test(s)), ["answer | Mây | Trà đào hợp mùa hè.", "answer | Mây | last | Thực đơn: trà đào, chanh dây.", "finish | done | Đã trả lời."]);
  assert.equal(w.hub.log.lease(m.task), null);
  // The next message does not wait for the PC.
  const next = await w.send("Thêm món chay", { task: m.task });
  (await w.started(2)).answer("Thêm chè đậu.");
  await w.idle();
  await w.hub.sync();

  // It wakes up and tells the same end. The conversation stays as it is.
  Object.assign(pc, { send, call });
  await quiet(pc);
  await until(() => pc.sync().then(() => pc.log.events.has(next.id) && !pc.log.pending), "the PC to catch up");
  await w.hub.sync();
  for (const hub of [pc, w.hub]) {
    assert.equal(rows(hub, m.task, "conflict").length, 0);
    assert.deepEqual(rows(hub, m.task, "finish").map((e) => e.run), [m.id, next.id]);
    assert.equal(hub.log.lease(m.task), null);
  }
  assert.deepEqual(pc.log.rows(m.task).map((e) => e.id).sort(), w.rows(m.task).map((e) => e.id).sort());
});

test("a run the VPS does not know yet stays with the PC that went silent", async (t) => {
  const w = start(t), { vps } = w, pc = w.pc(), gate = Promise.withResolvers(), handle = vps.handle.bind(vps);
  let held = true;
  vps.handle = async (a) => {
    if (a.op === "info" && held) await gate.promise;
    return handle(a);
  };
  const m = { task: uuid(), id: uuid(), new: true, text: "Viết thực đơn", members: [] };
  await pc.dispatch({ op: "run", project, ...m });
  await until(() => pc.runs.get(m.task)?.ticket, "the lease");
  silent(w, m.task, 200);
  for (let i = 0; i < 3; i++) await w.hub.sync();
  await wait(100);
  assert.equal(w.hub.runs.size, 0);
  assert.equal(w.rows(m.task, "finish").length, 0);
  // Pressed here, the wish waits for the PC, and the page says what happens.
  held = false;
  gate.resolve();
  (await w.started()).answer("Bún.");
  await quiet(pc);
  assert.deepEqual(rows(pc, m.task, "finish").map((e) => e.state), ["done"]);
});

test("what works on a PC is never ended by the web, however long that PC is silent", async (t) => {
  const w = start(t), pc = w.pc(), m = { task: uuid(), id: uuid(), new: true, text: "Viết thực đơn", members: [] };
  await pc.dispatch({ op: "run", project, ...m });
  const job = await w.started();
  await until(() => pc.runs.get(m.task)?.ticket, "the lease");
  await pc.sync();
  await w.hub.sync();
  w.hub.log.lease(m.task).machine = "MÁY-BÀN";
  for (const left of [200, 1000]) {
    silent(w, m.task, left);
    for (let i = 0; i < 3; i++) await w.hub.sync();
    await wait(100);
    assert.deepEqual([w.hub.runs.size, w.rows(m.task, "finish").length, !!w.hub.log.lease(m.task)], [0, 0, true]);
  }
  job.answer("Bún.");
  await quiet(pc);
  assert.deepEqual(rows(pc, m.task, "finish").map((e) => e.state), ["done"]);
});

test("the list says truly who holds a conversation", async (t) => {
  const w = start(t), pc = w.pc(), m = { task: uuid(), id: uuid(), new: true, text: "Viết thực đơn", members: [] };
  await pc.dispatch({ op: "run", project, ...m });
  const job = await w.started();
  await until(() => rows(pc, m.task, "start").length);
  await pc.sync();
  const state = () => pc.summary(project).map((v) => [v.state, v.machine, v.vps]);
  // Opened again without a network: its run goes on without it.
  const run = pc.runs.get(m.task);
  pc.runs.delete(m.task);
  pc.online = false;
  assert.deepEqual(state(), [["waiting", "máy này", true]]);
  pc.online = true;
  assert.deepEqual(state(), [["review", "máy này", true]], "nobody follows it although there is a network");
  pc.runs.set(m.task, run);
  job.answer("Bún.");
  await quiet(pc);
  // A run with the programs of this PC that broke off.
  const lease = pc.log.make(m.task, { project, type: "lease" }, { kind: "claim", id: uuid(), base: 1 });
  pc.log.record(lease, 9999);
  assert.deepEqual(state(), [["review", "máy này", undefined]]);
});

test("words for what is wrong: no network, a file, an account that is signed out", async (t) => {
  const w = start(t), { vps } = w, pc = w.pc(), [may, bo] = vps.people;
  const refused = Object.assign(new TypeError("fetch failed"), { code: "ECONNREFUSED" });
  vps.down = true;
  for (const [hub, words] of [[pc, "Không kết nối được VPS. Kiểm tra mạng rồi thử lại."], [w.hub, "VPS không phản hồi. Thử lại sau ít phút."]]) {
    await assert.rejects(hub.connector.rpc("info", { project }), { message: words, transient: true });
    hub.call = async () => { throw refused; };
    await assert.rejects(hub.connector.rpc("info", { project }), (e) => e.message === words && e.code === undefined && e.cause === refused);
    // The reply to something that was done broke off half way.
    hub.call = async () => new Response('{"id":', { status: 200 });
    await assert.rejects(hub.connector.rpc("info", { project }), { message: words, transient: true });
  }
  vps.down = false;
  delete w.hub.call;
  await w.close(w.hub);
  w.hub = w.open();

  const send = (file) => w.send("Đọc giúp", { file });
  const long = "Bảng giá ".repeat(15) + "2026.csv", m = await send({ name: long, text: "Cà phê 30" });
  const [name] = w.rows(m.task, "artifact").map((e) => e.name);
  assert(name.length <= 100 && name.startsWith("Bảng giá") && name.endsWith(".csv"), name);
  (await w.started()).answer("Đã đọc.");
  await w.idle();
  await assert.rejects(send({ name: "trong.txt", text: " \n" }), /Tệp trong\.txt không có nội dung/);
  await assert.rejects(send({ name: "to.txt", text: "a".repeat(60001) }), /Tệp to\.txt dài quá/);

  // The main account only has to sign in. Nothing is used up there, and the paid
  // one was not chosen for that.
  may.state = "login";
  bo.blocked = Date.now() + 60000;
  const q = await w.send("Quán mở cửa mấy giờ");
  await w.idle();
  const [end] = w.rows(q.task, "finish");
  assert.deepEqual([end.state, end.error, end.text], ["failed", "login", "Mây cần đăng nhập, các tài khoản khác đã hết hạn mức. Mở Cài đặt → Tài khoản AI."]);
});

test("the approval says who of those asked did not finish", async (t) => {
  const w = start(t), { vps } = w, m = await w.send("Xem giá cà phê", { members: vps.people.slice(0, 2).map((p) => p.id) });
  (await w.started()).answer("Giá nằm trong menu.js.", { edit: plan(vps), failed: [{ name: "Bơ", error: "đã hết hạn mức", kind: "quota" }] });
  await w.idle();
  assert.deepEqual((await w.op("view", { task: m.task })).approval.missing, ["Bơ chưa xong: đã hết hạn mức"]);
  assert.equal((await planned(w).then((p) => w.op("view", { task: p.task }))).approval.missing, undefined);
});

describe("what writers and reviewers know", { concurrency: true }, () => {
  test("rules, the first request and the file that came with it", async (t) => {
    const heard = [], leads = [];
    const w = await shop(t, async (name, prompt) => {
      if (prompt.includes("TEAM_")) return heard.push(prompt), edits(prompt);
      leads.push(prompt);
      return leads.length === 1 ? "Món hết hàng thì bỏ hay vẫn ghi giá?" : "Mình ghi giá theo bảng." + block({ edit });
    });
    await w.op("note", { text: "Giá luôn là số nguyên theo đồng.", always: true });
    const lead = { members: [w.vps.people[0].id] };
    const m = await w.send("Cập nhật menu theo bảng giá này, giữ nguyên tên món", { ...lead, file: { name: "bang-gia.txt", text: "Cà phê 30\nTrà đào 35\n" } });
    await w.idle();
    await w.send("Vẫn ghi giá", { task: m.task, ...lead });
    await w.idle();
    assert.match(leads[1], /Tệp người dùng gửi trước đó, "bang-gia\.txt": hub\/bang-gia\.txt/);
    const { id } = w.rows(m.task, "plan")[0];
    await w.op("grant", { task: m.task, id, confirmed: true });
    await w.idle();
    assert.equal(w.rows(m.task, "finish").at(-1).state, "done", w.rows(m.task, "finish").at(-1).text);
    assert.equal(heard.length, 2);
    for (const prompt of heard) {
      assert.match(prompt, /Yêu cầu của người dùng:\nVẫn ghi giá/);
      for (const part of ["số nguyên theo đồng", "giữ nguyên tên món", "Trà đào 35"]) assert.equal(prompt.split(part).length, 2, part);
    }
    // Saved, so the next piece of work begins without the old list.
    await w.send("Quán mở cửa mấy giờ", { task: m.task, ...lead });
    await w.idle();
    assert(!leads[2].includes("bang-gia.txt:") && !leads[2].includes("hub/bang-gia.txt"));
  });

  test("a word whose reply was lost reaches the real room once", async (t) => {
    const gate = Promise.withResolvers(), seen = [];
    const w = await shop(t, async (name, prompt) => {
      seen.push(prompt);
      if (seen.length === 1) await gate.promise;
      return "Bán cà phê.";
    });
    const m = await w.send("Quán bán gì", { members: [w.vps.people[0].id] });
    await until(() => seen.length);
    const say = () => w.vps.op("say", { job: m.id, id, text: "Kể cả bánh" }), id = uuid();
    assert.deepEqual(await say(), { to: "Mây" });
    assert.deepEqual(await say(), { to: "Mây" });
    gate.resolve();
    await w.idle();
    assert.equal(seen.slice(1).join().split("Kể cả bánh").length, 2);
    // Known, so it is not sent once more as a new message.
    assert.deepEqual(await say(), { to: "Mây" });
    await assert.rejects(w.vps.op("say", { job: m.id, id: uuid(), text: "Và trà" }), /Lượt vừa kết thúc/);
  });
});
