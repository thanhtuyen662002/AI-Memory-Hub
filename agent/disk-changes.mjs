// Store the byte-accurate way back in the owner's sealed local save history.
// Only the masked diff is ever returned by the changes operation.
import {existsSync,mkdirSync,rmdirSync,mkdtempSync,readFileSync,renameSync,unlinkSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {randomUUID} from "node:crypto";
import {digest,discard,guard,location,materialize,pathIssue,textIssue} from "../server/files.mjs";
import {dropDraft} from "../server/saves.mjs";
import {decodeFile,encodeFile,diskIssue,inventory} from "./disk-project.mjs";
import {allowedOperation,renderActions} from "./disk-ops.mjs";
import {inRegion} from "./team-plan.mjs";

const key=id=>"saves"+id.slice(4);
const load=(root,path)=>{
  guard(!diskIssue(path),"Đường dẫn không hợp lệ.");
  const file=location(root,path,false,true);
  return existsSync(file)?readFileSync(file).toString("base64"):null;
};
function replace(root,path,expected,next){
  const file=location(root,path,next!==null,true),tmp=file+"."+randomUUID()+".tmp";
  try{
    if(next!==null)writeFileSync(tmp,Buffer.from(next,"base64"),{flag:"wx",mode:0o600});
    guard(load(root,path)===expected,"Tệp gốc đã đổi. Chưa ghi "+path+".");
    if(next===null)unlinkSync(file);
    else renameSync(tmp,file);
  }finally{if(existsSync(tmp))unlinkSync(tmp);}
}
function steps(files){
  return files.flatMap(f=>f.action==="move" ? [
    {...f,path:f.path,fromBytes:null},
    {path:f.from,fromBytes:f.to,to:null,before:f.after,after:null},
  ] : [f]);
}
function folderChange(root,path,undo){
  const dir=location(root,path+"/x",false,true);
  if(undo)rmdirSync(join(dir,".."));
  else mkdirSync(join(dir,".."));
}
function matches(folder,files,side){
  return steps(files).every(f=>f.action==="mkdir" ? existsSync(join(folder,f.path)) : load(folder,f.path)===f[side]);
}
function apply(desk,id,files,undo=false){
  const {project,folder}=desk.place(id),done=[],list=[];
  try{
    const changes=steps(files);
    for(const f of undo ? changes.reverse() : changes){
      if(f.action==="mkdir"){folderChange(folder,f.path,undo);done.push(f);continue;}
      const before=undo?f.to:f.fromBytes,after=undo?f.fromBytes:f.to;
      replace(folder,f.path,before,after);
      done.push({path:f.path,before,after});
      const text=undo?f.before:f.after;
      if(!pathIssue(f.path) && !f.masked && (text===null || (!textIssue(text) && Buffer.from(text).toString("base64")===after)))
        list.push({path:f.path,text});
    }
  }catch(e){
    for(const f of done.reverse())if(f.action==="mkdir")folderChange(folder,f.path,!undo);else replace(folder,f.path,f.after,f.before);
    throw e;
  }
  const {mirror}=desk.hub.connector;
  mirror.approved(project,list);
  if(list.length && mirror.enabled(project))setTimeout(()=>void(desk.closed || mirror.tick().catch(()=>{})),2500).unref();
}

function prepare(folder,d,current,confirmed){
  return d.files.map(f=>{
    guard(inRegion(f.path,d.plan.paths),"Tệp ngoài vùng duyệt.");
    if(f.action){
      guard(allowedOperation(f.path,d.plan),"Ngoài vùng duyệt.");
      if(f.action==="mkdir"){
        guard(!existsSync(location(folder,f.path,false,true)),"Thư mục đã có.");
        return f;
      }
      const src=f.from||f.path,meta=current.metadata.get(src);
      guard(allowedOperation(src,d.plan) && meta && !meta.masked && meta.stamp===f.stamp,"Tệp gốc đã đổi. Chưa lưu.");
      const fromBytes=load(folder,src);
      guard(fromBytes!==null,"Tệp gốc đã đổi.");
      if(f.action==="move"){
        guard(load(folder,f.path)===null,"Đích đã có.");
        return {...f,fromBytes:null,to:fromBytes};
      }
      if(f.action==="delete")return {...f,fromBytes,to:null};
      guard(f.action==="binary" && meta.binary && f.data,"Không được thay tệp này.");
      return {...f,fromBytes,to:f.data};
    }
    const fromBytes=load(folder,f.path), meta=current.metadata.get(f.path);
    guard((fromBytes===null && f.before===null) || (fromBytes!==null && meta && meta.stamp===f.stamp),
      "Tệp gốc đã đổi. Chưa lưu "+f.path+".");
    const doc=fromBytes===null?null:decodeFile(Buffer.from(fromBytes,"base64"),f.path);
    guard((doc?.text??null)===f.before && !doc?.binary,"Tệp gốc đã đổi. Chưa lưu.");
    guard(!textIssue(f.after,Infinity),"Nội dung không hợp lệ.");
    const data=doc ? encodeFile(doc,f.after,confirmed) : Buffer.from(f.after);
    return {...f,fromBytes,to:data.toString("base64")};
  });
}
async function retest(desk,s,id,current,d){
  const folder=mkdtempSync(join(s.root,"session-"));
  try{
    const paths=new Set(d.plan.testInputs);
    const files=new Map(current.files.filter(f=>paths.has(f.path)||inRegion(f.path,d.plan.paths)).map(f=>[f.path,f.text]));
    for(const f of d.files)if(!f.action)files.set(f.path,f.after);
    materialize(folder,[...files].map(([path,text])=>({path,text})),true);
    renderActions(folder,d.files.filter(f=>f.action));
    const result=await desk.perform({...desk.options(s,{id:"test",agent:"test"},folder),home:folder+"-home",project:id,fixedDraft:true},{steps:[]},"");
    guard(result.ok,"Kiểm thử lại sau khi ghép chưa đạt. Chưa lưu.");
  }finally{discard(folder);discard(folder+"-home");}
}
export async function diskSave(desk,s,id,job,d,confirmed){
  const {folder}=desk.place(id),history=s.load(key(id),[]),done=history.find(x=>x.id===job);
  if(done){
    guard(!done.undone && matches(folder,done.files,"to"),"Tệp gốc đã đổi. Chưa lưu.");
    return done.files.map(f=>f.path);
  }
  guard(d?.ready && !d.open.length && d.files.length && d.plan.hubTools && d.plan.disk,"Không còn bản nháp đã duyệt.");
  const current=await s.disk(id,undefined,{});
  const files=prepare(folder,d,current,confirmed);
  if(current.version!==d.base && !d.plan.untested){
    await retest(desk,s,id,current,d);
    guard(!desk.closed && desk.actor===s.actor && desk.place(id).folder===folder && (await s.disk(id,undefined,{})).version===current.version,
      "Dự án đã đổi khi kiểm thử lại. Chưa lưu.");
  }
  guard(!desk.closed && desk.actor===s.actor && desk.place(id).folder===folder &&
    s.load("drafts"+id.slice(4),[]).some(x=>x.id===job && x.ready),"Bản nháp đã bỏ hoặc dự án đã đổi.");
  const record={id:job,disk:true,at:Date.now(),files};
  const latest=s.load(key(id),[]);
  s.save(key(id),[record,...latest].slice(0,5));
  try{apply(desk,id,files);}
  catch(e){s.save(key(id),latest);throw e;}
  dropDraft(s,id,job);
  return files.map(f=>f.path);
}
export function diskUndo(desk,s,id,save,list){
  const {folder}=desk.place(id);
  if(!save.undone){
    guard(matches(folder,save.files,"to"),"Chưa hoàn tác. Tệp đã đổi sau lần lưu.");
    apply(desk,id,save.files,true);
    save.undone=true;
    s.save(key(id),list);
  }
  return {revision:digest(JSON.stringify(inventory(folder).entries))};
}
