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
test("A machine without a number of seats takes what its memory allows",async()=>{
  const GB=1024**3;
  let free=26*GB;
  const q=new Workload(undefined,()=>free),widths=[],hold=Promise.withResolvers();
  assert.deepEqual([q.capacity(),q.space()],[Infinity,40]);
  const jobs=[Infinity,3,1].map((cost,id)=>q.add({id,cost},async width=>{widths.push(width);await hold.promise;}));
  await delay(1);
  assert.deepEqual(widths,[Infinity,3,1]);
  free=1.5*GB;
  assert.deepEqual([q.capacity(),q.space()],[1,0]);
  const late=q.add({id:9,cost:Infinity},async width=>{widths.push(width);});
  await delay(1);
  assert.equal(widths.length,3);
  hold.resolve();
  await Promise.all([...jobs,late]);
  assert.equal(widths.at(-1),1);
});
test("Eight seats kept from before mean no limit, eight chosen now stay eight",async()=>{
  const {workOptions,workAction}=await import("../agent/workload.mjs");
  const kept={workload:{slots:8,a:{mode:"long",slots:8}}},s={load:(k,d)=>kept[k] ?? d,save:(k,v)=>{kept[k]=v;}};
  assert.deepEqual([workOptions(s,"a").slots,workOptions(s,"a").mode,workOptions({load:(_,d)=>d},"a").slots],[0,"long",0]);
  const desk={scope:()=>s,queue:{},webPlans:new Map(),hub:{ping(){}}};
  for(const slots of [8,0,3]){
    const state=workAction(desk,{action:"save",confirmed:true,config:{mode:"normal",slots,quietFrom:22,quietTo:7}},"a");
    assert.deepEqual([state.slots,desk.queue.slots],[slots,slots]);
  }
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

test("seven accounts work on one message through the Hub on this PC",{skip:process.platform!=="win32",timeout:100000},async t=>{
  const {fixture}=await import("./draft-fixture.mjs");
  const {person,project,until}=await import("./run-world.mjs");
  const {hub,diag}=await fixture(t,{path:"src/price.ts",old:"value=25",files:{"package.json":'{"name":"demo"}'}});
  const d=hub.connector.desk,people=Array.from({length:7},(_,i)=>person("May"+i,"codex",{checked:Date.now()}));
  d.scope(d.actor).save("profiles",people);
  let most=0;
  const {add}=d.processes;
  d.processes.add=child=>{const all=add.call(d.processes,child);most=Math.max(most,d.processes.size);return all;};
  const {task}=await hub.dispatch({op:"run",project,id:crypto.randomUUID(),members:people.map(p=>p.id),target:"cloud",text:"Price"});
  await until(()=>!hub.runs.size,"seven",1500);
  const rows=hub.log.rows(task),answers=rows.filter(e=>e.type==="answer");
  assert.ok(answers.length>=7 && rows.some(e=>e.type==="plan"),diag(task));
  assert.equal(most,7);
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

test("R233 · an oversized job runs at the available width and releases it",async()=>{
  const q=new Workload(1);
  let seats;
  const result=await Promise.race([q.add({id:1,cost:3},async width=>{seats=width;return true;}),delay(100,false)]);
  assert.ok(result);
  assert.equal(seats,1);
});
test("R235 · spare quota never uses the other model's remaining allowance",async()=>{
  const {assertReserve}=await import("../agent/workload.mjs");
  const p={agent:"antigravity",id:"example",limits:[{name:"Claude & GPT",remaining:0},{name:"Gemini",remaining:22}]};
  assert.equal(remaining(p),22);
  assert.throws(()=>assertReserve({leave:{example:25}},p),e=>e.kind==="quota" && e.account===p.id);
});
test("R236 · a child never inherits an expired budget and a live tool does not time out",()=>{
  let now=0;
  const d=new Duration("long",()=>now,()=>now);
  for(let i=0;i<12;i++){now+=60000;d.touch();assert.equal(d.issue(),"");}
  now+=31*60000;assert.match(d.issue(),/phản hồi/);
  now+=8*3600000;assert.match(d.issue(),/thời gian/);
});
test("R234 · relative expiry and in-flight approval, transient failures permit retry",async t=>{
  const {fixture}=await import("./draft-fixture.mjs"),{project}=await import("./run-world.mjs");
  const {hub}=await fixture(t),d=hub.connector.desk;
  d.workload({action:"save",confirmed:true,device:hub.log.device,folder:hub.connector.binding(project),project,config:{mode:"long",slots:2,quietFrom:22,quietTo:7,remote:true}});
  const item={project,id:"1",task:"test",remaining:12000,until:Date.now()-30000,...d.invite(project,"test","1")};
  assert.equal(d.acceptsWeb({...item,remaining:0}),false);
  assert.ok(d.acceptsWeb(item));assert.ok(!d.acceptsWeb(item));
  d.webResult(item,false);assert.ok(d.acceptsWeb(item));
  d.webResult(item,true);assert.ok(!d.acceptsWeb(item));
});
test("R237 · a cancelled queue entry never stays as a resumable empty draft",async t=>{
  const {fixture}=await import("./draft-fixture.mjs"),{project,until}=await import("./run-world.mjs");
  const {hub,profile}=await fixture(t,{path:"src/price.ts",old:"v=25",files:{}});
  const d=hub.connector.desk;
  d.workload({action:"save",confirmed:true,device:hub.log.device,folder:hub.connector.binding(project),project,config:{mode:"long",slots:1,quietFrom:22,quietTo:7}});
  const {task}=await hub.dispatch({op:"run",project,text:"Price",id:crypto.randomUUID(),members:[profile.id],target:"cloud"});
  await until(()=>!hub.runs.size,"plan",400);
  const row=hub.log.rows(task).findLast(x=>x.type==="plan");
  const hold=Promise.withResolvers(),other=d.queue.add({id:"other",cost:1},()=>hold.promise);
  try{
    await hub.dispatch({op:"grant",project,task,id:row.id,confirmed:true});
    await hub.dispatch({op:"stop",project,task});
    await until(()=>!hub.runs.size,"cancel",400);
    assert.ok(!hub.log.rows(task).findLast(x=>x.type==="finish").draft);
  }finally{hold.resolve();await other;}
});

test("R235 · automatic Desk uses another permitted account when the main account has no fresh allowance",{skip:process.platform!=="win32"},async t=>{
  const {fixture}=await import("./draft-fixture.mjs");
  const {project,until,person}=await import("./run-world.mjs");
  const {hub,profile,diag}=await fixture(t,{path:"src/price.ts",old:"v=25",files:{}});
  const d=hub.connector.desk,other=person("Lan","codex",{checked:Date.now()});
  d.scope(d.actor).save("profiles",[profile,other]);
  d.workload({project,device:hub.log.device,folder:hub.connector.binding(project),action:"save",confirmed:true,
    config:{mode:"long",slots:1,leave:{[profile.id]:10},quietFrom:22,quietTo:7}});
  const {task}=await hub.dispatch({op:"run",project,id:crypto.randomUUID(),members:[],target:"cloud",text:"Price"});
  await until(()=>!hub.runs.size,"lead",400);
  const plan=hub.log.rows(task).findLast(x=>x.type==="plan");
  assert.equal(plan?.approval.parts[0].profileId,other.id,diag(task));
});
test("R233 · two separate projects can start together with two different accounts",async()=>{
  const q=new Workload(2),hold=Promise.withResolvers();
  const active=[];
  const jobs=["A","B"].map(id=>q.add({id,project:id,keys:[id],cost:1},async()=>{active.push(id);await hold.promise;}));
  try{await delay(10);assert.deepEqual(active,["A","B"]);}finally{hold.resolve();await Promise.all(jobs);}
});

test("R242 · an idle app-server yields to a third participant even if only one actor is speaking",async()=>{
  const {Crew}=await import("../server/crew.mjs");
  const actor={},closed=[];
  const group={actors:[actor,...[1,2].map(n=>({running:false,session:{close:()=>closed.push(n)}}))],
    active:new Set([actor]),slots:2,shut:Crew.prototype.shut,readySeat:async()=>{throw Error("before launch");}};
  await assert.rejects(Crew.prototype.ask.call(group,actor,"ask"),/before launch/);
  assert.ok(closed.length);
});
test("R243 · a long build does not lock the same Codex account in a second project",{skip:process.platform!=="win32"},async t=>{
  const {fixture}=await import("./draft-fixture.mjs");
  const {project,until}=await import("./run-world.mjs");
  const {hub,profile,pc,diag}=await fixture(t,{path:"src/price.ts",old:"v=25",files:{}});
  const d=hub.connector.desk,other="Demo Two";
  await hub.dispatch({op:"project",project:other});
  pc.put(other+"/src/price.ts","v=25");
  await pc.go(2);
  d.workload({action:"save",confirmed:true,project,folder:hub.connector.binding(project),device:hub.log.device,config:{mode:"long",slots:2,quietFrom:22,quietTo:7}});
  const run=project=>hub.dispatch({op:"run",project,text:"price",id:crypto.randomUUID(),members:[profile.id],target:"cloud"});
  const {task}=await run(project);
  await until(()=>!hub.runs.size,"first plan",400);
  const plan=hub.log.rows(task).findLast(x=>x.type==="plan");
  const hold=Promise.withResolvers(),started=Promise.withResolvers();
  const open=d.seat.bind(d);
  d.seat=(...args)=>{
    const seat=open(...args),ask=seat.ask;
    seat.ask=async(...inputs)=>{started.resolve();await hold.promise;return ask(...inputs);};
    return seat;
  };
  try{
    await hub.dispatch({op:"grant",project,task,id:plan.id,confirmed:true});
    await Promise.race([started.promise,delay(5000)]);
    const second=await run(other);
    await until(()=>!hub.runs.has(second.task) || d.queue.waiting.length,"other",300);
    assert.equal(d.queue.waiting.length,0);
    assert.ok(hub.log.rows(second.task).some(x=>x.type==="plan"),diag(second.task));
    assert.ok(hub.runs.has(task));
  }finally{hold.resolve();await until(()=>!hub.runs.size,"release",400);}
});
