import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { authority, challenge, reply, accept, decide, extras, levels, ceiling } from "../agent/permissions.mjs";
import { deskEnv } from "../agent/desk-box.mjs";
import { run } from "../agent/runner.mjs";
import { Desk } from "../agent/desk.mjs";
import { safeError } from "../server/engine.mjs";
import { requireRight, locked } from "../agent/permissions.mjs";
test("R28 · preserve plain language on the way to the UI",()=>{
  assert.throws(()=>requireRight({...scope,ai:"codex",action:"cli"}),e=>safeError(e)===locked);
});
const scope = { project:"Nhà", machine:"A", owner:"a" };
test("A2 · every ceiling and flag fails closed for unverified tools", () => {
  for (const level of [...levels,"bad"]) for (let mask=0;mask<16;mask++)
    for (const ai of ["codex","claudecode","antigravity","gemini","test","unknown"]) {
      const flags = Object.fromEntries(extras.map((k,i)=>[k,!!(mask & 1<<i)]));
      const check = action=>decide({...scope,ai,level,action,...flags,s2:true,approved:true}).decision;
      for (const action of ["cli","test","write","command","autoSave","unknown",...extras])
        assert.equal(check(action),"deny");
      const known = levels.includes(level) && !["test","unknown"].includes(ai);
      assert.equal(check("read"),known?"allow":"deny");
      assert.equal(check("saveProposal"),known?"ask":"deny");
    }
  assert.ok(Object.values(ceiling("P","A").extras).every(x=>!x));
  // N17: the name of the Windows account passes as in 5f450c8, a key does not.
  const env=deskEnv({home:"X"},{USERNAME:"a",UserDomain:"b",CODEX_ACCESS_TOKEN:"c"});
  assert.deepEqual([env.USERNAME,env.UserDomain,env.CODEX_ACCESS_TOKEN],["a","b",undefined]);
});
test("A2 · password, second factor, single use, tamper, scope, replay and expiration",async()=>{
  const key=randomBytes(32);
  let now=100;
  const auth=authority(key,scope,()=>now);
  const verify=async()=>({owner:"a",online:true,password:true,twoFactor:"verified"});
  for (const change of [{owner:"b"},{password:false},{twoFactor:false},{online:false}])
    await assert.rejects(auth.issue("auto",0,async()=>({...await verify(),...change})));
  const r=await auth.issue("auto",0,verify);
  const cfg=auth.consume(r,"auto",0,true);
  assert.equal(auth.read(cfg,1),"auto");
  assert.throws(()=>auth.consume(r,"auto",0,true));
  for (const damaged of [null,{},false,{...cfg,level:"draft"},{...cfg,tag:"x"}]) assert.equal(auth.read(damaged,1),"read");
  assert.equal(auth.read(cfg,2),"read");
  for (const k of Object.keys(scope)) assert.equal(authority(key,{...scope,[k]:"else"}).read(cfg,1),"read");
  const late=await auth.issue("draft",1,verify);
  assert.throws(()=>auth.consume(late,"draft",1,false));
  now+=120000;
  assert.throws(()=>auth.consume(late,"draft",1,true));
});
test("A2 · fake Hub ignores foreign, modified and replayed wake messages",()=>{
  const key=randomBytes(32),n=challenge(),msg=reply(key,n,"other",true);
  assert.ok(accept(key,n,msg));
  for(const forged of [null,{}, {...msg,quiet:false}, {...msg,from:"x"},reply(randomBytes(32),n,"other",true)])
    assert.ok(!accept(key,n,forged));
  assert.ok(!accept(key,challenge(),msg));
});
test("A2 · no new draft writes, CLI tools or project scripts before isolation",async t=>{
  for (const id of ["codex","antigravity","claudecode","test"]) {
    await assert.rejects(run({...scope,draft:"new",id,write:true}),{rightCode:"S2",message:/khóa chạy lệnh\.$/});
    await assert.rejects(run({...scope,draft:"new",id}),{rightCode:"S2",message:/khóa chạy lệnh\.$/});
  }
  const {mkdtempSync,rmSync}=await import("node:fs");
  const {tmpdir}=await import("node:os");
  const {join}=await import("node:path");
  const dir=mkdtempSync(join(tmpdir(),"hub-rights-"));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const desk=new Desk({dir,log:{key:randomBytes(32),device:"A"}});
  t.after(()=>desk.close());
  for(const id of ["test","codex","antigravity","claudecode"])
    assert.throws(()=>desk.launch({draft:"new",work:dir,project:scope.project,id,operation:"cli"}),{rightCode:"S2",message:/khóa chạy lệnh\.$/});
});

test("N17 · one launch policy covers both Windows paths and the VPS", async () => {
  const { agyPlan, windowsEnv } = await import("../agent/permissions.mjs");
  assert.deepEqual(agyPlan, ["--mode","plan","--sandbox"]);
  // As in the released 5f450c8. What is on no list stays out.
  assert.deepEqual(windowsEnv({ USERNAME:"a", UserDomain:"b", Path:"c", unrelated:"private" }, /^path$/i), { USERNAME:"a", UserDomain:"b", Path:"c" });
  const { readFileSync } = await import("node:fs");
  for (const path of ["agent/runner.mjs","server/sandbox.mjs","agent/desk-box.mjs"]) {
    const source = readFileSync(new URL("../"+path,import.meta.url),"utf8");
    if (!path.endsWith("desk-box.mjs")) {
      assert.match(source,/\.\.\.agyPlan/);
      assert.doesNotMatch(source,/--disable-slash-commands/);
    }
    if (path.startsWith("agent/")) assert.match(source,/windowsEnv\(/);
  }
});
