// The host fetches only a frozen list from a reviewed manifest, never
// instructions, URLs or configuration supplied in a tool call. The package
// managers run without a network or access to the host's package caches.
import {createHash} from "node:crypto";
import {mkdirSync,writeFileSync,copyFileSync} from "node:fs";
import {join} from "node:path";
import {guard,digest} from "../server/files.mjs";
import {clean} from "./secrets.mjs";
const json=text=>{try{return JSON.parse(text);}catch{return {};}};
const version=/^\d+(?:\.\d+){1,3}(?:-[A-Za-z0-9.-]+)?$/;
const label=/^(?:@[A-Za-z0-9_-]+\/)?[A-Za-z0-9][A-Za-z0-9_.-]{0,109}$/;
const match=(a,b)=>!a || Array.isArray(a) && a.includes(b);
export function packageList(files,family){
  const get=path=>files.find(f=>f.path===path)?.text || "";
  const packages=[], seen=new Set();
  function add(name,v,opts={}){
    guard(typeof name==="string" && typeof v==="string" && label.test(name) && version.test(v) && !name.includes("..") &&
      clean(name)===name && (family==="node" || !name.includes("/")),"Cần tên và phiên bản gói cố định.");
    const key=name.toLowerCase()+"@"+v.toLowerCase();
    if(family!=="node" && seen.has(key))return;
    seen.add(key);
    packages.push({name,version:v,...opts});
    guard(packages.length<=512,"Quá 512 gói cho một lượt tải.");
  }
  if(family==="node"){
    const lock=json(get("package-lock.json"));
    for(const [path,p] of Object.entries(lock?.packages || {})){
      if(!path || !match(p?.os,"linux") || !match(p?.cpu,"x64"))continue;
      const name=p?.name ?? path.split("node_modules/").at(-1);
      guard(typeof p?.integrity==="string" && /^sha512-[A-Za-z0-9+/]+=*$/.test(p.integrity) && !p.link,"Cần tệp khóa npm có mã kiểm tra.");
      add(name,p.version,{path,integrity:p.integrity});
    }
  }else if(family==="python"){
    for(const line of get("requirements.txt").split(/\r?\n/)){
      const spec=line.split("#")[0].trim();
      if(!spec)continue;
      const parts=spec.split("==");
      guard(parts.length===2,"Cần cố định phiên bản các gói Python.");
      add(...parts);
    }
  }else if(family==="dotnet"){
    for(const deps of Object.values(json(get("packages.lock.json"))?.dependencies || {}))
      for(const [name,p] of Object.entries(deps))if(p?.type!=="Project")add(name,p.resolved);
  }
  return packages;
}
export function commandCard(files){
  const families=[];
  for(const [name,test] of Object.entries({node:/\.(?:[cm]?[jt]sx?|html?|json)$/i,python:/\.py$/i,dotnet:/\.(?:csproj|vbproj|sln|cs|vb)$/i})){
    if(!files.some(f=>test.test(f.path)))continue;
    let items=[],problem="";
    try{items=packageList(files,name);}catch{problem="Chưa thể tải gói từ tệp khóa này.";}
    families.push({name,problem,packages:items.map(p=>p.name+"@"+p.version)});
  }
  return {families,hash:digest(JSON.stringify(files.filter(f=>["package.json","package-lock.json","requirements.txt","packages.lock.json"].includes(f.path)).map(f=>[f.path,f.text])))};
}
async function download(url,signal,budget){
  const u=new URL(url);
  guard(["registry.npmjs.org","pypi.org","files.pythonhosted.org","api.nuget.org"].includes(u.hostname) &&
    u.protocol==="https:" && !u.port && !u.username && !u.password && !u.search && !u.hash,"Chỉ dùng nguồn tải gói đã duyệt.");
  const response=await fetch(u,{signal:AbortSignal.any([signal,AbortSignal.timeout(60000)]),redirect:"error",credentials:"omit"});
  guard(response.ok,"Nguồn tải gói trả mã "+response.status+".");
  const parts=[];
  let bytes=0;
  for await(const part of response.body){
    bytes+=part.length; budget.left-=part.length;
    guard(bytes<=120e6 && budget.left>=0,"Vượt dung lượng tải gói.");
    parts.push(part);
  }
  return Buffer.concat(parts);
}
async function artifact(family,p,i,signal,budget){
  const {name,version:v}=p;
  let url,file,hash,algo,format;
  if(family==="node"){
    file=i+".tgz";
    url="https://registry.npmjs.org/"+name+"/-/"+name.split("/").at(-1)+"-"+v+".tgz";
    hash=p.integrity.slice(7);algo="sha512";format="base64";
  }else if(family==="python"){
    const info=JSON.parse((await download("https://pypi.org/pypi/"+name+"/"+v+"/json",signal,budget)).toString());
    const wheel=info.urls.find(f=>/^[a-z0-9_.+-]+-py(?:2\.)?py?3-none-any\.whl$/i.test(f.filename)||/^[a-z0-9_.+-]+-py3-none-any\.whl$/i.test(f.filename));
    guard(wheel && new URL(wheel.url).hostname==="files.pythonhosted.org","Chỉ hỗ trợ wheel Python thuần.");
    url=wheel.url;file=wheel.filename;hash=wheel.digests.sha256;algo="sha256";format="hex";
  }else{
    file=(name+"."+v+".nupkg").toLowerCase();
    url="https://api.nuget.org/v3-flatcontainer/"+name.toLowerCase()+"/"+v.toLowerCase()+"/"+file;
  }
  const data=await download(url,signal,budget);
  if(algo)guard(createHash(algo).update(data).digest(format)===hash,"Gói tải về không khớp.");
  return {file,data};
}
export async function acquire(folder,files,family,signal){
  const items=packageList(files,family),budget={left:500e6};
  let index=0;
  mkdirSync(folder,{mode:0o700});
  const stop=new AbortController(), combined=AbortSignal.any([signal,stop.signal]);
  const tasks=Array.from({length:5},async()=>{
    while(index<items.length){
      const i=index++,p=items[i];
      const {file,data}=await artifact(family,p,i,combined,budget);
      writeFileSync(join(folder,file),data,{mode:0o600});
      p.file=file;
    }
  });
  try{await Promise.all(tasks);}
  catch(e){
    stop.abort();
    await Promise.allSettled(tasks);
    throw e;
  }
  return {folder,items};
}
export function installCommand(root,files,family,cache,args,product=false){
  if(!cache?.items.length)return args;
  const dir=join(root,".approved-packages");
  mkdirSync(dir);
  for(const p of cache.items)copyFileSync(join(cache.folder,p.file),join(dir,p.file));
  let install;
  if(family==="node"){
    const lock=json(files.find(f=>f.path==="package-lock.json").text);
    for(const p of cache.items)lock.packages[p.path].resolved="file:/work/.approved-packages/"+p.file;
    writeFileSync(join(root,"package-lock.json"),JSON.stringify(lock));
    install="npm ci --offline --ignore-scripts --no-audit --no-fund";
  }else if(family==="python"){
    install="python -m pip install --no-index --no-deps --target /work/.approved-packages/lib .approved-packages/*.whl && export PYTHONPATH=/work/.approved-packages/lib PATH=/work/.approved-packages/lib/bin:$PATH";
  }else{
    install="export RestoreSources=/work/.approved-packages RestoreLockedMode=true NuGetAudit=false; dotnet restore --locked-mode --source /work/.approved-packages -p:NuGetAudit=false";
  }
  return ["/bin/sh","-ec",(product?"{ "+install+"; } >&2":install)+'; exec "$@"',"hub",...args];
}
