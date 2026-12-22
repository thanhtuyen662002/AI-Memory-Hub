import { DatabaseSync, backup } from "node:sqlite"; import { readdirSync, mkdirSync, existsSync } from "node:fs";
process.umask(0o077); const root = "/var/lib/finora-web/rooms", out = "/var/backups/finora-web/rooms-" + new Date().toISOString().replace(/\D/g, "").slice(0, 14); mkdirSync(out, { recursive: true, mode: 0o700 }); let n = 0;
for (const d of readdirSync(root)) { const f = root + "/" + d + "/events.db"; if (!existsSync(f)) continue; const db = new DatabaseSync(f, { readOnly: true }); await backup(db, out + "/" + d + ".db"); db.close(); const c = new DatabaseSync(out + "/" + d + ".db", { readOnly: true }); if (c.prepare("PRAGMA integrity_check").get().integrity_check !== "ok") throw Error("bad copy"); c.close(); n++; }
console.log("rooms backed up:", n, out);
