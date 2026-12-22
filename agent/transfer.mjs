import { join } from "node:path";
import { existsSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { randomBytes, scryptSync } from "node:crypto";
import { open, seal } from "./log.mjs";
import { dir } from "./client.mjs";
const derive = (word, salt) =>
  scryptSync(word, salt, 32, { N: 65536, maxmem: 128 * 1024 * 1024 });
export function pack(base, word) {
  if (word.length < 10) throw Error("Cần tối thiểu 10 ký tự.");
  const file = (n) => readFileSync(join(base, n), "utf8").trim();
  const { ip } = JSON.parse(file("profile.json").replace(/^\uFEFF/, ""));
  const x = { id: randomBytes(16).toString("hex"), kind: "pair-v1" };
  x.blob = seal(derive(word, x.id), x, {
    ip,
    access: file("access"),
    vault: file("vault.key"),
    known: file("oracle_hosts"),
  });
  return JSON.stringify(x);
}
export function unpack(base, word, raw, key) {
  if (!existsSync(key)) throw Error("Không tìm thấy khóa SSH cục bộ.");
  if (
    ["vault.key", "access", "work.db", "profile.json"].some((n) =>
      existsSync(join(base, n)),
    )
  )
    throw Error("Máy đã có hồ sơ. Không ghi đè dữ liệu cũ.");
  const x = JSON.parse(raw);
  if (x.kind !== "pair-v1" || !/^\w{32}$/.test(x.id) || raw.length > 16384)
    throw Error("Sai định dạng ghép máy.");
  const v = open(derive(word, x.id), x);
  if (
    ![v.access, v.vault].every((t) => /^[a-f0-9]{64}$/.test(t)) ||
    !/^\d+\.\d+\.\d+\.\d+$/.test(v.ip) ||
    !v.known.includes("ssh-ed25519")
  )
    throw Error("Thông tin không đúng định dạng.");
  mkdirSync(base, { recursive: true });
  for (const [n, t] of Object.entries({
    access: v.access,
    "vault.key": v.vault,
    oracle_hosts: v.known + "\n",
    "profile.json": JSON.stringify({ ip: v.ip, key }),
  }))
    writeFileSync(join(base, n), t, { flag: "wx", mode: 0o600 });
}
if (import.meta.main) {
  const [op, path, key] = process.argv.slice(2);
  const word = readFileSync(0, "utf8").replace(/[\r\n]+$/, "");
  if (op === "export")
    writeFileSync(path, pack(dir, word), { flag: "wx", mode: 0o600 });
  else if (op === "import") unpack(dir, word, readFileSync(path, "utf8"), key);
  else throw Error("Unknown operation");
  console.log("Hoàn tất. Khóa SSH riêng không nằm trong gói.");
}
