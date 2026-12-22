import {test} from "node:test";
import assert from "node:assert/strict";
import {randomBytes,randomUUID} from "node:crypto";
import {mkdtempSync,readFileSync,readdirSync,rmSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {Engine,chooseProfiles,withBackup} from "../server/engine.mjs";
import {TokenRejected,tokenRejected} from "../server/sandbox.mjs";
import {clean} from "../agent/log.mjs";
import {checkText} from "../server/files.mjs";
import {createPortal,digest} from "../enterprise/service.mjs";

const token=()=>"at-"+randomBytes(32).toString("base64url");
function setup(t) {
  const dir=mkdtempSync(join(tmpdir(),"codex-token-test-"));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const actor=randomUUID(),sid=randomUUID();
  const engine=new Engine(dir,randomBytes(32).toString("hex"));
  const scope=engine.scope(actor);
  const send=(action,opts={},user=actor)=>engine.handle(user,{op:"codexToken",sid,action,...opts});
  const first=token(),second=token();
  engine.tokenLogin.verify=async (_,input)=>[first,second].includes(input);
  const save=async opts=>send("commit",await send("verify",opts));
  return {actor,first,second,send,save,scope,engine};
}
test("Codex personal token never published, encrypted on disk, isolated and rotated without route changes",async t=>{
  const {actor,first,second,send,save,scope,engine}=setup(t);
  const {id}=await save({token:first,name:"Office"});
  const profile=()=>scope.load("profiles",[])[0];
  const get=()=>engine.handle(actor,{op:"info"});
  const info=await get();
  assert.equal(info.profiles[0].method,"token");
  assert.ok(!JSON.stringify(info).includes(first));
  assert.ok(!readFileSync(join(scope.root,"profiles.enc")).includes(first));
  assert.deepEqual(readdirSync(scope.root),["profiles.enc"]);
  assert.equal(engine.options(scope,profile(),"empty").accessToken,first);
  await engine.handle(actor,{op:"route",agent:"codex",primary:id});
  await assert.rejects(send("verify",{id,token:second},randomUUID()));
  await assert.rejects(send("verify",{id,token:token()}));
  assert.equal(profile().token,first);
  const pending=await send("verify",{id,token:second});
  assert.equal(profile().token,first);
  await send("commit",pending);
  assert.equal(profile().token,second);
  assert.equal(profile().name,"Office");
  assert.deepEqual((await get()).routes.codex,{primary:id,backup:""});
  assert.equal(chooseProfiles(scope.load("profiles",[]),"codex",(await get()).routes.codex)[0].id,id);
  await engine.handle(actor,{op:"drop",id});
  assert.equal(profile(),undefined);
  assert.deepEqual((await get()).routes,{});
});
test("Codex token verification cannot commit across sessions, during jobs, after deletion or twice",async t=>{
  const {actor,first,second,send,scope,engine}=setup(t);
  const txn=await send("verify",{name:"Secure",token:first});
  await assert.rejects(send("commit",{...txn,sid:randomUUID()}));
  await assert.rejects(send("commit",txn,randomUUID()));
  await assert.rejects(send("verify",{name:"Other",token:first}));
  const {id}=await send("commit",txn);
  await assert.rejects(send("commit",txn));
  const rotate=await send("verify",{token:second,id});
  engine.jobs.set("demo",{actor,status:"running"});
  await assert.rejects(send("commit",rotate));
  assert.equal(scope.load("profiles",[])[0].token,first);
  engine.jobs.clear();
  const next=await send("verify",{token:second,id});
  await engine.handle(actor,{op:"drop",id});
  await assert.rejects(send("commit",next));
  const pending=await send("verify",{token:first,name:"Expired"});
  engine.tokenLogin.pending.get(actor).until=0;
  await assert.rejects(send("commit",pending));
  assert.deepEqual(scope.load("profiles",[]),[]);
});
test("Codex token rejects confused credential types, aliases and raw errors, redacts logs and file uploads",async t=>{
  const {actor,first,engine,send}=setup(t);
  assert.ok(!clean("log: "+first).includes(first));
  assert.ok(!checkText("input "+first));
  await assert.rejects(send("verify",{token:first,name:first}));
  await assert.rejects(send("verify",{token:first,name:"QA"},"owner"));
  await assert.rejects(engine.handle(actor,{op:"add",name:"QA",agent:"codex",method:"api",key:first}));
  await assert.rejects(engine.handle(actor,{op:"add",name:"QA",agent:"codex",method:"token",key:first}));
  let called=0;
  engine.tokenLogin.verify=async (_,input)=>{called++;throw Error(input)};
  for(const v of ["sk-"+first,"wrong","Bearer "+first,first+"\nfoo","cookie="+first])
    await assert.rejects(send("verify",{name:"QA",token:v}));
  assert.equal(called,0);
  await assert.rejects(send("verify",{name:"QA",token:first}),e=>!e.message.includes(first));
  assert.equal(called,1);
  assert.equal(engine.tokenLogin.pending.size,0);
});
test("revoked tokens do not trigger paid fallback or overwrite a replacement's status",async t=>{
  const {scope,first,second,save,engine}=setup(t);
  const {id}=await save({token:first,name:"Office"});
  const profile=()=>scope.load("profiles",[])[0], original=profile();
  assert.ok(tokenRejected("personal access token metadata request failed with status 403 Forbidden"));
  assert.ok(!tokenRejected("HTTP 429 usage limit"));
  let attempts=0;
  const fail=async ()=>{attempts++;throw new TokenRejected()};
  await assert.rejects(withBackup([original,{method:"api"}],false,
    p=>engine.withTokenStatus(scope,p,fail),()=>assert.fail()),TokenRejected);
  assert.equal(attempts,1);
  assert.ok(profile().issue);
  await save({id,token:second});
  await assert.rejects(engine.withTokenStatus(scope,original,fail),TokenRejected);
  assert.equal(profile().issue,undefined);
});
test("Web rechecks Finora session after verification and cancels pending save on logout",async t=>{
  const dir=mkdtempSync(join(tmpdir(),"token-portal-"));
  const email="test@example.invalid", ticket=randomBytes(32).toString("hex");
  let db,finish,started;
  const entered=new Promise(ok=>{started=ok});
  const calls=[];
  const hub={close(){},async codexToken(account,sid,args) {
    calls.push([account,sid,args.action]);
    if(args.action==="verify"){started();await new Promise(ok=>{finish=ok});}
    return {ticket:randomUUID()};
  }};
  const portal=createPortal(dir,randomBytes(32),(_d,_k,handle)=>{db=handle;return hub});
  t.after(()=>{portal.close();rmSync(dir,{recursive:true,force:true})});
  const ctx={ip:"127.0.0.1",setCookie(v){this.cookie=v}};
  portal.bootstrap(email,digest(ticket));
  const {sid}=await portal.act({op:"activate",email,ticket,proof:randomBytes(32).toString("hex"),
    wrapped:randomBytes(100).toString("base64"),pub:randomBytes(65).toString("base64")},ctx);
  ctx.sid=sid;
  const request=()=>portal.act({op:"hub",data:{op:"codexToken",name:"Work",token:token(),consent:true,sid:randomUUID(),email:"other@example.invalid"}},ctx);
  db.prepare("UPDATE sessions SET created=? WHERE id=?").run(Date.now()-910000,sid);
  await assert.rejects(request(),{status:403});
  db.prepare("UPDATE sessions SET created=? WHERE id=?").run(Date.now(),sid);
  const pending=request();
  await entered;
  await portal.act({op:"logout"},ctx);
  finish();
  await assert.rejects(pending,{status:401});
  assert.deepEqual(calls,[[email,sid,"verify"],[email,sid,"cancel"]]);
});
