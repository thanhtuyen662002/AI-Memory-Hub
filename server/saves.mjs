import { checkSize, guard, revision } from "./files.mjs";

// The last edits of a project with the text from before, and drafts that were
// not saved. Sealed like the project itself and never part of a sync.
const SAVES = 5, DRAFTS = 3;
const at = (kind, project) => kind + project.slice("work".length);
const saves = (s, project) => s.load(at("saves", project), []);
export const drafts = (s, project) => s.load(at("drafts", project), []);

// Writes an edit into the stored project. `next` holds the changed files only,
// so files the AIs never saw stay as they are.
export function saveEdit(s, project, id, next) {
  const files = new Map(s.load(project, []).map((f) => [f.path, f.text]));
  const edit = next.map(({ path, text }) => ({ path, before: files.get(path) ?? null, after: text }));
  for (const f of next) files.set(f.path, f.text);
  const all = checkSize([...files].map(([path, text]) => ({ path, text })));
  // The way back exists before the project changes.
  s.save(at("saves", project), [{ id, at: Date.now(), files: edit }, ...saves(s, project)].slice(0, SAVES));
  s.save(project, all);
  return revision(all);
}
export function undo(s, project, id) {
  const list = saves(s, project), save = list.find((x) => x.id === id);
  guard(save, "Không còn bản trước của lần lưu này. Hub giữ 5 lần lưu gần nhất.");
  const old = s.load(project, []), files = new Map(old.map((f) => [f.path, f.text]));
  const not = (side) => save.files.filter((f) => (files.get(f.path) ?? null) !== f[side]).map((f) => f.path);
  // The answer to the first press may have been lost on its way, or its second write failed.
  if (save.undone || !not("before").length) return { revision: revision(old) };
  const stale = not("after");
  if (stale.length) throw Object.assign(Error("Chưa hoàn tác. Tệp đã đổi sau lần lưu đó: " + stale.join(", ")), { stale });
  for (const f of save.files)
    if (f.before === null) files.delete(f.path);
    else files.set(f.path, f.before);
  const all = checkSize([...files].map(([path, text]) => ({ path, text })));
  // Marked only when it is true. The other way round a full disk would make the next press say "done".
  s.save(project, all);
  save.undone = true;
  s.save(at("saves", project), list);
  return { revision: revision(all) };
}

// `from`: the older draft this one continues. That of a `running` build may
// still be saved, so it pushes nothing out yet.
export function keepDraft(s, project, draft, from, running) {
  const others = drafts(s, project).filter((d) => d.id !== draft.id && d.id !== from);
  s.save(at("drafts", project), [{ ...draft, at: Date.now() }, ...others].slice(0, DRAFTS + (running ? 1 : 0)));
}
export function dropDraft(s, project, ...ids) {
  s.save(at("drafts", project), drafts(s, project).filter((d) => !ids.includes(d.id)));
  return { ok: true };
}
export function changes(s, project, { save, draft }) {
  const x = save ? saves(s, project).find((x) => x.id === save) : drafts(s, project).find((x) => x.id === draft);
  guard(x, save ? "Không còn bản trước của lần lưu này. Hub giữ 5 lần lưu gần nhất." : "Không còn bản nháp này. Hub giữ 3 bản gần nhất.");
  return {
    files: x.files.map(({ path, before, after }) => ({ path, before, after })),
    ...(draft && { problems: x.problems }),
  };
}
