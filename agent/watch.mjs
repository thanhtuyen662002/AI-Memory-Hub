// What travels to an open page: only what it does not have yet. `seen` holds a
// short mark for every part of the view. The page sends it back unchanged.
import { stable } from "./log.mjs";
export const mark = (text) => stable(text).slice(0, 13);
// This changes all the time. It travels along, but is never a reason to.
const quiet = new Set(["last"]);
// Rows the page does not draw.
const silent = new Set("step review share feedback branch amend note progress rename project conflict".split(" "));
const shape = ({ data, context, approval, device, kind, base, ...e }) => e;
const marks = new WeakMap();
function marked(e) {
  if (!marks.has(e)) marks.set(e, mark(JSON.stringify(shape(e))));
  return marks.get(e);
}
// Undefined parts are not known yet. Null when nothing changed.
export function news(parts, rows, notes, seen) {
  const out = {}, has = {}, along = {};
  for (const [name, value] of Object.entries(parts)) {
    if (value === undefined) continue;
    if (quiet.has(name)) {
      along[name] = value;
      continue;
    }
    has[name] = mark(JSON.stringify(value));
    if (has[name] !== seen.parts?.[name]) out[name] = value;
  }
  const list = rows
    .filter((e) => !silent.has(e.type) && !["claim", "release"].includes(e.kind))
    // What was remembered because of an answer, as long as it still is.
    .map((e) => (e.remembered ? { ...e, remembered: e.remembered.flatMap(({ id }) => notes.find((n) => n.id === id) || []).map(({ id, text }) => ({ id, text })) } : e));
  const all = list.map(marked), [n, before] = Array.isArray(seen.rows) ? seen.rows : [];
  const from = Number.isInteger(n) && mark(all.slice(0, n).join()) === before ? n : 0;
  if (from !== n || list.length > n) {
    out.rows = list.slice(from).map(shape);
    if (from) out.rowsFrom = from;
  }
  if (!Object.keys(out).length) return null;
  return { ...along, ...out, seen: { parts: has, rows: [list.length, mark(all.join())] } };
}
