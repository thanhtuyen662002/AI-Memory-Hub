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
    await act("saveDraft",end.id);
    const saved=rows().findLast(x=>x.save);
    assert.equal(pc.get(project+"/"+sample.path),sample.old.replace("25","30"));
    await run("saved-question",task);
    await wait();
    assert.ok(rows().some(x=>x.text?.includes("Confirmed saved rule 30")),diag(task));
    await act("undo",saved.id);
    assert.equal(pc.get(project+"/"+sample.path),sample.old);
    for(const [path,text] of Object.entries(sample.files))assert.equal(pc.get(project+"/"+path),text);
  });
