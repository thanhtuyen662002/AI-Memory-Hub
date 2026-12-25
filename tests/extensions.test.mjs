import test from "node:test";
import assert from "node:assert/strict";
import {extensions,configure,invoke} from "../agent/extensions.mjs";
import {draftTools} from "../agent/draft-tools.mjs";
const skill="tips/SKILL.md",mcp="tool.mjs";
function setup(){
  const db=new Map(),s={load:(k,d)=>db.get(k)??d,save:(k,v)=>db.set(k,v)};
  const files=[{path:skill,text:"Use blue."},{path:mcp,text:"// sample"}];
  const ctx={s,id:"p1",folder:"root",active:()=>true,files:()=>files};
  const view=(args,verify=async()=>true)=>configure(ctx,args,verify);
  const approve=async path=>view({action:"enable",card:await view({action:"inspect",path})});
  return {ctx,files,view,approve};
}
test("K7 · approval binds content, project, machine folder and owner verification",async()=>{
  const {ctx,files,view,approve}=setup();
  assert.equal(extensions(ctx),undefined);
  await assert.rejects(approve("../SKILL.md"));
  const card=await view({action:"inspect",path:skill});
  await assert.rejects(view({action:"enable",card},async()=>false));
  files[0].text="Now red";
  await assert.rejects(view({action:"enable",card}));
  await approve(skill);
  assert.equal(extensions({...ctx,folder:"elsewhere"}),undefined);
  assert.equal(extensions({...ctx,id:"p2"}),undefined);
  const ex=extensions(ctx);
  assert.match(ex.brief,/tips/);
  const tool=draftTools({plan:{},hidden:[],extensions:ex,log:()=>{}});
  assert.equal((await tool.call("hub_extension",{path:skill,tool:"",input:""})).text,"Now red");
  files[0].text="Changed";
  assert.equal((await tool.call("hub_extension",{path:skill,tool:"",input:""})).success,false);
  assert.equal(extensions(ctx),undefined);
  await approve(skill);
  await view({action:"disable",path:skill});
  assert.equal(extensions(ctx),undefined);
  await assert.rejects(ex.call({path:skill,tool:"",input:""}));
});
test("K7 · MCP exposes just one approved file, no shell, secrets or workspace",async()=>{
  const {view,approve,ctx}=setup();
  const card=await view({action:"inspect",path:mcp});
  assert.match(card.command,/node server.mjs/);
  assert.match(card.command,/\/work/);
  assert.deepEqual(card.domains,[]);
  await approve(mcp);
  let called=false;
  ctx.run=async(root,family,args,opts)=>{
    const fs=await import("node:fs");
    assert.deepEqual(fs.readdirSync(root).sort(),["client.mjs","request.json","server.mjs"]);
    assert.equal(family,"node");
    assert.deepEqual(args,["node","client.mjs"]);
    assert.ok(opts.signal);
    called=true;
    return {ok:true,text:JSON.stringify("DB_PASSWORD=very-private-value")};
  };
  const ex=extensions(ctx);
  await assert.rejects(ex.call({path:mcp,tool:"run",input:"{"}));
  assert.equal(called,false);
  assert.doesNotMatch(await ex.call({path:mcp,tool:"list",input:"{}"}),/very-private-value/);
  assert.ok(called);
  await view({action:"disable",path:mcp});
  await assert.rejects(ex.call({path:mcp,tool:"list",input:"{}"}));
});
test("K7 · web opt-in needs verification, can only be disabled without it",async()=>{
  const {view,ctx}=setup();
  // Untouched, nothing is said about the web and every AI does as before.
  assert.equal(extensions(ctx),undefined);
  assert.equal((await view({action:"status"})).web,undefined);
  await assert.rejects(view({action:"web",on:true},async()=>false));
  await view({action:"web",on:true});
  assert.equal(extensions(ctx).web,true);
  await view({action:"web",on:false},async()=>false);
  assert.equal(extensions(ctx).web,false);
  assert.equal(extensions(ctx).call,undefined);
});
test("K7 · real stdio via Docker",{skip:process.env.HUB_TEST_MCP!=="yes"},async()=>{
  const text=String.raw`import {createInterface} from "node:readline";
for await(const line of createInterface({input:process.stdin})){
  const {method,id,params}=JSON.parse(line);
  if(!id)continue;
  const result=method==="initialize"?{protocolVersion:params.protocolVersion,capabilities:{tools:{}},serverInfo:{name:"demo",version:"1"}}:
    method==="tools/list"?{tools:[{name:"double",inputSchema:{type:"object"}}]}:{content:[{type:"text",text:String(params.arguments.x*2)}]};
  console.log(JSON.stringify({jsonrpc:"2.0",id,result}));
}`;
  assert.match(await invoke(text,"list","{}",new AbortController().signal),/double/);
  assert.equal(await invoke(text,"double",'{"x":21}',new AbortController().signal),"42");
});

import {toolSeat} from "../server/room.mjs";
const askFor=(path,tool="",input="")=>({text:JSON.stringify({hub_extension:{path,tool,input}})});
test("R246 · nonpersistent room follows fenced skill, list, call, no raw tool loops",async()=>{
  const notes=[],crew={left:()=>20,note:m=>notes.push(m),card:()=>"someone",used:0};
  const ex={brief:"MCP",call:async({tool})=>!tool?"blue task":tool==="list"?"reverse schema":"eulb"};
  const seq=[{text:"~~~json\n"+askFor(skill).text+"\n~~~"},askFor(mcp,"list","{}"),askFor(mcp,"reverse","{}"),{text:"ok"}];
  const prompts=[];
  const seat=toolSeat({ask:async p=>{prompts.push(p);return seq.shift();}},null,crew,{},ex);
  assert.equal((await seat.ask("test")).text,"ok");
  for(const word of ["blue task","reverse schema","eulb"])assert.ok(prompts.at(-1).includes(word));
  assert.equal(notes.filter(m=>m.kind==="extension").length,3);
  const loop=toolSeat({ask:async()=>askFor(skill)},null,crew,{},ex);
  await assert.rejects(loop.ask("loop"),/công cụ/);
});
import {rmSync,writeFileSync} from "node:fs";
import {join} from "node:path";
test("R247 R248 · large project, real Desk, web choice, isolated writer, activity and revocation",{skip:process.platform!=="win32"},async t=>{
  const {fixture}=await import("./draft-fixture.mjs"),{project,until}=await import("./run-world.mjs");
  const {pc,hub,profile,cli,diag}=await fixture(t,{path:"src/price.ts",old:"v=25",files:{}});
  const folder=hub.connector.binding(project),desk=hub.connector.desk;
  for(let i=0;i<605;i++)pc.put(project+"/a"+i+".js","x");
  pc.put(project+"/"+skill,"Trial-blue");
  const conf=input=>desk.extensions({project,folder,device:hub.log.device,...input},async()=>true);
  const card=await conf({action:"inspect",path:" .\\tips\\SKILL.md "});
  await conf({action:"enable",card});
  async function ask(text){
    const {task}=await hub.dispatch({op:"run",project,text,id:crypto.randomUUID(),members:[profile.id],target:"cloud"});
    await until(()=>!hub.runs.size,"room",500);
    return {rows:hub.log.rows(task),task};
  }
  writeFileSync(join(cli,"web-default"),"on");
  const usual=await ask("ExtensionTrial");
  assert.ok(usual.rows.some(x=>x.type==="answer"),diag(usual.task));
  rmSync(join(cli,"web-default"));
  await conf({action:"web",on:true});
  writeFileSync(join(cli,"extension"),"on");
  const reply=await ask("ExtensionTrial");
  assert.ok(reply.rows.some(x=>x.type==="test" && x.text.includes(skill)),diag(reply.task));
  const {rows,task}=await ask("price");
  const plan=rows.findLast(x=>x.type==="plan");
  assert.ok(plan,diag(task));
  await hub.dispatch({op:"grant",project,task,id:plan.id,confirmed:true});
  await until(()=>!hub.runs.size,"grant",600);
  assert.ok(hub.log.rows(task).some(x=>x.type==="test" && x.text.includes(skill) && x.ok),diag(task));
  await conf({action:"disable",path:skill});
  await conf({action:"web",on:false});
  writeFileSync(join(cli,"extension"),"off");
  const end=await ask("ExtensionTrial");
  assert.ok(end.rows.some(x=>x.type==="answer" && x.text.includes("disabled now")),diag(end.task));
});
