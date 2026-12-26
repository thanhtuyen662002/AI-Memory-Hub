// Where Hub Windows keeps what it has: on drive C at first, or in one folder that
// the owner chose, with plain names that every other program can read as well:
//
//   Hub Windows/
//     App/                      the program
//     Data/<email>/Accounts/    a folder for each AI account
//                  Work/        copies, drafts, results, ways back
//                  Memory/      the shared memory and its daily copies
//                  Temp/        may go whenever no AI works
//     Data/Search/              what searching by meaning needs
//     Projects/                 the owner's own files. Nothing here tidies them
//
// For one day these names were Vietnamese. Each folder is looked up under both, so
// a Hub that was stopped in the middle of the change finds all it has.
//
// The move is made while the Hub starts, so nothing is open. Everything is copied
// and read back first. Only then one small file says where the Hub is from now
// on. When the power goes before that, the old folder still holds all of it.
import { createHash, randomUUID } from "node:crypto";
import { closeSync, existsSync, fsyncSync, lstatSync, mkdirSync, openSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statfsSync, writeFileSync } from "node:fs";
import { basename, dirname, isAbsolute, join, parse, resolve, sep } from "node:path";
import { guard } from "../server/files.mjs";

const memory = "Memory", accounts = "Accounts", work = "Work", temp = "Temp", data = "Data", meaning = "Search";
export const title = "Hub Windows", program = "App", projects = "Projects";
const was = { [memory]: "Bộ nhớ", [accounts]: "Tài khoản AI", [work]: "Dự án", [temp]: "Tạm", [data]: "Dữ liệu", [meaning]: "Tìm theo ý nghĩa", [program]: "Chương trình" };
const newer = Object.fromEntries(Object.entries(was).map(([now, old]) => [old, now]));
const card = "place.json", mark = ".hub-place", who = ".hub-account";
const brief = /^(?:session|auth|check|gone)-/;
const low = (p) => resolve(p).toLowerCase(), within = (a, b) => (low(a) + sep).startsWith(low(b) + sep);
const json = (file) => {
  try {
    return JSON.parse(readFileSync(file, "utf8"));
  } catch {
    return {};
  }
};
const entries = (dir) => (existsSync(dir) ? readdirSync(dir, { withFileTypes: true }) : []);
const drop = (path) => rmSync(path, { recursive: true, force: true, maxRetries: 8, retryDelay: 150 });
// Windows forbids some characters in a name.
const allowed = (name) => name.normalize("NFC").replace(/[<>:"/\\|?*\x00-\x1f]/g, "-").replace(/^[\s.]+|[\s.]+$/g, "").slice(0, 48).trim();
// And some programs know no letters but these. "" when nothing is left.
export const plain = (name) => allowed(name.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d").replace(/Đ/g, "D").replace(/[^\x20-\x7e]+/g, " ").replace(/ +/g, " "));
// A folder under the name it has now, or still under the one from before.
const under = (dir, name) => (existsSync(join(dir, was[name])) ? join(dir, was[name]) : join(dir, name));

// ---- The folders of one person

// `dir`: where the memory is. Beside it, or in it as it was at first, all else.
export function placesOf(dir) {
  const apart = [memory, was[memory]].includes(basename(dir)), up = dirname(dir), ai = apart ? under(up, work) : join(dir, "ai");
  return { ai, accounts: apart ? under(up, accounts) : ai, temp: apart ? under(up, temp) : ai, apart };
}
export const memoryIn = (own) => under(own, memory);
export function memoryOf(home, id, email) {
  const old = join(home, id);
  return existsSync(old) || !json(join(home, mark)).id ? old : memoryIn(join(home, allowed(email)));
}
export const meaningOf = (home) => (json(join(home, mark)).id ? under(home, meaning) : join(home, "meaning"));
// Beside the data, for the projects of the owner. "" while the Hub is on drive C.
// `dir`: the home of the Hub, or the memory of one person in it.
export function projectsOf(dir) {
  const home = placesOf(dir).apart ? join(dir, "..", "..") : dir;
  return json(join(home, mark)).id ? join(home, "..", projects) : "";
}
const makers = { codex: "Codex", claudecode: "Claude", antigravity: "Antigravity", gemini: "Gemini" };
export const accountName = (p) => (makers[p.agent] || "AI") + " - " + (plain(p.name || "") || "Account");
// Which folder belongs to which account is written in the folder itself.
export class AccountFolders {
  constructor(dir) {
    this.dir = dir;
    this.known = new Map();
    for (const e of entries(dir)) if (e.isDirectory()) {
      const { id } = json(join(dir, e.name, who));
      if (id) this.known.set(id, e.name);
    }
  }
  of(p) {
    let name = this.known.get(p.id);
    if (!name || !existsSync(join(this.dir, name))) {
      const want = accountName(p);
      name = want;
      for (let n = 2; existsSync(join(this.dir, name)); n++) name = want + " (" + n + ")";
      mkdirSync(join(this.dir, name), { recursive: true });
      writeFileSync(join(this.dir, name, who), JSON.stringify({ id: p.id }));
      this.known.set(p.id, name);
    }
    return join(this.dir, name);
  }
  // Under its new name after somebody renamed the account. `true`: it moved.
  rename(p) {
    const name = this.known.get(p.id), want = accountName(p);
    if (!name || name === want || name.replace(/ \(\d+\)$/, "") === want) return false;
    let next = want;
    for (let n = 2; existsSync(join(this.dir, next)); n++) next = want + " (" + n + ")";
    try {
      renameSync(join(this.dir, name), join(this.dir, next));
    } catch {
      return false; // A program still has it open. The next start tries again.
    }
    this.known.set(p.id, next);
    return true;
  }
  forget(id) {
    this.known.delete(id);
  }
}

// ---- The place on this PC

// `base` never moves: the one spot that every Hub on this PC knows.
export function placeOf(base) {
  const p = json(join(base, card)), { home } = p;
  // The power went between the new name of the folder and this file.
  if (home && basename(home) === was[data] && !existsSync(home) && existsSync(join(dirname(home), data, mark))) p.home = join(dirname(home), data);
  return p;
}
function write(base, value) {
  mkdirSync(base, { recursive: true });
  const file = join(base, card), at = openSync(file + ".next", "w", 0o600);
  try {
    writeFileSync(at, JSON.stringify(value, null, 1));
    fsyncSync(at);
  } finally {
    closeSync(at);
  }
  renameSync(file + ".next", file);
}
export const homeOf = (base) => placeOf(base).home || base;
const lost = (folder) => "Không thấy dữ liệu của Hub ở " + folder + ". Cắm lại ổ đĩa đó rồi mở lại Hub.";
// A drive that is not plugged in must not look like a Hub without any data.
export function missing(base) {
  const { home } = placeOf(base);
  return home && !existsSync(join(home, mark)) ? lost(home) : "";
}
const size = (dir, skip = () => false) => entries(dir).reduce((n, e) => {
  const path = join(dir, e.name);
  if (e.isSymbolicLink() || skip(path)) return n;
  return n + (e.isDirectory() ? size(path, skip) : lstatSync(path).size);
}, 0);
const free = (dir) => {
  const d = statfsSync(dir);
  return d.bavail * d.bsize;
};
// The owner chose a folder. Nothing is copied yet. `taken`: folders of projects.
export function askMove(base, folder, { root, taken = [], people = {}, names = {}, packed = true } = {}) {
  const typed = String(folder || "").trim().replace(/^"(.*)"$/, "$1");
  guard(typed.length <= 160 && isAbsolute(typed) && /^[a-z]:[\\/]/i.test(typed) && existsSync(typed) && lstatSync(typed).isDirectory(), "Chọn một thư mục có sẵn trên máy này.");
  const at = realpathSync(typed), to = basename(at) === title && !entries(at).length ? at : join(at, title), now = placeOf(base), home = now.home || base;
  guard(!/^\\\\/.test(at), "Chọn một ổ đĩa gắn trong máy này, không chọn thư mục trên mạng.");
  guard(!within(to, home) && !within(to, base) && !within(home, to) && !(root && (within(to, root) || within(root, to))), "Hub đã ở thư mục này. Chọn nơi khác.");
  guard(!taken.some((x) => x && (within(to, x) || (within(x, to) && !within(x, join(to, projects))))), "Thư mục này nằm trong một dự án hoặc thư mục đồng bộ. Chọn nơi khác.");
  guard(!entries(to).length || leftOver(to), "Trong đó đã có thư mục “" + title + "” chứa tệp khác. Chọn nơi khác.");
  const need = size(home) + (root ? size(root) : 0);
  guard(free(at) > need * 1.05 + 200e6, "Ổ đĩa này không đủ chỗ. Hub cần " + Math.ceil((need * 1.05 + 200e6) / 1e8) / 10 + " GB trống.");
  const { issue, ...rest } = now;
  write(base, { ...rest, next: { id: randomUUID(), to, people, names, ...(packed && root && { program: root }) } });
  return { to, need };
}
// Half a copy of ours, from a time when the power went. The projects of the owner
// may have stayed here when the Hub left.
const leftOver = (to, id) => entries(to).every((e) => {
  const m = json(join(to, e.name, mark));
  return (e.name === projects && e.isDirectory()) || ([data, program, was[data], was[program]].includes(e.name) && m.id && (!m.done || m.id === id));
});

const hash = (b) => createHash("sha256").update(b).digest("hex");
const stop = (e) => {
  throw e;
};
const pause = () => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 250);
// One file, read back from the disk after it was written.
function copyFile(from, to) {
  for (let i = 0; ; i++)
    try {
      const body = readFileSync(from), at = openSync(to, "w");
      try {
        writeFileSync(at, body);
        fsyncSync(at);
      } finally {
        closeSync(at);
      }
      if (hash(readFileSync(to)) !== hash(body)) throw Error("Copy differs");
      return;
    } catch (e) {
      // A virus scanner may hold a file for a moment.
      if (!["EPERM", "EBUSY", "EACCES"].includes(e.code) || i > 12) throw e;
      pause();
    }
}
// `name(path)`: where a file goes, or nothing when it stays behind.
function copyTree(from, to, name = (x) => x) {
  const seen = [], visit = (at) => {
    for (const e of entries(join(from, at))) {
      const path = at ? at + sep + e.name : e.name, goes = name(path);
      // A link leads to something of somebody else. Programs make theirs anew.
      if (goes === undefined || e.isSymbolicLink()) continue;
      if (e.isDirectory()) {
        mkdirSync(join(to, goes), { recursive: true });
        visit(path);
      } else if (e.isFile()) {
        const s = lstatSync(join(from, path));
        mkdirSync(dirname(join(to, goes)), { recursive: true });
        copyFile(join(from, path), join(to, goes));
        seen.push([path, s.size, s.mtimeMs]);
      }
    }
  };
  visit("");
  // Whatever wrote meanwhile would be lost without this.
  for (const [path, bytes, at] of seen) {
    const s = lstatSync(join(from, path));
    if (s.size !== bytes || s.mtimeMs !== at) throw Error("Changed meanwhile");
  }
  return seen.length;
}
// The old folders and names, as they are called at the new place.
function renamer({ people, names }) {
  return (path) => {
    const [first, second, third, ...rest] = path.split(sep), more = (...x) => [...x, ...rest].filter(Boolean).join(sep);
    if ([card, card + ".next", mark, "update"].includes(first)) return;
    if (first === "meaning") return [meaning, second, third, ...rest].filter(Boolean).join(sep);
    if (!Object.hasOwn(people, first)) return path;
    const own = allowed(people[first]);
    if (second !== "ai") return [own, memory, second, third, ...rest].filter(Boolean).join(sep);
    if (!third) return own + sep + work;
    if (brief.test(third)) return;
    return names[third] ? more(own, accounts, names[third]) : more(own, work, third);
  };
}
// The names of a place that was chosen before.
const again = (path) => {
  const [first, second, ...rest] = path.split(sep), own = newer[second] || second;
  if ([card, mark, "update"].includes(first) || (rest.length && own === temp)) return;
  return [newer[first] || first, own, ...rest].filter(Boolean).join(sep);
};
// Called when the Hub starts and before it opens anything. `true`: it lives
// somewhere else from now on.
export function move(base, step = () => {}, lock = () => {}) {
  const now = placeOf(base), { next, home: before, ...rest } = now;
  if (!next) return false;
  const from = before || base, to = join(next.to, data), app = join(next.to, program);
  // Once, and not at every start: what goes wrong is told and waits for the owner.
  const tries = (next.tries || 0) + 1;
  try {
    if (tries > 3) throw Error("Again and again");
    write(base, { ...now, next: { ...next, tries } });
    guard(!entries(next.to).length || leftOver(next.to, next.id), "Taken");
    for (const old of [to, app, join(next.to, was[data]), join(next.to, was[program])]) drop(old);
    mkdirSync(to, { recursive: true });
    // Other drives let everybody read. Closed before any sign-in lies there.
    lock(to);
    writeFileSync(join(to, mark), JSON.stringify({ id: next.id }));
    step("copy");
    // One that moves a second time has these names already.
    copyTree(from, to, before ? again : renamer(next));
    if (!before) for (const [id, name] of Object.entries(next.names)) {
      const dir = entries(to).map((e) => join(to, e.name, accounts, name)).find(existsSync);
      if (dir) writeFileSync(join(dir, who), JSON.stringify({ id }));
    }
    if (next.program) {
      mkdirSync(app, { recursive: true });
      writeFileSync(join(app, mark), JSON.stringify({ id: next.id }));
      copyTree(next.program, app);
    }
    step("copied");
    for (const x of next.program ? [to, app] : [to]) writeFileSync(join(x, mark), JSON.stringify({ id: next.id, done: true }), { flush: true });
  } catch (e) {
    for (const x of [to, app]) if (json(join(x, mark)).id === next.id) try { drop(x); } catch {}
    console.warn("place", e.code || e.message);
    write(base, { ...rest, ...(before && { home: before }), issue: e.code === "ENOSPC" ? "Ổ đĩa mới không đủ chỗ. Hub vẫn dùng chỗ cũ, không mất gì." : "Chưa chuyển được dữ liệu. Hub vẫn dùng chỗ cũ, không mất gì. Đóng ứng dụng đang giữ tệp của Hub rồi thử lại." });
    return false;
  }
  write(base, { home: to, ...(next.program && { program: app }), old: [...(rest.old || []), { home: from }, ...(next.program ? [{ program: next.program }] : [])], fresh: true, at: Date.now() });
  step("switched");
  return true;
}

// ---- The names from before
//
// The data keeps its place and only gets its new names, so nothing is copied.
// The program cannot rename the folder it runs from: that one is copied, and the
// new one takes the old one away. Asked for by a Hub that has proved to work,
// because the version before it does not know these names.

const many = 3;
export function untidy(base) {
  const { home, program: app, tidy: t } = placeOf(base);
  if (!home || !existsSync(join(home, mark)) || (t?.tries || 0) >= many) return false;
  return basename(home) === was[data] || basename(app || "") === was[program] || existsSync(join(home, was[meaning])) ||
    entries(home).some((e) => e.isDirectory() && [memory, accounts, work, temp].some((n) => existsSync(join(home, e.name, was[n]))));
}
export function askTidy(base) {
  const now = placeOf(base);
  write(base, { ...now, tidy: { ...now.tidy, ask: true } });
}
// A virus scanner, or a program that is still closing, may hold it for a moment.
function rename(from, to) {
  if (!existsSync(from) || existsSync(to)) return false;
  for (let i = 0; ; i++)
    try {
      renameSync(from, to);
      return true;
    } catch (e) {
      if (!["EPERM", "EBUSY", "EACCES"].includes(e.code) || i > 20) throw e;
      pause();
    }
}
// While the Hub starts and before it opens anything. `true`: some names are new.
export function tidy(base, step = () => {}) {
  let now = placeOf(base);
  if (!now.tidy?.ask) return false;
  const save = (more) => write(base, (now = { ...now, ...more }));
  save({ tidy: { tries: (now.tidy.tries || 0) + 1 } });
  let some = false;
  // What fails keeps its old name and works on under it.
  const each = (job) => {
    try {
      if (job()) some = true;
    } catch (e) {
      console.warn("tidy", e.code || e.message);
    }
  };
  for (const e of entries(now.home)) if (e.isDirectory())
    for (const n of [memory, accounts, work, temp]) each(() => rename(join(now.home, e.name, was[n]), join(now.home, e.name, n)));
  each(() => rename(join(now.home, was[meaning]), join(now.home, meaning)));
  step("inside");
  each(() => {
    const to = join(dirname(now.home), data);
    if (basename(now.home) !== was[data] || !rename(now.home, to)) return;
    step("renamed");
    save({ home: to });
    return true;
  });
  each(() => {
    const from = now.program, to = from && join(dirname(from), program), id = randomUUID();
    if (!from || basename(from) !== was[program] || !existsSync(join(from, "agent", "finora.mjs"))) return;
    if (existsSync(to)) {
      const m = json(join(to, mark));
      if (!m.id || m.done) throw Error("Taken");
      drop(to);
    }
    mkdirSync(to);
    writeFileSync(join(to, mark), JSON.stringify({ id }));
    try {
      copyTree(from, to, (path) => (path === mark ? undefined : path));
      step("copied");
      writeFileSync(join(to, mark), JSON.stringify({ id, done: true }), { flush: true });
    } catch (e) {
      drop(to);
      throw e;
    }
    save({ program: to, old: [...(now.old || []), { program: from, same: true }] });
    return true;
  });
  if (some) save({ fresh: true, projects: true });
  return some;
}

// An older Hub that is opened by mistake must not go on with the old data.
export function retire(base) {
  const { old = [] } = placeOf(base);
  for (const { home } of old) for (const n of home ? ["session.dpapi"] : []) try {
    if (existsSync(join(home, n))) renameSync(join(home, n), join(home, n + ".old"));
  } catch {}
}
// Said once. `fresh`: whoever has paths of the old place in mind should know.
// `projects`: the folder of the projects may come along now.
export function settled(base, what = "fresh") {
  const { [what]: said, ...rest } = placeOf(base);
  if (said) write(base, rest);
  return !!said;
}
// The old copies on this PC. `same`: the program under its old name, which goes
// without a question, since all of it is in the new folder.
export const oldOnes = (base, same = false) => (placeOf(base).old || []).filter((x) => !!x.same === same).map((x) => x.home || x.program).filter(existsSync);
export const describe = (base, root) => {
  const p = placeOf(base);
  return {
    folder: p.home ? dirname(p.home) : base, chosen: !!p.home, issue: p.issue || "", program: p.program || root,
    old: oldOnes(base),
  };
};
export const weighOld = (base) => oldOnes(base).reduce((n, x) => n + size(x, (path) => low(path) === low(join(base, card))), 0);
// The owner looked at the new place and wants the old copy gone.
export function dropOld(base, same = false) {
  const { old = [], home, ...rest } = placeOf(base);
  guard(home && existsSync(join(home, mark)), "Chưa thấy dữ liệu ở chỗ mới nên Hub giữ lại bản cũ.");
  const go = old.filter((x) => !!x.same === same), left = old.filter((x) => !go.includes(x));
  for (const x of go) {
    const path = x.home || x.program;
    guard(isAbsolute(path) && parse(path).root !== path && !within(home, path) && !within(path, home), "Hub giữ lại bản cũ.");
    // Of the first place only the small file stays that says where the Hub is.
    if (low(path) === low(base)) for (const e of entries(path)) e.name !== card && drop(join(path, e.name));
    else {
      drop(path);
      const up = dirname(path);
      if (basename(up) === title && existsSync(up) && !entries(up).length) rmSync(up, { recursive: true });
    }
  }
  write(base, { home, ...rest, ...(left.length && { old: left }) });
}
