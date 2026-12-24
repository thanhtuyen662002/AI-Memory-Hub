// Separate per-owner store. Unfinished uploads are reservations, not chat rows.
// All SQL runs synchronously with no user callback while a transaction is open.
import { DatabaseSync } from "node:sqlite";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { clean,seal,open } from "./log.mjs";
import { digest,guard,textIssue } from "../server/files.mjs";
import { convert,formats,visionLocked } from "./document.mjs";
import { code,privateName,special } from "./catalog-rules.mjs";

export const partSize=960000;
const dbPath=log=>join(log.dir,"attachments.db");
const usage="SELECT coalesce(sum(max(size,coalesce(actual,0))),0) total,count(*) count FROM files LEFT JOIN (SELECT id,sum(length(body)) actual FROM parts GROUP BY id) USING(id)";
const limit=500000000, bad="Tệp chưa tải xong hoặc không còn đúng bản đã chọn.";
const valid=x=>typeof x==="string" && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(x);
function store(log,use) {
  const db=new DatabaseSync(dbPath(log));
  try {
    db.exec("PRAGMA busy_timeout=3000; PRAGMA secure_delete=ON; PRAGMA foreign_keys=ON; CREATE TABLE IF NOT EXISTS files(id TEXT PRIMARY KEY,project TEXT,name TEXT,size INTEGER,hash TEXT,at INTEGER,task TEXT,msg TEXT); CREATE TABLE IF NOT EXISTS parts(id TEXT REFERENCES files(id) ON DELETE CASCADE,n INTEGER,body TEXT,PRIMARY KEY(id,n));CREATE TABLE IF NOT EXISTS holds(id TEXT PRIMARY KEY REFERENCES files(id) ON DELETE CASCADE, token TEXT);BEGIN IMMEDIATE");
    db.prepare("DELETE FROM files WHERE msg IS NULL AND at<?").run(Date.now()-86400000);
    const result=use(db);
    db.exec("COMMIT");
    return result;
  } finally { db.close(); }
}
const label=(f,n)=>({id:f.id,task:f.project,device:f.hash,kind:"attachment-v1",base:[n,f.name,f.size]});
function checkName(name) {
  guard(typeof name==="string" && name.trim() && name.length<=150 && !/[\/\\:\x00-\x1f\u202a-\u202e]/.test(name) && clean(name)===name && !textIssue(name),"Tên tệp không dùng được.");
  guard(!/^(?:aux|prn|con|nul|conin\$|conout\$|(?:lpt|com)[0-9¹²³]) *(?:\.|$)|[ .]$|^\s|[<>|?*~]/i.test(name),"Tên tệp không dùng được.");
  // The name of program code says what the code does, as in the project folder.
  guard(special.test(name) || (!name.startsWith(".") && !/^id_(?:rsa|dsa|ecdsa|ed25519)/i.test(name) && (code.test(name) || !privateName.test(name))),
    "Tên tệp có thể chứa thông tin riêng.");
}
function checkBody(text) {
  guard(text.trim() && !textIssue(text,24000000) && !/[\x00-\x08\x0e-\x1f]/.test(text),"Có tệp trống, không phải văn bản hoặc chứa thông tin riêng.");
}
// Single small Windows text files keep their original open/download action.
// Check them before the legacy cleaner could mask a reason for refusing one.
export function checkInline(file) {
  checkName(file.name);
  checkBody(file.text);
}
function upload(log,f,db) {
  const {id,project,name,size,hash}=f;
  const old=db.prepare("SELECT * FROM files WHERE id=?").get(id);
  if (old) {
    guard(!old.msg && old.name===name && old.size===size && old.hash===hash && old.project===project,bad);
    return;
  }
  checkName(name);
  guard(Number.isSafeInteger(size) && size>0 && size<=20000000 && /^[\da-f]{64}$/.test(hash),"Mỗi tệp tối đa 20 MB.");
  const {total,count}=db.prepare(usage).get();
  guard(total+size<=limit && count<20000,"Đã hết chỗ lưu tệp. Mỗi người có 500 MB riêng cho tệp.");
  db.prepare("INSERT INTO files VALUES(?,?,?,?,?,?,NULL,NULL)").run(id,project,name,size,hash,Date.now());
}
// No unvalidated part goes to disk. A stalled sender loses its limited RAM
// reservation. Retrying a completed part is idempotent, even after restart.
const pending=new Map(),converting=new Set();

function free(id) {
  const item=pending.get(id);
  if (!item) return;
  clearTimeout(item.timer);

  pending.delete(id);
}
async function finish(log,f,item) {
  const bytes=Buffer.concat(Array.from({length:item.parts.size},(_,n)=>item.parts.get(n)));
  try {
    guard(bytes.length===f.size && digest(bytes)===f.hash,bad);
    const csv=/\.csv$/i.test(f.name);
    let text;
    if (formats.test(f.name) && !csv) {
      guard(!converting.has(item.owner) && converting.size<2,"Máy đang đọc nhiều tệp. Thử lại sau.");
      converting.add(item.owner);
      const result=await convert(f.name,bytes).finally(()=>converting.delete(item.owner));
      guard(!result.image,visionLocked);
      text=result.text;
    } else {
      const bom=bytes.readUInt16LE?.bind(bytes);
      const encoding=bytes.length<2?"utf-8":bom()===0xfeff?"utf-16le":bom()===0xfffe?"utf-16be":"utf-8";
      try { text=new TextDecoder(encoding,{fatal:true}).decode(bytes); }
      catch { text=new TextDecoder("windows-1258").decode(bytes).normalize("NFC"); }
    }
    checkBody(text);
    guard(pending.get(item.key)===item,bad);
    store(log,db=>{
      const row=db.prepare("SELECT * FROM files WHERE id=?").get(f.id);
      guard(row && row.hash===f.hash && row.project===f.project && !row.msg,bad);
      const add=db.prepare("INSERT INTO parts VALUES(?,?,?)");
      for (const [n,chunk] of item.parts) {
        const value={hash:digest(chunk),text:text.slice(n*partSize,(n+1)*partSize)};
        if(n===item.parts.size-1) value.text=text.slice(n*partSize);
        add.run(f.id,n,seal(log.key,label(f,n),value));
      }
      guard(db.prepare(usage).get().total<=limit,"Đã hết chỗ lưu tệp. Mỗi người có 500 MB riêng cho tệp.");
    });
  } catch(e) {
    if (pending.get(item.key)===item) store(log,db=>db.prepare("DELETE FROM files WHERE id=? AND msg IS NULL").run(f.id));
    throw e;
  } finally { if (pending.get(item.key)===item) free(item.key); }
}
export function transfer(log,project,a) {
  guard(valid(a.ref),bad);
  const key=dbPath(log)+":"+a.ref;
  const f=store(log,db=>{
    if (a.action==="begin") {
      upload(log,{...a,id:a.ref,project},db);
      return;
    }
    const f=db.prepare("SELECT * FROM files WHERE project=? AND id=?").get(project,a.ref);
    guard(f && !f.msg,bad);
    if (a.action==="drop") {
      db.prepare("DELETE FROM files WHERE id=?").run(f.id);
      free(key);
      return;
    }
    const n=a.n;
    guard(a.action==="part" && Number.isInteger(n) && n>=0 && n*partSize<f.size && typeof a.data==="string" && a.data.length<=1280000,bad);
    const bytes=Buffer.from(a.data,"base64");
    guard(bytes.toString("base64")===a.data && bytes.length===Math.min(partSize,f.size-n*partSize) && digest(bytes)===a.hash,bad);
    const prev=db.prepare("SELECT body FROM parts WHERE id=? AND n=?").get(f.id,n);
    if(prev) {guard(open(log.key,{...label(f,n),blob:prev.body}).hash===a.hash,bad);return;}
    return {...f,bytes};
  });
  if(!f) return {ref:a.ref,n:a.n};
  const mine=[...pending.values()].filter(x=>x.owner===dbPath(log));
  if(!pending.has(key)) {
    guard(a.n===0,bad);
    guard(mine.length<128 && pending.size<512,"Máy đang nhận nhiều tệp. Thử lại sau.");
    pending.set(key,{key,owner:dbPath(log),bytes:0,parts:new Map(),timer:setTimeout(()=>free(key),180000).unref()});
  }
  const item=pending.get(key);
  if(item.parts.has(a.n)) guard(item.parts.get(a.n).equals(f.bytes),bad);
  else {
    guard(a.n===item.parts.size,bad);
    guard(mine.reduce((s,x)=>s+x.bytes,0)+f.bytes.length<=100000000 && [...pending.values()].reduce((s,x)=>s+x.bytes,0)+f.bytes.length<=200000000,"Máy đang nhận nhiều tệp. Thử lại sau.");
    item.parts.set(a.n,f.bytes);
    item.bytes+=f.bytes.length;
  }
  if(item.parts.size===Math.ceil(f.size/partSize)) {
    item.done??=finish(log,f,item);
    return item.done.then(()=>({n:a.n}));
  }
  return {n:a.n};
}
export function bindAttachments(log,project,task,msg,ids) {
  guard(valid(task) && valid(msg) && Array.isArray(ids) && ids.length>0 && ids.length<=10 && ids.every(valid),bad);
  if (!existsSync(dbPath(log))) return;
  store(log,db=>{
    const bind=db.prepare("UPDATE files SET task=?,msg=? WHERE project=? AND id=? AND msg IS NULL AND (task IS NULL OR task=?) AND EXISTS (SELECT 1 FROM parts WHERE parts.id=files.id)");
    for(const id of ids) bind.run(task,msg,project,id,task);
  });
}
export function eraseAttachments(log,task) {
  if (existsSync(dbPath(log))) store(log,db=>{
    const remove=db.prepare("DELETE FROM files WHERE task=?");
    for(const id of task ? [task] : log.deleted) remove.run(id);
  });
}
export async function attached(...args) {return readAttachments(...args);}
export async function attachmentReader(hub,rows) {
  if(!hub.companion || !rows.length || hub.connector.target(rows[0].project)!=="cloud") return hub.log;
  const resolved=new Map();
  for(const e of rows.filter(r=>r.type==="user" && r.attachments?.length).slice(-10)) {
    const response=await hub.call("/api/attachment",JSON.stringify({action:"resolve",project:e.project,
      task:e.task,msg:e.id,ids:e.attachments.map(f=>f.id)}));
    if(response.ok) resolved.set(e.id,await response.json());
  }
  return {resolved};
}
// An unsuccessful sender may release only its own provisional reservation.
export function releaseAttachments(log,project,task,token) {
  guard(valid(task) && valid(token),bad);
  store(log,db=>{
    db.prepare("UPDATE files SET task=NULL WHERE project=? AND task=? AND msg IS NULL AND id IN (SELECT id FROM holds WHERE token=?)").run(project,task,token);
    db.prepare("DELETE FROM holds WHERE token=? AND id IN (SELECT id FROM files WHERE project=? AND task IS NULL)").run(token,project);
  });
}
export function readAttachments(log,project,task,msg,ids,reserve=false,token=msg) {
  guard(existsSync(dbPath(log)),bad);
  guard(valid(task) && valid(msg) && Array.isArray(ids) && ids.length && ids.length<=10 && new Set(ids).size===ids.length && ids.every(valid),"Mỗi tin tối đa 10 tệp khác nhau.");
  const files=store(log,db=>ids.map(id=>{
    const row=db.prepare("SELECT * FROM files WHERE project=? AND id=?").get(project,id);
    guard(row && (!row.task || row.task===task),bad);
    return row;
  }));
  guard(files.reduce((n,f)=>n+f.size,0)<=50000000,"Mỗi tin tối đa 50 MB.");
  const snippets=[];
  for (const f of files) {
    const text=store(log,db=>{
      const parts=db.prepare("SELECT n,body FROM parts WHERE id=? ORDER BY n").all(f.id);
      guard(parts.length===Math.ceil(f.size/partSize),bad);
      return parts.map(({n,body})=>open(log.key,{...label(f,n),blob:body}).text).join("");
    });
    guard(!textIssue(text,24000000),bad);
    const max=Math.floor(52000/files.length);
    snippets.push(JSON.stringify(f.name)+"\n"+text.slice(0,max)+(text.length>max?"\n[Chỉ trích phần đầu]":""));
  }
  // Claim all the verified versions together. A concurrent drop, replacement or
  // different conversation wins before this transaction, never halfway through.
  if (reserve) store(log, db=>{
    guard(valid(token),bad);
    for(const f of files) if(!f.task) {
      guard(db.prepare("UPDATE files SET task=? WHERE id=? AND project=? AND hash=? AND name=? AND size=? AND task IS NULL AND msg IS NULL")
        .run(task,f.id,project,f.hash,f.name,f.size).changes===1,bad);
      db.prepare("INSERT INTO holds VALUES(?,?)").run(f.id,token);
    }
  });
  let bound=false;
  const refs=files.map(({id,name,size})=>({id,name,size}));
  return {refs,text:snippets.join("\n\n"),name:refs.map(x=>x.name).join(", ").slice(0,150),
    unbind() {
      store(log,db=>db.prepare("UPDATE files SET task=NULL,msg=NULL WHERE task=? AND msg=?").run(task,msg));
    },
    bind() {
      if(bound) return;
      guard(!log.deleted?.has(task),"Cuộc trò chuyện đã bị xóa.");
      store(log,db=>{
        for(const f of files) if(!f.msg) guard(db.prepare("UPDATE files SET task=?,msg=? WHERE id=? AND project=? AND name=? AND hash=? AND size=? AND msg IS NULL")
          .run(task,msg,f.id,project,f.name,f.hash,f.size).changes===1,bad);
      });
      bound=true;
    }};
}
