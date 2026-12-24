// Local working copy. The project, the cache and the disposable test folder
// are separate. Credentials and the original legacy bytes never enter a prompt.
import {closeSync, copyFileSync, existsSync, lstatSync, mkdirSync, openSync, readFileSync,
  readSync, rmdirSync, readdirSync, realpathSync, renameSync, unlinkSync, writeFileSync} from "node:fs";
import {dirname, join, relative, resolve, sep} from "node:path";
import {randomUUID} from "node:crypto";
import {digest, guard, location, pathIssue, textIssue} from "../server/files.mjs";
import {clean, secretsIn} from "./secrets.mjs";

export const bigProject = 10e9;
const excluded = /^(?:Library|Temp|DerivedDataCache|Intermediate|\.vs|\.git|\.hub)$/i;
export const diskIssue = path => pathIssue(path,true) ||
  (path.split("/").some(name=>excluded.test(name)) || /[\p{Cc}\p{Cf}]/u.test(path) || clean(path)!==path ||
    /\.(?:pfx|pem|p12|key|keystore|kdbx|jks|sqlite3?|mdf|ldf|bak)$/i.test(path) ? "Không đưa vào bản nháp" : "");
const validRoot = root => guard(lstatSync(root).isDirectory() && realpathSync(root)===resolve(root),"Cần cấp lại thư mục gốc.");
const stamp = s => [s.dev,s.ino,s.size,s.mtimeMs,s.ctimeMs].join(":");
export function inventory(root) {
  validRoot(root);
  const entries=[],withheld=[],folders=[],names=new Set();
  let bytes=0;
  function visit(base) {
    for(const item of readdirSync(join(root,base),{withFileTypes:true})){
      const path=base ? base+"/"+item.name : item.name;
      if(excluded.test(item.name) || diskIssue(path))continue;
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
export function decodeFile(data,path) {
  let encoding="utf-8",raw;
  const start=data.subarray(0,3).toString("hex");
  if(start.startsWith("fffe"))encoding="utf-16le";
  else if(start.startsWith("feff"))encoding="utf-16be";
  else if(data.includes(0))return {binary:true};
  const bom=encoding!=="utf-8" || start==="efbbbf";
  try {raw=new TextDecoder(encoding,{fatal:true}).decode(data);}
  catch{
    guard(!bom,"Không đọc được bảng mã có BOM.");
    const vi=new TextDecoder("windows-1258").decode(data);
    encoding=/[aăâeêioôơuưy][\u0300\u0301\u0303\u0309\u0323]|[đơư]/iu.test(vi)?"windows-1258":"windows-1252";
    raw=new TextDecoder(encoding).decode(data);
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
  if(file.eol && !/\r\n.*(?<!\r)\n|(?<!\r)\n.*\r\n/s.test(file.text))next=next.replace(/\r?\n/g,file.eol);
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
    rmdirSync(dirname(location(cache,path+"/x",false,true)));
  const next=new Map(),entries=[];
  let copied=0;
  for(const item of info.entries){
    const {path,size}=item,old=last.get(path);
    if(old?.path===path && old.stamp===item.stamp && old.saved && old.saved===copiedStamps.get(path)){
      entries.push(old);next.set(path,old);continue;
    }
    const src=location(root,path,false,true),dest=location(cache,path,true,true);
    const tmp=join(dirname(dest),".copy-"+randomUUID());
    try{
      if(binarySource(src,size)) {
        copyFileSync(src,tmp,1);
        item.binary=true;
      } else {
        let doc;
        try {doc=decodeFile(readFileSync(src),path);}
        catch(e){
          if(e.code)throw e;
          info.withheld.push({path,why:e.message});
          continue;
        }
        if(doc.binary){copyFileSync(src,tmp,1);item.binary=true;}
        else{
          writeFileSync(tmp,doc.text,{flag:"wx",mode:0o600});
          item.encoding=doc.encoding;
          item.masked=!!doc.secrets.length;
          item.hash=digest(doc.text);
        }
      }
      guard(stamp(lstatSync(src))===item.stamp,"Tệp vừa đổi, hãy tạo lại bản sao.");
      renameSync(tmp,dest);
      item.saved=stamp(lstatSync(dest));
      entries.push(item);next.set(path,item);copied++;
    }finally{if(existsSync(tmp))unlinkSync(tmp);}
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
      if(copy || e.code)throw e;
      withheld.push({path,why:e.message});continue;
    }
    if(masked || encoding!=="utf-8" || pathIssue(path) || size>400000)local.push(path);
    files.push({path,text});
    metadata.set(path,{masked,encoding,stamp:item.stamp});
  }
  const version=info.version ?? digest(JSON.stringify(info.entries.map(e=>[e.path,e.stamp])));
  return {files,withheld,metadata,version,folders:info.folders,disk:{bytes:info.bytes,count:info.entries.length,local:local.length}};
}
