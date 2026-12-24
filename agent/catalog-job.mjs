import { parentPort,workerData } from "node:worker_threads";
import { scan } from "../server/files.mjs";
import { catalog,extraContext } from "./catalog.mjs";

const {folder,db,key,known,question,offset}=workerData;
try {
  const answer=catalog(folder,db,Buffer.from(key),index=> {
    const {files,withheld,version}=index;
    if (question!==undefined) {
      // Only legacy JSON edits use the sync view. The map, read tools and
      // excerpts are independent of those limits.
      const legacy=scan(folder).files;
      const named=new Set(legacy.map(x=>x.path));
      const attached=extraContext(index,question,named);
      const names=files.slice(0,100).map(f=>f.path).join(", ").slice(0,2000);
      const map="Danh mục trên máy có "+files.length+" tệp. "+names+
        (files.length>legacy.length ? ". Chỉ một phần có trong thư mục làm việc. Nếu thiếu hãy nói rõ." : "")+
        (withheld.length ? " Đã giữ lại "+withheld.length+" mục." : "");
      return {version,files:legacy,withheld:withheld.slice(0,100),map,attached};
    }
    const present=new Set([...known].map(p=>p.normalize("NFC").toUpperCase()));
    const own=files.map(f=>f.path).filter(p=>!present.has(p.normalize("NFC").toUpperCase()));
    const local=own.slice(offset,offset+30);
    return {count:files.length,local,localCount:own.length,heldCount:withheld.length,
      withheld:withheld.slice(Math.max(0,offset-own.length),Math.max(0,offset+30-own.length))};
  });
  parentPort.postMessage({answer});
} catch(e) {
  parentPort.postMessage({error:e.code ? "Không lập được danh mục. Kiểm tra quyền đọc và dung lượng." : e.message});
}
