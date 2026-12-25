import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {once} from "node:events";
import {previewPage} from "../agent/offline-page.mjs";

test("K8 · clean Edge, phone layout, click and type, no script, cookie, download, network or Hub",{skip:process.platform!=="win32"},async t=>{
  let hits=0;
  const server=createServer((req,res)=>{hits++;res.end("outside");});
  server.listen(0,"127.0.0.1");
  await once(server,"listening");
  t.after(()=>server.close());
  const url="http://127.0.0.1:"+server.address().port;
  const source='<style>body{width:490px;margin:0}</style><input id="a"><input id="b" type="checkbox"><input type="password" id="c">'+
    '<img src="'+url+'"><script>fetch("'+url+'");document.body.textContent="lost"</script><a href="'+url+'" id="link">Link</a>';
  let bytes;
  const result=await previewPage(source,{width:360,actions:[{click:"b"},{fill:"a",text:"Demo"}]},new AbortController().signal,async data=>{bytes=Buffer.from(data,"base64");});
  assert.match(result,/490/);assert.match(result,/b.*true/);assert.match(result,/a.*Demo/);
  assert.equal(bytes.readUInt32BE(16),360);
  for(const action of [{click:"link"},{fill:"c",text:"test"}])
    await assert.rejects(previewPage(source,{width:800,actions:[action]},new AbortController().signal,async()=>{}),/thao tác/);
  assert.equal(hits,0);
});
test("K8 · stopped preview cannot start",async()=>{
  await assert.rejects(previewPage("",{},AbortSignal.abort(),()=>{}),/dừng/);
});
test("K8 · signed-in HTML grant bound to exact file and project",async()=>{
  const {configure,extensions}=await import("../agent/extensions.mjs");
  const db=new Map(),files=[{path:"test.html",text:"<h1>Local</h1>"}];
  const ctx={id:"a",folder:"folder",s:{save:(k,v)=>db.set(k,v),load:(k,d)=>db.get(k)??d},active:()=>true,files:()=>files,
    signal:new AbortController().signal,save:()=>{}};
  const card=await configure(ctx,{action:"inspect",path:files[0].path});
  assert.match(card.command,/Edge/);
  await assert.rejects(configure(ctx,{action:"enable",card},async()=>false));
  await configure(ctx,{action:"enable",card},async()=>true);
  const ex=extensions(ctx),request={path:card.path,tool:"preview",input:'{"width":400}'};
  if(process.platform==="win32")assert.match(await ex.call(request),/Local/);
  files[0].text="Changed";
  await assert.rejects(ex.call(request),/đổi/);
});
test("R254 · abort an open Edge while capturing and wait for exit",{skip:process.platform!=="win32"},async()=>{
  const a=new AbortController();
  let pid,captured=false;
  const start=Date.now();
  await assert.rejects(previewPage("Demo",{},a.signal,async(data,signal)=>{
    captured=true;
    a.abort();
    assert.ok(signal.aborted);
  },child=>pid=child.pid),/dừng/);
  assert.ok(pid && captured && Date.now()-start<15000);
  assert.throws(()=>process.kill(pid,0));
});
test("R255 · inspection rejects http-equiv and Edge has clean environment",async()=>{
  const {configure}=await import("../agent/extensions.mjs");
  const files=()=>[{path:"test.html",text:'<meta title=">" http-equiv="refresh" content="0">'}];
  await assert.rejects(configure({s:{load:()=>null},files,active:()=>true},{action:"inspect",path:"test.html"}));
  const {pageEnv}=await import("../agent/offline-page.mjs");
  const env=pageEnv("temp",{SystemRoot:"root",HTTP_PROXY:"dummy",GEMINI_API_KEY:"dummy",USERPROFILE:"home"});
  assert.equal(env.USERPROFILE,undefined);
  assert.equal(env.LOCALAPPDATA,"temp");
  assert.equal(env.HOME,"temp");
  assert.equal(env.HTTP_PROXY,undefined);
  assert.equal(env.GEMINI_API_KEY,undefined);
});
