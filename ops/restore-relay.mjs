import { DatabaseSync, backup } from "node:sqlite";
import { existsSync } from "node:fs";
const [source, live, out] = process.argv.slice(2);
if (!source || !live || !out || existsSync(out))
  throw Error("Provide snapshot, current DB and a NEW output path");
const old = new DatabaseSync(source, { readOnly: true });
const current = new DatabaseSync(live, { readOnly: true });
if (old.prepare("PRAGMA integrity_check").get().integrity_check !== "ok")
  throw Error("Invalid backup");
await backup(old, out);
const db = new DatabaseSync(out);
db.exec("PRAGMA secure_delete=ON;BEGIN IMMEDIATE");
try {
  for (const { task } of current.prepare("SELECT task FROM erased").iterate()) {
    db.prepare("DELETE FROM events WHERE task=?").run(task);
    db.prepare("DELETE FROM claims WHERE task=?").run(task);
    db.prepare("INSERT OR IGNORE INTO erased VALUES(?)").run(task);
    const t = current
      .prepare("SELECT * FROM events WHERE task=? AND kind='delete'")
      .get(task);
    if (!t) throw Error("Tombstone missing");
    db.prepare(
      "INSERT INTO events(seq,id,task,device,kind,base,blob) VALUES(?,?,?,?,?,?,?)",
    ).run(t.seq, t.id, t.task, t.device, t.kind, t.base, t.blob);
  }
  db.exec("COMMIT");
  console.log(db.prepare("PRAGMA integrity_check").get());
} finally {
  db.close();
  old.close();
  current.close();
}
