import {parentPort,workerData} from "node:worker_threads";
import {view,refreshCopy} from "./disk-project.mjs";
const {root,cache,approvedBytes}=workerData;
try{
  const copy=approvedBytes===undefined?undefined:refreshCopy(root,cache,{approvedBytes});
  parentPort.postMessage({value:view(root,cache,copy)});
}catch(error){
  parentPort.postMessage({error:error.code?"Không đọc được dự án. Kiểm tra dung lượng và quyền truy cập.":error.message});
}
