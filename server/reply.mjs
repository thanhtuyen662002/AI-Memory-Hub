import { clean } from "../agent/log.mjs";
import { readReplies } from "./draft.mjs";

const keys = ["send", "spawn", "edit", "remember", "title"];
const starts = /^\s*\{\s*"(?:send|spawn|edit|remember|title)"\s*:/;
const loose = /^[ \t]*\{\s*"(?:send|spawn|edit)"\s*:[\s\S]*\}\s*$/m;
export const list = (v) => (v === undefined || v === null ? [] : Array.isArray(v) ? v : [v]);
const known = (v) => Object.keys(v).every((k) => keys.includes(k));
// Takes every request to the Hub out of a reply, wherever it stands and
// whichever fence it has. The rest is the answer.
function splitOne(raw) {
  const asked = [], kept = [], fence = /^[ \t]*(`{3,})([^\n`]*)|```(hub)[ \t]*(?=\r?\n|\{)/gm;
  let problem = "", from = 0, code = false;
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
    // A task may hold code with fences of its own, so the first closing fence
    // that leaves readable JSON ends the block. Without one it takes the rest.
    const ends = [...raw.slice(start).matchAll(/`{3,}/g)].map((x) => [start + x.index, start + x.index + x[0].length]);
    ends.push([raw.length, raw.length]);
    const body = (end) => raw.slice(start, end[0]).trim();
    let end = ends.find((e) => /^(?:\{\s*\})?$/.test(body(e))), found = end ? [] : undefined;
    for (const e of end ? [] : ends) {
      try {
        found = readReplies(body(e), keys);
        end = e;
        break;
      } catch {}
    }
    if (found && !hub && !found.every(known)) {
      code = true;
      continue;
    }
    if (found) {
      asked.push(...found);
      // No closing fence: what follows the JSON is text, or opens other code.
      if (found.length && (end[0] === raw.length || /^[^\s`]/.test(raw.slice(end[1])))) end = [0, start + raw.slice(start, end[0]).lastIndexOf("}") + 1];
    } else {
      end = ends.find((e) => /[}\]]$/.test(body(e))) || ends[0];
      problem ||= unread(body(end));
    }
    kept.push(raw.slice(from, m.index).trimEnd());
    from = fence.lastIndex = end[1];
  }
  // The fence was forgotten altogether.
  const rest = raw.slice(from), bare = rest.match(loose);
  let found;
  try {
    found = bare && readReplies(bare[0], keys);
  } catch {
    problem ||= unread(bare[0]);
  }
  if (!bare || (found && !found.every(known))) kept.push(rest);
  else {
    asked.push(...(found || []));
    kept.push(rest.slice(0, bare.index), rest.slice(bare.index + bare[0].length));
  }
  return { asked, problem, text: kept.map((t) => t.trim()).filter(Boolean).join("\n\n") };
}
function unread(body) {
  try {
    readReplies(body, keys);
  } catch (e) {
    return "Khối hub không đọc được: " + clean(e.message).slice(0, 400) + ".";
  }
}
// One turn can hold several answers. Every text and request counts. When the
// user spoke in between, only the newest answer can propose an edit.
export function splitReply(raw, newest = true) {
  const parts = (Array.isArray(raw) ? raw : [raw]).map(splitOne), all = parts.flatMap((p) => p.asked);
  const every = (key) => [...new Map(all.flatMap((v) => list(v[key])).map((x) => [JSON.stringify(x), x])).values()];
  return {
    text: parts.map((p) => p.text).filter(Boolean).join("\n\n"),
    problem: parts.map((p) => p.problem).filter(Boolean).join("\n"),
    send: every("send"), spawn: every("spawn"), remember: every("remember"),
    title: all.findLast((v) => typeof v.title === "string")?.title,
    edit: list((newest ? parts.at(-1).asked : all).findLast((v) => v.edit)?.edit).find((v) => typeof v !== "object" || Object.keys(v).length),
  };
}
