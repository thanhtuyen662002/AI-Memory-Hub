import { clean } from "../agent/log.mjs";

const keys = ["send", "spawn", "edit", "remember", "title", "card", "brief"];
const starts = /^\s*\{\s*"(?:send|spawn|edit|remember|title|brief)"\s*:/;
const loose = /^[ \t]*\{\s*"(?:send|spawn|edit)"\s*:/m;
export const list = (v) => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);
// Only a hub fence says for sure who is meant. Anywhere else a request needs the
// Hub's own shape: {"title": "Trang chủ"} is a file somebody asked for.
const inside = { send: "to", spawn: "task", edit: "work", remember: "text" };
const ours = (found) => found.every((v) => Object.keys(v).every((k) => keys.includes(k))) &&
  found.some((v) => Object.entries(inside).some(([k, own]) => list(v[k]).some((x) => x?.[own] !== undefined)));
const meant = /"(?:send|spawn|edit|remember)"\s*:\s*[[{]/;

// The JSON object at `from` and where it ends, or what is wrong with it. A
// bracket or a fence inside a string does not count. Models forget to escape a
// line break there or leave a last comma.
const signs = { "\n": "\\n", "\r": "", "\t": "\\t" };
export function objectAt(text, from) {
  let end = 0;
  for (let i = from, depth = 0, quoted = false; !end && i < text.length; i++) {
    const c = text[i];
    if (c === '"') quoted = !quoted;
    else if (quoted) i += c === "\\" ? 1 : 0;
    else if (c === "{" || c === "[") depth++;
    else if ((c === "}" || c === "]") && !--depth) end = i + 1;
  }
  if (!end) return { why: 'JSON chưa đóng ngoặc, bị cắt giữa chừng hoặc thiếu \\ trước dấu " trong chuỗi' };
  const json = text.slice(from, end).replace(/"[^"\\]*(?:\\[^][^"\\]*)*"|,(?=\s*[}\]])/g,
    (part) => (part === "," ? "" : part.replace(/\\[^]|[\n\r\t]/g, (c) => signs[c] ?? c)));
  try {
    return { end, value: JSON.parse(json) };
  } catch (e) {
    // Half a key is no longer recognised as one, so look before cutting.
    const at = Number(e.message.match(/position (\d+)/)?.[1]);
    return { end, why: "JSON sai cú pháp" + (at && clean(json) === json ? " gần đoạn: " + json.slice(Math.max(0, at - 40), at + 20) : "") };
  }
}
// Takes every request to the Hub out of a reply, wherever it stands and
// whichever fence it has. The rest is the answer. `work` pays for what is broken.
function splitOne(raw, work) {
  const asked = [], kept = [], fence = /^[ \t]*(`{3,})([^\n`]*)|```(hub)[ \t]*(?=\r?\n|\{)/gm;
  let problem = "", from = 0, code = false;
  const next = (at) => {
    const i = raw.indexOf("```", at);
    return i < 0 ? raw.length : i;
  };
  // What is asked for from `start` on and where that ends, or why it is unclear.
  const read = (start) => {
    const found = [];
    let to = start, at = start, stop = next(start), why = "";
    if (/^(?:\{\s*\})?$/.test(raw.slice(start, stop).trim())) return { found, to: stop };
    // A task may hold code with fences of its own, so the JSON says where it
    // ends. Behind a bracket that leads nowhere there may still be a good one.
    while (work.left > 0 && found.length < 200) {
      const open = at + raw.slice(at, stop).indexOf("{");
      if (open < at) break;
      const { value, end, why: wrong } = objectAt(raw, open);
      at = value ? end : open + 1;
      if (!value) {
        why ||= wrong;
        work.left -= end ? 5000 + 10 * (end - open) : raw.length - open;
      } else if (keys.some((k) => Object.hasOwn(value, k))) {
        found.push(value);
        to = end;
        if (stop < to) stop = next(to);
      }
    }
    if (found.length) return { found, to };
    // A broken block ends at the first fence behind a closing bracket, so that
    // the user does not see the rest of it. The next hub block stands for itself.
    to = stop = next(start);
    for (; stop < raw.length && (work.left -= 100) > 0 && !/^`+hub[ \t]*(?:\r?\n|\{)/i.test(raw.slice(stop)); stop = next(stop + 3))
      if ("}]".includes(raw.slice(start, stop).trimEnd().at(-1))) {
        to = stop;
        break;
      }
    return { found, to, why: why || "Không thấy JSON đọc được có " + keys.map((k) => '"' + k + '"').join(" hoặc ") };
  };
  for (let m; (m = fence.exec(raw)); ) {
    const info = (m[3] || m[2]).trim(), hub = /^hub\b/i.test(info);
    const start = hub ? m.index + m[0].toLowerCase().indexOf("hub") + 3 : m.index + m[0].length;
    if (!hub) {
      const own = starts.test(raw.slice(start, start + 200));
      // Ordinary code, or the fence that ends it.
      if (!own || (code ? !/^jsonc?$/i.test(info) : !/^(?:jsonc?)?$/i.test(info))) {
        code = code ? info !== "" : true;
        continue;
      }
    }
    const { found, to, why } = read(start);
    if (!hub && !(why ? meant.test(raw.slice(start, to)) : ours(found))) {
      code = true;
      continue;
    }
    asked.push(...found);
    problem ||= why;
    kept.push(raw.slice(from, m.index));
    // Without a closing fence text follows, or a fence that opens other code.
    const stop = next(to), close = /^(`+)(?:\s|$)/.exec(raw.slice(stop));
    from = fence.lastIndex = close ? stop + close[1].length : to;
  }
  // The fence was forgotten altogether.
  const line = raw.slice(from).search(loose);
  if (line >= 0) {
    const start = from + line, { found, to, why } = read(start);
    let end = to;
    // A broken one ends with the last bracket that ends a line.
    if (why) {
      do end = raw.lastIndexOf("}", end - 1); while (end > start && !/^\}[ \t\r]*(?:\n|$)/.test(raw.slice(end)));
      end++;
    }
    if (why ? meant.test(raw.slice(start, end)) : ours(found)) {
      asked.push(...found);
      problem ||= why;
      kept.push(raw.slice(from, start));
      from = end;
    }
  }
  kept.push(raw.slice(from));
  return {
    asked, text: kept.map((t) => t.trim()).filter(Boolean).join("\n\n"),
    problem: problem ? "Khối hub không đọc được: " + clean(problem) + "." : "",
  };
}
const wanted = (edit) => list(edit).find((v) => v && (typeof v !== "object" || Object.keys(v).length));
// What is nested too deep to compare stands for itself.
const same = (v) => {
  try {
    return JSON.stringify(v);
  } catch {
    return v;
  }
};
// One turn can hold several answers. Every text and request counts. When the
// user spoke in between, only the newest answer can propose an edit.
export function splitReply(raw, newest = true) {
  // In characters looked at. No answer keeps the engine from everybody else.
  const work = { left: 5000000 };
  const parts = (Array.isArray(raw) ? raw : [raw]).map((part) => splitOne(part, work)), all = parts.flatMap((p) => p.asked);
  const every = (key) => [...new Map(all.flatMap((v) => list(v[key])).map((x) => [same(x), x])).values()];
  const edit = wanted((newest ? parts.at(-1).asked : all).findLast((v) => v.edit)?.edit);
  return {
    text: parts.map((p) => p.text).filter(Boolean).join("\n\n"),
    problem: parts.map((p) => p.problem).filter(Boolean).join("\n"),
    send: every("send"), spawn: every("spawn"), remember: every("remember"),
    title: all.findLast((v) => typeof v.title === "string")?.title,
    card: all.findLast((v) => v.card && typeof v.card === "object" && !Array.isArray(v.card))?.card,
    brief: all.findLast((v) => typeof v.brief === "string")?.brief,
    edit, dropped: !edit && newest && all.some((v) => wanted(v.edit)),
  };
}
