// Local working copy. The project, the cache and the disposable test folder
// are separate. Credentials and the original legacy bytes never enter a prompt.
import {closeSync, copyFileSync, existsSync, lstatSync, mkdirSync, openSync, readFileSync,
  readSync, readdirSync, rmSync, realpathSync, renameSync, unlinkSync, writeFileSync} from "node:fs";
import {dirname, join, relative, resolve, sep} from "node:path";
import {randomUUID} from "node:crypto";
import {digest, guard, location, pathIssue, textIssue} from "../server/files.mjs";
import {clean, secretsIn} from "./secrets.mjs";
import {filled} from "./catalog-rules.mjs";

export const bigProject = 10e9;
const excluded = /^(?:DerivedDataCache|\.vs|\.git|\.hub)$/i;
export const diskIssue = path => pathIssue(path,true) ||
  (path.split("/").some(name=>excluded.test(name)) || /[\p{Cc}\p{Cf}]/u.test(path) || clean(path)!==path ||
    /\.(?:pfx|pem|p12|key|keystore|kdbx|jks|sqlite3?|mdf|ldf|bak)$/i.test(path) ? "Không đưa vào bản nháp" : "");
const validRoot = root => guard(lstatSync(root).isDirectory() && realpathSync(root)===resolve(root),"Cần cấp lại thư mục gốc.");
// Held by a program that is running: a log, an open database, a document.
export const inUse = e => ["EBUSY","EPERM","EACCES"].includes(e?.code);
// More text than an AI could ever read, a dump of a database for example. It
// goes along for the tests, as a picture does.
const tooMuch = 20e6;
export const stamp = s => [s.dev,s.ino,s.size,s.mtimeMs,s.ctimeMs].join(":");
export function inventory(root) {
  validRoot(root);
  const entries=[],withheld=[],folders=[],names=new Set();
  let bytes=0;
  function visit(base) {
    let items;
    try{items=readdirSync(join(root,base),{withFileTypes:true});}
    catch(e){
      if(!base || !inUse(e))throw e;
      withheld.push({path:base,why:"Máy không cho mở thư mục này"});
      return;
    }
    const engine=filled(items.map(x=>x.name));
    for(const item of items){
      const path=base ? base+"/"+item.name : item.name;
      if(excluded.test(item.name) || (item.isDirectory() && engine?.test(item.name)) || diskIssue(path))continue;
      const name=path.normalize("NFC").toLowerCase();
      guard(!names.has(name),"Hai tên tệp trùng nhau trên Windows.");
      names.add(name);
      const st=lstatSync(join(root,path));
      if(st.isDirectory()){folders.push(path);visit(path);}
      else if(st.isFile() && st.nlink===1){
        entries.push({path,size:st.size,stamp:stamp(st)});
        bytes+=st.size;
      } else withheld.push({path,why:"Tệp hoặc thư mục liên kết"});
    }
  }
  visit("");
  return {entries,folders,bytes,withheld};
}

const tables=new Map();
function singleByte(text,encoding) {
  if(!tables.has(encoding)){
    const decoder=new TextDecoder(encoding);
    tables.set(encoding,new Map(Array.from({length:256},(_,i)=>[decoder.decode(Uint8Array.of(i)),i])));
  }
  const table=tables.get(encoding),bytes=[];
  for(const ch of text) {
    if(table.has(ch)){bytes.push(table.get(ch));continue;}
    const decomposed=ch.normalize("NFD");
    const tone=encoding==="windows-1258" && decomposed.match(/[\u0300\u0301\u0303\u0309\u0323]/u)?.[0];
    const base=tone && decomposed.replace(tone,"").normalize("NFC");
    guard(tone && table.has(base) && table.has(tone),"Không ghi được ký tự này trong bảng mã "+encoding+".");
    bytes.push(table.get(base),table.get(tone));
  }
  return Buffer.from(bytes);
}
function bytesOf({encoding,bom},text){
  if(encoding.startsWith("windows-"))return singleByte(text,encoding);
  const data=Buffer.from((bom?"\ufeff":"")+text,encoding==="utf-8"?"utf8":"utf16le");
  return encoding==="utf-16be" ? data.swap16() : data;
}
// Passwords in the settings of a .NET program: the name in one attribute, the
// value in another or in the element below.
const telling=/pass(?:w(?:or)?d|phrase)?(?![a-z])|pwd|secret|token(?![a-z])|credential|m[ậa]t_?kh[ẩa]u|key$/i;
const rules=/length|format|strength|require|attempt|window|reset|retriev|expir|timeout|publickeytoken|url$|path$|label|hint|title|message/i;
function settings(text){
  const found=[];
  const add=(name,value,at)=>{
    if(!value.trim() || /^(?:true|false|\d{1,3})$/i.test(value) || !telling.test(name) || rules.test(name) ||
      (/key$/i.test(name) && !/(?:pass|secret|token)/i.test(name) && !(value.length>=8 && /\d/.test(value))))return;
    found.push([at,at+value.length]);
  };
  for(const m of text.matchAll(/<([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"<]*"|'[^'<]*'))*)\s*(\/?)>([^<]*)(?:<value>([^<]*)<)?/g)){
    const attributes=[...m[2].matchAll(/([\w:.-]+)\s*=\s*(["'])(.*?)\2/gs)].map(a=>({name:a[1],value:a[3],at:m.index+1+m[1].length+a.index+a[0].length-1-a[3].length}));
    const named=attributes.find(a=>/^(?:key|name|id)$/i.test(a.name))?.value;
    for(const a of attributes)add(a.name.toLowerCase()==="value" && named?named:a.name,a.value,a.at);
    if(m[3])continue;
    const below=m.index+m[0].length;
    if(m[4])add(m[1],m[4],m.index+m[0].indexOf(">"+m[4],1+m[1].length+m[2].length)+1);
    if(m[5] && named)add(named,m[5],below-1-m[5].length);
  }
  return found;
}
export function decodeFile(data,path) {
  let encoding="utf-8",raw;
  const start=data.subarray(0,3).toString("hex");
  if(start.startsWith("fffe"))encoding="utf-16le";
  else if(start.startsWith("feff"))encoding="utf-16be";
  else if(data.includes(0))return {binary:true};
  const bom=encoding!=="utf-8" || start==="efbbbf";
  if(data.length>tooMuch)return {binary:true};
  try {raw=new TextDecoder(encoding,{fatal:true}).decode(data);}
  catch{
    guard(!bom,"Không đọc được bảng mã có BOM.");
    const vi=new TextDecoder("windows-1258").decode(data);
    encoding=/[aăâeêioôơuưy][\u0300\u0301\u0303\u0309\u0323]|[đơư]/iu.test(vi)?"windows-1258":"windows-1252";
    raw=new TextDecoder(encoding).decode(data);
    // Letter and tone as one sign, the way an AI writes them, if the bytes stay the same.
    const one=raw.normalize("NFC");
    try{if(encoding==="windows-1258" && singleByte(one,encoding).equals(data))raw=one;}catch{ /* As it was. */ }
  }
  const file={encoding,bom,secrets:[],eol:raw.includes("\r\n")?"\r\n":raw.includes("\n")?"\n":""};
  guard(!raw.includes("\ufffd") && bytesOf(file,raw).equals(data),"Không thể giữ nguyên bảng mã.");
  let text=raw;
  if(/\.(?:config|xml|ini|properties|json|ya?ml|toml)$/i.test(path)){
    const ranges=secretsIn(raw);
    for(const m of raw.matchAll(/\b(?:password|pwd)\s*=\s*(?:"([^"\r\n]+)"|'([^'\r\n]+)'|((?:&(?:#\d+|#x[0-9a-f]+|[a-z]+);|[^&;"'\r\n<]|&(?!#\d+;|#x[0-9a-f]+;|[a-z]+;))+))/gi)){
      const value=m[1]??m[2]??m[3],a=m.index+m[0].lastIndexOf(value);
      ranges.push([a,a+value.length]);
    }
    if(/\.(?:config|xml)$/i.test(path))ranges.push(...settings(raw));
    const merged=[];
    for(const [a,b] of ranges.sort((x,y)=>x[0]-y[0])){
      const prev=merged.at(-1);
      if(prev && prev[1]>=a)prev[1]=Math.max(b,prev[1]);
      else merged.push([a,b]);
    }
    for(const [a,b] of merged.reverse()){
      const marker="{{H"+(file.secrets.length+1)+"}}";
      guard(!raw.includes(marker),"Không thể che giá trị riêng.");
      file.secrets.push({marker,value:raw.slice(a,b)});
      text=text.slice(0,a)+marker+text.slice(b);
    }
  }
  const issue=textIssue(text,Infinity);
  guard(!issue,issue);
  return {...file,text};
}
export function encodeFile(file,next,confirmed=false) {
  guard(!file.binary,"Tệp nhị phân.");
  if(file.eol && !(file.text.includes("\r\n") && /(?<!\r)\n/.test(file.text)))next=next.replace(/\r?\n/g,file.eol);
  const line=(s,marker)=>s.split(/\r?\n/).find(x=>x.includes(marker));
  for(const {marker} of file.secrets){
    guard(next.split(marker).length===2,"Phải giữ nguyên từng giá trị đã che.");
    guard(confirmed || line(next,marker)===line(file.text,marker),"Cần xác nhận thay đổi dòng có mật khẩu đã che.");
  }
  const values=new Map(file.secrets.map(s=>[s.marker,s.value]));
  return bytesOf(file,next.replace(/\{\{H\d+\}\}/g,m=>values.get(m)??m));
}

function binarySource(src,size){
  if(!size)return false;
  if(size>tooMuch)return true;
  const buf=Buffer.alloc(Math.min(4096,size)),fd=openSync(src,"r");
  try{readSync(fd,buf,0,buf.length,0);}finally{closeSync(fd);}
  return buf.includes(0) && ![0xfffe,0xfeff].includes(buf.length>=2?buf.readUInt16BE():0);
}
function outside(a,b){
  const rel=relative(a,b);
  return rel===".." || rel.startsWith(".."+sep) || resolve(a,rel)!==resolve(b) || /^[A-Za-z]:/.test(rel);
}
export function refreshCopy(root,cache,{threshold=bigProject,approvedBytes=0}={}){
  const info=inventory(root);
  guard(outside(root,cache)&&outside(cache,root),"Bản sao cần nằm ngoài dự án.");
  guard(info.bytes<=threshold || info.bytes<=approvedBytes,"Cần duyệt sao chép "+(info.bytes/1e9).toFixed(2)+" GB.");
  guard(realpathSync(dirname(cache))===resolve(dirname(cache)),"Cần kiểm tra chỗ lưu bản sao.");
  if(!existsSync(cache))mkdirSync(cache,{recursive:true,mode:0o700});
  validRoot(cache);
  const index=cache+".json";
  let last=new Map();
  if(existsSync(index)){
    try{last=new Map(JSON.parse(readFileSync(index,"utf8")));}
    catch(error){if(error.code)throw error;}
  }
  // Remove obsolete spellings before copying. On Windows an old spelling
  // can otherwise delete the new file. Never follow a path from the index.
  const cached=inventory(cache),wanted=new Set(info.entries.map(f=>f.path)),dirs=new Set(info.folders);
  const copiedStamps=new Map(cached.entries.map(f=>[f.path,f.stamp]));
  for(const {path} of cached.entries)if(!wanted.has(path))unlinkSync(location(cache,path,false,true));
  for(const path of cached.folders.reverse())if(!dirs.has(path))
    rmSync(dirname(location(cache,path+"/x",false,true)),{recursive:true,force:true});
  // Left behind when a copy was stopped in the middle of a file.
  for(const dir of ["",...cached.folders])if(existsSync(join(cache,dir)))for(const name of readdirSync(join(cache,dir)))
    if(/^\.copy-[a-f\d-]{36}$/.test(name))unlinkSync(join(cache,dir,name));
  const next=new Map(),entries=[];
  let copied=0;
  for(const item of info.entries){
    const {path}=item,old=last.get(path);
    if(old?.path===path && old.stamp===item.stamp && old.saved && old.saved===copiedStamps.get(path)){
      entries.push(old);next.set(path,old);continue;
    }
    const src=location(root,path,false,true),dest=location(cache,path,true,true);
    // One file that nobody may read now, or that never stands still, stays out
    // by name. It must not keep the whole project from being worked on.
    const out=why=>info.withheld.push({path,why});
    for(let again=false;;again=true){
    const tmp=join(dirname(dest),".copy-"+randomUUID());
    try{
      if(binarySource(src,item.size)) {
        copyFileSync(src,tmp,1);
        item.binary=true;
      } else {
        let doc;
        try {doc=decodeFile(readFileSync(src),path);}
        catch(e){
          if(e.code)throw e;
          out(e.message);
          break;
        }
        if(doc.binary){copyFileSync(src,tmp,1);item.binary=true;}
        else{
          writeFileSync(tmp,doc.text,{flag:"wx",mode:0o600});
          item.encoding=doc.encoding;
          item.masked=!!doc.secrets.length;
          item.hash=digest(doc.text);
        }
      }
      const now=lstatSync(src);
      if(stamp(now)!==item.stamp){
        if(again || !now.isFile() || now.nlink!==1){out("Tệp đang được ghi liên tục");break;}
        for(const k of ["binary","encoding","masked","hash"])delete item[k];
        Object.assign(item,{size:now.size,stamp:stamp(now)});
        continue;
      }
      renameSync(tmp,dest);
      item.saved=stamp(lstatSync(dest));
      entries.push(item);next.set(path,item);copied++;
      break;
    }catch(e){
      if(e.code==="ENOENT" && !existsSync(src))break;
      if(!inUse(e) || (e.path!==src && e.syscall!=="read"))throw e;
      out("Đang được chương trình khác mở");
      break;
    }finally{if(existsSync(tmp))unlinkSync(tmp);}
    }
  }
  for(const path of copiedStamps.keys())if(wanted.has(path) && !next.has(path)){
    const dest=location(cache,path,false,true);
    if(existsSync(dest))unlinkSync(dest);
  }
  const tmp=index+"-"+randomUUID();
  writeFileSync(tmp,JSON.stringify([...next]),{flag:"wx",mode:0o600});
  renameSync(tmp,index);
  return {...info,entries,copied,version:digest(JSON.stringify(info.entries.map(e=>[e.path,e.stamp])))};
}

// The approved scope still controls the writer. Files outside it may be
// inputs to the fixed tests, never extra paths for a tool call.
export function view(root,cache,copy) {
  const info=copy || inventory(root),files=[],withheld=info.withheld.slice(),metadata=new Map();
  const local=[];
  for(const item of info.entries){
    const {path,size}=item;
    const file=location(copy?cache:root,path,false,true);
    let text,masked=item.masked,encoding=item.encoding;
    try{
      if(item.binary || (!copy && binarySource(file,size))){
        metadata.set(path,{binary:true,size,stamp:item.stamp});
        local.push(path);continue;
      }
      if(copy){
        text=readFileSync(file,"utf8");
        guard(digest(text)===item.hash,"Bản sao đã đổi.");
      }else{
        const doc=decodeFile(readFileSync(file),path);
        if(doc.binary){metadata.set(path,{binary:true,size,stamp:item.stamp});continue;}
        text=doc.text;masked=!!doc.secrets.length;encoding=doc.encoding;
      }
    }catch(e){
      if(copy || (e.code && !inUse(e)))throw e;
      withheld.push({path,why:e.code?"Đang được chương trình khác mở":e.message});continue;
    }
    if(masked || encoding!=="utf-8" || pathIssue(path) || size>400000)local.push(path);
    files.push({path,text});
    metadata.set(path,{masked,encoding,stamp:item.stamp});
  }
  const version=info.version ?? digest(JSON.stringify(info.entries.map(e=>[e.path,e.stamp])));
  return {files,withheld,metadata,version,folders:info.folders,disk:{bytes:info.bytes,count:info.entries.length,local:local.length}};
}
