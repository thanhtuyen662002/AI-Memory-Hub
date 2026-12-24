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
  const bytes=Buffer.from("sample\n".repeat(160000)),a=begin(bytes),{ref}=a;
  send(a);send(a);
  const piece=part(bytes,ref,0);
  send(piece);send(piece);
  assert.throws(()=>send({...piece,hash:"wrong"}));
  assert.throws(()=>transfer(log,"other",piece));
  await assert.rejects(attached(log,project,task,msg,[ref]),/chưa tải/);
  await send(part(bytes,ref,1));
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
    send(a);
    await assert.rejects(async()=>send(part(raw,a.ref,0)),secret?/riêng/:/chưa tải/);
    await assert.rejects(take([a.ref]),/chưa tải/);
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
  await Promise.all([hub.dispatch(msg),hub.dispatch(msg)]);
  await hub.dispatch(msg);
  await until(()=>!hub.runs.size);
  assert.equal(seen.length,1);
  assert.match(seen[0],/menu.txt[\s\S]*giá.csv[\s\S]*28000/);
  const rows=hub.log.rows(task);
  assert.equal(rows.filter(x=>x.type==="user")[0].attachments.length,2);
  assert.ok(!rows.some(x=>x.type==="artifact"));
  await hub.dispatch({op:"delete",project,task});
  await assert.rejects(attached(hub.log,project,task,id,refs));
});

import { readFileSync } from "node:fs";
test("R44 · 50 MB in ten files fits web request rate and worker ships",()=>{
  assert.ok(Math.ceil(50000000/partSize)+20<180);
  for(const p of ["ops/web/install.sh","ops/web/deploy.mjs"])assert.match(readFileSync(p,"utf8"),/document-worker\.mjs/);
  assert.match(readFileSync("enterprise/http.mjs","utf8"),/attachment/);
});
test("R46 · vault and Windows names blocked; unverified parts stay off disk",async t=>{
  const log=setup(t),bytes=Buffer.from('password = "1234567890abcdef"');
  const send=a=>transfer(log,project,a);
  for(const p of ["CON.txt","id_ed25519","service-account.json"]) await assert.rejects(async()=>send(begin(bytes,uuid(),p)));
  const a=begin(bytes);await send(a);
  await assert.rejects(async()=>send(part(bytes,a.ref,0)),/riêng/);
  const db=new DatabaseSync(join(log.dir,"attachments.db"));
  try {assert.equal(db.prepare("select count(*) n from parts").get().n,0);}finally{db.close();}
});
test("R47 · rolled-back message releases the reservation for a different retry",async t=>{
  const log=setup(t),bytes=Buffer.from("test"),a=begin(bytes);
  await transfer(log,project,a);await transfer(log,project,part(bytes,a.ref,0));
  const file=await attached(log,project,uuid(),uuid(),[a.ref]);
  file.bind();file.unbind();
  (await attached(log,project,uuid(),uuid(),[a.ref])).bind();
});

import { upload } from "../src/uploads.ts";
test("R48 · retry a lost response once, clean up on permanent network loss",async t=>{
  const log=setup(t), file=new File(["tên,giá\n".repeat(100001)],"bảng.csv");
  for(const online of [true,false]){
    let lost=false,dropped=0;
    const room={draft:{},call:async(_,a)=>{
      const result=await transfer(log,project,a);
      if(a.action==="part" && (!lost || !online)){lost=true;throw online ? Object.assign(Error("offline"),{network:true}) : new TypeError("offline");}
      if(a.action==="drop")dropped++;
      return result;
    }};
    if(online)assert.equal((await upload(room,[file])).refs.length,1);
    else {await assert.rejects(upload(room,[file]),/offline/);assert.equal(dropped,1);}
  }
});

import { requested } from "../agent/approval.mjs";
test("R45 · Windows upload reaches VPS room when selected",async t=>{
  const {hub}=(await world(t)).machine("pc");
  await hub.dispatch({op:"hybrid",project,action:"configure",target:"cloud"});
  const calls=[],send=hub.call;
  hub.call=async(path,data)=>{calls.push(path);return send(path,data);};
  const bytes=Buffer.from("hello"),a=begin(bytes);
  for(const op of [a,part(bytes,a.ref,0)])await hub.dispatch({op:"attachment",project,...op});
  assert.equal(calls.filter(c=>c==="/api/attachment").length,2);
});
test("R47 · concurrent bind to two messages never frees a stored attachment",async t=>{
  const log=setup(t),raw=Buffer.from("text"),a=begin(raw),task=uuid();
  transfer(log,project,a);await transfer(log,project,part(raw,a.ref,0));
  const take=()=>attached(log,project,task,uuid(),[a.ref]);
  const first=await take(),other=await take();
  first.bind();
  assert.throws(()=>other.bind());
  other.unbind();
  assert.throws(()=>transfer(log,project,{action:"drop",ref:a.ref}));
});
test("R48 · plan on another machine explicitly says it lacks attached data",t=>{
  const log=setup(t),row={id:uuid(),task:uuid(),project,type:"user",text:"x",attachments:[{id:uuid(),name:"a.md"}]};
  assert.match(requested([row],{ref:row.id},log),/nơi đã gửi/);
});
test("R49 · reject final part after lost upload state",async t=>{
  const log=setup(t),b=Buffer.alloc(partSize+1,65),a=begin(b);
  transfer(log,project,a);
  await assert.rejects(async()=>transfer(log,project,part(b,a.ref,1)),/chưa tải/);
});

test("R51 · link synchronized files without reading their encrypted text",async t=>{
  const {bindAttachments}=await import("../agent/attachments.mjs");
  const log=setup(t),task=uuid(),msg=uuid(),bytes=Buffer.from("test"),a=begin(bytes);
  transfer(log,project,a);await transfer(log,project,part(bytes,a.ref,0));
  bindAttachments({...log,key:randomBytes(32)},project,task,msg,[a.ref]);
  assert.throws(()=>transfer(log,project,{ref:a.ref,action:"drop"}));
  eraseAttachments(log,task);
  await assert.rejects(attached(log,project,task,msg,[a.ref]));
});
test("R52 · concurrent conversions are bounded before reading documents",async t=>{
  const log=setup(t),bytes=Buffer.from("fake");
  const send=async()=>{
    const a=begin(bytes,uuid(),"a.docx");transfer(log,project,a);
    return transfer(log,project,part(bytes,a.ref,0));
  };
  const all=await Promise.allSettled([send(),send(),send()]);
  assert.ok(all.some(x=>/nhiều tệp/.test(x.reason?.message)));
});
test("R45 · Windows hosted files reserve only server space, with request headroom",async t=>{
  const {hub}=(await world(t)).machine("pc");
  await hub.dispatch({op:"hybrid",project,action:"configure",target:"cloud"});
  const bytes=Buffer.from("abc"),a=begin(bytes);
  await hub.dispatch({op:"attachment",project,...a});
  const {existsSync}=await import("node:fs");
  assert.equal(existsSync(join(hub.log.dir,"attachments.db")),false);
  assert.ok(Math.ceil(50000000/partSize)+20<100);
});

test("R53 · resolve on the VPS reserves the conversation, next turn can recall it",async t=>{
  const {hub}=(await world(t)).machine("pc");
  await hub.dispatch({op:"hybrid",project,action:"configure",target:"cloud"});
  const bytes=Buffer.from("nội dung"),a=begin(bytes);
  for(const op of [a,part(bytes,a.ref,0)])await hub.dispatch({op:"attachment",project,...op});
  const task=uuid(),msg=uuid();
  const resolve=task=>hub.call("/api/attachment",JSON.stringify({project,task,msg,action:"resolve",ids:[a.ref]}));
  assert.ok((await resolve(task)).ok);
  assert.equal((await resolve(uuid())).ok,false);
  const {attachmentReader}=await import("../agent/attachments.mjs");
  const row={task,project,id:msg,type:"user",text:"hi",attachments:[{id:a.ref}]};
  assert.match(requested([row],{ref:msg},await attachmentReader(hub,[row])),/nội dung/);
});

test("N15 · rejecting a final part preserves the first error and removes the upload", async t => {
  const log = setup(t), actions = [];
  const room = { draft:{}, call: async (_, a) => {
    actions.push(a.action);
    return transfer(log, project, a);
  }};
  await assert.rejects(upload(room, [new File(['password = "1234567890abcdef"'], "sample.txt")]), /thông tin riêng/);
  assert.deepEqual(actions, ["begin", "part", "drop"]);
});

test("N15 · a failed resolution cannot reserve even the first complete file", async t => {
  const log = setup(t), bytes = Buffer.from("nội dung"), a = begin(bytes), b = begin(bytes);
  for (const item of [a,b]) transfer(log, project, item);
  await transfer(log, project, part(bytes, a.ref, 0));
  await assert.rejects(attached(log, project, uuid(), uuid(), [a.ref,b.ref], true), /chưa tải/);
  await transfer(log, project, part(bytes, b.ref, 0));
  const answer = await attached(log, project, uuid(), uuid(), [a.ref,b.ref], true);
  assert.equal(answer.refs.length, 2);
});

test("N15 · Windows to VPS releases the reservation before a new conversation retries", async t => {
  const {hub} = (await world(t)).machine("pc");
  await hub.dispatch({op:"hybrid",project,action:"configure",target:"cloud"});
  const bytes = Buffer.from("giá"), a = begin(bytes);
  for (const op of [a,part(bytes,a.ref,0)]) await hub.dispatch({op:"attachment",project,...op});
  const send = members => hub.dispatch({op:"run",project,target:"cloud",id:uuid(),text:"Xem",members,attachments:[a.ref]});
  await assert.rejects(send([uuid()]), e => !/chưa tải/.test(e.message));
  const resolve = task => hub.call("/api/attachment", JSON.stringify({project,task,msg:uuid(),action:"resolve",ids:[a.ref]}));
  assert.equal((await resolve(uuid())).ok,true);
  assert.equal((await resolve(uuid())).ok,false);
});

test("N15 · a rejected 50 MB batch releases all files, stale rollback cannot undo a retry", async t => {
  const log=setup(t), bytes=Buffer.from("x"), items=[begin(bytes),begin(bytes),begin(bytes)];
  const ids=items.map(a=>a.ref);
  for(const a of items) {
    transfer(log,project,a);
    await transfer(log,project,part(bytes,a.ref,0));
  }
  // Exercise the declared-size guard without allocating 60 MB.
  const db=new DatabaseSync(join(log.dir,"attachments.db"));
  try {
    db.exec("UPDATE files SET size=20000000");
    await assert.rejects(attached(log,project,uuid(),uuid(),ids,true),/50 MB/);
    db.exec("UPDATE files SET size=1");
  } finally { db.close(); }
  const { releaseAttachments }=await import("../agent/attachments.mjs");
  const task=uuid(), token=uuid();
  await attached(log,project,task,uuid(),ids,true,token);
  releaseAttachments(log,project,task,token);
  await attached(log,project,task,uuid(),ids,true,uuid());
  releaseAttachments(log,project,task,token);
  await assert.rejects(attached(log,project,uuid(),uuid(),ids,true),/chưa tải/);
});

test("Windows inline text retains name and content checks before being added to chat", async t=>{
  const {hub}=(await world(t)).machine("pc");
  await hub.dispatch({op:"hybrid",project,action:"configure",target:"cloud"});
  for (const file of [{name:"credentials.json",text:"data"},{name:"a.txt",text:'password = "1234567890abcdef"'}]) {
    const id=uuid();
    await assert.rejects(hub.dispatch({op:"run",project,id,text:"Xem",members:[],target:"cloud",file}),/riêng/);
    assert.equal(hub.log.events.has(id),false);
  }
});

test("R171 · program code and project settings may be sent by themselves, as in 5f450c8", async () => {
  const { checkInline } = await import("../agent/attachments.mjs");
  for (const name of ["auth.ts", "key-utils.ts", "tokens.css", "access-control.ts", ".gitignore"])
    assert.doesNotThrow(() => checkInline({ name, text: "ok = 1" }), name);
  for (const name of [".env", ".env.json", ".npmrc", "id_rsa.ts", "id_ed25519", "auth.json", "credentials.txt", "service-account.json", "CON.ts", "a?.ts"])
    assert.throws(() => checkInline({ name, text: "ok = 1" }), /Tên tệp/, name);
  assert.throws(() => checkInline({ name: "auth.ts", text: 'const password="abcd1234efgh5678ijkl"' }), /thông tin riêng/);
});
