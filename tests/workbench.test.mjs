import test from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { existsSync,writeFileSync,unlinkSync,readFileSync,symlinkSync,linkSync,chmodSync } from "node:fs";
import { example } from "./bench-fixture.mjs";
import { Workbench,scopeCheck,allowedName } from "../agent/workbench.mjs";
test("C1 · 60 physical edits, original kept, restart, active and old cleanup",t=>{
  const {bench,root,opts,plan,names}=example(t);
  writeFileSync(join(root,".env"),"private");
  const draft=bench.create(plan),copy=draft.copies[0];
  assert.ok(!existsSync(join(copy,".env")));
  assert.equal(draft.inspect().delta.length,0);
  for(const p of names) writeFileSync(join(copy,p),"Mới "+p+"\n");
  assert.equal(draft.inspect().delta.length,60);
  draft.checkSource();
  bench.close();
  const next=new Workbench(opts);
  try {
    const again=next.resume(draft.id);
    assert.equal(again.inspect().delta.length,60);
    assert.throws(()=>next.resume(draft.id));
    next.prune({age:0,budget:0});
    assert.ok(existsSync(copy));
    again.release();next.prune({age:0,budget:0});
    assert.ok(!existsSync(copy));
    assert.match(readFileSync(join(root,names[0]),"utf8"),/Giá gốc/);
  } finally {next.close();}
});
test("C1 · merge isolated writers and block conflicts, stale source, over 500",t=>{
  const {bench,root,plan,names}=example(t,2);
  const draft=bench.create({...plan,writers:["Mây","Bơ"],scope:["khu0/*.md"]});
  const [a,b]=draft.copies;
  writeFileSync(join(a,names[0]),"A");
  writeFileSync(join(b,names[1]),"B");
  assert.deepEqual(draft.inspect().outside,[names[1]]);
  assert.equal(draft.inspect().delta.length,2);
  writeFileSync(join(b,names[0]),"C");
  assert.deepEqual(draft.inspect().conflicts,[names[0]]);
  writeFileSync(join(root,names[0]),"Khách đổi");
  assert.throws(draft.checkSource,/vừa đổi/);
  assert.ok(scopeCheck(Array.from({length:501},(_,i)=>({path:i+".js"})),["**"]).over);
});
test("C1 · reject links, permission changes, forbidden names, quota and altered baseline",t=>{
  const {bench,root,plan,names}=example(t,1);
  assert.throws(()=>bench.create(plan,0),/đủ chỗ/);
  const draft=bench.create(plan),[copy]=draft.copies,link=join(copy,"evil.md");
  linkSync(join(root,names[0]),link);assert.throws(draft.inspect);unlinkSync(link);
  symlinkSync(root,link,process.platform==="win32"?"junction":"dir");
  assert.throws(draft.inspect);unlinkSync(link);
  const f=join(copy,names[0]);chmodSync(f,0o444);
  assert.throws(draft.inspect,/Quyền/);chmodSync(f,0o644);
  for(const name of ["CON.txt","a.md:side","../a.md",".git/config",".hub/MEMORY.md",".env","NUL.txt","dir./b.md"])
    assert.equal(allowedName(name),false,name);
  draft.release();
  bench.db.exec("DELETE FROM baseline");
  assert.throws(()=>bench.resume(draft.id),/đầy đủ/);
});

import { distribute } from "../agent/workbench.mjs";
test("C1 · serialize on low space and recheck a delegated merge",async t=>{
  const {bench,plan,names}=example(t,2),opts={...plan,writers:["An","Bình"]};
  const parallel=bench.create(opts);
  const write=({cwd,writer})=>writeFileSync(join(cwd,names[0]),writer);
  const result=await distribute(parallel,write,({copies,conflicts})=>{
    assert.deepEqual(conflicts,[names[0]]);
    for(const cwd of copies)writeFileSync(join(cwd,names[0]),"An và Bình");
  });
  assert.equal(result.conflicts.length,0);
  assert.equal(result.delta[0].after,"An và Bình");
  const total=Buffer.byteLength(result.delta[0].before)*2;
  const serial=bench.create(opts,1048576+3*total+1);
  assert.equal(serial.copies.length,1);
  const order=[];
  await distribute(serial,({writer})=>order.push(writer));
  assert.deepEqual(order,opts.writers);
  const stop=new AbortController();
  stop.abort();
  await assert.rejects(distribute(serial,write,null,stop.signal),/dừng/);
});

import { renameSync } from "node:fs";
test("R54 · sequential overlap cannot overwrite another writer",async t=>{
  const {bench,plan,names}=example(t,1);
  const bytes=Buffer.byteLength("\uFEFFGiá gốc "+names[0]+"\r\n");
  const job=bench.create({...plan,writers:["An","Bình"]},1048576+3*bytes+1);
  const out=await distribute(job,({writer,cwd})=>writeFileSync(join(cwd,names[0]),writer));
  assert.deepEqual(out.conflicts,[names[0]]);
  assert.equal(out.delta.length,0);
});
test("R54 · one writer case change and distinct merged folder",async t=>{
  const {bench,plan,names}=example(t,1);
  const job=bench.create(plan);
  const report=await distribute(job,({cwd})=>renameSync(join(cwd,names[0]),join(cwd,names[0].replace("Món","món"))));
  assert.equal(report.conflicts.length,0);
  assert.equal(report.delta.length,2);
  assert.ok(report.merged && !job.copies.includes(report.merged));
});
test("R55 R56 · source secrets excluded, CSV kept and readonly additions refused",t=>{
  const {bench,root,plan}=example(t,1);
  writeFileSync(join(root,"bad.md"),'password="1234567890abcdef"');
  writeFileSync(join(root,"table.csv"),"a,b");
  const draft=bench.create(plan),[dir]=draft.copies;
  assert.ok(!existsSync(join(dir,"bad.md")));
  assert.ok(existsSync(join(dir,"table.csv")));
  const f=join(dir,"new.md");
  writeFileSync(f,"new");chmodSync(f,0o444);
  try { assert.throws(draft.inspect,/Quyền/); } finally {chmodSync(f,0o644);}
});
test("R57 · folded scope, directories, glob segments",()=>{
  for(const pattern of ["THƯ","Thư/","thư/**","thư/*.test.*"])
    assert.deepEqual(scopeCheck([{path:"thư/demo.test.js".normalize("NFD")}],[pattern]).outside,[]);
  assert.throws(()=>scopeCheck([],["a/*/**"]));
});
test("R58 · draft construction failure leaves neither temporary nor job",t=>{
  const {bench,plan}=example(t,1);
  const before=bench.resume.bind(bench);
  bench.resume=()=>{throw Error("ENOSPC")};
  assert.throws(()=>bench.create(plan),/ENOSPC/);
  assert.equal(bench.db.prepare("select count(*) n from jobs").get().n,0);
  bench.resume=before;
});

import { readdirSync } from "node:fs";
test("R54 R58 R60 · stalled sequential writer survives restart and false merge",async t=>{
  const {bench,plan,names,home}=example(t,1);
  const bytes=Buffer.byteLength("\uFEFFGiá gốc "+names[0]+"\r\n");
  let job=bench.create({...plan,writers:["An","Bình"]},1048576+3*bytes+1);
  await assert.rejects(distribute(job,({writer,cwd})=>{
    writeFileSync(join(cwd,names[0]),writer);
    if(writer==="Bình")throw Error("stop");
  }),/stop/);
  job.release();job=bench.resume(job.id);
  assert.deepEqual(job.inspect().conflicts,[names[0]]);
  for(const merge of [()=>{},({conflicts})=>conflicts])await assert.rejects(job.combine(merge),/gộp/);
  const result=await job.combine(({cwd,edits})=>writeFileSync(join(cwd,names[0]),edits.map(e=>e[0].after).join("+")));
  assert.equal(result.delta[0].after,"An+Bình");
  await job.combine(({cwd})=>writeFileSync(join(cwd,names[0]),"C"));
  assert.equal(readdirSync(join(home,job.id)).length,2);
});
test("R60 · case conflict and direct edits",async t=>{
  const {bench,plan}=example(t,0),job=bench.create({...plan,writers:["A","B"]});
  writeFileSync(join(job.copies[0],"new.md"),"A");
  writeFileSync(join(job.copies[1],"NEW.md"),"B");
  const out=await job.combine(({cwd,edits})=>{
    assert.equal(edits.length,2);writeFileSync(join(cwd,"New.md"),"C");
  });
  assert.deepEqual(out.delta.map(f=>f.path),["New.md"]);
});
test("R55 · prune lease and actual size",t=>{
  const {bench,plan,storage}=example(t,0),job=bench.create(plan);
  writeFileSync(join(job.copies[0],"extra.md"),"a".repeat(20000));
  job.release();bench.prune({budget:100});
  assert.ok(!existsSync(job.copies[0]));
  assert.ok(!readdirSync(storage).some(p=>p.includes(job.id)));
});
