import test from "node:test";
import assert from "node:assert/strict";
import { discover,settings,mockInstaller,simulateChecks,compareReports } from "../agent/project-checks.mjs";
import { fingerprint } from "../agent/workbench.mjs";
import { example } from "./bench-fixture.mjs";
const rows=o=>new Map(Object.entries(o).map(([path,text])=>[path,{path,text}]));
const report=(state="pass",id="giá")=>({complete:true,code:Number(state==="fail"),tests:[{id,state}]});
const common={version:fingerprint([]),delta:[],available:["Node","Vitest","TypeScript","Python"],fixture:()=>report()};
test("C4 · five offline sample projects, clean baselines, old vs new failures",async()=>{
  for(const [files,expected] of [
    [{"a.test.js":"a"},["node --test"]],
    [{"package.json":JSON.stringify({devDependencies:{vitest:"1",typescript:"1",vite:"1"}})},["vitest run","tsc --noEmit"]],
    [{"pyproject.toml":"[tool.pytest]"},["python -m pytest"]],
    [{"readme.md":"Chưa có bài thử"},[]],
    [{"old.test.js":"old"},["node --test"]]
  ]){
    const source=rows(files),calls=[];
    const result=await simulateChecks({...common,rows:source,fixture:({command,files,network,phase})=>{
      assert.deepEqual(files,source);files.clear();assert.equal(network,false);
      if(phase==="base")calls.push(command);
      return report(source.has("old.test.js")?"fail":"pass");
    }});
    assert.deepEqual(calls,expected);
    assert.equal(result.passed,!!expected.length);
    if(!expected.length)assert.match(result.summary,/Chưa kiểm thử/);
    if(source.has("old.test.js"))assert.match(result.summary,/lỗi cũ/);
  }
  assert.deepEqual(compareReports(report(),report("fail"),report("fail")).fresh,["giá"]);
  assert.throws(()=>compareReports(report(),report("fail"),report()),/lúc đạt/);
  assert.throws(()=>compareReports(report(),report("fail","B"),report("fail","B")),/Thiếu bài/);
  assert.throws(()=>compareReports({code:1},report(),report()));
});
test("C4 · monorepo, missing tools, occupied port and encrypted owner preferences",async t=>{
  const source=rows({"a/go.mod":"","b/Cargo.toml":"","c/a.csproj":"","Makefile":"test: build","d/pyproject.toml":""});
  const {list}=discover(source);
  assert.equal(list.length,5);
  const {bench}=example(t,0),prefs=settings(bench,x=>x===true);
  assert.throws(()=>prefs.save(list,false));prefs.save(list,true);
  assert.deepEqual(settings(bench,()=>false).read(),list);
  assert.throws(()=>prefs.save([{folder:"..",command:"node --test"}],true));
  assert.match((await simulateChecks({...common,rows:source})).summary,/thiếu Go/);
  const port=await simulateChecks({...common,rows:source,list:list.slice(-1),fixture:()=>{throw Error("EADDRINUSE")}});
  assert.equal(port.passed,false);
});
test("C4 · fake installation denies redirects, hooks, offline and edited locks",async()=>{
  const installer=mockInstaller(),delta=[{path:"package-lock.json",before:null,after:"{}",mode:420}];
  const request={source:"registry.example",files:delta};
  for(const issue of [{scripts:true},{redirect:true},{build:"build.rs"},{source:"file:other"},{offline:true}])
    assert.throws(()=>installer.install({...request,...issue}));
  const {receipt}=installer.install(request),opts={...common,installer,rows:rows({"a.test.js":"a"}),version:fingerprint(delta),delta};
  assert.equal((await simulateChecks(opts)).passed,false);
  assert.ok((await simulateChecks({...opts,receipt})).passed);
  assert.equal((await simulateChecks({...opts,receipt})).passed,false);
});
