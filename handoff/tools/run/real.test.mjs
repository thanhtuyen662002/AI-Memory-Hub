// Messages and edits on the VPS, from the owner's press to the row that says
// how it ended. The test plays the VPS, so every bad moment can be made.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { randomBytes, randomUUID as uuid } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import { Hub } from "../../../agent/hub.mjs";
import { Engine } from "../../../server/engine.mjs";
import { revision } from "../../../server/files.mjs";
import { Ledger } from "../../../server/ledger.mjs";
import { testArgs, testReport } from "../../../server/sandbox.mjs";

const project = "Quán Mây";
const person = (name, agent = "codex", more) => ({ id: uuid(), name, tag: name, agent, state: "ready", enabled: true, method: "device", ...more });
async function until(check, what = check) {
  for (let i = 0; i < 400; i++) {
    const v = await check();
    if (v) return v;
    await wait(25);
  }
  assert.fail("Waited too long: " + what);
}
const refusal = (text, more) => Object.assign(Error(text), { refused: true }, more);

// One job on the VPS. Whatever the test changes gives it a new version.
class Job {
  constructor(a, people) {
    this.a = a;
    this.version = 1;
    this.at = Date.now();
    this.heard = [];
    this.view = {
      id: a.job, status: "running", agent: a.agent, events: [], outputs: a.teamBuild && [], stage: "Đang chuẩn bị",
      crew: a.crew && { used: 1, limit: a.crew.limit, members: people.map((p, i) => this.member(p, i)) },
    };
  }
  member(p, i) {
    return { tag: p.tag, name: p.name, account: p.name, agent: p.agent, role: i ? "member" : "lead", state: "working", step: "", partial: "", waitingFor: [] };
  }
  set(change) {
    Object.assign(this.view, change);
    this.version++;
  }
  // Somebody says something. Without `to` it is for the owner.
  say(member, text, more = {}) {
    const { tag, name, agent, role, account } = member, events = this.view.events;
    events.push({ n: events.length, at: Date.now(), kind: "say", from: { tag, name, agent, role, account }, to: [], asks: [], text, turn: events.length + 1, ...more });
    this.set({ live: undefined });
  }
  // The room is over. The last word of the lead is the result.
  answer(text, more = {}) {
    const [lead] = this.view.crew.members;
    this.say(lead, text, { conclusion: true });
    this.set({ status: "done", summary: { text, turns: 1, people: 1, lead: this.lead, roster: [], missed: [], failed: [], cut: false, revision: "r1", ...more } });
  }
}

class Vps {
  people = [person("Mây"), person("Bơ", "antigravity"), person("Quế", "gemini", { method: "api" })];
  info = { crewVersion: 2, teamBuildVersion: 2, revision: "r1", files: [], routes: {} };
  jobs = new Map();
  starts = [];
  asked = [];
  stale = [];
  // `down`: nobody answers. `lose`: does what this operation says, but its reply never arrives.
  down = false;
  lose = "";
  person(name) {
    return this.people.find((p) => p.name === name);
  }
  get job() {
    return [...this.jobs.values()].at(-1);
  }
  async handle(a) {
    this.asked.push(a);
    const j = this.jobs.get(a.job);
    switch (a.op) {
      case "info":
        return { ...this.info, profiles: this.people };
      case "devices":
        return { devices: [] };
      case "start": {
        this.starts.push(a);
        if (j) return { id: a.job };
        const ids = a.crew ? (a.crew.members.length ? a.crew.members : [a.crew.lead]) : [];
        const job = new Job(a, ids.map((id) => this.people.find((p) => p.id === id)));
        job.lead = ids[0];
        this.jobs.set(a.job, job);
        return { id: a.job };
      }
      case "poll":
      case "stop": {
        if (!j) throw refusal("Không tìm thấy lượt chạy.");
        if (a.op === "stop" && j.view.status === "running") j.set({ status: "cancelled", error: "Đã dừng.", live: undefined, ...j.stopped });
        for (const end = Date.now() + (this.info.crewVersion > 1 ? a.wait || 0 : 0); j.version === a.version && Date.now() < end; ) await wait(10);
        const { events = [], ...view } = j.view;
        return structuredClone({ ...view, events: events.slice(a.since || 0), ...(this.info.crewVersion > 1 && { version: j.version }) });
      }
      case "say":
        if (j?.view.status !== "running") throw refusal("Lượt vừa kết thúc.");
        j.heard.push([a.text, a.to]);
        return { to: a.to || j.view.crew.members[0].tag };
      case "checkPlan":
        return this.stale.length ? { stale: this.stale } : { ok: true };
      case "changes":
        if (a.draft && a.draft !== this.draft) throw refusal("Không còn bản nháp này.");
        return { files: [{ path: "menu.js", before: "cũ", after: "mới" }], ...(a.draft && { problems: ["Còn 1 bài lỗi"] }) };
      case "undo":
      case "dropDraft":
        return { ok: true };
    }
    throw refusal("Unexpected " + a.op);
  }
}

// The program that really runs on the VPS. `answer(name, prompt)` plays the AIs.
class Real {
  actor = uuid();
  people = [person("Mây"), person("Bơ", "antigravity")];
  key = randomBytes(32).toString("hex");
  constructor(answer) {
    this.answer = answer;
  }
  boot(dir = this.dir) {
    this.dir = dir;
    this.engine = new Engine(dir, this.key, async (opts, seat, prompt) => {
      if (opts.id !== "test") return { text: await this.answer(this.people.find((p) => p.id === basename(opts.home)).name, prompt, seat) };
      const { NODE_TEST_CONTEXT, ...env } = process.env;
      return new Promise((done) => {
        seat.child = execFile(process.execPath, testArgs, { cwd: opts.work, env }, (e, out) => done(testReport(out, e ? e.code : 0)));
      });
    });
    this.engine.scope(this.actor).save("profiles", this.people);
  }
  op(op, more) {
    return this.engine.handle(this.actor, { op, project, ...more });
  }
  async handle(a) {
    return a.op === "devices" ? { devices: [] } : this.engine.handle(this.actor, a).catch((e) => {
      throw Object.assign(e, { refused: true });
    });
  }
}

function start(t, vps = new Vps()) {
  const root = mkdtempSync(join(tmpdir(), "run-")), key = randomBytes(32), ledger = new Ledger(mkdtempSync(join(root, "vps-")));
  vps.boot?.(mkdtempSync(join(root, "engine-")));
  const dir = mkdtempSync(join(root, "hub-")), hubs = [];
  const call = async (path, body) => {
    const a = JSON.parse(body);
    if (path === "/api/sync") return Response.json(ledger.sync(a));
    if (vps.down) throw new TypeError("fetch failed");
    try {
      const v = await vps.handle(a);
      if (vps.down || vps.lose === a.op) throw new TypeError("fetch failed");
      return Response.json(v);
    } catch (e) {
      if (!e.refused) throw e;
      return Response.json({ error: e.message, stale: e.stale, kind: e.kind }, { status: 400 });
    }
  };
  const open = (at = dir) => {
    const hub = new Hub(at, call, key);
    hubs.push(hub);
    return hub;
  };
  // What a restart of the service does to a Hub that follows a run.
  const close = async (hub) => {
    hub.suspended = true;
    clearInterval(hub.poll);
    clearInterval(hub.heartbeat);
    await until(() => !hub.runs.size && !hub.log.syncing && !hub.log.saving);
    clearTimeout(hub.timer);
    clearTimeout(hub.debounce);
    hub.log.db.close();
    hubs.splice(hubs.indexOf(hub), 1);
  };
  t.after(async () => {
    for (const hub of [...hubs]) await close(hub);
    ledger.db.close();
    rmSync(root, { recursive: true, force: true, maxRetries: 5 });
  });
  const world = { vps, ledger, dir, root, open, close, hub: open() };
  world.op = (op, more) => world.hub.dispatch({ op, project, ...more });
  // A message as the page sends it. `task`: an existing conversation.
  world.send = async (text, more = {}) => {
    const m = { task: uuid(), id: uuid(), new: true, text, members: [], ...more };
    if (more.task) delete m.new;
    await world.op("run", m);
    return m;
  };
  world.rows = (task, type) => world.hub.log.rows(task).filter((e) => !type || e.type === type);
  world.idle = () => until(() => !world.hub.runs.size, "the run to end");
  world.started = (n = 1) => until(() => vps.jobs.size === n && vps.job, "job " + n);
  return world;
}
const hubBlock = (v) => "\n```hub\n" + JSON.stringify(v) + "\n```";
const files = [
  { path: "menu.mjs", text: "export const coffee = 25;\n" },
  { path: "menu.test.mjs", text: "import test from 'node:test';\nimport assert from 'node:assert/strict';\nimport { coffee } from './menu.mjs';\ntest('có giá', () => assert(coffee > 0));\n" },
];
const editOf = (vps) => ({ summary: "Tăng giá cà phê", work: [{ member: "@Mây", paths: ["menu.mjs"], task: "Đổi 25 thành 30" }], reviews: [{ member: "@Bơ", task: "Soát giá" }] });
const dump = (w, task) => w.rows(task).map((e) => [e.type, e.state || "", e.alias || e.source || "", (e.text || "").slice(0, 110), e.conclusion ? "KẾT" : "", e.cut ? "CẮT" : "", e.failed ? "LỖI" : "", e.error || ""].join(" | ")).join("\n");
const put = (vps, list = files) => vps.op("upload", { files: list, base: revision([]) });

test("a team talks, the lead hears a late remark and concludes again", async (t) => {
  let release;
  const gate = new Promise((r) => (release = r)), log = [];
  const vps = new Real(async (name, prompt) => {
    log.push(name);
    const n = log.filter((x) => x === name).length;
    if (name === "Bơ" && n === 1) { await gate; return "Mình thấy nên đổi cả bánh." + hubBlock({ send: [{ to: "@Mây", text: "Bánh cũng tăng nhé?" }] }); }
    if (name === "Bơ") return "Ok, vậy giữ bánh.";
    if (n === 1) return "Chỉ đổi cà phê, giữ giá bánh.";
    return "Kết luận: chỉ đổi cà phê, bánh giữ nguyên theo ý Bơ.";
  });
  const w = start(t, vps);
  await put(vps);
  const m = await w.send("Nên đổi giá gì", { members: vps.people.map((p) => p.id) });
  setTimeout(release, 700);
  await w.idle();
  console.log(dump(w, m.task));
});

test("stop in the middle of an answer keeps it", async (t) => {
  const vps = new Real(async (name, prompt, seat) => {
    seat.partial = "Cà phê đến từ Ethiopia";
    seat.step = "Đang viết";
    await new Promise((ok) => (seat.abort = { abort: ok }));
    throw Error("Đã dừng.");
  });
  const w = start(t, vps);
  await put(vps);
  const m = await w.send("Kể về cà phê", { members: [vps.people[0].id] });
  await until(() => w.hub.runs.get(m.task)?.live);
  console.log("live", JSON.stringify(w.hub.runs.get(m.task).live), w.hub.runs.get(m.task).stage);
  await w.op("stop", { task: m.task });
  await w.idle();
  console.log(dump(w, m.task));
});

test("one of two fails", async (t) => {
  const vps = new Real(async (name) => {
    if (name === "Bơ") throw Object.assign(Error("QUOTA"), { kind: "quota" });
    return "Phần của mình xong.";
  });
  const w = start(t, vps);
  await put(vps);
  const m = await w.send("So sánh hai loại hạt", { members: vps.people.map((p) => p.id) });
  await w.idle();
  console.log(dump(w, m.task), JSON.stringify(w.rows(m.task, "finish")[0]));
});

test("the service restarts during a build", async (t) => {
  let release;
  const gate = new Promise((r) => (release = r));
  const vps = new Real(async (name, prompt) => {
    if (prompt.includes("TEAM_EDIT")) { await gate; return JSON.stringify({ note: "Đã tăng giá", edits: [{ path: "menu.mjs", before: "25", after: "30" }] }); }
    if (prompt.includes("TEAM_REVIEW")) return JSON.stringify({ ok: true, note: "Đúng yêu cầu", issues: [] });
    return "Giá nằm trong menu.mjs." + hubBlock({ edit: editOf(vps) });
  });
  const w = start(t, vps);
  await put(vps);
  const m = await w.send("Tăng giá cà phê lên 30 nghìn", { members: [vps.people[0].id] });
  await w.idle();
  const [plan] = w.rows(m.task, "plan");
  await w.op("grant", { task: m.task, id: plan.id, confirmed: true });
  await until(() => w.hub.runs.get(m.task)?.crew);
  console.log("stage", w.hub.runs.get(m.task).stage, JSON.stringify(w.hub.runs.get(m.task).crew));
  const said = await w.op("say", { task: m.task, id: uuid(), text: "Nhớ ghi chú trong mã" });
  console.log("said", JSON.stringify(said));
  // A second message while the build runs is refused by the page's rule.
  await w.close(w.hub);
  release();
  await wait(300);
  w.hub = w.open();
  await w.hub.sync();
  await w.idle();
  console.log(dump(w, m.task));
  console.log((await vps.op("download")).files[0].text);
});

test("the VPS itself restarts during a build and leaves a draft", async (t) => {
  let hold = false;
  const vps = new Real(async (name, prompt) => {
    if (prompt.includes("TEAM_EDIT")) return JSON.stringify({ note: "Đã tăng giá", edits: [{ path: "menu.mjs", before: "25", after: "30" }] });
    if (prompt.includes("TEAM_REVIEW")) { if (!hold) { hold = true; await new Promise(() => {}); } return JSON.stringify({ ok: true, note: "Đúng yêu cầu", issues: [] }); }
    return "Giá nằm trong menu.mjs." + hubBlock({ edit: editOf(vps) });
  });
  const w = start(t, vps);
  await put(vps);
  const m = await w.send("Tăng giá cà phê lên 30 nghìn", { members: [vps.people[0].id] });
  await w.idle();
  const [plan] = w.rows(m.task, "plan");
  await w.op("grant", { task: m.task, id: plan.id, confirmed: true });
  await until(() => hold);
  vps.boot();
  await w.idle();
  console.log(dump(w, m.task));
  const end = w.rows(m.task, "finish").at(-1);
  console.log(JSON.stringify(end));
  await w.op("resume", { task: m.task, id: end.id, confirmed: true });
  await w.idle();
  console.log(dump(w, m.task));
  console.log((await vps.op("download")).files[0].text);
});
