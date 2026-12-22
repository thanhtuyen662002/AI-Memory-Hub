// Exercise the compiled GUI in a clean directory with no runtime on PATH.
import assert from "node:assert/strict";
import { createHash,randomBytes } from "node:crypto";
import { copyFileSync,mkdtempSync,readdirSync,rmSync,readFileSync } from "node:fs";
import { join,resolve } from "node:path";
import { tmpdir } from "node:os";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { setTimeout as delay } from "node:timers/promises";
import { request } from "node:http";
const host="127.0.0.1",port=1455;
const local="http://"+host+":"+port;
const origin="https://memory.finora.io.vn";
const headers={origin,"x-finora":"1","content-type":"application/json"};
const post=(path,body={},extra={})=>fetch(local+"/"+path,{method:"POST",headers:{...headers,...extra},body:JSON.stringify(body),signal:AbortSignal.timeout(1500)});
const hash=s=>createHash("sha256").update(s).digest("hex");
const random=()=>randomBytes(32).toString("hex");
const exe=resolve(process.argv[2]||".local/Finora-Codex.exe");
const bytes=readFileSync(exe);
assert.equal(bytes.readUInt16LE(bytes.readUInt32LE(60)+24+68),2,"Windows GUI subsystem");
async function run(mode){
 const probe=createServer();probe.listen(port,host);await once(probe,"listening");probe.close();await once(probe,"close");
 const dir=mkdtempSync(join(tmpdir(),"finora-exe-"));
 const file=join(dir,"Finora-Codex.exe");
 copyFileSync(exe,file);
 const child=spawn(file,[],{cwd:dir,windowsHide:true,stdio:"ignore",env:{SystemRoot:process.env.SystemRoot,PATH:""}});
 const exited=once(child,"exit");
 try{
   let ready=false;
   for(let i=0;i<75 && child.exitCode===null;i++){
    await delay(100);
    const x=await post("check").catch(()=>null);
    if(x){assert.deepEqual(await x.json(),{finora:1,version:2});ready=true;break;}
   }
   assert.ok(ready,"GUI listener failed "+child.exitCode);
   const conflict=createServer();conflict.listen(port,host);
   assert.equal((await once(conflict,"error"))[0].code,"EADDRINUSE");
   const bad=request(local+"/check",{method:"POST",headers:{...headers,host:"evil.test"}});
   bad.end("{}");const [reply]=await once(bad,"response");reply.resume();assert.equal(reply.statusCode,403);
   const preflight=await fetch(local+"/bind",{method:"OPTIONS",headers:{origin,"access-control-request-method":"POST","access-control-request-private-network":"true"}});
   assert.equal(preflight.status,204);assert.equal(preflight.headers.get("access-control-allow-private-network"),"true");
   const blocked=await post("check",{},{origin:origin+".evil.test"});
   assert.equal(blocked.status,403);assert.ok(!blocked.headers.has("access-control-allow-origin"));
   assert.equal((await post("check",{},{cookie:"bad"})).status,403);
   assert.equal((await post("bind",{channel:"x".repeat(520)})).status,413);
   const channel=random(),state=randomBytes(32).toString("base64url"),code=random();
   const binding={channel,expected:hash(state)};
   const binds=await Promise.all([post("bind",binding),post("bind",binding)]);
   assert.deepEqual(binds.map(x=>x.status).sort(),[200,409]);
   assert.equal((await post("read",{channel:random()})).status,403);
   if(mode==="cancel"){
    assert.ok((await post("close",{channel})).ok);
   }else{
    const url=local+"/auth/callback?state="+state+(mode==="deny"?"&error=access_denied":"&code="+code);
    assert.equal((await fetch(url+"&state=duplicate")).status,400);
    assert.equal((await fetch(url.replace(state,"wrong"))).status,400);
    assert.deepEqual(await (await post("read",{channel})).json(),{pending:true});
    const result=await fetch(url);assert.equal(result.status,200);
    assert.equal(result.headers.get("cache-control"),"no-store");
    const body=await result.text();
    assert.ok(!body.includes(code) && !body.includes(state) && body.includes("history.replaceState"));
    assert.equal((await fetch(url)).status,400);
    assert.deepEqual(await (await post("read",{channel})).json(),mode==="deny"?{denied:true}:{code,state});
   }
   const [status]=await Promise.race([exited,delay(4500,null,{ref:false})])||[];
   assert.equal(status,0);
   assert.deepEqual(readdirSync(dir),["Finora-Codex.exe"]);
   console.log("PASS Windows EXE",mode);
 }finally{
   if(child.exitCode===null){child.kill();await exited;}
   rmSync(dir,{force:true,recursive:true,maxRetries:4});
 }
}
for(const mode of ["success","deny","cancel"])await run(mode);
