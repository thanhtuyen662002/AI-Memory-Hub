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
    !textIssue(path) && clean(path)===path && (dir || !formats.test(path) || /\.csv$/i.test(path));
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
      if(source && e.isSymbolicLink()){excluded.push(textIssue(p)?"[đã ẩn]":clean(p));continue;}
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
      let f;
      try {f=readEntry(root,p);}
      catch(e){if(!source) throw e;excluded.push(clean(p));continue;}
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
    guard(!b || (a ? a.mode===b.mode : (b.mode&0o200)!==0 && !(b.mode&0o111)),"Quyền tệp đã đổi. Không lưu.");
    if(a?.hash!==b?.hash) delta.push({path,before:a?.text??null,after:b?.text??null,mode:a?.mode??b.mode});
  }
  return delta;
}
export const fingerprint=rows=>digest(JSON.stringify(rows.map(f=>[f.path,f.before,f.after,f.mode])));
const accepts=(pattern,path)=>{
  if(pattern==="**") return true;
  const dir=pattern.replace(/\/(?:\*\*)?$/,""), name=foldPath(path);
  if(!dir.includes("*") && name.startsWith(foldPath(dir)+"/"))return true;
  const parts=foldPath(pattern).split("/"),names=name.split("/");
  return parts.length===names.length && parts.every((s,i)=>{
    const chunks=s.split("*");
    if(chunks.length===1)return s===names[i];
    const last=chunks.pop(),first=chunks.shift();
    if(!names[i].startsWith(first)||!names[i].endsWith(last))return false;
    let pos=first.length;
    for(const chunk of chunks) {
      const at=names[i].indexOf(chunk,pos);
      if(at<0)return false;
      pos=at+chunk.length;
    }
    return pos+last.length<=names[i].length;
  });
};
export function scopeCheck(delta,scope) {
  guard(Array.isArray(scope) && scope.length && scope.every(x=>typeof x==="string" && x && !x.includes("..") && !/[\\:]/.test(x)
    && (x==="**" || (!x.startsWith("/") && (!x.includes("**") || (x.endsWith("/**") && !x.slice(0,-3).includes("*")))))),"Vùng sửa không hợp lệ.");
  return {outside:delta.filter(f=>!scope.some(s=>accepts(s,f.path))).map(x=>x.path),over:delta.length>500};
}
function lock(storage,id){
  const path=join(directory(storage),"lease-"+id+".db");
  if(existsSync(path))regular(storage,"lease-"+id+".db");
  const db=new DatabaseSync(path);
  try {db.exec("PRAGMA busy_timeout=0;BEGIN EXCLUSIVE");return db;}
  catch {db.close();throw Error("Bản nháp đang dùng.");}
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
    db.exec("PRAGMA busy_timeout=3000; PRAGMA foreign_keys=ON; CREATE TABLE IF NOT EXISTS progress(job TEXT REFERENCES jobs(id) ON DELETE CASCADE,n INTEGER,blob TEXT,PRIMARY KEY(job,n)); PRAGMA synchronous=FULL; CREATE TABLE IF NOT EXISTS jobs(id TEXT PRIMARY KEY,scope TEXT,body TEXT,at INTEGER,bytes INTEGER); CREATE TABLE IF NOT EXISTS baseline(job TEXT REFERENCES jobs(id) ON DELETE CASCADE,n INTEGER,blob TEXT,PRIMARY KEY(job,n))");
    this.opened=new Map();
  }
  create({writers,scope,goal,handoff=false},available) {
    scopeCheck([],scope);
    guard(Array.isArray(writers) && writers.length && new Set(writers).size===writers.length && writers.every(w=>typeof w==="string" && w.trim() && !textIssue(w)),"Cần tên người viết khác nhau.");
    guard(typeof goal==="string" && goal.trim() && !textIssue(goal),"Mục tiêu không hợp lệ.");
    const {rows,total,excluded}=tree(this.root,true);
    const disk=statfsSync(this.home),free=Math.min(disk.bavail*disk.bsize,available??Infinity);
    const vault=statfsSync(this.storage);
    guard(vault.bavail*vault.bsize>total*2+1048576 && free>total*3+1048576,"Không đủ chỗ cho mốc gốc và một bản nháp.");
    const slots=handoff?1:Math.min(writers.length,Math.max(1,Math.floor((free-total*2-1048576)/Math.max(total,1))));
    const id=randomUUID(),db=this.db,info={writers,scope,goal,handoff,excluded,slots,count:rows.size};
    db.exec("BEGIN IMMEDIATE");
    try {
      db.prepare("INSERT INTO jobs VALUES(?,?,?,?,?)").run(id,this.scope,pack(this.key,id,"draft",this.scope,info),Date.now(),total*(1+slots));
      const put=db.prepare("INSERT INTO baseline VALUES(?,?,?)");
      let i=0;
      for(const entry of rows.values()) {put.run(id,i,pack(this.key,id,"baseline",i,entry));i++;}
      db.exec("COMMIT");
    } catch(e) {db.exec("ROLLBACK");throw e;}
    try {return this.resume(id);}
    catch(error) {
      db.prepare("DELETE FROM jobs WHERE id=?").run(id);
      const folder=join(this.home,id);
      if(existsSync(folder))rmSync(directory(folder),{recursive:true,force:true});
      throw error;
    }
  }
  resume(id) {
    guard(/^[a-f0-9-]{36}$/.test(id) && !active.has(id),"Bản nháp đang dùng hoặc không hợp lệ.");
    const lease=lock(this.storage,id);
    try {return this.restore(id,lease);}
    catch(error){lease.close();throw error;}
  }
  restore(id,lease) {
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
    const snapshots=new Map(),copies=[],positions=[];
    for(const {n,blob} of this.db.prepare("SELECT n,blob FROM progress WHERE job=?").iterate(id))
      snapshots.set(n,unpack(this.key,id,"progress",n,blob));
    const prepare=(slot,n)=>{
      const copy=join(folder,"writer-"+n);
      if(!existsSync(copy)){
        const tmp=join(folder,randomUUID());
        mkdirSync(tmp,{mode:0o700});
        try {
          for(const entry of base.values())saveNew(tmp,entry);
          renameSync(tmp,copy);
        } finally {if(existsSync(tmp))rmSync(directory(tmp),{recursive:true,force:true});}
      }
      positions[slot]=n;
      copies[slot]=directory(copy);
    };
    for(let slot=0;slot<config.slots;slot++){
      let n=slot;
      while(snapshots.has(n) && n+config.slots<config.writers.length)n+=config.slots;
      prepare(slot,n);
    }
    this.db.prepare("UPDATE jobs SET at=? WHERE id=?").run(Date.now(),id);
    active.add(id);this.opened.set(id,lease);
    const live=()=>guard(this.opened.get(id)===lease,"Bản nháp đã đóng.");
    const changes=slot=>{live();return differences(base,tree(copies[slot]).rows);};
    const merged=join(folder,"merged");
    const all=()=>{
      const items=new Map(snapshots);
      positions.forEach((n,slot)=>items.set(n,changes(slot)));
      return [...items].sort(([a],[b])=>a-b).map(([,v])=>v);
    };
    const combine=()=>{
      const chosen=new Map(),conflicts=new Set();
      for(const list of all()) {
        const perWriter=new Map();
        for(const f of list) {
          const name=foldPath(f.path);
          if(!perWriter.has(name))perWriter.set(name,[]);
          perWriter.get(name).push(f);
        }
        for(const [key,items] of perWriter){
          if(chosen.has(key) && fingerprint(chosen.get(key))!==fingerprint(items)) conflicts.add(items[0].path);
          else chosen.set(key,items);
        }
      }
      const delta=[...chosen.values()].flat().sort((a,b)=>a.path<b.path?-1:1);
      return {delta,conflicts:[...conflicts]};
    };
    const report=(delta,conflicts,dir)=>({id,delta:conflicts.length?[]:delta,conflicts,merged:dir,version:fingerprint(delta),...scopeCheck(delta,config.scope)});
    return {id,config,copies,changes,
      completed:n=>snapshots.has(n),
      capture:(slot,n)=>{
        live();guard(positions[slot]===n,bad);
        const edits=changes(slot);
        this.db.prepare("INSERT INTO progress VALUES(?,?,?)").run(id,n,pack(this.key,id,"progress",n,edits));
        snapshots.set(n,edits);
        if(n+copies.length<config.writers.length){
          rmSync(directory(copies[slot]),{recursive:true,force:true});
          prepare(slot,n+copies.length);
        }
      },
      async combine(merge,signal) {
        live();
        const {delta,conflicts}=combine();
        if(conflicts.length && !merge)return report(delta,conflicts);
        const tmp=join(folder,randomUUID());
        mkdirSync(tmp,{mode:0o700});
        try {
          const target=new Map(base),blocked=new Set(conflicts.map(foldPath));
          for(const f of delta)if(f.after===null)target.delete(f.path);
          for(const f of delta)if(f.after!==null)target.set(f.path,{...f,text:f.after});
          for(const f of target.values())if(!blocked.has(foldPath(f.path)))saveNew(tmp,f);
          if(conflicts.length){
            for(const p of conflicts)parentFor(tmp,p,true);
            await merge({cwd:tmp,copies:[...copies],conflicts:[...conflicts],edits:structuredClone(all()),signal});
            live();
            const written=new Set([...tree(tmp).rows.keys()].map(foldPath));
            for(const key of blocked)if(!written.has(key)){
              // Compatibility with parallel writers that reconcile every copy in place.
              const versions=copies.map((_,i)=>changes(i).find(f=>foldPath(f.path)===key && f.after!==null));
              guard(copies.length===config.writers.length && versions.every(f=>f && f.path===versions[0].path && f.after===versions[0].after),"Chưa gộp xong.");
              saveNew(tmp,{...versions[0],text:versions[0].after});
            }
          }
          guard(!signal?.aborted,"Đã dừng.");
          const result=differences(base,tree(tmp).rows);
          if(existsSync(merged))rmSync(directory(merged),{recursive:true,force:true});
          renameSync(tmp,merged);
          return report(result,[],merged);
        } finally {if(existsSync(tmp))rmSync(directory(tmp),{recursive:true,force:true});}
      },
      checkSource:()=>{
        live();
        const now=tree(this.root,true).rows;
        guard(!differences(base,now).length && [...base].every(([p,a])=>a.identity===now.get(p)?.identity),"Tệp gốc vừa đổi. Cần so lại.");
      },
      inspect:()=>{
        live();
        if(existsSync(merged))return report(differences(base,tree(merged).rows),[],merged);
        const {delta,conflicts}=combine();
        return report(delta,conflicts);
      },
      release:()=>{live();active.delete(id);this.opened.delete(id);lease.close();}
    };
  }
  prune({age=7*86400000,budget=2000000000,now=Date.now()}={}) {
    let kept=0;
    for(const item of this.db.prepare("SELECT * FROM jobs WHERE scope=? ORDER BY at DESC").all(this.scope)){
      guard(/^[a-f0-9-]{36}$/.test(item.id),bad);
      unpack(this.key,item.id,"draft",this.scope,item.body);
      const folder=join(directory(this.home),item.id);
      const size=dir=>readdirSync(directory(dir)).reduce((sum,p)=>{
        const path=join(dir,p),s=lstatSync(path);
        return sum+(s.isDirectory()&&!s.isSymbolicLink()?size(path):s.size);
      },0);
      const bytes=existsSync(folder)?Math.max(item.bytes,size(folder)):item.bytes;
      if(active.has(item.id) || (item.at+age>now && kept+bytes<=budget)){kept+=bytes;continue;}
      let lease;
      try {lease=lock(this.storage,item.id);}catch{kept+=bytes;continue;}
      try {
      if(existsSync(folder)) {
        directory(folder);
        rmSync(folder,{recursive:true,force:true});
      }
      this.db.prepare("DELETE FROM jobs WHERE id=? AND scope=?").run(item.id,this.scope);
      }finally{lease.close();}
      rmSync(join(this.storage,"lease-"+item.id+".db"),{force:true});
    }
  }
  close() {
    for(const [id,lease] of this.opened){active.delete(id);lease.close();}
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
      if(draft.completed(n))continue;
      await write({cwd:draft.copies[slot],writer:writers[n],goal:draft.config.goal,scope:[...draft.config.scope],signal});
      check();
      draft.capture(slot,n);
    }
  }));
  const failure=pending.find(x=>x.status==="rejected");
  if(failure) throw failure.reason;
  check();
  return draft.combine(merge,signal);
}
