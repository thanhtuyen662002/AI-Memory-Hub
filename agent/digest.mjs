// The account shares what it knows, not what was said. A conversation stays on
// the machine it was held on. The others get a short digest of it: what was
// asked, what came out, and what is still open.
import { randomUUID } from "node:crypto";
import { clean } from "./log.mjs";
import { ask, find } from "./words.mjs";
import { cardGist, cardIn, rootOf } from "./card.mjs";

// The only rows that leave a machine. An end of a conversation (`delete`) has
// no words in it and reaches every place that still has a copy.
const common = new Set(["note", "review", "share", "feedback", "amend", "project", "digest", "doc"]);
// `here`: the owner keeps this document on one machine.
export const shareable = (data, kind = "entry") => kind === "delete" || (kind === "entry" && common.has(data?.type) && data.here !== true);

const most = 1200;
const flat = (text, n) => {
  const s = text.replace(/```[\s\S]*?(?:```|$)/g, " (mã) ").replace(/\s+/g, " ").trim();
  return s.length > n ? s.slice(0, n).replace(/\s+\S*$/, "") + "…" : s;
};
// Programs write into a conversation in the name of the person: that a task has
// ended, what a command printed, the rules of a folder. Nobody asked for that.
const tags = "environment_context|user_instructions|turn_aborted|subagent_notification|task-notification|system-reminder|command-name|command-message|command-args|local-command-[a-z]+|bash-[a-z]+|ide_[a-z_]+";
const block = new RegExp("<(" + tags + ")>[^]*?(?:</\\1>|$)", "g"), machine = /^\s*(?:\[SYSTEM NOTIFICATION|Caveat: The messages below)/;
const rules = /^\s*# AGENTS\.md instructions[^<\n]*\s*<INSTRUCTIONS>[^]*?(?:<\/INSTRUCTIONS>|$)/;
export const spoken = (text) => (!text || machine.test(text) ? "" : text.replace(rules, " ").replace(block, " ").trim());
// Written before that was known.
const noise = new RegExp("(?:^|: )\\s*(?:<(?:" + tags + ")>|\\[SYSTEM NOTIFICATION|# AGENTS\\.md instructions[^<\\n]*<INSTRUCTIONS>)", "m");
export const noisy = (e) => noise.test(e?.title || "") || noise.test(e?.text || "");
// The newest digest of each conversation, the latest first. One without words
// says that the owner took it away.
export function latest(log) {
  const found = new Map();
  for (const e of log.all) {
    if (e.type !== "digest" || typeof e.chat !== "string") continue;
    const old = found.get(e.chat);
    // Every machine has to choose the same one, whatever order they came in.
    if (!old || ((e.through || 0) - (old.through || 0) || e.at - old.at || (e.id > old.id ? 1 : -1)) > 0) found.set(e.chat, e);
  }
  return found;
}
// Those that a newer one has replaced. Nothing reads them any more, and a
// conversation that goes on for weeks would leave hundreds behind.
export function replaced(log) {
  const now = latest(log);
  return log.all.filter((e) => e.type === "digest" && now.has(e.chat) && now.get(e.chat) !== e).map((e) => e.id);
}
// `rows`: what was said in it. The lead of a room writes its own (`brief`).
export function digestOf(rows, { talk, title, mine }) {
  const asked = talk.findLast((e) => mine(e) && spoken(e.text)), reply = talk.findLast((e) => !mine(e)), end = rows.findLast((e) => e.type === "finish");
  if (!asked && !reply) return;
  // With a card the others can go on with the work, not only read of it.
  const { card } = cardIn(rows) || {}, root = rootOf(rows);
  const own = rows.findLast((e) => e.brief), saved = [...new Set(rows.flatMap((e) => (Array.isArray(e.saved) ? e.saved : [])))];
  const text = card ? cardGist(card) : own && own.at >= (reply?.at ?? 0)
    ? flat(own.brief, 900)
    : [asked && "Yêu cầu gần nhất: " + flat(spoken(asked.text), 300), reply && "Kết quả: " + flat(reply.text, 600)].filter(Boolean).join("\n");
  return {
    ...(card && { card }),
    ...(root && { root }),
    title: flat(spoken(title) || spoken(asked?.text) || "Cuộc trò chuyện", 90),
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
// `scores`: those that mean the same in other words.
export function elsewhere(list, text, scores = () => new Map()) {
  const close = scores(list.map((d) => d.id));
  const near = find(list.map((d) => ({ ...d, text: d.title + ". " + d.text })), ask(text, "", true), close)
    .filter((v) => (v.hits > 1 && v.held >= 0.15) || v.held >= 0.3 || close.has(v.row.id)).slice(0, 4).map((v) => v.row.id);
  return list.filter((d, i) => i < 3 || near.includes(d.id));
}
