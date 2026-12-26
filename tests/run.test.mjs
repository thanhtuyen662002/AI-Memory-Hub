// Messages and edits on the VPS, from the owner's press to the row that says
// how it ended.
import { describe, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { join } from "node:path";
import { randomUUID as uuid } from "node:crypto";
import { stable } from "../agent/log.mjs";
import { noteList } from "../agent/memory.mjs";
import {
  project, person, until, refusal, start, plan, planned, files, dearer, block, edit, edits, shop, told, agreed, saved,
} from "./run-world.mjs";

test("a message is stored at once with its people, and the same id starts nothing again", async (t) => {
  const w = start(t), { vps } = w, m = { task: uuid(), id: uuid(), new: true, text: "Viết lời chào cho khách", members: [vps.person("Mây").id, vps.person("Bơ").id], file: { name: "mau.txt", text: "\uFEFFChào bạn\r\n" } };
  assert.deepEqual(await w.op("run", m), { task: m.task, id: m.id });
  const [ask, file] = w.rows(m.task);
  assert.deepEqual([ask.id, ask.type, ask.title, ask.people, ask.file], [m.id, "user", m.text, ["Mây", "Bơ"], "mau.txt"]);
  // The file is kept to the letter, so a download gives the same file.
  assert.deepEqual([file.type, file.ref, Buffer.from(file.data, "base64").toString()], ["artifact", m.id, m.file.text]);
  const again = await Promise.all([w.op("run", m), w.op("run", m)]);
  assert.deepEqual(again, Array(2).fill({ task: m.task, id: m.id }));

  const job = await w.started(), { crew, ...order } = vps.starts[0], context = JSON.parse(crew.context);
  assert.equal(order.job, m.id);
  assert.deepEqual([crew.members, crew.lead, crew.plans, crew.auto], [m.members, m.members[0], 2, true]);
  assert.deepEqual(context.file, m.file);
  assert.equal(typeof context.memory, "string");
  job.answer("Xin chào, mời bạn vào quán.", { title: "Lời chào", people: 2 });
  await w.idle();
  await w.op("run", m);
  assert.equal(vps.starts.length, 1);
  const end = w.rows(m.task, "finish"), answers = w.rows(m.task, "answer");
  assert.equal(end.length, 1);
  assert.deepEqual([end[0].state, end[0].people, end[0].turns], ["done", 2, 1]);
  assert(end[0].took >= 0);
  assert.deepEqual(answers.map((e) => [e.text, e.conclusion]), [["Xin chào, mời bạn vào quán.", true]]);
  assert.equal(w.hub.summary(project)[0].title, "Lời chào");
  assert.equal(w.hub.log.lease(m.task), null);
});

test("nobody named: the main account leads, goes on leading, and a paid one never joins unasked", async (t) => {
  const w = start(t), { vps } = w, [may, bo, que] = vps.people;
  const chi = person("Chi");
  vps.people.push(chi);
  vps.info.routes = { codex: { primary: chi.id, backup: que.id } };
  const m = await w.send("Quán mở cửa mấy giờ");
  (await w.started()).answer("Bảy giờ sáng.");
  await w.idle();
  assert.deepEqual([vps.starts[0].crew.members, vps.starts[0].crew.lead], [[], chi.id]);
  assert.equal(w.rows(m.task, "user")[0].people, undefined);
  // The project's choice changed, but this conversation already has its lead.
  vps.info.routes.codex.primary = may.id;
  await w.send("Còn cuối tuần", { task: m.task });
  (await w.started(2)).answer("Tám giờ.");
  await w.idle();
  assert.equal(vps.starts[1].crew.lead, chi.id);

  await assert.rejects(w.send("Vẽ giúp mình", { members: [que.id] }), /Quế tính phí theo lượt\. Hãy xác nhận trước khi gửi\./);
  await assert.rejects(w.send("Chào", { members: [uuid()] }), /Hãy chọn lại/);
  bo.enabled = false;
  await assert.rejects(w.send("Chào", { members: [bo.id] }), /Bơ đang tắt/);
  assert.equal(w.hub.summary(project).length, 1, "a refused message leaves nothing behind");
  await w.send("Vẽ giúp mình", { members: [que.id], paid: true });
  (await w.started(3)).answer("Đây.");
  await w.idle();
  // Only the backup account the owner chose may answer when the others ran out.
  for (const p of [may, chi]) p.blocked = Date.now() + 60000;
  await w.send("Còn món gì");
  (await w.started(4)).answer("Còn trà.");
  await w.idle();
  assert.equal(vps.starts[3].crew.lead, que.id);
  vps.info.routes = {};
  const last = await w.send("Còn bánh không");
  await w.idle();
  const [end] = w.rows(last.task, "finish");
  assert.deepEqual([end.state, end.error], ["failed", "quota"]);
  assert.match(end.text, /Sớm nhất dùng lại được lúc \d\d:\d\d/);
  assert.equal(vps.starts.length, 4);
});

test("live text and stage reach the page, a stop keeps what was written", async (t) => {
  const w = start(t), m = await w.send("Kể về cà phê"), job = await w.started();
  const [lead] = job.view.crew.members;
  job.set({ stage: "Mây đang viết", live: { tag: "Mây", name: "Mây", agent: "codex", text: "Cà phê có nguồn gốc" } });
  const { running } = await until(async () => {
    const v = await w.op("view", { task: m.task });
    return v.running?.live && v;
  });
  assert.deepEqual([running.run, running.kind, running.stage, running.canSay, running.live.text], [m.id, "room", "Mây đang viết", true, "Cà phê có nguồn gốc"]);
  assert.equal(running.crew.members[0].name, "Mây");
  assert(Math.abs(running.since - Date.now()) < 5000);
  // The engine says what everybody had written when it stops.
  job.stopped = { events: [{ n: 0, kind: "say", from: lead, to: [], asks: [], text: "Cà phê có nguồn gốc từ", cut: true, conclusion: true }] };
  await w.op("stop", { task: m.task });
  await w.idle();
  assert.deepEqual(w.rows(m.task, "answer").map((e) => [e.text, e.cut, e.conclusion]), [["Cà phê có nguồn gốc từ", true, true]]);
  assert.equal(w.rows(m.task, "finish")[0].state, "cancelled");
  assert.equal(w.hub.log.lease(m.task), null);
});

test("a word into the run arrives once, with its file, and says when it came too late", async (t) => {
  const w = start(t), m = await w.send("Đề xuất món mới"), job = await w.started();
  await until(() => w.rows(m.task, "start").length);
  const id = uuid(), say = (more) => w.op("say", { task: m.task, id, text: "Ưu tiên món ít đường", ...more });
  assert.deepEqual(await say({ to: "Mây", file: { name: "goi-y.txt", text: "trà đào" } }), { ok: true });
  assert.deepEqual(await say(), { ok: true });
  assert.deepEqual(job.heard, [["Ưu tiên món ít đường\n\nTệp kèm theo goi-y.txt:\ntrà đào", "Mây"]]);
  const row = w.rows(m.task).find((e) => e.id === id);
  assert.deepEqual([row.live, row.run, row.sentTo, row.file], [true, m.id, "Mây", "goi-y.txt"]);
  job.answer("Trà đào ít đường.");
  assert.deepEqual(await say({ id: uuid() }), { ended: true });
  await w.idle();
  assert.deepEqual(await say({ id: uuid() }), { ended: true });
  assert.equal(w.rows(m.task, "user").length, 2);
});

test("a wish said into the run is kept once and shown under the answer", async (t) => {
  const w = start(t), m = await w.send("Soạn thực đơn tuần sau"), job = await w.started(), id = uuid();
  await until(() => w.rows(m.task, "start").length);
  const say = (text, id = uuid()) => w.op("say", { task: m.task, id, text });
  await say("Hãy nhớ: khách tên Huệ không ăn đậu phộng", id);
  await say("Hãy nhớ: khách tên Huệ không ăn đậu phộng", id);
  await say("Từ giờ luôn ghi giá có dấu chấm");
  await say("Thêm một món chay");
  const kept = [["Khách tên Huệ không ăn đậu phộng", false], ["Từ giờ luôn ghi giá có dấu chấm", true]];
  assert.deepEqual(noteList(w.hub.log, project).map((n) => [n.text, n.always]).sort(), kept);
  job.answer("Thực đơn đây.");
  await w.idle();
  assert.deepEqual(w.rows(m.task, "answer")[0].remembered.map((n) => n.text).sort(), kept.map(([text]) => text));
});

test("an approval survives a restart, and one press starts one build", async (t) => {
  const w = start(t), { vps } = w, p = await planned(w);
  const [end] = w.rows(p.task, "finish");
  assert.deepEqual([end.state, end.ref], ["approval", p.plan.id]);
  assert.equal(w.hub.summary(project)[0].state, "approval");
  assert.equal(w.hub.log.lease(p.task), null);
  await w.close(w.hub);
  w.hub = w.open();
  const { approval } = await w.op("view", { task: p.task });
  assert.deepEqual([approval.id, approval.kind, approval.parts[0].paths, approval.reviewers[0].name], [p.plan.id, "edit", ["menu.js"], "Bơ"]);

  const grant = () => w.op("grant", { task: p.task, id: p.plan.id, confirmed: true });
  await assert.rejects(w.op("grant", { task: p.task, id: p.plan.id }), /xác nhận/);
  await Promise.all([grant(), grant()]);
  await grant();
  assert.equal(vps.starts.length, 2);
  const { teamBuild } = vps.starts[1];
  assert.deepEqual(teamBuild.plan, plan(vps));
  assert.equal(teamBuild.request, "Tăng giá cà phê lên 30 nghìn");
  assert.equal(teamBuild.analysis, "Giá nằm trong menu.js, mình đề xuất sửa một chỗ.");
  assert.equal((await w.op("view", { task: p.task })).running.kind, "build");
  const job = vps.job;
  job.set({ stage: "Đang chạy kiểm thử", outputs: [
    { agent: "codex", used: "Mây", tag: "Mây", role: "writer", text: "Đã sửa menu.js" },
    { agent: "test", used: "Node.js", role: "test", ok: true, text: "3 bài đạt.", report: { passed: 3, failed: 0 } },
  ] });
  await until(() => w.rows(p.task, "test").length);
  job.set({ status: "done", summary: { applied: true, paths: ["menu.js"], save: job.a.job, turns: 2, people: 2, revision: "r2", text: "Đã lưu 1 tệp, 3 bài kiểm thử đạt, @Bơ đã phản biện." } });
  await w.idle();
  const done = w.rows(p.task, "finish").at(-1);
  assert.deepEqual([done.state, done.saved, done.save, done.ref], ["done", ["menu.js"], p.plan.id, p.plan.id]);
  assert.equal(w.rows(p.task, "test").length, 1);
  assert.equal(w.rows(p.task, "decision")[0].state, "granted");
  await grant();
  assert.equal(vps.starts.length, 2);
  assert.equal((await w.op("view", { task: p.task })).approval, null);

  assert.deepEqual((await w.op("changes", { task: p.task, id: done.id })).files.map((f) => f.path), ["menu.js"]);
  await assert.rejects(w.op("undo", { task: p.task, id: done.id }), /xác nhận/);
  await w.op("undo", { task: p.task, id: done.id, confirmed: true });
  await w.op("undo", { task: p.task, id: done.id, confirmed: true });
  assert.deepEqual(vps.asked.filter((a) => a.op === "undo").map((a) => [a.save, a.confirm]), [[p.plan.id, true]]);
  assert.deepEqual(w.rows(p.task, "undone").map((e) => e.ref), [done.id]);
});

test("files changed since the plan: nothing starts, and a new message takes the plan with it", async (t) => {
  const w = start(t), { vps } = w, p = await planned(w);
  vps.stale = ["menu.js"];
  await assert.rejects(w.op("grant", { task: p.task, id: p.plan.id, confirmed: true }), /menu\.js/);
  await w.idle();
  assert.equal(vps.starts.length, 1);
  assert.equal(w.hub.log.lease(p.task), null);
  const { approval, tasks } = await w.op("view", { task: p.task });
  assert.deepEqual([approval.id, approval.stale, tasks[0].state], [p.plan.id, true, "approval"]);

  const next = await w.send("Lập lại kế hoạch", { task: p.task }), job = await w.started(2);
  assert.match(JSON.parse(vps.starts[1].crew.context).draft, /Đổi giá trong menu[\s\S]*menu\.js/);
  vps.stale = [];
  await until(() => w.rows(p.task, "decision").length);
  await assert.rejects(w.op("grant", { task: p.task, id: p.plan.id, confirmed: true }), /không còn chờ duyệt/);
  job.answer("Đã xem lại tệp mới.", { edit: plan(vps, { summary: "Đổi giá theo tệp mới" }) });
  await w.idle();
  assert.deepEqual(w.rows(p.task, "decision").map((e) => [e.ref, e.state, e.by]), [[p.plan.id, "superseded", next.id]]);
  const { approval: fresh } = await w.op("view", { task: p.task });
  assert.deepEqual([fresh.summary, fresh.stale], ["Đổi giá theo tệp mới", undefined]);
  await w.op("grant", { task: p.task, id: fresh.id, confirmed: true });
  // Both messages together are what the owner asked for.
  assert.match(vps.starts[2].teamBuild.request, /Tăng giá[\s\S]*Lập lại kế hoạch/);
});

test("a declined plan can never be granted", async (t) => {
  const w = start(t), p = await planned(w);
  await w.op("decline", { task: p.task, id: p.plan.id });
  await w.op("decline", { task: p.task, id: p.plan.id });
  assert.deepEqual(w.rows(p.task, "finish").map((e) => e.state), ["approval", "declined"]);
  assert.equal(w.hub.summary(project)[0].state, "declined");
  await assert.rejects(w.op("grant", { task: p.task, id: p.plan.id, confirmed: true }), /không còn chờ duyệt/);
  assert.equal(w.vps.starts.length, 1);
});

test("a plan that needs a paid account says so before the approval", async (t) => {
  const w = start(t), { vps } = w, que = vps.person("Quế");
  const seat = { profileId: que.id, alias: "Quế", tag: "Quế", agent: "gemini", task: "Soát", tuning: {} };
  const p = await planned(w, { reviewers: [seat] });
  assert.deepEqual((await w.op("view", { task: p.task })).approval.paid, ["Quế"]);
  await w.op("grant", { task: p.task, id: p.plan.id, confirmed: true });
  assert.equal(vps.starts[1].teamBuild.plan.paid, undefined);
});

test("a draft that was not saved can go on, be read and be dropped", async (t) => {
  const w = start(t), { vps } = w, p = await planned(w);
  const end = () => w.rows(p.task, "finish").at(-1);
  await w.op("grant", { task: p.task, id: p.plan.id, confirmed: true });
  vps.draft = p.plan.id;
  vps.job.set({ status: "done", summary: { applied: false, draft: vps.draft, error: "test", problems: ["menu.test.js · giá mới"], paths: ["menu.js"], turns: 6, people: 2, text: "Chưa lưu: còn 1 bài kiểm thử lỗi sau 6 lượt." } });
  await w.idle();
  const first = end();
  assert.deepEqual([first.state, first.error, first.draft, first.missing, first.saved], ["unverified", "test", p.plan.id, ["menu.test.js · giá mới"], undefined]);
  assert.deepEqual((await w.op("changes", { task: p.task, id: first.id })).problems, ["Còn 1 bài lỗi"]);

  const resume = () => w.op("resume", { task: p.task, id: first.id, confirmed: true });
  await Promise.all([resume(), resume()]);
  assert.equal(vps.starts.length, 3);
  assert.deepEqual([vps.starts[2].job, vps.starts[2].teamBuild.draft], [first.id, p.plan.id]);
  // It broke off, so the VPS still has the older draft only.
  vps.job.set({ status: "error", error: "VPS khởi động lại giữa chừng.", kind: "lost" });
  await w.idle();
  const second = end();
  assert.deepEqual([second.state, second.error, second.draft], ["failed", "lost", p.plan.id]);
  await assert.rejects(w.op("resume", { task: p.task, id: p.plan.id, confirmed: true }), /bản nháp/);
  await w.op("dropDraft", { task: p.task, id: second.id });
  assert.equal(vps.asked.findLast((a) => a.op === "dropDraft").draft, p.plan.id);
  assert.equal(end().state, "declined");
  await assert.rejects(w.op("resume", { task: p.task, id: second.id, confirmed: true }), /đã được làm tiếp hoặc đã bỏ/);
});

test("a build that needs a file outside the plan names it for the page", async (t) => {
  const w = start(t), { vps } = w, p = await planned(w);
  await w.op("grant", { task: p.task, id: p.plan.id, confirmed: true });
  vps.draft = p.plan.id;
  const text = "Chưa lưu: cần sửa thêm gia.js ngoài kế hoạch đã duyệt. Nhắn “Lập lại kế hoạch” để thêm tệp này. Bản nháp được giữ lại.";
  vps.job.set({ status: "done", summary: { applied: false, draft: vps.draft, need: ["gia.js"], problems: ["Phần chưa làm (menu.js)"], paths: ["menu.js"], turns: 2, people: 1, text } });
  await w.idle();
  const end = w.rows(p.task, "finish").at(-1);
  assert.deepEqual([end.state, end.need, end.draft, end.text, end.error], ["unverified", ["gia.js"], p.plan.id, text, undefined]);
});

test("an edit that finds nothing to change is done, and says why", async (t) => {
  const w = start(t), { vps } = w, p = await planned(w);
  await w.op("grant", { task: p.task, id: p.plan.id, confirmed: true });
  const text = "Không có thay đổi nào cần lưu. Giá đã đúng từ trước.";
  vps.job.set({ status: "done", summary: { applied: false, problems: [], paths: [], turns: 1, people: 1, text } });
  await w.idle();
  const end = w.rows(p.task, "finish").at(-1);
  assert.deepEqual([end.state, end.text, end.saved, end.draft], ["done", text, undefined, undefined]);
});

test("one of the team failed: the result of the others counts, and the rest is named", async (t) => {
  const w = start(t), { vps } = w, m = await w.send("So sánh hai loại hạt", { members: vps.people.slice(0, 2).map((p) => p.id) });
  const job = await w.started(), [may, bo] = job.view.crew.members;
  job.say(bo, "Chưa hoàn thành: đã hết hạn mức", { kind: "error" });
  job.say(may, "Hạt Arabica chua hơn.", { to: [{ tag: "Bơ", name: "Bơ" }] });
  job.answer("Arabica chua và thơm hơn. Phần giá chưa có.", { failed: [{ name: "Bơ", error: "đã hết hạn mức", kind: "quota" }], missed: ["Bơ"] });
  await w.idle();
  const [end] = w.rows(m.task, "finish"), answers = w.rows(m.task, "answer");
  assert.deepEqual([end.state, end.error, end.account], ["partial", "quota", "Bơ"]);
  assert.equal(end.missing.length, 2);
  assert.deepEqual(answers.map((e) => [e.alias, !!e.conclusion, !!e.failed]), [["Bơ", false, true], ["Mây", false, false], ["Mây", true, false]]);
});

test("what the lead wants to keep is kept, and only the first message names the conversation", async (t) => {
  const w = start(t), m = await w.send("Từ giờ luôn ghi giá có chữ nghìn");
  (await w.started()).answer("Đã rõ.", { title: "Cách ghi giá", remember: [{ text: "Giá viết kèm chữ nghìn", always: true }, { text: "Quán ở Huế", always: false }, { text: "Thừa", always: false }] });
  await w.idle();
  const kept = w.rows(m.task, "answer")[0].remembered.map((n) => n.text);
  assert(kept.includes("Quán ở Huế") && !kept.includes("Thừa"), kept.join());
  await w.send("Ghi lại bảng giá", { task: m.task });
  (await w.started(2)).answer("Xong.", { title: "Tên khác", remember: [{ text: "Quán ở Đà Nẵng" }] });
  await w.idle();
  // A changed fact is new, and he sees it.
  assert.deepEqual(w.rows(m.task, "answer")[1].remembered.map((n) => n.text), ["Quán ở Đà Nẵng"]);
  assert.equal(w.hub.summary(project)[0].title, "Cách ghi giá");
});

test("a run with hundreds of steps and a lost connection still ends, started once", async (t) => {
  const w = start(t), { vps } = w;
  vps.lose = "start";
  const m = await w.send("Đọc hết dự án"), job = await w.started(), [lead] = job.view.crew.members;
  vps.lose = "";
  await until(() => w.rows(m.task, "start").length);
  for (let i = 0; i < 150; i++) job.say(lead, "Đọc tệp " + i, { kind: "note" });
  await until(() => w.rows(m.task, "step").length >= 150);
  vps.down = true;
  for (let i = 150; i < 300; i++) job.say(lead, "Đọc tệp " + i, { kind: "note" });
  job.answer("Đã đọc xong 300 tệp.");
  await until(() => /Mất kết nối/.test(w.hub.runs.get(m.task)?.stage), "the page to hear of it");
  assert.equal(w.rows(m.task, "finish").length, 0);
  vps.down = false;
  await w.idle();
  assert.equal(vps.starts.length, 1);
  assert.equal(w.rows(m.task, "step").length, 300);
  assert.equal(w.rows(m.task, "answer")[0].text, "Đã đọc xong 300 tệp.");
  assert.equal(w.rows(m.task, "finish")[0].state, "done");
});

test("the web service restarted: the next one fetches the result and starts nothing", async (t) => {
  const w = start(t), { vps } = w, m = await w.send("Tính tổng ngày"), job = await w.started(), [lead] = job.view.crew.members;
  job.say(lead, "Đang cộng", { kind: "note" });
  await until(() => w.rows(m.task, "step").length);
  await w.close(w.hub);
  assert.equal(job.view.status, "running", "closing the service stops nobody");
  job.answer("Tổng là 2 triệu.");
  w.hub = w.open();
  assert(w.hub.log.lease(m.task));
  await w.hub.sync();
  await until(() => w.rows(m.task, "finish").length);
  await w.idle();
  assert.equal(vps.starts.length, 1);
  assert.deepEqual(w.rows(m.task, "answer").map((e) => e.text), ["Tổng là 2 triệu."]);
  assert.equal(w.rows(m.task, "step").length, 1);
  assert.equal(w.rows(m.task, "start").length, 1);
  assert.equal(w.hub.log.lease(m.task), null);

  // Even when the VPS has forgotten it, nobody has to clean up by hand.
  const lost = await w.send("Tính tổng tuần", { task: m.task });
  await w.started(2);
  await until(() => w.rows(m.task, "start").length === 2);
  await w.close(w.hub);
  vps.jobs.delete(lost.id);
  const handle = vps.handle.bind(vps);
  vps.handle = (a) => (a.op === "poll" && a.job === lost.id ? Promise.reject(refusal("Không còn.", { kind: "lost" })) : handle(a));
  w.hub = w.open();
  await w.op("release", { task: m.task });
  await w.idle();
  const end = w.rows(m.task, "finish").at(-1);
  assert.deepEqual([end.state, end.error], ["failed", "lost"]);
  assert.equal(w.hub.log.lease(m.task), null);
  assert.equal(vps.starts.length, 2);
});

test("a message right after a restart meets the run that still goes on", async (t) => {
  const w = start(t), m = await w.send("Tính tổng ngày"), job = await w.started();
  await w.close(w.hub);
  job.answer("Tổng là 2 triệu.");
  w.hub = w.open();
  await assert.rejects(w.send("Tính cả tuần", { task: m.task }), /đang có lượt chạy/);
  await w.hub.sync();
  await until(() => w.rows(m.task, "finish").length);
  assert.deepEqual(w.rows(m.task, "answer").map((e) => e.text), ["Tổng là 2 triệu."]);
});

test("another device started it: this page stops it on the VPS, and its own Hub writes the end", async (t) => {
  const w = start(t), { vps } = w, pc = w.open(mkdtempSync(join(w.root, "pc-")));
  const m = { task: uuid(), id: uuid(), new: true, text: "Viết thực đơn", members: [] };
  await pc.dispatch({ op: "run", project, ...m });
  const job = await w.started();
  await until(() => pc.log.rows(m.task).some((e) => e.type === "start"));
  await pc.sync();
  await w.hub.sync();
  assert.equal(w.hub.summary(project)[0].state, "remote");
  await assert.rejects(w.send("Thêm món", { task: m.task }), /đang làm việc trong cuộc trò chuyện này/);
  await w.op("stop", { task: m.task });
  assert.equal(job.view.status, "cancelled");
  assert.equal(w.hub.log.lease(m.task), null);
  assert.equal(w.rows(m.task, "finish")[0].state, "cancelled");
});

test("three runs at once, one in each conversation", async (t) => {
  const w = start(t), all = [];
  for (let i = 0; i < 3; i++) all.push(await w.send("Việc " + i));
  await assert.rejects(w.send("Việc 4"), /Đang có 3 lượt chạy\. Đợi một lượt xong rồi gửi lại\./);
  await assert.rejects(w.send("Thêm", { task: all[0].task }), /đang có lượt chạy/);
  await w.started(3);
  // A VPS from before this version refuses more than two at once, so they take turns.
  w.renewed.length = 0;
  for (let i = 0; i < 3; i++) await w.hub.sync();
  assert(w.renewed.every((list) => list.length <= 2));
  assert.deepEqual([...new Set(w.renewed.flat())].sort(), all.map((m) => m.task).sort());
  for (const job of w.vps.jobs.values()) job.answer("Xong.");
  await w.idle();
  for (const m of all) assert.equal(w.rows(m.task, "finish")[0].state, "done");
});

test("a project changes its place while another one is busy, and a plan that waits stays on the VPS", async (t) => {
  const w = start(t), { vps } = w, other = "Quán Gió";
  const laptop = { id: uuid(), name: "Laptop", at: Date.now(), projects: [project, other].map((p) => stable("workspace:" + p)) };
  vps.machines = [laptop];
  const configure = (name, more) => w.hub.dispatch({ op: "hybrid", project: name, action: "configure", ...more });
  // Chosen while AIs work, it is kept and done when they are finished.
  const place = () => w.hub.connector.target(project), said = async (to) => {
    const before = place(), v = await configure(project, { target: to });
    assert.match(v.later, /ngay khi AI làm xong/);
    assert.deepEqual([v.selected, place()], [to, before]);
  };
  const m = await w.send("Tăng giá cà phê lên 30 nghìn"), job = await w.started();
  await said(laptop.id);
  await configure(other, { target: laptop.id });
  assert.equal(w.hub.connector.target(other), laptop.id);
  job.answer("Giá nằm trong menu.js.", { edit: plan(vps) });
  await w.idle();
  assert.equal(w.rows(m.task, "finish")[0].state, "approval");

  await until(() => place() === laptop.id);
  assert.deepEqual(w.hub.later.list(), []);
  const { approval, target } = await w.op("view", { task: m.task });
  assert.deepEqual([approval.id, target], [w.rows(m.task, "plan")[0].id, laptop.id]);
  // The next message goes to the new place. On its way it holds the project too.
  const next = w.send("Đọc lại giúp mình", { task: m.task }).then(() => "began", (e) => e.kind);
  await until(() => vps.mail.size);
  assert.equal([...vps.mail.values()][0].to, laptop.id);
  await said("cloud");
  // The place of now takes that back.
  await configure(project, { target: laptop.id });
  assert.deepEqual(w.hub.later.list(), []);
  await configure(other, { target: "cloud" });
  assert.deepEqual(await w.op("stop", { task: m.task }), { withdrawn: true });
  assert.deepEqual([await next, vps.mail.size, vps.starts.length], ["withdrawn", 0, 1]);
  // The approved edit still happens where the plan was made.
  await w.op("grant", { task: m.task, id: approval.id, confirmed: true });
  assert.deepEqual(vps.starts[1].teamBuild.plan, plan(vps));
  await said("cloud");
  vps.job.set({ status: "done", summary: { applied: true, paths: ["menu.js"], save: vps.job.a.job, turns: 2, people: 2, revision: "r2", text: "Đã lưu 1 tệp." } });
  await w.idle();
  assert.equal(w.rows(m.task, "finish").at(-1).state, "done");
  await until(() => place() === "cloud");
});

// Here the tests of the project really run, so these go side by side.
describe("with the real VPS", { concurrency: true }, () => {
  test("two people agree on a plan, the approved edit is tested, reviewed, saved and taken back", async (t) => {
    const seen = [];
    const w = await shop(t, async (name, prompt) => {
      seen.push([name, prompt]);
      if (name === "Bơ" && !prompt.includes("TEAM_REVIEW")) return "Chỉ cần đổi menu.mjs.";
      return prompt.includes("TEAM_") ? edits(prompt) : "Giá nằm trong menu.mjs." + block({ title: "Giá cà phê", edit });
    });
    const { vps } = w, m = await w.send("Tăng giá cà phê lên 30 nghìn", { members: vps.people.map((p) => p.id), file: { name: "gia.txt", text: "Cà phê: 30" } });
    await w.idle();
    const [end] = w.rows(m.task, "finish"), { approval, tasks } = await w.op("view", { task: m.task });
    assert.equal(end.state, "approval", end.text);
    assert.equal(tasks[0].title, "Giá cà phê");
    assert.deepEqual([approval.parts[0].name, approval.parts[0].paths, approval.reviewers[0].name], ["Mây", ["menu.mjs"], "Bơ"]);
    assert(seen.some(([, prompt]) => prompt.includes("Cà phê: 30")), "the file reaches the AIs");
    assert.equal(w.rows(m.task, "answer").filter((e) => e.conclusion).length, 1);
    assert(!w.rows(m.task).some((e) => e.text?.includes("```hub")));
    // The VPS restarts while the plan waits. Nothing of it was only in memory.
    vps.boot();
    await w.op("grant", { task: m.task, id: approval.id, confirmed: true });
    await w.idle();
    const done = w.rows(m.task, "finish").at(-1);
    assert.deepEqual([done.state, done.saved, done.people], ["done", ["menu.mjs"], 2], done.text);
    assert.equal(await w.menu(), dearer);
    assert.deepEqual(w.rows(m.task, "test").map((e) => [e.ok, e.report.passed]), [[true, 1]]);
    assert.deepEqual((await w.op("changes", { task: m.task, id: done.id })).files, [{ path: "menu.mjs", before: files[0].text, after: dearer }]);
    await w.op("undo", { task: m.task, id: done.id, confirmed: true });
    assert.deepEqual((await vps.op("download")).files, files);
  });

  test("a late remark makes the lead conclude again", async (t) => {
    const { promise: gate, resolve: speak } = Promise.withResolvers(), first = "Chỉ đổi cà phê, giữ giá bánh.";
    let words = 0;
    const w = await shop(t, async (name) => {
      if (name === "Mây") return words++ ? "Kết luận: chỉ đổi cà phê, bánh giữ nguyên theo ý Bơ." : first;
      await gate;
      return "Mình thấy nên đổi cả bánh." + block({ send: [{ to: "@Mây", text: "Bánh cũng tăng nhé?" }] });
    });
    const m = await w.send("Nên đổi giá gì", { members: w.vps.people.map((p) => p.id) });
    await until(() => w.hub.runs.get(m.task)?.live?.text === first, "the first word of the lead");
    speak();
    await w.idle();
    assert.deepEqual(told(w, m.task), [
      "user | Chính | Nên đổi giá gì",
      "lease",
      "start | codex | Bắt đầu",
      "answer | Mây | " + first,
      "answer | Bơ | Mình thấy nên đổi cả bánh.",
      "answer | Mây | last | Kết luận: chỉ đổi cà phê, bánh giữ nguyên theo ý Bơ.",
      "progress | Yêu cầu · Nên đổi giá gì\nKết quả · Kết luận: chỉ đổi cà phê, bánh giữ nguyên theo ý Bơ.",
      "finish | done | 2 AI đã cùng trả lời.",
      "unlease",
    ]);
  });

  test("a stop in the middle of an answer keeps it", async (t) => {
    const text = "Cà phê đến từ Ethiopia";
    const w = await shop(t, async (name, prompt, seat) => {
      Object.assign(seat, { partial: text, step: "Đang viết" });
      await new Promise((stop) => (seat.abort = { abort: stop }));
      throw Error("Đã dừng.");
    });
    const m = await w.send("Kể về cà phê", { members: [w.vps.people[0].id] });
    const { live, stage } = await until(() => w.hub.runs.get(m.task)?.live && w.hub.runs.get(m.task));
    assert.deepEqual([live, stage], [{ tag: "Mây", name: "Mây", agent: "codex", text }, "Mây · Đang viết"]);
    await w.op("stop", { task: m.task });
    await w.idle();
    assert.deepEqual(told(w, m.task), [
      "user | Chính | Kể về cà phê",
      "lease",
      "start | codex | Bắt đầu",
      "answer | Mây | last | cut | " + text,
      "finish | cancelled | Đã dừng.",
      "unlease",
    ]);
  });

  test("one of two runs out of quota, the other one concludes", async (t) => {
    const { promise: gate, resolve: fail } = Promise.withResolvers(), mine = "Phần của mình xong.";
    const w = await shop(t, async (name) => {
      if (name === "Mây") return mine;
      await gate;
      throw Object.assign(Error("QUOTA"), { kind: "quota" });
    });
    const m = await w.send("So sánh hai loại hạt", { members: w.vps.people.map((p) => p.id) });
    await until(() => w.hub.runs.get(m.task)?.live?.text === mine, "the word of the lead");
    fail();
    await w.idle();
    assert.deepEqual(told(w, m.task), [
      "user | Chính | So sánh hai loại hạt",
      "lease",
      "start | codex | Bắt đầu",
      "answer | Mây | " + mine,
      "answer | Bơ | failed | Chưa hoàn thành: đã hết hạn mức",
      "answer | Mây | last | " + mine,
      "progress | Yêu cầu · So sánh hai loại hạt\nKết quả · " + mine,
      "finish | partial | quota | Còn phần chưa xong. Nhắn tiếp để làm tiếp.",
      "unlease",
    ]);
    const [{ turns, people, missing, account }] = w.rows(m.task, "finish");
    assert.deepEqual([turns, people, missing, account], [3, 2, ["Bơ chưa xong: đã hết hạn mức"], "Bơ"]);
  });

  test("the web service restarts during an edit, and the next one tells the rest", async (t) => {
    const { promise: gate, resolve: write } = Promise.withResolvers();
    const w = await shop(t, async (name, prompt) => {
      if (prompt.includes("TEAM_EDIT")) await gate;
      return edits(prompt);
    });
    const { task, plan, since } = await agreed(w);
    await until(() => w.hub.runs.get(task)?.crew?.used, "the writer to begin");
    const { stage, crew } = w.hub.runs.get(task);
    assert.deepEqual([stage, crew.used, crew.limit], ["Đang viết thay đổi", 1, 10]);
    assert.deepEqual(crew.members.map((p) => [p.name, p.role, p.state, p.task]), [["Mây", "writer", "working", "Đổi 25 thành 30"], ["Bơ", "reviewer", "queued", "Soát giá"]]);
    assert.deepEqual(await w.op("say", { task, id: uuid(), text: "Nhớ ghi chú trong mã" }), { ok: true });
    await w.close(w.hub);
    write();
    await until(async () => (await w.vps.op("poll", { job: plan })).outputs.length, "the edit to go on alone");
    w.hub = w.open();
    await w.hub.sync();
    await w.idle();
    assert.deepEqual(since(), [
      "lease",
      "decision | granted | Hub | Bạn đã duyệt kế hoạch.",
      "start | codex | Bắt đầu",
      "user | Chính | Nhớ ghi chú trong mã",
      "answer | Mây | Đã tăng giá",
      "test | Node.js | 1 bài đạt.",
      "answer | Bơ | Đồng ý · Đúng yêu cầu",
      "progress | Yêu cầu · Tăng giá cà phê lên 30 nghìn\n" + saved,
      "finish | done | " + saved,
      "unlease",
    ]);
    assert.equal(await w.menu(), dearer);
  });

  test("it restarts itself during an edit, and its draft goes on", async (t) => {
    let held = false;
    const w = await shop(t, async (name, prompt) => {
      if (prompt.includes("TEAM_REVIEW") && !held) {
        held = true;
        await new Promise(() => {});
      }
      return edits(prompt);
    });
    const { task, plan, since } = await agreed(w);
    await until(() => held && w.rows(task, "test").length, "the test and the reviewer");
    w.vps.boot();
    await w.idle();
    const broken = since(), end = w.rows(task, "finish").at(-1);
    assert.deepEqual(broken, [
      "lease",
      "decision | granted | Hub | Bạn đã duyệt kế hoạch.",
      "start | codex | Bắt đầu",
      "answer | Mây | Đã tăng giá",
      "test | Node.js | 1 bài đạt.",
      "finish | failed | lost | VPS khởi động lại giữa chừng. Phần đã viết vẫn còn trong bản nháp.",
      "unlease",
    ]);
    assert.deepEqual([end.ref, end.draft], [plan, plan]);
    assert.equal(await w.menu(), files[0].text);
    await w.op("resume", { task, id: end.id, confirmed: true });
    await w.idle();
    assert.deepEqual(since().slice(broken.length), [
      "lease",
      "start | codex | Bắt đầu",
      "test | Node.js | 1 bài đạt.",
      "answer | Bơ | Đồng ý · Đúng yêu cầu",
      "progress | Yêu cầu · Tăng giá cà phê lên 30 nghìn\n" + saved,
      "finish | done | " + saved,
      "unlease",
    ]);
    assert.equal(await w.menu(), dearer);
  });
});

test("a VPS from before this version still answers", async (t) => {
  const w = start(t), { vps } = w;
  vps.info = { crewVersion: 1, teamBuildVersion: 1, revision: "r1", files: [], routes: { codex: { primary: vps.person("Mây").id } } };
  const m = await w.send("Chào"), job = await w.started();
  const { crew } = vps.starts[0], [lead] = job.view.crew.members;
  assert.deepEqual([crew.members, crew.lead, crew.plans], [[vps.person("Mây").id], undefined, false]);
  lead.partial = "Chào bạn, mình";
  job.set({});
  await until(() => w.hub.runs.get(m.task)?.live?.text === "Chào bạn, mình");
  lead.partial = "";
  job.answer("Chào bạn, mình là Mây.");
  await w.idle();
  assert.deepEqual(w.rows(m.task, "answer").map((e) => [e.text, e.conclusion]), [["Chào bạn, mình là Mây.", true]]);
});
