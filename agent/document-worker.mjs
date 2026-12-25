import { parentPort,workerData } from "node:worker_threads";
import { crc32,inflateSync } from "node:zlib";
import { promisify } from "node:util";
import { textIssue } from "../server/files.mjs";

const {ext,store}=workerData, b=Buffer.from(workerData.bytes);
// A document for the shared memory (document-text.mjs) may be large. A file that is
// sent along with a message, or handed over, keeps the narrow limits.
const entry=store?60000000:12000000,whole=store?160000000:48000000;
const unsupportedPdf="Hub chưa đọc được loại PDF này, hãy lưu thành DOCX hoặc dán chữ";
const broken="Tệp hỏng, sai đuôi hoặc có cấu trúc chưa hỗ trợ.";
const huge="Tệp mở ra quá lớn.";
const locked="Không mở tài liệu có mật khẩu.";
const macro="Không mở tài liệu có mã thực thi hoặc tệp nhúng.";
const check=(ok,reason=broken)=>{if(!ok) throw Error(reason);};
const decode=x=>new TextDecoder("utf-8",{fatal:true}).decode(x);
const safe=s=>{check(s.length<=8000000,huge);check(!s.includes("\uFFFD"));check(Buffer.byteLength(s)<=24000000,huge);check(!textIssue(s,24000000),"Tệp có thể chứa khóa hoặc mật khẩu.");return s;};
function image() {
  let w,h;
  const tag=(at,n)=>b.toString("latin1",at,at+n);
  if(ext===".png"){
    check(b.subarray(0,8).toString("hex")==="89504e470d0a1a0a" && b.readUInt32BE(8)===13 && tag(12,4)==="IHDR");
    w=b.readUInt32BE(16); h=b.readUInt32BE(20);
    let data=false,end=false;
    for(let p=8;p<b.length;) {
      const n=b.readUInt32BE(p),name=tag(p+4,4),next=p+n+12;
      check(next<=b.length && crc32(b.subarray(p+4,next-4))===b.readUInt32BE(next-4));
      data ||= name==="IDAT" && n>0;
      if(name==="IEND") {end=next===b.length && n===0;break;}
      p=next;
    }
    check(data && end);
  } else if(ext===".gif"){
    check(/^GIF8[79]a$/.test(tag(0,6)) && b.length>=30 && b.at(-1)===59 && b.includes(44,13));
    w=b.readUInt16LE(6); h=b.readUInt16LE(8);
    let p=13+(b[10]&128?6<<(b[10]&7):0), count=0;
    while(p<b.length-1) {
      const marker=b[p++];
      if (marker===44) {
        check(p+10<b.length && b.readUInt16LE(p+4)>0 && b.readUInt16LE(p+6)>0);
        const flags=b[p+8];p+=9+(flags&128?6<<(flags&7):0);
        check(b[p]>=2 && b[p]<=8 && b[p+1]>0);p++;count++;
      } else { check(marker===33);p++; }
      while(p<b.length && b[p]) p+=1+b[p];
      check(p<b.length && !b[p]);p++;
    }
    check(p===b.length-1 && count>0);
  } else if(ext===".webp"){
    check(tag(0,4)==="RIFF" && tag(8,4)==="WEBP" && b.readUInt32LE(4)+8===b.length && b.readUInt32LE(16)+20<=b.length);
    if(tag(12,4)==="VP8X") {w=b.readUIntLE(24,3)+1;h=b.readUIntLE(27,3)+1;check(b.readUInt32LE(16)===10);
      let frame=false;
      for(let p=30;p<b.length;){
        const n=b.readUInt32LE(p+4);
        check(n>0 && p+n+8<=b.length);
        frame ||= n>5 && ["VP8L","VP8 ","ANMF"].includes(tag(p,4));
        p+=8+n+(n%2);
      }
      check(frame);}
    else if(tag(12,4)==="VP8L") {check(b[20]===47);const n=b.readUInt32LE(21);w=1+(n&16383);h=1+((n>>>14)&16383);}
    else {check(tag(12,4)==="VP8 " && b.readUIntBE(23,3)===0x9d012a);w=b.readUInt16LE(26)&16383;h=b.readUInt16LE(28)&16383;}
  } else {
    check(b.readUInt16BE()===0xffd8 && b.readUInt16BE(b.length-2)===0xffd9 && b.includes(Buffer.from([255,218])));
    for(let p=2;p<b.length;) {
      while(b[p]===255 && b[p+1]===255) p++;
      check(b[p]===255);
      const kind=b[p+1],n=b.readUInt16BE(p+2);
      check(n>=2 && p+2+n<=b.length);
      if([192,193,194].includes(kind)) {check(n>=11);h=b.readUInt16BE(p+5);w=b.readUInt16BE(p+7);break;}
      p+=2+n;
    }
  }
  check(w && h && w*h<=24000000 && Math.max(w,h)<=12000,"Kích thước ảnh không hợp lệ hoặc quá lớn.");
  return {image:true,format:ext.slice(1),width:w,height:h};
}
const unescapeXml=s=>s.replace(/&(lt|gt|quot|amp|apos|#x[\da-f]+|#\d+);/gi,(_,x)=>
  x[0]==="#" ? String.fromCodePoint(x[1].toLowerCase()==="x"?parseInt(x.slice(2),16):+x.slice(1)) :
    ({lt:"<",gt:">",quot:'"',amp:"&",apos:"'"})[x.toLowerCase()]);
const attr=(s,n)=>unescapeXml(new RegExp('(?:^|\\s)'+n+'\\s*=\\s*["\\x27]([^"\\x27]*)["\\x27]').exec(s)?.[1]||"");
const strip=s=>unescapeXml(s.replace(/<[^>]+>/g,""));
async function unzip() {
  check(b.readUInt32BE()!==0xd0cf11e0,locked);
  check(b.readUInt32LE()===0x04034b50);
  const zip=await import("yauzl");
  const dir=await promisify(zip.fromBuffer)(b,{lazyEntries:true,strictFileNames:true,validateEntrySizes:true});
  const xml=new Map(),all=new Set();
  let size=0;
  try {
    check(dir.entryCount<3000,huge);
    const entries=[];
    await new Promise((resolve,reject)=>{
      dir.once("error",reject);dir.once("end",resolve);
      dir.on("entry",e=>{entries.push(e);dir.readEntry();});
      dir.readEntry();
    });
    for(const e of entries) {
      const p=e.fileName;
      if(workerData.product){
        check(!/(?:^|\/)(?:embeddings|activeX|printerSettings)\//i.test(p),macro);
        check(!textIssue(p) && !/[\x00-\x1f:]/.test(p) && !(e.externalFileAttributes>>>28===10));
        if(p.endsWith("/")){check(e.uncompressedSize===0);continue;}
        check(ext===".zip"?/^[\p{L}\d_ .-]+\.(?:txt|md|csv|json)$/iu.test(p):/\.(xml|rels)$/i.test(p));
      }
      check(!all.has(p.toLowerCase()));all.add(p.toLowerCase());
      check(!e.isEncrypted(),locked);
      check(!/vbaProject/i.test(p),macro);
      if(store && !/\.(?:xml|rels)$/i.test(p))continue;
      size+=e.uncompressedSize;
      check(size<=whole && e.uncompressedSize<=Math.max(1000000,e.compressedSize*200),huge);
      // Never unpack chart workbooks or interpret printer data and embedded controls.
      if(/\/(?:embeddings|activeX|printerSettings)\//i.test(p) || ext!==".zip" && !/\.(?:xml|rels)$/i.test(p)) continue;
      check(e.uncompressedSize<=entry,huge);
      const stream=await promisify(dir.openReadStream.bind(dir))(e),chunks=[];
      let n=0;
      for await(const c of stream) {n+=c.length;check(n<=e.uncompressedSize,huge);chunks.push(c);}
      const buf=Buffer.concat(chunks);
      check(crc32(buf)===e.crc32);
      const text=decode(buf);
      check(!/<!DOCTYPE|<!ENTITY|vbaProject/i.test(text),macro);
      if(workerData.product){
        check(!textIssue(text,12000000));
        if(ext!==".zip")check(!/&#|<w:fldSimple|\b(?:RTD|FILTERXML|IMPORTXML|DDE|CALL|EXEC)\s*\(/i.test(text),macro);
        check(!/TargetMode\s*=\s*["\x27]External|DDEAUTO|WEBSERVICE\s*\(|HYPERLINK\s*\(|<w:instrText\b|<externalLink\b|<oleObject\b/i.test(text),macro);
      }
      xml.set(p,text);
    }
  } finally {dir.close();}
  return xml;
}
async function office() {
  const xml=await unzip();
  if(ext===".zip"){check(xml.size);return [...xml.keys()].join("\n");}
  const types=xml.get("[Content_Types].xml");
  check(types);
  if(ext===".docx") {
    const doc=xml.get("word/document.xml");
    check(doc && types.includes("/word/document.xml") && /<w:document\b/.test(doc));
    return doc.replace(/<w:tab\b[^>]*>/g,"\t").replace(/<\/w:p>/g,"\n")
      .split(/<w:(?:lastRenderedPageBreak\b[^>]*|br\b[^>]*type="page"[^>]*)>/)
      .map((page,i)=>"Trang "+(i+1)+" (theo dấu ngắt trang)\n"+strip(page).trim()).join("\n");
  }
  if(ext===".pptx") {
    const slides=[...xml.keys()].filter(p=>/^ppt\/slides\/slide\d+\.xml$/.test(p)).sort((a,b)=>a.localeCompare(b,"en",{numeric:true}));
    check(slides.length && types.includes("/ppt/presentation.xml") && xml.has("ppt/presentation.xml"));
    const order=[...xml.get("ppt/presentation.xml").matchAll(/<p:sldId\b[^>]*>/g)];
    if(order.length){
      const rel=xml.get("ppt/_rels/presentation.xml.rels")||"";
      const refs=new Map([...rel.matchAll(/<Relationship\b[^>]*>/g)].map(([s])=>[attr(s,"Id"),attr(s,"Target")]));
      const ordered=order.map(([s])=>(refs.get(attr(s,"r:id"))||"").replace(/^\.\//,"").replace(/^(?:\/ppt\/)?/,"ppt/"));
      check(ordered.every(p=>slides.includes(p)));
      slides.splice(0,slides.length,...ordered);
    }
    return slides.map((p,i)=>"Trang "+(i+1)+"\n"+strip(xml.get(p).replace(/<\/a:p>/g,"\n")).trim()).join("\n");
  }
  const book=xml.get("xl/workbook.xml"),rels=xml.get("xl/_rels/workbook.xml.rels");
  check(book && rels && types.includes("/xl/workbook.xml"));
  const refs=new Map([...rels.matchAll(/<Relationship\b[^>]*>/g)].map(([s])=>[attr(s,"Id"),attr(s,"Target")]));
  const strings=[...(xml.get("xl/sharedStrings.xml")||"").matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/g)].map(m=>strip(m[1]));
  const sheets=[...book.matchAll(/<sheet\b[^>]*>/g)];
  check(sheets.length);
  const lines=[];
  let chars=0;
  for(const [sheet] of sheets) {
    const target=refs.get(attr(sheet,"r:id"))?.replace(/^\.\//,"");
    check(target && /^(?:\/xl\/)?worksheets\/[^/]+\.xml$/.test(target));
    const page=xml.get(target.startsWith("/")?target.slice(1):"xl/"+target);
    check(page && attr(sheet,"name"));
    lines.push("Trang tính "+attr(sheet,"name"));
    for(const [,attrs,cell] of page.matchAll(/<c\b([^>]*?)(?<!\/)>([\s\S]*?)<\/c>/g)){
      const val=strip(/<v>([\s\S]*?)<\/v>/.exec(cell)?.[1] ?? cell);
      const text=val && attr(attrs,"t")==="s" ? strings[Number(val)] : val;
      check(typeof text==="string");
      chars+=text.length;check(chars<=8000000 && lines.length<300000,huge);
      lines.push(attr(attrs,"r")+" "+text);
    }
  }
  return lines.join("\n");
}
// Conservative subset. No scripts, attachments, network, OCR or font guessing.
function pdf() {
  const raw=b.toString("latin1");
  check(raw.startsWith("%PDF-") && /%%EOF\s*$/.test(raw));
  const names=raw.replace(/#([\da-f]{2})/gi,(_,n)=>String.fromCharCode(parseInt(n,16)));
  check(!/\/Encrypt\b/.test(names),locked);
  const privateData="Tệp có thể chứa khóa hoặc mật khẩu.";
  if(workerData.product){
    check(!/\/(?:URI|Annot|Annots|Action)\b/.test(names),macro);
    // Never subtract guessed stream ranges from the original. Scan both
    // representations, then additionally inspect every decoded stream before
    // the page reader indexes generation-zero objects by their number.
    const checkPrivate=text=>check(!textIssue(text.replaceAll("\0",""),Infinity),privateData);
    checkPrivate(raw);
    if(raw!==names)checkPrivate(names);
    let inspected=0,streams=0;
    for(const [,obj] of raw.matchAll(/(?:^|\s)\d+\s+\d+\s+obj\b([\s\S]*?)\bendobj\b/g)){
      const body=/>>\s*stream\r?\n([\s\S]*?)\r?\nendstream\s*$/.exec(obj);
      if(!body)continue;
      streams++;
      const dict=obj.slice(0,body.index).replace(/#([\da-f]{2})/gi,(_,n)=>String.fromCharCode(parseInt(n,16)));
      // Delivery supports plain text streams only. Accept no embedded
      // image codec, predictor, indirect filter or nested stream dictionary.
      check(/^\s*<<\s*(?:(?:\/Length\s+\d+|\/Filter\s*(?:\/FlateDecode|\[\s*\/FlateDecode\s*\]))\s*)*$/.test(dict) &&
        (dict.match(/\/Filter\b/g)||[]).length<=1 && (dict.match(/\/Length\b/g)||[]).length<=1,unsupportedPdf);
      if(!/\/Filter\b/.test(dict))continue;
      const data=Buffer.from(body[1],"latin1");
      let decoded;
      try{decoded=inflateSync(data,{maxOutputLength:8000000});}
      catch(e){throw Error(e.code==="ERR_BUFFER_TOO_LARGE"?huge:broken);}
      check((inspected+=decoded.length)<=32000000,huge);
      checkPrivate(decoded.toString("latin1"));
    }
    check(streams===(raw.match(/\bstream\b/g)||[]).length &&
      streams===(raw.match(/\bendstream\b/g)||[]).length,unsupportedPdf);
  }
  check(!/\/(?:JavaScript|JS|Launch|EmbeddedFiles?|OpenAction|RichMedia|AA|XFA|Filespec|EF|FileAttachment|SubmitForm|GoToR|GoToE)\b/.test(names),macro);
  // The simple reader cannot map glyph ids or unpack compressed object tables.
  // Reject the format before showing partial or misleading text.
  check(!/\/(?:ObjStm|ToUnicode)\b/.test(names),unsupportedPdf);
  const objects=new Map([...raw.matchAll(/(?:^|\n)(\d+)\s+0\s+obj\b([\s\S]*?)endobj/g)].map(m=>[m[1],m[2]]));
  for (const obj of objects.values()) {
    const dict=obj.split(/\bstream\b/,1)[0].replace(/#([\da-f]{2})/gi,(_,n)=>String.fromCharCode(parseInt(n,16)));
    if(/\/Subtype\s*\/Image\b/.test(dict)) continue;
    if(/\/Filter\b/.test(dict)) check(/\/Filter\s*(?:\/FlateDecode\b|\[\s*\/FlateDecode\s*\])/.test(dict));
  }
  const pages=[];
  const seen=new Set();
  function collect(id){
    const obj=objects.get(id);
    check(obj && !seen.has(id));seen.add(id);
    if (/\/Type\s*\/Page\b/.test(obj)) {pages.push(obj);return;}
    const kids=/\/Kids\s*\[([^\]]+)\]/.exec(obj)?.[1];check(kids);
    for(const [,id] of kids.matchAll(/(\d+)\s+0\s+R/g)) collect(id);
  }
  const tree=[...objects].find(([,v])=>/\/Type\s*\/Pages\b/.test(v) && !/\/Parent\b/.test(v));
  if(tree) collect(tree[0]);
  else pages.push(...[...objects.values()].filter(v=>/\/Type\s*\/Page\b/.test(v)));
  check(pages.length && pages.length<=2000);
  let bytes=0;
  return pages.map((page,i)=>{
    const ref=/\/Contents\s*(\[[^\]]+\]|\d+\s+0\s+R)/.exec(page)?.[1];
    if (!ref) return "Trang "+(i+1)+" (không có lớp chữ)";
    const lines=[];
    for(const [,id] of ref.matchAll(/(\d+)\s+0\s+R/g)){
      const obj=objects.get(id);
      check(obj);
      const dict=obj.split(/\bstream\b/,1)[0].replace(/#([\da-f]{2})/gi,(_,n)=>String.fromCharCode(parseInt(n,16)));
      if(workerData.product)check(!/\/Subtype\s*\/Image\b/.test(dict),unsupportedPdf);
      check(!dict.includes("/Filter") || /\/Filter\s*(?:\/FlateDecode\b|\[\s*\/FlateDecode\s*\])/.test(dict));
      const stream=/\bstream\r?\n([\s\S]*?)\r?\nendstream/.exec(obj);
      check(stream);
      const data=Buffer.from(stream[1],"latin1");
      const block=dict.includes("/FlateDecode")?inflateSync(data,{maxOutputLength:8000000}):data;
      bytes+=block.length;check(bytes<=32000000,huge);
      for(const match of block.toString("latin1").matchAll(/\bBT\b([\s\S]*?)\bET\b/g)){
        for(const [,hex] of match[1].matchAll(/<([\da-fA-F]+)>/g)){
          check(/^FEFF/i.test(hex) && hex.length%4===0);
          lines.push(new TextDecoder("utf-16be",{fatal:true}).decode(Buffer.from(hex,"hex")));
        }
        for(const [,s] of match[1].matchAll(/\(((?:\\.|[^\\()])*)\)/g))
          lines.push(s.replace(/\\([\\()])/g,"$1"));
      }
    }
    if (!lines.join("").trim()) return "Trang "+(i+1)+" (không có lớp chữ)";
    return "Trang "+(i+1)+"\n"+lines.join(" ");
  }).join("\n");
}
// Its words, with what could hide or break them taken care of by documents.mjs.
async function stored() {
  const {pdfText,officeText,fileText}=await import("./document-text.mjs");
  if(ext===".pdf")check(b.subarray(0,1024).includes("%PDF-"));
  const v=ext===".pdf"?await pdfText(new Uint8Array(b)):/^\.(?:docx|pptx|xlsx)$/.test(ext)?officeText(ext,await unzip()):fileText(b);
  return {...v,text:v.text.normalize("NFC").toWellFormed().replace(/\r\n?/g,"\n").replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\uFEFF]/g,"").trim()};
}
try {
  if (store) parentPort.postMessage(await stored());
  else if (/\.(?:png|jpe?g|gif|webp)$/.test(ext)) parentPort.postMessage(image());
  else {
    const text=ext===".pdf"?pdf():ext===".csv"?"Trang tính CSV\n"+decode(b):await office();
    check(!/[\x00-\x08\x0e-\x1f]/.test(text));
    parentPort.postMessage({text:safe(text)});
  }
} catch(e) {
  parentPort.postMessage({error:[macro,broken,locked,huge,unsupportedPdf].includes(e.message)||store&&/^(?:PDF|Tệp chữ|long$)/.test(e.message)||/^(Kích thước ảnh|PDF không|Tệp có thể)/.test(e.message)?e.message:broken});
}
