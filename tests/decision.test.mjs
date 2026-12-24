import test from "node:test";
import assert from "node:assert/strict";
import { writeFileSync,readFileSync } from "node:fs";
import { join } from "node:path";
import { Decision } from "../agent/decision.mjs";
import { example } from "./bench-fixture.mjs";
import { sampleTarget } from "./sample-target.mjs";

function setup(t,repair=false){
  const a=example(t,2),counts=[0,0],file="old.test.js";
  writeFileSync(join(a.root,file),"old");
  const job=a.bench.create(a.plan),owner=Symbol();
  const opts={bench:a.bench,job,reviewer:"Cỏ",repair,targets:[sampleTarget(a,"Máy")],access:()=>true,
    check:({version})=>{counts[0]++;return {version,summary:"Đạt",passed:true};},
    review:({version})=>{counts[1]++;return {version,reviewer:"Cỏ",approved:true,issues:[],summary:"Đồng ý",change:"Tăng giá",uncertain:"Chưa thử thật"};},
    owner:(r,action)=>action==="sensitive"?r===owner:r===owner||r==="normal"};
  const card=new Decision(opts);
  assert.throws(()=>card.start("stranger"));card.start(owner);
  return {...a,opts,card,counts,file,job,owner,edit:p=>writeFileSync(join(job.copies[0],p),"Mới")};
}
test("C5 · two tabs race, omit invalidates both checks and review",async t=>{
  const {card,counts,names,edit,owner,root}=setup(t);
  names.forEach(edit);
  const old=await card.evaluate();
  const next=await card.act(old.id,"omit",owner,names[0]);
  assert.deepEqual(counts,[2,2]);
  await assert.rejects(card.act(old.id,"save",owner));
  const results=await Promise.allSettled([card.act(next.id,"save",owner),card.act(next.id,"save",owner)]);
  assert.equal(results.filter(x=>x.status==="fulfilled").length,1);
  assert.match(readFileSync(join(root,names[0]),"utf8"),/Giá gốc/);
  assert.equal(readFileSync(join(root,names[1]),"utf8"),"Mới");
});
test("C5 · repair cannot change prior tests; extra confirmation including package",async t=>{
  const {card,edit,file,owner}=setup(t,true);
  edit(file);edit("package.json");
  const old=await card.evaluate();
  assert.ok(!old.ready);
  await assert.rejects(card.act(old.id,"save",owner));
  const next=await card.act(old.id,"omit",owner,file);
  await assert.rejects(card.act(next.id,"save","normal"),/xác nhận/);
  await card.act(next.id,"save",owner);
});
test("C5 · two simulated hosts compete on the same snapshot",async t=>{
  const {card,opts,plan,bench,names,edit,owner}=setup(t);
  const job=bench.create(plan);
  const other=new Decision({...opts,job});other.start(owner);
  edit(names[0]);writeFileSync(join(job.copies[0],names[0]),"khác");
  const first=await card.evaluate(),next=await other.evaluate();
  await card.act(first.id,"save",owner);
  await assert.rejects(other.act(next.id,"save",owner));
});

test("R65 · prevent empty or self review, confirm tooling and test changes",async t=>{
  const {sensitive}=await import("../agent/decision.mjs");
  for(const path of [".eslintrc.json","SKILL.md","build.rs","FooTest.java"])assert.ok(sensitive(path),path);
  const {opts,owner,edit,names}=setup(t);
  edit(names[0]);
  for(const override of [{reviewer:"Mây"},{change:""}]){
    const card=new Decision({...opts,review:x=>({...opts.review(x),...override}),reviewer:override.reviewer??opts.reviewer});
    card.start(owner);assert.equal((await card.evaluate()).ready,false);
  }
});
test("R66 · discard after failure releases lease",async t=>{
  const {opts,owner,edit,names,job,bench}=setup(t);
  const card=new Decision({...opts,check:()=>{throw Error("test")}});
  card.start(owner);edit(names[0]);
  await assert.rejects(card.evaluate());
  await card.act(null,"discard",owner);
  bench.resume(job.id).release();
});
test("R66 · omit last then continue includes next edit",async t=>{
  const {card,edit,names,owner}=setup(t);
  edit(names[0]);
  const old=await card.evaluate(),empty=await card.act(old.id,"omit",owner,names[0]);
  assert.equal(empty.ready,false);
  await card.act(empty.id,"continue",owner);
  assert.equal((await card.evaluate()).files.length,1);
});

test("R69 · reject before start or omit a whole move",async t=>{
  const {renameSync}=await import("node:fs");
  const {card,job,owner,names,bench,opts,plan}=setup(t);
  const other=bench.create(plan);
  await new Decision({...opts,job:other}).act(null,"discard",owner);
  bench.resume(other.id).release();
  renameSync(join(job.copies[0],names[0]),join(job.copies[0],"new.md"));
  const result=await card.evaluate();
  assert.deepEqual(result.deleted,[]);
  assert.equal((await card.act(result.id,"omit",owner,"new.md")).files.length,0);
});
