import { checkSize, guard, revision } from "./files.mjs";

// The last edits of a project with the text from before, and drafts that were
// not saved. Sealed like the project itself and never part of a sync.
const SAVES = 5, DRAFTS = 3;
const at = (kind, project) => kind + project.slice("work".length);
const saves = (s, project) => s.load(at("saves", project), []);
export const drafts = (s, project) => s.load(at("drafts", project), []);

// Writes an edit into the stored project. `next` holds the changed files only,
// so files the AIs never saw stay as they are.
export function saveEdit(s, project, id, next, expected) {
  const source = s.load(project, []);
  if (expected) guard(revision(source)===expected,"Tệp gốc đã đổi. Chưa lưu.");
  const files = new Map(source.map((f) => [f.path, f.text]));
  const edit = next.map(({ path, text }) => ({ path, before: files.get(path) ?? null, after: text }));
  for (const f of next) files.set(f.path, f.text);
  const all = checkSize([...files].map(([path, text]) => ({ path, text })));
  // The way back exists before the project changes.
  const previous=saves(s,project);
  s.save(at("saves", project), [{ id, at: Date.now(), files: edit }, ...previous].slice(0, SAVES));
  try { s.save(project, all); }
  catch (e) { s.save(at("saves",project),previous); throw e; }
  return revision(all);
}
// The source of truth is the sealed, reviewed draft, never the page or AI output.
// Keep verification and replacement synchronous. A second click sees the receipt.
// `anyway`: the owner read what the reviewers object to and saves it all the
// same. Never past a failed test, a missing part or a file outside the plan.
export const savable = (d, anyway) => !!d && (d.ready ? !d.open.length
  : anyway===true && d.savable===true && d.open.every(p=>p.kind==="review"));
export function saveReviewed(s, project, id, anyway) {
  const done=saves(s,project).find(x=>x.id===id);
  if (done) {
    const current=s.load(project,[]);
    guard(!done.undone && done.files.every(f=>current.find(x=>x.path===f.path)?.text===f.after),"Tệp gốc đã đổi. Chưa lưu.");
    return done.files.map(f=>f.path);
  }
  const d=drafts(s,project).find(x=>x.id===id);
  guard(savable(d,anyway) && d.plan.hubTools && d.files.length,"Không còn bản nháp đã soát để lưu.");
  guard(d.files.length<=500,"Quá 500 tệp thay đổi. Không thể lưu.");
  const current=s.load(project,[]);
  guard(revision(current)===d.base,"Tệp gốc đã đổi. Chưa lưu, hãy lập lại kế hoạch.");
  for (const f of d.files) {
    guard(typeof f.after==="string","Không được xóa hoặc đổi tên "+f.path);
    guard((current.find(x=>x.path===f.path)?.text ?? null)===f.before,"Tệp gốc đã đổi. Chưa lưu.");
  }
  saveEdit(s,project,id,d.files.map(f=>({path:f.path,text:f.after})),d.base);
  dropDraft(s,project,id);
  return d.files.map(f=>f.path);
}
export function undo(s, project, id) {
  const list = saves(s, project), save = list.find((x) => x.id === id);
  guard(save, "Không còn bản trước của lần lưu này. Hub giữ 5 lần lưu gần nhất.");
  if(save.disk) return s.undoDisk(project,save,list);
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
    files: x.files.filter(f=>!f.implicit).map(({ path, before, after, masked, action, from, preview }) => ({ path, before, after, ...(masked && {masked}), ...(action && {action,from,preview}) })),
    ...(draft && { problems: x.problems }),
  };
}
