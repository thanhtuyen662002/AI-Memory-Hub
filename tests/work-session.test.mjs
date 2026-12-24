import test from "node:test";
import assert from "node:assert/strict";
import { writeFileSync,readFileSync } from "node:fs";
import { join } from "node:path";
import { example } from "./bench-fixture.mjs";
import { sampleTarget } from "./sample-target.mjs";
import { trialTeam } from "../agent/work-team.mjs";
import { activity } from "../agent/rehearsal.mjs";
import { History } from "../agent/history.mjs";

function scene(t){
  const a=example(t,3),b=example(t,3);
  const targets=[sampleTarget(a,"Máy 1"),sampleTarget(b,"Máy 2")];
  const accounts=["codex","antigravity","claudecode"].map((ai,i)=>({ai,id:"Người "+i,remaining:50,paid:false}));
  const runs=[];
  const testing={list:[{folder:"",command:"node --test"}],available:["Node"],
    fixture:({files,phase,network})=>{
      assert.equal(network,false);
      runs.push({phase,first:files.get(a.names[0]).text});
      return {complete:true,code:0,tests:[{id:"giá",state:"pass"}]};
    }};
  const review=({version})=>({version,summary:"Còn đủ món",conclusion:"Đồng ý",issues:[],change:"Sửa giá",uncertain:"Mẫu"});
  const owner=Symbol();
  const opts={...a,accounts,targets,testing,review,receipt:owner,owner:p=>p===owner,access:()=>true};
  return {opts,runs,a,b,owner};
}
test("R85 R87 · C1–C6 simulated turnover, clean checks, one removal, save and undo on two trees",async t=>{
  const {opts,runs,a,b,owner}=scene(t);
  const {teamAudit}=await import("../agent/work-team.mjs");
  const first=readFileSync(join(a.root,a.names[0]),"utf8");
  const team=await trialTeam({...opts,write:async({context,cwd,account,run})=>{
    if(account.id==="Người 1"){
      assert.equal(context.commands[0].actor,"Người 0");
      assert.equal(context.delta[0].after,"0");
    }
    const n=account.id==="Người 0"?0:1;
    writeFileSync(join(cwd,a.names[n]),String(n));
    const result=await run({name:"Thử",command:"node --test",reason:"Kiểm tra giá",events:[{type:"exit",code:0}]});
    assert.equal(result.actor,account.id);
    return n?{status:"done"}:{status:"quota",remaining:"Giá thứ hai"};
  }});
  assert.equal(team.job.copies.length,1);
  const model=await team.card.act(team.model.id,"omit",owner,a.names[0]);
  assert.equal(model.ready,true);
  assert.deepEqual(runs.map(x=>x.first),[first,"0","0",first,first,first]);
  await team.card.act(model.id,"save",owner);
  assert.deepEqual(activity(a.bench,team.job.id).map(x=>x.actor),["Người 0","Người 1"]);
  assert.ok(teamAudit(a.bench,team.job.id).some(row=>row.role==="write"&&row.result==="quota"));
  const history=new History(a.bench,opts.targets,{authorize:()=>true});
  assert.deepEqual(history.audit()[0].writers,["Người 0","Người 1"]);
  assert.equal(readFileSync(join(b.root,a.names[1]),"utf8"),"1");
  const undo=history.undo();history.apply(undo,{owner:undo.token,review:undo.version,checks:undo.version});
  assert.match(readFileSync(join(b.root,a.names[1]),"utf8"),/Giá gốc/);
});
test("R85 · resume by id after quota with handoff, no unused writers in receipt",async t=>{
  const {opts,a}=scene(t);
  let draftId;
  const quota=async({cwd})=>{
    writeFileSync(join(cwd,a.names[0]),"0");
    return {status:"quota",remaining:"Đổi giá"};
  };
  await assert.rejects(trialTeam({...opts,write:quota}),e=>!!(draftId=e.draftId));
  const team=await trialTeam({...opts,draftId,write:({context})=>{
    assert.equal(context.delta[0].after,"0");
    assert.equal(context.remaining,"Đổi giá");
    return {status:"done"};
  }});
  assert.equal(team.job.id,draftId);
  assert.ok(team.model.ready);
});
test("R84 · do not expose account metadata to a provider",async t=>{
  const {opts,a}=scene(t);
  opts.accounts[0].private="must not leave";
  await trialTeam({...opts,write:({account,cwd})=>{
    assert.equal(Object.hasOwn(account,"private"),false);
    writeFileSync(join(cwd,a.names[0]),"0");
    return {status:"done"};
  }});
});
