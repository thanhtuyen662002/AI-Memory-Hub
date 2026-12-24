// Non-text changes are first-class entries in the sealed draft. They are
// applied only to disposable working directories until the owner saves.
import {existsSync,unlinkSync,writeFileSync} from "node:fs";
import {guard,location} from "../server/files.mjs";
import {diskIssue} from "./disk-project.mjs";
import {inRegion,testPath} from "./team-plan.mjs";

export const diskTools={
  hub_move:["Move or rename an unchanged file within the approved scope.","path","to"],
  hub_delete:["Remove one unchanged approved file from the draft.","path"],
  hub_mkdir:["Create an empty subfolder within an approved folder.","path"],
  hub_binary:["Replace an existing binary asset with base64 data.","path","base64"],
};
export function preview(data){
  const prefix=data.subarray(0,12).toString("hex");
  const kind=prefix.startsWith("89504e470d0a1a0a")?"png":prefix.startsWith("ffd8ff")?"jpeg":
    prefix.startsWith("47494638")?"gif":/^52494646.{8}57454250/.test(prefix)?"webp":null;
  return kind && data.length<=4e6?"data:image/"+kind+";base64,"+data.toString("base64"):undefined;
}
export function allowedOperation(path,plan){
  return typeof path==="string" && !diskIssue(path) && inRegion(path,plan.paths) && !testPath(path) &&
    !/(^|\/)(?:package(?:-lock)?\.json|npm-shrinkwrap\.json|yarn\.lock|pnpm-lock\.ya?ml)$/i.test(path);
}
export function renderActions(root,actions){
  for(const f of actions){
    if(f.action==="mkdir"){
      location(root,f.path+"/x",true,true);
      continue;
    }
    const dest=location(root,f.path,true,true);
    if(f.action==="binary")writeFileSync(dest,Buffer.from(f.data,"base64"),{flag:"wx"});
    if(f.action==="move"){
      const src=location(root,f.from,false,true);
      if(f.after!==null)writeFileSync(dest,f.after,{flag:"wx"});
      if(existsSync(src))unlinkSync(src);
    }
    if(f.action==="delete" && existsSync(dest))unlinkSync(dest);
  }
}
export function diskActions(disk,plan,original,old=[]){
  const actions=old.filter(f=>f.action);
  const equal=(a,b)=>a?.normalize("NFC").toLowerCase()===b.normalize("NFC").toLowerCase();
  const busy=p=>actions.some(f=>equal(f.path,p)||equal(f.from,p));
  const names=[...disk.metadata.keys(),...disk.folders,...disk.withheld.map(f=>f.path)];
  function propose(name,{path,to,base64},files){
    const action=name.slice(4);
    const allowed=p=>allowedOperation(p,plan)&&!busy(p);
    const unused=p=>allowed(p)&&!names.some(x=>equal(x,p))&&!files.some(f=>equal(f.path,p));
    guard(allowed(path),"Không được thay đổi tệp này.");
    if(action==="mkdir"){
      guard(unused(path),"Tên đã có.");
      return {action,path,before:null,after:null};
    }
    const meta=disk.metadata.get(path);
    guard(meta && !meta.masked,"Chỉ nhận tệp có sẵn không chứa giá trị đã che.");
    const before=original.find(f=>f.path===path)?.text??null;
    guard((files.find(f=>f.path===path)?.text??null)===before,"Tệp đã được sửa trong lượt này.");
    if(action==="binary"){
      guard(meta.binary && base64 && Buffer.from(base64,"base64").toString("base64")===base64,"Cần dữ liệu nhị phân base64.");
      const data=Buffer.from(base64,"base64");
      guard(data.includes(0),"Không ghi mã nguồn bằng công cụ nhị phân.");
      return {action,path,before:meta.size+" byte",after:data.length+" byte",data:base64,preview:preview(data),stamp:meta.stamp};
    }
    if(action==="move"){
      guard(unused(to),"Đích nằm ngoài vùng duyệt hoặc đã có.");
      return {action,path:to,from:path,stamp:meta.stamp,before:null,after:before};
    }
    guard(action==="delete","Không có thao tác này.");
    return {action,path,before,after:null,stamp:meta.stamp};
  }
  return {actions,busy,propose};
}
