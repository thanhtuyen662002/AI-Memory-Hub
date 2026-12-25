// Which turn a file or a note came from. The end of every turn on this PC says
// in one row where it worked, with which sessions and at which commit. The rest
// is in the rows of the turn itself. None of it leaves the PC.
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { notesOf } from "./memory.mjs";

const text = (file) => readFileSync(file, "utf8").trim();
// The commit a folder stands on. Only read, no program of Git starts.
export function commitOf(folder) {
  try {
    let at = resolve(folder);
    while (!existsSync(join(at, ".git"))) {
      if (dirname(at) === at) return;
      at = dirname(at);
    }
    let git = join(at, ".git");
    // A linked work folder keeps its own HEAD and shares the rest.
    if (statSync(git).isFile()) git = resolve(at, text(git).replace(/^gitdir:\s*/, ""));
    const head = text(join(git, "HEAD")), ref = /^ref: (refs\/[^\s]+)$/.exec(head)?.[1];
    if (!ref) return /^[0-9a-f]{40,64}$/.test(head) ? head : undefined;
    if (ref.split("/").includes("..")) return;
    const common = existsSync(join(git, "commondir")) ? resolve(git, text(join(git, "commondir"))) : git;
    for (const dir of [git, common]) if (existsSync(join(dir, ref))) return text(join(dir, ref));
    return text(join(common, "packed-refs")).split(/\r?\n/).find((line) => line.endsWith(" " + ref))?.split(" ")[0];
  } catch {}
}
const same = (p) => p.replaceAll("\\", "/").toLowerCase();
const most = 20;
// The turn that ended with `end`, in what the owner wants to know of it.
function turn(log, end) {
  const rows = log.rows(end.task), run = end.run;
  // The window with full rights has no turns of its own: all of it is one.
  const own = rows.filter((e) => (end.window ? e.at <= end.at : run && e.run === run)), people = new Map(), tests = own.filter((e) => e.type === "test");
  for (const e of own) if (["answer", "import"].includes(e.type) && (e.alias || e.source) && e.role !== "user" && e.source !== "Bạn") {
    const name = e.helper?.name || e.alias || e.source;
    people.set(name, { name, agent: e.source, model: e.reported || e.tuning?.model || people.get(name)?.model });
  }
  const undone = rows.some((e) => e.type === "undone" && e.ref === end.id);
  return {
    id: end.id, task: end.task, at: end.at, pc: end.pc, state: end.state,
    title: rows.findLast((e) => e.type === "rename")?.text || rows.find((e) => e.title)?.title || "Cuộc trò chuyện",
    people: [...people.values()], files: end.saved || [], ...end.trace,
    ...(tests.length && { test: { ok: tests.at(-1).ok === true, text: String(tests.at(-1).text || "").slice(0, 300) } }),
    ...(undone && { undone }), ...(end.window && { window: true }),
  };
}
const ends = (log, project) => log.of(project).filter((e) => e.type === "finish").reverse();
// `path`: the turns that changed this file. `note`: the one a note is from.
// `id`: one turn. Without them: the files that were changed, the last one first.
export function traced(log, project, { path, note, id }) {
  const all = ends(log, project);
  if (id) return { turns: all.filter((e) => e.id === id).map((e) => turn(log, e)) };
  if (note) {
    const n = notesOf(log, project).find((x) => x.id === note), from = n?.origin && log.events.get(n.origin);
    // A note is kept with the message, or with the answer, it came from.
    const run = from ? from.run || from.id : n?.origin, end = run && all.find((e) => e.run === run);
    return { turns: end ? [turn(log, end)] : [], ...(n && { by: n.by, at: n.at, machine: !end && !!n.chat && !log.rows(n.chat).length }) };
  }
  if (path) return { turns: all.filter((e) => e.saved?.some((p) => same(p) === same(path))).slice(0, most).map((e) => turn(log, e)) };
  const files = new Map();
  for (const e of all) for (const p of Array.isArray(e.saved) ? e.saved : []) {
    const old = files.get(same(p));
    if (old) old.turns++;
    else files.set(same(p), { path: p, at: e.at, turns: 1 });
  }
  return { files: [...files.values()].slice(0, 500), count: files.size };
}
