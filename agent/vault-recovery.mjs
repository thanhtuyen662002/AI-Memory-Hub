import { createHash, randomBytes, scrypt } from "node:crypto";
import { promisify } from "node:util";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { isIPv4 } from "node:net";
import { open, seal } from "./log.mjs";
import { connect } from "./vps.mjs";

const kind = "hub-owner-recovery-v1";
const validKey = (s) => typeof s === "string" && /^[a-f0-9]{64}$/.test(s);
const digest = (text) => createHash("sha256").update(text).digest("hex");
export const revision = (raw) => (raw === null ? "none" : digest(raw));
function hostKey(known) {
  const pub = known.trim().split(/\s+/);
  if (pub[1] !== "ssh-ed25519" || !/^[A-Za-z0-9+/]{68}$/.test(pub[2]))
    throw Error("Dấu vân tay máy chủ không hợp lệ.");
  return Buffer.from(pub[2], "base64");
}
async function derive(password, salt) {
  if (
    typeof password !== "string" ||
    password.trim().length < 10 ||
    password.length > 256
  )
    throw Error("Mật khẩu khôi phục cần từ 10 đến 256 ký tự.");
  return promisify(scrypt)(password, kind + ":" + salt, 32, {
    N: 131072,
    r: 8,
    p: 2,
    maxmem: 192 * 1024 * 1024,
  });
}
function meta(known, salt) {
  return { kind, id: salt, task: digest(hostKey(known)) };
}
export async function wrapVault(known, password, vault) {
  if (!validKey(vault)) throw Error("Không đọc được khóa dữ liệu trên máy này.");
  if (
    typeof password !== "string" ||
    password !== password.trim() ||
    new Set(password).size < 6
  )
    throw Error(
      "Chọn mật khẩu khôi phục khó đoán, không có khoảng trắng ở đầu hoặc cuối.",
    );
  const salt = randomBytes(32).toString("hex");
  const key = await derive(password, salt);
  try {
    return JSON.stringify({
      kind,
      salt,
      blob: seal(key, meta(known, salt), vault),
    });
  } finally {
    key.fill(0);
  }
}
export async function unwrapVault(known, password, raw) {
  let key;
  try {
    if (typeof raw !== "string" || raw.length > 1024) throw Error();
    const record = JSON.parse(raw);
    if (
      record.kind !== kind ||
      !validKey(record.salt) ||
      typeof record.blob !== "string" ||
      !/^[A-Za-z0-9+/]{126}==$/.test(record.blob) ||
      JSON.stringify({ kind, salt: record.salt, blob: record.blob }) !== raw
    )
      throw Error();
    key = await derive(password, record.salt);
    const vault = open(key, { ...meta(known, record.salt), blob: record.blob });
    if (!validKey(vault)) throw Error();
    return vault;
  } catch {
    throw Error(
      "Mật khẩu khôi phục chưa đúng hoặc bản khóa không thuộc VPS này.",
    );
  } finally {
    key?.fill(0);
  }
}

// Fixed program executed under the unprivileged SSH account. Only a sealed
// record and a compare-and-swap revision cross stdin; no passwords or paths.
export const storageProgram = String.raw`
const fs=require("node:fs"),crypto=require("node:crypto");
const path=".ai-memory-hub-recovery-v1";
const {expected,next}=JSON.parse(fs.readFileSync(0,"utf8"));
const stat=fs.lstatSync(path,{throwIfNoEntry:false});
if(stat&&(!stat.isFile()||stat.size>1024||stat.nlink!==1||stat.uid!==process.getuid()||(stat.mode&63)))throw Error();
let raw=stat?fs.readFileSync(path,"utf8"):null;
if(expected!==undefined){
 const revision=raw===null?"none":crypto.createHash("sha256").update(raw).digest("hex");
 if(expected!==revision){process.stdout.write(JSON.stringify({conflict:true}));process.exitCode=0}
 else{
  if(next===null){if(stat)fs.unlinkSync(path)}
  else{
   if(typeof next!=="string"||!next||Buffer.byteLength(next)>1024)throw Error();
   const tmp=path+"."+crypto.randomUUID();
   try{
    fs.writeFileSync(tmp,next,{flag:"wx",mode:384,flush:true});
    fs.renameSync(tmp,path);
   }finally{if(fs.existsSync(tmp))fs.unlinkSync(tmp)}
  }
  const dir=fs.openSync(".","r");try{fs.fsyncSync(dir)}finally{fs.closeSync(dir)}
  process.stdout.write(JSON.stringify({raw:next===null?null:fs.readFileSync(path,"utf8")}));
 }
}else process.stdout.write(JSON.stringify({raw}));
`;
export function recoveryStore(client) {
  const cmd =
    "cd /home/opc && flock -w 8 . /opt/ai-memory-hub/node/bin/node -e '" +
    storageProgram +
    "'";
  return async (expected, next) => {
    const result = JSON.parse(
      await client.run(cmd, JSON.stringify({ expected, next })),
    );
    if (result.conflict)
      throw Error("Bản khóa đã thay đổi. Kiểm tra lại trạng thái trên VPS.");
    if (
      (result.raw !== null && typeof result.raw !== "string") ||
      (expected !== undefined && result.raw !== next)
    )
      throw Error("Không xác nhận được bản khóa. Kiểm tra lại VPS.");
    return result.raw;
  };
}
export async function ownerStore(dir) {
  const read = (name) =>
    readFileSync(join(dir, name), "utf8")
      .replace(/^\uFEFF/, "")
      .trim();
  const { ip, key, member } = JSON.parse(read("profile.json"));
  const known = read("oracle_hosts")
    .split(/\r?\n/)
    .find((line) => line.startsWith(ip + " ssh-ed25519 "));
  if (member || !isIPv4(ip) || !known || !key)
    throw Error("Cần hồ sơ máy quản trị đã ghép với VPS.");
  const pin =
    "SHA256:" +
    createHash("sha256")
      .update(hostKey(known))
      .digest("base64")
      .replace(/=+$/, "");
  const client = await connect({
    host: ip,
    pin,
    privateKey: readFileSync(key, "utf8"),
  });
  return {
    known: client.known,
    store: recoveryStore(client),
    close: client.close,
  };
}

export async function verifyVault(call, vault) {
  if (!validKey(vault)) throw Error("Khóa dữ liệu không hợp lệ.");
  const r = await call("/api/sync", JSON.stringify({ cursor: 0, batch: [] }));
  if (!r.ok) throw Error("Chưa kiểm tra được dữ liệu trên VPS. Thử lại sau ít phút.");
  const { items, head } = await r.json();
  if (Array.isArray(items) && items.length === 0 && head === 0)
    throw Error(
      "VPS chưa có dữ liệu để kiểm tra khóa. Lưu một ghi nhớ trên PC, đợi Hub gửi lên rồi thử lại.",
    );
  if (
    !Array.isArray(items) ||
    !Number.isSafeInteger(head) ||
    head < 1 ||
    !items.length
  )
    throw Error("Chưa đọc được dữ liệu trên VPS. Thử lại sau ít phút.");
  const key = Buffer.from(vault, "hex");
  try {
    for (const item of items) open(key, item);
  } catch {
    throw Error("Khóa không khớp dữ liệu trên VPS. Đã dừng, dữ liệu vẫn giữ nguyên.");
  } finally {
    key.fill(0);
  }
}

export async function manageRecovery(owner, a, vault, call, valid) {
  const raw = await owner.store();
  const state = (record) => ({
    enabled: record !== null,
    revision: revision(record),
  });
  if (a.op === "recoveryStatus") return state(raw);
  if (typeof a.adminPassword !== "string" || a.adminPassword.length < 10)
    throw Error("Cần xác thực quản trị viên.");
  if (a.revision !== revision(raw))
    throw Error("Bản khóa đã thay đổi. Kiểm tra lại trạng thái trên VPS.");
  const remove = a.op === "recoveryRemove";
  if (remove && (!raw || a.confirm !== "remove"))
    throw Error("Hãy xác nhận tắt khôi phục.");
  if (!remove && a.op !== "recoverySave") throw Error("Yêu cầu không hợp lệ.");
  let next = null;
  if (!remove) {
    if (a.password !== a.repeat || a.password === a.adminPassword)
      throw Error("Nhập khớp hai lần và dùng mật khẩu khác mật khẩu quản trị.");
    await verifyVault(call, vault);
    if (
      raw !== null &&
      (await unwrapVault(owner.known, a.password, raw).catch(() => null))
    )
      throw Error("Hãy chọn mật khẩu khôi phục mới khác mật khẩu cũ.");
    next = await wrapVault(owner.known, a.password, vault);
    if ((await unwrapVault(owner.known, a.password, next)) !== vault)
      throw Error("Không xác minh được bản khóa mới.");
  }
  if (!valid()) throw Error("Phiên đã đóng. Vui lòng đăng nhập lại.");
  const saved = await owner.store(a.revision, next);
  if (saved !== next) throw Error("Chưa xác nhận được thay đổi trên VPS.");
  return state(saved);
}
