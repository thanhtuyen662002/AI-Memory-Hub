import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID,randomBytes} from "node:crypto";
import {join} from "node:path";
import {mkdtempSync,writeFileSync,readFileSync,existsSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {Engine} from "../server/engine.mjs";
import {roomPool} from "../server/room.mjs";
import {until,project} from "./run-world.mjs";
import {claudeFixture} from "./claude-fixture.mjs";
import {Crew} from "../server/crew.mjs";
const profile={agent:"claudecode",method:"subscription"};

test("K1 R188 · a new conversation cannot spend a second Claude account without a choice",()=>{
  const user=(id,method,blocked)=>({id,name:id,agent:method==="device"?"codex":"claudecode",method,enabled:true,state:"ready",blocked});
  const until=Date.now()+60000;
  const lan=user("Lan","subscription",until), an=user("An","subscription"), other=user("B","device",until);
  for (const rows of [[lan,an],[other,lan,an],[other,an,lan]]) {
    assert.throws(()=>roomPool(rows,{},[]),/hạn mức/);
    assert.equal(roomPool(rows,{},[an.id]).members[0],"An");
    assert.equal(roomPool(rows,{claudecode:{primary:an.id}},[]).members[0],"An");
  }
  const crew={pool:[other,lan,an],works:p=>!p.blocked,load:()=>0};
  assert.equal(Crew.prototype.free.call(crew,other),undefined);
});

test("K1 · subscription not accepted on remote engine",async t=>{
  const root=mkdtempSync(join(tmpdir(),"k1-site-"));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const engine=new Engine(root,randomBytes(32).toString("hex"),()=>assert.fail());
  await assert.rejects(engine.handle(randomUUID(),{op:"add",project,...profile,name:"Lan"}),/không hợp lệ|trên máy/);
});

test("K1 · two local Claude sign-ins, concurrent replies, expiry, logout, retry and removal", {skip:process.platform!=="win32"},async t=>{
  const {hub,desk,folder}=await claudeFixture(t);
  const op=(action,fields={})=>hub.dispatch({op:"hybrid",action,project,...fields});
  const info=()=>desk.ask("info",{project});
  await assert.rejects(op("add",{method:"subscription",agent:"codex",name:"Sai"}),/không hợp lệ/);
  const [a,b]=await Promise.all(["Lan","An"].map(name=>op("add",{...profile,name})));
  await until(()=>!desk.logins.size,"two logins");
  const rows=(await info()).profiles;
  assert.deepEqual(rows.map(p=>p.state),["ready","ready"]);
  assert.ok(!JSON.stringify(rows).includes("private-"));
  assert.deepEqual(desk.roster(),[]);
  assert.equal(roomPool(rows,{},[],a.id).members[0],a.id);
  const mode=(p,value)=>writeFileSync(join(folder,p.id),value);
  const calls=p=>readFileSync(join(folder,p.id+".calls"),"utf8").length;
  const ask=async (p)=>{
    const {task}=await hub.dispatch({op:"run",project,id:randomUUID(),members:[p.id],target:"cloud",text:"Which shop?"});
    await until(()=>!hub.runs.has(task),"answer",70);
    return hub.log.rows(task).map(e=>e.text).join(" ");
  };
  mode(a,"pair");mode(b,"pair");
  const answers=await Promise.all([ask(a),ask(b)]);
  for(const [i,p] of [a,b].entries()){
    assert.ok(answers[i].includes("reply-"+p.id.slice(0,8)), answers[i]);
    assert.ok(!answers[1-i].includes("reply-"+p.id.slice(0,8)));
  }
  await op("account",{id:a.id,actionType:"rename",previous:"Lan",name:"Linh"});
  assert.equal((await info()).profiles.find(x=>x.id===a.id).name,"Linh");
  mode(a,"expired");mode(b,"ok");
  await ask(a);
  assert.equal((await info()).profiles.find(x=>x.id===a.id).state,"login");
  const login=async()=>{
    await op("retry",{id:a.id});
    await until(()=>!desk.logins.size,"retry");
    assert.equal((await info()).profiles.find(x=>x.id===a.id).state,"ready");
  };
  await login();
  await op("claudeLogout",{id:a.id});
  assert.ok(existsSync(join(folder,a.id+".logout")));
  assert.equal((await info()).profiles.find(x=>x.id===a.id).state,"login");
  await login();
  const before=calls(b);
  mode(a,"quota");
  assert.match(await ask(a),/hạn mức/);
  assert.equal(calls(b),before,"a quota error must not route to a different account");
  const beforeCheck=(await info()).profiles.find(x=>x.id===a.id).blocked;
  assert.ok(beforeCheck>Date.now());
  await desk.ask("limits",{project,id:a.id});
  assert.equal((await info()).profiles.find(x=>x.id===a.id).blocked,beforeCheck);
  assert.throws(()=>roomPool((rows.map(p=>p.id===a.id?{...p,blocked:beforeCheck}:p)),{},[],a.id),/hạn mức/);
  const {task}=await hub.dispatch({op:"run",project,id:randomUUID(),members:[],target:"cloud",text:"New conversation"});
  await until(()=>!hub.runs.has(task),"automatic",70);
  assert.equal(calls(b),before);
  assert.match(hub.log.rows(task).map(e=>e.text).join(" "),/hạn mức/);
  await op("drop",{id:a.id});
  assert.deepEqual((await info()).profiles.map(x=>x.id),[b.id]);
  assert.ok((await ask(b)).includes("reply-"+b.id.slice(0,8)));
  writeFileSync(join(folder,"refuse"),"yes");
  const c=await op("add",{...profile,name:"Chưa xác nhận"});
  await until(()=>!desk.logins.size,"refused status");
  assert.equal((await info()).profiles.find(p=>p.id===c.id).state,"failed");
  await op("drop",{id:c.id});
});
