// Where Hub Windows keeps what it has: on drive C at first, or in one folder that
// the owner chose, with names a person can read:
//
//   Hub Windows/
//     Chương trình/                        the program
//     Dữ liệu/<email>/Tài khoản AI/        a folder for each AI account
//                     Dự án/               copies, drafts, results, ways back
//                     Bộ nhớ/              the shared memory and its daily copies
//                     Tạm/                 may go whenever no AI works
//
// The move is made while the Hub starts, so nothing is open. Everything is copied
// and read back first. Only then one small file says where the Hub is from now
// on. When the power goes before that, the old folder still holds all of it.
import { createHash, randomUUID } from "node:crypto";
import { closeSync, existsSync, fsyncSync, lstatSync, mkdirSync, openSync, readFileSync, readdirSync, realpathSync, renameSync, rmSync, statfsSync, writeFileSync } from "node:fs";
import { basename, dirname, isAbsolute, join, parse, resolve, sep } from "node:path";
import { guard } from "../server/files.mjs";

const memory = "Bộ nhớ", accounts = "Tài khoản AI", work = "Dự án", temp = "Tạm", data = "Dữ liệu", meaning = "Tìm theo ý nghĩa";
export const title = "Hub Windows", program = "Chương trình";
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
const plain = (name) => name.normalize("NFC").replace(/[<>:"/\\|?*\x00-\x1f]/g, "-").replace(/^[\s.]+|[\s.]+$/g, "").slice(0, 48).trim() || "Tài khoản";

// ---- The folders of one person

// `dir`: where the memory is. Beside it, or in it as it was at first, all else.
export function placesOf(dir) {
  const apart = basename(dir) === memory, ai = apart ? join(dir, "..", work) : join(dir, "ai");
  return { ai, accounts: apart ? join(dir, "..", accounts) : ai, temp: apart ? join(dir, "..", temp) : ai, apart };
}
export function memoryOf(home, id, email) {
  const old = join(home, id);
  return existsSync(old) || !json(join(home, mark)).id ? old : join(home, plain(email), memory);
}
const makers = { codex: "Codex", claudecode: "Claude", antigravity: "Antigravity", gemini: "Gemini" };
export const accountName = (p) => plain((makers[p.agent] || "AI") + " - " + p.name);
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
    if (!name || name === want || name.replace(/ \(\d+\)$/, "") === want || existsSync(join(this.dir, want))) return false;
    try {
      renameSync(join(this.dir, name), join(this.dir, want));
    } catch {
      return false; // A program still has it open. The next start tries again.
    }
    this.known.set(p.id, want);
    return true;
  }
  forget(id) {
    this.known.delete(id);
  }
}

// ---- The place on this PC

// `base` never moves: the one spot that every Hub on this PC knows.
export const placeOf = (base) => json(join(base, card));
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
  guard(!taken.some((x) => x && (within(to, x) || within(x, to))), "Thư mục này nằm trong một dự án hoặc thư mục đồng bộ. Chọn nơi khác.");
  guard(!entries(to).length || leftOver(to), "Trong đó đã có thư mục “" + title + "” chứa tệp khác. Chọn nơi khác.");
  const need = size(home) + (root ? size(root) : 0);
  guard(free(at) > need * 1.05 + 200e6, "Ổ đĩa này không đủ chỗ. Hub cần " + Math.ceil((need * 1.05 + 200e6) / 1e8) / 10 + " GB trống.");
  const { issue, ...rest } = now;
  write(base, { ...rest, next: { id: randomUUID(), to, people, names, ...(packed && root && { program: root }) } });
  return { to, need };
}
// Half a copy of ours, from a time when the power went.
const leftOver = (to, id) => entries(to).every((e) => {
  const m = json(join(to, e.name, mark));
  return [data, program].includes(e.name) && m.id && (!m.done || m.id === id);
});

const hash = (b) => createHash("sha256").update(b).digest("hex");
const stop = (e) => {
  throw e;
};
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
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 250);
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
    const own = plain(people[first]);
    if (second !== "ai") return [own, memory, second, third, ...rest].filter(Boolean).join(sep);
    if (!third) return own + sep + work;
    if (brief.test(third)) return;
    return names[third] ? more(own, accounts, plain(names[third])) : more(own, work, third);
  };
}
// The names of a place that was chosen before.
const again = (path) => {
  const [first, second, third] = path.split(sep);
  return [card, mark, "update"].includes(first) || (third && second === temp) ? undefined : path;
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
    for (const old of [to, app]) drop(old);
    mkdirSync(to, { recursive: true });
    // Other drives let everybody read. Closed before any sign-in lies there.
    lock(to);
    writeFileSync(join(to, mark), JSON.stringify({ id: next.id }));
    step("copy");
    // One that moves a second time has these names already.
    copyTree(from, to, before ? again : renamer(next));
    if (!before) for (const [id, name] of Object.entries(next.names)) {
      const dir = entries(to).map((e) => join(to, e.name, accounts, plain(name))).find(existsSync);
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
// An older Hub that is opened by mistake must not go on with the old data.
export function retire(base) {
  const { old = [] } = placeOf(base);
  for (const { home } of old) for (const n of home ? ["session.dpapi"] : []) try {
    if (existsSync(join(home, n))) renameSync(join(home, n), join(home, n + ".old"));
  } catch {}
}
// Said once, to whoever has paths of the old place in mind.
export function settled(base) {
  const { fresh, ...rest } = placeOf(base);
  if (fresh) write(base, rest);
  return !!fresh;
}
export const describe = (base, root) => {
  const p = placeOf(base);
  return {
    folder: p.home ? dirname(p.home) : base, chosen: !!p.home, issue: p.issue || "", program: p.program || root,
    old: (p.old || []).map((x) => x.home || x.program).filter(existsSync),
  };
};
export const weighOld = (base) => (placeOf(base).old || []).reduce((n, x) => n + size(x.home || x.program, (path) => low(path) === low(join(base, card))), 0);
// The owner looked at the new place and wants the old copy gone.
export function dropOld(base) {
  const { old = [], home, ...rest } = placeOf(base);
  guard(home && existsSync(join(home, mark)), "Chưa thấy dữ liệu ở chỗ mới nên Hub giữ lại bản cũ.");
  for (const x of old) {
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
  write(base, { home, ...rest });
}
