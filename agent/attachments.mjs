// Separate per-owner store. Unfinished uploads are reservations, not chat rows.
// All SQL runs synchronously with no user callback while a transaction is open.
import { DatabaseSync } from "node:sqlite";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { clean,seal,open } from "./log.mjs";
import { digest,guard,textIssue } from "../server/files.mjs";
import { convert,formats,visionLocked } from "./document.mjs";

export const partSize=60000;
const dbPath=log=>join(log.dir,"attachments.db");
const limit=500000000, bad="Tệp chưa tải xong hoặc không còn đúng bản đã chọn.";
const valid=x=>typeof x==="string" && /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(x);
function store(log,use) {
  const db=new DatabaseSync(dbPath(log));
  try {
    db.exec("PRAGMA foreign_keys=ON; CREATE TABLE IF NOT EXISTS files(id TEXT PRIMARY KEY,project TEXT,name TEXT,size INTEGER,hash TEXT,at INTEGER,task TEXT,msg TEXT); CREATE TABLE IF NOT EXISTS parts(id TEXT REFERENCES files(id) ON DELETE CASCADE,n INTEGER,body TEXT,PRIMARY KEY(id,n));BEGIN IMMEDIATE");
    db.prepare("DELETE FROM files WHERE msg IS NULL AND at<?").run(Date.now()-86400000);
    const result=use(db);
    db.exec("COMMIT");
    return result;
  } finally { db.close(); }
}
const label=(f,n)=>({id:f.id,task:f.project,device:f.hash,kind:"attachment-v1",base:[n,f.name,f.size]});
function upload(log,f,db) {
  const {id,project,name,size,hash}=f;
  const old=db.prepare("SELECT * FROM files WHERE id=?").get(id);
  if (old) {
    guard(!old.msg && old.name===name && old.size===size && old.hash===hash && old.project===project,bad);
    return;
  }
  guard(typeof name==="string" && name.trim() && name.length<=150 && !/[\/\\:\x00-\x1f\u202a-\u202e]/.test(name) && clean(name)===name && !textIssue(name),"Tên tệp không dùng được.");
  guard(!/^\.|^(?:id_rsa|credentials?|secrets?|tokens?|passwords?)(?:\.|$)/i.test(name),"Tên tệp có thể chứa thông tin riêng.");
  guard(Number.isSafeInteger(size) && size>0 && size<=20000000 && /^[\da-f]{64}$/.test(hash),"Mỗi tệp tối đa 20 MB.");
  const {total,count}=db.prepare("SELECT coalesce(sum(size),0) total,count(*) count FROM files").get();
  guard(total+size<=limit && count<20000,"Kho tệp đã đầy. Mỗi người có 500 MB riêng cho tệp.");
  db.prepare("INSERT INTO files VALUES(?,?,?,?,?,?,NULL,NULL)").run(id,project,name,size,hash,Date.now());
}
export function transfer(log,project,a) {
  guard(valid(a.ref),bad);
  return store(log,db=>{
    if (a.action==="begin") {
      upload(log,{...a,id:a.ref,project},db);
      return {ref:a.ref};
    }
    const f=db.prepare("SELECT * FROM files WHERE project=? AND id=?").get(project,a.ref);
    guard(f && !f.msg,bad);
    if (a.action==="drop") {
      db.prepare("DELETE FROM files WHERE id=?").run(f.id);
      return {};
    }
    const n=a.n;
    guard(a.action==="part" && Number.isInteger(n) && n>=0 && n*partSize<f.size && typeof a.data==="string" && a.data.length<=80000,bad);
    const bytes=Buffer.from(a.data,"base64");
    guard(bytes.toString("base64")===a.data && bytes.length===Math.min(partSize,f.size-n*partSize) && digest(bytes)===a.hash,bad);
    const meta=label(f,n);
    const prev=db.prepare("SELECT body FROM parts WHERE id=? AND n=?").get(f.id,n);
    if(prev) guard(open(log.key,{...meta,blob:prev.body})===a.data,bad);
    else db.prepare("INSERT INTO parts VALUES(?,?,?)").run(f.id,n,seal(log.key,meta,a.data));
    return {n};
  });
}
export function eraseAttachments(log,task) {
  if (existsSync(dbPath(log))) store(log,db=>db.prepare("DELETE FROM files WHERE task=?").run(task));
}
export async function attached(log,project,task,msg,ids) {
  guard(valid(task) && valid(msg) && Array.isArray(ids) && ids.length && ids.length<=10 && new Set(ids).size===ids.length && ids.every(valid),"Mỗi tin tối đa 10 tệp khác nhau.");
  const files=store(log,db=>ids.map(id=>{
    const row=db.prepare("SELECT * FROM files WHERE project=? AND id=?").get(project,id);
    guard(row && (!row.msg || (row.task===task && row.msg===msg)),bad);
    return row;
  }));
  guard(files.reduce((n,f)=>n+f.size,0)<=50000000,"Mỗi tin tối đa 50 MB.");
  const snippets=[];
  for (const f of files) {
    const bytes=store(log,db=>{
      const parts=db.prepare("SELECT n,body FROM parts WHERE id=? ORDER BY n").all(f.id);
      guard(parts.length===Math.ceil(f.size/partSize),bad);
      return Buffer.concat(parts.map(({n,body})=>Buffer.from(open(log.key,{...label(f,n),blob:body}),"base64")));
    });
    guard(bytes.length===f.size && digest(bytes)===f.hash,bad);
    const result=formats.test(f.name)?await convert(f.name,bytes):{text:bytes.toString("utf8")};
    guard(!result.image,visionLocked);
    guard(result.text.trim() && !textIssue(result.text,24000000),"Có tệp trống, không phải văn bản hoặc chứa thông tin riêng.");
    const max=Math.floor(52000/files.length);
    snippets.push(JSON.stringify(f.name)+"\n"+result.text.slice(0,max)+(result.text.length>max?"\n[Chỉ trích phần đầu]":""));
  }
  const refs=files.map(({id,name,size})=>({id,name,size}));
  return {refs,text:snippets.join("\n\n"),name:refs.map(x=>x.name).join(", ").slice(0,150),
    bind() {
      guard(!log.deleted?.has(task),"Cuộc trò chuyện đã bị xóa.");
      store(log,db=>{
        for(const f of files) guard(db.prepare("UPDATE files SET task=?,msg=? WHERE id=? AND project=? AND name=? AND hash=? AND size=? AND (msg IS NULL OR (task=? AND msg=?))")
          .run(task,msg,f.id,project,f.name,f.hash,f.size,task,msg).changes===1,bad);
      });
    }};
}
