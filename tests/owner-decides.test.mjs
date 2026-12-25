// What the owner may still decide after the AIs are done, on Hub Windows.
import test from "node:test";
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {mkdirSync,mkdtempSync,readFileSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {randomUUID} from "node:crypto";
import {nativeEnv} from "../agent/desk-box.mjs";
import {beginDirect,finishDirect} from "../agent/disk-changes.mjs";
import {encodeFile,refreshCopy,view} from "../agent/disk-project.mjs";
import {fixture} from "./draft-fixture.mjs";
import {start} from "./pair-world.mjs";
import {project,until} from "./run-world.mjs";

const sample={path:"src/price.ts",old:"export const price = 25;",files:{}};
async function room(t,mark){
  const f=await fixture(t,sample),{hub,profile,cli}=f;
  writeFileSync(join(cli,mark),"on");
  const {task}=await hub.dispatch({op:"run",project,id:randomUUID(),members:[profile.id],target:"cloud",text:"Adjust the rule"});
  const rows=()=>hub.log.rows(task),wait=()=>until(()=>!hub.runs.size,"room",100);
  const act=(op,id,more)=>hub.dispatch({op,project,task,id,confirmed:true,...more});
  await wait();
  await act("grant",rows().findLast(x=>x.type==="plan").id);
  await wait();
  return {...f,rows,act,wait,end:rows().findLast(x=>x.type==="finish"),task};
}
test("tests pass but the reviewer keeps objecting: the owner reads it, saves and undoes",{skip:process.platform!=="win32"},async t=>{
  const {end,act,rows,pc,diag,task}=await room(t,"refuse"),file=project+"/"+sample.path;
  assert.equal(end.state,"unverified",diag(task));
  assert.ok(!end.ready && end.savable && end.draft,JSON.stringify(end)+diag(task));
  assert.match(end.missing.join(),/Name is unclear/);
  await assert.rejects(act("saveDraft",end.id));
  assert.equal(pc.get(file),sample.old);
  await act("saveDraft",end.id,{anyway:true});
  assert.equal(pc.get(file),sample.old.replace("25","30"));
  await act("saveDraft",end.id,{anyway:true});
  const saved=rows().filter(x=>x.save);
  assert.equal(saved.length,1);
  await act("undo",saved[0].id);
  assert.equal(pc.get(file),sample.old);
});
test("a draft whose files are not what was tested, or whose test failed, has no such way",async()=>{
  const {savable}=await import("../server/saves.mjs");
  const review={kind:"review"},draft={savable:true,open:[review]};
  assert.ok(savable(draft,true));
  assert.ok(!savable(draft));
  assert.ok(!savable({...draft,savable:false},true));
  assert.ok(!savable({...draft,open:[review,{kind:"test"}]},true));
  assert.ok(!savable(undefined,true));
  assert.ok(savable({ready:true,open:[]}));
  assert.ok(!savable({ready:true,open:[review]},true));
});

const win={skip:process.platform!=="win32"};
// Opens a file the way a running program does: nobody else may read it.
async function hold(t,file){
  const p=spawn(join(process.env.SystemRoot,"System32/WindowsPowerShell/v1.0/powershell.exe"),["-NoProfile","-NonInteractive","-Command",
    "$f=[IO.File]::Open($env:HELD,'Open','ReadWrite','None');[Console]::WriteLine('held');$null=[Console]::ReadLine();$f.Dispose()"],
    {env:{...process.env,HELD:file},windowsHide:true,stdio:["pipe","pipe","ignore"]});
  t.after(()=>p.kill());
  await once(p.stdout,"data");
  return async()=>{p.stdin.end("\n");await once(p,"close");};
}
test("a file that another program holds stays out by name, the project is still worked on",win,async t=>{
  const home=mkdtempSync(join(tmpdir(),"hub-held-"));
  t.after(()=>rmSync(home,{recursive:true,force:true,maxRetries:8}));
  const root=join(home,"root"),cache=join(home,"copy");
  mkdirSync(root);
  writeFileSync(join(root,"a.js"),"v=1");
  writeFileSync(join(root,"app.log"),"started");
  const free=await hold(t,join(root,"app.log"));
  const copy=refreshCopy(root,cache),seen=view(root,cache,copy);
  assert.deepEqual(seen.files,[{path:"a.js",text:"v=1"}]);
  assert.match(seen.withheld.find(f=>f.path==="app.log").why,/chương trình khác/);
  assert.deepEqual(view(root,cache).files,seen.files);
  const map=new Map(),s={root:home,load:(k,v)=>structuredClone(map.get(k) ?? v),save:(k,v)=>map.set(k,structuredClone(v))};
  const files=beginDirect(s,"p",root);
  assert.ok(files.find(f=>f.path==="app.log").skip);
  await free();
  writeFileSync(join(root,"a.js"),"v=2");
  // The log is not taken for a new file of the AI, so an undo never deletes it.
  assert.equal(finishDirect(s,"p",root,map.get("direct-p").files),1);
  assert.deepEqual(map.get("direct-p").files.map(f=>f.path),["a.js"]);
  assert.equal(refreshCopy(root,cache).withheld.length,0);
});
test("the way back of a large project does not lie in one record",async t=>{
  const home=mkdtempSync(join(tmpdir(),"hub-way-"));
  t.after(()=>rmSync(home,{recursive:true,force:true,maxRetries:8}));
  const root=join(home,"root"),map=new Map(),s={root:home,load:(k,v)=>map.get(k) ?? v,save:(k,v)=>map.set(k,v)};
  mkdirSync(root);
  for(let i=0;i<240;i++)writeFileSync(join(root,i+".js"),String(i).padEnd(262144,"x"));
  const files=beginDirect(s,"p",root);
  assert.ok(files.some(f=>f.fromBytes.asset) && files.some(f=>typeof f.fromBytes==="string"));
  assert.ok(JSON.stringify(map.get("direct-p")).length<70e6);
  writeFileSync(join(root,"239.js"),"new");
  assert.equal(finishDirect(s,"p",root,files),1);
});
test("a log that grows all the time does not keep a tested draft from being saved",win,async t=>{
  const {end,act,pc,hub,diag,task}=await room(t,"plain"),d=hub.connector.desk,copy=d.readCopy.bind(d);
  assert.ok(end.ready,diag(task));
  let n=0;
  d.readCopy=async(...a)=>{const r=await copy(...a);pc.put(project+"/run.log.txt","line "+ ++n);return r;};
  pc.put(project+"/run.log.txt","line 0");
  await act("saveDraft",end.id);
  assert.ok(n>1);
  assert.equal(pc.get(project+"/"+sample.path),sample.old.replace("25","30"));
});
test("a window with full rights keeps its own project, the others go on",win,async t=>{
  const {hub,profile}=await fixture(t,sample),c=hub.connector,d=c.desk,run=(p,more)=>hub.dispatch({op:"run",project:p,id:randomUUID(),members:[profile.id],target:"cloud",text:"saved-question",...more});
  const opts={project,folder:c.binding(project),device:hub.log.device,profile:profile.id,warning:true,level:"full"};
  assert.equal(d.directAt(project),false);
  await d.selectAccess(opts,async()=>true,async()=>{
    assert.equal(d.directAt(" "+project),"here");
    assert.equal(d.directAt("Other"),"other");
    await assert.rejects(run(project),/thư mục thật/);
    await run("Other");
    await until(()=>!hub.runs.size,"the other project",100);
    await hub.dispatch({op:"hybrid",project:"Other",action:"limits",id:profile.id}).catch(e=>assert.doesNotMatch(e.message,/thư mục thật/));
    await assert.rejects(hub.dispatch({op:"hybrid",project:"Other",action:"drop",id:profile.id}),/thư mục thật/);
    await assert.rejects(d.selectAccess({...opts},async()=>true));
  });
  assert.equal(d.directAt(project),false);
});
test("the window with full rights has the owner's Windows profile, and only the sign-in of its account",()=>{
  const from={USERPROFILE:"C:\\Users\\Demo",APPDATA:"C:\\Users\\Demo\\r",Path:"x",GIT_AUTHOR_NAME:"Demo",ANTHROPIC_API_KEY:"no",OPENAI_API_KEY:"no",CODEX_HOME:"no",HUB_X:"no",CLAUDECODE:"1"};
  const home="D:\\hub\\one",codex=nativeEnv({id:"codex",home},from),claude=nativeEnv({id:"claudecode",home},from);
  for(const env of [codex,claude]){
    assert.equal(env.USERPROFILE,from.USERPROFILE);
    assert.equal(env.GIT_AUTHOR_NAME,"Demo");
    assert.ok(!Object.values(env).includes("no") && !("CLAUDECODE" in env));
  }
  assert.equal(codex.CODEX_HOME,join(home,".codex"));
  assert.equal(claude.CLAUDE_CONFIG_DIR,join(home,".claude"));
  assert.equal(nativeEnv({id:"antigravity",home},from).USERPROFILE,home);
});
test("an ERP from the task to the undo: old encoding, Library, passwords, a log that is being written, both machines",win,async t=>{
  for(const path of ["Library/Stock.vb","Library/stock.ts"]){
    const old="' Tính giá nhập kho\r\nPublic Const Gia = 25\r\n",legacy=path.endsWith(".vb");
    const f=await fixture(t,{path,old,files:{"Temp/note.vb":"x","app.log":"start","Web.config":'<add key="DbPassword" value="Kho#8812x" />'}}),{hub,pc,cli,pair}=f;
    const file={encoding:legacy?"windows-1258":"utf-8",bom:false,secrets:[],eol:"\r\n",text:old};
    const bytes=text=>encodeFile(file,text);
    pc.put(project+"/"+path,bytes(old));
    const laptop=pair.machine("laptop");
    await start(laptop);
    await pc.go(2);await laptop.go(2);
    const {task}=await hub.dispatch({op:"run",project,id:randomUUID(),members:[f.profile.id],target:"cloud",text:"Adjust the rule"});
    const rows=()=>hub.log.rows(task),wait=()=>until(()=>!hub.runs.size,"room",100),act=(op,id,more)=>hub.dispatch({op,project,task,id,confirmed:true,...more});
    // A file rests for two seconds before it goes to the other machine.
    const both=async text=>{
      for(let i=0;i<6;i++){
        await pc.go(1);await laptop.go(1);
        if(legacy || laptop.get(project+"/"+path)===text)return;
        await new Promise(ok=>setTimeout(ok,1500));
      }
      assert.fail("the other machine did not get it");
    };
    await wait();
    const plan=rows().findLast(x=>x.type==="plan");
    assert.deepEqual(plan.approval.added ?? [],[],"a file that exists is not called new");
    const writing=setInterval(()=>pc.put(project+"/app.log",String(Date.now())),150);
    try{
      await act("grant",plan.id);
      await wait();
      const end=rows().findLast(x=>x.type==="finish");
      assert.ok(end.ready,f.diag(task));
      const now=()=>readFileSync(pc.file(project+"/"+path));
      assert.ok(now().equals(bytes(old)));
      await act("saveDraft",end.id,{masked:true});
      const next=old.replace("25","30");
      assert.ok(now().equals(bytes(next)));
      await both(next);
      if(!legacy)assert.equal(await pair.cloud(path,project),next);
      assert.ok(laptop.hub.log.rows(task).some(x=>x.save),"the other machine knows what was saved");
      await act("undo",rows().findLast(x=>x.save).id);
      assert.ok(now().equals(bytes(old)));
      await both(old);
      assert.ok(!JSON.stringify(rows()).includes("Kho#8812x"));
    }finally{clearInterval(writing);}
  }
});
