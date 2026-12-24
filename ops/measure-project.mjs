// Manual benchmark. Generates about 10 GB in an isolated temporary directory.
import {tmpdir} from 'node:os';
import {mkdirSync, mkdtempSync, openSync, writeSync, closeSync,writeFileSync, rmSync,statfsSync} from "node:fs";
import {join,dirname,resolve} from "node:path";
import {pathToFileURL} from "node:url";
const {scan}=await import(pathToFileURL(resolve('server/files.mjs')));
const then=performance.now(),home=mkdtempSync(join(tmpdir(),"hub-k2-measure-")),root=join(home,"mock"),cache=join(home,"cache");
try{
 const drive=statfsSync(home);if(drive.bavail*drive.bsize<16e9)throw Error("space");
 mkdirSync(root);
 for(let i=0;i<29999;i++){
  const dir=join(root,'Store'+Math.floor(i/500));if(i%500===0)mkdirSync(dir);
  writeFileSync(join(dir,"Product"+i+".vb"),"Public Class Item"+i+"\r\nEnd Class\r\n");
 }
 const f=openSync(join(root,"maps.binasset"),"wx"), chunk=Buffer.alloc(1000000,0);
 for(let i=0;i<5000;i++){chunk.writeUInt32LE(i);if(writeSync(f,chunk)!==chunk.length)throw Error("write");}closeSync(f);
 console.log("generated",Math.round(performance.now()-then));
 const baseline=scan(root);console.log("before",baseline.files.length,baseline.clipped);
 const {refreshCopy}=await import(pathToFileURL(resolve("agent/disk-project.mjs")));
 for(const label of ["initial","same","one"]){
 if(label==="one")writeFileSync(join(root,"Store1/Product501.vb"),"Class Edited\r\nEnd Class");
 const mark=performance.now(),r=refreshCopy(root,cache);
 console.log(label,r.entries.length,r.bytes,r.copied,Math.round(performance.now()-mark),"ms");
 }
}finally{
 if(dirname(home)===resolve(tmpdir())) rmSync(home,{recursive:true,force:true,maxRetries:5});
}
