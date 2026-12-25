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
    assert.match(await hub.connector.desk.localContext(id,".gitignore",{}).then(x=>x.attached),new RegExp(name));
    await assert.rejects(hub.dispatch({op:"hybrid",project:p,action:"inventory"},false,{from:"x"}));
  }
});

import { localIssue } from "../agent/catalog-rules.mjs";
import { pathIssue } from "../server/files.mjs";
import { readChecked,regular } from "../agent/catalog.mjs";
test("R30 · code directories and project markers",()=>{
  for(const path of ["src/auth/login.ts","src/tokens/color.ts","x/Makefile","a/Dockerfile.dev","x/go.mod","go.sum","x/a.csproj","x/a.sln"]) {
    assert.equal(localIssue(path),"",path);
    assert.equal(pathIssue(path),"",path);
  }
  for(const p of ["bin/a.js","obj/b.js","secret/hidden.txt"]) assert.ok(pathIssue(p));
});
test("R31 · rebuild broken db, withhold collisions and very large files, reject change during open",t=>{
  const dir=mkdtempSync(join(tmpdir(),"broken-")),root=join(dir,"root"),db=join(dir,"i.db");
  t.after(()=>rmSync(dir,{recursive:true,force:true,maxRetries:4}));
  mkdirSync(root);
  writeFileSync(db,"not a database");
  writeFileSync(join(root,"Quán.md"),"abc");
  const s=regular(root,"Quán.md");
  writeFileSync(join(root,"Quán.md"),"changed");
  assert.throws(()=>readChecked(root,"Quán.md",s));
  writeFileSync(join(root,"Quán.md".normalize("NFD")),"abc");
  writeFileSync(join(root,"large.md"),Buffer.alloc(20000001));
  catalog(root,db,randomBytes(32),i=>{
    assert.equal(i.files.length,1);
    assert.ok(i.withheld.some(x=>/20 MB/.test(x.why)));
    assert.ok(i.withheld.some(x=>/trùng/.test(x.why)));
  });
});
test("R32 R33 · simultaneous inventory requests and null sync hashes",async t=>{
  const {hub,root}=(await world(t)).machine("pc");
  const {stable}=await import("../agent/log.mjs");
  const project="A",id=stable("workspace:"+project);
  mkdirSync(root,{recursive:true});
  hub.bindings[id]={folder:root};
  for (const p of ["b.md","a.md"]) writeFileSync(join(root,p),"abc");
  hub.connector.mirror.cfg[id]={files:{"A.md":"hash","b.md":null}};
  const both=await Promise.all([1,2].map(()=>hub.connector.desk.inventory(project)));
  for(const item of both) assert.deepEqual(item.local,["b.md"]);
});

import { spawn } from "node:child_process";
import { once } from "node:events";
test("R33 · Windows exclusive file lock affects one file only",async t=>{
  if(process.platform!=="win32") return;
  const dir=mkdtempSync(join(tmpdir(),"busy-")),root=join(dir,"files");
  t.after(()=>rmSync(dir,{recursive:true,force:true,maxRetries:4}));
  mkdirSync(root);
  for(const p of ["open.md","busy.md"]) writeFileSync(join(root,p),"sample");
  const child=spawn("powershell.exe",["-NoProfile","-NonInteractive","-Command",
    "$f=[IO.File]::Open('busy.md','Open','Read','None'); try {[Console]::WriteLine('ready'); [Console]::ReadLine() | Out-Null} finally {$f.Dispose()}"],
    {cwd:root,windowsHide:true});
  const ended=once(child,"exit");
  try {
    await Promise.race([once(child.stdout,"data"),ended.then(()=>{throw Error("lock failed")})]);
    catalog(root,join(dir,"files.db"),randomBytes(32),i=>{
      assert.deepEqual(i.files.map(f=>f.path),["open.md"]);
      assert.match(i.withheld[0].why,/khóa/);
    });
  } finally { child.stdin.end("\n"); await ended; }
});

import { DatabaseSync } from "node:sqlite";
import { pathIssue as onPage } from "../src/file-rules.ts";
test("R31 · damaged entries and changed encryption key rebuild from the source",t=>{
  const dir=mkdtempSync(join(tmpdir(),"index-")),folder=join(dir,"files"),file=join(dir,"i.db");
  t.after(()=>rmSync(dir,{recursive:true,force:true,maxRetries:4}));
  mkdirSync(folder); writeFileSync(join(folder,"a.txt"),"Bản gốc");
  const read=k=>catalog(folder,file,k,i=>i.read("a.txt"));
  const key=randomBytes(32);
  assert.equal(read(key),"Bản gốc");
  const db=new DatabaseSync(file); db.exec("UPDATE entries SET body='invalid'"); db.close();
  assert.equal(read(key),"Bản gốc");
  assert.equal(read(randomBytes(32)),"Bản gốc");
});
test("R29 R34 · exclusions first, next page uses the snapshot, cancel queue immediately",async t=>{
  const {hub,root}=(await world(t)).machine("pc"),desk=hub.connector.desk;
  const {stable}=await import("../agent/log.mjs");
  const project="Test",id=stable("workspace:"+project);
  mkdirSync(root,{recursive:true});
  hub.bindings[id]={folder:root};
  for(let i=0;i<32;i++)writeFileSync(join(root,i+".md"),"ok");
  writeFileSync(join(root,".env"),"x");
  const first=await desk.inventory(project);
  const k=[...desk.names.keys()][0];
  const user={};
  const local=await desk.localContext(k,"",user);
  assert.equal(typeof local.map,"string");
  const pending=Promise.withResolvers();
  desk.scans.set(k,{done:pending.promise});
  try {
    const queued=desk.localContext(k,"",user);
    assert.equal(typeof user.halt,"function");
    user.cancelled=true;
    user.halt();
    await assert.rejects(queued,/dừng/);
  } finally { desk.scans.delete(k); pending.resolve(); }
  assert.match(local.map,/\.env.*khóa/);
  assert.ok(first.withheld.find(x=>x.path===".env"));
  writeFileSync(join(root,"zz.md"),"after");
  assert.equal((await desk.inventory(project,30)).local.length,3);
});
test("R33 · frontend and server agree on project filenames",()=>{
  for (const p of ["a/go.sum","a/go.mod","b/x.csproj","d/a.sln","sub/Makefile","Dockerfile.test","bin/a.js","obj/b.js"])
    assert.equal(onPage(p)?.why||"",pathIssue(p));
});

import fs from "node:fs";
import { syncBuiltinESMExports } from "node:module";
test("R33 · 12,001 withheld entries before a readable file",t=>{
  const dir=mkdtempSync(join(tmpdir(),"walk-")),root=join(dir,"files");
  t.after(()=>rmSync(dir,{recursive:true,force:true,maxRetries:4}));
  mkdirSync(root);
  writeFileSync(join(root,"z.txt"),"cuối");
  const list=fs.readdirSync;
  const mock=t.mock.method(fs,"readdirSync",(at,opts)=>[
    ...Array.from({length:12001},(_,i)=>({name:i+".other",isDirectory:()=>false,isSymbolicLink:()=>false})),...list(at,opts)]);
  syncBuiltinESMExports();
  try {
    catalog(root,join(dir,"i.db"),randomBytes(32),i=>{
      assert.equal(i.withheld.length,12001);
      assert.equal(i.read("z.txt"),"cuối");
    });
  } finally {mock.mock.restore(); syncBuiltinESMExports();}
});

test("R29 R34 · missing page and a hidden secret after hundreds of exclusions",async t=>{
  const {hub,root}=(await world(t)).machine("pc"),desk=hub.connector.desk;
  const {stable}=await import("../agent/log.mjs");
  const project="abc",id=stable("workspace:"+project);
  mkdirSync(root,{recursive:true});
  hub.bindings[id]={folder:root};
  const missing=await desk.inventory(project,30).catch(e=>e);
  for(let i=0;i<120;i++) {
    writeFileSync(join(root,i+".other"),"x");
    const folder=join(root,"long-long-directory-"+i);
    mkdirSync(folder);
    writeFileSync(join(folder,"a.md"),"ok");
  }
  mkdirSync(join(root,"sub"));
  writeFileSync(join(root,"sub/.env"),"never");
  writeFileSync(join(root,"package.json"),JSON.stringify({scripts:{check:"test"}}));
  assert.equal((await desk.inventory(project)).withheld[0].path,"sub/.env");
  const {map}=await desk.localContext([...desk.names.keys()][0],"",{});
  assert.match(map,/sub\/.env/);
  assert.match(map,/package.json.*check/);
  assert.match(missing.message,/Danh sách đã đổi/);
});
test("R31 · SQLite overflow page damage after index traversal repairs the snapshot",t=>{
  const dir=mkdtempSync(join(tmpdir(),"damaged-")),folder=join(dir,"f"),db=join(dir,"i.db");
  t.after(()=>rmSync(dir,{recursive:true,force:true,maxRetries:4}));
  mkdirSync(folder);
  const data="example\n".repeat(6000),key=randomBytes(32);
  writeFileSync(join(folder,"a.md"),data);
  catalog(folder,db,key,i=>i.files);
  const bytes=fs.readFileSync(db);
  const sqlite=new DatabaseSync(db);
  const row=sqlite.prepare("SELECT pageno FROM dbstat WHERE name='entries' AND pagetype='overflow' ORDER BY pageno LIMIT 1").get();
  sqlite.close();
  bytes.writeUInt32BE(0x7fffffff,(row.pageno-1)*4096);
  writeFileSync(db,bytes);
  assert.equal(catalog(folder,db,key,i=>i.read("a.md")),data);
});

import { projectMap } from "../server/brief.mjs";
test("R35 · no contradiction when only local files exist",()=>assert.equal(projectMap([],[],true),""));

test("the catalogue finds the code an ERP keeps in Library, and leaves out what Unity makes",t=>{
  const dir=mkdtempSync(join(tmpdir(),"engine-"));
  t.after(()=>rmSync(dir,{recursive:true,force:true,maxRetries:4}));
  const put=(...path)=>{mkdirSync(join(dir,...path.slice(0,-1)),{recursive:true});writeFileSync(join(dir,...path),"x");};
  const seen=name=>catalog(join(dir,name),join(dir,name+".db"),randomBytes(32),c=>c.files.map(f=>f.path).sort());
  put("erp","Library","Stock.vb");put("erp","Temp","Password.vb");
  assert.deepEqual(seen("erp"),["Library/Stock.vb","Temp/Password.vb"]);
  put("unity","Assets","Library","Code.cs");put("unity","ProjectSettings","a.json");put("unity","Library","cache.json");
  assert.deepEqual(seen("unity"),["Assets/Library/Code.cs","ProjectSettings/a.json"]);
});
