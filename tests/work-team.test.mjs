import test from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { writeFileSync,readFileSync } from "node:fs";
import { example } from "./bench-fixture.mjs";
import { sampleTarget } from "./sample-target.mjs";
import { trialTeam,verdict } from "../agent/work-team.mjs";
const providers=["codex","antigravity","claudecode"];
const account=ai=>({ai,id:ai,remaining:10,paid:false});
function options(t,ids=providers){
  const a=example(t,1);
  const review=({version})=>({version,conclusion:"Đồng ý",issues:[],summary:"Đã soát",change:"Đổi giá",uncertain:""});
  const write=({cwd})=>{writeFileSync(join(cwd,a.names[0]),"mới");return {status:"done"};};
  return {...a,accounts:ids.map(account),write,review,check:({version})=>({version,passed:true,summary:"Đạt"}),
    targets:[sampleTarget(a,"Máy")],owner:p=>p===true,access:()=>true,receipt:true};
}
test("C3 · each ordered pair can write, review and save once on a sample",async t=>{
  for(const x of providers)for(const y of providers)if(x!==y){
    const opts=options(t,[x,y]);
    const {card,model}=await trialTeam(opts);
    assert.equal(model.reviewer,y);assert.deepEqual(model.writers,[x]);
    await card.act(model.id,"save",true);
    assert.equal(readFileSync(join(opts.root,opts.names[0]),"utf8"),"mới");
  }
});
test("C3 · quota handoff on same working copy and independent review",async t=>{
  const o=options(t);
  let folder;
  const {model,audit}=await trialTeam({...o,write:args=>{
    if(!folder){folder=args.cwd;o.write(args);return {status:"quota",remaining:"Kiểm tra giá"};}
    assert.equal(folder,args.cwd);assert.equal(args.context.delta[0].after,"mới");
    assert.equal(args.context.remaining,"Kiểm tra giá");assert.deepEqual(args.context.commands,[]);
    return {status:"done"};
  }});
  assert.ok(model.ready);assert.equal(audit.length,2);
});
test("C3 · single account, different session, severe findings and stale review",async t=>{
  const o=options(t,["codex"]);
  let session;
  const {model,audit}=await trialTeam({...o,review:r=>{session=r.session;return o.review(r);}});
  assert.notEqual(audit[0].session,session);assert.match(model.reviewer,/phiên khác/);
  for(const level of ["Vừa","Nặng",undefined])assert.throws(()=>verdict({...o.review({version:"v"}),issues:[{level,message:"lỗi"}]},"v"));
  assert.throws(()=>verdict(o.review({version:"v"}),"other"));
  await assert.rejects(trialTeam({...o,accounts:[{...account("codex"),paid:true}]}));
  await assert.rejects(trialTeam({...o,timeout:20,review:()=>new Promise(()=>{})}),/hết thời gian/);
  await assert.rejects(trialTeam({...o,review:()=>({})}),/kết luận/);
});

test("R84 R86 · avoid paid fallback, hidden control characters, same identity and canceled checks",async t=>{
  const o=options(t);
  await trialTeam({...o,accounts:[...o.accounts,{...account("claudecode"),id:"paid",paid:true}]});
  assert.throws(()=>verdict({...o.review({version:"v"}),summary:"a\u200b"},"v"));
  await assert.rejects(trialTeam({...o,accounts:o.accounts.slice(0,2).map((a,i)=>({...a,id:i?"Mây":"Ma\u0302y"}))}));
  const c=new AbortController();
  await assert.rejects(trialTeam({...o,signal:c.signal,check:r=>{c.abort();return o.check(r);}}));
});
test("R85 R87 · reject stays actionable, re-review omission and keep audit",async t=>{
  const o=options(t),next=await trialTeam({...o,review:r=>({...o.review(r),conclusion:"Cần sửa"})});
  assert.equal(next.model.ready,false);
  await next.card.act(next.model.id,"continue",true);
  assert.ok(o.bench.db.prepare("SELECT count(*) n FROM team_audit").get().n>=2);
  const team=await trialTeam({...o,write:r=>{writeFileSync(join(r.cwd,"a.md"),"a");return o.write(r);}});
  assert.equal((await team.card.act(team.model.id,"omit",true,"a.md")).ready,true);
});

test("R88 · keep severity on card, suppress errors with secrets",async t=>{
  const o=options(t);
  const team=await trialTeam({...o,review:x=>({...o.review(x),conclusion:"Cần sửa",issues:[{level:"Nặng",message:"Sai giá"}]})});
  assert.match(team.model.review,/Nặng.*Sai giá/);
  assert.equal(team.model.summary,"Đổi giá");
  await assert.rejects(trialTeam({...o,write:()=>{throw Error('password="1234567890abcdef"')}}),e=>!e.message.includes("1234567890"));
});
