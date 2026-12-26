import { writerAllowed } from "./permissions.mjs";
import { isBuiltin } from "node:module";
import { posix } from "node:path";
import { digest, guard, pathIssue } from "../server/files.mjs";
import { clean } from "./log.mjs";
import { choices, suggested } from "./models.mjs";

// Drafts on a PC take as many writers as there are accounts.
const PARTS = 4, DRAFT_PARTS = 50, FILES = 20, TASK = 16000, TURNS = 16;
const DRAFT_TURNS = 199;
const list = (x) => (Array.isArray(x) ? x : []);
const same = (a, b) => a.toLowerCase() === b.toLowerCase();
const lower = (s) => s[0].toLowerCase() + s.slice(1);
const isPackage = (path) => /(^|\/)package\.json$/i.test(path);
const isLock = (path) => /(^|\/)(?:package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.ya?ml)$/i.test(path);
const isProse = (path) => /\.(?:mdx?|txt|svg)$/i.test(path);
// Text for people only. Some of these names steer a program or an AI.
export const isNote = (path) => /\.(?:md|txt)$/i.test(path) &&
  !/(?:^|\/)(?:(?:agents|claude|gemini|skill)\.md|(?:requirements|constraints|cmakelists|robots)[^/]*\.txt)$/i.test(path);
// What `node --test` picks up by itself.
export const runsAsTest = (path) =>
  /(?:^|\/)(?:[^/]*[._-]test|test-[^/]*|test)\.[cm]?[jt]s$|(?:^|\/)test\/.*\.[cm]?[jt]s$/.test(path);
// An invisible character could make a path look like another one on the card.
const invisible = /[\p{Cf}\p{Cc}]/u;

// An agent sees the project in /work and may write a path in its own way.
export const tidy = (path) =>
  typeof path === "string" ? path.trim().replaceAll("\\", "/").replace(/^\/work\//, "").replace(/^(?:\.\/)+/, "") : path;
// Why this file cannot be part of an edit. `taken` holds the paths already given out.
export function inRegion(path, paths) {
  return paths.some(p => p.endsWith("/") ? path.startsWith(p) : path === p);
}
export function scopeIssue(path, files, withheld, taken, regions = false, disk = false, metadata) {
  // Which dot files belong to a project, pathIssue knows: .eslintrc.json does, .env does not.
  if (regions && typeof path === "string" && clean(path)!==path) return "là tên bị ẩn";
  if (regions && typeof path === "string" && path.endsWith("/")) {
    if (taken.includes(path) || pathIssue(path + "sample.js") || invisible.test(path) || clean(path) !== path ||
      !files.some(f => f.path.startsWith(path)) && ![...(metadata?.keys()||[])].some(p=>p.startsWith(path))) return "không phải thư mục hiện có trong dự án";
    return "";
  }
  if (typeof path !== "string" || !path) return "thiếu tên tệp";
  if (path.endsWith("/") || files.some((f) => f.path.toLowerCase().startsWith(path.toLowerCase() + "/")))
    return "là thư mục, hãy ghi từng tệp";
  if (/^(?:\/|[a-z]:)|(?:^|\/)\.\.(?:\/|$)/i.test(path)) return "nằm ngoài thư mục dự án";
  const hidden = withheld.find((w) => same(w.path, path) || path.toLowerCase().startsWith(w.path.toLowerCase() + "/"));
  if (hidden) return "có trong dự án nhưng AI không được xem (" + lower(hidden.why) + ")";
  const why = pathIssue(path,!!disk);
  if (why) return lower(why);
  if (invisible.test(path)) return "tên có ký tự không nhìn thấy";
  if (isLock(path)) return "do trình cài gói tự tạo, không sửa ở đây";
  if(metadata && !metadata.has(path) && [...metadata.keys()].some(p=>same(p.normalize("NFC"),path.normalize("NFC"))))return "sai chữ hoa hoặc chữ thường";
  const other = files.find((f) => same(f.path, path) && f.path !== path);
  if (other) return "sai chữ hoa hoặc chữ thường, tệp có sẵn tên là " + other.path;
  // Windows has one folder for both spellings, and a PC of the version before could then send nothing more.
  const above = (p) => [...p.matchAll(/\//g)].map((m) => p.slice(0, m.index)), dirs = [...new Set(files.flatMap((f) => above(f.path)))];
  const dir = above(path).find((d) => !dirs.includes(d) && dirs.some((x) => same(x, d)));
  if (dir) return "sai chữ hoa hoặc chữ thường, thư mục có sẵn tên là " + dirs.find((x) => same(x, dir));
  if ([...files.map((f) => f.path), ...taken].some((p) => path.toLowerCase().startsWith(p.toLowerCase() + "/")))
    return "nằm trong một tệp, không phải thư mục";
  if (taken.some((p) => same(p, path))) return "đã giao cho một phần khác. Mỗi tệp chỉ một người sửa";
  return "";
}

// Comments, template texts and quoted texts can look like code. One that does
// not end runs on, so that no file takes long.
const inert = /\/\*[^]*?(?:\*\/|$)|\/\/.*|`(?:\\[^]|[^\\`])*`?|(['"])(?:\\.|(?!\1)[^\\\n])*\1?/g;
// npm packages never come along, and a withheld file is missing too. A test
// that imports either at the top cannot even start on the VPS.
export function missing(tests, files) {
  const texts = new Map(files.map((f) => [f.path, f.text])), found = new Map();
  let pkg = {};
  try {
    pkg = Object(JSON.parse(texts.get("package.json")));
  } catch {}
  const look = (path) => {
    if (found.has(path)) return found.get(path);
    found.set(path, "");
    const imports = texts.get(path).replace(inert, (all, quote) => (quote ? all : " ")).matchAll(
      /^[ \t]*(?:import|export)\b(?!\s+type\b)(?:(?:(?!^[ \t]*(?:import|export)\b)[^'"`;=()])*?\bfrom)?\s*['"]([^'"\n]+)['"]|^(?:const|let|var)\s(?:(?!^(?:const|let|var)\s)[^=;])*=\s*require\(\s*['"]([^'"\n]+)['"]\s*\)/gm,
    );
    for (const [, a, b] of imports) {
      const name = a ?? b;
      let lack = "";
      if (/^\.{1,2}(?:\/|$)/.test(name)) {
        let to = posix.join(posix.dirname(path), name.split(/[?#]/)[0]);
        // The project itself, by its own package.json.
        if (b && /^\.\/?$/.test(to)) to = posix.join(String(pkg.main || "index.js"));
        const at = [to, ...(b ? [to + ".js", to + ".json", posix.join(to, "index.js")] : [])].find((p) => texts.has(p));
        lack = at ? (/\.[cm]?[jt]s$/.test(at) ? look(at) : "") : to;
      } else if (!isBuiltin(name) && !/^[#/]|:/.test(name) && name.split("/")[0] !== pkg.name) lack = "gói " + name.split("/").slice(0, name[0] === "@" ? 2 : 1).join("/");
      if (lack) {
        found.set(path, lack);
        return lack;
      }
    }
    return "";
  };
  // Jest and its like bring `test` along, Node does not. A test that calls it
  // without getting it from anywhere needs the runner of the project.
  const own = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }).find((n) => /^(?:jest|vitest|mocha|jasmine|karma)$/.test(n));
  const runner = (path) => {
    const text = texts.get(path).replace(inert, " "), all = (re) => [...text.matchAll(re)].map((m) => m[1]);
    const got = all(/(?<![.\w$])(describe|it|suite|test)\b(?:(?!\s*[.(])|(?<=function\s+\w+))/g);
    return all(/^(describe|it|suite|test)\s*[.(]/gm).every((name) => got.includes(name)) ? "" : own ? "gói " + own : "công cụ kiểm thử riêng";
  };
  const lacks = tests.map((p) => look(p) || runner(p));
  // One that can run is enough. A helper in test/ lacks nothing and says nothing.
  const runs = tests.some((p, i) => !lacks[i] && (testPath(posix.basename(p)) || /\b(?:node:test|assert)\b/.test(texts.get(p))));
  return runs ? "" : [...new Set(lacks.filter(Boolean))].slice(0, 3).join(", ");
}

// What tests outside the approved area need beside it: the tests, package.json,
// and every project file that one of them, or the area itself, names in a
// quoted text. That covers imports as well as sample data read from a disk.
function testInputs(paths, files, disk) {
  const all = new Map(files.map((f) => [f.path, f.text])), inside = (p) => inRegion(p, paths);
  const wanted = new Set(files.map((f) => f.path).filter((p) => inside(p) || testPath(p) || isPackage(p)));
  for (const path of wanted) {
    if (!/\.[cm]?[jt]sx?$/i.test(path)) continue;
    for (const [, , name] of all.get(path).matchAll(/(['"`])([^'"`\n]{1,200})\1/g)) {
      const plain = name.split(/[?#]/)[0];
      for (const to of [posix.join(posix.dirname(path), plain), posix.normalize(plain)])
        for (const p of [to, to + ".js", to + ".json", posix.join(to, "index.js")]) if (all.has(p)) wanted.add(p);
    }
  }
  return files.filter(({ path }) => wanted.has(path) && !inside(path) && !scopeIssue(path, files, [], [], true, disk));
}

// What the owner has to know before the approval, taken from the project itself.
function facts(paths, files, regions = false, disk,metadata) {
  if (regions) {
    const area = files.filter(f => inRegion(f.path,paths));
    const exact = paths.filter(p=>!p.endsWith("/"));
    const expanded = [...new Set([...exact, ...area.map(f=>f.path)])];
    // These names are disclosed separately on the approval card. Only the
    // Hub's test copy has them, never the writer tools.
    const inputs = testInputs(paths, files,disk);
    const result = facts(expanded, [...area,...inputs]);
    if (result.untested) result.untested = result.untested.replace("nhưng VPS không có", "nhưng máy này không có");
    return {...result, ...(metadata && {added:result.added.filter(p=>!metadata.has(p))}), paths, testInputs: inputs.map(f=>f.path),
      unlocked:result.unlocked.filter(p=>exact.includes(p))};
  }
  const there = files.map((f) => f.path), tests = [...new Set([...there, ...paths])].filter(runsAsTest);
  const added = paths.filter((p) => !there.includes(p));
  // A new test is written like the ones from before, and what they lack it lacks
  // as well. Node leaves a .tsx alone, but it tells.
  const lack = missing(there.filter((p) => runsAsTest(p.replace(/x$/, ""))), [...files, ...added.map((path) => ({ path, text: "" }))]);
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
export function planHashes(paths, files,metadata) {
  const watched = files.filter((f) => inRegion(f.path,paths) || testPath(f.path) || isPackage(f.path));
  return Object.fromEntries([
    ...paths.filter((p) => !files.some((f) => f.path === p)).map((p) => [p, null]),
    ...watched.map((f) => [f.path, digest(f.text)]),
    ...[...(metadata||[])].filter(([p,m])=>m.binary && inRegion(p,paths)).map(([p,m])=>[p,digest(m.stamp)]),
  ]);
}
export function stalePaths(plan, files,metadata) {
  const now = planHashes(plan.paths, files,metadata);
  return [...new Set([...Object.keys(plan.hashes), ...Object.keys(now)])]
    .filter((p) => (plan.hashes[p] ?? null) !== (now[p] ?? null));
}

// Turns the lead's proposal into a plan the owner can approve. `who` finds a
// profile by the name the lead used, `accounts` are all profiles that can work
// now. An error lists everything to correct, so one more turn is enough.
export function editPlan(raw, { who, accounts, files, withheld = [], limit = 0, long = false, auto = true, disk, metadata, localDraft = false }) {
  const regions = !!localDraft && (raw?.work?.length===1 || raw?.mode==="draft");
  const candidates=accounts.filter(p=>writerAllowed(p.agent,regions));
  guard(candidates.length,regions ? "Cần tài khoản có quyền viết bản nháp trên máy này." : "Chưa có tài khoản Codex nào sửa được tệp lúc này. Đừng gửi edit nữa. Trả lời người dùng: nêu thay đổi cần làm và nhắc thêm hoặc đăng nhập lại tài khoản Codex trong Cài đặt.");
  const problems = [], paths = [], work = list(raw?.work);
  const max = regions ? (disk ? Infinity : 500) : FILES, most = regions ? DRAFT_PARTS : PARTS;
  const wrong = (at, text) => problems.push(at + ": " + text + ".");
  const say = (value, at, long) => {
    const text = typeof value === "string" ? value.trim() : "";
    if (!text) wrong(at, "chưa có nội dung");
    else if (text.length > long) wrong(at, "dài " + text.length + " ký tự, tối đa " + long);
    return clean(text);
  };
  const summary = say(raw?.summary, "summary", 4000);
  if (!work.length || work.length > most) wrong("work", "cần từ 1 đến " + most + " phần");
  const parts = work.slice(0, most).map((w, i) => {
    const at = "work[" + i + "]", p = who(w?.member);
    if (!writerAllowed(p?.agent,regions))
      wrong(at + ".member", JSON.stringify(w?.member ?? "") + (regions?" không thể viết bản nháp này. Chọn trong: ":" không phải tài khoản Codex. Chọn trong: ") + candidates.map((c) => "@" + c.tag).join(", "));
    const task = say(w?.task, at + ".task", TASK), own = [...new Set(list(w?.paths).map(tidy))];
    if (!own.length) wrong(at + ".paths", "ghi rõ các tệp sẽ sửa hoặc tạo");
    // Far too many are only counted. Comparing them all would take seconds.
    if (own.length + paths.length > 10 * max) paths.push(...own);
    else for (const path of own) {
      if(regions && paths.includes(path))continue;
      const why = scopeIssue(path, files, withheld, paths, regions,disk,metadata);
      if (why) wrong(at + ".paths", JSON.stringify(path) + " " + why);
      else paths.push(path);
    }
    return p && { ...seat(p, w, task, auto), paths: own };
  });
  if (paths.length > max) wrong("work", "có " + paths.length + " tệp, tối đa " + max + " tệp mỗi lần. Hãy chia việc và làm phần đầu trước");
  const writers = new Set(parts.map((p) => p?.profileId)), reviewers = [];
  for (const [i, r] of list(raw?.reviews).entries()) {
    const at = "reviews[" + i + "]", p = who(r?.member);
    if (!p) wrong(at + ".member", JSON.stringify(r?.member ?? "") + " không có trong danh sách. Chọn trong: " + accounts.map((c) => "@" + c.tag).join(", "));
    // Nobody checks their own work, and one look per person is enough.
    else if (!writers.has(p.id) && !reviewers.some((x) => x.profileId === p.id) && reviewers.length < most)
      reviewers.push(seat(p, r, r.task ? say(r.task, at + ".task", TASK) : check, auto));
  }
  guard(!problems.length, "Kế hoạch sửa tệp chưa dùng được. Sửa các điểm sau rồi gửi lại đủ khối edit:\n" + problems.map((p, i) => i + 1 + ". " + p).join("\n"));
  if (!reviewers.length) reviewers.push(reviewer(parts, accounts, auto));
  if(regions && parts.length>1)guard(writers.size===parts.length && reviewers.some(r=>!writers.has(r.profileId)),"Mỗi người viết cần một tài khoản riêng và một người khác soát.");
  return {
    summary, parts, reviewers,
    ...(reviewers.every((r) => writers.has(r.profileId)) && { same: true }),
    // The owner chose to keep the saved models and levels.
    ...(!auto && { fixed: true }),
    ...(regions && { hubTools: true, ...(disk && {disk}) }),
    ...facts(paths, files, regions,disk,metadata),
    // Room for one correction and one more round after a test or a review says no.
    // Without a number of its own the room leaves it to the size of the team.
    turns: limit < Infinity ? Math.min(regions && long ? 200 : TURNS, Math.max(limit, parts.length + 2 * reviewers.length + 2))
      : !regions ? TURNS : long ? 200 : Math.min(DRAFT_TURNS, Math.max(TURNS, 4 * (parts.length + reviewers.length) + 2)),
    hashes: planHashes(paths, files,metadata),
  };
}
// An approved plan comes back from the conversation it was stored in. It has to
// pass the same rules again, and say about the files what the owner has read.
export function approvedPlan(plan, { accounts, long = false, files, withheld = [], disk, metadata, localDraft = false }) {
  const parts = list(plan?.parts), reviewers = list(plan?.reviewers), paths = [];
  const invalid = "Kế hoạch không hợp lệ. Hãy lập lại.";
  guard(Object(plan?.hashes) === plan?.hashes && Array.isArray(plan.paths), invalid);
  const regions = plan.hubTools === true;
  guard(!plan.hubTools || (regions && localDraft), invalid);
  guard(!plan.disk || (regions && disk && (disk.bytes <= 10e9 || disk.bytes <= plan.disk.bytes)),"Cần duyệt lại dung lượng bản sao.");
  const max = regions ? (disk ? Infinity : 500) : FILES, most = regions ? DRAFT_PARTS : PARTS;
  guard(plan.paths.length<=max && plan.paths.every(p=>typeof p==="string"), invalid);
  const stale = stalePaths(plan, files,metadata);
  if (stale.length) throw Object.assign(Error("Tệp đã đổi từ khi lập kế hoạch: " + stale.join(", ")), { stale });
  const text = (x) => typeof x === "string" && x.trim() && x.length <= TASK;
  guard(text(plan.summary) && parts.length && parts.length <= most && reviewers.length && reviewers.length <= most, invalid);
  for (const p of [...parts, ...reviewers]) {
    guard(text(p?.task), invalid);
    const now = accounts.find((x) => x.id === p.profileId && x.agent === p.agent);
    if (!now) throw Object.assign(Error("Tài khoản " + clean(String(p.alias || "")) + " không còn dùng được. Hãy lập lại kế hoạch."), { account: p.profileId });
  }
  for (const p of parts) {
    guard(writerAllowed(p.agent,regions) && list(p.paths).length && p.paths.length <= max, invalid);
    for (const path of p.paths) {
      if(regions && paths.includes(path))continue;
      guard(!scopeIssue(path, files, withheld, paths, regions,disk,metadata), invalid);
      paths.push(path);
    }
  }
  const wrote = new Set(parts.map((p) => p.profileId)), ids = reviewers.map((r) => r.profileId), now = facts(paths, files, regions,disk,metadata);
  guard(
    (!regions || parts.length===1 || (wrote.size===parts.length && !plan.same)) &&
    paths.length <= max && new Set(ids).size === ids.length &&
      ids.every((id) => wrote.has(id) === (plan.same === true)) &&
      (!regions || JSON.stringify(plan.testInputs)===JSON.stringify(now.testInputs)) &&
      ["paths", "added", "unlocked"].every((k) => JSON.stringify(plan[k]) === JSON.stringify(now[k])) &&
      Number.isInteger(plan.turns) && plan.turns >= parts.length + ids.length && plan.turns <= (!regions ? TURNS : long ? 200 : DRAFT_TURNS),
    invalid,
  );
  // An account may have a new name since. Its seat goes by the present one.
  const known = (p) => {
    const { name, tag } = accounts.find((x) => x.id === p.profileId);
    return { ...p, alias: name, tag };
  };
  return { ...plan, parts: parts.map(known), reviewers: reviewers.map(known), tests: now.tests, untested: regions ? now.untested : plan.untested && now.untested };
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
  const p = free.find((x) => !parts.some(w=>w.agent===x.agent)) || free[0];
  if (p) return seat(p, { effort: "high" }, check, auto);
  const { profileId, tuning } = parts[0];
  return seat(accounts.find((x) => x.id === profileId), { model: choices[parts[0].agent].find((m) => m !== tuning.model), effort: "high" }, check, auto);
}

export const testPath = (path) =>
  /(^|\/)(?:__tests__|tests?)\/|(?:^|[./_-])(?:test|spec)(?:[._-]|$)/i.test(
    path,
  );
