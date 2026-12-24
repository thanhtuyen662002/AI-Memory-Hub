import test from "node:test";
import assert from "node:assert/strict";
import { Rehearsal } from "../agent/rehearsal.mjs";
const command={actor:"Mây",name:"Kiểm tra",command:"npm test",reason:"Tìm lỗi khi chạy"};
const exit=code=>({type:"exit",code});
const out=text=>({type:"output",text});
test("C2 · fake approval, split secret filtered before every event, same-turn repair",async()=>{
  const log=[],host=new Rehearsal({owner:(p,c)=>p===c.id,notify:e=>log.push(e)});
  const run=host.run({...command,ask:true,events:[out('pass'),out('word="1234567890abcdef"'),exit(1)]});
  const {id}=log[0];
  assert.ok(!host.answer(id,"other"));assert.ok(host.answer(id,id));assert.ok(!host.answer(id,id));
  assert.equal((await run).code,1);
  assert.doesNotMatch(JSON.stringify([log,host.log]),/1234567890/);
  await assert.rejects(host.run({...command,command:'password="1234567890abcdef"',events:[]}));
  for(const ai of ["codex","antigravity"]){
    const errors=["thiếu tên","sai giá","lỗi khi chạy"];
    while(errors.length){
      const row=await host.run({...command,actor:ai,events:[out(errors[0]),exit(1)]});
      assert.equal(row.tail,errors.shift());
    }
    assert.equal((await host.run({...command,actor:ai,events:[exit(0)]})).code,0);
  }
});
test("C2 · no input, network, DNS, escapes, forks or killing host, 100 MB",async()=>{
  const h=new Rehearsal();
  for(const type of ["network","dns","stdin","escape","kill","writeHost","spawn"]){
    assert.equal((await h.run({...command,events:[{type}]})).status,"Bị chặn");
  }
  const text="a".repeat(100000);
  const large=await h.run({...command,events:Array(1000).fill(out(text))});
  assert.match(large.status,/quá lớn/);assert.equal(large.output,"");
});
test("C2 · 10 minute timeout, named servers, individual stop, shutdown",async()=>{
  let expire;const events=[];
  const h=new Rehearsal({timer:(fn,ms)=>{assert.equal(ms,600000);expire=fn;},cancel:()=>{},notify:e=>events.push(e)});
  const waiting=h.run({...command,ask:true,events:[exit(0)]});expire();
  assert.equal((await waiting).status,"Hết thời gian");
  const a=h.run({...command,events:[{type:"server"}]});
  const id=events.at(-1).id;
  const b=h.run({...command,events:[{type:"forever"}]});
  h.stop(id);assert.equal((await a).code,null);assert.equal(h.active,1);
  h.close();assert.equal((await b).status,"Đã dừng");assert.equal(h.active,0);
  await assert.rejects(h.run({...command,events:[]}));
});

test("R78 R79 · controls, malformed events, canceled approval, bounded tail",async()=>{
  let id;
  const h=new Rehearsal({owner:()=>true,notify:e=>{id=e.id;}});
  const p=h.run({...command,ask:true,events:[]});h.stop(id);
  assert.ok(!h.answer(id,true));await p;
  const result=await h.run({...command,events:[out("ghp_\x1b[0m"+"a".repeat(24)+"\u202e"),exit(1)]});
  assert.doesNotMatch(result.output,/ghp_|[\x1b\u202e]/);
  assert.equal((await h.run({...command,events:[null]})).code,null);
  const long=await h.run({...command,events:[out("a".repeat(9999)),exit(0)]});
  assert.ok(long.tail.length<=800);
});
test("R77 R81 · fake repair loop in a physical C1 draft, shutdown and encrypted ledger",async t=>{
  const {example}=await import("./bench-fixture.mjs");
  const {writeFileSync,readFileSync}=await import("node:fs");
  const {join}=await import("node:path");
  const {simulate,activity}=await import("../agent/rehearsal.mjs");
  const {bench,names,plan}=example(t,3);
  for(const actor of ["codex","antigravity"]){
    const job=bench.create({...plan,writers:[actor]});
    let server;
    await simulate(bench,job,async({run,cwd,env})=>{
      assert.deepEqual(Object.keys(env),[]);
      const test=()=>{
        const failed=names.find(n=>readFileSync(join(cwd,n),"utf8")!=="sửa");
        return run({...command,actor,events:failed?[out(failed),exit(1)]:[exit(0)]});
      };
      server=run({...command,actor,events:[out("ok"),{type:"server"}]});
      for(let n=0;n<3;n++){
        const row=await test();
        assert.equal(row.code,1);
        writeFileSync(join(cwd,row.output),"sửa");
      }
      assert.equal((await test()).code,0);
    });
    assert.equal((await server).status,"Đã dừng");
    assert.equal(activity(bench,job.id).length,5);
    assert.equal(job.inspect().delta.length,3);
    job.release();
  }
});

test("R82 R83 · Windows lines, formatting characters, explicit rejection and older databases",async t=>{
  const {example}=await import("./bench-fixture.mjs");
  const {activity}=await import("../agent/rehearsal.mjs");
  const {bench}=example(t,0);
  let id;
  const h=new Rehearsal({owner:()=>true,notify:e=>{id=e.id;}});
  assert.equal((await h.run({...command,events:[out("lỗi\r\nhai"),exit(1)]})).output,"lỗi\nhai");
  await assert.rejects(h.run({...command,command:"echo \u200b",events:[]}));
  const p=h.run({...command,events:[],ask:true});h.decline(id,true);
  assert.equal((await p).status,"Đã từ chối");
  assert.deepEqual(activity(bench,"none"),[]);
});
