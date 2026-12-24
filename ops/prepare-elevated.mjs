// Standalone owner action. Never imported or started by the Hub.
import {join} from "node:path";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {locate} from "../agent/runner.mjs";
import {environment,run} from "./probe-process.mjs";

export async function prepare(start,cwd,owner=false){
  let status="unknown",complete=false;
  const request=(id,method,params)=>({jsonrpc:"2.0",id,method,params});
  await start(["-c",'windows.sandbox="elevated"',"app-server"],{
    timeout:180000,slow:()=>{},
    input:send=>send(request(1,"initialize",{clientInfo:{name:"hub_setup",version:"1.0.0"},capabilities:{experimentalApi:true}})),
    event(e,send){
      if(e.error || (e.method && e.id!==undefined))throw Error("refused");
      if(e.id===1){
        send({jsonrpc:"2.0",method:"initialized"});
        send(request(2,"windowsSandbox/readiness",{}));
      }else if(e.id===2){
        status=e.result.status;
        if(owner && ["notConfigured","updateRequired"].includes(status))
          send(request(3,"windowsSandbox/setupStart",{mode:"elevated",cwd}));
        else send(null);
      }else if(e.id===3 && !e.result.started)send(null);
      else if(e.method==="windowsSandbox/setupCompleted" && e.params?.mode==="elevated"){
        complete=e.params.success===true;
        send(null);
      }
    },
  });
  return {status,complete};
}
if(import.meta.main){
  const owner=process.argv.length===3 && process.argv[2]==="--owner-setup";
  if(process.platform!=="win32" || process.argv.length>2 && !owner)throw Error("Chỉ dùng trên Windows.");
  const cwd=mkdtempSync(join(tmpdir(),"hub-sandbox-check-"));
  try{
    const home=owner ? join(process.env.LOCALAPPDATA,"AI-Memory-Hub","sandbox-only") : join(cwd,"empty");
    const env=environment(home,"codex"),file=locate("codex");
    const result=await prepare((args,o)=>run(file,args,{...o,cwd,env}),cwd,owner);
    console.log(result.status==="ready"?"Đã sẵn sàng. Vẫn cần đo.":result.complete?"Đã thiết lập. Hãy đo lại.":"Chưa sẵn sàng. Chưa mở chạy lệnh.");
  }catch{console.error("Chưa xác nhận được thiết lập.");process.exitCode=1;}
  finally{rmSync(cwd,{recursive:true,force:true,maxRetries:5});}
}
