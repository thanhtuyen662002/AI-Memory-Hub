// The sessions that the AI programs of a PC keep on disk. With them the next
// message of a conversation goes on where the last one ended, also after the Hub
// was closed. Only a cache: without its session a conversation starts a new one
// with everything the memory holds.
import { createHash } from "node:crypto";
import { rmSync } from "node:fs";
import { join } from "node:path";
import { claim } from "./files.mjs";
import { login } from "./warm.mjs";

const day = 86400000;
// How long a session is good for, and how full it may be. Beyond that a new one
// works better than an old one that is cut short by its provider.
export const KEPT = 30 * day, FULL = 2 / 3;
// Long work goes step by step. From here on the next step costs less in a new
// session that starts from the task card than in one that carries all of the last.
export const STEP = 1 / 4;
const mark = (text) => createHash("sha256").update(text).digest("base64url").slice(0, 12);
const marks = (list) => list.map(mark);

// What a session has been told, line by line. Only marks are kept, no words.
export class Heard {
  constructor({ lines = [], last = [] } = {}) {
    this.lines = new Set(lines);
    this.last = new Set(last);
  }
  get size() {
    return this.lines.size;
  }
  has(text) {
    return this.lines.has(mark(text));
  }
  add(text) {
    this.lines.add(mark(text));
  }
  // What no longer holds is told again when it comes back.
  settle(points) {
    const now = new Set(marks(points));
    for (const m of this.last) if (!now.has(m)) this.lines.delete(m);
    this.last = now;
  }
  toJSON() {
    return { lines: [...this.lines], last: [...this.last] };
  }
}

// The files an AI had before it, to say later which ones are different.
export const leaves = (files) => Object.fromEntries(files.map((f) => [f.path, mark(f.text)]));
export function changes(before, after) {
  const names = (list) => list.slice(0, 40).join(", ") + (list.length > 40 ? " và " + (list.length - 40) + " tệp khác" : "");
  const own = (o, k) => Object.hasOwn(o, k), all = Object.keys(after);
  const parts = [
    ["sửa ", all.filter((p) => own(before, p) && before[p] !== after[p])],
    ["mới ", all.filter((p) => !own(before, p))],
    ["đã xóa ", Object.keys(before).filter((p) => !own(after, p))],
  ].filter(([, list]) => list.length).map(([head, list]) => head + names(list));
  return parts.length ? "Tệp của dự án đã đổi từ tin trước của bạn: " + parts.join("; ") + ". Đọc lại tệp đó trước khi dùng điều đã nhớ." : "";
}

// `talks` lists the sessions, `talk-…` holds what one was told. A row is
// `loose` while nobody may go on with it, and `gone` until its files are deleted.
export class Talks {
  constructor(s, busy = new Map()) {
    this.s = s;
    this.busy = busy;
  }
  get rows() {
    return this.s.load("talks", []);
  }
  set rows(list) {
    this.s.save("talks", list);
  }
  // A program finds its session by the folder it was in, and remembers paths. So
  // a conversation has the same folder each time. Undefined when it is not free.
  folder(task, run) {
    const at = join(this.s.temp, "session-" + mark(task).replace(/[^\w]/g, "_"));
    if (this.busy.has(at) || !claim(at)) return;
    this.busy.set(at, run);
    return at;
  }
  // A run is over. What it opened and did not hand on is of no use.
  done(run) {
    for (const [at, by] of this.busy) if (by === run) this.busy.delete(at);
    this.end((x) => x.loose && x.run === run);
  }
  // A program just opened this session.
  opened({ id, run, project, task, profile }) {
    const { rows } = this;
    if (rows.some((x) => x.id === id && x.account === profile.id)) return;
    this.rows = [...rows, { id, run, project, task, account: profile.id, agent: profile.agent, loose: true, at: Date.now() }];
  }
  find({ project, task, profile, role, basis }) {
    const row = this.rows.find((x) => !x.loose && !x.gone && x.project === project && x.task === task && x.account === profile.id && x.role === role);
    if (!row) return;
    const e = this.s.load("talk-" + row.key, null), now = new Set(marks(basis));
    if (!e || row.login !== login(profile) || Date.now() - row.at > KEPT || !e.basis.every((m) => now.has(m))) return this.end((x) => x.id === row.id);
    return { ...e, id: row.id, told: new Heard(e.told) };
  }
  // { id, project, task, profile, role, basis, told, tree, total, turns }
  keep({ id, project, task, profile, role, basis, ...more }) {
    const key = mark(JSON.stringify([project, task, profile.id, role])).replace(/[^\w]/g, "_");
    this.s.save("talk-" + key, { ...more, basis: marks(basis) });
    const row = { id, key, project, task, role, account: profile.id, agent: profile.agent, login: login(profile), at: Date.now() };
    this.rows = [...this.rows.filter((x) => x.id !== id).map((x) => (x.key === key ? { ...x, key: undefined, gone: true } : x)), row];
  }
  // Nobody goes on with these. The files go when no AI is at work.
  end(test) {
    const { rows } = this;
    let some = false;
    const next = rows.map((x) => {
      if (x.gone || !test(x)) return x;
      some = true;
      if (x.key) rmSync(join(this.s.root, "talk-" + x.key + ".enc"), { force: true });
      return { ...x, key: undefined, loose: undefined, gone: true };
    });
    if (some) this.rows = next;
  }
  get gone() {
    return this.rows.filter((x) => x.gone);
  }
  erased(list) {
    const ids = new Set(list.map((x) => x.id));
    this.rows = this.rows.filter((x) => !x.gone || !ids.has(x.id));
  }
}
