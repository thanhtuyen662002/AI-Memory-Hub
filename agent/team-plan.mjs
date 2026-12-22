import { isBuiltin } from "node:module";
import { posix } from "node:path";
import { digest, guard, pathIssue } from "../server/files.mjs";
import { clean } from "./log.mjs";
import { choices, suggested } from "./models.mjs";

const PARTS = 4, FILES = 20, TASK = 16000, TURNS = 16;
const list = (x) => (Array.isArray(x) ? x : []);
const same = (a, b) => a.toLowerCase() === b.toLowerCase();
const lower = (s) => s[0].toLowerCase() + s.slice(1);
const isPackage = (path) => /(^|\/)package\.json$/i.test(path);
const isLock = (path) => /(^|\/)(?:package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.ya?ml)$/i.test(path);
const isProse = (path) => /\.(?:mdx?|txt|svg)$/i.test(path);
// What `node --test` picks up by itself.
export const runsAsTest = (path) =>
  /(?:^|\/)(?:[^/]*[._-]test|test-[^/]*|test)\.[cm]?[jt]s$|(?:^|\/)test\/.*\.[cm]?[jt]s$/.test(path);
// An invisible character could make a path look like another one on the card.
const invisible = /[\p{Cf}\p{Cc}]/u;

// An agent sees the project in /work and may write a path in its own way.
export const tidy = (path) =>
  typeof path === "string" ? path.trim().replaceAll("\\", "/").replace(/^\/work\//, "").replace(/^(?:\.\/)+/, "") : path;
// Why this file cannot be part of an edit. `taken` holds the paths already given out.
function scopeIssue(path, files, withheld, taken) {
  if (typeof path !== "string" || !path) return "thiếu tên tệp";
  if (path.endsWith("/") || files.some((f) => f.path.toLowerCase().startsWith(path.toLowerCase() + "/")))
    return "là thư mục, hãy ghi từng tệp";
  if (/^(?:\/|[a-z]:)|(?:^|\/)\.\.(?:\/|$)/i.test(path)) return "nằm ngoài thư mục dự án";
  const hidden = withheld.find((w) => same(w.path, path));
  if (hidden) return "có trong dự án nhưng AI không được xem (" + lower(hidden.why) + ")";
  const why = pathIssue(path);
  if (why) return lower(why);
  if (invisible.test(path)) return "tên có ký tự không nhìn thấy";
  if (isLock(path)) return "do trình cài gói tự tạo, không sửa ở đây";
  const other = files.find((f) => same(f.path, path) && f.path !== path);
  if (other) return "sai chữ hoa hoặc chữ thường, tệp có sẵn tên là " + other.path;
  if ([...files.map((f) => f.path), ...taken].some((p) => path.toLowerCase().startsWith(p.toLowerCase() + "/")))
    return "nằm trong một tệp, không phải thư mục";
  if (taken.some((p) => same(p, path))) return "đã giao cho một phần khác. Mỗi tệp chỉ một người sửa";
  return "";
}

// npm packages never come along, and a withheld file is missing too. A test
// that imports either at the top cannot even start on the VPS.
function missing(tests, files) {
  const texts = new Map(files.map((f) => [f.path, f.text])), found = new Map();
  const own = (() => {
    try {
      return JSON.parse(texts.get("package.json")).name;
    } catch {}
  })();
  const look = (path) => {
    if (found.has(path)) return found.get(path);
    found.set(path, "");
    const imports = texts.get(path).matchAll(
      /^[ \t]*(?:import|export)\s+(?!type\b)(?:[^'";]*?\bfrom\s*)?['"]([^'"\n]+)['"]|^(?:const|let|var)\s[^=;]*=\s*require\(\s*['"]([^'"\n]+)['"]\s*\)/gm,
    );
    for (const [, a, b] of imports) {
      const name = a ?? b;
      let lack = "";
      if (/^\.{1,2}\//.test(name)) {
        const to = posix.join(posix.dirname(path), name);
        const at = [to, ...(b ? [to + ".js", to + ".cjs", to + ".json", to + "/index.js"] : [])].find((p) => texts.has(p));
        lack = at ? (/\.[cm]?[jt]s$/.test(at) ? look(at) : "") : to;
      } else if (!isBuiltin(name) && !/^[#/]|:/.test(name) && name.split("/")[0] !== own) lack = "gói " + name.split("/").slice(0, name[0] === "@" ? 2 : 1).join("/");
      if (lack) {
        found.set(path, lack);
        return lack;
      }
    }
    return "";
  };
  const lacks = tests.map(look);
  return lacks.every(Boolean) ? [...new Set(lacks)].slice(0, 3).join(", ") : "";
}

// What the owner has to know before the approval, taken from the project itself.
function facts(paths, files) {
  const tests = [...new Set([...files.map((f) => f.path), ...paths])].filter(runsAsTest);
  const added = paths.filter((p) => !files.some((f) => f.path === p));
  const lack = added.some(runsAsTest) ? "" : missing(tests, files);
  const untested = paths.every(isProse) ? "Chỉ sửa tài liệu"
    : !tests.length ? "Dự án chưa có bài kiểm thử Node"
    : lack && "Bài kiểm thử cần " + lack + " nhưng VPS không có";
  return {
    paths, added,
    unlocked: paths.filter((p) => !added.includes(p) && (testPath(p) || isPackage(p))),
    ...(untested && { untested }),
    tests,
  };
}

// What must stay as it was between the plan and the build: files in scope,
// the tests that judge them, and package.json.
export function planHashes(paths, files) {
  const watched = files.filter((f) => paths.includes(f.path) || testPath(f.path) || isPackage(f.path));
  return Object.fromEntries([
    ...paths.filter((p) => !files.some((f) => f.path === p)).map((p) => [p, null]),
    ...watched.map((f) => [f.path, digest(f.text)]),
  ]);
}
export function stalePaths(plan, files) {
  const now = planHashes(plan.paths, files);
  return [...new Set([...Object.keys(plan.hashes), ...Object.keys(now)])]
    .filter((p) => (plan.hashes[p] ?? null) !== (now[p] ?? null));
}

// Turns the lead's proposal into a plan the owner can approve. `who` finds a
// profile by the name the lead used, `accounts` are all profiles that can work
// now. An error lists everything to correct, so one more turn is enough.
export function editPlan(raw, { who, accounts, files, withheld = [], limit = 0, auto = true }) {
  const codex = accounts.filter((p) => p.agent === "codex");
  guard(codex.length, "Chưa có tài khoản Codex nào sửa được tệp lúc này. Đừng gửi edit nữa. Trả lời người dùng: nêu thay đổi cần làm và nhắc thêm hoặc đăng nhập lại tài khoản Codex trong Cài đặt.");
  const problems = [], paths = [], work = list(raw?.work);
  const wrong = (at, text) => problems.push(at + ": " + text + ".");
  const say = (value, at, most) => {
    const text = typeof value === "string" ? value.trim() : "";
    if (!text) wrong(at, "chưa có nội dung");
    else if (text.length > most) wrong(at, "dài " + text.length + " ký tự, tối đa " + most);
    return clean(text);
  };
  const summary = say(raw?.summary, "summary", 4000);
  if (!work.length || work.length > PARTS) wrong("work", "cần từ 1 đến " + PARTS + " phần");
  const parts = work.slice(0, PARTS).map((w, i) => {
    const at = "work[" + i + "]", p = who(w?.member);
    if (p?.agent !== "codex")
      wrong(at + ".member", JSON.stringify(w?.member ?? "") + " không phải tài khoản Codex. Chọn trong: " + codex.map((c) => "@" + c.tag).join(", "));
    const task = say(w?.task, at + ".task", TASK), own = [...new Set(list(w?.paths).map(tidy))];
    if (!own.length) wrong(at + ".paths", "ghi rõ các tệp sẽ sửa hoặc tạo");
    for (const path of own) {
      const why = scopeIssue(path, files, withheld, paths);
      if (why) wrong(at + ".paths", JSON.stringify(path) + " " + why);
      else paths.push(path);
    }
    return p && { ...seat(p, w, task, auto), paths: own };
  });
  if (paths.length > FILES) wrong("work", "có " + paths.length + " tệp, tối đa " + FILES + " tệp mỗi lần. Hãy chia việc và làm phần đầu trước");
  const writers = new Set(parts.map((p) => p?.profileId)), reviewers = [];
  for (const [i, r] of list(raw?.reviews).entries()) {
    const at = "reviews[" + i + "]", p = who(r?.member);
    if (!p) wrong(at + ".member", JSON.stringify(r?.member ?? "") + " không có trong danh sách. Chọn trong: " + accounts.map((c) => "@" + c.tag).join(", "));
    // Nobody checks their own work, and one look per person is enough.
    else if (!writers.has(p.id) && !reviewers.some((x) => x.profileId === p.id) && reviewers.length < PARTS)
      reviewers.push(seat(p, r, r.task ? say(r.task, at + ".task", TASK) : check, auto));
  }
  guard(!problems.length, "Kế hoạch sửa tệp chưa dùng được. Sửa các điểm sau rồi gửi lại đủ khối edit:\n" + problems.map((p, i) => i + 1 + ". " + p).join("\n"));
  if (!reviewers.length) reviewers.push(reviewer(parts, accounts, auto));
  return {
    summary, parts, reviewers,
    ...(reviewers.every((r) => writers.has(r.profileId)) && { same: true }),
    // The owner chose to keep the saved models and levels.
    ...(!auto && { fixed: true }),
    ...facts(paths, files),
    // Room for one correction and one more round after a test or a review says no.
    turns: Math.min(TURNS, Math.max(limit, parts.length + 2 * reviewers.length + 2)),
    hashes: planHashes(paths, files),
  };
}
// An approved plan comes back from the conversation it was stored in. It has to
// pass the same rules again, and say about the files what the owner has read.
export function approvedPlan(plan, { accounts, files, withheld = [] }) {
  const parts = list(plan?.parts), reviewers = list(plan?.reviewers), paths = [];
  const invalid = "Kế hoạch không hợp lệ. Hãy lập lại.";
  guard(Object(plan?.hashes) === plan?.hashes && Array.isArray(plan.paths), invalid);
  const stale = stalePaths(plan, files);
  if (stale.length) throw Object.assign(Error("Tệp đã đổi từ khi lập kế hoạch: " + stale.join(", ")), { stale });
  const text = (x) => typeof x === "string" && x.trim() && x.length <= TASK;
  guard(text(plan.summary) && parts.length && parts.length <= PARTS && reviewers.length && reviewers.length <= PARTS, invalid);
  for (const p of [...parts, ...reviewers]) {
    guard(text(p?.task), invalid);
    const now = accounts.find((x) => x.id === p.profileId && x.agent === p.agent);
    if (!now) throw Object.assign(Error("Tài khoản " + clean(String(p.alias || "")) + " không còn dùng được. Hãy lập lại kế hoạch."), { account: p.profileId });
  }
  for (const p of parts) {
    guard(p.agent === "codex" && list(p.paths).length, invalid);
    for (const path of p.paths) {
      guard(!scopeIssue(path, files, withheld, paths), invalid);
      paths.push(path);
    }
  }
  const wrote = new Set(parts.map((p) => p.profileId)), ids = reviewers.map((r) => r.profileId), now = facts(paths, files);
  guard(
    paths.length <= FILES && new Set(ids).size === ids.length &&
      ids.every((id) => wrote.has(id) === (plan.same === true)) &&
      ["paths", "added", "unlocked"].every((k) => JSON.stringify(plan[k]) === JSON.stringify(now[k])) &&
      Number.isInteger(plan.turns) && plan.turns >= parts.length + ids.length && plan.turns <= TURNS,
    invalid,
  );
  return { ...plan, tests: now.tests, untested: plan.untested && now.untested };
}
const seat = (p, pick, task, auto) => ({
  profileId: p.id, alias: p.name, tag: p.tag, agent: p.agent, task,
  // A model the owner pinned to the account stays.
  tuning: auto ? suggested(p.agent, p.model ? { ...pick, model: p.model } : pick) : {},
});
const check = "Đối chiếu thay đổi với yêu cầu. Tìm lỗi, trường hợp bị bỏ sót và chức năng khác bị ảnh hưởng.";
// The lead named nobody: another account, from another provider when there is
// one. A paid account only joins when the lead names it. With one account the
// check runs in a new session with another strong model.
function reviewer(parts, accounts, auto) {
  const wrote = new Set(parts.map((p) => p.profileId));
  const free = accounts.filter((p) => !wrote.has(p.id) && p.method !== "api");
  const p = free.find((x) => x.agent !== "codex") || free[0];
  if (p) return seat(p, { effort: "high" }, check, auto);
  const { profileId, tuning } = parts[0];
  return seat(accounts.find((x) => x.id === profileId), { model: choices.codex.find((m) => m !== tuning.model), effort: "high" }, check, auto);
}

export const testPath = (path) =>
  /(^|\/)(?:__tests__|tests?)\/|(?:^|[./_-])(?:test|spec)(?:[._-]|$)/i.test(
    path,
  );
