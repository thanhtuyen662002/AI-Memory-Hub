// The world of the run tests: a Hub, its ledger and a VPS. The test plays the
// VPS, so every bad moment can be made, or the AIs of the real program.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { randomBytes, randomUUID as uuid } from "node:crypto";
import { setTimeout as wait } from "node:timers/promises";
import { Hub } from "../agent/hub.mjs";
import { stable } from "../agent/log.mjs";
import { Engine } from "../server/engine.mjs";
import { revision } from "../server/files.mjs";
import { Ledger } from "../server/ledger.mjs";
import { testArgs, testReport } from "../server/sandbox.mjs";

export const project = "Quán Mây";
export const person = (name, agent = "codex", more) => ({ id: uuid(), name, tag: name, agent, state: "ready", enabled: true, method: "device", ...more });
export async function until(check, what = check, pause = 25) {
  for (let i = 0; i < 400; i++) {
    const v = await check();
    if (v) return v;
    await wait(pause);
  }
  assert.fail("Waited too long: " + what);
}
export const refusal = (text, more) => Object.assign(Error(text), { refused: true }, more);

// One job on the VPS. Whatever the test changes gives it a new version.
export class Job {
  constructor(a, people) {
    this.a = a;
    this.version = 1;
    this.at = Date.now();
    this.heard = [];
    this.ids = new Set();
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

export class Vps {
  people = [person("Mây"), person("Bơ", "antigravity"), person("Quế", "gemini", { method: "api" })];
  info = { crewVersion: 2, teamBuildVersion: 2, revision: "r1", files: [], routes: {} };
  jobs = new Map();
  starts = [];
  asked = [];
  stale = [];
  // The person's own machines, and the messages that wait for them.
  machines = [];
  mail = new Map();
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
        // A Hub that does not say `hub: 2` is an older one.
        return { ...this.info, crewVersion: a.hub === 2 ? this.info.crewVersion : 1, profiles: this.people };
      case "devices":
        return { devices: this.machines };
      case "enqueue":
        this.mail.set(a.id, a);
        return { ok: true };
      case "reply":
        return { result: null };
      case "withdraw":
        return { ok: this.mail.delete(a.id) };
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
        if (!j) throw refusal("Không tìm thấy lượt chạy.", { kind: "lost" });
        if (a.op === "stop" && j.view.status === "running") j.set({ status: "cancelled", error: "Đã dừng.", live: undefined, ...j.stopped });
        for (const end = Date.now() + (this.info.crewVersion > 1 ? a.wait || 0 : 0); j.version === a.version && Date.now() < end; ) await wait(10);
        const { events = [], ...view } = j.view;
        return structuredClone({ ...view, events: events.slice(a.since || 0), ...(this.info.crewVersion > 1 && { version: j.version }) });
      }
      case "say":
        if (j?.view.status !== "running") throw refusal("Lượt vừa kết thúc.");
        if (!j.ids.has(a.id)) j.heard.push([a.text, a.to]);
        j.ids.add(a.id);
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
export class Real {
  actor = uuid();
  people = [person("Mây"), person("Bơ", "antigravity")];
  key = randomBytes(32).toString("hex");
  constructor(answer) {
    this.answer = answer;
  }
  // A restart breaks what is under way.
  boot(dir = this.dir) {
    this.cut?.(new TypeError("fetch failed"));
    for (const j of this.engine?.jobs.values() || []) j.status = "gone";
    const line = Promise.withResolvers();
    line.promise.catch(() => {});
    Object.assign(this, { dir, line: line.promise, cut: line.reject });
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
    return a.op === "devices" ? { devices: [] } : Promise.race([this.line, this.engine.handle(this.actor, a).catch((e) => {
      throw Object.assign(e, { refused: true });
    })]);
  }
}

// The page of a program from before this version leaves these rows out. Every
// other row it shows as a message, and without a sender the page stays white.
export const unseen = new Set("project lease unlease start step review note progress rename share branch feedback plan artifact finish conflict reject".split(" "));

export function start(t, vps = new Vps()) {
  const root = mkdtempSync(join(tmpdir(), "run-")), key = randomBytes(32), ledger = new Ledger(mkdtempSync(join(root, "vps-")));
  vps.boot?.(mkdtempSync(join(root, "engine-")));
  const dir = mkdtempSync(join(root, "hub-")), hubs = [], renewed = [];
  // The web Hub reaches the ledger itself. A PC comes through the website.
  const line = (pc) => async (path, body) => {
    const a = JSON.parse(body);
    if (path === "/api/sync") {
      if (a.renew) renewed.push(a.renew.map((r) => r.task));
      return Response.json(ledger.sync(a, !pc));
    }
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
  const open = (at = dir, pc = false) => {
    const hub = new Hub(at, line(pc), key, pc);
    if (pc) hub.connector.cfg.targets[stable("workspace:" + project)] = "cloud";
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
    const mute = world.hub.log.all.filter((e) => !unseen.has(e.type) && !(e.source && typeof e.text === "string"));
    for (const hub of [...hubs]) await close(hub);
    assert.deepEqual(mute, []);
    ledger.db.close();
    rmSync(root, { recursive: true, force: true, maxRetries: 5 });
  });
  const world = { vps, ledger, dir, root, open, close, renewed, hub: open() };
  // Another machine of the same person, with the Windows program.
  world.pc = () => open(mkdtempSync(join(root, "pc-")), true);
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
// The plan a room gives back, for one file.
export const plan = (vps, more) => {
  const [a, b] = vps.people, seat = (p, task) => ({ profileId: p.id, alias: p.name, tag: p.tag, agent: p.agent, task, tuning: { effort: "high" } });
  return {
    summary: "Đổi giá trong menu", parts: [{ ...seat(a, "Sửa giá"), paths: ["menu.js"] }], reviewers: [seat(b, "Soát giá")],
    paths: ["menu.js"], added: [], unlocked: [], tests: ["menu.test.js"], turns: 6, hashes: { "menu.js": "h" }, ...more,
  };
};
// A conversation in which a plan waits for the owner.
export async function planned(w, more) {
  const n = w.vps.jobs.size + 1, m = await w.send("Tăng giá cà phê lên 30 nghìn");
  (await w.started(n)).answer("Giá nằm trong menu.js, mình đề xuất sửa một chỗ.", { edit: plan(w.vps, more) });
  await w.idle();
  return { ...m, plan: w.rows(m.task, "plan")[0] };
}

// A small project, and what the AIs of the real VPS say about one edit in it.
export const files = [
  { path: "menu.mjs", text: "export const coffee = 25;\n" },
  { path: "menu.test.mjs", text: "import test from 'node:test';\nimport assert from 'node:assert/strict';\nimport { coffee } from './menu.mjs';\ntest('có giá', () => assert(coffee > 0));\n" },
];
export const dearer = "export const coffee = 30;\n";
export const block = (v) => "\n```hub\n" + JSON.stringify(v) + "\n```";
export const edit = { summary: "Tăng giá cà phê", work: [{ member: "@Mây", paths: ["menu.mjs"], task: "Đổi 25 thành 30" }], reviews: [{ member: "@Bơ", task: "Soát giá" }] };
export const edits = (prompt) =>
  prompt.includes("TEAM_EDIT") ? JSON.stringify({ note: "Đã tăng giá", edits: [{ path: "menu.mjs", before: "25", after: "30" }] })
    : prompt.includes("TEAM_REVIEW") ? JSON.stringify({ ok: true, note: "Đúng yêu cầu", issues: [] })
      : "Giá nằm trong menu.mjs." + block({ edit });
// A Hub with that VPS and that project.
export async function shop(t, answer) {
  const vps = new Real(answer), w = start(t, vps);
  await vps.op("upload", { files, base: revision([]) });
  w.menu = async () => (await vps.op("download")).files[0].text;
  return w;
}
// The conversation as one reads it, a line for each row.
export const told = (w, task) => w.rows(task).map((e) =>
  [e.type, e.state, e.alias || e.source, e.conclusion && "last", e.cut && "cut", e.failed && "failed", e.error, e.text].filter(Boolean).join(" | "));
// The rows up to a plan that waits, and the approval of it.
export async function agreed(w) {
  const m = await w.send("Tăng giá cà phê lên 30 nghìn", { members: [w.vps.people[0].id] });
  await w.idle();
  const before = told(w, m.task), [{ id }] = w.rows(m.task, "plan");
  assert.deepEqual(before, [
    "user | Chính | Tăng giá cà phê lên 30 nghìn",
    "lease",
    "start | codex | Bắt đầu",
    "answer | Mây | last | Giá nằm trong menu.mjs.",
    "plan | Mây | Tăng giá cà phê",
    "progress | Yêu cầu · Tăng giá cà phê lên 30 nghìn\nKết quả · Giá nằm trong menu.mjs.",
    "finish | approval | Kế hoạch sửa 1 tệp đang chờ bạn duyệt.",
    "unlease",
  ]);
  await w.op("grant", { task: m.task, id, confirmed: true });
  // What was told since then.
  return { task: m.task, plan: id, since: () => told(w, m.task).slice(before.length) };
}
export const saved = "Đã lưu 1 tệp, 1 bài kiểm thử đạt, @Bơ đã phản biện.";
