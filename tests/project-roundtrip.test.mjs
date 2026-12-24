import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {fixture} from "./draft-fixture.mjs";
import {project,until} from "./run-world.mjs";

const samples=[
  {name:"Godot",path:"data/level.json",old:'{"score":25}',files:{
    "project.godot":'[application]\nconfig/name="Fish"',
    "actors/fish.gd":'extends Node\nvar level=load("res://data/level.json")'
  }},
  {name:"ERP .NET",path:"Sales/Price.cs",old:'public class Price { public const int Tax = 25; }',files:{
    "Sales/Sales.csproj":'<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>net8.0</TargetFramework></PropertyGroup></Project>',
    "Legacy/Inventory.vb":"Public Class Stock\nEnd Class",
    "Web.config":'<configuration><connectionStrings><add name="sales" connectionString="Server=fiction;Password=fake-test-12345678"/></connectionStrings></configuration>'
  }},
  {name:"ERP VB",path:"Legacy/Tax.vb",old:"Const Tax As Integer = 25",files:{"Web.config":'<add connectionString="Password=fake-12345678"/>'}},
  {name:"Game GD",path:"scene/main.gd",old:"var score=25",files:{"project.godot":"[application]"}},
  {name:"Vite",path:"src/price.ts",old:"export const price = 25;",files:{
    "index.html":'<script type="module" src="/src/price.ts"></script>',
    "package.json":'{"name":"demo","type":"module","scripts":{"build":"vite build"}}'
  }},
];
for(const sample of samples) test("Windows sample · "+sample.name+" · approve, red, repair, green, save, next message and undo",
  {skip:process.platform!=="win32"},async t=>{
    const {hub,pc,profile,diag}=await fixture(t,sample);
    const run=(text,task)=>hub.dispatch({op:"run",project,id:randomUUID(),members:[profile.id],target:"cloud",text,task});
    const {task}=await run("Adjust the rule in "+sample.path);
    const wait=()=>until(()=>!hub.runs.size,"room",100);
    const rows=()=>hub.log.rows(task);
    const act=(op,id)=>hub.dispatch({op,project,task,id,confirmed:true});
    await wait();
    const plan=rows().findLast(x=>x.type==="plan");
    assert.ok(plan?.approval.hubTools,diag(task));
    await act("grant",plan.id);
    await wait();
    const end=rows().findLast(x=>x.type==="finish");
    assert.ok(end.ready,diag(task));
    assert.deepEqual(rows().filter(x=>x.type==="test").map(x=>x.ok),[false,true]);
    assert.equal(pc.get(project+"/"+sample.path),sample.old);
    assert.deepEqual((await act("changes",end.id)).files.map(x=>x.path),[sample.path]);
    if(sample.name==="ERP VB")pc.put(project+"/notes.txt","owner's edit");
    await act("saveDraft",end.id);
    if(sample.name==="ERP VB")assert.equal(pc.get(project+"/notes.txt"),"owner's edit");
    const saved=rows().findLast(x=>x.save);
    assert.equal(pc.get(project+"/"+sample.path),sample.old.replace("25","30"));
    await run("saved-question",task);
    await wait();
    assert.ok(rows().some(x=>x.text?.includes("Confirmed saved rule 30")),diag(task));
    await act("undo",saved.id);
    assert.equal(pc.get(project+"/"+sample.path),sample.old);
    for(const [path,text] of Object.entries(sample.files))assert.equal(pc.get(project+"/"+path),text);
  });

test("K2 · asset replacement, move, delete, empty folder, review, save and undo through Desk", {skip:process.platform!=="win32"},async t=>{
  const sample={path:"scene/main.gd",old:"var score=25",files:{"scene/drop.gd":"old","scene/rename.gd":"extends Node","scene/map.asset":Buffer.from([0,10,21])}};
  const {hub,pc,profile,cli,diag}=await fixture(t,sample);
  const {writeFileSync,readFileSync,existsSync}=await import("node:fs");
  const {join}=await import("node:path");
  writeFileSync(join(cli,"asset"),"yes");
  const {task}=await hub.dispatch({op:"run",project,id:randomUUID(),members:[profile.id],target:"cloud",text:"Update game scene"});
  const act=(op,id)=>hub.dispatch({op,project,task,id,confirmed:true});
  const wait=()=>until(()=>!hub.runs.size,"room",100),rows=()=>hub.log.rows(task);
  await wait();
  const plan=rows().findLast(x=>x.type==="plan");
  assert.ok(plan?.approval.disk,diag(task));
  await act("grant",plan.id);
  await wait();
  const end=rows().findLast(x=>x.type==="finish");
  assert.ok(end.ready,diag(task));
  const list=(await act("changes",end.id)).files;
  assert.ok(list.some(f=>f.action==="move" && f.path==="scene/new.gd"));
  assert.ok(list.some(f=>f.action==="delete"));
  assert.ok(list.some(f=>f.action==="mkdir"));
  assert.ok(list.some(f=>f.action==="binary" && f.preview?.startsWith("data:image/png;base64,")));
  const path=p=>pc.file(project+"/scene/"+p);
  assert.equal(existsSync(path("new.gd")),false);
  assert.deepEqual(readFileSync(path("map.asset")),Buffer.from([0,10,21]));
  await act("saveDraft",end.id);
  assert.ok(existsSync(path("empty")));
  assert.equal(existsSync(path("drop.gd")),false);
  assert.equal(existsSync(path("rename.gd")),false);
  assert.equal(readFileSync(path("new.gd"),"utf8"),"extends Node");
  assert.equal(readFileSync(path("map.asset"))[0],137);
  await act("undo",rows().findLast(x=>x.save).id);
  assert.equal(existsSync(path("empty")),false);
  assert.equal(existsSync(path("new.gd")),false);
  assert.equal(readFileSync(path("rename.gd"),"utf8"),"extends Node");
  assert.equal(readFileSync(path("drop.gd"),"utf8"),"old");
  assert.deepEqual(readFileSync(path("map.asset")),Buffer.from([0,10,21]));
});

test("K2 · only the owner can save a masked line, original password survives save and undo",{skip:process.platform!=="win32"},async t=>{
  const sample={path:"Web.config",old:'<add connectionString="Server=25;Password={{H1}};Database=test" />',files:{}};
  const {hub,pc,profile,diag}=await fixture(t,sample);
  const secret="fake-"+randomUUID(),source=sample.old.replace("{{H1}}",secret);
  pc.put(project+"/Web.config",source);
  const {task}=await hub.dispatch({op:"run",project,id:randomUUID(),members:[profile.id],target:"cloud",text:"Adjust Web.config"});
  const act=(op,id,extra={})=>hub.dispatch({op,project,task,id,confirmed:true,...extra});
  const wait=()=>until(()=>!hub.runs.size,"room",100),rows=()=>hub.log.rows(task);
  await wait();
  await act("grant",rows().findLast(x=>x.type==="plan").id);
  await wait();
  const end=rows().findLast(x=>x.type==="finish");
  assert.ok(end.ready,diag(task));
  const diff=await act("changes",end.id);
  assert.equal(diff.files[0].masked,true);
  assert.equal(JSON.stringify([diff,rows()]).includes(secret),false);
  await assert.rejects(act("saveDraft",end.id),/xác nhận/);
  assert.equal(pc.get(project+"/Web.config"),source);
  await act("saveDraft",end.id,{masked:true});
  const saved=rows().findLast(x=>x.save);
  assert.equal(pc.get(project+"/Web.config"),source.replace("25","30"));
  assert.ok(!JSON.stringify(await act("changes",saved.id)).includes(secret));
  await act("undo",saved.id);
  assert.equal(pc.get(project+"/Web.config"),source);
});
