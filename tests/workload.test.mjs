import test from "node:test";
import assert from "node:assert/strict";
import {Workload,Duration,workSettings,remaining} from "../agent/workload.mjs";
import {setTimeout as delay} from "node:timers/promises";

test("K6 · three hours of activity, sleep, clock backwards, eight hours and third repeat",()=>{
  let wall=0,mono=0;
  const budget=new Duration("long",()=>wall,()=>mono);
  for(let i=0;i<180;i++){wall+=60000;mono+=60000;assert.ok(budget.progress(String(i)));assert.ok(budget.left()>0);}
  assert.equal(budget.left(),5*3600000);
  assert.equal(budget.turns,200);
  wall-=180000;mono+=60000;
  assert.equal(budget.left(),5*3600000-60000);
  assert.ok(budget.progress("179"));assert.ok(budget.progress("179"));assert.ok(!budget.progress("179"));
  wall+=6*3600000;
  assert.equal(budget.left(),0);
});
test("K6 · queue accepts six, reorders, cancels, never more than eight, pressure lowers capacity",async()=>{
  const q=new Workload(8,()=>1e9);
  const order=[],tasks=Array.from({length:7},(_,i)=>Promise.withResolvers());
  const all=tasks.map(({promise},i)=>q.add({id:i,cost:1},async()=>{order.push(i);await promise;}));
  await delay(1);
  assert.deepEqual(order,[0]);
  q.first(5);
  q.stop(6);
  tasks.forEach(t=>t.resolve());
  await Promise.all(all);
  assert.deepEqual(order,[0,5,1,2,3,4]);
  assert.equal(q.active.size+q.waiting.length,0);
  assert.throws(()=>workSettings({mode:"long",slots:9}));
});
test("K6 · stop at reserved quota including unknown and stale limits",()=>{
  assert.equal(remaining({limits:[{remaining:12,reset:Date.now()+50000}]}),12);
  assert.equal(remaining({limits:[{remaining:75,reset:1}]}),null);
  assert.equal(remaining({}),null);
});

test("K6 · six local requests at one seat, long approval, encrypted queue checkpoint visible after restart",{skip:process.platform!=="win32",timeout:100000},async t=>{
  const {fixture}=await import("./draft-fixture.mjs");
  const {project,until}=await import("./run-world.mjs");
  const {Desk}=await import("../agent/desk.mjs");
  const {hub,profile,pc,diag}=await fixture(t,{path:"src/price.ts",old:"value=25",files:{"package.json":'{"name":"demo"}'}});
  const d=hub.connector.desk,folder=hub.connector.binding(project);
  const where={project,device:hub.log.device,folder};
  d.workload({...where,action:"save",confirmed:true,config:{mode:"long",slots:1,leave:{},quietFrom:22,quietTo:6}});
  const tasks=[];
  for(let i=0;i<6;i++){
    const {task}=await hub.dispatch({op:"run",project,id:crypto.randomUUID(),members:[profile.id],target:"cloud",text:"Price "+i});
    tasks.push(task);
  }
  const idle=()=>until(()=>!hub.runs.size,"all six",1500);
  await idle();
  for(const task of tasks)assert.equal(hub.log.rows(task).findLast(x=>x.type==="plan")?.approval.turns,200,diag(task));
  const task=tasks[0],plan=hub.log.rows(task).findLast(x=>x.type==="plan");
  // Suspend the writer before its first grant reaches the executable.
  const hold=Promise.withResolvers();
  const busy=d.queue.add({id:"block",cost:1},()=>hold.promise);
  await hub.dispatch({op:"grant",project,task,id:plan.id,confirmed:true});
  await until(()=>d.queue.waiting.length,"queued");
  const {id}=d.queue.waiting[0];
  assert.equal(d.workState(project).list[0].position,1);
  {
    const restart=new Desk(hub);
    try{
      const result=await restart.ask("poll",{project,job:id});
      assert.equal(result.summary.draft,id);
      assert.equal(restart.workload({...where,action:"status"}).mode,"long");
    }finally{restart.close();}
  }
  hold.resolve();await busy;
  await idle();
  const end=hub.log.rows(task).findLast(x=>x.type==="finish");
  assert.ok(end.ready,diag(task));
  assert.equal(pc.get(project+"/src/price.ts"),"value=25");
  await hub.dispatch({op:"saveDraft",project,task,id:end.id,confirmed:true});
  assert.equal(pc.get(project+"/src/price.ts"),"value=30");
});

test("K6 · authorized web room can approve only one local file plan, no commands or automatic save",{skip:process.platform!=="win32"},async t=>{
  const {fixture}=await import("./draft-fixture.mjs");
  const {project,until}=await import("./run-world.mjs");
  const {hub,profile,pc,pair,diag}=await fixture(t,{path:"src/price.ts",old:"value=25",files:{"package.json":'{"name":"demo"}'}});
  const d=hub.connector.desk;
  d.workload({project,device:hub.log.device,folder:hub.connector.binding(project),action:"save",confirmed:true,
    config:{mode:"long",slots:2,remote:true,quietFrom:22,quietTo:7}});
  const {task}=await hub.dispatch({op:"run",project,text:"Price",id:crypto.randomUUID(),members:[profile.id],target:"cloud"});
  await until(()=>!hub.runs.size,"plan",400);
  await hub.sync();
  const row=hub.log.rows(task).findLast(x=>x.type==="plan");
  assert.ok(row?.deskTicket,diag(task));
  const grant={op:"grant",confirmed:true,id:row.id,project,task};
  await assert.rejects(pair.web({...grant,box:true}));
  await assert.rejects(pair.web({...grant,project:"other"}));
  const then=Date.now();
  await pair.web(grant);
  await hub.sync();
  await until(()=>hub.log.rows(task).some(x=>x.type==="decision"),"received approval",300);
  assert.ok(Date.now()-then<10000);
  await until(()=>!hub.runs.size,"ready",400);
  await hub.sync();
  assert.ok(hub.log.rows(task).findLast(x=>x.type==="finish").ready,diag(task));
  await assert.rejects(pair.web(grant));
  assert.equal(pc.get(project+"/src/price.ts"),"value=25");
});
