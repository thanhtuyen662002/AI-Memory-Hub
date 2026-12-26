import test from "node:test";
import assert from "node:assert/strict";
import {nextPress} from "../agent/autopilot.mjs";

const user={type:"user",id:"u"},plan=(more={},row={})=>({type:"plan",id:"p",run:"u",approval:{parts:[],reviewers:[],...more},...row});
const waits={type:"finish",id:"f",run:"u",ref:"p",state:"approval"},built=more=>({type:"finish",id:"e",run:"p",ref:"p",state:"unverified",draft:"p",...more});
const boxed={disk:{bytes:1,commands:{families:[{name:"node"}]}}};

test("Which press comes next, and what stays with the owner",()=>{
  const next=(run,...rows)=>nextPress([user,...rows],run);
  assert.deepEqual(next("u",plan(),waits),{op:"grant",id:"p",self:"grant"});
  assert.deepEqual(next("u",plan(boxed),waits),{op:"grant",id:"p",self:"grant",box:true,download:true});
  // Money, a very large copy, and a plan that is no longer the one that waits.
  assert.equal(next("u",plan({paid:["Mai"]}),waits),undefined);
  assert.equal(next("u",plan({disk:{bytes:11e9}}),waits),undefined);
  assert.equal(next("u",plan(),waits,{type:"decision",ref:"p"}),undefined);
  assert.equal(next("u",plan(),waits,{type:"step",ref:"p",stale:["a.js"]}).self,"replan");
  assert.deepEqual(next("p",plan(),built({ready:true,state:"done"})),{op:"saveDraft",id:"e",self:"save"});
  assert.match(next("p",plan(),built({need:["b.js"]})).text,/b\.js/);
  for(const error of [undefined,"lost","test","review"])assert.equal(next("p",plan(),built({error})).op,"resume");
  // The owner stopped it, an account has nothing left, or a command failed that cannot run again.
  assert.equal(next("p",plan(),built({state:"cancelled"})),undefined);
  assert.equal(next("p",plan(),built({error:"quota"})),undefined);
  assert.equal(next("p",plan(boxed),built({error:"test"})),undefined);
  assert.equal(next("p",plan(),built({draft:undefined})),undefined);
  assert.equal(next("other",plan(),built()),undefined);
});
test("It gives up after three tries, and a new message counts anew",()=>{
  const again={type:"start",self:"resume"},rows=[user,plan(),again,again,again];
  assert.equal(nextPress([...rows,built()],"p"),undefined);
  assert.equal(nextPress([...rows,{type:"user"},built()],"p").op,"resume");
  // What the Hub wrote itself is no word of the owner.
  const asked={type:"user",self:"replan"};
  assert.equal(nextPress([...rows,asked,built()],"p"),undefined);
  assert.equal(nextPress([user,asked,asked,plan(),built({need:["b"]})],"p").self,"replan");
  assert.equal(nextPress([user,asked,asked,asked,plan(),built({need:["b"]})],"p"),undefined);
});

const only={skip:process.platform!=="win32",timeout:150000};
async function make(t,files={}){
  const {fixture}=await import("./draft-fixture.mjs"),{project,until}=await import("./run-world.mjs");
  const w=await fixture(t,{path:"src/price.ts",old:"export const price=25;",files:{"package.json":'{"name":"demo"}',...files}});
  // Auto mode grants hub_run exactly when Docker Desktop is available.
  const {available}=await import("../agent/isolated-run.mjs");
  if(await available()){
    const {writeFileSync}=await import("node:fs"),{join}=await import("node:path");
    writeFileSync(join(w.cli,"browser"),"yes");
  }
  const {hub,pc,diag,profile}=w,d=hub.connector.desk;
  hub.pause=1;
  const opts={project,folder:hub.connector.binding(project),device:hub.log.device};
  return {...w,d,project,until,here:project+"/src/price.ts",
    level:level=>d.selectAccess({...opts,level}),
    ask:async(cli=false)=>(await hub.dispatch({op:"run",project,id:crypto.randomUUID(),members:[profile.id],target:"cloud",text:"Price 30"},cli)).task,
    still:()=>until(()=>!hub.runs.size && !hub.pressing,"still",1500),
    ends:task=>hub.log.rows(task).filter(e=>e.type==="finish"),diag,pc};
}
test("From the message to the saved file without a press, and undo brings it back",only,async t=>{
  const w=await make(t),{hub,d}=w;
  assert.equal(d.auto(w.project),false);
  await w.level("auto");
  assert.deepEqual([d.auto(w.project),d.level(w.project),d.accessStatus(w.project).auto,d.workState(w.project).mode],[true,"draft",true,"long"]);
  assert.equal(d.auto("Other"),false);
  const task=await w.ask();
  await w.until(()=>w.ends(task).some(e=>e.saved),"saved alone",1500);
  const rows=hub.log.rows(task),end=w.ends(task).at(-1);
  assert.match(w.pc.get(w.here),/30/,w.diag(task));
  assert.equal(end.self,"save");
  assert.match(end.text,/Hub tự lưu/);
  assert.equal(rows.find(e=>e.type==="decision").text,"Hub tự duyệt kế hoạch.");
  await w.still();
  await hub.dispatch({op:"undo",project:w.project,task,id:end.id,confirmed:true});
  assert.match(w.pc.get(w.here),/25/);
});
test("Off again, and work another program began, wait for the owner",only,async t=>{
  const w=await make(t),{hub,d}=w;
  await w.level("auto");
  const other=await w.ask(true);
  await w.still();
  assert.deepEqual(w.ends(other).map(e=>e.state),["approval"],w.diag(other));
  await w.level("draft");
  assert.equal(d.auto(w.project),false);
  const task=await w.ask();
  await w.still();
  assert.deepEqual(w.ends(task).map(e=>e.state),["approval"],w.diag(task));
  assert.match(w.pc.get(w.here),/25/);
  await w.level("read");
  assert.equal(d.auto(w.project),false);
  assert.ok(hub);
});
test("A file the owner changed meanwhile is not written over",only,async t=>{
  const w=await make(t),{hub,d}=w,save=d.saveDraft.bind(d);
  await w.level("auto");
  d.saveDraft=(...a)=>{w.pc.put(w.here,"export const price=99;");return save(...a);};
  const task=await w.ask();
  await w.until(()=>w.ends(task).some(e=>e.ready) && !hub.runs.size && !hub.pressing,"kept",1500);
  assert.match(w.pc.get(w.here),/99/);
  assert.ok(!w.ends(task).some(e=>e.saved),w.diag(task));
  assert.ok(w.ends(task).at(-1).ready,"the card with Lưu is still there");
});
test("Stop ends it, and nothing begins again",only,async t=>{
  const w=await make(t),{hub}=w;
  await w.level("auto");
  const task=await w.ask();
  await w.until(()=>hub.log.rows(task).some(e=>e.type==="start" && e.write),"building",1500);
  await hub.dispatch({op:"stop",project:w.project,task});
  await w.still();
  assert.equal(w.ends(task).at(-1).state,"cancelled",w.diag(task));
  assert.match(w.pc.get(w.here),/25/);
  assert.equal(hub.runs.size,0);
});
test("A reviewer who does not agree: three more tries, then the owner decides",only,async t=>{
  const {writeFileSync}=await import("node:fs"),{join}=await import("node:path");
  const w=await make(t),{hub}=w;
  writeFileSync(join(process.env.LOCALAPPDATA,"AI-Memory-Hub/cli/codex/refuse"),"yes");
  await w.level("auto");
  const task=await w.ask();
  await w.until(()=>w.ends(task).length && !hub.runs.size && !hub.pressing && w.ends(task).at(-1).state!=="approval","gave up",3000);
  const rows=hub.log.rows(task),end=w.ends(task).at(-1);
  assert.equal(rows.filter(e=>e.self==="resume").length,3,w.diag(task));
  assert.ok(end.draft && !end.saved && !end.ready,w.diag(task));
  assert.match(w.pc.get(w.here),/25/);
});
test("Files that changed before the approval: the Hub asks for a new plan itself",only,async t=>{
  const w=await make(t),{hub}=w,ask=hub.connector.ai.bind(hub.connector);
  await w.level("auto");
  let once=true;
  hub.connector.ai=async(op,args)=>op==="checkPlan" && once?(once=false,{stale:["src/price.ts"]}):ask(op,args);
  const task=await w.ask();
  await w.until(()=>w.ends(task).some(e=>e.saved),"saved after a new plan",2500);
  assert.equal(hub.log.rows(task).filter(e=>e.type==="user" && e.self==="replan").length,1);
  assert.match(w.pc.get(w.here),/30/);
});
