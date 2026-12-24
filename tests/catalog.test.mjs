import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { join,dirname } from "node:path";
import { tmpdir } from "node:os";
import { mkdtempSync,mkdirSync,rmSync,writeFileSync,linkSync,symlinkSync,unlinkSync } from "node:fs";
import { catalog, extraContext } from "../agent/catalog.mjs";
import { scan } from "../server/files.mjs";
import { world } from "./pair-world.mjs";

test("B2 · local names, long paths, withheld material, links, snapshot and refresh",t=>{
  const dir=mkdtempSync(join(tmpdir(),"catalog-")),root=join(dir,"Quán"),key=randomBytes(32);
  t.after(()=>rmSync(dir,{recursive:true,force:true,maxRetries:4}));
  const put=(p,v)=>{ mkdirSync(dirname(join(root,p)),{recursive:true}); writeFileSync(join(root,p),v); };
  const names=[".github/workflows/ci.yml",".gitignore",".gitattributes",".editorconfig",".nvmrc",".env.example",
    "a/go.mod","a/go.sum","b/X.csproj","c/d.sln","src/Makefile","a/Dockerfile.dev","thư mục dài quá/".repeat(18)+"a.txt"];
  for (const name of names) put(name,"mẫu");
  for(const d of [".next",".cache",".venv","obj","bin","node_modules",".git"]) put(d+"/a.txt","bỏ");
  put(".env","không đọc"); put("bad.txt",'password = "1234567890abcdef"');
  put("large.md","x ".repeat(240000));
  put("hard.txt","blocked"); linkSync(join(root,"hard.txt"),join(root,"copy.txt"));
  symlinkSync(root,join(root,"loop"),process.platform==="win32"?"junction":"dir");
  const inspect=cb=>catalog(root,join(dir,"i.db"),key,cb);
  inspect(({files,withheld,copied,read})=>{
    assert.deepEqual(files.map(f=>f.path).sort(),[...names,"large.md"].sort());
    assert.equal(copied,names.length+1);
    assert.ok(withheld.some(x=>x.path===".env" && x.why));
    assert.throws(()=>read("bad.txt"));
    assert.equal(read(names.at(-1)),"mẫu");
  });
  put(".gitignore","bản mới"); unlinkSync(join(root,".nvmrc"));
  inspect(i=>{
    assert.equal(i.copied,1);
    assert.throws(()=>i.read(".nvmrc"));
    assert.match(extraContext(i,".gitignore",new Set()),/bản mới/);
    assert.equal(scan(root).files.some(f=>f.path===".gitignore"),false);
  });
});
test("B2 · same project on two machines has separate local and sync lists",async t=>{
  const w=await world(t);
  for (const name of ["pc","laptop"]) {
    const {hub,root}=w.machine(name);
    const p="Mẫu";
    mkdirSync(root,{recursive:true});
    const {stable}=await import("../agent/log.mjs");
    hub.bindings[stable("workspace:"+p)]={folder:root};
    writeFileSync(join(root,".gitignore"),name);
    writeFileSync(join(root,"a.md"),name);
    hub.connector.mirror.paths=()=>new Set(name==="pc"?["a.md"]:[]);
    const result=await hub.dispatch({op:"hybrid",project:p,action:"inventory"});
    assert.deepEqual(result.local.sort(),name==="pc"?[".gitignore"]:[".gitignore","a.md"]);
    const id=[...hub.connector.desk.names.keys()].find(k=>hub.connector.desk.names.get(k)===p);
    assert.match(await hub.connector.desk.localContext(id,".gitignore",[]),new RegExp(name));
    await assert.rejects(hub.dispatch({op:"hybrid",project:p,action:"inventory"},false,{from:"x"}));
  }
});
