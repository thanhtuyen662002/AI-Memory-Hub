// What the Hub and the AI programs keep on this PC: how much room it takes, and
// which of it can go. Memory, drafts and sign-ins are never tidied away here.
import { existsSync, lstatSync, readdirSync, renameSync, rmSync } from "node:fs";
import { rm } from "node:fs/promises";
import { basename, dirname, join } from "node:path";
import { randomUUID } from "node:crypto";
import { Worker } from "node:worker_threads";
import { digest, guard } from "../server/files.mjs";
import { drafts } from "../server/saves.mjs";
import { accountName, placesOf } from "./place.mjs";

const day = 86400000;
// What the programs of the Hub's own accounts write about their talks, and how
// deep one talk lies there. The sign-in lies beside it. The folders that Codex,
// Claude and Antigravity have for themselves on Windows are never touched.
const talks = [
  [".codex/sessions", 4], [".codex/archived_sessions", 1], [".codex/history.jsonl", 0], [".claude/projects", 2], [".claude/history.jsonl", 0],
  [".gemini/antigravity-cli/brain", 1], [".gemini/antigravity-cli/conversations", 1], [".gemini/antigravity-cli/implicit", 1],
];
// Results of runs, drafts, the ways back and all they need.
const work = /^(?:(?:runs?|drafts|saves|asset|direct|talk)-.+|history|talks)\.enc(?:\.next)?$/;
// A copy of a project with its list, and what is known about its files.
const copy = /^copy-[0-9a-f]+(?:\.json.*)?$/, index = /^index-[0-9a-f]+\.db(?:-(?:wal|shm|journal))?$/, gone = /^gone-/;

// Lists of talks with their first words. The programs make new ones.
const lists = [[".codex", /^(?:state|logs|memories|goals|queue)_\d+\.sqlite/], [".gemini/antigravity-cli", /^(?:conversation_summaries\.db|cli\.log|log$|presence$)/]];

const entries = (dir) => {
  try {
    return readdirSync(dir, { withFileTypes: true });
  } catch {
    return [];
  }
};
// Links are not followed: what they lead to belongs to somebody else.
export function weigh(path) {
  let size = 0, last = 0;
  const visit = (p) => {
    let s;
    try {
      s = lstatSync(p);
    } catch {
      return;
    }
    if (s.isSymbolicLink()) return;
    if (!s.isDirectory()) {
      size += s.size;
      last = Math.max(last, s.mtimeMs);
    } else for (const e of entries(p)) visit(join(p, e.name));
  };
  visit(path);
  return { size, last };
}
const homes = (ai) => entries(ai).filter((e) => e.isDirectory() && !/^(?:copy|gone|session|auth|check)-/.test(e.name)).map((e) => join(ai, e.name));
// One by one, so that a talk of last week stays when one of last year goes.
function pieces(home) {
  const list = [];
  const visit = (path, depth) => {
    if (!existsSync(path)) return;
    const s = lstatSync(path);
    if (s.isSymbolicLink()) return;
    if (!depth || !s.isDirectory()) list.push(path);
    else for (const e of entries(path)) visit(join(path, e.name), depth - 1);
  };
  for (const [path, depth] of talks) visit(join(home, path), depth);
  return list;
}

// What the programs could not take away themselves. The files carry the name of the talk.
export function erase(home, ids) {
  for (const path of pieces(home)) if (ids.some((id) => basename(path).includes(id))) rmSync(path, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
}

// The owner starts anew: all that somebody said or an AI wrote.
export function forget(dir) {
  const { ai, accounts } = placesOf(dir), drop = (path) => rmSync(path, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
  for (const home of homes(accounts)) {
    for (const [path] of talks) drop(join(home, path));
    for (const [path, name] of lists) for (const e of entries(join(home, path))) if (name.test(e.name)) drop(join(home, path, e.name));
  }
  for (const { name } of entries(ai)) if (work.test(name) || copy.test(name) || index.test(name) || gone.test(name)) drop(join(ai, name));
}

// In a thread of its own: the folders of the AI programs can hold 100 000 files.
export function measure({ accounts, ai, projects, memory, meaning, programs, old = [] }, part) {
  const of = (path) => weigh(path).size, sum = (list) => list.reduce((n, path) => n + of(path), 0), names = entries(ai).map((e) => e.name);
  const mine = {
    accounts: accounts.map(({ name, agent, path }) => ({ name, agent, size: of(path), talks: sum(pieces(path)) })),
    copies: projects.map(({ name, id }) => ({ name, size: sum(names.filter((n) => n.startsWith("copy-" + id) || n.startsWith("index-" + id)).map((n) => join(ai, n))) }))
      .filter((p) => p.size),
    work: sum(names.filter((n) => work.test(n)).map((n) => join(ai, n))),
    memory: sum(memory),
    meaning: meaning ? of(meaning) : 0,
    old: sum(old),
  };
  const known = projects.map((p) => p.id), stray = names.filter((n) => (copy.test(n) || index.test(n)) && !known.some((id) => n.includes("-" + id)));
  if (stray.length) mine.copies.push({ name: "", size: sum(stray.map((n) => join(ai, n))) });
  part(mine);
  part({ ...mine, programs: programs.map(({ id, path }) => ({ id, size: of(path) })).filter((p) => p.size), at: Date.now() });
}

export class Storage {
  constructor(desk) {
    this.desk = desk;
    this.data = null;
    this.swept = 0;
  }
  get ai() {
    return this.desk.dir;
  }
  // Which copy belongs to which project of this PC.
  projects() {
    const { hub, actor } = this.desk;
    return Object.values(hub.bindings).filter((b) => b.project && b.folder).map(({ project, folder }) => {
      const key = "work-" + digest(project);
      return { name: project, key, id: digest(JSON.stringify([actor, key, folder])) };
    });
  }
  state() {
    if (!this.worker && !(Date.now() - (this.data?.at || 0) < 600000)) this.look();
    return { ...this.data, busy: !!this.worker, working: this.desk.busy || !!this.desk.hub.runs.size, ...(this.place && { place: { ...this.place.describe(), projects: this.desk.hub.connector.root?.beside() } }) };
  }
  look() {
    const { desk } = this, { hub } = desk, home = hub.inbox.home;
    const accounts = desk.actor ? desk.scope(desk.actor).load("profiles", []).map((p) => ({ name: p.name, agent: p.agent, path: desk.homeOf(desk.scope(desk.actor), p) })).filter((p) => existsSync(p.path)) : [];
    const files = ["work.db", "work.db-wal", "work.db-shm", "attachments.db", "backups"].map((n) => join(hub.log.dir, n));
    const { folder, parts } = hub.semantic || {}, meaning = parts && folder ? dirname(folder) : "";
    const worker = (this.worker = new Worker(new URL("./storage-job.mjs", import.meta.url), { workerData: {
      accounts, ai: this.ai, projects: this.projects().map(({ name, id }) => ({ name, id })), memory: files, meaning: meaning && meaning === this.place?.meaning ? meaning : "",
      old: this.place?.describe().old || [],
      programs: [["codex", ".codex"], ["claudecode", ".claude"], ["antigravity", ".gemini"]].map(([id, path]) => ({ id, path: join(home, path) })),
    } }));
    worker.unref();
    worker.on("message", (data) => (this.data = { ...(this.data?.programs && { programs: this.data.programs }), ...data }));
    worker.on("error", () => (this.data = { ...this.data, at: Date.now(), issue: "Chưa đo được dung lượng. Kiểm tra quyền đọc thư mục." }));
    worker.on("exit", () => {
      if (this.worker === worker) delete this.worker;
    });
  }
  // All of the Hub goes to another folder. It closes, moves and opens again.
  move(folder) {
    const { desk } = this, { hub } = desk, s = desk.scope(desk.actor);
    guard(this.place, "Chỉ Hub Windows đã cài mới đổi được chỗ lưu.");
    guard(!desk.busy && !hub.runs.size, "AI đang làm việc. Đợi xong rồi chuyển.");
    const names = {};
    for (const p of s.load("profiles", [])) {
      const want = accountName(p), used = Object.values(names);
      names[p.id] = want;
      for (let n = 2; used.includes(names[p.id]); n++) names[p.id] = want + " (" + n + ")";
    }
    return this.place.move(folder, { names, taken: [hub.connector.root?.folder, ...Object.values(hub.bindings).map((b) => b.folder)] });
  }
  // The folder of the projects comes to the rest of the Hub.
  gather() {
    const { desk } = this, { root } = desk.hub.connector, s = desk.scope(desk.actor);
    guard(!desk.busy && !desk.hub.runs.size, "AI đang làm việc. Đợi xong rồi gộp.");
    guard(!this.projects().some((p) => drafts(s, p.key).length || String(s.load("direct-marker-" + p.key, "") || "").startsWith("pending-")), "Còn bản nháp chưa lưu. Lưu hoặc bỏ bản nháp rồi gộp.");
    desk.warm.end(() => true);
    root.gather();
    this.follow();
  }
  // What belongs to one folder of a project goes on with the folder it is now.
  follow() {
    const { desk } = this, { connector } = desk.hub, { moved } = connector.cfg, s = desk.actor && desk.scope(desk.actor);
    if (!moved || !s) return;
    for (const { project, from, to } of moved) {
      const key = "work-" + digest(project), mark = "direct-marker-" + key;
      desk.database.follow(s, key, from, to);
      if (s.load(mark, "") === digest(from)) s.save(mark, digest(to));
    }
    delete connector.cfg.moved;
    connector.save();
  }
  // `what`: "talks" or "copies". Neither holds anything the Hub needs again.
  async clean(what) {
    const { desk } = this;
    guard(["talks", "copies"].includes(what), "Chọn phần cần dọn.");
    guard(!desk.busy && !desk.hub.runs.size, "AI đang làm việc. Đợi xong rồi dọn.");
    desk.warm.end(() => true);
    if (what === "talks") desk.talks()?.end(() => true);
    await this.drop(what === "talks" ? homes(desk.homes).flatMap(pieces) : this.idle(0));
    if (this.data) this.data.at = 0;
  }
  // The copies nobody needs now. A draft that was not saved still compares with its copy.
  idle(age) {
    const { desk } = this, names = entries(this.ai).map((e) => e.name).filter((n) => copy.test(n) || index.test(n));
    if (!desk.actor) return [];
    const s = desk.scope(desk.actor), known = this.projects(), now = Date.now(), used = new Map(), base = (n) => n.match(/^[a-z]+-[0-9a-f]+/)[0];
    // The list beside a copy is written each time the copy is used.
    for (const n of names) if (!/^copy-[0-9a-f]+$/.test(n)) used.set(base(n), Math.max(used.get(base(n)) || 0, lstatSync(join(this.ai, n)).mtimeMs));
    return names.filter((n) => {
      const p = known.find((x) => n.includes("-" + x.id));
      if (p && (drafts(s, p.key).length || String(s.load("direct-marker-" + p.key, "") || "").startsWith("pending-"))) return false;
      return !p || !age || now - (used.get(base(n)) || 0) > age;
    }).map((n) => join(this.ai, n));
  }
  // Out of the way at once, so that an AI that starts now is not disturbed.
  async drop(paths) {
    const moved = [];
    for (const path of paths) {
      const to = join(this.ai, "gone-" + randomUUID());
      try {
        renameSync(path, to);
        moved.push(to);
      } catch (e) {
        if (e.code !== "ENOENT") moved.push(path);
      }
    }
    for (const path of moved) await rm(path, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
  }
  // Once a day: talks that nobody went on with for a month, and copies of
  // projects that no AI worked on for two weeks.
  async sweep(now = Date.now()) {
    const { desk } = this;
    if (now - this.swept < day || desk.busy || desk.hub.runs.size || desk.hub.suspended || !desk.actor) return;
    this.swept = now;
    const left = entries(this.ai).filter((e) => gone.test(e.name)).map((e) => join(this.ai, e.name));
    await this.drop([...left, ...homes(desk.homes).flatMap(pieces).filter((p) => now - weigh(p).last > 30 * day), ...this.idle(14 * day)]);
  }
  close() {
    void this.worker?.terminate();
  }
}
