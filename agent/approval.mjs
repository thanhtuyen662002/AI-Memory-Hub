// An edit plan that waits for the owner lives in its conversation: one plan
// row, and rows that refer to it by id. Only this file knows how.

// `plan` is the EditPlan the room made and checked, `ref` the message that
// asked for it. `paid` names the accounts that cost money, so one approval
// covers them too.
export function planRow(plan, { paid = [], ...row }) {
  return {
    ...row,
    type: "plan",
    text: plan.summary,
    steps: [
      ...plan.parts.map(({ agent, alias, task, tuning, paths }) => ({ source: agent, alias, task, write: true, tuning, paths })),
      ...(plan.untested ? [] : [{ source: "test", task: "node --test" }]),
      ...plan.reviewers.map(({ agent, alias, task, tuning }) => ({ source: agent, alias, task, review: true, tuning })),
    ],
    approval: { ...plan, ...(paid.length > 0 && { paid }) },
  };
}
// state: "granted" | "declined" | "superseded". Each ends the wait. `by` is the
// message that took the place of a superseded plan. A program from before this
// kind of row shows it as a message, so it has a sender and words.
const words = {
  granted: "Bạn đã duyệt kế hoạch.",
  declined: "Bạn chọn không làm theo kế hoạch.",
  superseded: "Kế hoạch được thay bằng tin nhắn mới.",
};
export const decision = (ref, state, by) => ({ type: "decision", source: "Hub", text: words[state], ref, state, ...(by && { by }) });
// Files of the plan changed meanwhile. It still waits, and its card says so.
export const outdated = (ref, paths) => ({
  type: "step", ref, stale: paths, text: "Tệp đã đổi sau khi lập kế hoạch · " + paths.join(", "),
});

// The plan of this conversation that still waits, or null.
export function pending(rows) {
  const plan = rows.findLast((e) => e.type === "plan" && e.approval);
  if (!plan || rows.some((e) => e.type === "decision" && e.ref === plan.id)) return null;
  return rows.some((e) => e.stale && e.ref === plan.id) ? { ...plan, stale: true } : plan;
}
// What the page shows of it. `card(null)` is null.
export function card(row, { stale = row?.stale } = {}) {
  if (!row) return null;
  const { summary, parts, added, reviewers, same, untested, unlocked, paid, turns } = row.approval;
  return {
    id: row.id,
    kind: "edit",
    summary,
    parts: parts.map(({ alias, tag, agent, task, paths }) => ({ name: alias, tag, agent, task, paths })),
    added,
    reviewers: reviewers.map(({ alias, agent }) => ({ name: alias, agent })),
    ...(same && { same: true }),
    ...(untested && { untested }),
    ...(unlocked?.length && { unlocked }),
    ...(paid?.length && { paid }),
    turns,
    ...(stale && { stale: true }),
  };
}

// The plan in words, for a lead who has to change it.
export const inWords = ({ text, approval: { parts, reviewers } }) =>
  [
    "Kế hoạch sửa tệp đang chờ người dùng duyệt, chưa làm gì cả: " + text,
    ...parts.map((p) => "- " + p.alias + " sửa " + p.paths.join(", ") + ": " + p.task),
    ...reviewers.map((p) => "- " + p.alias + " phản biện: " + p.task),
  ].join("\n");

// Everything the owner said that led to this plan, oldest first.
export function requested(rows, plan) {
  const said = (e) => {
    const file = rows.find((x) => x.type === "artifact" && x.ref === e.id);
    return e.text + (file ? "\n\nTệp kèm theo " + file.name + ":\n" + Buffer.from(file.data, "base64") : "");
  };
  const asked = rows.find((e) => e.id === plan.ref);
  if (!asked) return plan.text;
  const change = rows.find((e) => e.type === "decision" && e.by === asked.id),
    before = change && rows.find((e) => e.id === change.ref);
  return [
    ...(before ? [requested(rows, before)] : []),
    said(asked),
    ...rows.filter((e) => e.type === "user" && e.live && e.run === plan.run).map(said),
  ].join("\n\nNhắn thêm: ");
}
