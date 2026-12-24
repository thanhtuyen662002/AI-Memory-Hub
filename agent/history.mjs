// Host-only protocol. No IPC, model tools or write access to a live project.
// A target must provide atomic compare-and-replace and a compensation receipt.
// Until Windows handle/stream isolation is proven only tests supply a target.
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { statfsSync } from "node:fs";
import { seal,open } from "./log.mjs";
import { guard,digest,checkFiles } from "../server/files.mjs";
import { fingerprint,foldPath } from "./workbench.mjs";

export function describe(delta){
  const added=new Map(),moves=[],deletes=[],edited=[];
  for(const f of delta){
    if(f.before===null){
      const key=digest(f.after);
      if(!added.has(key))added.set(key,[]);
      added.get(key).push(f.path);
    }else if(f.after!==null)edited.push(f.path);
  }
  const counts=new Map();
  for(const f of delta)if(f.after===null)counts.set(f.before,(counts.get(f.before)||0)+1);
  for(const f of delta)if(f.after===null){
    const matches=added.get(digest(f.before));
    if(matches?.length===1 && counts.get(f.before)===1)moves.push({from:f.path,to:matches.pop()});
    else deletes.push(f.path);
  }
  return {moves,deletes,edited,added:[...added.values()].flat()};
}
export function verify(rows,delta,side){
  const touched=new Set(delta.map(f=>foldPath(f.path)));
  const want=delta.filter(f=>f[side]!==null);
  guard([...rows.keys()].filter(p=>touched.has(foldPath(p))).length===want.length &&
    want.every(f=>rows.get(f.path)?.text===f[side] && rows.get(f.path)?.mode===f.mode),
    "Tệp trên máy đã đổi. Hãy so lại.");
  return digest(JSON.stringify(want.map(f=>[f.path,rows.get(f.path).identity]).sort()));
}
const meta=(id,base)=>({id,base,kind:"history-v1"});
const limit=500000000;
export class History {
  #pending=new WeakMap();
  #authorize;
  constructor(bench,targets,{budget=limit,authorize}={}){
    this.#authorize=authorize;
    guard(targets.length && new Set(targets.map(t=>t.id)).size===targets.length,"Thiếu máy đích.");
    this.bench=bench;this.targets=Object.freeze([...targets]);this.budget=Math.min(limit,budget);
    bench.db.exec("CREATE TABLE IF NOT EXISTS saves(seq INTEGER PRIMARY KEY,project TEXT,id TEXT UNIQUE,body TEXT,pending INTEGER); CREATE TABLE IF NOT EXISTS save_audit(id TEXT PRIMARY KEY,project TEXT,body TEXT); CREATE UNIQUE INDEX IF NOT EXISTS busy_save ON saves(project) WHERE pending=1");
  }
  latest(){
    const {db,scope}=this.bench;
    const row=db.prepare("SELECT * FROM saves WHERE project=? ORDER BY seq DESC LIMIT 1").get(scope);
    guard(!row?.pending,"Lần lưu trước bị gián đoạn. Cần phục hồi từ bản sao trước khi tiếp tục.");
    return row;
  }
  // Only remove an interrupted reservation after every participant has
  // independently confirmed the complete original state. Never overwrite drift.
  #exclusive(work){
    const gate=new DatabaseSync(join(this.bench.storage,"save-lock.db"));
    try{gate.exec("PRAGMA busy_timeout=0;BEGIN EXCLUSIVE");return work();}
    finally{gate.close();}
  }
  recover(){return this.#exclusive(()=>this.#recover());}
  #recover(){
    const {db,scope,key}=this.bench;
    db.exec("BEGIN IMMEDIATE");
    try{
      const row=db.prepare("SELECT * FROM saves WHERE project=? AND pending=1").get(scope);
      guard(row,"Không có lần lưu bị gián đoạn.");
      const {delta,devices,before}=open(key,{...meta(row.id,scope),blob:row.body});
      guard(devices.length===this.targets.length && this.targets.every((t,i)=>
        devices[i]===t.id && verify(t.snapshot(),delta,"before")===before[i]),"Cần kiểm tra từng máy để phục hồi.");
      db.prepare("DELETE FROM saves WHERE project=? AND id=?").run(scope,row.id);
      db.exec("COMMIT");
    } catch(e){db.exec("ROLLBACK");throw e;}
  }
  preview(job){
    job.checkSource();
    const r=job.inspect();
    guard(!r.conflicts.length,"Cần gộp xong trước.");
    return this.#prepare(r.delta,{job,head:this.latest()?.id,outside:r.outside});
  }
  undo(){
    const row=this.latest(),{key,scope}=this.bench;
    guard(row,"Chưa có mốc để hoàn tác.");
    const {delta,devices,post}=open(key,{...meta(row.id,scope),blob:row.body});
    guard(JSON.stringify(devices)===JSON.stringify(this.targets.map(t=>t.id)),"Đích đã đổi.");
    return this.#prepare(delta.map(f=>({...f,before:f.after,after:f.before})),{head:row.id,post,undo:true});
  }
  #prepare(delta,context){
    guard(delta.length,"Chưa có thay đổi.");
    const version=fingerprint(delta),id=randomUUID(),devices=this.targets.map(t=>t.id);
    const before=this.targets.map(t=>{
      const rows=t.snapshot();
      if(devices.length>1){
        const projected=new Map([...rows].map(([path,f])=>[path,{path,text:f.text}]));
        checkFiles([...projected.values()]);
        for(const {path,after} of delta)after===null?projected.delete(path):projected.set(path,{path,text:after});
        checkFiles([...projected.values()]);
      }
      return verify(rows,delta,"before");
    });
    if(context.post)guard(JSON.stringify(before)===JSON.stringify(context.post),"Tệp đã đổi sau khi lưu.");
    const ticket=Object.freeze({...describe(delta),id,version,devices,sync:devices.length>1&&delta.length>25,
      outside:context.outside??[],undo:!!context.undo,over:delta.length>500,
      token:digest(JSON.stringify([id,version,devices,before,context.head]))});
    for(const v of Object.values(ticket))if(Array.isArray(v)){v.forEach(x=>Object.freeze(x));Object.freeze(v);}
    const data={devices,delta,before,undo:ticket.undo,at:Date.now()};
    const {key,scope}=this.bench;
    const body=seal(key,meta(id,scope),data);
    this.space(body,context.undo?context.head:"");
    this.#pending.set(ticket,{context,data,body,required:ticket.sync||ticket.over||delta.filter(f=>f.after===null).length>10||ticket.outside.length||ticket.undo});
    return ticket;
  }
  space(body,skip){
    const {storage,scope,db}=this.bench,disk=statfsSync(storage);
    const {used}=db.prepare("SELECT coalesce(sum(length(body)),0) used FROM (SELECT body FROM saves WHERE project=? AND id<>? ORDER BY seq DESC LIMIT 19)").get(scope,skip);
    guard(used+body.length+2048<=this.budget && disk.bavail*disk.bsize>body.length*4+1048576,"Không đủ chỗ để giữ 20 mốc.");
  }
  audit(){
    const {db,key,scope}=this.bench;
    return db.prepare("SELECT id,body FROM save_audit WHERE project=? ORDER BY rowid DESC LIMIT 100").all(scope)
      .map(({id,body})=>open(key,{id,base:scope,kind:"save-audit",blob:body}));
  }
  apply(ticket,proof){return this.#exclusive(()=>this.#apply(ticket,proof));}
  #apply(ticket,proof){
    const item=this.#pending.get(ticket);
    guard(item && proof?.review===ticket.version && proof.checks===ticket.version &&
      (!item.required||proof.owner===ticket.token),"Cần duyệt và kiểm tra đúng bản này.");
    guard(this.#authorize?.(ticket,proof,item.required)===true,"Chưa có quyền lưu trên máy này.");
    this.#pending.delete(ticket);
    const {db,scope,key}=this.bench,{context,data,body}=item,{delta,devices,before}=data;
    guard(fingerprint(delta)===ticket.version,"Khác biệt đã đổi.");
    db.exec("BEGIN IMMEDIATE");
    try{
      guard(this.latest()?.id===context.head,"Máy khác đã lưu.");
      this.space(body,context.undo?context.head:"");
      if(context.job){
        context.job.checkSource();
        const next=context.job.inspect();
        guard(!next.conflicts.length && next.version===ticket.version,"Bản nháp đã đổi.");
      }
      this.targets.forEach((t,i)=>guard(t.id===devices[i] && verify(t.snapshot(),delta,"before")===before[i],"Máy đích vừa đổi."));
      db.prepare("INSERT INTO saves(project,id,body,pending) VALUES(?,?,?,1)").run(scope,ticket.id,body);
      db.exec("COMMIT");
    }catch(e){db.exec("ROLLBACK");throw e;}
    const rollback=[];
    try{
      for(const [i,t] of this.targets.entries())rollback.push(t.replace(delta,before[i]));
      const post=this.targets.map(t=>verify(t.snapshot(),delta,"after"));
      db.exec("BEGIN IMMEDIATE");
      const record={at:Date.now(),writers:context.job?.config.writers??[],devices,paths:delta.map(f=>f.path),undo:ticket.undo,version:ticket.version};
      db.prepare("INSERT INTO save_audit VALUES(?,?,?)").run(ticket.id,scope,seal(key,{id:ticket.id,base:scope,kind:"save-audit"},record));
      if(ticket.undo){
        db.prepare("DELETE FROM saves WHERE project=? AND id IN (?,?)").run(scope,ticket.id,context.head);
        const prev=this.latest();
        if(prev){
          const info=meta(prev.id,scope),entry=open(key,{...info,blob:prev.body});
          if(JSON.stringify(entry.devices)===JSON.stringify(devices)){
            let post;
            try{post=this.targets.map(t=>verify(t.snapshot(),entry.delta,"after"));}catch{/* previous edits have drifted, leave that undo locked */}
            if(post)db.prepare("UPDATE saves SET body=? WHERE id=?").run(seal(key,info,{...entry,post}),prev.id);
          }
        }
      }else db.prepare("UPDATE saves SET pending=0,body=? WHERE id=?").run(seal(key,meta(ticket.id,scope),{...data,post}),ticket.id);
      db.prepare("DELETE FROM saves WHERE project=? AND seq NOT IN (SELECT seq FROM saves WHERE project=? ORDER BY seq DESC LIMIT 20)").run(scope,scope);
      db.exec("COMMIT");
    }catch(e){
      if(db.isTransaction)db.exec("ROLLBACK");
      for(const undo of rollback.reverse())undo();
      for(const t of this.targets)verify(t.snapshot(),delta,"before");
      db.prepare("DELETE FROM saves WHERE id=? AND pending=1").run(ticket.id);
      throw e;
    }
    return ticket.id;
  }
}
