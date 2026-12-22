import { stripTypeScriptTypes } from "node:module";
import { checkSize, textIssue } from "./files.mjs";
import { clean } from "../agent/log.mjs";
import { testPath } from "../agent/team-plan.mjs";

// The complete JSON object that starts at `from`, or null when it never ends.
// Models forget to escape a line break inside a string or leave a last comma.
function objectAt(text, from) {
  const out = [];
  let quoted = false, depth = 0;
  for (let i = from; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === "\\") out.push(c, text[++i] ?? "");
      else {
        out.push(c === "\n" ? "\\n" : c === "\r" ? "" : c === "\t" ? "\\t" : c);
        quoted = c !== '"';
      }
      continue;
    }
    if (c === "}" || c === "]") {
      while (/\s/.test(out.at(-1))) out.pop();
      if (out.at(-1) === ",") out.pop();
    }
    out.push(c);
    if (c === '"') quoted = true;
    else if (c === "{" || c === "[") depth++;
    else if ((c === "}" || c === "]") && !--depth) return { end: i + 1, json: out.join("") };
  }
  return null;
}
// Every JSON object in a reply that has one of the keys. Text around it does
// not matter. The error says what is wrong, so the AI can correct it.
export function readReplies(text, keys) {
  const found = [];
  let problem = "Không thấy JSON có " + keys.map((k) => '"' + k + '"').join(" hoặc ");
  for (let i = text.indexOf("{"), tries = 0; i >= 0 && tries < 200; tries++) {
    const v = objectAt(text, i);
    let next = i + 1;
    if (!v) problem = "JSON chưa đóng ngoặc, có thể bị cắt giữa chừng";
    else
      try {
        const value = JSON.parse(v.json);
        if (keys.some((k) => Object.hasOwn(value, k))) found.push(value);
        next = v.end;
      } catch (e) {
        const at = Number(e.message.match(/position (\d+)/)?.[1]);
        if (keys.some((k) => v.json.includes('"' + k + '"')))
          // Half a key is no longer recognised as one, so look before cutting.
          problem = "JSON sai cú pháp" + (at && clean(v.json) === v.json ? " gần đoạn: " + v.json.slice(Math.max(0, at - 40), at + 20) : "");
      }
    i = text.indexOf("{", next);
  }
  if (!found.length) throw Error(problem);
  return found;
}

const literal = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const lineAt = (text, at) => text.slice(0, at).split("\n").length;
// Where a snippet starts in the file. Windows and Unix line ends count as equal.
function places(text, snippet) {
  const find = new RegExp(snippet.split(/\r?\n/).map(literal).join("\\r?\\n"), "g"), at = [];
  for (let m; at.length < 9 && (m = find.exec(text)); find.lastIndex = m.index + 1) at.push({ from: m.index, to: m.index + m[0].length });
  return at;
}
// Shows the text that is really there, so the next try can copy it.
function nearest(text, snippet) {
  const squeeze = (s) => s.replace(/\s+/g, ""), lines = text.split(/\r?\n/);
  const wanted = snippet.split(/\r?\n/).map(squeeze).filter((l) => l.length > 3);
  const from = wanted.length ? lines.findIndex((l) => squeeze(l) === wanted[0]) : -1;
  if (from < 0) return "Đọc lại tệp rồi chép nguyên văn.";
  return "Từ dòng " + (from + 1) + " tệp đang là:\n" + lines.slice(from, from + Math.min(12, snippet.split("\n").length + 1)).join("\n");
}

// Puts literal replacements into the approved files, all of them or none. It
// never reads a shell command, a patch header or a link that a model supplied.
export function applyEdits(files, paths, edits) {
  const next = new Map(files.map((f) => [f.path, f.text])), problems = [];
  if (!Array.isArray(edits) || edits.length > 100) return { files, problems: ["edits phải là danh sách tối đa 100 thay đổi."] };
  for (const [i, edit] of edits.entries()) {
    const { before = "", after } = edit || {};
    const path = typeof edit?.path === "string" ? edit.path.trim().replaceAll("\\", "/").replace(/^(?:\/work\/|\.\/)+/, "") : "";
    const wrong = (text) => problems.push("edits[" + i + "] " + (path || "thiếu path") + ": " + text);
    if (typeof before !== "string" || typeof after !== "string") wrong("before và after phải là chuỗi.");
    else if (!paths.includes(path)) wrong("ngoài phạm vi được sửa. Chỉ sửa: " + paths.join(", ") + ".");
    else {
      const text = next.get(path);
      if (after.includes("[đã ẩn]") && !text?.includes("[đã ẩn]")) wrong('after có "[đã ẩn]". Đó là chỗ Hub che khi hiển thị, hãy ghi mã thật hoặc chừa đoạn đó ra.');
      else if (!text) {
        if (before.trim()) wrong("tệp chưa có nội dung. Để before trống và ghi toàn bộ nội dung trong after.");
        else next.set(path, after);
      } else if (!before) wrong("tệp đã có. before phải là đoạn cũ cần thay.");
      else {
        const at = places(text, before);
        if (!at.length) wrong("before không có trong tệp. " + nearest(text, before));
        else if (at.length > 1) wrong("before khớp nhiều chỗ, ở dòng " + at.map((p) => lineAt(text, p.from)).join(", ") + ". Trích thêm dòng xung quanh để chỉ còn một.");
        else {
          // Untouched lines stay byte for byte. New ones follow the file.
          const count = (end) => text.split(end).length - 1, own = after.replaceAll("\r\n", "\n");
          next.set(path, text.slice(0, at[0].from) + (count("\r\n") > count("\n") / 2 ? own.replaceAll("\n", "\r\n") : own) + text.slice(at[0].to));
        }
      }
    }
  }
  const changed = [...next].filter(([path, text]) => files.find((f) => f.path === path)?.text !== text);
  for (const [path, text] of problems.length ? [] : changed) {
    const why = text.trim() ? textIssue(text) : "Không được để trống cả tệp";
    if (why) problems.push(path + ": " + why + ". Dùng biến môi trường hoặc giá trị mẫu nếu đó là khóa.");
  }
  if (problems.length) return { files, problems };
  const list = [...next].map(([path, text]) => ({ path, text }));
  try {
    checkSize(list);
  } catch (e) {
    return { files, problems: [e.message] };
  }
  return { files: list, problems };
}

export const changedPaths = (before, after) =>
  after.filter((f) => !before.some((b) => b.path === f.path && b.text === f.text)).map((f) => f.path);

// Lines that stay, go and come. Very large changes count as one replaced block.
function lines(a, b) {
  let top = 0, end = 0;
  while (top < a.length && top < b.length && a[top] === b[top]) top++;
  while (end < a.length - top && end < b.length - top && a.at(-1 - end) === b.at(-1 - end)) end++;
  const x = a.slice(top, a.length - end), y = b.slice(top, b.length - end), w = y.length + 1, middle = [];
  let i = 0, k = 0;
  if (x.length * y.length <= 4000000) {
    const same = new Uint16Array((x.length + 1) * w);
    for (let r = x.length - 1; r >= 0; r--)
      for (let c = y.length - 1; c >= 0; c--)
        same[r * w + c] = x[r] === y[c] ? same[(r + 1) * w + c + 1] + 1 : Math.max(same[(r + 1) * w + c], same[r * w + c + 1]);
    while (i < x.length && k < y.length)
      if (x[i] === y[k]) (middle.push([" ", x[i]]), i++, k++);
      else if (same[(i + 1) * w + k] >= same[i * w + k + 1]) middle.push(["-", x[i++]]);
      else middle.push(["+", y[k++]]);
  }
  const keep = (l) => [" ", l];
  return [...a.slice(0, top).map(keep), ...middle, ...x.slice(i).map((l) => ["-", l]), ...y.slice(k).map((l) => ["+", l]), ...a.slice(a.length - end).map(keep)];
}
// One file as a unified difference. The number is the line in the new file.
export function diffFile(path, before, after) {
  const split = (t) => (t ? t.replace(/\r\n/g, "\n").replace(/\n$/, "").split("\n") : []);
  const all = lines(split(before), split(after)), out = ["=== " + path + (before === null ? " (tệp mới)" : "")];
  const near = all.map((_, i) => all.slice(Math.max(0, i - 3), i + 4).some(([m]) => m !== " "));
  let n = 0;
  for (const [i, [mark, text]] of all.entries()) {
    if (mark !== "-") n++;
    if (!near[i]) continue;
    if (i && !near[i - 1]) out.push("…");
    out.push((mark === "-" ? "" : String(n)).padStart(5) + " " + mark + " " + text);
  }
  if (out.length === 1) out.push("Chỉ đổi ký tự xuống dòng hoặc dòng trống cuối tệp.");
  return out.join("\n");
}
// Whole pieces up to a limit, never half of one. The rest is named.
function pack(pieces, limit) {
  const fit = [], rest = [];
  let size = 0;
  for (const { path, text } of pieces) {
    if (size + text.length > limit) rest.push(path);
    else {
      size += text.length;
      fit.push(text);
    }
  }
  if (rest.length) fit.push("Quá dài để chép vào đây, đọc trực tiếp trong thư mục hiện tại: " + rest.join(", "));
  return fit.join("\n\n");
}
export const diffAll = (before, after, limit = 80000) =>
  pack(changedPaths(before, after).map((path) => ({
    path, text: diffFile(path, before.find((f) => f.path === path)?.text ?? null, after.find((f) => f.path === path).text),
  })), limit);
export const sources = (files, limit = 60000) =>
  pack(files.map((f) => ({ path: f.path, text: "=== " + f.path + "\n" + f.text })), limit);

// A mistake that keeps a file from loading at all. Nothing is executed here.
function syntaxError(path, text) {
  try {
    // tsconfig.json and the like may hold comments.
    if (/\.json$/i.test(path) && !/(^|\/)[jt]sconfig[^/]*$/i.test(path)) JSON.parse(text);
    else if (/\.[cm]?[jt]s$/i.test(path)) stripTypeScriptTypes(text);
  } catch (e) {
    // Enums only trouble this check, and a script may return at its top level.
    if (e.code && (e.code !== "ERR_INVALID_TYPESCRIPT_SYNTAX" || /^Return statement/.test(e.message))) return null;
    return { file: path, line: Number(e.stack.match(/^:(\d+)/)?.[1]) || undefined, name: "Sai cú pháp", error: e.message.split("\n")[0] };
  }
  return null;
}
// Some projects write JSX in .js files, which the check cannot read.
const jsx = (f) => /\.js$/i.test(f.path) && /<\/|\/>/.test(f.text) && !!syntaxError(f.path, f.text);
export const syntaxErrors = (before, after) =>
  changedPaths(before, after).flatMap((path) => {
    const old = before.find((f) => f.path === path), own = after.find((f) => f.path === path), error = syntaxError(path, own.text);
    return error && !(old && syntaxError(path, old.text)) && !(jsx(own) && before.some(jsx)) ? [error] : [];
  });

const group = (tests) => Map.groupBy(tests, (t) => t.file + "\n" + t.name);
const having = (tests, ...states) => (tests || []).filter((t) => states.includes(t.state));
// What the change did to the tests: `problems` must be repaired, `known` tests
// failed before as well, `dropped` ones no longer run in files the owner opened. `list`
// is where a result keeps every test as {file, line, name, state}.
export function judge(was, now, { list, paths = [], added = [] }) {
  const before = was[list], after = now[list], details = now.report?.failures || [], passed = now.report?.passed || 0;
  if (!before || !after) {
    // A run without its list was cut off. That says nothing about the draft, and
    // after such a run of the untouched copy the draft has to pass every test.
    const fine = after && now.ok && now.report.complete;
    const whole = { file: "", name: "Bộ kiểm thử", error: (after ? "Không so được với bản gốc nên mọi bài phải đạt. " : "Chưa chạy hết. ") + "Phần cuối báo cáo:\n" + now.text.slice(-1500) };
    return { problems: fine ? [] : details.length ? details : [whole], known: 0, passed: Math.max(0, passed), dropped: [] };
  }
  const old = group(before), own = group(after), problems = [], dropped = [];
  let known = 0;
  for (const [key, tests] of own) {
    // One that only holds broken tests comes without an error of its own.
    const failed = having(tests, "fail").filter((t) => t.error !== undefined), more = Math.max(0, failed.length - having(old.get(key), "fail").length);
    known += failed.length - more;
    for (const t of failed.slice(0, more))
      problems.push(details.find((d) => d.file === t.file && d.name === t.name && d.line === t.line) || { file: t.file, line: t.line, name: t.name, error: t.error });
  }
  const broken = new Set(problems.map((p) => p.file));
  for (const [key, tests] of old) {
    const left = own.get(key), [t] = having(tests, "pass");
    if (!t || having(tests, "pass").length <= having(left, "pass", "fail").length) continue;
    // The owner approved changes to this file by name, so its tests may go.
    if (paths.includes(t.file)) dropped.push(t);
    else if (!broken.has(t.file)) problems.push({ file: t.file, line: t.line, name: t.name, error: left ? "Trước có chạy, giờ bị bỏ qua." : "Trước có chạy, giờ không còn." });
  }
  // Node counts a file without a test as one that passed. A helper in test/ may be
  // that, and a plain script where the project tests that way.
  const plain = (t) => t.name === t.file && testPath(t.file.split("/").at(-1)), scripts = having(before, "pass").some(plain);
  for (const path of added)
    if (!broken.has(path) && !after.some((t) => t.file === path && t.state !== "skip" && (scripts || !plain(t))))
      problems.push({ file: path, name: "Tệp kiểm thử mới", error: "Không có bài nào trong tệp này chạy." });
  return { problems, known, passed, dropped };
}
