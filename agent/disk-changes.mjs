// Store the byte-accurate way back in the owner's sealed local save history.
// Only the masked diff is ever returned by the changes operation.
import {openSync,closeSync,readSync,readdirSync,lstatSync,existsSync,mkdirSync,rmdirSync,mkdtempSync,readFileSync,renameSync,unlinkSync,writeFileSync} from "node:fs";
import {basename,dirname,join} from "node:path";
import {createHash,randomUUID} from "node:crypto";
import {digest,discard,fill,guard,location,pathIssue,textIssue} from "../server/files.mjs";
import {afterSave} from "./extensions.mjs";
import {dropDraft,savable} from "../server/saves.mjs";
import {decodeFile,encodeFile,diskIssue,inUse,inventory,stamp} from "./disk-project.mjs";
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
  const dir=dirname(location(root,path+"/x",false,true));
  if(!undo)return mkdirSync(dir);
  // A build or Unity may have put files of its own beside the new ones.
  try{rmdirSync(dir);}
  catch(e){if(!["ENOTEMPTY","EEXIST"].includes(e.code))throw e;}
}
// Brings every step to one side, whichever of its two sides it is on now, and
// names what it could not. One file that is held must not keep the others.
function settle(s,folder,list,side){
  const from=side==="to"?"fromBytes":"to",left=[];
  for(const f of list){
    try{
      if(f.action==="mkdir"){
        if(existsSync(join(folder,f.path))!==(side==="to"))folderChange(folder,f.path,side!=="to");
        continue;
      }
      if(!match(folder,f.path,f[side]))replace(s,folder,f.path,f[from],f[side]);
    }catch{left.push(f.path);}
  }
  return left;
}
// A save that did not come to its end, because the PC went off or a file was
// held: everything back to before, and nothing of it left lying around.
function recover(s,id,folder,record){
  const held=path=>{
    // What the owner changed since is theirs and stays.
    const f=list.find(x=>x.path===path);
    try{return f.action==="mkdir" || match(folder,path,f.to);}catch{return true;}
  };
  const list=steps(record.files).reverse(),left=settle(s,folder,list,"fromBytes").filter(held);
  guard(!left.length,"Lần lưu trước dừng giữa chừng. Chưa trả lại được: "+few(left)+". Đóng chương trình đang mở các tệp này rồi thử lại.");
  for(const f of list){
    const file=join(folder,f.path),dir=dirname(file);
    if(f.action!=="mkdir" && existsSync(dir))for(const name of readdirSync(dir))
      if(name.startsWith(basename(file)+".") && /^[a-f\d-]{36}\.tmp$/.test(name.slice(basename(file).length+1)))unlinkSync(join(dir,name));
  }
  s.save(key(id),s.load(key(id),[]).filter(x=>x.id!==record.id));
  removeBlocks(s,record.files.flatMap(f=>[f.to,f.fromBytes]));
  restamp(s,id,folder,record.id,list);
}
// The same bytes, written again, have another time. The draft goes on from there.
function restamp(s,id,folder,job,list){
  const name="drafts"+id.slice(4),all=s.load(name,[]),d=all.find(x=>x.id===job);
  if(!d)return;
  const same=new Set(list.filter(f=>f.action!=="mkdir" && f.fromBytes!==null && stands(folder,f.path,f.fromBytes)).map(f=>f.path));
  for(const f of d.files)if(same.has(f.from||f.path))f.stamp=stamp(lstatSync(join(folder,f.from||f.path)));
  s.save(name,all);
}
const few=(names,n=5)=>names.slice(0,n).join(", ")+(names.length>n?" và "+(names.length-n)+" tệp khác":"");
// The owner throws the draft away instead of saving it again.
export function diskDrop(desk,s,id,job){
  const record=s.load(key(id),[]).find(x=>x.id===job && x.partial);
  if(record)recover(s,id,desk.place(id).folder,record);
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
      done.push(f);
      const text=undo?f.before:f.after;
      if(!pathIssue(f.path) && !f.masked && (text===null || (!textIssue(text) && Buffer.from(text).toString("base64")===after)))
        list.push({path:f.path,text});
    }
  }catch(e){
    const left=settle(s,folder,done.reverse(),undo?"to":"fromBytes");
    if(left.length)throw Object.assign(Error((undo?"Chưa hoàn tác xong":"Chưa lưu xong")+". Có tệp đang được chương trình khác mở: "+few(left)+
      ". Hub vẫn giữ bản trước. Đóng chương trình đó rồi bấm lại."),{left});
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
  const folder=mkdtempSync(join(s.temp || s.root,"session-"));
  try{
    const paths=new Set(d.plan.testInputs);
    const files=new Map(current.files.filter(f=>paths.has(f.path)||inRegion(f.path,d.plan.paths)).map(f=>[f.path,f.text]));
    for(const f of d.files)if(!f.action)files.set(f.path,f.after);
    await fill(folder,[...files].map(([path,text])=>({path,text})),true);
    renderActions(folder,d.files.filter(f=>f.action));
    const result=await desk.perform({...desk.options(s,{id:"test",agent:"test"},folder),home:folder+"-home",project:id,fixedDraft:true},seat,"");
    guard(result.ok,"Kiểm thử lại sau khi ghép chưa đạt. Chưa lưu.");
  }finally{discard(folder);discard(folder+"-home");}
}
export async function diskSave(desk,s,id,job,d,confirmed,seat,anyway){
  const {folder}=desk.place(id),done=s.load(key(id),[]).find(x=>x.id===job);
  if(done?.partial){
    recover(s,id,folder,done);
    d=s.load("drafts"+id.slice(4),[]).find(x=>x.id===job);
  }
  else if(done){
    guard(!done.undone && matches(folder,done.files,"to"),"Tệp gốc đã đổi. Chưa lưu.");
    return done.files.filter(f=>!f.implicit).map(f=>f.path);
  }
  guard(savable(d,anyway) && d.files.length && d.plan.hubTools && d.plan.disk,"Không còn bản nháp đã duyệt.");
  const current=await s.disk(id,undefined,{});
  const files=prepare(folder,d,current,confirmed);
  if(current.version!==d.base && !d.plan.untested){
    // What the tests see. A log elsewhere that grows all the time is no reason to wait.
    const inputs=new Set(d.plan.testInputs),tested=({metadata})=>digest(JSON.stringify([...metadata]
      .filter(([p])=>inputs.has(p) || inRegion(p,d.plan.paths)).map(([p,m])=>[p,m.stamp])));
    await retest(desk,s,id,current,d,seat);
    guard(!desk.closed && desk.actor===s.actor && desk.place(id).folder===folder && tested(await s.disk(id,undefined,{}))===tested(current),
      "Dự án đã đổi khi kiểm thử lại. Chưa lưu.");
  }
  guard(!desk.closed && desk.actor===s.actor && desk.place(id).folder===folder &&
    s.load("drafts"+id.slice(4),[]).some(x=>x.id===job && savable(x,anyway)),"Bản nháp đã bỏ hoặc dự án đã đổi.");
  const latest=s.load(key(id),[]),refs=[];
  let wrote=false;
  try{
    for(const f of files){
      if(f.to?.external)f.to=backup(s,folder,f,refs);
      if(f.fromBytes?.external)f.fromBytes=backup(s,folder,f,refs);
    }
    // Marked until every file is written. The next press finds the mark and starts by putting things back.
    const record={id:job,disk:true,at:Date.now(),files};
    s.save(key(id),[{...record,partial:true},...latest]);
    apply(desk,s,id,files);
    wrote=true;
    s.save(key(id),[record,...latest].slice(0,5));
  }catch(e){
    // With something left, the record and its blocks are the only way back.
    if(e.left || (wrote && settle(s,folder,steps(files).reverse(),"fromBytes").length))throw e;
    try{s.save(key(id),latest);}finally{removeBlocks(s,refs);}
    restamp(s,id,folder,job,steps(files));
    throw e;
  }
  removeBlocks(s,latest.slice(4).flatMap(r=>r.files.flatMap(f=>[f.to,f.fromBytes])));
  dropDraft(s,id,job);
  try{afterSave({s,id,folder},files);}catch{ /* The saved files are authoritative even if Git is unavailable. */ }
  return files.filter(f=>!f.implicit).map(f=>f.path);
}
export function diskUndo(desk,s,id,save,list){
  const {folder}=desk.place(id);
  if(!save.undone){
    if(save.partial){
      // An undo that was cut off goes on from where it stood.
      const left=settle(s,folder,steps(save.files).reverse(),"fromBytes");
      guard(!left.length,"Chưa hoàn tác xong: "+few(left)+". Đóng chương trình đang mở các tệp này rồi bấm lại.");
      delete save.partial;
    }else{
      guard(matches(folder,save.files,"to"),"Chưa hoàn tác. Tệp đã đổi sau lần lưu.");
      save.partial=true;
      s.save(key(id),list);
      try{apply(desk,s,id,save.files,true);}
      catch(e){if(!e.left){delete save.partial;s.save(key(id),list);}throw e;}
      delete save.partial;
    }
    save.undone=true;
    s.save(key(id),list);
  }
  return {revision:digest(JSON.stringify(inventory(folder).entries))};
}

// A full session may use the native editor and change a file's encoding.
// Capture the original bytes locally, including bytes masked in the K2 copy.
// No original content goes into an event, the cloud history, or a prompt.
// Small files lie in the record itself, up to a size that one record can hold.
// All others, and every file of a very large project after that, are blocks.
function keeper(s,folder,refs,room=48e6){
  return ({path,size})=>{
    try{
      if(size<=262144 && room>=size){room-=size;return {fromBytes:load(folder,path)};}
      return {fromBytes:backup(s,folder,{path},refs)};
    }catch(e){
      if(inUse(e))return;
      throw e;
    }
  };
}
export function beginDirect(s,id,folder){
  const refs=[],before=inventory(folder);
  try{
    const keep=keeper(s,folder,refs);
    // A file that another program holds cannot be kept, so it is never undone either.
    const files=before.entries.map(f=>({path:f.path,masked:true,...(keep(f) ?? {skip:true})}));
    const now=new Map(inventory(folder).entries.map(e=>[e.path,e.stamp]));
    for(const [i,e] of before.entries.entries())if(now.get(e.path)!==e.stamp)files[i]={path:e.path,masked:true,skip:true};
    guard(files.filter(f=>f.skip).length<=100,"Dự án đã đổi trong khi lập mốc.");
    const name="direct-"+id,old=s.load(name,null);
    s.save("direct-marker-"+id,"pending-"+digest(folder));
    s.save(name,{root:digest(folder),files,at:Date.now(),running:true});
    if(old)removeBlocks(s,old.files.flatMap(f=>[f.fromBytes,f.to]));
    return files;
  }catch(e){removeBlocks(s,refs);throw e;}
}
export function finishDirect(s,id,folder,files){
  // Windows has one file for both spellings, "Tax.vb" and "tax.vb".
  const fold=p=>p.normalize("NFC").toLowerCase();
  const after=inventory(folder),remaining=new Map(after.entries.map(x=>[fold(x.path),x]));
  const refs=[],changed=[],unused=[],keep=keeper(s,folder,refs);
  try{
    for(const f of files){
      const found=remaining.get(fold(f.path)),as=found && found.path!==f.path?{as:found.path}:{};
      remaining.delete(fold(f.path));
      if(f.skip)continue;
      if(!found){changed.push({...f,to:null});continue;}
      try{
        if(match(folder,found.path,f.fromBytes)){
          if(as.as)changed.push({...f,...as,to:f.fromBytes});
          else unused.push(f.fromBytes);
          continue;
        }
      }catch(e){if(!inUse(e))throw e;}
      const to=keep(found);
      if(to)changed.push({...f,...as,to:to.fromBytes});
    }
    for(const f of remaining.values()){
      const to=keep(f);
      if(to)changed.push({path:f.path,masked:true,fromBytes:null,to:to.fromBytes});
    }
    // What went on growing meanwhile, a log for example, is not undone.
    const last=new Map(inventory(folder).entries.map(e=>[e.path,e.stamp])),moving=new Set(after.entries.filter(e=>last.get(e.path)!==e.stamp).map(e=>e.path));
    guard(moving.size<=100 && last.size-after.entries.length<=100,"Tệp vừa đổi, còn mốc trước khi chạy.");
    const still=changed.filter(f=>!moving.has(f.as||f.path));
    unused.push(...changed.filter(f=>moving.has(f.as||f.path)).flatMap(f=>[f.fromBytes,f.to]));
    changed.splice(0,changed.length,...still);
    s.save("direct-"+id,{root:digest(folder),files:changed,at:Date.now(),running:false});
  }catch(e){removeBlocks(s,refs);throw e;}
  s.save("direct-marker-"+id,changed.length?digest(folder):null);
  removeBlocks(s,unused);
  return changed.length;
}
// A folder where a file was, or a file where its folder was: the file is gone.
function gone(folder,path){
  let here=folder;
  const parts=path.split("/");
  for(const [i,name] of parts.entries()){
    here=join(here,name);
    const st=lstatSync(here,{throwIfNoEntry:false});
    if(!st)return true;
    if(st.isDirectory()===(i===parts.length-1))return true;
  }
  return false;
}
function stands(folder,path,value){
  try{return gone(folder,path)?value===null:value!==null && match(folder,path,value);}
  catch{return false;}
}
function removeEmpty(dir){
  for(const name of readdirSync(dir))removeEmpty(join(dir,name));
  rmdirSync(dir);
}
// File by file: this is the only way back after a window with full rights.
// `rest`: the owner knows which files changed since, and wants all the others.
export function restoreDirect(desk,s,id,folder,rest){
  const name="direct-"+id,saved=s.load(name,null);
  guard(saved && !saved.running && !saved.undone && saved.files.length && saved.root===digest(folder),"Không có mốc hoàn tác phù hợp.");
  const now=f=>f.as||f.path,at=side=>f=>stands(folder,now(f),f[side]);
  const changed=saved.files.filter(f=>!at("to")(f) && !at("fromBytes")(f));
  guard(rest===true || !changed.length,"Tệp đã đổi sau khi AI làm: "+few(changed.map(now))+". Chưa hoàn tác.");
  const todo=saved.files.filter(f=>!changed.includes(f) && (f.as || !at("fromBytes")(f))),left=[];
  for(const f of [...todo.filter(f=>f.fromBytes===null),...todo.filter(f=>f.fromBytes!==null)])
    try{
      const file=join(folder,now(f));
      if(f.fromBytes!==null && lstatSync(file,{throwIfNoEntry:false})?.isDirectory())removeEmpty(file);
      if(!at("fromBytes")(f))replace(s,folder,now(f),f.to,f.fromBytes);
      if(f.as)renameSync(file,join(folder,f.path));
    }catch{left.push(f);}
  if(left.length){
    s.save(name,{...saved,files:[...left,...changed]});
    throw Error("Đã hoàn tác "+(todo.length-left.length)+" tệp. Chưa được: "+few(left.map(now))+". Đóng chương trình đang mở các tệp này rồi bấm lại.");
  }
  s.save(name,{...saved,undone:true});
  s.save("direct-marker-"+id,null);
  return todo.length;
}
