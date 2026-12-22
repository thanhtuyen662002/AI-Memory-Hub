import { guard, validPath } from "../server/files.mjs";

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
  const writer = members.get(plan?.writer);
  const valid = (t) =>
    typeof t === "string" && t.trim().length && t.length <= 1500;
  guard(
    writer?.source === "codex" &&
      valid(plan.task) &&
      Array.isArray(plan.reviews),
    "Trưởng nhóm chưa phân công được tài khoản Codex hợp lệ.",
  );
  checkScope(plan.paths, files);
  members.delete(plan.writer);
  const reviews = plan.reviews.map((r) => {
    const m = members.get(r?.member);
    guard(m && valid(r.task), "Phân công phản biện trùng hoặc ngoài nhóm.");
    members.delete(r.member);
    return { ...m, task: r.task, review: true };
  });
  guard(!members.size, "Thiếu người phản biện trong kế hoạch.");
  return {
    paths: plan.paths,
    repair: team.limit >= team.members.length + 2,
    steps: [
      { ...writer, task: plan.task, write: true },
      { source: "test", task: "node --test" },
      ...reviews,
    ],
  };
}
