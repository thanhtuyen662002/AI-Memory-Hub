import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {setTimeout as delay} from "node:timers/promises";
import {digest} from "../server/files.mjs";
import {commandCard} from "../agent/box-packages.mjs";
import {fixture} from "./draft-fixture.mjs";
import {project,until} from "./run-world.mjs";
import * as updates from "../agent/update.mjs";

async function setup(t){
  const {hub,pc,profile}=await fixture(t,{path:"src/demo.ts",old:"v=25",files:{}});
  const d=hub.connector.desk,id="work-"+digest(project),s=d.scope(d.actor);
  d.names.set(id,project);
  return {hub,pc,profile,d,id,s,params:{project,device:hub.log.device,folder:hub.connector.binding(project)}};
}
const win={skip:process.platform!=="win32"};
test("R276 · one command approval survives waiting but expires before intake, never reusable",win,async t=>{
  const {profile,d,id,s}=await setup(t);
  const files=[{path:"a.mjs",text:"ok"}],card=commandCard(files);
  for(const state of ["waiting","expired","cancel"]){
    const j={project:id,actor:d.actor,id:randomUUID(),status:"running"};
    d.allowBox(project,j.id,card,false);
    const ticket=d.tickets.get(j.id);
    if(state==="expired")ticket.until=Date.now()-1;
    let outcome;
    d.queue.add=async()=>{
      if(state==="cancel")return true;
      ticket.until=Date.now()-1;
      const open=()=>s.box(id,j,files,s.root);
      try{const session=open();await session.close();outcome="opened";}catch{outcome="closed";}
      assert.throws(open);
      return true;
    };
    await d.job(s,{teamBuild:{box:true,plan:{parts:[{profileId:profile.id}],reviewers:[]}}},j);
    if(state==="waiting")assert.equal(outcome,"opened");
    else assert.notEqual(outcome,"opened");
    assert.ok(!d.tickets.has(j.id));
    assert.throws(()=>s.box(id,j,files,s.root));
  }
});
test("R277 · read-only disables live tools, per-project web and further opt-in",win,async t=>{
  const {d,id,s,params,pc}=await setup(t);
  pc.put(project+"/tips/SKILL.md","Only for trial");
  const ext=data=>d.extensions({...params,...data},async()=>true);
  const card=await ext({action:"inspect",path:"tips/SKILL.md"});
  await ext({action:"enable",card});
  await ext({action:"web",on:true});
  const job={},before=s.extensions(id,job);
  assert.ok(before.web);
  await d.selectAccess({...params,level:"read"});
  assert.deepEqual(s.extensions(id,job),{web:false,brief:""});
  await assert.rejects(before.call({path:card.path}));
  await assert.rejects(ext({action:"web",on:true}));
  assert.equal((await ext({action:"web",on:false})).web,false);
});
test("R278 · stopping a room while the plan waits for a disk copy ends that waiter",win,async t=>{
  const {hub,d,id,profile}=await setup(t);
  const hold=Promise.withResolvers(),entered=Promise.withResolvers();
  d.copies.set(id,{done:hold.promise});
  const copy=d.readCopy.bind(d);
  d.readCopy=(...args)=>{entered.resolve(args.at(-1));return copy(...args);};
  const {task}=await hub.dispatch({op:"run",project,text:"price",target:"cloud",members:[profile.id],id:randomUUID()});
  try{
    const job=await Promise.race([entered.promise,delay(10000,null,{ref:false})]);
    assert.ok(job);
    await hub.dispatch({op:"stop",project,task});
    await delay(300);
    assert.ok(job.copyStop?.signal.aborted);
    await until(()=>!hub.runs.size,"stop without releasing the other copy",100);
  }finally{d.copies.delete(id);hold.resolve();await until(()=>!hub.runs.size,"stop",100);}
});
test("R279 · manual handover waits for direct session, saves, login, installer and inbox",win,async t=>{
  const {hub,d}=await setup(t);
  assert.equal(updates.updateBusy(hub),false);
  d.direct={};assert.equal(updates.updateBusy(hub),true);delete d.direct;
  for(const map of [d.pendingSaves,d.logins]){
    try{map.set("pending",{});assert.equal(updates.updateBusy(hub),true);}finally{map.delete("pending");}
  }
  try{hub.inbox.running.add("pending");assert.equal(updates.updateBusy(hub),true);}finally{hub.inbox.running.delete("pending");}
  hub.installing=true;
  assert.equal(updates.updateBusy(hub),true);
  hub.installing=false;
});

test("R280 · Windows Codex reviewer has web disabled even with room opt-in",win,async t=>{
  const {d,id,s,params,profile}=await setup(t);
  await d.extensions({...params,action:"web",on:true},async()=>true);
  assert.equal(s.extensions(id,{}).web,true);
  let config;
  d.launch=opts=>{config=opts;throw Error("stop before launch");};
  assert.throws(()=>d.seat(s,{project:id},profile,{},s.root),/stop before launch/);
  assert.equal(config.web,false);
});
