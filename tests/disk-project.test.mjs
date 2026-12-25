import test from "node:test";
import assert from "node:assert/strict";
import {mkdirSync, mkdtempSync, readFileSync, writeFileSync, rmSync, existsSync, linkSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {inventory, refreshCopy, decodeFile, encodeFile} from "../agent/disk-project.mjs";

test("K2 · Vietnamese and Western Windows code pages and UTF-16 preserve the exact source",()=>{
  for (const [name,data,word] of [
    ["windows-1258",Buffer.from([208,227,236,32,50,53,13,10]),"Đắ"],
    ["windows-1252",Buffer.from([67,97,102,233,32,50,53,13,10]),"Café"],
    ["utf-16le",Buffer.from("\ufeffGiá 25\r\n","utf16le"),"Giá"],
    ["utf-16be",Buffer.from("\ufeffGiá 25\r\n","utf16le").swap16(),"Giá"],
    ["utf-8",Buffer.from("\ufeffGiá 25\r\n"),"Giá"],
  ]){
    const doc=decodeFile(data,"Stock.vb");
    assert.equal(doc.encoding,name);
    assert.equal(doc.text.normalize("NFC"),word+" 25\r\n");
    assert.deepEqual(encodeFile(doc,doc.text),data);
    assert.equal(decodeFile(encodeFile(doc,doc.text.replace("25","30").replace("\r\n","\n")),"Stock.vb").text.normalize("NFC"),word+" 30\r\n");
    if(name.startsWith("windows"))assert.throws(()=>encodeFile(doc,"🚫"),/bảng mã/);
  }
});

test("K2 · only a masked config reaches the copy, edits to the same line require confirmation",()=>{
  const before='<add connectionString="Server=test;Password=fake-test-12345678;Database=fake" />\r\n<size>25</size>';
  const file=decodeFile(Buffer.from(before),"Web.config");
  assert.ok(file.text.includes("Server=test"));
  assert.ok(!file.text.includes("fake-test"));
  assert.equal(encodeFile(file,file.text.replace("25","30")).toString(),before.replace("25","30"));
  const change=file.text.replace("Server=test","Server=demo");
  assert.throws(()=>encodeFile(file,change),/xác nhận/);
  assert.equal(encodeFile(file,change,true).toString(),before.replace("Server=test","Server=demo"));
  assert.throws(()=>encodeFile(file,change+change,true),/giá trị/);
});

test("an ERP keeps its folders called Library, Temp and Intermediate, an engine does not",t=>{
  const home=mkdtempSync(join(tmpdir(),"hub-names-"));
  t.after(()=>rmSync(home,{recursive:true,force:true,maxRetries:5}));
  const put=(...path)=>{mkdirSync(join(home,...path.slice(0,-1)),{recursive:true});writeFileSync(join(home,...path),"x");};
  const seen=dir=>inventory(join(home,dir)).entries.map(e=>e.path).sort();
  put("erp","Library","Stock.vb");put("erp","Temp","Note.vb");put("erp","Grid","Intermediate","Row.vb");put("erp","Forms","ChangePassword.vb");put("erp","Password.vb");
  assert.deepEqual(seen("erp"),["Forms/ChangePassword.vb","Grid/Intermediate/Row.vb","Library/Stock.vb","Password.vb","Temp/Note.vb"]);
  put("unity","Assets","Library","Code.cs");put("unity","ProjectSettings","a.asset");put("unity","Library","cache.dat");put("unity","Temp","x.txt");
  assert.deepEqual(seen("unity"),["Assets/Library/Code.cs","ProjectSettings/a.asset"]);
  put("unreal","Game.uproject");put("unreal","Intermediate","a.txt");put("unreal","Saved","b.txt");put("unreal","Source","Saved","c.cpp");
  assert.deepEqual(seen("unreal"),["Game.uproject","Source/Saved/c.cpp"]);
});

test("K2 · disk copy is incremental, isolated, counts binary bytes and skips generated or linked files", t=>{
  const home=mkdtempSync(join(tmpdir(),"hub-k2-"));
  t.after(()=>rmSync(home,{recursive:true,force:true,maxRetries:5}));
  const root=join(home,"root"),cache=join(home,"copy");
  mkdirSync(root);
  // Unity fills Library and Temp by itself, beside its own two folders.
  for(const d of ["Assets","ProjectSettings"])mkdirSync(join(root,d));
  for(const d of ["Library","Temp","bin","obj","node_modules","DerivedDataCache",".vs",".hub"]){
    mkdirSync(join(root,d));writeFileSync(join(root,d,"bad.js"),"ignored");
  }
  writeFileSync(join(home,"bait"),"test only");
  linkSync(join(home,"bait"),join(root,"link.vb"));
  writeFileSync(join(root,"a.gd"),"var score=25");
  writeFileSync(join(root,"Web.config"),'<add connectionString="Server=test;Password=fake-test-12345678" />');
  writeFileSync(join(root,"data.asset"),Buffer.from([1,0,2,3]));
  assert.equal(inventory(root).entries.length,3);
  assert.throws(()=>refreshCopy(root,cache,{threshold:1}),/GB/);
  assert.equal(existsSync(cache),false);
  const a=refreshCopy(root,cache);
  assert.equal(a.copied,3);
  assert.ok(!readFileSync(join(cache,"Web.config"),"utf8").includes("fake-test"));
  assert.deepEqual([...readFileSync(join(cache,"data.asset"))],[1,0,2,3]);
  assert.equal(refreshCopy(root,cache).copied,0);
  writeFileSync(join(root,"a.gd"),"var score=30");
  assert.equal(refreshCopy(root,cache).copied,1);
  rmSync(join(root,"a.gd"));
  refreshCopy(root,cache);
  assert.equal(existsSync(join(cache,"a.gd")),false);
});

test("K2 · only the local disk plan can change file 501 outside the sync quota",async ()=>{
  const {draftTools}=await import("../agent/draft-tools.mjs");
  const original=Array.from({length:610},(_,i)=>({path:"src/p"+i+".gd",text:"const score=1"}));
  let next=original.map((f,i)=>i<500?{...f,text:"const score=2"}:f);
  const tools=draftTools({plan:{paths:["src/"],disk:{count:610}},original,get:()=>next,hidden:[],
    log:()=>{},blocked:()=>[],update:rows=>next=rows,overflow:()=>assert.fail()});
  const result=await tools.call("hub_replace",{path:"src/p500.gd",before:"1",after:"2"});
  assert.equal(result.success,true,result.text);
  assert.equal(next.filter(f=>f.text.endsWith("2")).length,501);
});
test("K2 · adding composed Vietnamese text to a Windows-1258 file preserves every tone",()=>{
  const file=decodeFile(Buffer.from([208,227,236]),"Tax.vb");
  const text="Việt Nam, Nguyễn, Trường, ợ, ặ, ự, ệ";
  const saved=encodeFile(file,text);
  assert.equal(new TextDecoder("windows-1258").decode(saved).normalize("NFC"),text);
});

test("R194 · secrets spanning XML entities and two secrets on one line",()=>{
  for(const entity of ["&amp;","&quot;","&#59;","&#x26;"]){
    const source='<add connectionString="Server=x;Password=samplefirst'+entity+'privatetail;Pwd=otherpassword"/>\r\n<size>25</size>';
    const doc=decodeFile(Buffer.from(source),"Web.config");
    assert.ok(!doc.text.includes("privatetail") && !doc.text.includes("otherpassword"));
    assert.equal(encodeFile(doc,doc.text.replace("25","30")).toString(),source.replace("25","30"));
  }
});
test("R194 · untouched line with two values is restored without confirmation",()=>{
  const source='<add connectionString="Password=fakeLongFirst;Pwd=fakeLongSecond"/>\nother';
  const doc=decodeFile(Buffer.from(source),"Web.config");
  assert.equal(encodeFile(doc,doc.text).toString(),source);
});
test("R196 · case-only rename, file to folder, folder to file, damaged local index", async t=>{
  const {renameSync}=await import("node:fs");
  const home=mkdtempSync(join(tmpdir(),"hub-k2-"));
  t.after(()=>rmSync(home,{recursive:true,force:true,maxRetries:5}));
  const root=join(home,"root"),cache=join(home,"copy");
  mkdirSync(root);
  const copy=()=>refreshCopy(root,cache);
  writeFileSync(join(root,"Tax.vb"),"a");copy();
  renameSync(join(root,"Tax.vb"),join(root,"tax.vb"));copy();
  assert.equal(readFileSync(join(cache,"tax.vb"),"utf8"),"a");
  rmSync(join(root,"tax.vb"));mkdirSync(join(root,"tax.vb"));
  writeFileSync(join(root,"tax.vb","price.vb"),"b"); copy();
  rmSync(join(root,"tax.vb"),{recursive:true});writeFileSync(join(root,"tax.vb"),"c");copy();
  writeFileSync(cache+".json","{");
  copy();assert.equal(readFileSync(join(cache,"tax.vb"),"utf8"),"c");
});
test("R197 · the last of 30,000 sources can be found",async()=>{
  const {selectedExcerpts}=await import("../agent/project-reader.mjs");
  const large=[{path:"A.vb",size:17000000},{path:"B.vb",size:17000000}];
  assert.match(selectedExcerpts({catalog:true,files:large,read:p=>p==="B.vb"?"rarepattern":"other"},"rarepattern"),/B.vb/);
  const files=Array.from({length:30000},(_,i)=>({path:"file"+i+".vb",size:15}));
  assert.match(selectedExcerpts({files,read:p=>p==="file29999.vb"?"rarepattern":"unmatched"},"rarepattern"),/file29999/);
});
test("R197 · approval covers the binary directory, name collisions and changes before approval",async t=>{
  const {view}=await import("../agent/disk-project.mjs");
  const {scopeIssue,stalePaths,planHashes}=await import("../agent/team-plan.mjs");
  const home=mkdtempSync(join(tmpdir(),"hub-k2-"));
  t.after(()=>rmSync(home,{recursive:true,force:true,maxRetries:5}));
  mkdirSync(join(home,"assets"));const path="assets/logo.png";
  writeFileSync(join(home,path),Buffer.from([1,0,3]));
  const before=view(home);
  assert.equal(scopeIssue("assets/",before.files,[],[],true,before.disk,before.metadata),"");
  const paths=[path],hashes=planHashes(paths,before.files,before.metadata);
  assert.ok(hashes[path]);
  writeFileSync(join(home,path),Buffer.from([0,1,2,3]));
  const now=view(home);
  assert.deepEqual(stalePaths({paths,hashes},now.files,now.metadata),[path]);
  const {draftTools}=await import("../agent/draft-tools.mjs");
  const tools=draftTools({plan:{disk:now.disk,paths:["assets/"]},get:()=>[],original:[],disk:now,hidden:[],log:()=>{},update:()=>{}});
  assert.equal((await tools.call("hub_create",{path:"assets/LOGO.png",text:"new"})).success,false);
});
test("R198 · closing Desk kills a pending re-test",async()=>{
  const {Desk}=await import("../agent/desk.mjs");
  const desk=Object.create(Desk.prototype);
  let killed=false;
  const seat={child:{kill(){killed=true;}}};
  Object.assign(desk,{jobs:new Map(),scans:new Map(),copies:new Map(),logins:new Map(),pendingSaves:new Map([["project",{seat}]]),warm:{end(){}}});
  desk.close();
  assert.ok(killed);
});
