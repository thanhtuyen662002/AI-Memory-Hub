// Store the byte-accurate way back in the owner's sealed local save history.
// Only the masked diff is ever returned by the changes operation.
import {openSync,closeSync,readSync,lstatSync,existsSync,mkdirSync,rmdirSync,mkdtempSync,readFileSync,renameSync,unlinkSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {createHash,randomUUID} from "node:crypto";
import {digest,discard,guard,location,materialize,pathIssue,textIssue} from "../server/files.mjs";
import {afterSave} from "./extensions.mjs";
import {dropDraft} from "../server/saves.mjs";
import {decodeFile,encodeFile,diskIssue,inventory} from "./disk-project.mjs";
import {allowedOperation,renderActions} from "./disk-ops.mjs";
import {inRegion} from "./team-plan.mjs";

const key=id=>"saves"+id.slice(4);
// Large asset backups use the same sealed local store, one bounded block
// per record. The five-entry history itself contains only the reference.
const chunkSize=4*1024*1024;
function chunks(file,save){
  const buffer=Buffer.allocUnsafe(chunkSize),hash=createHash("sha256"),fd=openSync(file,"r");
  try{
    let n;
    while((n=readSync(fd,buffer,0,chunkSize,null))){
      const bytes=buffer.subarray(0,n);
      hash.update(bytes);
      save?.(bytes);
    }
    return hash.digest("hex");
  }finally{closeSync(fd);}
}
function removeBlocks(s,refs){
  for(const ref of refs)if(ref?.asset && /^[a-f0-9-]{36}$/.test(ref.asset))
    for(let n=0;n<ref.blocks;n++){
      const file=join(s.root,"asset-"+ref.asset+"-"+n+".enc");
      if(existsSync(file))unlinkSync(file);
    }
}
function backup(s,folder,f,refs){
  const file=location(folder,f.from||f.path,false,true);
  const ref={asset:randomUUID(),blocks:0};
  refs.push(ref);
  ref.hash=chunks(file,b=>s.save("asset-"+ref.asset+"-"+ref.blocks++,b.toString("base64")));
  return ref;
}
function match(root,path,expected){
  if(!expected?.asset)return load(root,path)===expected;
  const file=location(root,path,false,true);
  return existsSync(file) && chunks(file)===expected.hash;
}
const load=(root,path)=>{
  guard(!diskIssue(path),"Đường dẫn không hợp lệ.");
  const file=location(root,path,false,true);
  return !existsSync(file)?null:lstatSync(file).size>300e6?{tooLarge:true}:readFileSync(file).toString("base64");
};
function replace(s,root,path,expected,next){
  const file=location(root,path,next!==null,true),tmp=file+"."+randomUUID()+".tmp";
  try{
    if(next?.asset){
      const fd=openSync(tmp,"wx",0o600),hash=createHash("sha256");
      try{
        for(let n=0;n<next.blocks;n++){
          const bytes=Buffer.from(s.load("asset-"+next.asset+"-"+n),"base64");
          hash.update(bytes);
          writeFileSync(fd,bytes);
        }
        guard(hash.digest("hex")===next.hash,"Bản trước của tệp không còn nguyên.");
      }finally{closeSync(fd);}
    }else if(next!==null)writeFileSync(tmp,Buffer.from(next,"base64"),{flag:"wx",mode:0o600});
    guard(match(root,path,expected),"Tệp gốc đã đổi. Chưa ghi "+path+".");
    if(next===null)unlinkSync(file);
    else renameSync(tmp,file);
  }finally{if(existsSync(tmp))unlinkSync(tmp);}
}
function steps(files){
  const dirs=files.filter(f=>f.action==="mkdir").sort((a,b)=>a.path.length-b.path.length);
  return [...dirs,...files.filter(f=>f.action!=="mkdir")].flatMap(f=>f.action==="move" ? [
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
  return steps(files).every(f=>f.action==="mkdir" ? existsSync(join(folder,f.path)) : match(folder,f.path,f[side]));
}
function apply(desk,s,id,files,undo=false){
  const {project,folder}=desk.place(id),done=[],list=[],backups=[];
  const {mirror}=desk.hub.connector;
  for(const f of steps(files)){
    if(f.action==="mkdir")continue;
    const file=location(folder,f.path,false,true);
    if(!existsSync(file))continue;
    guard(lstatSync(file).mode & 0o200,"Tệp đang để chế độ chỉ đọc. Chưa ghi "+f.path+".");
    const text=undo?f.after:f.before;
    if(!f.masked && !pathIssue(f.path) && !textIssue(text) && Buffer.from(text).toString("base64")===(undo?f.to:f.fromBytes))backups.push({path:f.path,text});
  }
  mirror.keep(project,backups,"Trước khi Hub ghi thay đổi của AI");
  try{
    const changes=steps(files);
    for(const f of undo ? changes.reverse() : changes){
      if(f.action==="mkdir"){folderChange(folder,f.path,undo);done.push(f);continue;}
      const before=undo?f.to:f.fromBytes,after=undo?f.fromBytes:f.to;
      replace(s,folder,f.path,before,after);
      done.push({path:f.path,before,after});
      const text=undo?f.before:f.after;
      if(!pathIssue(f.path) && !f.masked && (text===null || (!textIssue(text) && Buffer.from(text).toString("base64")===after)))
        list.push({path:f.path,text});
    }
  }catch(e){
    for(const f of done.reverse())if(f.action==="mkdir")folderChange(folder,f.path,!undo);else replace(s,folder,f.path,f.after,f.before);
    throw e;
  }
  mirror.approved(project,list);
  if(list.length && mirror.enabled(project))setTimeout(()=>void(desk.closed || mirror.tick().catch(()=>{})),2500).unref();
}

function prepare(folder,d,current,confirmed){
  const directories=new Set(current.folders);
  const missing=new Set();
  for(const f of d.files){
    const parts=f.path.split("/");
    for(let i=1;i<parts.length;i++){
      const dir=parts.slice(0,i).join("/");
      if(!directories.has(dir) && !d.files.some(x=>x.action==="mkdir"&&x.path===dir))missing.add(dir);
    }
  }
  const parents=[...missing].map(path=>({path,action:"mkdir",implicit:true}));
  return parents.concat(d.files.map(f=>{
    guard(inRegion(f.path,d.plan.paths),"Tệp ngoài vùng duyệt.");
    if(f.action){
      guard(allowedOperation(f.path,d.plan),"Ngoài vùng duyệt.");
      if(f.action==="mkdir"){
        guard(!existsSync(join(location(folder,f.path+"/x",false,true),"..")),"Thư mục đã có.");
        return f;
      }
      const src=f.from||f.path,meta=current.metadata.get(src);
      guard(allowedOperation(src,d.plan) && meta && !meta.masked && meta.stamp===f.stamp,"Tệp gốc đã đổi. Chưa lưu.");
      const fromBytes=meta.binary && meta.size>=chunkSize ? {external:true}:load(folder,src);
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
  }));
}
async function retest(desk,s,id,current,d,seat){
  const folder=mkdtempSync(join(s.root,"session-"));
  try{
    const paths=new Set(d.plan.testInputs);
    const files=new Map(current.files.filter(f=>paths.has(f.path)||inRegion(f.path,d.plan.paths)).map(f=>[f.path,f.text]));
    for(const f of d.files)if(!f.action)files.set(f.path,f.after);
    materialize(folder,[...files].map(([path,text])=>({path,text})),true);
    renderActions(folder,d.files.filter(f=>f.action));
    const result=await desk.perform({...desk.options(s,{id:"test",agent:"test"},folder),home:folder+"-home",project:id,fixedDraft:true},seat,"");
    guard(result.ok,"Kiểm thử lại sau khi ghép chưa đạt. Chưa lưu.");
  }finally{discard(folder);discard(folder+"-home");}
}
export async function diskSave(desk,s,id,job,d,confirmed,seat){
  const {folder}=desk.place(id),history=s.load(key(id),[]),done=history.find(x=>x.id===job);
  if(done){
    guard(!done.undone && matches(folder,done.files,"to"),"Tệp gốc đã đổi. Chưa lưu.");
    return done.files.filter(f=>!f.implicit).map(f=>f.path);
  }
  guard(d?.ready && !d.open.length && d.files.length && d.plan.hubTools && d.plan.disk,"Không còn bản nháp đã duyệt.");
  const current=await s.disk(id,undefined,{});
  const files=prepare(folder,d,current,confirmed);
  if(current.version!==d.base && !d.plan.untested){
    await retest(desk,s,id,current,d,seat);
    guard(!desk.closed && desk.actor===s.actor && desk.place(id).folder===folder && (await s.disk(id,undefined,{})).version===current.version,
      "Dự án đã đổi khi kiểm thử lại. Chưa lưu.");
  }
  guard(!desk.closed && desk.actor===s.actor && desk.place(id).folder===folder &&
    s.load("drafts"+id.slice(4),[]).some(x=>x.id===job && x.ready),"Bản nháp đã bỏ hoặc dự án đã đổi.");
  const latest=s.load(key(id),[]),refs=[];
  try{
    for(const f of files){
      if(f.to?.external)f.to=backup(s,folder,f,refs);
      if(f.fromBytes?.external)f.fromBytes=backup(s,folder,f,refs);
    }
    const record={id:job,disk:true,at:Date.now(),files};
    s.save(key(id),[record,...latest].slice(0,5));
    apply(desk,s,id,files);
  }catch(e){s.save(key(id),latest);removeBlocks(s,refs);throw e;}
  removeBlocks(s,latest.slice(4).flatMap(r=>r.files.flatMap(f=>[f.to,f.fromBytes])));
  dropDraft(s,id,job);
  try{afterSave({s,id,folder},files);}catch{ /* The saved files are authoritative even if Git is unavailable. */ }
  return files.filter(f=>!f.implicit).map(f=>f.path);
}
export function diskUndo(desk,s,id,save,list){
  const {folder}=desk.place(id);
  if(!save.undone){
    guard(matches(folder,save.files,"to"),"Chưa hoàn tác. Tệp đã đổi sau lần lưu.");
    apply(desk,s,id,save.files,true);
    save.undone=true;
    s.save(key(id),list);
  }
  return {revision:digest(JSON.stringify(inventory(folder).entries))};
}

// A full session may use the native editor and change a file's encoding.
// Capture the original bytes locally, including bytes masked in the K2 copy.
// No original content goes into an event, the cloud history, or a prompt.
export function beginDirect(s,id,folder){
  const refs=[],before=inventory(folder);
  try{
    const files=before.entries.map(({path,size})=>({
      path,masked:true,fromBytes:size>262144?backup(s,folder,{path},refs):load(folder,path)
    }));
    guard(JSON.stringify(before.entries)===JSON.stringify(inventory(folder).entries),"Dự án đã đổi trong khi lập mốc.");
    const name="direct-"+id,old=s.load(name,null);
    s.save("direct-marker-"+id,"pending-"+digest(folder));
    s.save(name,{root:digest(folder),files,at:Date.now(),running:true});
    if(old)removeBlocks(s,old.files.flatMap(f=>[f.fromBytes,f.to]));
    return files;
  }catch(e){removeBlocks(s,refs);throw e;}
}
export function finishDirect(s,id,folder,files){
  const after=inventory(folder),remaining=new Map(after.entries.map(x=>[x.path,x]));
  const refs=[],changed=[],unused=[];
  try{
    for(const f of files){
      const found=remaining.get(f.path);
      remaining.delete(f.path);
      if(found && match(folder,f.path,f.fromBytes)){unused.push(f.fromBytes);continue;}
      changed.push({...f,to:!found?null:found.size>262144?backup(s,folder,f,refs):load(folder,f.path)});
    }
    for(const {path,size} of remaining.values()){
      changed.push({path,masked:true,fromBytes:null,to:size>262144?backup(s,folder,{path},refs):load(folder,path)});
    }
    guard(JSON.stringify(after.entries)===JSON.stringify(inventory(folder).entries),"Tệp vừa đổi, còn mốc trước khi chạy.");
    s.save("direct-"+id,{root:digest(folder),files:changed,at:Date.now(),running:false});
  }catch(e){removeBlocks(s,refs);throw e;}
  s.save("direct-marker-"+id,changed.length?digest(folder):null);
  removeBlocks(s,unused);
  return changed.length;
}
export function restoreDirect(desk,s,id,folder){
  const name="direct-"+id,saved=s.load(name,null);
  guard(saved && !saved.running && !saved.undone && saved.files.length && saved.root===digest(folder),"Không có mốc hoàn tác phù hợp.");
  guard(matches(folder,saved.files,"to"),"Tệp đã đổi sau khi AI làm. Chưa hoàn tác.");
  apply(desk,s,id,saved.files,true);
  s.save(name,{...saved,undone:true});
  s.save("direct-marker-"+id,null);
  return saved.files.length;
}
