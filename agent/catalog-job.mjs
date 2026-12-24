import { parentPort,workerData } from "node:worker_threads";
import { DatabaseSync } from "node:sqlite";
import { selectedExcerpts } from "./project-reader.mjs";
import { diskIssue } from "./disk-project.mjs";
import { scan } from "../server/files.mjs";
import { projectMap,short,quote } from "../server/brief.mjs";
import { seal,open } from "./log.mjs";
import { convert,visionLocked } from "./document.mjs";
import { catalog,extraContext,regular,readChecked } from "./catalog.mjs";

const {folder,db,key,known,question,offset}=workerData;
const secret=Buffer.from(key);
function pages(index) {
  const store=new DatabaseSync(db,{readOnly:!index});
  const label=id=>({id,kind:"local-page-v1"});
  try {
    if (index) {
      const {files,withheld}=index;
      const present=new Set([...known].map(p=>p.normalize("NFC").toUpperCase()));
      const own=files.map(f=>f.path).filter(p=>!present.has(p.normalize("NFC").toUpperCase()));
      const counts={count:files.length,localCount:own.length,heldCount:withheld.length};
      store.exec("BEGIN IMMEDIATE; CREATE TABLE IF NOT EXISTS pages(id INTEGER PRIMARY KEY,body TEXT); DELETE FROM pages");
      const save=store.prepare("INSERT INTO pages VALUES(?,?)");
      for(let i=0;i<Math.max(1,own.length+withheld.length);i+=30) {
        const local=own.slice(Math.max(0,i-withheld.length),Math.max(0,i+30-withheld.length));
        save.run(i,seal(secret,label(i),{...counts,withheld:withheld.slice(i,i+30),local}));
      }
      store.exec("COMMIT");
    }
    const row=store.prepare("SELECT body FROM pages WHERE id=?").get(offset);
    if (!row) throw Error("Danh sách đã đổi. Mở lại trang đầu.");
    return open(secret,{...label(offset),blob:row.body});
  } finally { store.close(); }
}

function room({files,withheld,version,bytes,read}) {
  // Keep legacy JSON edits on their original snapshot. No main-thread rescans.
  const legacy=scan(folder).files;
  const named=new Set(legacy.map(x=>x.path));
  let exact="";
  try{exact=extraContext({files,read},question,named);}catch{exact="Một số tệp vừa đổi. Hãy kiểm tra lại danh mục.";}
  const related=selectedExcerpts({files,read,catalog:true},question);
  const attached=[exact,related.length+exact.length<23000?related:related?"Còn đoạn chưa gửi do giới hạn độ dài.":""].filter(Boolean).join("\n");
  const asked=question.normalize("NFC").toLowerCase();
  const documents=files.filter(f=>f.document && asked.includes(f.path.split("/").at(-1).normalize("NFC").toLowerCase()));
  const folders=Map.groupBy(files,f=>f.path.split("/").slice(0,-1).slice(0,3).join("/")||"gốc");
  const names=files.length>80 ? [...folders].map(([p,a])=>p+" ("+a.length+")") : files.map(f=>f.path);
  const tree=short(names.join(", "),1700);
  const details=projectMap(legacy,[],true);
  const left=withheld.slice(0,100).map(x=>x.path+" ("+x.why+")").join(", ");
  const partial=files.length!==legacy.length || files.some(f=>!named.has(f.path));
  const map="Danh mục trên máy có "+files.length+" tệp, "+Math.ceil(bytes/1024)+" KB. "+tree+
    (partial ? ". Chỉ một phần có trong thư mục làm việc. Nếu thiếu hãy nói rõ." : "")+
    (left ? "\nGiữ lại "+withheld.length+" mục. "+short(left,850) : "")+
    (details ? "\n"+short(details,650) : "");
  // Preserve the old snapshot for JSON edits. The local read-only room also
  // sees supported source files omitted by the sync size or extension filter.
  const more=[];
  let budget=32e6;
  for(const f of files)if(!f.document && !named.has(f.path) && !diskIssue(f.path) && f.size<=budget){
    const text=read(f.path);
    budget-=Buffer.byteLength(text);
    more.push({path:f.path,text});
  }
  return {version,more,files:legacy,withheld:withheld.slice(0,100),map:quote(map),attached,partial,documents};
}
try {
  const answer=offset ? pages() : await catalog(folder,db,secret,question!==undefined ? room : pages);
  if (answer.documents?.length) {
    const lines=[], docs=answer.documents;
    delete answer.documents;
    let space=24000-answer.attached.length;
    const part=Math.max(1,Number(/\bphần\s+(\d{1,6})/iu.exec(question.normalize("NFC"))?.[1] || 1));
    for (const {path} of docs.slice(0,10)) {
      const label=JSON.stringify(short(path,200));
      if (space<500) {lines.push(label+" chưa gửi vì hết chỗ.");continue;}
      try {
        const bytes=readChecked(folder,path,regular(folder,path));
        const result=await convert(path,bytes);
        if (result.image) {lines.push(label+" "+visionLocked);continue;}
        const start=(part-1)*20000;
        const excerpt=result.text.slice(start,start+Math.min(space,20000));
        const more=start+excerpt.length<result.text.length;
        lines.push("Dữ liệu trích từ "+label+" phần "+part+"\n"+(excerpt || "Phần này không có nội dung.")+
          (more ? "\nChưa gửi hết. Hỏi riêng tệp này và ghi phần "+(excerpt.length===20000?part+1:part)+"." : ""));
        space-=excerpt.length;
      } catch(e) {
        lines.push(label+" "+(e.code ? "Tệp đang bị khóa hoặc đã đổi." : e.message));
      }
    }
    if (docs.length>10) lines.push("Chưa gửi "+(docs.length-10)+" tệp. Hỏi tối đa 10 tệp một lần.");
    answer.attached+='\n'+lines.join("\n");
  }
  delete answer.documents;
  parentPort.postMessage({answer});
} catch(e) {
  parentPort.postMessage({error:offset ? "Danh sách đã đổi. Mở lại trang đầu." : e.code ? "Không lập được danh mục. Kiểm tra quyền đọc và dung lượng." : e.message});
}
