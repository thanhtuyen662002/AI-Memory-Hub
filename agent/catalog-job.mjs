import { parentPort,workerData } from "node:worker_threads";
import { catalog,extraContext } from "./catalog.mjs";

const {folder,db,key,known,question}=workerData;
try {
  const answer=catalog(folder,db,Buffer.from(key),index=> {
    if (question!==undefined) return extraContext(index,question,known);
    const {files,withheld}=index;
    return {count:files.length,withheld,local:files.map(f=>f.path).filter(p=>!known.has(p))};
  });
  parentPort.postMessage({answer});
} catch(e) {
  parentPort.postMessage({error:e.code ? "Không lập được danh mục. Kiểm tra quyền đọc và dung lượng." : e.message});
}
