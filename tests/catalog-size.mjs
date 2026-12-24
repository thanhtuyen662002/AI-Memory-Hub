import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { mkdtempSync,mkdirSync,rmSync,writeFileSync } from "node:fs";
import { catalog,extraContext } from "../agent/catalog.mjs";
const dir=mkdtempSync(join(tmpdir(),"catalog-size-")),root=join(dir,"files"), key=randomBytes(32);
function run(n,copy) {
  const start=performance.now();
  catalog(root,join(dir,"local.db"),key,i=>{
    console.log({files:i.files.length,bytes:i.bytes,copied:i.copied,ms:Math.round(performance.now()-start),peakKiB:process.resourceUsage().maxRSS});
    assert.equal(i.copied,copy);
    assert.equal(i.files.length,n);
    assert.match(extraContext(i,"File-"+n+".md",new Set()),new RegExp("Example "+n+"!"));
    assert.ok(i.bytes<=500000000);
  });
}
try {
  const put=(n,length)=> {
    const folder=join(root,"set-"+Math.floor((n-1)/250));
    if ((n-1)%250===0) mkdirSync(folder,{recursive:true});
    writeFileSync(join(folder,"File-"+n+".md"),("Example "+n+"!\n").padEnd(length,"a sample project\n"));
  };
  for(let i=1;i<=5000;i++) put(i,40000);
  run(5000,5000);
  put(4999,39999);
  run(5000,1);
  for(let i=5001;i<=20000;i++) put(i,20000);
  run(20000,15000);
} finally { rmSync(dir,{recursive:true,force:true,maxRetries:5}); }
