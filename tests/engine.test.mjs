import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { setTimeout as delay } from "node:timers/promises";
import { editPlan } from "../agent/team-plan.mjs";
import { Engine } from "../server/engine.mjs";
import { digest, revision } from "../server/files.mjs";
import { forProject } from "../server/profile-routing.mjs";

const files = [{ path: "sum.mjs", text: "export const sum = (a, b) => a + b;\n" }];
const until = async (fn) => {
  for (let i = 0; i < 200; i++) {
    const v = await fn();
    if (v) return v;
    await delay(10);
  }
  assert.fail("waited too long");
};
// `run(seat, prompt, opts)` plays the AI.
async function open(t, run = async () => ({ text: "xong" }), accounts = [["codex", "Mây"], ["codex", "Bơ"], ["antigravity", "Mochi"]]) {
  const dir = mkdtempSync(join(tmpdir(), "engine-")), key = randomBytes(32).toString("hex");
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const make = () => new Engine(dir, key, (opts, seat, prompt) => run(seat, prompt, opts));
  const h = { engine: make(), actor: randomUUID() };
  h.profiles = accounts.map(([agent, name, method = "device", more]) => ({ id: randomUUID(), agent, name, method, state: "ready", ...more }));
  h.scope = h.engine.scope(h.actor);
  h.scope.save("profiles", h.profiles);
  h.as = (actor, op, args) => h.engine.handle(actor, { op, project: "QA", ...args });
  h.op = (op, args) => h.as(h.actor, op, args);
  h.restart = () => (h.engine = make());
  h.put = async (list = files) => h.op("upload", { files: list, base: (await h.op("info")).revision });
  h.ask = async (more, actor = h.actor) => {
    const job = randomUUID();
    await h.as(actor, "start", { job, task: randomUUID(), agent: "codex", profileId: h.profiles[0].id, prompt: "xem", ...more });
    return job;
  };
  h.plan = async () => {
    const known = forProject(h.scope.load("profiles"));
    return editPlan({ summary: "Sửa phép cộng", work: [{ member: "Mây", task: "sửa", paths: ["sum.mjs"] }], reviews: [{ member: "Mochi", task: "xem" }] },
      { who: (name) => known.find((p) => p.name === name), accounts: known, files: (await h.op("download")).files });
  };
  h.build = async (more) => h.ask({ write: true, teamBuild: { plan: await h.plan(), request: "Sửa phép cộng" }, ...more });
  h.done = (job) => until(async () => (await h.op("poll", { job })).status !== "running" && h.op("poll", { job }));
  return h;
}
// Every AI waits until the test lets it go.
function gate() {
  const held = [];
  const run = () => new Promise((ok) => held.push(() => ok({ text: "xong" })));
  run.open = () => held.splice(0).forEach((go) => go());
  return run;
}

test("a key that is refused, and a maker that does not answer, are told apart", async (t) => {
  const { fetch } = globalThis;
  t.after(() => (globalThis.fetch = fetch));
  const said = (agent, reply) => {
    globalThis.fetch = reply;
    return Engine.prototype.checkKey.call({}, {}, { agent, key: "x" }).then(() => "ok", (e) => e.message);
  };
  const status = (n) => async () => new Response("{}", { status: n });
  assert.equal(await said("gemini", status(200)), "ok");
  assert.match(await said("claudecode", status(401)), /^Anthropic không nhận khóa này/);
  assert.match(await said("gemini", status(400)), /^Google không nhận khóa này/);
  assert.match(await said("codex", status(503)), /^OpenAI chưa trả lời/);
  assert.match(await said("codex", async () => { throw new TypeError("fetch failed"); }), /^OpenAI chưa trả lời/);
});
test("Reading runs share a project, up to three per person and four on the VPS", async (t) => {
  const run = gate(), h = await open(t, run);
  await h.put();
  const jobs = [await h.ask(), await h.ask(), await h.ask()];
  const busy = (text) => (e) => (assert.equal(e.kind, "busy"), assert.equal(e.message, text), true);
  await assert.rejects(h.ask(), busy("Đang có 3 lượt chạy. Đợi một lượt xong rồi gửi lại."));
  // The same start again is the same run, also when nobody else may start one.
  const again = await h.op("start", { job: jobs[0], task: randomUUID(), agent: "codex", prompt: "xem" });
  assert.deepEqual([again.id, h.engine.jobs.size], [jobs[0], 3]);
  const [ann, bob] = [randomUUID(), randomUUID()];
  for (const actor of [ann, bob]) h.engine.scope(actor).save("profiles", h.profiles);
  await h.ask({}, ann);
  await assert.rejects(h.ask({}, bob), busy("VPS đang bận. Thử lại sau ít phút."));
  // Files may change while others read. The next run simply reads the new ones.
  const { revision: next } = await h.op("upload", { files: [{ path: "b.mjs", text: "1" }], base: revision(files) });
  assert.equal((await h.op("info")).revision, next);
  await until(() => { run.open(); return [...h.engine.jobs.values()].every((j) => j.status !== "running"); });
  const late = await h.ask({ base: "cũ" });
  await until(() => { run.open(); return h.engine.jobs.get(h.actor + late).status === "done"; });
});

test("An edit has the project for itself, reading goes on beside it", async (t) => {
  const run = gate(), h = await open(t, run);
  await h.put();
  const job = await h.build(), busy = { kind: "busy", message: "Dự án đang được sửa trên VPS. Đợi xong rồi thử lại." };
  await assert.rejects(h.put([{ path: "b.mjs", text: "1" }]), busy);
  await assert.rejects(h.build(), busy);
  await assert.rejects(h.op("undo", { save: job, confirm: true }), busy);
  const reader = await h.ask({ profileId: h.profiles[1].id });
  await h.op("upload", { project: "Khác", files, base: revision([]) });
  // Only a list of what stays out is no change to the project.
  await h.op("upload", { withheld: [{ path: "khoa.pem", why: "Có thể chứa khóa" }] });
  await h.op("stop", { job });
  run.open();
  assert.equal((await h.done(job)).status, "cancelled");
  assert.equal((await h.done(reader)).status, "done");
  await h.put([{ path: "b.mjs", text: "1" }]);
});

test("A page that waits hears of a change at once, and of nothing in time", async (t) => {
  let seat, end;
  const h = await open(t, (s) => new Promise((ok) => { seat = s; end = ok; }));
  const job = await h.ask(), first = await h.op("poll", { job, wait: 5000 });
  assert.equal(first.status, "running");
  let began = Date.now();
  const same = await h.op("poll", { job, version: first.version, wait: 300 });
  assert(Date.now() - began >= 250);
  assert.equal(same.version, first.version);
  began = Date.now();
  const soon = h.op("poll", { job, version: first.version, wait: 20000 });
  setTimeout(() => { seat.step = "Đang đọc tệp"; }, 50);
  const next = await soon;
  assert(Date.now() - began < 3000);
  assert(next.version > first.version);
  assert.equal(next.step, "Đang đọc tệp");
  // A reader counts the steps it has seen, so all of them stay.
  for (let i = 0; i < 90; i++) {
    seat.steps.push("Bước " + i);
    if (seat.steps.length > 60) seat.steps.shift();
  }
  const { steps } = await h.op("poll", { job });
  assert.deepEqual([steps.includes("Bước 0"), steps.at(-1)], [true, "Bước 89"]);
  end({ text: "xong" });
  const last = await h.op("poll", { job, version: next.version, wait: 20000 });
  assert.equal((await h.done(job)).result.text, "xong", last.status);
});

test("Results are found again by their id, per conversation and after a restart", async (t) => {
  const h = await open(t), task = randomUUID(), jobs = [];
  for (let i = 0; i < 6; i++) await h.done(jobs[jobs.push(await h.ask({ task })) - 1]);
  const other = await h.ask();
  await h.done(other);
  h.restart();
  // The five last ones of a conversation. Another conversation does not push them out.
  for (const job of [...jobs.slice(1), other]) assert.equal((await h.op("poll", { job })).result.text, "xong");
  const unknown = (e) => (assert.equal(e.kind, "lost"), true);
  await assert.rejects(h.op("poll", { job: jobs[0] }), unknown);
  await assert.rejects(h.op("poll", { job: other, project: "Khác" }), unknown);
  await assert.rejects(h.as(randomUUID(), "poll", { job: other }), unknown);
  const { jobs: list } = await h.op("info");
  assert.deepEqual(list.map((j) => j.id), [other, ...jobs.slice(1).reverse()]);
  assert(!("events" in list[0]) && !("outputs" in list[0]));
  // What an older service stored stays readable.
  const old = { id: randomUUID(), project: list[0].project, task, agent: "codex", at: 1, status: "done", result: { text: "cũ", used: "Mây" } };
  h.scope.save("history", [old]);
  assert.equal((await h.op("poll", { job: old.id })).result.text, "cũ");
  assert.equal((await h.op("info")).jobs.at(-1).used, "Mây");
  assert.equal((await h.op("start", { job: old.id, task, agent: "codex", prompt: "xem" })).id, old.id);
  assert.equal(h.engine.jobs.size, 0);
});

test("A run that was cut by a restart says so, and names the draft it left", async (t) => {
  let looks = 0;
  const h = await open(t, async (seat, prompt) => {
    if (prompt.includes("TEAM_EDIT")) return { text: JSON.stringify({ note: "sửa", edits: [{ path: "sum.mjs", before: "a + b", after: "b + a" }] }) };
    looks++;
    return new Promise(() => {});
  });
  await h.put();
  const job = await h.build();
  await until(() => looks);
  const reader = await h.ask({ profileId: h.profiles[1].id });
  h.restart();
  const cut = await h.op("poll", { job });
  assert.deepEqual([cut.status, cut.kind, cut.summary], ["error", "lost", {
    applied: false, draft: job, error: "lost", text: "VPS khởi động lại giữa chừng. Phần đã viết vẫn còn trong bản nháp.",
  }]);
  assert.equal((await h.op("changes", { draft: job })).files[0].path, "sum.mjs");
  const asked = await h.op("poll", { job: reader });
  assert.deepEqual([asked.status, asked.kind, asked.summary], ["error", "lost", undefined]);
  // Nothing holds the project any more.
  await h.put([{ path: "b.mjs", text: "1" }]);
});

test("Leftover work folders go when the service starts, accounts and data stay", async (t) => {
  const h = await open(t), { root } = h.scope;
  for (const name of ["session-abc", "auth-abc", "check-abc", h.profiles[0].id]) mkdirSync(join(root, name));
  h.restart().sweep();
  assert.deepEqual(["session-abc", "auth-abc", "check-abc", h.profiles[0].id, "profiles.enc"].map((n) => existsSync(join(root, n))),
    [false, false, false, true, true]);
});

test("Every file the AIs cannot see is named, with the reason", async (t) => {
  const h = await open(t);
  await h.put([...files, { path: "b.mjs", text: "2" }]);
  // Stored by an older service that knew fewer kinds of keys.
  const project = "work-" + digest("QA"), key = "AKIA" + "ABCDEFGHIJKLMNOP";
  h.scope.save(project, [...h.scope.load(project), { path: "cu.mjs", text: "const k = '" + key + "';" }]);
  await h.op("upload", { withheld: [{ path: "anh/lon.bin", why: "Quá 400 KB" }, { path: "b.mjs", why: "đã cũ" }, { path: "", why: "x" }, null, { path: "c", why: 5 }] });
  const info = await h.op("info");
  assert.deepEqual(info.withheld.map((w) => w.path), ["cu.mjs", "anh/lon.bin"]);
  assert(info.withheld.every((w) => w.why) && !JSON.stringify(info).includes(key));
  // The file itself is still the owner's, so sync keeps it.
  assert(info.files.some((f) => f.path === "cu.mjs"));
  assert((await h.op("download")).files.some((f) => f.path === "cu.mjs"));
});

test("Two files whose names differ only in capitals never part ways", async (t) => {
  const h = await open(t), upload = async (path, text, remove) => h.op("upload", { files: [{ path, text }], remove, base: (await h.op("info")).revision });
  const now = async () => (await h.op("download")).files.map((f) => f.path + " " + f.text);
  await upload("src/App.js", "1");
  await assert.rejects(upload("src/app.js", "2"), { message: "Không nhận tệp src/app.js. VPS đã có src/App.js, chỉ khác chữ hoa." });
  await upload("src/App.js", "3");
  assert.deepEqual(await now(), ["src/App.js 3"]);
  // A rename takes the old name along.
  await upload("src/app.js", "4", ["src/App.js"]);
  assert.deepEqual(await now(), ["src/app.js 4"]);
  // Two from before this rule both stay usable.
  const project = "work-" + digest("QA");
  h.scope.save(project, [...h.scope.load(project), { path: "src/App.js", text: "5" }]);
  await upload("src/App.js", "6");
  assert.deepEqual(await now(), ["src/app.js 4", "src/App.js 6"]);
});

test("An account is guarded only while it works itself", async (t) => {
  const run = gate(), h = await open(t, run), [may, bo] = h.profiles;
  const job = await h.ask();
  const rename = (p, name) => h.op("account", { id: p.id, actionType: "rename", previous: p.name, name });
  const busy = { kind: "busy", message: "Mây đang làm việc. Đợi xong rồi thử lại." };
  await assert.rejects(rename(may, "Mây xanh"), busy);
  await assert.rejects(h.op("drop", { id: may.id }), busy);
  await assert.rejects(h.op("limits", { id: may.id }), busy);
  await rename(bo, "Bơ xanh");
  await h.op("route", { agent: "codex", primary: bo.id });
  await h.op("drop", { id: bo.id });
  assert.deepEqual((await h.op("info")).profiles.map((p) => p.name), ["Mây", "Mochi"]);
  run.open();
  await h.done(job);
  await rename(may, "Mây xanh");
});

test("An account that got a new name after the plan is guarded as well", async (t) => {
  const run = gate(), h = await open(t, run), [may] = h.profiles;
  await h.put();
  const plan = await h.plan();
  await h.op("account", { id: may.id, actionType: "rename", previous: "Mây", name: "Mây hồng" });
  const job = await h.ask({ write: true, teamBuild: { plan, request: "Sửa phép cộng" } });
  await assert.rejects(h.op("drop", { id: may.id }), { kind: "busy", message: "Mây hồng đang làm việc. Đợi xong rồi thử lại." });
  assert.deepEqual((await h.op("poll", { job })).crew.members.map((m) => m.name), ["Mây hồng", "Mochi"]);
  await h.op("stop", { job });
  run.open();
  await h.done(job);
});

test("A new main account keeps the backup the owner chose", async (t) => {
  const h = await open(t, undefined, [["codex", "Mây"], ["codex", "Bơ"], ["gemini", "Quế", "api"]]), [may, bo, que] = h.profiles;
  await h.op("route", { agent: "codex", primary: may.id, backup: que.id });
  await h.op("route", { agent: "codex", primary: bo.id });
  assert.deepEqual((await h.op("info")).routes.codex, { primary: bo.id, backup: que.id });
  await h.op("route", { agent: "codex", primary: bo.id, backup: "" });
  assert.deepEqual((await h.op("info")).routes.codex, { primary: bo.id, backup: "" });
});

test("The people picker says who can work and how much is left", async (t) => {
  const soon = Date.now() + 3600000, limit = (remaining, more) => ({ name: "5 giờ", remaining, reset: soon, ...more });
  const h = await open(t, undefined, [
    ["codex", "Đủ", "device", { limits: [limit(80), limit(35, { name: "Tuần", reset: soon + 1 }), limit(0, { extra: true }), limit(2, { reset: 5 })] }],
    ["codex", "Hết", "device", { limits: [limit(0)], blocked: soon }],
    ["codex", "Rời", "device", { state: "login" }],
    ["antigravity", "Dở", "device", { state: "error" }],
    ["gemini", "Quế", "api"],
  ]);
  const { profiles } = await h.op("info", { rosterOnly: true });
  assert.deepEqual(profiles.map((p) => [p.name, p.state, p.left, p.reset]), [
    ["Đủ", "ready", 35, soon + 1], ["Hết", "blocked", 0, soon], ["Rời", "login", undefined, undefined], ["Quế", "ready", undefined, undefined],
  ]);
  const all = (await h.op("info")).profiles;
  assert.deepEqual(all.map((p) => p.state), ["ready", "ready", "login", "failed", "ready"]);
  assert.deepEqual(all.map((p) => p.blockedUntil), [undefined, soon, undefined, undefined, undefined]);
});

test("A login that expired is shown on its card, and the same card signs in again", async (t) => {
  let refuse = true;
  const h = await open(t, async () => {
    if (refuse) throw Object.assign(Error("Phiên không hợp lệ. Đăng nhập lại AI."), { kind: "login" });
    return { text: "xong" };
  });
  const [may] = h.profiles, card = async () => (await h.op("info")).profiles.find((p) => p.id === may.id);
  await assert.rejects(h.op("retry", { id: may.id }), /đang dùng được/);
  const failed = await h.done(await h.ask());
  assert.deepEqual([failed.kind, (await card()).state], ["login", "login"]);
  await assert.rejects(h.ask(), /Chọn tài khoản cho Codex trong Cài đặt → Tài khoản AI\./);
  // The program prints an address and a code, then ends the way it is told.
  const programs = [];
  h.engine.launch = ({ params }) => {
    assert.deepEqual(params, ["login", "--device-auth"]);
    const p = spawn(process.execPath, ["-e", "console.log('https://auth.openai.com/codex/device ABCD-12345'); process.on('message', process.exit)"],
      { stdio: ["pipe", "pipe", "pipe", "ipc"] });
    return programs[programs.push(p) - 1];
  };
  await h.op("retry", { id: may.id });
  const waiting = await until(async () => { const c = await card(); return c.code && c; });
  assert.deepEqual([waiting.state, waiting.url, waiting.code], ["pending", "https://auth.openai.com/codex/device", "ABCD-12345"]);
  // A second press starts over. The end of the first program changes nothing.
  await h.op("retry", { id: may.id });
  await until(() => programs[0].signalCode || programs[0].exitCode !== null);
  await delay(50);
  assert.equal((await card()).state, "pending");
  programs[1].send(1);
  assert.equal((await until(async () => { const c = await card(); return c.state !== "pending" && c; })).state, "failed");
  await h.op("retry", { id: may.id });
  programs[2].send(0);
  await until(async () => (await card()).state === "ready");
  refuse = false;
  assert.equal((await h.done(await h.ask())).status, "done");
  assert.equal((await card()).name, "Mây");
});

test("Late news about an old login never touches the new one", async (t) => {
  const h = await open(t), [may] = h.profiles;
  const old = { ...may, version: "1" };
  h.scope.save("profiles", [{ ...may, version: "2" }]);
  await assert.rejects(h.engine.withTokenStatus(h.scope, old, async () => { throw Object.assign(Error("hỏng"), { kind: "login" }); }));
  assert.equal(h.scope.load("profiles")[0].state, "ready");
});

test("Files change only through an approved plan", async (t) => {
  const h = await open(t, () => assert.fail("no AI may start"));
  await h.put();
  const old = /Cập nhật Hub rồi gửi lại/;
  await assert.rejects(h.ask({ write: true }), old);
  await assert.rejects(h.ask({ sequence: [{ agent: "codex", write: true, prompt: "sửa" }] }), old);
  await assert.rejects(h.ask({ write: true, teamBuild: { paths: ["sum.mjs"], repair: true, turns: 4 }, sequence: [{ agent: "codex", write: true, prompt: "sửa" }] }), old);
  assert.equal(h.engine.jobs.size, 0);
  // The Hub released before builds only with a 1. So it stops before its AI makes a plan nobody can run here.
  assert.equal((await h.op("info")).teamBuildVersion, 2);
});
