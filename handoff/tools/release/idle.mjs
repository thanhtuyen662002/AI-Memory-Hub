import { DatabaseSync } from "node:sqlite";
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

// Check only the lease metadata. No decryption or account lookup.
export function hasActiveRun(root) {
  if (!existsSync(root)) return false;
  for (const dir of readdirSync(root, { withFileTypes: true })) {
    if (!dir.isDirectory() || !/^[a-f0-9-]{36}$/.test(dir.name)) continue;
    const file = join(root, dir.name, "events.db");
    if (!existsSync(file)) continue;
    const db = new DatabaseSync(file, { readOnly: true });
    try {
      if (db.prepare("SELECT 1 FROM claims WHERE expires > ? LIMIT 1").get(Date.now()))
        return true;
    } finally {
      db.close();
    }
  }
  return false;
}

if (hasActiveRun("/var/lib/finora-web/rooms")) {
  console.error("FINORA_BUSY: Hoãn triển khai vì còn lượt đang chạy. Dịch vụ vẫn hoạt động.");
  process.exitCode = 75;
}
console.log("idle check finished, exit", process.exitCode ?? 0);
