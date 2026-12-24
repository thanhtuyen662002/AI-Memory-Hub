// The host, never a model, owns the baseline and all decisions about the tree.
// Writers see separate working directories. The encrypted journal is a sibling
// of neither the user's project nor the working directory.
import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { join,resolve,relative,dirname,isAbsolute,sep } from "node:path";
import { renameSync,lstatSync,readdirSync,realpathSync,existsSync,writeFileSync,mkdirSync,rmSync,statfsSync,chmodSync } from "node:fs";
import { seal,open } from "./log.mjs";
import { digest,guard,textIssue } from "../server/files.mjs";
import { regular,readChecked } from "./catalog.mjs";
import { localIssue } from "./catalog-rules.mjs";
import { formats } from "./document.mjs";
import { clean } from "./secrets.mjs";

const active=new Set();
const inside=(a,b)=>{const r=relative(a,b);return !isAbsolute(r) && r!==".." && !r.startsWith(".."+sep);};
const bad="Thư mục hoặc liên kết không an toàn.";
export const foldPath=s=>s.normalize("NFC").toUpperCase();
export function directory(path) {
  guard(isAbsolute(path) && path===resolve(path),bad);
  for(let x=path;;x=dirname(x)){
    const s=lstatSync(x);
    guard(s.isDirectory() && !s.isSymbolicLink(),bad);
    if(x===dirname(x)) break;
  }
  guard(realpathSync(path)===path,bad);
  return path;
}
export function allowedName(path,dir=false) {
  return typeof path==="string" && path.length>0 && !localIssue(path,dir) &&
    !textIssue(path) && clean(path)===path && (dir || !formats.test(path));
}
export function parentFor(root,path,create=false) {
  guard(allowedName(path),bad);
  let at=directory(root);
  for(const part of path.split("/").slice(0,-1)){
    at=join(at,part);
    if(create && !existsSync(at)) mkdirSync(at,{mode:0o700});
    directory(at);
  }
  return join(root,path);
}
export function readEntry(root,path) {
  parentFor(root,path);
  const s=regular(root,path),bytes=readChecked(root,path,s),text=bytes.toString("utf8");
  guard(!textIssue(text,20000000),"Có tệp chứa thông tin riêng hoặc không phải văn bản.");
  return {path,hash:digest(bytes),text,mode:Number(s.mode)&0o777,identity:[s.dev,s.ino,s.ctimeNs].join("/")};
}
export function tree(root,source=false) {
  const rows=new Map(),excluded=[],names=new Set(),queue=[""];
  let total=0, walked=0;
  for(const dir of queue){
    const folder=directory(join(root,dir));
    for(const e of readdirSync(folder,{withFileTypes:true})){
      guard(++walked<=100000,"Quá nhiều mục.");
      const p=dir?dir+"/"+e.name:e.name;
      guard(!e.isSymbolicLink(),bad);
      if(!allowedName(p,e.isDirectory())){
        guard(source,"Bản nháp có tên bị cấm, tệp nhị phân hoặc thư mục ngoài phạm vi.");
        excluded.push(textIssue(p)?"[đã ẩn]":clean(p));
        continue;
      }
      guard(!names.has(foldPath(p)),"Có tên trùng trên Windows.");
      names.add(foldPath(p));
      if(e.isDirectory()) {queue.push(p);continue;}
      guard(e.isFile(),bad);
      const f=readEntry(root,p);
      total+=Buffer.byteLength(f.text);
      guard(rows.size<20000 && total<=500000000,"Dự án vượt giới hạn bản nháp.");
      rows.set(p,f);
    }
  }
  return {rows,excluded,total};
}
export function differences(base,after) {
  const delta=[];
  for(const path of [...new Set([...base.keys(),...after.keys()])].sort()){
    const a=base.get(path), b=after.get(path);
    guard(!a || !b || a.mode===b.mode,"Quyền tệp đã đổi. Không lưu.");
    if(a?.hash!==b?.hash) delta.push({path,before:a?.text??null,after:b?.text??null,mode:a?.mode??b.mode});
  }
  return delta;
}
export const fingerprint=rows=>digest(JSON.stringify(rows.map(f=>[f.path,f.before,f.after,f.mode])));
const accepts=(pattern,path)=>{
  if(pattern==="**") return true;
  if(pattern.endsWith("/**"))return path.startsWith(pattern.slice(0,-2));
  const parts=pattern.split("/"),names=path.split("/");
  return parts.length===names.length && parts.every((s,i)=>{
    const [a,b]=s.split("*");
    return b===undefined?s===names[i]:names[i].length>=a.length+b.length && names[i].startsWith(a) && names[i].endsWith(b);
  });
};
export function scopeCheck(delta,scope) {
  guard(Array.isArray(scope) && scope.length && scope.every(x=>typeof x==="string" && x && !x.includes("..") && !/[\\:]/.test(x)
    && (x==="**" || x.endsWith("/**") || x.split("*").length<=2)),"Vùng sửa không hợp lệ.");
  return {outside:delta.filter(f=>!scope.some(s=>accepts(s,f.path))).map(x=>x.path),over:delta.length>500};
}

const meta=(id,kind,base)=>({id,kind,base});
const unpack=(key,id,kind,base,blob)=>open(key,{...meta(id,kind,base),blob});
const pack=(key,id,kind,base,x)=>seal(key,meta(id,kind,base),x);
function saveNew(root,entry) {
  const path=parentFor(root,entry.path,true);
  writeFileSync(path,entry.text,{flag:"wx",mode:entry.mode});
  chmodSync(path,entry.mode);
}
export class Workbench {
  constructor({home,storage,root,key,project}) {
    for(const x of [home,storage,root]) directory(x);
    for(const a of [home,storage,root])for(const b of [home,storage,root])
      guard(a===b || !inside(a,b),bad);
    guard(new Set([home,storage,root]).size===3 && Buffer.isBuffer(key) && key.length===32 && project && clean(project)===project,bad);
    Object.assign(this,{home,storage,root,key,project});
    this.scope=digest(JSON.stringify([root,home,project]));
    const path=join(storage,"workbench.db");
    if(existsSync(path)) regular(storage,"workbench.db");
    const db=this.db=new DatabaseSync(path);
    db.exec("PRAGMA foreign_keys=ON; PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS jobs(id TEXT PRIMARY KEY,scope TEXT,body TEXT,at INTEGER,bytes INTEGER); CREATE TABLE IF NOT EXISTS baseline(job TEXT REFERENCES jobs(id) ON DELETE CASCADE,n INTEGER,blob TEXT,PRIMARY KEY(job,n))");
    this.opened=new Set();
  }
  create({writers,scope,goal},available) {
    scopeCheck([],scope);
    guard(Array.isArray(writers) && writers.length && new Set(writers).size===writers.length && writers.every(w=>typeof w==="string" && w.trim() && !textIssue(w)),"Cần tên người viết khác nhau.");
    guard(typeof goal==="string" && goal.trim() && !textIssue(goal),"Mục tiêu không hợp lệ.");
    const {rows,total,excluded}=tree(this.root,true);
    const disk=statfsSync(this.home),free=Math.min(disk.bavail*disk.bsize,available??Infinity);
    guard(free>total*3+1048576,"Không đủ chỗ cho mốc gốc và một bản nháp.");
    const slots=Math.min(writers.length,Math.max(1,Math.floor((free-total*2-1048576)/Math.max(total,1))));
    const id=randomUUID(),db=this.db,info={writers,scope,goal,excluded,slots,count:rows.size};
    db.exec("BEGIN IMMEDIATE");
    try {
      db.prepare("INSERT INTO jobs VALUES(?,?,?,?,?)").run(id,this.scope,pack(this.key,id,"draft",this.scope,info),Date.now(),total*(1+slots));
      const put=db.prepare("INSERT INTO baseline VALUES(?,?,?)");
      let i=0;
      for(const entry of rows.values()) {put.run(id,i,pack(this.key,id,"baseline",i,entry));i++;}
      db.exec("COMMIT");
    } catch(e) {db.exec("ROLLBACK");throw e;}
    return this.resume(id);
  }
  resume(id) {
    guard(/^[a-f0-9-]{36}$/.test(id) && !active.has(id),"Bản nháp đang dùng hoặc không hợp lệ.");
    const row=this.db.prepare("SELECT body FROM jobs WHERE scope=? AND id=?").get(this.scope,id);
    guard(row,"Không có bản nháp của dự án này.");
    const config=unpack(this.key,id,"draft",this.scope,row.body);
    const base=new Map();
    for(const {n,blob} of this.db.prepare("SELECT n,blob FROM baseline WHERE job=? ORDER BY n").iterate(id)){
      const f=unpack(this.key,id,"baseline",n,blob);
      guard(n===base.size && digest(f.text)===f.hash,bad);
      base.set(f.path,Object.freeze(f));
    }
    guard(base.size===config.count,"Mốc gốc không đầy đủ.");
    const folder=join(directory(this.home),id);
    if(!existsSync(folder)) mkdirSync(folder,{mode:0o700});
    directory(folder);
    const copies=[];
    for(let n=0;n<config.slots;n++) {
      const copy=join(folder,"writer-"+n);
      if(!existsSync(copy)) {
        const tmp=join(folder,randomUUID());
        mkdirSync(tmp,{mode:0o700});
        for(const entry of base.values())saveNew(tmp,entry);
        renameSync(tmp,copy);
      }
      copies.push(directory(copy));
    }
    active.add(id);this.opened.add(id);
    this.db.prepare("UPDATE jobs SET at=? WHERE id=?").run(Date.now(),id);
    const live=()=>guard(this.opened.has(id),"Bản nháp đã đóng.");
    const changes=slot=>{live();return differences(base,tree(copies[slot]).rows);};
    return {id,config,copies,changes,
      checkSource:()=>{
        live();
        const now=tree(this.root,true).rows;
        guard(!differences(base,now).length && [...base].every(([p,a])=>a.identity===now.get(p)?.identity),"Tệp gốc vừa đổi. Cần so lại.");
      },
      inspect:()=>{
        live();
        const merged=new Map(),conflicts=new Set();
        for(let n=0;n<copies.length;n++) for(const f of changes(n)){
          const k=foldPath(f.path),old=merged.get(k);
          if(old && (old.path!==f.path || old.after!==f.after))conflicts.add(f.path);
          else merged.set(k,f);
        }
        const delta=[...merged.values()].sort((a,b)=>a.path<b.path?-1:1);
        return {id,delta,conflicts:[...conflicts],version:fingerprint(delta),...scopeCheck(delta,config.scope)};
      },
      release:()=>{live();active.delete(id);this.opened.delete(id);}
    };
  }
  prune({age=7*86400000,budget=2000000000,now=Date.now()}={}) {
    let kept=0;
    for(const item of this.db.prepare("SELECT * FROM jobs WHERE scope=? ORDER BY at DESC").all(this.scope)){
      if(active.has(item.id) || (item.at+age>now && kept+item.bytes<=budget)){kept+=item.bytes;continue;}
      guard(/^[a-f0-9-]{36}$/.test(item.id),bad);
      unpack(this.key,item.id,"draft",this.scope,item.body);
      const folder=join(directory(this.home),item.id);
      if(existsSync(folder)) {
        directory(folder);
        rmSync(folder,{recursive:true});
      }
      this.db.prepare("DELETE FROM jobs WHERE id=? AND scope=?").run(item.id,this.scope);
    }
  }
  close() {
    for(const id of this.opened)active.delete(id);
    this.opened.clear();this.db.close();
  }
}

// Each available slot runs sequentially. The caller owns the process boundary.
// No command or credential is accepted by this scheduler.
export async function distribute(draft,write,merge,signal) {
  const {writers}=draft.config;
  const check=()=>guard(!signal?.aborted,"Đã dừng.");
  const pending=await Promise.allSettled(draft.copies.map(async (cwd,slot)=>{
    for(let n=slot;n<writers.length;n+=draft.copies.length) {
      check();
      await write({cwd,writer:writers[n],goal:draft.config.goal,scope:[...draft.config.scope],signal});
      check();
      draft.changes(slot);
    }
  }));
  const failure=pending.find(x=>x.status==="rejected");
  if(failure) throw failure.reason;
  const report=draft.inspect();
  if(report.conflicts.length && merge) {
    check();
    await merge({copies:[...draft.copies],conflicts:[...report.conflicts],signal});
    check();
  }
  return draft.inspect();
}
