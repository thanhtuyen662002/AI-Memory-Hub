// Deliberately small subset of the Git storage format. No subprocess,
// checkout, index, config, remotes, filters, hooks or credentials.
import {lstatSync,mkdirSync,readFileSync,realpathSync,writeFileSync,linkSync,unlinkSync} from "node:fs";
import {join,resolve} from "node:path";
import {inflateSync,deflateSync} from "node:zlib";
import {createHash,randomUUID} from "node:crypto";
import {guard,textIssue} from "../server/files.mjs";
import {diskIssue,decodeFile} from "./disk-project.mjs";
import {clean} from "./secrets.mjs";
const unsupported="Cần dự án Git thông thường chưa đóng gói lịch sử, không đang gộp, không worktree, LFS hay submodule.";
const changed="Có thay đổi riêng, tệp nhạy cảm hoặc tệp chưa hỗ trợ. Không tạo nhánh.";
const safeName=name=>/^[\p{L}\d_. -]{1,180}$/u.test(name) && !/^(\.{1,2}|\.git|git~\d+|nul|prn|con|aux|com\d|lpt\d)(\.|$)|[. ]$|\.lock$/i.test(name);
// Tree names are data, never used to construct a filesystem path here.
const treeName=name=>name.length>0 && name.length<=255 && !/[\p{Cc}\p{Cf}\/\\:*?"<>|\ufffd]|[. ]$|^(\.{1,2}|\.git|git~\d+|nul|prn|con|aux|com\d|lpt\d)(\.|$)/iu.test(name);
function store(folder){
  const root=join(folder,".git");
  guard(lstatSync(folder).isDirectory() && resolve(folder)===realpathSync(folder),unsupported);
  function directory(path,create=false){
    let dir=root;
    for(const name of ["",...path.split("/").filter(Boolean)]){
      guard(!name || safeName(name),unsupported);
      if(name)dir=join(dir,name);
      if(name && create && !lstatSync(dir,{throwIfNoEntry:false}))mkdirSync(dir);
      guard(lstatSync(dir,{throwIfNoEntry:false})?.isDirectory() && realpathSync(dir)===dir,unsupported);
    }
    return dir;
  }
  directory("");
  for(const p of ["MERGE_HEAD","REBASE_HEAD","CHERRY_PICK_HEAD","REVERT_HEAD","rebase-merge","rebase-apply","modules","commondir","shallow","index.lock","packed-refs","refs/replace","lfs"]){
    if(p.includes("/"))directory("refs");
    guard(!lstatSync(join(root,p),{throwIfNoEntry:false}),unsupported);
  }
  for(const p of [".gitattributes",".gitmodules"])
    guard(!lstatSync(join(folder,p),{throwIfNoEntry:false}),unsupported);
  let budget=24000000,entries=0;
  function read(path,max){
    const parts=path.split("/"),name=parts.pop();
    guard(safeName(name),unsupported);
    const file=join(directory(parts.join("/")),name),st=lstatSync(file,{throwIfNoEntry:false});
    guard(st?.isFile() && st.nlink===1 && st.size<=max && st.size<=budget && realpathSync(file)===file,unsupported);
    budget-=st.size;
    return readFileSync(file);
  }
  function write(path,bytes){
    const parts=path.split("/"),name=parts.pop(),dir=directory(parts.join("/"),true);
    const dest=join(dir,name),tmp=join(dir,"tmp-"+randomUUID());
    writeFileSync(tmp,bytes,{flag:"wx"});
    try{linkSync(tmp,dest);}finally{unlinkSync(tmp);}
  }
  function ref(name){
    guard(/^refs\/heads\//.test(name) && name.length<200 && name.split("/").every(safeName),unsupported);
    const oid=read(name,60).toString().trim();
    guard(/^[0-9a-f]{40}$/.test(oid),unsupported);
    return oid;
  }
  const head=()=>read("HEAD",240).toString().trim().replace(/^ref: /,"");
  const branch=head(),tip=ref(branch);
  const address=oid=>"objects/"+oid.slice(0,2)+"/"+oid.slice(2);
  const hash=data=>createHash("sha1").update(data).digest("hex");
  function object(oid,kind){
    guard(/^[0-9a-f]{40}$/.test(oid),unsupported);
    const raw=inflateSync(read(address(oid),4000000),{maxOutputLength:4000000});
    const i=raw.indexOf(0),body=raw.subarray(i+1);
    guard((budget-=raw.length)>=0 && hash(raw)===oid && i>0 && raw.toString("ascii",0,i)===kind+" "+body.length,unsupported);
    return body;
  }
  function put(kind,body){
    const raw=Buffer.concat([Buffer.from(kind+" "+body.length+"\0"),body]),oid=hash(raw);
    const path=address(oid);
    const dir=directory("objects/"+oid.slice(0,2),true);
    if(lstatSync(join(dir,oid.slice(2)),{throwIfNoEntry:false}))guard(object(oid,kind).equals(body),unsupported);
    else write(path,deflateSync(raw));
    return oid;
  }
  function commit(oid){
    const text=object(oid,"commit").toString(),tree=/^tree ([0-9a-f]{40})\n/.exec(text)?.[1];
    guard(tree,unsupported);
    return {tree,parent:/^parent ([0-9a-f]{40})$/m.exec(text.split("\n\n")[0])?.[1]};
  }
  function tree(oid){
    const buf=object(oid,"tree"),rows=new Map(),seen=new Set();
    let i=0;
    while(i<buf.length){
      const p=buf.indexOf(0,i),s=buf.indexOf(32,i);
      guard(++entries<=50000 && s>i && p>s && p+21<=buf.length,unsupported);
      const mode=buf.toString("ascii",i,s),name=buf.toString("utf8",s+1,p),fold=name.toLowerCase();
      guard(["40000","100644","100755"].includes(mode) && !seen.has(fold) && treeName(name) && !/^\.git(modules|attributes)$/i.test(name),unsupported);
      seen.add(fold);
      rows.set(name,{name,mode,oid:buf.toString("hex",p+1,p+21)});
      i=p+21;
    }
    return rows;
  }
  function publish(oid){
    guard(head()===branch && ref(branch)===tip,changed);
    const name="hub/"+randomUUID();
    write("refs/heads/"+name,oid+"\n");
    return name;
  }
  return {tip,branch:branch.slice(11),ref,commit,object,tree,put,publish};
}
export function saveBranch(folder,changes){
  const repo=store(folder),base=repo.commit(repo.tip),root=repo.tree(base.tree);
  let count=0,first;
  for(const f of changes){
    if(f.implicit)continue;
    guard(!f.action && !diskIssue(f.path) && typeof f.to==="string" && !f.masked &&
      (f.fromBytes===null || typeof f.fromBytes==="string") && ++count<=500,changed);
    const names=f.path.split("/");
    guard(names.every(n=>treeName(n) && !/^\.git/i.test(n)),changed);
    const leaf=names.pop();
    let rows=root;
    for(const name of names){
      if(!rows.has(name))rows.set(name,{name,mode:"40000",children:new Map()});
      const node=rows.get(name);
      guard(node.mode==="40000",changed);
      rows=node.children??=repo.tree(node.oid);
    }
    const old=rows.get(leaf),after=Buffer.from(f.to,"base64");
    guard(after.length<=3500000 && !after.toString("utf8",0,60).startsWith("version https://git-lfs"),changed);
    const file=decodeFile(after,f.path);
    guard(!file.binary && !file.secrets?.length && !textIssue(file.text,3500000),changed);
    if(old){
      guard(old.mode!=="40000" && f.fromBytes!==null && repo.object(old.oid,"blob").equals(Buffer.from(f.fromBytes,"base64")),changed);
    }else guard(f.fromBytes===null,changed);
    rows.set(leaf,{name:leaf,mode:old?.mode||"100644",oid:repo.put("blob",after)});
    first??=f.path;
  }
  guard(count,changed);
  function save(rows){
    const ordered=[...rows.values()].map(n=>({...n,key:Buffer.from(n.name+(n.mode==="40000"?"/":""))})).sort((a,b)=>Buffer.compare(a.key,b.key));
    guard(new Set(ordered.map(n=>n.name.toLowerCase())).size===ordered.length,changed);
    return repo.put("tree",Buffer.concat(ordered.flatMap(n=>[
      Buffer.from(n.mode+" "+n.name+"\0"),Buffer.from(n.children?save(n.children):n.oid,"hex")])));
  }
  const tree=save(root);
  guard(tree!==base.tree,changed);
  const author="Hub <hub@localhost> "+Math.floor(Date.now()/1000)+" +0000";
  const oid=repo.put("commit",Buffer.from("tree "+tree+"\nparent "+repo.tip+"\nauthor "+author+"\ncommitter "+author+"\n\nHub: cập nhật "+first+(count>1?" và "+(count-1)+" tệp khác":"")+"\n"));
  return {branch:repo.publish(oid),oid};
}
export function gitInfo(folder,name){
  const repo=store(folder),oid=name?repo.ref("refs/heads/"+name):repo.tip,c=repo.commit(oid);
  const lines=["Nhánh "+(name||repo.branch),"Lịch sử gần nhất (mới trước)"];
  let current=oid;
  for(let n=0;n<8 && current;n++){lines.push(current.slice(0,12));current=repo.commit(current).parent;}
  function diff(a,b,prefix=""){
    if(a===b || lines.length>=100)return;
    guard(prefix.length<400,unsupported);
    const aa=a?repo.tree(a):new Map(),bb=b?repo.tree(b):new Map();
    for(const key of new Set([...aa.keys(),...bb.keys()])){
      const x=aa.get(key),y=bb.get(key);
      if(x?.oid===y?.oid && x?.mode===y?.mode)continue;
      const path=prefix+key;
      if(diskIssue(path))continue;
      if((!x || x.mode==="40000") && (!y || y.mode==="40000"))diff(x?.oid,y?.oid,path+"/");
      else lines.push((x && y?"M ":x?"D ":"A ")+path);
      if(lines.length>=100)break;
    }
  }
  lines.push("Tệp đổi ở commit cuối");
  diff(c.parent && repo.commit(c.parent).tree,c.tree);
  return clean(lines.join("\n")).slice(0,6000);
}
