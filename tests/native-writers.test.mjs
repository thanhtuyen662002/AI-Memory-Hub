import test from "node:test";
import assert from "node:assert/strict";
import {join} from "node:path";
import {mkdirSync,writeFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {randomUUID} from "node:crypto";
import {fixture} from "./draft-fixture.mjs";
import {person,project,until} from "./run-world.mjs";
import {editPlan,approvedPlan} from "../agent/team-plan.mjs";

test("K4 · Claude writes on this PC, old host and unproved providers cannot",()=>{
  const lan=person("Lan","claudecode"), may=person("May"), agy=person("Sky","antigravity");
  const opts={who:id=>[lan,may,agy].find(x=>x.tag===id),accounts:[lan,may,agy],files:[{path:"src/price.ts",text:"25"}],localDraft:true};
  const input={mode:"draft",summary:"Price",work:[{member:"Lan",task:"price",paths:["src/price.ts"]}]};
  const plan=editPlan(input,opts);
  assert.equal(plan.reviewers[0].profileId,may.id);
  assert.ok(approvedPlan(plan,opts).hubTools);
  assert.throws(()=>approvedPlan(plan,{...opts,localDraft:false}));
  assert.throws(()=>editPlan(input,{...opts,localDraft:false}));
  assert.throws(()=>editPlan({...input,work:[{...input.work[0],member:"Sky"}]},opts));
  assert.throws(()=>approvedPlan({...plan,hubTools:false},opts));
});

for(const multi of [false,true,"single"])test(multi==="single"?"R233 · two writers on one available seat":multi?"K4 · two independent writers, one conflict and a third reviewer":"K4 · Windows Desk, Codex delegates to Claude, red, repair, green, independent review, save, context and undo",{skip:process.platform!=="win32"},async t=>{
  const path="src/price.ts",old="export const price=25;";
  const {hub,pc,profile,diag,cli}=await fixture(t,{path,old,files:{"package.json":'{"name":"demo"}'}});
  const desk=hub.connector.desk, lan=person("Lan","claudecode",{checked:Date.now(),method:"subscription"});
  const folder=join(cli,"..","claudecode");
  mkdirSync(folder);
  execFileSync(join(process.env.SystemRoot,"Microsoft.NET/Framework64/v4.0.30319/csc.exe"),
    ["/nologo","/r:System.Web.Extensions.dll","/out:"+join(folder,"claude.exe"),join(import.meta.dirname,"claude-stub.cs")],{windowsHide:true});
  writeFileSync(join(folder,"active"),"claude.exe");
  writeFileSync(join(cli,"lan"),"yes");
  if(multi)writeFileSync(join(cli,"multi"),"yes");
  const huy=person("Huy","codex",{checked:Date.now()});
  desk.scope(desk.actor).save("profiles",multi?[profile,lan,huy]:[profile,lan]);
  if(multi==="single")desk.workload({project,folder:hub.connector.binding(project),device:hub.log.device,action:"save",confirmed:true,
    config:{mode:"long",slots:1,quietFrom:22,quietTo:7}});
  const run=(text,task)=>hub.dispatch({op:"run",project,id:randomUUID(),members:[profile.id],target:"cloud",text,task});
  const {task}=await run("Adjust price");
  const wait=()=>until(()=>!hub.runs.size,"room",100),rows=()=>hub.log.rows(task);
  const act=(op,id)=>hub.dispatch({op,project,task,id,confirmed:true});
  await wait();
  const plan=rows().findLast(x=>x.type==="plan");
  assert.equal(plan?.approval.parts.at(-1).profileId,lan.id,diag(task));
  if(multi)assert.equal(plan.approval.reviewers[0].profileId,huy.id);
  await act("grant",plan.id);
  await wait();
  const end=rows().findLast(x=>x.type==="finish");
  assert.ok(end.ready,diag(task));
  assert.deepEqual(rows().filter(x=>x.type==="test").map(x=>x.ok),multi?[false,true,true]:[false,true]);
  if(multi)assert.ok(rows().some(x=>x.text?.includes("Merged suggestions")),diag(task));
  assert.equal(pc.get(project+"/"+path),old);
  await act("saveDraft",end.id);
  const saved=rows().findLast(x=>x.save);
  assert.equal(pc.get(project+"/"+path),old.replace("25","30"));
  await run("saved-question",task);
  await wait();
  assert.ok(rows().some(x=>x.text?.includes("Confirmed saved rule 30")),diag(task));
  await act("undo",saved.id);
  assert.equal(pc.get(project+"/"+path),old);
});

test("K4 · project rights checked on the machine, never from the plan. Full requires live credentials and pauses sync",async t=>{
  const sample={path:"src/price.ts",old:"export const price=25;",files:{"Web.config":"<appSettings/>"}};
  const {hub,pc,profile}=await fixture(t,sample);
  const c=hub.connector,d=c.desk;
  assert.equal(d.level(project),"draft");
  const opts={project,folder:c.binding(project),device:hub.log.device,profile:profile.id,warning:true};
  await assert.rejects(hub.dispatch({op:"nativeRun",...opts},true));
  await assert.rejects(hub.dispatch({op:"nativeRun",...opts},false,{from:"other"}));
  await d.selectAccess({...opts,level:"read"});
  assert.equal(d.level(project),"read");
  assert.equal(d.level("Other"),"draft");
  await assert.rejects(d.ask("start",{project,job:randomUUID(),task:randomUUID(),teamBuild:{plan:{}}}),/Chỉ đọc/i);
  await assert.rejects(d.selectAccess({...opts,level:"unknown"}));
  await assert.rejects(d.selectAccess({...opts,level:"full"},async()=>false));
  assert.equal(d.level(project),"read");
  await d.selectAccess({...opts,level:"draft"});
  const here=project+"/"+sample.path;
  let opened=0;
  await d.selectAccess({...opts,level:"full"},async()=>true,async(p,root)=>{
    assert.equal(root,c.binding(project));
    assert.equal(p.id,profile.id);
    assert.equal(d.level(project),"full");
    assert.equal(c.mirror.paused(project),true);
    pc.put(here,"export const price=30;");
    pc.put(project+"/new.js","export const extra=1;");
    opened++;
  });
  assert.equal(opened,1);
  assert.equal(c.mirror.paused(project),false);
  assert.equal(d.level(project),"draft");
  assert.equal(pc.get(here),"export const price=30;");
  pc.put(here,"other");
  assert.throws(()=>d.undoDirect(opts),/đổi/);
  pc.put(here,"export const price=30;");
  d.undoDirect(opts);
  assert.equal(pc.get(here),sample.old);
  assert.equal(pc.get(project+"/new.js"),null);
  assert.throws(()=>d.undoDirect(opts));
});

test("K4 · independent writer branches and one merge request on overlap",async()=>{
  const accounts=[person("Mai"),person("Lan","claudecode"),person("Huy")];
  const files=[{path:"src/p.ts",text:"v=1"},{path:"src/f.ts",text:"k=2"}];
  const opts={accounts,who:id=>accounts.find(x=>x.tag===id),localDraft:true,files};
  const plan=editPlan({mode:"draft",summary:"Combine",work:[
    {member:"Mai",paths:["src/"],task:"price"},
    {member:"Lan",paths:["src/p.ts"],task:"discount"}]},opts);
  assert.ok(approvedPlan(plan,opts).hubTools);
  assert.equal(plan.reviewers[0].profileId,accounts[2].id);
  const {mergeBranches}=await import("../agent/draft-tools.mjs");
  const result=mergeBranches(files,[
    [{path:"src/p.ts",text:"v=2"},{path:"src/f.ts",text:"k=3"}],
    [{path:"src/p.ts",text:"v=4"},files[1]]
  ]);
  assert.equal(result.files.find(f=>f.path==="src/f.ts").text,"k=3");
  assert.equal(result.open.length,1);
  assert.equal(result.open[0].file,"src/p.ts");
  assert.match(result.open[0].text,/v=4/);
});

test("K4 · original per-profile launch path for all three full consoles with inert fake binaries", {skip:process.platform!=="win32"},async t=>{
  const {hub,pc,cli}=await fixture(t,{path:"fixture.txt",old:"demo",files:{}});
  const d=hub.connector.desk,c=hub.connector;
  const {locate}=await import("../agent/runner.mjs");
  const {copyFileSync}=await import("node:fs");
  const exe=join(cli,"direct.exe");
  execFileSync(join(process.env.SystemRoot,"Microsoft.NET/Framework64/v4.0.30319/csc.exe"),
    ["/nologo","/target:winexe","/out:"+exe,join(import.meta.dirname,"direct-stub.cs")],{windowsHide:true});
  const accounts=["codex","antigravity","claudecode"].map((id,i)=>person("Tester"+i,id,{checked:Date.now()}));
  d.scope(d.actor).save("profiles",accounts);
  for(const p of accounts){
    const target=join(cli,"..",p.agent),name={codex:"codex.exe",antigravity:"agy.exe",claudecode:"claude.exe"}[p.agent];
    mkdirSync(target,{recursive:true});
    copyFileSync(exe,join(target,name));
    writeFileSync(join(target,"active"),name);
    assert.equal(locate(p.agent),join(target,name));
    const args={project,folder:c.binding(project),device:hub.log.device,profile:p.id,warning:true,level:"full"};
    await assert.rejects(d.selectAccess({...args,warning:false},async()=>true));
    assert.equal((await d.selectAccess(args,async()=>true)).count,1);
    assert.equal(pc.get(project+"/fixture.txt"),"written");
    d.undoDirect(args);
    assert.equal(pc.get(project+"/fixture.txt"),"demo");
  }
});

test("R215 · valid final Claude JSON with a short introduction, empty calls, and Windows name collisions",async()=>{
  const {draftConversation,mergeBranches}=await import("../agent/draft-tools.mjs");
  const result=await draftConversation("demo",{specs:[]},async()=>({text:'Done\n{"note":"ready","calls":[]}'}),()=>{});
  assert.equal(result.text,"ready");
  assert.throws(()=>mergeBranches([],[[{path:"a.ts",text:"a"}],[{path:"A.ts",text:"b"}]]));
  assert.throws(()=>mergeBranches([],[[{path:"a.ts",text:"a"}],[{path:"a.ts",text:"b".repeat(20000)}]]));
});
test("R214 R216 · whitespace cannot bypass read, state available while native, read restored and checkpoint usable",async t=>{
  const {hub,pc,profile}=await fixture(t,{path:"one.js",old:"v=25",files:{}});
  const c=hub.connector,d=c.desk;
  const opts={project,folder:c.binding(project),device:hub.log.device,profile:profile.id,warning:true};
  await d.selectAccess({...opts,level:"read"});
  await assert.rejects(d.ask("start",{project:" "+project+" ",job:randomUUID(),task:randomUUID(),teamBuild:{plan:{}}}),/Chỉ đọc/i);
  await assert.rejects(hub.dispatch({op:"run",project,flow:["test"],text:"demo",write:true},false,{from:"other"}),/Chỉ đọc/i);
  await d.selectAccess({...opts,level:"full"},async()=>true,async()=>{
    assert.ok((await hub.dispatch({op:"hybrid",project,action:"state"})).local);
    pc.put(project+"/one.js","v=35");
  });
  assert.equal(d.level(project),"read");
  assert.equal(d.undoDirect(opts).count,1);
  assert.equal(pc.get(project+"/one.js"),"v=25");
  await d.directCopy(project,"before");
  pc.put(project+"/one.js","v=45");
  assert.equal(d.accessStatus(project).recover,true);
  assert.throws(()=>d.undoDirect(opts));
  await d.directCopy(project,"after");
  assert.equal(d.accessStatus(project).undo,true);
  assert.equal(d.undoDirect(opts).count,1);
  assert.equal(pc.get(project+"/one.js"),"v=25");
});
