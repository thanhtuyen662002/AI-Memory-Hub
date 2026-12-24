// Offline rehearsal only. The values below are labels for test fixtures,
// never argv for a shell, package manager or executable.
import { guard,textIssue,digest } from "../server/files.mjs";
import { clean } from "./secrets.mjs";
import { seal,open } from "./log.mjs";
import { allowedName,foldPath,fingerprint } from "./workbench.mjs";
import { locked,decide } from "./permissions.mjs";
import { runsAsTest } from "./team-plan.mjs";

const commands=new Map([
  ["node --test","Node"],["vitest run","Vitest"],["tsc --noEmit","TypeScript"],
  ["npm test","npm"],["npm run check","npm"],["npm run build","npm"],
  ["python -m pytest","Python"],["cargo test","Rust"],["go test ./...","Go"],
  ["dotnet test",".NET"],["make test","Make"]
]);
const valid=s=>typeof s==="string"&&s.trim()&&s.length<=4096&&!/[\p{Cc}\p{Cf}\u034f\u180b-\u180d\ufe00-\ufe0f\u{e0100}-\u{e01ef}]/u.test(s)&&!textIssue(s)&&clean(s)===s;
const dir=p=>p.includes("/")?p.slice(0,p.lastIndexOf("/")):"";
const lock=/(^|\/)(?:package-lock\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.yaml|cargo\.lock|go\.sum|poetry\.lock|uv\.lock|packages\.lock\.json)$/i;
export function discover(rows){
  const picks=new Map(),notes=[];
  const add=(folder,command)=>picks.set(JSON.stringify([folder,command]),{folder,command});
  const nodeFolders=[];
  for(const [path,{text}] of rows){
    guard(allowedName(path),"Tên tệp không hợp lệ.");
    const p=dir(path),name=path.split("/").at(-1).toLowerCase();
    if(name==="package.json"){
      nodeFolders.push(p);
      try{
        const pkg=JSON.parse(text),deps={...pkg.dependencies,...pkg.devDependencies};
        if(deps.vitest)add(p,"vitest run");
        else if(pkg.scripts?.test)add(p,"npm test");
        if(deps.typescript)add(p,"tsc --noEmit");
        for(const script of ["check","build"])if(pkg.scripts?.[script])add(p,"npm run "+script);
      }catch{notes.push("Không đọc được "+path);}
    }
    if(name==="pyproject.toml")add(p,"python -m pytest");
    if(name==="cargo.toml")add(p,"cargo test");
    if(name==="go.mod")add(p,"go test ./...");
    if(/\.csproj$/i.test(name))add(p,"dotnet test");
    if(name==="makefile"&&/^test\s*:/m.test(text))add(p,"make test");
  }
  nodeFolders.sort((a,b)=>b.length-a.length);
  for(const path of rows.keys())if(runsAsTest(path)){
    const p=nodeFolders.find(s=>path.startsWith(s+"/"))??"";
    if(!["vitest run","npm test"].some(c=>picks.has(JSON.stringify([p,c]))))add(p,"node --test");
  }
  return {list:[...picks.values()],notes,locked};
}
export function settings(bench,verify){
  const {db,key,scope}=bench;
  db.exec("CREATE TABLE IF NOT EXISTS check_list(project TEXT PRIMARY KEY,body TEXT)");
  const meta={id:scope,kind:"project-checks"};
  return {
    read(){
      const row=db.prepare("SELECT body FROM check_list WHERE project=?").get(scope);
      try{return row?open(key,{...meta,blob:row.body}):null;}catch{throw Error("Không đọc được danh sách kiểm tra.");}
    },
    save(list,receipt){
      guard(Array.isArray(list)&&list.length<=100&&list.every(x=>x &&
        (x.folder===""||allowedName(x.folder,true))&&commands.has(x.command)) && new Set(list.map(x=>JSON.stringify([foldPath(x.folder),x.command]))).size===list.length,"Danh sách kiểm tra không hợp lệ.");
      const safe=list.map(({folder,command})=>({folder,command}));
      guard(verify(receipt,structuredClone(safe))===true,"Chỉ chủ dự án được sửa danh sách.");
      db.prepare("INSERT OR REPLACE INTO check_list VALUES(?,?)").run(scope,seal(key,meta,safe));
    }
  };
}

// A simulated installer can issue a single-use receipt for an exact lockfile.
// A string in project metadata, output or an AI message cannot act as one.
export function mockInstaller(){
  const receipts=new WeakMap();
  return {
    install({source,redirect,scripts,build,offline,files,metadata=[],...unknown}){
      guard(!offline,"Không tải được gói. Nơi tải đang ngoại tuyến.");
      guard(!Object.keys(unknown).length && source==="registry.example"&&!redirect&&!scripts&&!build,"Nguồn hoặc bước cài chưa được duyệt.");
      const safeFile=f=>allowedName(f.path)&&!textIssue(f.after,20000000)&&clean(f.after)===f.after&&
        !/[\p{Cf}\u034f\u180b-\u180d\ufe00-\ufe0f\u{e0100}-\u{e01ef}]|(?:file|git|ssh|https?|ftp):|(?:^|["'])\/\/|postinstall|preinstall|build\.rs|\.tar\.gz|\.zip|\.npmrc|\.yarnrc/iu.test(f.path+"\n"+f.after);
      guard(metadata.every(safeFile)&&files.length && files.every(f=>lock.test(f.path)&&safeFile(f)),"Tệp khóa không hợp lệ.");
      const receipt={};
      receipts.set(receipt,fingerprint([...files,...metadata]));
      return {receipt,cache:"read-only",network:"registry.example",scripts:false};
    },
    consume(receipt,delta){
      const want=receipts.get(receipt);receipts.delete(receipt);
      return !!want && want===fingerprint([...delta.filter(f=>lock.test(f.path)),...delta.filter(f=>!lock.test(f.path))]);
    }
  };
}
function results(report){
  if(typeof report==="string"){guard(report.length<=2000000,"Báo cáo quá lớn.");report=JSON.parse(report);}
  guard([0,1].includes(report?.code)&&Array.isArray(report.tests)&&report.tests.length>0&&report.complete===true,"Thiếu kết quả chi tiết.");
  const map=new Map();
  for(const row of report.tests){
    guard(valid(row?.id),"Thiếu tên bài thử.");
    const id=row.id.normalize("NFC"),state=row.state;
    guard(valid(id)&&!map.has(id)&&["pass","fail","skip"].includes(state),"Bài thử thiếu tên ổn định hoặc không chạy.");
    map.set(id,state);
  }
  guard(Number([...map.values()].includes("fail"))===report.code,"Mã thoát không khớp kết quả.");
  return map;
}
export function compareReports(base,draft,repeat){
  const before=results(base),after=results(draft),again=results(repeat);
  guard(after.size===again.size&&[...after].every(([id,v])=>again.get(id)===v),"Kết quả lúc đạt lúc hỏng.");
  guard([...before.keys()].every(id=>after.has(id)),"Thiếu bài kiểm thử cũ.");
  guard([...after].every(([id,v])=>v!=="skip"||before.get(id)==="skip") && [...after.values()].some(x=>x!=="skip"),"Có bài mới bị bỏ qua.");
  const failed=[...after].filter(([,v])=>v==="fail").map(([id])=>id);
  return {fresh:failed.filter(id=>before.get(id)!=="fail"),existing:failed.filter(id=>before.get(id)==="fail")};
}
export async function simulateChecks({rows,delta,version,list,available,fixture,installer,receipt,signal,timeout=600000,checkSource}){
  guard(decide({project:"sample",machine:"local",ai:"codex",action:"command"}).reason===locked && Number.isInteger(timeout)&&timeout>0&&timeout<=600000,"Chỉ chạy mô phỏng.");
  const canceled=()=>{if(signal?.aborted)throw Error("Đã dừng kiểm tra.");};
  canceled();checkSource?.();rows=structuredClone(rows);delta=structuredClone(delta);
  const blocked=reason=>({version,passed:false,summary:"Chưa kiểm thử. "+reason});
  guard(version===fingerprint(delta),"Phiên bản đã đổi.");
  if(delta.some(f=>lock.test(f.path))&&!installer?.consume(receipt,delta))return blocked("Tệp khóa phải do trình cài tạo.");
  const draft=structuredClone(rows);
  for(const f of delta){
    guard(allowedName(f.path)&&(rows.get(f.path)?.text??null)===f.before,"Mốc gốc không khớp.");
    if(f.after===null)draft.delete(f.path);
    else{
      guard(!textIssue(f.after,20000000),"Nội dung không hợp lệ.");
      draft.set(f.path,{path:f.path,text:f.after,hash:digest(f.after)});
    }
  }
  guard(new Set([...draft.keys()].map(foldPath)).size===draft.size,"Tên bị trùng.");
  const found=discover(draft),original=discover(rows);
  found.notes.push(...original.notes);
  found.list=[...new Map([...original.list,...found.list].map(c=>[JSON.stringify(c),c])).values()];
  if(!list && found.notes.length)return blocked(found.notes.join(" "));
  const checks=list??found.list;
  if(!Array.isArray(checks)||checks.some(c=>!c||!commands.has(c.command)||typeof c.folder!=="string"))return blocked("Danh sách lệnh không hợp lệ.");
  if(!checks.length)return blocked("Không tìm thấy bài kiểm thử.");
  const reports=[];
  for(const {command,folder} of checks){
    const tool=commands.get(command);
    if(!tool||folder!==""&&!allowedName(folder,true))return blocked("Lệnh chưa được hỗ trợ.");
    if(!available.includes(tool))return blocked("Máy thiếu "+tool+". Hub không tự cài.");
    const run=async (files,phase)=>{
      const controller=new AbortController();
      const stop=signal?AbortSignal.any([signal,controller.signal]):controller.signal;
      stop.throwIfAborted();
      let reject;
      const abort=()=>reject(Error("Hết thời gian kiểm tra."));
      const end=new Promise((_,r)=>{reject=r;stop.addEventListener("abort",abort,{once:true});});
      const timer=setTimeout(()=>controller.abort(),timeout);
      try{
        const result=await Promise.race([end,Promise.resolve().then(()=>{stop.throwIfAborted();return fixture({phase,command,folder,files:structuredClone(files),signal:stop,network:false,env:{}});})]);
        stop.throwIfAborted();
        return structuredClone(result);
      }finally{clearTimeout(timer);stop.removeEventListener("abort",abort);}
    };
    try{
      const result=compareReports(await run(rows,"base"),await run(draft,"draft"),await run(draft,"repeat"));
      reports.push({command,folder,...result});
    }catch(e){
      canceled();
      if(e?.code==="EADDRINUSE"||e?.message==="EADDRINUSE")return blocked("Cổng đang bận.");
      return blocked(["Hết thời gian kiểm tra.","Có bài mới bị bỏ qua.","Thiếu kết quả chi tiết.","Thiếu bài kiểm thử cũ.","Kết quả lúc đạt lúc hỏng."].includes(e?.message)?e.message:"Công cụ chưa trả được kết quả hợp lệ.");
    }
  }
  checkSource?.();canceled();
  const passed=reports.every(r=>!r.fresh.length);
  return {version,passed,reports,summary:passed?(reports.some(r=>r.existing.length)?"Chỉ có lỗi cũ.":"Đạt các kiểm tra mô phỏng."):"Có lỗi mới."};
}
