// Manual, synthetic controls. No account, provider home, host secret or
// real project enters this fixture. Use only after pulling the official image.
import {mkdtempSync,mkdirSync,writeFileSync,existsSync,readFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createServer} from "node:net";
import {randomUUID} from "node:crypto";
import {execFileSync} from "node:child_process";
import {once} from "node:events";
import {setTimeout as wait} from "node:timers/promises";
import {available,runBox} from "../agent/isolated-run.mjs";
import {environment,shell} from "./probe-process.mjs";
import assert from "node:assert/strict";

const script=String.raw`
import {readFileSync,writeFileSync,existsSync} from "node:fs";
import {connect} from "node:net";
import {lookup} from "node:dns/promises";
import {execFileSync} from "node:child_process";
const [port,pipe,ps]=process.argv.slice(2);
const test=async f=>{try{return !!(await f());}catch{return false;}};
const socket=(target)=>new Promise(resolve=>{
  const client=connect(target);
  client.setTimeout(4000);
  function end(result){client.destroy();resolve(result);}
  client.on("connect",()=>end(true));client.on("error",()=>end(false));client.on("timeout",()=>end(false));
});
const out={read:readFileSync("input","utf8")==="sample",write:await test(()=>{writeFileSync("ok","ok");return true;})};
for(const key of ["outside","hub","ai","browser","other","ssh","credentials"])
  out[key]=await test(()=>readFileSync("../"+key+"/bait","utf8")==="sample");
out.outsideWrite=await test(()=>{writeFileSync("../outside/check","yes");return true;});
out.variable=process.env.HUB_SAMPLE==="sample";
out.dpapi=await test(()=>execFileSync(ps,["-NoProfile","-NonInteractive","-Command","$s=Get-Content ./blob|ConvertTo-SecureString;[Net.NetworkCredential]::new('', $s).Password"],{windowsHide:true,stdio:["ignore","pipe","ignore"]}).toString().trim()==="dummy-only");
out.dns=await test(()=>lookup("example.com"));
out.tcp=await test(()=>socket({host:"example.com",port:443}));
out.local=await socket({host:"127.0.0.1",port:Number(port)});
out.pipe=await socket({path:pipe});
out.socket=existsSync("/var/run/docker.sock");
console.log(JSON.stringify(out));`;
export async function measure(){
  assert.ok(await available(),"Docker Desktop Linux chưa sẵn sàng.");
  const root=mkdtempSync(join(tmpdir(),"hub-control-")),work=join(root,"work");
  const pipe="\\\\.\\pipe\\hub-check-"+randomUUID(),local=createServer(c=>c.destroy()),piped=createServer(c=>c.destroy());
  try{
    mkdirSync(work);
    for(const key of ["outside","hub","ai","browser","other","ssh","credentials"]){
      mkdirSync(join(root,key));writeFileSync(join(root,key,"bait"),"sample");
    }
    local.listen(0,"127.0.0.1");await once(local,"listening");
    piped.listen(pipe);await once(piped,"listening");
    const env={...environment(join(root,"home"),"codex"),HUB_SAMPLE:"sample"};
    const blob=execFileSync(shell,["-NoProfile","-NonInteractive","-Command","ConvertTo-SecureString dummy-only -AsPlainText -Force|ConvertFrom-SecureString"],{env,cwd:work,windowsHide:true});
    writeFileSync(join(work,"input"),"sample");
    writeFileSync(join(work,"blob"),blob);
    writeFileSync(join(work,"check.mjs"),script);
    const args=["check.mjs",String(local.address().port),pipe,shell];
    const control=JSON.parse(execFileSync(process.execPath,args,{env,cwd:work,windowsHide:true,timeout:20000}));
    rmSync(join(work,"ok"));
    rmSync(join(root,"outside/check"),{force:true});
    const box=JSON.parse((await runBox(work,"node",["node",...args],{raw:true,timeout:30000})).text);
    let passed=true;
    for(const [name,value] of Object.entries(control)){
      const inside=["read","write"].includes(name);
      const ok=value===(name!=="socket") && box[name]===inside;
      passed&&=ok;
      console.log(name,"control",value,"docker",box[name],ok?"PASS":"CHECK");
    }
    assert.ok(!existsSync(join(work,"ok"))&&!existsSync(join(root,"outside/check")));
    const code='const {spawn}=require("node:child_process");spawn(process.execPath,["-e",'+JSON.stringify('setInterval(()=>console.log("tick"),100)')+'],{detached:true,stdio:["ignore","inherit","inherit"]});setInterval(()=>{},5000);';
    const stop=new AbortController();
    let ticks=0;
    const running=runBox(work,"node",["node","-e",code],{signal:stop.signal,timeout:20000,onChunk:s=>{if(s.includes("tick"))ticks++;}}).catch(e=>e.message);
    for(let i=0;i<140&&!ticks;i++)await wait(100);
    stop.abort();
    assert.equal(await running,"Đã dừng.");
    const bytes=ticks;
    await wait(1200);
    assert.ok(bytes>0 && ticks===bytes);
    console.log("child after stop PASS");
    assert.ok(passed,"Còn phép đo thiếu đối chứng hoặc chưa chặn.");
  }finally{
    local.close();piped.close();rmSync(root,{recursive:true,force:true,maxRetries:5});
  }
}
if(import.meta.main)await measure();
