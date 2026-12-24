// A newly created, disposable instance only. Never use the default LocalDB.
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {execFileSync} from "node:child_process";
if(process.platform!=="win32")throw Error("Windows only");
const name="HubTrial_"+randomUUID().replaceAll("-",""),server="(localdb)\\"+name;
const run=(cmd,...args)=>execFileSync(cmd,args,{windowsHide:true,stdio:"pipe",timeout:60000});
const instance=(op,...args)=>run("SqlLocalDB.exe",op,name,...args);
instance("create");
try{
  instance("start");
  console.log("New isolated instance started");
  const {Database}=await import("../agent/database.mjs");
  const setup="CREATE TABLE dbo.Items(Id int NOT NULL PRIMARY KEY, Price int, Phone nvarchar(15)); INSERT INTO dbo.Items VALUES(1,20,N'555');";
  const ps="$ErrorActionPreference='Stop';$c=New-Object System.Data.SqlClient.SqlConnection 'Server="+server+";Database=tempdb;Integrated Security=true;Pooling=false';$c.Open();try{$cmd=$c.CreateCommand();$cmd.CommandText=\""+setup+"\";$cmd.ExecuteNonQuery()}finally{$c.Dispose()}";
  run("powershell.exe","-NoProfile","-NonInteractive","-EncodedCommand",Buffer.from(ps,"utf16le").toString("base64"));
  const db=new Database(()=>"draft",()=>{}),id="work-demo",map=new Map(),s={load:k=>map.get(k),save:(k,v)=>map.set(k,v)};
  db.configure(s,id,{server,database:"tempdb",label:"Thử",auth:"windows",mask:"Phone"});
  const call=db.tools(s,id,"job",()=>true);
  const ask=async(query,expected="",allow=true)=>{
    const p=call({query,expected});
    const card=db.status(s,id).pending;
    assert.equal(card.query,query);
    db.answer(id,card.id,allow);
    return JSON.parse(await p);
  };
  assert.match(JSON.stringify(await ask("SCHEMA")),/Items/);
  const read=()=>ask("SELECT * FROM dbo.Items");
  const change="UPDATE dbo.Items SET Price = 42 WHERE Id = 1";
  await assert.rejects(ask(change,"1",false));
  await assert.rejects(ask(change,"2"),/trả lại/);
  const before=await read();
  assert.equal(before.rows[0].Price,20);
  assert.doesNotMatch(JSON.stringify(before),/555/);
  assert.equal(before.writable,true);
  assert.equal((await ask(change,"1")).changed,1);
  assert.equal((await read()).rows[0].Price,42);
  assert.equal((await ask("ALTER TABLE dbo.Items ADD Score int NULL","-1")).changed,-1);
  assert.equal((await ask("INSERT INTO dbo.Items (Id, Price) VALUES (2, 7)","1")).changed,1);
  assert.equal((await ask("DELETE FROM dbo.Items WHERE Id = 2","1")).changed,1);
  const {fixture}=await import("../tests/draft-fixture.mjs"),{project,until}=await import("../tests/run-world.mjs");
  const cleanup=[];
  try{
    const {hub,profile,diag}=await fixture({after:f=>cleanup.push(f)},{path:"src/price.ts",old:"price=25",files:{}});
    const desk=hub.connector.desk,opts={project,folder:hub.connector.binding(project),device:hub.log.device};
    desk.sql({...opts,action:"save",confirmed:true,connection:{server,database:"tempdb",auth:"windows",mask:"Phone",label:"Thử"}});
    for(const kind of ["schema","read","mismatch","write"]){
      const {task}=await hub.dispatch({op:"run",project,id:randomUUID(),members:[profile.id],target:"cloud",text:"DBTrial-"+kind});
      await until(()=>hub.state(project,task).projectAccess?.sql || !hub.runs.size,"SQL card",400);
      const item=desk.sql({...opts,action:"status"}).pending;
      assert.ok(item,"Missing SQL proposal for "+kind);
      desk.sql({...opts,action:"answer",ticket:item.id,allow:true});
      await until(()=>!hub.runs.size,"room",400);
      assert.ok(hub.log.rows(task).some(x=>x.text?.includes("DB result received.")),diag(task));
      assert.equal((await read()).rows[0].Price,kind==="write"?43:42);
    }
    console.log("PASS mock Codex in local Desk: schema, read, rollback, approved update without file plan");
  }finally{for(const f of cleanup)await f();}
  console.log("PASS add nullable column, insert, delete");
  console.log("PASS schema, mask, privilege, decline, transaction rollback, approval, reread");
}finally{
  try{instance("stop","-k");}finally{instance("delete");console.log("Disposable instance deleted");}
}
