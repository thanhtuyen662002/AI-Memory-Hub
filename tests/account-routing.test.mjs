import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,rmSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {randomUUID,randomBytes} from "node:crypto";
import {Engine,chooseProfiles,withBackup} from "../server/engine.mjs";
import {forProject,pickRoute,accountModels,retainTags} from "../server/profile-routing.mjs";
import {mentions} from "../src/mentions.mjs";
import {Connector} from "../agent/hybrid.mjs";
import {codexLimits} from "../agent/meter.mjs";
const ready=(name,agent="codex",method="browser")=>({id:randomUUID(),agent,name,state:"ready",method});
function fixture(t){
  const dir=mkdtempSync(join(tmpdir(),"account-test-"));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  return dir;
}
test("Unicode tags, reserved handles, exact profile assignments and automatic delegation",()=>{
  const profiles=forProject([ready("Hòa An"),ready("Hòa-An"),ready("Codex"),ready("Hà","antigravity")]);
  assert.deepEqual(profiles.map(p=>p.tag),["Hòa_An","Hòa_An_2","Codex_2","Hà"]);
  assert.equal(forProject(retainTags(profiles).slice(1))[0].tag,"Hòa_An_2");
  const route=mentions("@HÒA_AN lập bảng @Hòa_An_2 phản biện @Hà tổng hợp",profiles);
  assert(!route.error && !route.auto);
  assert.deepEqual(route.steps.map(s=>s.profileId),[profiles[0].id,profiles[1].id,profiles[3].id]);
  assert(mentions("@Hà giúp tôi",profiles).direct);
  assert(mentions("@Hà phối hợp nhiều sub-agent",profiles).auto);
  assert(mentions("@Hà kiểm tra",profiles.map(p=>({...p,enabled:false}))).error);
  assert(mentions("@Thiếu lập bảng",profiles).error);
  assert.equal(mentions("abc@Hà.vn",profiles).steps.length,0);
});
test("Account settings stay scoped to user and project, name is global and no credential is published",async t=>{
  const engine=new Engine(fixture(t),randomBytes(32).toString("hex"));
  const actor=randomUUID(), a=ready("Mai"), b=ready("Chi"), api=ready("An","gemini","api");
  engine.scope(actor).save("profiles",[{...a,token:"private-token"},b,{...api,key:"private-api"}]);
  const call=(op,args={})=>engine.handle(actor,{op,project:"A",...args});
  const edit=(actionType,opts)=>call("account",{id:a.id,actionType,...opts});
  const route={agent:"codex",primary:a.id,backup:api.id};
  await call("route",route);
  await edit("rename",{previous:"Mai",name:"Trưởng nhóm"});
  await assert.rejects(edit("rename",{previous:"Mai",name:"Stale"}));
  for(const name of ["Chi","codex","CHI","!!!!"])await assert.rejects(edit("rename",{previous:"Trưởng nhóm",name}));
  await edit("model",{model:"gpt-6.2-sol"});
  await assert.rejects(edit("model",{model:"--flag"}));
  const current=await call("info",{rosterOnly:true});
  assert(!JSON.stringify(current).includes("private-"));
  assert.equal(current.profiles[0].tag,"Trưởng_nhóm");
  assert(current.profiles[0].primary);
  assert.equal(accountModels({codex:{speed:"fast"}},current.profiles[0]).codex.model,"gpt-6.2-sol");
  await edit("toggle",{enabled:false});
  const disabled=await call("info");
  assert(!disabled.routes.codex);
  // The backup still stands in, and the page has to say so.
  assert.equal((await call("info",{hub:2})).routes.codex.backup,api.id);
  assert.throws(()=>chooseProfiles(disabled.profiles,"codex",route));
  await assert.rejects(call("start",{agent:"codex",prompt:"check",job:randomUUID(),task:randomUUID(),
    base:disabled.revision,sequence:[{agent:"codex",profileId:a.id,prompt:"check",write:false}]}),/Chọn tài khoản/);
  const other=await call("info",{project:"B"});
  assert(other.profiles.every(p=>p.enabled));
  assert.equal(other.profiles[0].name,"Trưởng nhóm");
  assert.equal(other.profiles[0].model,"");
  assert.deepEqual((await engine.handle(randomUUID(),{op:"info",rosterOnly:true})).profiles,[]);
  await edit("toggle",{enabled:true});
  const named=chooseProfiles((await call("info")).profiles,"codex",pickRoute("codex",route,a.id));
  assert.equal(named.length,1);
  const seen=[];
  await assert.rejects(withBackup(named,async p=>{seen.push(p.id);throw Error("QUOTA")},()=>{}),/hạn mức/);
  assert.deepEqual(seen,[a.id]);
  await edit("toggle",{id:api.id,enabled:false});
  assert.equal(chooseProfiles((await call("info")).profiles,"codex",route).length,1);
});
test("Quota snapshot includes all enabled profiles, caps background calls and separates model limits",async t=>{
  const connector=new Connector({dir:fixture(t),log:{device:randomUUID()}});
  const profiles=[...Array.from({length:6},(_,i)=>ready("User"+i)),{...ready("Off"),enabled:false},ready("API","gemini","api")];
  const waiting=[],seen=[];
  connector.rpc=async (op,a)=>{
    assert.equal(a.project,"A");
    if(op==="info") return {profiles};
    assert.equal(op,"limits");
    seen.push(a.id);
    await new Promise(resolve=>waiting.push(resolve));
    profiles.find(p=>p.id===a.id).checked=Date.now();
  };
  const read=()=>connector.act("A",{action:"cloudQuotas"});
  assert.equal((await read()).agents.length,7);
  assert((await read()).refreshing);
  assert.equal(seen.length,2);
  while(waiting.length){
    assert(waiting.length<=2);
    waiting.shift()();
    await new Promise(resolve=>setImmediate(resolve));
  }
  assert.deepEqual(seen,profiles.slice(0,6).map(p=>p.id));
  assert(!(await read()).refreshing);
  const primary={usedPercent:20,windowDurationMins:300};
  const rows=codexLimits({rateLimitsByLimitId:{codex:{primary},model2:{primary:{...primary,usedPercent:100}}}});
  assert.equal(rows[1].name,"model2 · 5 giờ");
  assert.equal(rows[1].remaining,0);
  assert(rows[1].extra);
});
