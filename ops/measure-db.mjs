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
  console.log("PASS add nullable column, insert, delete");
  console.log("PASS schema, mask, privilege, decline, transaction rollback, approval, reread");
}finally{
  try{instance("stop","-k");}finally{instance("delete");console.log("Disposable instance deleted");}
}
