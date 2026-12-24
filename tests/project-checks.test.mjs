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

test("R89 · multiline simulated lockfiles, block fake tools reading bait or remote sources",()=>{
  const i=mockInstaller();
  const put=(after,extra={})=>i.install({source:"registry.example",files:[{path:"package-lock.json",after}],...extra});
  assert.ok(put('{\n"packages":{}\n}').receipt);
  assert.throws(()=>put('{"resolved":"https://outside.example/x"}'));
  assert.throws(()=>put("{}",{readOutside:"bait"}));
});
test("R90 R91 · stable skips and NFC JSON, draft discovery, hung fixture cancellation",async()=>{
  const old=JSON.stringify({...report(),tests:[{id:"giá",state:"skip"},...report("pass","tên").tests]});
  assert.deepEqual(compareReports(old,old.normalize("NFD"),old).fresh,[]);
  const delta=[{path:"a.test.js",before:null,after:"new",mode:420}];
  assert.ok((await simulateChecks({...common,rows:rows({}),delta,version:fingerprint(delta)})).passed);
  const c=new AbortController();
  const waiting=simulateChecks({...common,rows:rows({"a.test.js":"a"}),signal:c.signal,fixture:()=>new Promise(()=>{})});
  c.abort();
  await assert.rejects(waiting);
});
test("R91 R92 · uppercase name, duplicates, flaky and nested packages",async t=>{
  assert.equal(discover(rows({"MAKEFILE":"test:"})).list.length,1);
  const c={command:"node --test",folder:""};
  assert.throws(()=>settings(example(t,0).bench,()=>true).save([c,c],true));
  const source=rows({"package.json":"{}","inner/package.json":"{}","inner/x.test.js":"a","a.test.js":"b"});
  assert.equal(discover(source).list.length,2);
  const check=await simulateChecks({...common,rows:source,fixture:r=>report(r.phase==="repeat"?"fail":"pass")});
  assert.match(check.summary,/lúc đạt/);
});

test("R93 · removing a manifest cannot disable older checks",async()=>{
  const before='{"dependencies":{"vitest":"1","typescript":"1"}}';
  const rows0=rows({"package.json":before,"a.test.js":"a"});
  const delta=[{path:"package.json",before,after:"{}",mode:420}];
  const result=await simulateChecks({...common,rows:rows0,delta,version:fingerprint(delta)});
  assert.deepEqual(result.reports.map(r=>r.command).sort(),["node --test","tsc --noEmit","vitest run"]);
});
test("R90 R91 · damaged preferences and private cancellation",async t=>{
  const {bench}=example(t,0);
  const prefs=settings(bench,()=>true);
  prefs.save([],true);bench.db.exec("UPDATE check_list SET body='bad'");
  assert.throws(()=>prefs.read(),/danh sách/);
  const c=new AbortController();c.abort(Error("private"));
  await assert.rejects(simulateChecks({...common,rows:rows({"a.test.js":"a"}),signal:c.signal}),/Đã dừng/);
});
