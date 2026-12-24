import { parentPort,workerData } from "node:worker_threads";
import { DatabaseSync } from "node:sqlite";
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

async function room({files,withheld,version,bytes,read}) {
  // Keep legacy JSON edits on their original snapshot. No main-thread rescans.
  const legacy=scan(folder).files;
  const named=new Set(legacy.map(x=>x.path));
  let attached=extraContext({files,read},question,named);
  const docs=files.filter(f=>f.document && question.toLowerCase().includes(f.path.split("/").at(-1).toLowerCase()));
  for (const {path} of docs.slice(0,10)) {
    if (attached.length>22000) break;
    const bytes=readChecked(folder,path,regular(folder,path));
    const result=await convert(path,bytes);
    if (result.image) throw Error(visionLocked);
    const room=23000-attached.length;
    attached+="\nDữ liệu trích từ "+JSON.stringify(path)+"\n"+result.text.slice(0,room)+
      (result.text.length>room ? "\nChưa gửi hết tài liệu." : "");
  }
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
  return {version,files:legacy,withheld:withheld.slice(0,100),map:quote(map),attached,partial};
}
try {
  const answer=offset ? pages() : await catalog(folder,db,secret,question!==undefined ? room : pages);
  parentPort.postMessage({answer});
} catch(e) {
  parentPort.postMessage({error:offset ? "Danh sách đã đổi. Mở lại trang đầu." : e.code ? "Không lập được danh mục. Kiểm tra quyền đọc và dung lượng." : e.message});
}
