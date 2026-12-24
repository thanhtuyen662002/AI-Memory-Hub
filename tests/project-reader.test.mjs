import test from "node:test";
import assert from "node:assert/strict";
import { join } from "node:path";
import { mkdirSync,writeFileSync } from "node:fs";
import { example } from "./bench-fixture.mjs";
import { catalog } from "../agent/catalog.mjs";
import { projectReader,readStatus,selectedExcerpts } from "../agent/project-reader.mjs";
test("B1 · three unnamed deep files, two fake readers, paged results and forbidden paths",t=>{
  const {storage,opts,root}=example(t,0);
  const dir="Thư mục dài/".repeat(23);
  mkdirSync(join(root,dir),{recursive:true});
  for(let i=0;i<300;i++)writeFileSync(join(root,dir+"số "+i+".md"),"a".repeat(8001)+(i%100===99?" mã_món "+i:""));
  writeFileSync(join(root,".env"),"mã_món cấm");
  catalog(root,join(storage,"read.db"),opts.key,index=>{
    const api=projectReader(index);
    assert.equal(api.list().next,30);
    assert.throws(()=>api.read("../.env"));
    assert.throws(()=>api.find(""));
    for(const ai of ["codex","antigravity"]){
      const {matches}=api.find("mã_món");
      assert.equal(matches.length,3,ai);
      for(const {path} of matches)assert.match(api.read(path,api.read(path).next).excerpt,/mã_món/);
    }
    const words=selectedExcerpts(index,"Tìm mã_món");
    for(const i of [99,199,299])assert.ok(words.includes("mã_món "+i));
    assert.ok(!words.includes("cấm"));
  });
});
test("B1 · isolation status is never proof of S2",()=>{
  for(const mode of ["missing","denied","ready","unknown"])assert.equal(readStatus({mode}).commands,false);
  assert.match(readStatus({repository:false}).history,/Dự án chưa dùng Git/);
  assert.match(readStatus({git:false}).history,/thiếu/);
  assert.match(readStatus().history,/cách ly/);
});

test("R70 · isolation modes and fake MCP tool requests",async()=>{
  assert.notEqual(readStatus({mode:"missing"}).reason,readStatus({mode:"denied"}).reason);
  const {readerRequest}=await import("../agent/project-reader.mjs");
  const idx={files:[{path:"a.md"}],read:()=>"giá"};
  const ask=(name,args)=>readerRequest(idx,{jsonrpc:"2.0",id:1,method:"tools/call",params:{name,arguments:args}});
  assert.match(ask("search",{word:"giá"}).result.content[0].text,/a.md/);
  assert.ok(ask("command",{}).error);
  assert.match(ask("history",{}).result.content[0].text,/cách ly/);
});
test("R71 · short, folded and decomposed query survives unreadable and over-budget files",()=>{
  const files=[17000000,17000000,100,100].map((size,i)=>({path:i+".md",size}));
  const read=p=>{if(p==="2.md")throw Error("changed");return p==="3.md"?"Mã 123":"plain";};
  const out=selectedExcerpts({files,read},"MÃ".normalize("NFD"));
  assert.match(out,/Mã 123/);
  assert.match(out,/2\/4/);
});

test("R75 · NFD text and priority of specific terms",()=>{
  const idx={files:[{path:"a.md",size:20000}],read:()=>("Tìm "+"ấ".repeat(1500)+" mã_món").normalize("NFD")};
  assert.match(selectedExcerpts(idx,"Tìm mã_món"),/mã_món/);
  assert.match(projectReader(idx).find("mã_món").matches[0].excerpt,/mã_món/);
});
test("R76 · string id, notifications, scoped history status",async()=>{
  const {readerRequest}=await import("../agent/project-reader.mjs");
  const msg={jsonrpc:"2.0",method:"notifications/initialized"};
  const index={files:[],repository:false};
  assert.equal(readerRequest(index,msg),undefined);
  const ask=params=>readerRequest(index,{...msg,id:"s1",method:"tools/call",params});
  assert.match(ask({name:"history"}).result.content[0].text,/Dự án chưa dùng Git/);
  assert.ok(ask({name:"list",arguments:{command:"test"}}).error);
});
