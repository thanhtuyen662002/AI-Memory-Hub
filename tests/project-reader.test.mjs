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
  assert.match(readStatus({repository:false}).history,/Không có kho/);
  assert.match(readStatus({git:false}).history,/thiếu/);
  assert.match(readStatus().history,/cách ly/);
});
