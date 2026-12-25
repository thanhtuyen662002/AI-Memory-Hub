// The owner starts anew: every conversation, note, suggestion and digest from
// before goes, on the VPS and on each machine. The website writes one row about
// it. A machine that was off does its part when it hears of it. Folders, source
// code and signed-in accounts stay, and the list of projects if the owner wants.
import { existsSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { stable } from "./log.mjs";

const home = "Cá nhân", place = stable("workspace:" + home);
// It looks like any other row about a project, so an older Hub passes it on.
export const wipeRow = (projects) => [place, { project: home, type: "project", wipe: true, ...(projects === true && { projects }) }];
// The rows of projects from before the owner let all of them go. They just go,
// so nobody has to hear of it, and a project of the same name can begin anew.
export function former(log) {
  const at = log.rows(place).findLast((e) => e.wipe === true && e.projects === true)?.at;
  return at ? log.all.filter((e) => e.type === "project" && e.task !== place && e.at <= at) : [];
}
const asked = (log) => log.rows(place).findLast((e) => e.wipe === true && e.type === "project")?.at || 0;
const done = (log) => log.db.prepare("SELECT v FROM meta WHERE k='wiped'").get()?.v || 0;
export const wipeDue = (log) => asked(log) > done(log);

// All that began before. A digest goes with its conversation, and names one that
// only another machine has.
export function doomed(log, at) {
  const list = new Map();
  for (const [task, rows] of log.events.tasks) {
    const all = [...rows.values()];
    if (all.some((e) => e.type === "project") || !all.some((e) => e.at <= at)) continue;
    list.set(task, all.find((e) => e.project)?.project || home);
  }
  for (const e of log.all) {
    if (e.type !== "digest" || !(list.has(e.task) || list.has(e.chat) || log.deleted.has(e.chat))) continue;
    for (const task of [e.task, e.chat]) if (typeof task === "string" && !log.deleted.has(task)) list.set(task, e.project);
  }
  return list;
}
const pause = (ms) => new Promise((next) => (ms ? setTimeout(next, ms) : setImmediate(next)));
// The file gets no smaller by itself, and what was deleted would stay in it.
// The search by meaning is not used on the VPS. Its trigger outlives the table,
// and then nothing can be deleted any more.
export const dropIndex = (db) => db.exec("DROP TRIGGER IF EXISTS e5_purge; DROP TABLE IF EXISTS e5");
export const compact = (db) => db.exec("VACUUM; PRAGMA wal_checkpoint(TRUNCATE)");
// What the programs of the Hub's own accounts wrote about their talks. The
// sign-in lies beside it. The folders of Windows itself are never touched.
const talks = [".codex/sessions", ".codex/archived_sessions", ".codex/history.jsonl", ".claude/projects", ".claude/history.jsonl",
  ".gemini/antigravity-cli/brain", ".gemini/antigravity-cli/conversations", ".gemini/antigravity-cli/implicit"];
function forgetTalks(dir) {
  const root = join(dir, "ai");
  if (!existsSync(root)) return;
  for (const e of readdirSync(root, { withFileTypes: true }))
    if (e.isDirectory()) for (const path of talks) rmSync(join(root, e.name, path), { recursive: true, force: true });
}
// Nearly everything goes. So the few rows that stay are set aside and the table
// is emptied at once, which takes a moment where row by row takes minutes. All of
// it or nothing: `more` belongs to the same step.
export function strip(db, table, tasks, more) {
  // Its trigger would go through every row. The search indexes again what is left.
  const purge = table === "log" && db.prepare("SELECT sql FROM sqlite_master WHERE name='e5_purge'").get()?.sql;
  db.exec("PRAGMA secure_delete=FAST; BEGIN IMMEDIATE");
  try {
    db.exec("CREATE TEMP TABLE gone(task TEXT PRIMARY KEY)");
    if (purge) db.exec("DROP TRIGGER e5_purge");
    const put = db.prepare("INSERT OR IGNORE INTO gone VALUES(?)");
    for (const task of tasks) put.run(task);
    db.exec("CREATE TEMP TABLE kept AS SELECT * FROM main." + table + " WHERE task NOT IN (SELECT task FROM gone) ORDER BY rowid;" +
      "DELETE FROM main." + table + "; INSERT INTO main." + table + " SELECT * FROM kept ORDER BY rowid; DROP TABLE kept; DROP TABLE gone");
    if (purge) db.exec("DELETE FROM e5; " + purge);
    more?.();
    db.exec("COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  } finally {
    db.exec("PRAGMA secure_delete=ON");
  }
}
export const doomedNow = (log) => doomed(log, asked(log));
export async function wipe(log, own) {
  const at = asked(log), list = [...doomed(log, at)], { db } = log;
  const ends = list.map(([task, project]) => log.make(task, { project, type: "erased" }, { kind: "delete" }));
  if (!own) dropIndex(db);
  if (ends.length) {
    strip(db, "log", list.map(([task]) => task), () => {
      for (const x of ends) log.save(x);
    });
    for (const [i, x] of ends.entries()) {
      log.apply(x);
      if (i % 50 === 49) await pause();
    }
    log.notify();
  }
  if (own) forgetTalks(log.dir);
  // A daily copy that is being written still has everything.
  while (log.saving) await pause(50);
  const copies = join(log.dir, "backups");
  if (existsSync(copies)) for (const n of readdirSync(copies)) if (/^\d{4}-\d\d-\d\d\.sqlite$/.test(n)) rmSync(join(copies, n));
  compact(log.db);
  await log.snapshot(true);
  log.db.prepare("INSERT INTO meta VALUES('wiped',?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").run(at);
  return list.length;
}
