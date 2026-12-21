import { DatabaseSync, backup } from "node:sqlite";
import { join, resolve } from "node:path";
import { readFileSync, existsSync, mkdirSync, copyFileSync } from "node:fs";
import { Log } from "./log.mjs";
import { dir } from "./client.mjs";
// Rebuild into a new directory; a verified dry run never replaces the live vault.
export async function recover(snapshot, base, target) {
  if (existsSync(target)) throw Error("Đích phải là thư mục mới.");
  const source = new DatabaseSync(snapshot, { readOnly: true });
  try {
    if (source.prepare("PRAGMA integrity_check").get().integrity_check !== "ok")
      throw Error("Bản sao lỗi.");
    mkdirSync(target, { recursive: true });
    copyFileSync(join(base, "vault.key"), join(target, "vault.key"));
    await backup(source, join(target, "work.db"));
  } finally {
    source.close();
  }
  const db = new DatabaseSync(join(base, "work.db"), { readOnly: true });
  const clean = new Log(target);
  try {
    for (const { body } of db.prepare("SELECT body FROM log").iterate()) {
      const x = JSON.parse(body);
      if (x.kind === "delete") clean.record(x, x.seq || null);
    }
    clean.db.prepare("UPDATE meta SET v=0 WHERE k='cursor'").run();
    return clean.events.size;
  } finally {
    db.close();
    clean.db.close();
  }
}
if (import.meta.main) {
  const source = resolve(process.argv[2]);
  const destination = join(dir, "recovery-" + Date.now());
  const n = await recover(source, dir, destination);
  console.log(
    "Bản khôi phục cô lập · " +
      n +
      " sự kiện. Đối soát với VPS trước khi mở lại.",
  );
  console.log(destination);
}
