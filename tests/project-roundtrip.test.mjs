import test from "node:test";
import assert from "node:assert/strict";
import {writeFileSync} from "node:fs";
import {execFileSync} from "node:child_process";
import {join} from "node:path";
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
    const {hub,pc,profile,diag,cli}=await fixture(t,sample);
    const folder=hub.connector.binding(project),desk=hub.connector.desk;
    const git=(...args)=>execFileSync("git",args,{cwd:folder,encoding:"utf8",windowsHide:true,env:{
      PATH:process.env.PATH,SystemRoot:process.env.SystemRoot,HOME:folder,GIT_CONFIG_NOSYSTEM:"1",GIT_CONFIG_GLOBAL:join(folder,"empty")
    }}).trim();
    const settings=action=>desk.extensions({project,folder,device:hub.log.device,action,on:true},async()=>true);
    if(sample.name==="Vite"){
      git("init","-q","-b","demo","--template=");
      git("config","core.autocrlf","false");
      git("add",sample.path);
      git("-c","user.name=Trial","-c","user.email=trial@example.test","commit","-qm","Demo");
      await settings("git");
      writeFileSync(join(cli,"git-trial"),"on");
    }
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
    assert.deepEqual(rows().filter(x=>x.type==="test").map(x=>x.ok),sample.name==="Vite"?[true,false,true]:[false,true]);
    if(sample.name==="Vite")assert.match(rows().find(x=>x.type==="test").text,/Git/);
    assert.equal(pc.get(project+"/"+sample.path),sample.old);
    assert.deepEqual((await act("changes",end.id)).files.map(x=>x.path),[sample.path]);
    if(sample.name==="ERP VB"){
      const test=project+"/price.test.mjs", old=pc.get(test);
      pc.put(test,'import test from "node:test";test("stop",()=>{throw Error("changed");});');
      await assert.rejects(act("saveDraft",end.id),/Kiểm thử lại/);
      assert.equal(pc.get(project+"/"+sample.path),sample.old);
      pc.put(test,old);
      pc.put(project+"/notes.txt","owner's edit");
    }
    await act("saveDraft",end.id);
    if(sample.name==="ERP VB")assert.equal(pc.get(project+"/notes.txt"),"owner's edit");
    const saved=rows().findLast(x=>x.save);
    if(sample.name==="Vite"){
      const branch=git("branch","--list","hub/*").trim();
      assert.match(branch,/^hub\//,String((await settings("status")).result));
      assert.equal(git("show",branch+":"+sample.path),sample.old.replace("25","30"));
    }
    if(sample.name==="Vite")assert.ok((await pc.act("mirrorHistory",{},project)).items.some(x=>x.paths.includes(sample.path)));
    assert.equal(pc.get(project+"/"+sample.path),sample.old.replace("25","30"));
    await run("saved-question",task);
    await wait();
    assert.ok(rows().some(x=>x.text?.includes("Confirmed saved rule 30")),diag(task));
    await act("undo",saved.id);
    assert.equal(pc.get(project+"/"+sample.path),sample.old);
    for(const [path,text] of Object.entries(sample.files))assert.equal(pc.get(project+"/"+path),text);
  });

test("K2 · asset replacement, move, delete, empty folder, review, save and undo through Desk", {skip:process.platform!=="win32"},async t=>{
  const scale=process.env.HUB_SCALE_DISK==="1";
  const binary=Buffer.alloc(6*1024*1024);
  binary[8]=7;
  const sample={path:"scene/main.gd",old:"var score=25",files:{"scene/drop.gd":"old","scene/rename.gd":"extends Node","scene/map.asset":binary}};
  const {hub,pc,profile,cli,diag}=await fixture(t,sample);
  const {writeFileSync,readFileSync,existsSync}=await import("node:fs");
  const {join}=await import("node:path");
  if(scale){
    const {mkdirSync}=await import("node:fs");
    for(let n=0;n<29995;n++){
      const dir=pc.file(project+"/library"+Math.trunc(n/500));
      if(n%500===0)mkdirSync(dir,{recursive:true});
      writeFileSync(join(dir,"Tax"+n+".vb"),n===29994?"Const rareitemcode=24":"Public Class Vat\\nEnd Class");
    }
    const {desk}=hub.connector;
    await desk.ask("info",{project});
    const id=[...desk.names].find(([,p])=>p===project)[0];
    const local=await desk.localContext(id,"rareitemcode",{});
    assert.match(local.attached,/rareitemcode/);
    console.log("30,000 files · found the last VB file");
  }
  writeFileSync(join(cli,"asset"),"yes");
  const {task}=await hub.dispatch({op:"run",project,id:randomUUID(),members:[profile.id],target:"cloud",text:"Update game scene"});
  const act=(op,id)=>hub.dispatch({op,project,task,id,confirmed:true});
  const wait=()=>until(()=>!hub.runs.size,"room",scale?4000:100),rows=()=>hub.log.rows(task);
  await wait();
  const plan=rows().findLast(x=>x.type==="plan");
  assert.ok(plan?.approval.disk,diag(task));
  if(scale)assert.equal(plan.approval.disk.count,30000);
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
  assert.deepEqual(readFileSync(path("map.asset")),binary);
  await act("saveDraft",end.id);
  const {desk}=hub.connector;
  const scope=desk.scope(desk.actor), k=[...desk.names].find(([,p])=>p===project)[0];
  assert.ok(JSON.stringify(scope.load("saves"+k.slice(4),[])).length<50000,"Externalize the original binary");
  assert.ok(existsSync(path("empty")));
  assert.ok(existsSync(path("nested/inside")));
  assert.equal(readFileSync(path("code/bonus.gd"),"utf8"),"var bonus=0");
  assert.equal(existsSync(path("drop.gd")),false);
  assert.equal(existsSync(path("rename.gd")),false);
  assert.equal(readFileSync(path("new.gd"),"utf8"),"extends Node");
  assert.equal(readFileSync(path("map.asset"))[0],137);
  await act("undo",rows().findLast(x=>x.save).id);
  assert.equal(existsSync(path("empty")),false);
  assert.equal(existsSync(path("nested")),false);
  assert.equal(existsSync(path("code")),false);
  assert.equal(existsSync(path("new.gd")),false);
  assert.equal(readFileSync(path("rename.gd"),"utf8"),"extends Node");
  assert.equal(readFileSync(path("drop.gd"),"utf8"),"old");
  assert.deepEqual(readFileSync(path("map.asset")),binary);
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
