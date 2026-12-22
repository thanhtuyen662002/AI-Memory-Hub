import { spawn, execFileSync } from "node:child_process";
import { createInterface } from "node:readline";
import { randomBytes, scrypt, createHash, createHmac } from "node:crypto";
import {
  readFileSync,
  writeFileSync,
  existsSync,
  unlinkSync,
  renameSync,
} from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import { seal, open } from "./log.mjs";
const ssh = join(
  process.env.SystemRoot || "C:\\Windows",
  "System32",
  "OpenSSH",
);
const hex = () => randomBytes(32).toString("hex");
const file = (d, n) => readFileSync(join(d, n), "utf8").trim();
const validId = (id) => typeof id === "string" && /^[a-f0-9-]{36}$/.test(id);
const opts = (dir, ip, key, user) => [
  "-F",
  "none",
  "-o",
  "GlobalKnownHostsFile=none",
  "-T",
  "-a",
  "-i",
  key,
  "-o",
  "BatchMode=yes",
  "-o",
  "ConnectTimeout=10",
  "-o",
  "IdentitiesOnly=yes",
  "-o",
  "StrictHostKeyChecking=yes",
  "-o",
  "HostKeyAlgorithms=ssh-ed25519",
  "-o",
  'UserKnownHostsFile="' +
    join(dir, "oracle_hosts").replaceAll("\\", "/") +
    '"',
  "-o",
  "ServerAliveInterval=15",
  "-o",
  "ServerAliveCountMax=2",
  user + "@" + ip,
];
export async function authorize(dir, id, publicKey = "remove") {
  if (!validId(id)) throw Error("Mã không hợp lệ.");
  const { ip, key, member } = JSON.parse(file(dir, "profile.json"));
  if (member) throw Error("Cần quyền quản trị.");
  const child = spawn(
    join(ssh, "ssh.exe"),
    [
      ...opts(dir, ip, key, "opc"),
      "sudo -n bash /opt/ai-memory-hub/current/server/authorize.sh",
    ],
    { windowsHide: true, stdio: ["pipe", "ignore", "ignore"], timeout: 20000 },
  );
  child.stdin.on("error", () => {});
  const result = new Promise((resolve, reject) => {
    child.on("error", reject);
    child.once("close", (code) =>
      code === 0
        ? resolve()
        : reject(Error("Không cập nhật được quyền kết nối VPS.")),
    );
  });
  child.stdin.end(id + " " + publicKey + "\n");
  await result;
}
export async function invitation(dir, invite) {
  const { ip } = JSON.parse(file(dir, "profile.json"));
  const tmp = join(dir, "link-" + hex());
  try {
    execFileSync(
      join(ssh, "ssh-keygen.exe"),
      ["-q", "-t", "ed25519", "-f", tmp, "-N", "", "-C", "memory-hub"],
      { windowsHide: true, stdio: "ignore" },
    );
    const pub = readFileSync(tmp + ".pub", "utf8").split(" ")[1];
    await authorize(dir, invite.id, pub);
    return JSON.stringify({
      kind: "company-v1",
      ip,
      known: file(dir, "oracle_hosts"),
      link: readFileSync(tmp, "base64"),
      ...invite,
    });
  } finally {
    for (const n of [tmp, tmp + ".pub"]) if (existsSync(n)) unlinkSync(n);
  }
}
export class MemberLink {
  constructor(dir, ip) {
    this.dir = dir;
    this.ip = ip;
    this.wait = new Map();
    this.seq = 0;
  }
  connect() {
    const child = (this.child = spawn(
      join(ssh, "ssh.exe"),
      [
        ...(this.port
          ? ["-p", String(this.port), "-o", "HostKeyAlias=" + this.ip]
          : []),
        ...opts(this.dir, this.ip, join(this.dir, "link.key"), "aimh-link"),
      ],
      { windowsHide: true, stdio: ["pipe", "pipe", "ignore"] },
    ));
    child.stdin.on("error", () => {});
    const done = () => {
      if (this.child !== child) return;
      this.child = null;
      for (const w of this.wait.values()) w(null);
    };
    child.on("error", done);
    child.once("close", done);
    const lines = createInterface({ input: child.stdout });
    lines.on("line", (s) => {
      try {
        const v = JSON.parse(s);
        this.wait.get(v.seq)?.(v);
      } catch {
        child.kill();
      }
    });
  }
  async call(path, body, token = "") {
    if (!this.child) this.connect();
    const seq = ++this.seq;
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => {
        this.child?.kill();
        this.wait.get(seq)?.(null);
      }, 45000);
      this.wait.set(seq, (v) => {
        this.wait.delete(seq);
        clearTimeout(t);
        if (!v) reject(Error("Không vào được VPS. Kiểm tra mạng rồi thử lại. Nếu bạn đang mở tệp mời, lời mời có thể đã bị hủy: hãy xin tệp mới."));
        else
          resolve(
            new Response(v.body, {
              status: v.status,
              headers: { "content-type": "application/json" },
            }),
          );
      });
      this.child.stdin.write(JSON.stringify({ seq, path, body, token }) + "\n");
    });
  }
  close() {
    this.child?.kill();
  }
}
export async function account(call, data) {
  const r = await call("/api/account", JSON.stringify(data));
  const result = await r.json().catch(() => ({}));
  if (!r.ok) throw Error(result.error || "Kết nối tài khoản thất bại.");
  return result;
}
export async function authenticate(
  call,
  { op, email, password },
  id = "owner",
  ticket,
  vaultKey,
) {
  if (
    !["login", "register"].includes(op) ||
    typeof password !== "string" ||
    password.length < 10 ||
    password.length > 256
  )
    throw Error("Mật khẩu cần từ 10 đến 256 ký tự.");
  email = String(email).trim().toLowerCase();
  const login = op === "login";
  const challenge = login
    ? (await account(call, { op: "challenge", id })).challenge
    : "";
  const master = await promisify(scrypt)(
    password,
    "hub:account:v1:" + id + ":" + email,
    32,
    { N: 65536, r: 8, p: 2, maxmem: 128 * 1024 * 1024 },
  );
  const key = createHmac("sha256", master).update("vault").digest();
  const verifier = createHmac("sha256", master).update("login").digest("hex");
  const proof = login
    ? createHmac("sha256", createHash("sha256").update(verifier).digest())
        .update(challenge)
        .digest("hex")
    : verifier;
  const v = { id, kind: "company-v1" };
  const wrapped =
    !login && id !== "owner" ? seal(key, v, vaultKey || hex()) : undefined;
  const r = await account(call, {
    op,
    email,
    proof,
    challenge,
    wrapped,
    id,
    ticket,
  });
  if (id === "owner") return { email: r.email };
  const vault = open(key, { ...v, blob: r.wrapped });
  if (![vault, r.access].every((x) => /^[0-9a-f]{64}$/.test(x)))
    throw Error("Khóa dữ liệu nhận từ VPS không hợp lệ. Thử lại sau ít phút.");
  return { email: r.email, vault, access: r.access };
}
// On the disk before it takes the place of the old one, so a power cut leaves
// one of the two and never an empty file.
export function replaceFile(dir, name, data) {
  const tmp = join(dir, name + ".next");
  writeFileSync(tmp, data, { mode: 0o600, flush: true });
  renameSync(tmp, join(dir, name));
}
export function checkProfile(base) {
  if (
    [
      "profile.json",
      "vault.key",
      "access",
      "work.db",
      "link.key",
      "oracle_hosts",
      "enrolled",
    ].some((n) => existsSync(join(base, n)))
  )
    throw Error("Máy đã có hồ sơ. Không ghi đè dữ liệu cũ.");
}
export async function enroll(base, raw, password, op, direct, recovery) {
  const { kind, id, ip, link, known, email, ticket } = JSON.parse(raw);
  if (
    kind !== "company-v1" ||
    !validId(id) ||
    !/^(?:\d{1,3}\.){3}\d{1,3}$/.test(ip) ||
    typeof known !== "string" ||
    !known.startsWith(ip + " ssh-ed25519 ") ||
    !/^[\w+/]{68}$/.test(known.split(" ")[2]) ||
    /[\n\r]/.test(known)
  )
    throw Error("Tệp mời chưa đúng.");
  checkProfile(base);
  const client = new MemberLink(base, ip);
  const created = [];
  const save = (name, value) => {
    writeFileSync(join(base, name), value, { flag: "wx", mode: 0o600 });
    created.push(name);
  };
  try {
    save("link.key", Buffer.from(link, "base64"));
    save("oracle_hosts", known + "\n");
    const result = await authenticate(
      client.call.bind(client),
      { op, email, password },
      id,
      ticket,
      recovery?.vault,
    );
    if (recovery) {
      if (result.vault !== recovery.vault)
        throw Error("Khóa nhận từ VPS không khớp dữ liệu chung. Chưa ghép máy này.");
      await recovery.verify((path, data) =>
        client.call(path, data, result.access),
      );
    }
    save("vault.key", result.vault);
    save("access", result.access);
    save("enrolled", String(Date.now() + 60000));
    save(
      "profile.json",
      JSON.stringify({ member: id, email: result.email, ip, direct }),
    );
  } catch (e) {
    for (const n of created.reverse()) unlinkSync(join(base, n));
    throw e;
  } finally {
    client.close();
  }
}
