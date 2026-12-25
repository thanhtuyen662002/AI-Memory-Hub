import { createHash, randomUUID } from "node:crypto";
import { join, dirname, resolve, relative, sep } from "node:path";
import {
  readFileSync,
  lstatSync,
  readdirSync,
  realpathSync,
  mkdirSync,
  writeFileSync,
  renameSync,
  existsSync,
  unlinkSync,
  rmSync,
} from "node:fs";
import { secretsIn } from "../agent/secrets.mjs";
export const digest = (x) => createHash("sha256").update(x).digest("hex");
export const guard = (ok, msg = "Yêu cầu không hợp lệ.") => {
  if (!ok) throw Error(msg);
};
export const cap = 3000000;
const most = 600, large = 400000, listed = 200, walk = 12000;
const tooLarge = "Lớn hơn 400 KB";
const made = /^(?:node_modules|dist|build|target|out|coverage|vendor|bin|obj|__pycache__)$/i;
const foreign = "Không phải tệp mã hoặc văn bản";
const device = /^(?:aux|prn|con|nul|(?:lpt|com)[0-9])(?:\.|$)/i;
// Data files with such a name usually hold keys. In program code the name says
// nothing, there only the content counts.
const vault =
  /^\.?(?:id_(?:rsa|dsa|ecdsa|ed25519)|auth|key|credentials?|secrets?|passwords?|access|tokens?|service[-_]?account)(?:[-_.]|$)/i;
const code =
  /\.(?:[cm]?[jt]sx?|css|scss|sass|less|html?|vue|svelte|astro|py|go|rs|php|java|cs|cpp|c|h|hpp|kt|dart|rb|swift|lua|r|vb|aspx|ascx|master|cshtml|vbhtml|razor|xaml|pas|gd|resx)$/i;
const readable =
  /(\.(tsx?|jsx?|mjs|cjs|css|scss|sass|less|html?|mdx?|txt|json|vue|svelte|py|go|rs|php|java|cs|cpp|c|h|hpp|kt|dart|sql|graphql|rb|sh|ps1|toml|ya?ml|xml|swift|lua|r|gradle|ino|prisma|astro|lock|svg|sln|csproj)|(?:^|\/)(?:go\.(?:mod|sum)|Dockerfile(?:\.[^/]+)?|Makefile))$/i;

const store = /^(?:secret|credential)s?$/i;
// A config file such as .eslintrc.json belongs to the project, .env and .mcp.json do not.
const hidden = (name, file) =>
  name.startsWith(".") && !(file && readable.test(name) && !/^\.(?:env|mcp)(?:[-_.]|$)/i.test(name));
// Left out everywhere without counting as a problem.
const quiet = (name, file) => hidden(name, file) || made.test(name) || store.test(name) || device.test(name);

function nameIssue(name, file) {
  if (!name || name.length > 150 || device.test(name) || /[ .]$|^\s|[<>:"\\|?*\x00-\x1f~]/.test(name))
    return "Tên không dùng được trên Windows";
  if (hidden(name, file)) return "Tệp hoặc thư mục ẩn";
  if (made.test(name)) return "Thư mục tạo tự động";
  if (store.test(name) || (file && vault.test(name) && !code.test(name)))
    return "Tên thường dùng cho nơi cất khóa";
  return "";
}
// Why a path or a text stays out of a project, in the owner's words. Empty: it may go in.
export function pathIssue(path, local = false) {
  if (typeof path !== "string" || !path) return "Thiếu tên tệp";
  const parts = path.split("/");
  if (path.length > 240 || parts.length > 16) return "Đường dẫn quá dài";
  for (const [i, name] of parts.entries()) {
    const why = nameIssue(name, i === parts.length - 1);
    if (why) return why;
  }
  return local === true || readable.test(path) ? "" : foreign;
}
export const validPath = (path) => !pathIssue(path);

// Stricter than a chat: words after "password:" and a long token without digits
// may be real ones here, unless they are a sentence of the page ("Password is
// required") or a condition chooses between two labels.
const said = "a|an|and|are|be|characters?|empty|enter|for|incorrect|invalid|is|match|must|needed|new|no|not|of|or|passwords?|please|repeat|required|the|to|too|wrong|your";
const phrase = RegExp("(?:passw(?:or)?d|secret|api[_-]?key|access[_-]?token)[\"']?\\s*[:=]\\s*([\"'])(?![<>]=?\\s?\\d+\\.\\d)(?:(?=[^\"'\\n]* )(?![^\"'\\n]*\\b(?:" + said + ")\\b)[\\x20-\\x7e]{8,}?|[A-Za-z\\d+/=-]{16,})\\1", "gi");
const choice = /\s\?\s*["'`][^"'`\n]{0,80}$/;
export function textIssue(text, limit = large) {
  if (typeof text !== "string" || text.includes("\u0000") || text.includes("\uFFFD"))
    return "Không phải văn bản UTF-8";
  if (Buffer.byteLength(text) > limit) return tooLarge;
  const at = secretsIn(text)[0]?.[0] ??
    [...text.matchAll(phrase)].find((m) => !choice.test(text.slice(Math.max(0, m.index - 100), m.index)))?.index;
  return at === undefined ? "" : "Có khóa hoặc mật khẩu ở dòng " + text.slice(0, at).split("\n").length;
}
export const checkText = (text) => !textIssue(text);
// The size of a whole project. Its files were checked when they came in.
export function checkSize(files) {
  guard(files.length <= most, "Tối đa 600 tệp.");
  guard(
    files.reduce((n, f) => n + Buffer.byteLength(f.text), 0) <= cap &&
      Buffer.byteLength(JSON.stringify(files)) < 5000000,
    "Vượt 3 MB. Hãy chọn ít tệp hơn.",
  );
  return files;
}
const issue = (f) => pathIssue(f?.path) || textIssue(f.text);
export function checkFiles(files) {
  guard(Array.isArray(files) && files.length <= most, "Tối đa 600 tệp.");
  const seen = new Set();
  for (const f of files) {
    const why = issue(f);
    guard(!why, "Không nhận tệp " + String(f?.path ?? "").slice(0, 240) + ". " + why + ".");
    guard(!seen.has(f.path.toLowerCase()), "Có hai tệp cùng tên " + f.path + ". Tên chỉ khác chữ hoa cũng là trùng.");
    seen.add(f.path.toLowerCase());
  }
  return checkSize(files);
}
// What the AIs may see of a stored project. The check can be stricter than on
// the day a file came in, and one such file must not stop every run.
export function visible(files) {
  const withheld = [];
  const seen = files.filter((f) => {
    const why = reason(f);
    if (why) withheld.push({ path: f.path, why });
    return !why;
  });
  return { files: seen, withheld };
}
// A project is looked at every few seconds, so each text is searched for keys only once.
const looked = new Map();
function reason(f) {
  const key = digest(f.path + "\n" + f.text);
  if (!looked.has(key)) {
    if (looked.size > 12000) looked.clear();
    looked.set(key, issue(f));
  }
  return looked.get(key);
}
// The root is a real folder and no part below it is a link, so the answer is the real place.
export function location(root, path, create = false, local = false) {
  guard(!pathIssue(path,local), "Đường dẫn không được cấp quyền.");
  guard(
    realpathSync(root) === resolve(root) && lstatSync(root).isDirectory(),
    "Cần cấp lại thư mục gốc.",
  );
  let here = root;
  const parts = path.split("/");
  for (const [i, s] of parts.entries()) {
    here = join(here, s);
    let st;
    try {
      st = lstatSync(here);
    } catch (e) {
      if (e.code !== "ENOENT") throw e;
      if (!create || i === parts.length - 1) continue;
      mkdirSync(here);
      st = lstatSync(here);
    }
    guard(
      !st.isSymbolicLink() &&
        (i === parts.length - 1
          ? st.isFile() && st.nlink === 1
          : st.isDirectory()),
      "Tệp hoặc thư mục liên kết không được phép.",
    );
  }
  return here;
}
// Reads a folder. `withheld` names what stays out and why, problems first:
// every list ends somewhere, and a hundred pictures must not hide one of them.
// `skipped` counts only files that someone would expect to be included. `cut`:
// there is so much in it that the rest was not even looked at.
export function scan(root) {
  const files = [],
    times = new Map(),
    withheld = [],
    pictures = [],
    usual = [];
  let skipped = 0,
    bytes = 0,
    walked = 0,
    clipped = false;
  const leave = (list, path, why) => {
    if (list.length < listed) list.push({ path, why });
  };
  guard(
    realpathSync(root) === resolve(root) && lstatSync(root).isDirectory(),
    "Cần cấp lại thư mục.",
  );
  function visit(dir, depth) {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      if (++walked > walk || (clipped && withheld.length >= listed)) {
        clipped = true;
        return;
      }
      const p = join(dir, e.name);
      const path = relative(root, p).split(sep).join("/");
      if (e.isSymbolicLink() || quiet(e.name, e.isFile())) {
        // The second one holds what the Hub itself wrote for the AIs on a PC.
        if (e.name !== ".git" && path !== ".hub")
          leave(usual, path + (e.isDirectory() ? "/" : ""), e.isSymbolicLink() ? "Liên kết tới nơi khác" : nameIssue(e.name, e.isFile()));
        continue;
      }
      try {
        // Links were left out above, so one look at each entry is enough.
        if (e.isDirectory() && depth < 15) {
          visit(p, depth + 1);
          continue;
        }
        const st = lstatSync(p);
        let why = pathIssue(path) || (st.isFile() && st.nlink === 1 ? st.size > large && tooLarge : "Không đọc được");
        if (!why && (files.length >= most || bytes + st.size > cap)) {
          clipped = true;
          leave(withheld, path, files.length >= most ? "Dự án đã đủ 600 tệp" : "Dự án đã đủ 3 MB");
          continue;
        }
        const text = why ? "" : readFileSync(p, "utf8");
        why ||= reason({ path, text });
        if (why) {
          skipped++;
          leave(why === foreign ? pictures : withheld, path, why);
          continue;
        }
        bytes += Buffer.byteLength(text);
        files.push({ path, text });
        times.set(path, st.mtimeMs);
      } catch {
        skipped++;
        leave(withheld, path, "Không đọc được");
      }
    }
  }
  visit(root, 0);
  return { files, times, skipped, clipped, cut: walked > walk, withheld: [...withheld, ...pictures, ...usual].slice(0, listed) };
}
export const summary = (files) =>
  files.map((f) => ({
    path: f.path,
    bytes: Buffer.byteLength(f.text),
    hash: digest(f.text),
  }));
export const revision = (files) =>
  digest(
    JSON.stringify(
      summary(files).sort((a, b) =>
        a.path < b.path ? -1 : a.path > b.path ? 1 : 0,
      ),
    ),
  );
// A work folder that is done with. Windows keeps it for a moment after the
// program in it has ended. What stays goes when the service starts again.
const waiting = new Map();
export function discard(folder, tries = 20) {
  clearTimeout(waiting.get(folder));
  waiting.delete(folder);
  try {
    rmSync(folder, { recursive: true, force: true });
  } catch {
    if (tries) waiting.set(folder, setTimeout(discard, 250, folder, tries - 1).unref());
  }
}
// Takes the name of a folder that was done with, for a new one. False while a
// program still holds the old one.
export function claim(folder) {
  discard(folder, 0);
  return !existsSync(folder);
}
// Fills a new folder that nobody else writes to, so one look at each directory
// is enough. Returns what stays out.
export function materialize(root, files, local = false) {
  const { files: seen, withheld } = local === true ? {files,withheld:[]} : visible(files),
    checked = new Set();
  for (const f of seen) {
    if(local===true)guard(!pathIssue(f.path,true) && !textIssue(f.text,Infinity),"Tệp không hợp lệ trong bản sao.");
    const dir = dirname(f.path);
    writeFileSync(checked.has(dir) ? join(root, f.path) : location(root, f.path, true,local), f.text, {
      flag: "wx",
      mode: 0o600,
    });
    checked.add(dir);
  }
  return withheld;
}
// The same for a large project on this PC, without holding up the Hub.
export async function fill(root, files, local = false) {
  if (local !== true) return materialize(root, files, local);
  for (let i = 0; i < files.length; i += 100) {
    materialize(root, files.slice(i, i + 100), true);
    await new Promise(setImmediate);
  }
  return [];
}
export function applyFiles(root, files, expected, backup) {
  checkFiles(files);
  const verify = (f) => {
    const p = location(root, f.path);
    const old = existsSync(p) ? readFileSync(p) : null;
    guard(
      (old ? digest(old) : null) === expected.get(f.path),
      "Tệp đã thay đổi, hãy so sánh lại · " + f.path,
    );
    return { p, old };
  };
  const old = files.map((f) => {
    const r = verify(f);
    return { path: f.path, text: r.old?.toString("utf8") ?? null };
  });
  backup(old);
  const done = [];
  for (const f of files) {
    try {
      const p = location(root, f.path, true),
        tmp = join(dirname(p), "." + randomUUID() + ".tmp");
      writeFileSync(tmp, f.text, { flag: "wx", mode: 0o600 });
      try {
        verify(f);
        renameSync(tmp, p);
      } finally {
        if (existsSync(tmp)) unlinkSync(tmp);
      }
      done.push(f.path);
    } catch {
      throw Error(
        "Đã áp dụng " +
          done.length +
          " tệp. Bị chặn tại " +
          f.path +
          ". Kiểm tra lại thay đổi.",
      );
    }
  }
  return done;
}
