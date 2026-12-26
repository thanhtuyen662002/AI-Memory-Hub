// A receipt authorizes a requested ceiling only. It never attests to isolation.
// No client-provided flag, including a signed one, can enable commands.
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export const extensionAllowed=level=>level==="draft";
export const levels = ["read", "draft", "auto"];
export const extras = ["network", "web", "browser", "computer"];
export const locked = "Máy chưa chứng minh được lệnh của AI chỉ đọc trong bản nháp. Hub đang khóa chạy lệnh.";
const modes = new Map([["codex","read-only"],["claudecode","plan"],["antigravity","plan"],["gemini","text"]]);
export function modeFor(ai) {
  if (!modes.has(ai)) throw Error("Không nhận ra AI.");
  return modes.get(ai);
}
// N17: both Windows launchers and the server use plan mode. The slash-command
// switch cancels plan mode.
export const agyPlan = Object.freeze(["--mode", modeFor("antigravity"), "--sandbox"]);
// The name of the Windows account stays, as in 5f450c8: the paths hold it anyway,
// and nobody has tried a real AI without it.
export const windowsEnv = (from, allowed) =>
  Object.fromEntries(Object.entries(from).filter(([name]) => /^(?:username|userdomain)$/i.test(name) || allowed.test(name)));

export function decide({ project, machine, ai, action, level = "read" } = {}) {
  const deny = reason => ({ decision: "deny", reason });
  if (![project,machine].every(x=>typeof x==="string" && x.trim()) || !levels.includes(level) ||
      !(modes.has(ai) || ai === "test")) return deny("Không xác minh được quyền.");
  if (action === "deskTest" && ai === "test")
    return { decision:"allow", reason:"Kiểm thử Node cố định của Hub Windows" };
  if (action === "vpsTest" && machine==="vps" && ai==="test")
    return {decision:"allow",reason:"Bài kiểm tra cố định của máy chủ"};
  if (["read","suggest","account"].includes(action) && ai !== "test")
    return { decision:"allow", reason:"Chỉ đọc và đề xuất" };
  if (action === "saveProposal" && ai !== "test")
    return { decision:"ask", reason:"Chủ dự án cần duyệt thay đổi." };
  if (["cli","write","command","test","autoSave", ...extras].includes(action)) return deny(locked);
  return deny("Thao tác chưa được cấp quyền.");
}
export function readerMode(opts) {
  requireRight({project:opts.project, machine:opts.machine, ai:opts.id, action:"read"});
  return modeFor(opts.id);
}
export function requireRight(request) {
  const answer = decide(request);
  if (answer.decision !== "allow") throw Object.assign(Error(answer.reason), {rightCode:answer.reason===locked ? "S2" : "DENIED"});
}
export function ceiling(project,machine) {
  const {reason} = decide({project,machine,ai:"codex",action:"command"});
  return { level:"read", blocked:reason, extras:Object.fromEntries(extras.map(k=>[k,false])) };
}
const sign = (key, label, fields) => createHmac("sha256", key).update(JSON.stringify([label,...fields])).digest("hex");
const matches = (a,b) => typeof a==="string" && /^[0-9a-f]{64}$/.test(a) && timingSafeEqual(Buffer.from(a),Buffer.from(b));
const id = () => randomBytes(32).toString("hex");

// One authority per authenticated session. Closing it invalidates all pending
// receipts. The machine's trusted counter is kept separately from the profile.
export function authority(key, identity, clock = Date.now) {
  if (!Buffer.isBuffer(key) || key.length<32) throw Error("Thiếu khóa của máy.");
  const {owner,machine,project} = identity;
  const scope = [owner,machine,project, ...extras.map(k=>k+"=off")];
  if (!scope.every(x=>typeof x==="string" && x.trim())) throw Error("Thiếu phạm vi.");
  const pending = new Set();
  const valid = v => Number.isSafeInteger(v) && v>=0;
  return {
    async issue(level, version, verify) {
      if (!levels.includes(level) || !valid(version)) throw Error("Quyền không hợp lệ.");
      const proof = await verify();
      if (proof?.owner !== owner || proof.password !== true || proof.online !== true ||
          !(proof.twoFactor === "off" || proof.twoFactor === "verified")) throw Error("Cần xác minh lại trên trang đã đăng nhập.");
      const nonce = id(), at = clock();
      pending.clear();
      pending.add(nonce);
      return { nonce, at, tag:sign(key,"grant",[...scope,level,version,nonce,at]) };
    },
    consume(receipt, level, version, online) {
      const {nonce,at,tag} = receipt || {};
      if (online !== true || !pending.delete(nonce) || !valid(at) || !valid(version) || !levels.includes(level) ||
          clock()<at || clock()-at>=120000 || !matches(tag,sign(key,"grant",[...scope,level,version,nonce,at])))
        throw Error("Xác nhận sai, đã dùng hoặc hết hạn.");
      return { level, version:version+1, tag:sign(key,"profile",[...scope,level,version+1]) };
    },
    lower(version) {
      if (!valid(version)) throw Error("Phiên bản không hợp lệ.");
      return { level:"read", version:version+1, tag:sign(key,"profile",[...scope,"read",version+1]) };
    },
    valid(profile) {
      return valid(profile?.version) && profile.version<Number.MAX_SAFE_INTEGER && levels.includes(profile.level)
        && matches(profile.tag,sign(key,"profile",[...scope,profile.level,profile.version]));
    },
    read(profile, version) {
      const {level,tag} = profile || {};
      if (!valid(version) || profile?.version!==version || !levels.includes(level) ||
          !matches(tag,sign(key,"profile",[...scope,level,version]))) return "read";
      return level;
    },
  };
}

export const challenge = id;
export function welcome(key) {
  const nonce = id(), pid = process.pid;
  return { pid, nonce, tag:sign(key,"listener",[pid,nonce]) };
}
export function serverTrusted(key, msg) {
  return Number.isSafeInteger(msg?.pid) && msg.pid>0 && /^[a-f0-9]{64}$/.test(msg.nonce)
    && matches(msg.tag,sign(key,"listener",[msg.pid,msg.nonce]));
}
export function wakeResult(key, nonce, shown) {
  return sign(key, "result", [nonce, shown]);
}
export function reply(key, nonce, from, quiet) {
  if (!/^[a-f0-9]{64}$/.test(nonce) || typeof from!=="string" || typeof quiet!=="boolean") throw Error("Sai yêu cầu.");
  return { from, quiet, tag:sign(key,"wake",[nonce,from,quiet]) };
}
export function accept(key, nonce, message) {
  try { return matches(message.tag,reply(key,nonce,message.from,message.quiet).tag); }
  catch { return false; }
}

// Only the local engine can supply a tool session. The legacy JSON path
// still accepts Codex alone. Plan mode does not disable agy's web search.
export function writerAllowed(agent,localDraft){
  return agent==="codex" || (localDraft===true && agent==="claudecode");
}
export function restrictedWriter(id){
  if(id!=="claudecode")throw Error("Chưa có chế độ viết giới hạn cho AI này.");
  return ["--restricted","--strict-mcp-config","--disable-slash-commands","--no-chrome","--tools","",
    "--permission-mode","dontAsk","--permission-prompts","none","--no-session-persistence"];
}

export function localAccess(record,active=false){
  if(active)return "full";
  // "auto" gives the AIs no more than a draft. Only the presses are the Hub's.
  return record===undefined || record==="draft" || record==="auto" ? "draft" : "read";
}
export function directAllowed(request,host){
  const {project,device,folder,level}=request;
  return !!(host.actor && !host.closed && !host.hub.suspended && device===host.hub.log.device &&
    typeof project==="string" && project.trim()===project && project.length>0 && project.length<=80 && host.hub.connector.here(project) &&
    folder && folder===host.hub.connector.binding(project) &&
    ["read","draft","auto","full"].includes(level) && (level!=="full" || request.warning===true));
}

export function accessProblem(level,a,busy){
  // `busy`: a window with full rights is open, for this project or for "other".
  // Another project goes on. Only folders and the sign-ins in use have to stay.
  if(busy && (["project","bind","destinationChange"].includes(a.op) ||
      (a.op==="hybrid" && ["account","drop","claudeLogout","codexToken"].includes(a.action)) ||
      (busy!=="other" && (["grant","resume","saveDraft","run","undo","start"].includes(a.op) ||
        (a.op==="hybrid" && !["state","limits"].includes(a.action))))))return "Đang làm trong thư mục thật. Hãy đóng cửa sổ AI trước.";
  if(level!=="draft" && (["grant","resume","saveDraft","undo"].includes(a.op) ||
    (["run","start"].includes(a.op) && (a.write || a.teamBuild || a.agent==="test" ||
       (Array.isArray(a.flow) && a.flow.includes("test")) ||
       (Array.isArray(a.sequence) && a.sequence.some(x=>x?.write || x?.agent==="test"))))))
    return "Chỉ đọc. Hãy chọn Bản nháp để sửa tệp.";
  return "";
}
