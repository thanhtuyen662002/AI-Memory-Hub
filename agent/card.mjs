// The task card of a conversation: what it is for, what was decided, what is done
// and what is left. A session of an AI ends some day and is only a cache. Whoever
// comes next, another account, another machine or the same AI without its memory,
// goes on from this card. The lead brings it up to date, and the Hub adds what it
// saw itself: files that were saved and tests that ran.
import { clean } from "./log.mjs";

const one = (v, n = 240) => (typeof v === "string" ? clean(v).replace(/[\s\p{Cc}]+/gu, " ").trim().slice(0, n) : "");
const some = (v, n, size) => [...new Set((Array.isArray(v) ? v.slice(0, 200) : [v]).map((x) => one(x, size)).filter(Boolean))].slice(0, n);
const fold = (s) => s.normalize("NFC").toLowerCase().replace(/[\s.,;:!…]+/g, " ").trim();
const words = ["goal", "check", "checked"], lists = { decided: 30, done: 120, left: 60, files: 60 };

// What an AI wrote, or what came from another machine. Only what is known stays.
export function cardOf(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return;
  const card = {};
  for (const k of words) if (one(raw[k])) card[k] = one(raw[k], 400);
  for (const [k, n] of Object.entries(lists)) if (Array.isArray(raw[k])) card[k] = some(raw[k], n, k === "files" ? 300 : 240);
  if (Number.isSafeInteger(raw.earlier) && raw.earlier > 0) card.earlier = raw.earlier;
  return Object.keys(card).length ? card : undefined;
}
// `done` only brings what is new, so a step cannot get lost because an AI left it
// out. Everything else is written as a whole.
export function nextCard(old, raw) {
  const add = cardOf(raw);
  if (!add) return old;
  const card = { ...old, ...add }, done = new Map([...(old?.done || []), ...(add.done || [])].map((s) => [fold(s), s]));
  card.done = [...done.values()];
  if (card.done.length > lists.done) {
    card.earlier = (old?.earlier || 0) + card.done.length - lists.done;
    card.done = card.done.slice(-lists.done);
  } else if (old?.earlier) card.earlier = old.earlier;
  card.left = (card.left || []).filter((s) => !done.has(fold(s)));
  card.files = [...new Set([...(add.files || []), ...(old?.files || [])])].slice(0, lists.files);
  for (const k of Object.keys(lists)) if (!card[k]?.length) delete card[k];
  return card;
}
export const cardText = (c) =>
  [
    c.goal && "Mục tiêu: " + c.goal,
    c.decided && "Đã chốt:\n" + c.decided.map((s) => "- " + s).join("\n"),
    c.done && "Đã xong, không làm lại:\n" + (c.earlier ? "- " + c.earlier + " việc trước đó\n" : "") + c.done.map((s) => "- " + s).join("\n"),
    c.left && "Còn lại, theo thứ tự:\n" + c.left.map((s) => "- " + s).join("\n"),
    c.files && "Tệp liên quan: " + c.files.join(", "),
    c.check && "Cách kiểm tra: " + c.check,
    c.checked && "Lần kiểm tra gần nhất: " + c.checked,
  ].filter(Boolean).join("\n");
// The same for a list and for the search: the last steps, and what comes next.
export function cardGist(c) {
  const last = c.done?.slice(-6) || [], count = (c.done?.length || 0) + (c.earlier || 0), next = c.left?.slice(0, 6) || [];
  return [
    c.goal && c.goal.replace(/[.…]?$/, "."),
    count > 0 && "Đã xong " + count + " việc, gần nhất: " + last.join("; ") + ".",
    next.length > 0 && "Còn " + c.left.length + " việc: " + next.join("; ") + (c.left.length > next.length ? "…" : "."),
    c.decided && "Đã chốt: " + c.decided.slice(-4).join("; ") + ".",
    c.checked && "Kiểm tra gần nhất: " + c.checked,
  ].filter(Boolean).join("\n");
}
// The conversations that share a card: one was carried on from the other.
export const rootOf = (rows, task) => rows.findLast((e) => e.type === "card" && e.root)?.root || task;
const day = (at) => new Date(at + 25200000).toISOString().slice(0, 10).split("-").reverse().join("/");
// The card of these rows as it stands, with what the Hub saw since.
export function cardIn(rows) {
  let card, at = 0;
  for (const [i, e] of rows.entries()) {
    if (e.card) [card, at] = [cardOf(e.card), e.at];
    if (!card) continue;
    if (e.type === "test" && typeof e.ok === "boolean" && !e.alias) [card, at] = [{ ...card, checked: (e.ok ? "Đạt" : "Chưa đạt") + ", " + day(e.at) }, e.at];
    if (e.saved?.length) {
      const plan = rows.slice(0, i).findLast((x) => x.type === "plan" && x.text);
      card = nextCard(card, { files: e.saved, ...(plan && { done: ["Đã lưu: " + plan.text] }) });
      at = e.at;
    }
  }
  return card && { card, at };
}
