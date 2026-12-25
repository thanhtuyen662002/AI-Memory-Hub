// Runs only in a Hub worker. No engine key enters any child process.
import {parentPort,workerData} from "node:worker_threads";
import {Engine} from "../server/engine.mjs";
import {refreshCopy,inventory} from "./disk-project.mjs";
import {beginDirect,finishDirect} from "./disk-changes.mjs";
import {digest,guard} from "../server/files.mjs";
const {folder,cache,id,actor,dir,key,phase,approvedBytes}=workerData;
try{
  if(phase==="size")parentPort.postMessage({bytes:inventory(folder).bytes});
  else{
    const engine=new Engine(dir,key);
    engine.folder=()=>dir;
    const scope=engine.scope(actor);
    if(phase==="before"){
      refreshCopy(folder,cache,{approvedBytes});
      beginDirect(scope,id,folder);
      parentPort.postMessage({ok:true});
    }else{
      const mark=scope.load("direct-"+id);
      guard(phase==="after" && mark?.running && mark.root===digest(folder),"Mốc hoàn tác không còn khớp.");
      const count=finishDirect(scope,id,folder,mark.files);
      parentPort.postMessage({count,paths:(scope.load("direct-"+id)?.files || []).map(f=>f.path).slice(0,200)});
    }
  }
}catch(e){parentPort.postMessage({error:e.code?"Không tạo được mốc tệp. Hãy kiểm tra dung lượng và quyền truy cập.":e.message});}
