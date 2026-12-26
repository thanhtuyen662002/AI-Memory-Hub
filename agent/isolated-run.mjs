// Docker Desktop Linux engine only. No account, Docker context, registry
// credentials, host home, socket or project checkout are inherited by the job.
import {spawn,execFile} from "node:child_process";
import {promisify} from "node:util";
import {join,resolve} from "node:path";
import {lstatSync,realpathSync,mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {randomUUID} from "node:crypto";
import {guard} from "../server/files.mjs";
import {clean} from "./secrets.mjs";
const exec=promisify(execFile);
export const images=Object.freeze({
  browser:"mcr.microsoft.com/playwright@sha256:f1e7e01021efd65dd1a2c56064be399f3e4de00fd021ac561325f2bfbb2b837a",
  node:"node@sha256:57701ab7c5e907b8a28c043c4ae5dad66156fc2016bc05602f07d688cf2c0202",
  python:"python@sha256:8ecf205d1da0963036b80808e1d91b2a92c6eb305ecf9e663b5b4934e33d0f1f",
  dotnet:"mcr.microsoft.com/dotnet/sdk@sha256:1b955f179b02df4f0eb5fadedaa898cbe44d620a64aab52eec72c8e91d1355b5",
});
export function dockerArgs(name,root,family,args){
  guard(Object.hasOwn(images,family) && !/[\r\n,"]/.test(root) && /^[a-z0-9-]+$/.test(name),"Không nhận ra môi trường chạy.");
  guard(Array.isArray(args) && args.length && args.length<=100 && args.every(a=>typeof a==="string" && !a.includes("\0")),"Thiếu lệnh.");
  return ["run","--rm","--name",name,"--pull=never","--init","--network=none","--read-only","--cap-drop=ALL",
    "--security-opt=no-new-privileges","--user=1000:1000","--tmpfs=/tmp:rw,nosuid,nodev,size=768m",
    "--pids-limit=160","--memory=2g","--cpus=2","--log-driver=none","--workdir=/work",
    "--tmpfs=/work:rw,exec,nosuid,nodev,uid=1000,gid=1000,size=1500m","--env=HOME=/tmp","--env=TMPDIR=/tmp","--env=XDG_DATA_HOME=/tmp/xdg","--env=DOTNET_GENERATE_ASPNET_CERTIFICATE=false","--env=DOTNET_CLI_TELEMETRY_OPTOUT=1","--env=DOTNET_NOLOGO=1","--env=DOTNET_CLI_HOME=/tmp",
    "--env=DOTNET_CLI_WORKLOAD_UPDATE_NOTIFY_DISABLE=true","--env=NUGET_PACKAGES=/tmp/packages",
    "--env=npm_config_offline=true","--env=npm_config_audit=false","--env=npm_config_fund=false",
    "--env=PIP_NO_INDEX=1","--env=PIP_DISABLE_PIP_VERSION_CHECK=1",
    "--mount","type=bind,src="+root+",dst=/input,readonly",images[family],"/bin/sh","-ec",'test "$(id -u)" = 1000; test "$(ls /sys/class/net)" = lo; test ! -e /var/run/docker.sock; test ! -w /input; test ! -w /; mkdir -p /tmp/xdg/NuGet/Migrations; echo 1 >/tmp/xdg/NuGet/Migrations/1; cp -R /input/. /work/; exec "$@"',"hub",...args];
}
function docker(){
  guard(process.platform==="win32","Cần Docker Desktop trên Windows.");
  const file=join(process.env.ProgramFiles,"Docker","Docker","resources","bin","docker.exe");
  const cwd=mkdtempSync(join(tmpdir(),"hub-docker-"));
  const env={SystemRoot:process.env.SystemRoot,PATH:join(process.env.SystemRoot,"System32"),
    TEMP:cwd,TMP:cwd,USERPROFILE:cwd,HOME:cwd,DOCKER_CONFIG:cwd,DOCKER_HOST:"npipe:////./pipe/dockerDesktopLinuxEngine"};
  const opts={cwd,env,windowsHide:true};
  return {file,opts,async cli(args,timeout=7000,signal){
    return (await exec(file,args,{...opts,timeout,signal,maxBuffer:500000})).stdout.trim();
  },close(){rmSync(cwd,{recursive:true,force:true,maxRetries:4});}};
}
export async function available(){
  const d=docker();
  try{return await d.cli(["version","--format","{{.Server.Os}}/{{.Server.Arch}}"])==="linux/amd64";}
  catch{return false;}
  finally{d.close();}
}
export async function runBox(root,family,args,{signal,timeout=120000,limit=120000,raw=false,stdoutOnly=false,onChunk}={}){
  guard(!signal?.aborted,"Đã dừng.");
  guard(lstatSync(root).isDirectory() && realpathSync(root)===resolve(root),"Cần bản sao riêng.");
  const name="hub-draft-"+randomUUID(),cmd=dockerArgs(name,root,family,args),d=docker();
  let child,timer,reason="",ended,removing,output="",diagnostic="",size=0;
  // Kill the container, not merely the local Docker client. Retry until
  // the client has exited so cancellation also covers container startup.
  const stop=why=>{
    if(reason)return;
    reason=why;
    removing=(async()=>{
      for(let i=0;i<6;i++){
        await d.cli(["rm","-f",name],2500).catch(()=>{});
        if(ended)return;
        await new Promise(r=>setTimeout(r,150));
      }
      child?.kill("SIGKILL");
    })();
  };
  const abort=()=>stop("Đã dừng.");
  try{
    const result=await new Promise((resolve,reject)=>{
      child=spawn(d.file,cmd,{...d.opts,stdio:["ignore","pipe","pipe"]});
      timer=setTimeout(()=>stop("Hết thời gian chạy."),timeout);
      signal?.addEventListener("abort",abort,{once:true});
      for(const stream of [child.stdout,child.stderr])stream.setEncoding("utf8").on("data",chunk=>{
        size+=Buffer.byteLength(chunk);
        if(size>limit)return stop("Kết quả quá dài, đã dừng.");
        if(stdoutOnly && stream===child.stderr){diagnostic=(diagnostic+chunk).slice(-2000);return;}
        output+=chunk;
        onChunk?.(chunk);
      });
      child.once("error",()=>reject(Error("Chưa mở được Docker Desktop.")));
      child.once("close",code=>{ended=true;resolve(code);});
    });
    await removing;
    if(reason){
      await d.cli(["rm","-f",name]).catch(()=>{});
      const left=await d.cli(["ps","-aq","--filter","name=^/"+name+"$"]).catch(()=>"unknown");
      guard(!left,"Chưa xác nhận dừng được vùng chạy.");
      throw Error(reason);
    }
    guard(result!==125 && result!==null,"Chưa mở được vùng chạy. Kiểm tra Docker Desktop và ảnh đã duyệt.");
    return {exit:result,ok:result===0,...(stdoutOnly && result!==0 && {problem:clean(diagnostic)}),text:raw?output:clean(output).slice(-24000)};
  }finally{
    clearTimeout(timer);
    signal?.removeEventListener("abort",abort);
    await removing;
    d.close();
  }
}

// No implicit pulls when package downloads are off. The tag is never taken
// from an AI message, project manifest, image search or Docker context.
export async function ensureImage(family,download,signal){
  guard(Object.hasOwn(images,family),"Môi trường chưa được duyệt.");
  const d=docker();
  try{
    const inspect=()=>d.cli(["image","inspect","--format","{{.Os}}/{{.Architecture}}",images[family]],7000,signal);
    let platform=await inspect().catch(()=>"");
    if(!platform && download){
      await d.cli(["pull",images[family]],300000,signal);
      platform=await inspect();
    }
    guard(platform==="linux/amd64","Chưa có ảnh Docker "+family+". Duyệt tải gói khi giao việc.");
  }finally{d.close();}
}
