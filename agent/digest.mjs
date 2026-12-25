// The account shares what it knows, not what was said. A conversation stays on
// the machine it was held on. The others get a short digest of it: what was
// asked, what came out, and what is still open.
import { randomUUID } from "node:crypto";
import { clean } from "./log.mjs";
import { ask, find } from "./words.mjs";

// The only rows that leave a machine. An end of a conversation (`delete`) has
// no words in it and reaches every place that still has a copy.
const common = new Set(["note", "review", "share", "feedback", "amend", "project", "digest"]);
export const shareable = (data, kind = "entry") => kind === "delete" || (kind === "entry" && common.has(data?.type));

const most = 1200;
const flat = (text, n) => {
  const s = text.replace(/```[\s\S]*?(?:```|$)/g, " (mã) ").replace(/\s+/g, " ").trim();
  return s.length > n ? s.slice(0, n).replace(/\s+\S*$/, "") + "…" : s;
};
// The newest digest of each conversation, the latest first. One without words
// says that the owner took it away.
export function latest(log) {
  const found = new Map();
  for (const e of log.all) {
    if (e.type !== "digest" || typeof e.chat !== "string") continue;
    const old = found.get(e.chat);
    if (!old || (e.through || 0) > (old.through || 0) || (e.through === old.through && e.at >= old.at)) found.set(e.chat, e);
  }
  return found;
}
// `rows`: what was said in it. The lead of a room writes its own (`brief`).
export function digestOf(rows, { talk, title, mine }) {
  const asked = talk.findLast(mine), reply = talk.findLast((e) => !mine(e)), end = rows.findLast((e) => e.type === "finish");
  if (!asked && !reply) return;
  const own = rows.findLast((e) => e.brief), saved = [...new Set(rows.flatMap((e) => (Array.isArray(e.saved) ? e.saved : [])))];
  const text = own && own.at >= (reply?.at ?? 0)
    ? flat(own.brief, 900)
    : [asked && "Yêu cầu gần nhất: " + flat(asked.text, 300), reply && "Kết quả: " + flat(reply.text, 600)].filter(Boolean).join("\n");
  return {
    title: flat(title, 90),
    text: clean([
      text,
      saved.length > 0 && "Tệp đã sửa: " + saved.slice(0, 12).join(", ") + (saved.length > 12 ? " và " + (saved.length - 12) + " tệp khác" : ""),
      end && !["done", "approval"].includes(end.state) && "Lượt cuối chưa xong.",
    ].filter(Boolean).join("\n")).slice(0, most),
  };
}
export const digestRow = (old, chat, project, through, machine, data) =>
  [old?.task || randomUUID(), { project, type: "digest", chat, through, machine, source: "Hub", ...data }];
// The words go from everywhere. What remains says up to when it was unwanted.
export const without = (e, tasks) => [
  ...tasks.map((task) => [task, { project: e.project, type: "erased" }, { kind: "delete" }]),
  digestRow(null, e.chat, e.project, e.through, undefined, { text: "" }),
];
// What an AI is told of other machines: the last few, and what fits the question.
export function elsewhere(list, text) {
  const near = find(list.map((d) => ({ ...d, text: d.title + ". " + d.text })), ask(text, "", true))
    .filter((v) => (v.hits > 1 && v.held >= 0.15) || v.held >= 0.3).slice(0, 4).map((v) => v.row.id);
  return list.filter((d, i) => i < 3 || near.includes(d.id));
}
