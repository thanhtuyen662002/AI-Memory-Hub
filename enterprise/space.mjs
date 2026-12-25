// How much of the disk of the VPS one person may take. The administrator has no
// share of their own to keep to, only the disk itself.
import { existsSync, readdirSync, statSync, statfsSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { stored } from "../agent/attachments.mjs";

export const share = 2 * 1024 ** 3;
// Below this nobody gets more: a full disk would stop the Hub for everyone.
const reserve = 4 * 1024 ** 3;

// The file never gets smaller, but what was deleted leaves room in it.
const pages = (db) => {
  const of = (name) => Object.values(db.prepare("PRAGMA " + name).get())[0];
  return (of("page_count") - of("freelist_count")) * of("page_size");
};
const copies = (dir) => {
  const folder = join(dir, "backups");
  return existsSync(folder)
    ? readdirSync(folder).filter((n) => /^\d{4}-\d\d-\d\d\.sqlite$/.test(n)).sort()
      .map((n) => ({ path: join(folder, n), size: statSync(join(folder, n)).size }))
    : [];
};
export const dropCopies = (dir) => copies(dir).forEach((f) => unlinkSync(f.path));
const sum = (list) => list.reduce((n, f) => n + f.size, 0);
// Conversations and the search by meaning, the queue of the machines, files and pictures.
const live = ({ hub, ledger }) => pages(hub.log.db) + pages(ledger.db) + stored(hub.log);
export const used = (r) => live(r) + sum(copies(r.hub.log.dir));
// Of somebody who is not here now, so nothing has to be opened.
export function onDisk(dir) {
  if (!existsSync(dir)) return 0;
  return sum(copies(dir)) + ["work.db", "events.db", "attachments.db"]
    .reduce((n, name) => n + (existsSync(join(dir, name)) ? statSync(join(dir, name)).size : 0), 0);
}

const scarce = (dir) => {
  const disk = statfsSync(dir);
  return disk.bavail * disk.bsize < Math.min(reserve, (disk.blocks * disk.bsize) / 50);
};
// Why nothing more fits, or "" when there is room.
export function full(r, unlimited) {
  if (scarce(r.hub.log.dir)) return "Ổ đĩa của VPS sắp đầy. Người quản trị cần dọn bớt chỗ.";
  if (unlimited) return "";
  const now = live(r), old = copies(r.hub.log.dir);
  // Older daily copies give way before a conversation does. The newest one stays.
  while (old.length > 1 && now + sum(old) >= share) unlinkSync(old.shift().path);
  return now + sum(old) >= share ? "Đã dùng hết 2 GB trên web." : "";
}
// The most that files and pictures may take together.
export const forFiles = (r, unlimited) =>
  scarce(r.hub.log.dir) ? 0 : unlimited ? Infinity : share - used(r) + stored(r.hub.log);
