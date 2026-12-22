import { guard, validPath } from "../server/files.mjs";
import { suggested } from "./models.mjs";

export function readDecision(text) {
  try {
    return JSON.parse(
      text
        .trim()
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/, ""),
    );
  } catch {
    throw Error("AI chưa gửi quyết định đúng định dạng. Chưa lưu thay đổi.");
  }
}

export const testPath = (path) =>
  /(^|\/)(?:__tests__|tests?)\/|(?:^|[./_-])(?:test|spec)(?:[._-]|$)/i.test(
    path,
  );
export function checkScope(paths, files) {
  guard(
    Array.isArray(paths) &&
      paths.length &&
      paths.length <= 12 &&
      paths.every(
        (path) =>
          validPath(path) &&
          !/[\u200b-\u200f\u202a-\u202e\u2066-\u2069]/.test(path) &&
          !/(^|\/)(package(?:-lock)?\.json|node_modules|\.github)(\/|$)/i.test(
            path,
          ) &&
          !files.some(
            (f) =>
              f.path.toLowerCase() === path.toLowerCase() &&
              (testPath(path) || f.path !== path),
          ),
      ) &&
      new Set(paths.map((p) => p.toLowerCase())).size === paths.length,
    "Phạm vi ghi không hợp lệ. Chọn tối đa 12 tệp, giữ nguyên bộ kiểm thử có sẵn và cấu hình gói.",
  );
}

export function teamPlan(team, files, text) {
  const plan = readDecision(text);
  const members = new Map(team.members.map((m, i) => ["a" + (i + 1), m]));
  const valid = (t) =>
    typeof t === "string" && t.trim().length && t.length <= 1500;
  // Several parts may go to one account. They run as separate sessions.
  const work = Array.isArray(plan?.work) ? plan.work
    : [{ member: plan?.writer, task: plan?.task, paths: plan?.paths, model: plan?.model, effort: plan?.effort }];
  const tuned = (m, v) => {
    const tuning = team.auto === false ? {} : suggested(m.source, v);
    return Object.keys(tuning).length ? { tuning } : {};
  };
  guard(
    work.length >= 1 && work.length <= 4 &&
      work.every((w) => members.get(w?.member)?.source === "codex" && valid(w.task) && Array.isArray(w.paths) && w.paths.length) &&
      Array.isArray(plan.reviews) && plan.reviews.length > 0,
    "Trưởng nhóm chưa phân công được tài khoản Codex hợp lệ.",
  );
  const paths = work.flatMap((w) => w.paths);
  checkScope(paths, files);
  const seats = new Map();
  const writers = work.map((w) => {
    const m = members.get(w.member), n = (seats.get(w.member) || 0) + 1;
    seats.set(w.member, n);
    return { ...m, seat: n > 1 ? (m.tag || m.alias) + "_" + n : m.tag, task: w.task, paths: w.paths, write: true, ...tuned(m, w) };
  });
  for (const key of seats.keys()) members.delete(key);
  const reviews = plan.reviews.map((r) => {
    const m = members.get(r?.member);
    guard(m && valid(r.task), "Phân công phản biện trùng hoặc ngoài nhóm.");
    members.delete(r.member);
    return { ...m, task: r.task, review: true, ...tuned(m, r) };
  });
  guard(!members.size, "Thiếu người phản biện trong kế hoạch.");
  const turns = team.limit - 1;
  guard(writers.length + reviews.length <= turns, "Kế hoạch cần nhiều lượt hơn giới hạn. Tăng giới hạn lượt rồi gửi lại.");
  return {
    paths,
    turns,
    repair: turns > writers.length + reviews.length,
    steps: [
      ...writers,
      { source: "test", task: "node --test" },
      ...reviews,
    ],
  };
}
