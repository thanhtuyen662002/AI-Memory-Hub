import { join } from "node:path";
import { tmpdir } from "node:os";
import { randomBytes } from "node:crypto";
import { mkdirSync,mkdtempSync,writeFileSync,rmSync } from "node:fs";
import { Workbench } from "../agent/workbench.mjs";
export function example(t,count=60) {
  const dir=mkdtempSync(join(tmpdir(),"desk-example-"));
  const folder=name=>{const f=join(dir,name);mkdirSync(f);return f;};
  const home=folder("drafts"),storage=folder("protected"),root=folder("project");
  const opts={home,storage,root,key:randomBytes(32),project:"Cửa hàng"};
  const names=Array.from({length:count},(_,i)=>"khu"+i%5+"/Món "+i+".md");
  for(const p of names) {
    mkdirSync(join(root,p.split("/")[0]),{recursive:true});
    writeFileSync(join(root,p),"\uFEFFGiá gốc "+p+"\r\n");
  }
  const bench=new Workbench(opts);
  t.after(()=>{if(bench.db.isOpen)bench.close();rmSync(dir,{recursive:true,force:true,maxRetries:4});});
  const plan={writers:["Mây"],scope:["**"],goal:"Tăng giá"};
  return {bench,plan,opts,names,root,home,storage};
}
