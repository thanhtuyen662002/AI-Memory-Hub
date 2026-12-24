import test from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { randomBytes,randomUUID as uuid } from "node:crypto";
import { join } from "node:path";
import { mkdtempSync,rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { digest } from "../server/files.mjs";
import { attached,transfer,partSize,eraseAttachments } from "../agent/attachments.mjs";
import { world,start } from "./pair-world.mjs";
import { person,until } from "./run-world.mjs";

const project="Quán", name="giá.txt";
function setup(t) {
  const dir=mkdtempSync(join(tmpdir(),"files-"));
  t.after(()=>rmSync(dir,{recursive:true,force:true,maxRetries:4}));
  return {dir,key:randomBytes(32)};
}
const begin=(bytes,ref=uuid(),filename=name)=>({ref,action:"begin",name:filename,size:bytes.length,hash:digest(bytes)});
function part(bytes,ref,n) {
  const chunk=bytes.subarray(n*partSize,(n+1)*partSize);
  return {ref,n,action:"part",data:chunk.toString("base64"),hash:digest(chunk)};
}
test("B4 · interrupted, duplicate and forged parts, scope, reservation, delete",async t=>{
  const log=setup(t),send=a=>transfer(log,project,a),task=uuid(),msg=uuid();
  const bytes=Buffer.from("sample\n".repeat(10000)),a=begin(bytes),{ref}=a;
  send(a);send(a);
  const piece=part(bytes,ref,0);
  send(piece);send(piece);
  assert.throws(()=>send({...piece,hash:"wrong"}));
  assert.throws(()=>transfer(log,"other",piece));
  await assert.rejects(attached(log,project,task,msg,[ref]),/chưa tải/);
  send(part(bytes,ref,1));
  const file=await attached(log,project,task,msg,[ref]);
  assert.match(file.text,/Chỉ trích/);
  file.bind(); file.bind();
  await assert.rejects(attached(log,project,uuid(),msg,[ref]));
  assert.throws(()=>send({action:"drop",ref}));
  eraseAttachments(log,task);
  const db=new DatabaseSync(join(log.dir,"attachments.db"));
  try {
    for(const table of ["files","parts"]) assert.equal(db.prepare("SELECT COUNT(*) n FROM "+table).get().n,0);
  } finally {db.close();}
});
test("B4 · 10 files, 50 MB, 500 MB reserved separately, wrong full hash and secrets",async t=>{
  const log=setup(t),send=a=>transfer(log,project,a);
  const files=Array.from({length:25},()=>({...begin(Buffer.from("a")),size:20000000}));
  for(const a of files)send(a);
  assert.throws(()=>send(begin(Buffer.from("b"))),/500 MB/);
  const take=ids=>attached(log,project,uuid(),uuid(),ids);
  await assert.rejects(take(files.slice(0,3).map(f=>f.ref)),/50 MB/);
  await assert.rejects(take(files.slice(0,11).map(f=>f.ref)),/10 tệp/);
  send({...files[0],action:"drop"});
  for(const secret of [true,false]){
    const raw=Buffer.from(secret?'password = "1234567890abcdef"':"one");
    const a=begin(secret?raw:Buffer.from("two"));
    send(a);send(part(raw,a.ref,0));
    await assert.rejects(take([a.ref]),secret?/riêng/:/chưa tải/);
  }
});
test("B4 · local room stores references only, duplicate send runs once, erasure cascades",async t=>{
  const w=await world(t),pc=w.machine("pc"),{hub}=pc;
  await hub.dispatch({op:"project",project});
  await start(pc);
  pc.put(project+"/a.md","sample"); await pc.go(2);
  const desk=hub.connector.desk,seen=[];
  desk.live=false;
  desk.perform=async(o,s,p)=>{seen.push(p);return {text:"Đã xem."}};
  desk.scope(desk.actor).save("profiles",[person("Mai")]);
  const task=uuid(),id=uuid(),refs=[];
  for(const file of ["menu.txt","giá.csv"]){
    const b=Buffer.from("Giá bánh,28000"),a=begin(b,uuid(),file);
    for(const op of [a,part(b,a.ref,0)])await hub.dispatch({op:"attachment",project,...op});
    refs.push(a.ref);
  }
  const msg={op:"run",project,id,task,new:true,text:"",attachments:refs,members:[],target:"cloud"};
  await hub.dispatch(msg);await hub.dispatch(msg);
  await until(()=>!hub.runs.size);
  assert.equal(seen.length,1);
  assert.match(seen[0],/menu.txt[\s\S]*giá.csv[\s\S]*28000/);
  const rows=hub.log.rows(task);
  assert.equal(rows.filter(x=>x.type==="user")[0].attachments.length,2);
  assert.ok(!rows.some(x=>x.type==="artifact"));
  await hub.dispatch({op:"delete",project,task});
  await assert.rejects(attached(hub.log,project,task,id,refs));
});
