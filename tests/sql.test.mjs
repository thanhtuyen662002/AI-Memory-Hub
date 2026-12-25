import test from "node:test";
import assert from "node:assert/strict";
import {sqlRequest,sqlConfig,sqlResult,Database} from "../agent/database.mjs";
import {draftTools} from "../agent/draft-tools.mjs";

const config={server:"(localdb)\\HubTest_123",database:"tempdb",label:"Thật",mask:"Phone,Note",auth:"windows"};
const change={query:"UPDATE dbo.Items SET Price = 99 WHERE Id = 1",expected:"1"};
test("K5 · a single exact proposal, no control statement or guessed row count",()=>{
  for(const query of ["SELECT * FROM dbo.Items; SELECT 1","SELECT * FROM dbo.Items --x","DELETE FROM dbo.Items",
    "SELECT * FROM other.dbo.Items","COMMIT","EXEC dbo.Read","SELECT * FROM dbo.Items WHERE Phone = 1"]){
    assert.throws(()=>sqlRequest({query,expected:"1"},sqlConfig(config)));
  }
  assert.equal(sqlRequest(change,sqlConfig(config)).query,change.query);
  assert.throws(()=>sqlRequest({...change,expected:""},sqlConfig(config)));
  assert.throws(()=>sqlConfig({...config,server:"x;Trusted_Connection=true"}));
  assert.throws(()=>sqlConfig({...config,label:""}));
});
// Reads the connection string the program makes. Nothing is opened.
test("only what stays on this PC goes without a checked certificate, unless the owner says so",{skip:process.platform!=="win32"},async()=>{
  const {program}=await import("../agent/sql-client.mjs"),{execFile}=await import("node:child_process"),{join}=await import("node:path");
  const script=program.slice(0,program.indexOf(" $c=New-Object"))+" [Console]::WriteLine($b.ConnectionString)\n}catch{exit 1}";
  const connectionOf=cfg=>new Promise((done,fail)=>{
    const p=execFile(join(process.env.SystemRoot,"System32/WindowsPowerShell/v1.0/powershell.exe"),
      ["-NoProfile","-NonInteractive","-EncodedCommand",Buffer.from(script,"utf16le").toString("base64")],{windowsHide:true},(e,out)=>e?fail(e):done(out));
    p.stdin.end(Buffer.from(JSON.stringify({config:cfg})).toString("base64")+"\n");
  });
  const plain=async(server,more)=>{
    const text=await connectionOf(sqlConfig({...config,server,...more}));
    return [/Encrypt=True/i.test(text),/TrustServerCertificate=True/i.test(text)];
  };
  const [here,name,far,trusted]=await Promise.all([plain(".\\DEMO"),plain("localhost,1433"),plain("erp.example.test\\DEMO"),plain("erp.example.test",{trust:true})]);
  assert.deepEqual([here,name,far,trusted],[[false,false],[false,false],[true,false],[true,true]]);
  assert.equal(sqlConfig({...config,trust:"yes"}).trust,undefined);
});
test("K5 · mask, deadline, result size, data only",()=>{
  const data=sqlResult(Array.from({length:400},()=>({Phone:"555",Memo:"đ".repeat(4000)})),sqlConfig(config));
  assert.ok(data.rows.length>0 && data.rows.length<=200 && Buffer.byteLength(JSON.stringify(data))<=100000);
  assert.ok(data.expires>Date.now() && data.truncated);
  assert.doesNotMatch(JSON.stringify(data),/555/);
});
test("K5 · scoped tool, pending until a person approves the exact request, no replay or credential echo",async()=>{
  let calls=0,level="draft";
  const db=new Database(()=>level,()=>{},async()=>{calls++;return {changed:1};});
  const secret="fake-only-sql";
  const map=new Map(),s={load:k=>map.get(k),save:(k,v)=>map.set(k,v)};
  const id="work-a";
  db.configure(s,id,{...config,auth:"sql",user:"tester",password:secret});
  const session=db.tools(s,id,"job",()=>true);
  const tools=draftTools({sql:session,log(){},hidden:[],get:()=>[],plan:{paths:[]}});
  assert.ok(tools.specs.some(x=>x.name==="hub_sql"));
  const pending=tools.call("hub_sql",change);
  const card=db.status(s,id).pending;
  assert.equal(card.query,change.query);
  assert.equal(calls,0);
  assert.ok(!JSON.stringify(db.status(s,id)).includes(secret));
  assert.throws(()=>db.answer("other",card.id,true));
  db.answer(id,card.id,true);
  assert.equal((await pending).success,true);
  assert.throws(()=>db.answer(id,card.id,true));
  level="read";
  assert.equal((await tools.call("hub_sql",change)).success,false);
  assert.equal(calls,1);
  level="draft";
  const stop=tools.call("hub_sql",change);
  db.stop("job");
  assert.equal((await stop).success,false);
  assert.equal(calls,1);
});

test("K5 · local Codex requests SQL from an approved draft, owner sees one card, rows stay out of the ledger",{skip:process.platform!=="win32"},async t=>{
  const {fixture}=await import("./draft-fixture.mjs");
  const {project,until}=await import("./run-world.mjs");
  const {writeFileSync}=await import("node:fs"),{join}=await import("node:path");
  const {hub,profile,cli,diag}=await fixture(t,{path:"src/price.ts",old:"export const price=25;",files:{"package.json":'{"name":"demo"}'}});
  writeFileSync(join(cli,"sql"),"yes");
  const d=hub.connector.desk;
  d.database.execute=async()=>({rows:[{Price:4201,Phone:51010}],writable:true});
  const opts={project,device:hub.log.device,folder:hub.connector.binding(project)};
  d.sql({...opts,action:"save",connection:config,confirmed:true});
  const {task}=await hub.dispatch({op:"run",project,id:crypto.randomUUID(),members:[profile.id],target:"cloud",text:"Update price"});
  const idle=()=>until(()=>!hub.runs.size,"room",300),rows=()=>hub.log.rows(task);
  await idle();
  await hub.dispatch({op:"grant",task,project,id:rows().findLast(x=>x.type==="plan").id,confirmed:true});
  await until(()=>hub.state(project,task).projectAccess?.sql || !hub.runs.size,"sql",300);
  const card=d.sql({...opts,action:"status"}).pending;
  assert.equal(card?.query,"SELECT * FROM dbo.Items",diag(task));
  d.sql({...opts,action:"answer",ticket:card.id,allow:true});
  await idle();
  assert.ok(rows().findLast(x=>x.type==="finish").ready,diag(task));
  assert.ok(rows().some(x=>x.type==="test" && x.text.includes("SQL")));
  assert.doesNotMatch(JSON.stringify(rows()),/"Price":4201|"Phone":51010/);
});

test("R227 · no system views, repeat indexes, or common secret columns",()=>{
  const c=sqlConfig({...config,mask:"ĐiệnThoại"});
  for(const source of ["sys.databases","Sys.sql_modules","INFORMATION_SCHEMA.TABLES","dbo.sysobjects"]){
    assert.throws(()=>sqlRequest({query:"SELECT * FROM "+source},c));
  }
  assert.match(sqlRequest({query:"SCHEMA dbo.Items"},c).statement,/Items/);
  const fields=["api_key","private_key","connection_string","mat_khau","pwd","ĐiệnThoại".normalize("NFD")];
  assert.doesNotMatch(JSON.stringify(sqlResult([Object.fromEntries(fields.map(k=>[k,"exposed"]))],c)),/exposed/);
});
