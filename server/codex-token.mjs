import { randomUUID } from "node:crypto";
import { clean } from "../agent/log.mjs";
import { guard } from "./files.mjs";
import { box, execute } from "./sandbox.mjs";

const invalid = "OpenAI chưa xác nhận token. Kiểm tra thời hạn, quyền Codex Local, quyền tạo token và kết nối VPS.";
const conflict = "Hồ sơ đã thay đổi. Hãy làm mới rồi thử lại.";
const expired = "Phiên xác minh đã hết hạn. Hãy thử lại.";
export async function verifyToken(bin, token) {
  try {
    const p = box({ bin, id:"codex", verifying:true, timeout:23000,
      params:["login","--with-access-token"] });
    const {code} = await execute(p,{input:token+"\n"});
    return code === 0;
  } catch { return false; }
}

// No profile mutation until the web service rechecks the authenticated session.
export class TokenLogin {
  pending = new Map();
  constructor(verify = verifyToken) { this.verify = verify; }
  async handle(engine, scope, a) {
    const actor = scope.actor;
    guard(actor !== "owner" && typeof a.sid === "string" && /^[a-f0-9-]{36}$/.test(a.sid));
    const check = (item, previous) => {
      const all = scope.load("profiles", []);
      if (previous) {
        const old = all.find(x=>x.id === item.id);
        guard(old?.method === "token" && old.agent === "codex" && old.version === previous, conflict);
        guard(![...engine.jobs.values()].some(j=>j.actor === actor && j.status === "running"),
          "Hãy đợi lượt chạy kết thúc trước khi thay token.");
      } else {
        guard(all.length < 30 && !all.some(p=>p.agent === "codex" && p.name === item.name),
          "Bí danh đã dùng hoặc đã đủ 30 hồ sơ.");
      }
      return all;
    };
    if (a.action === "verify") {
      guard(!this.pending.has(actor) && this.pending.size < 12,"Đang xác minh token. Hãy thử lại sau ít giây.");
      const {token, id, name} = a;
      guard(typeof token === "string" && /^(?:at-[A-Za-z0-9_.~+/=-]{16,8190}|eyJ[\w-]{8,}\.[\w-]{16,}\.[\w-]{16,})$/.test(token),
        "Cần Codex Access Token từ trang Access tokens của ChatGPT. Không dùng khóa API hoặc cookie.");
      const prior = id === undefined ? null : scope.load("profiles",[]).find(x=>x.id === id);
      if (id !== undefined) guard(prior?.method === "token" && prior.version,conflict);
      else guard(typeof name === "string" && name.trim() && name.length <= 45 &&
        !/[\x00-\x1f]/.test(name) && clean(name) === name &&
        (name.trim().length < 10 || !token.includes(name.trim())),
        "Chọn bí danh ngắn, không chứa thông tin bí mật.");
      const item = {id:prior?.id ?? randomUUID(), agent:"codex", method:"token", state:"ready",
        name:prior?.name ?? name.trim(), created:prior?.created ?? Date.now(), version:randomUUID(),
        changed: Date.now(), token};
      check(item,prior?.version);
      const record = {sid:a.sid, item, previous:prior?.version};
      this.pending.set(actor,record);
      try {
        guard(await this.verify(engine.bin,token).catch(()=>false),invalid);
        record.ticket = randomUUID();
        record.until = Date.now()+15000;
        record.timer = setTimeout(()=>this.pending.delete(actor),15000);
        record.timer.unref();
        return {ticket:record.ticket};
      } catch {
        this.pending.delete(actor);
        throw Error(invalid);
      }
    }
    const x=this.pending.get(actor);
    guard(x && x.sid === a.sid && x.ticket && x.ticket === a.ticket &&
      ["commit","cancel"].includes(a.action),expired);
    clearTimeout(x.timer);
    this.pending.delete(actor);
    if (a.action === "cancel") return {};
    guard(x.until > Date.now(),expired);
    const all = check(x.item,x.previous);
    scope.save("profiles",x.previous ? all.map(p=>p.id === x.item.id ? {...x.item,name:p.name,savedTag:p.savedTag} : p) : [...all,x.item]);
    return {id:x.item.id};
  }
}
