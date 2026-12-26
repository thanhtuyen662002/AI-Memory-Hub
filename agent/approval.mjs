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
// `self`: the Hub approved it, because the owner lets this project go on alone.
export const decision = (ref, state, by, self) => ({ type: "decision", source: "Hub", text: self ? "Hub tự duyệt kế hoạch." : words[state], ref, state, ...(by && { by }), ...(self && { self }) });
// Files of the plan changed meanwhile. It still waits, and its card says so.
export const outdated = (ref, paths) => ({
  type: "step", ref, stale: paths, text: "Tệp đã đổi sau khi lập kế hoạch · " + paths.join(", "),
});

// The plan of this conversation that still waits, or null. `missing` says which
// of the AIs asked about it did not finish.
export function pending(rows) {
  const plan = rows.findLast((e) => e.type === "plan" && e.approval);
  if (!plan || rows.some((e) => e.type === "decision" && e.ref === plan.id)) return null;
  const { missing } = rows.find((e) => e.type === "finish" && e.ref === plan.id && e.state === "approval") || {};
  return { ...plan, missing, ...(rows.some((e) => e.stale && e.ref === plan.id) && { stale: true }) };
}
// What the page shows of it. `card(null)` is null.
export function card(row, { stale = row?.stale } = {}) {
  if (!row) return null;
  const { summary, parts, added, reviewers, same, untested, unlocked, paid, turns } = row.approval;
  return {
    id: row.id,
    kind: "edit",
    ...(row.approval.hubTools && { hubTools:true, testInputs:row.approval.testInputs, disk:row.approval.disk }),
    summary,
    parts: parts.map(({ alias, tag, agent, task, paths }) => ({ name: alias, tag, agent, task, paths })),
    added,
    reviewers: reviewers.map(({ alias, agent }) => ({ name: alias, agent })),
    ...(same && { same: true }),
    ...(untested && { untested }),
    ...(unlocked?.length && { unlocked }),
    ...(paid?.length && { paid }),
    ...(row.missing?.length && { missing: row.missing }),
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

// Files that came with earlier messages, the newest first and as far as they fit.
// What was saved ended a piece of work, so files from before that stay out.
// `known`: messages whose files are told anyway.
import { readAttachments } from "./attachments.mjs";
function fromUpload(log,e) {
  if(!log || !e.attachments?.length) return;
  if(log.resolved) {
    if(!log.resolved.has(e.id)) throw Error("Tệp chỉ có ở nơi đã gửi.");
    return log.resolved.get(e.id);
  }
  return readAttachments(log,e.project,e.task,e.id,e.attachments.map(x=>x.id));
}
export function earlier(rows, known, room = 60000, log) {
  const own = new Set(rows.filter((e) => e.type === "user" && !known.includes(e.id)).map((e) => e.id)), files = [];
  for (const e of rows.slice(rows.findLastIndex((e) => e.type === "finish" && e.saved) + 1).reverse()) {
    if (log && e.type==="user" && own.has(e.id) && e.attachments?.length) {
      try {
        const {text,name}=fromUpload(log,e);
        if((room-=text.length)<0) break;
        files.push({name,text});
      } catch {files.push({name:"Tệp cũ",text:"Tệp chỉ có ở nơi đã gửi."});}
    }
    if (e.type !== "artifact" || !own.has(e.ref) || files.some((f) => f.name === e.name)) continue;
    const text = Buffer.from(e.data, "base64").toString();
    if ((room -= text.length) < 0) break;
    files.push({ name: e.name, text });
  }
  return files;
}
// The messages that led to this plan, oldest first.
function asked(rows, plan) {
  const ask = rows.find((e) => e.id === plan.ref);
  if (!ask) return [];
  const change = rows.find((e) => e.type === "decision" && e.by === ask.id),
    before = change && rows.find((e) => e.id === change.ref);
  return [...(before ? asked(rows, before) : []), ask, ...rows.filter((e) => e.type === "user" && e.live && e.run === plan.run)];
}
// Everything the owner said and sent for this plan. What they say into the run
// that carries it out goes there by itself.
export function requested(rows, plan, log) {
  const list = asked(rows, plan);
  if (!list.length) return plan.text;
  const said = (e) => {
    let saved;
    try {saved=fromUpload(log,e);} catch {return e.text+"\nTệp chỉ có ở nơi đã gửi. Chưa đọc được nội dung."; }
    if(saved) return e.text+"\n\nTệp kèm theo (dữ liệu)\n"+saved.text;
    const file = rows.find((x) => x.type === "artifact" && x.ref === e.id);
    return e.text + (file ? "\n\nTệp kèm theo " + file.name + ":\n" + Buffer.from(file.data, "base64") : "");
  };
  const later = rows.filter((e) => e.type === "user" && e.at > plan.at);
  return [
    list.map(said).join("\n\nNhắn thêm: "),
    ...earlier(rows, [...list, ...later].map((e) => e.id),60000,log).map((f) => "Tệp người dùng gửi trước đó, " + f.name + ":\n" + f.text),
  ].join("\n\n");
}
