// The way back of a save and of a window with full rights, when something goes
// wrong in the middle. Made-up files only.
import test from "node:test";
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {existsSync,mkdirSync,mkdtempSync,readdirSync,readFileSync,renameSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {beginDirect,diskDrop,diskSave,diskUndo,finishDirect,restoreDirect} from "../agent/disk-changes.mjs";
import {decodeFile,encodeFile,refreshCopy,view} from "../agent/disk-project.mjs";

const win={skip:process.platform!=="win32"},id="work-p",project="p";
function place(t){
  const home=mkdtempSync(join(tmpdir(),"hub-return-"));
  t.after(()=>rmSync(home,{recursive:true,force:true,maxRetries:8}));
  const folder=join(home,"root"),store=join(home,"store"),map=new Map();
  mkdirSync(folder);mkdirSync(store);
  const s={actor:"a",root:store,load:(k,v)=>structuredClone(map.get(k) ?? v),save:(k,v)=>{s.saving?.(k,v);map.set(k,structuredClone(v));},disk:async()=>view(folder)};
  const desk={actor:"a",place:()=>({project,folder}),hub:{connector:{mirror:{keep(){},approved(){},enabled:()=>false}}}};
  const put=(path,text)=>{mkdirSync(join(folder,path,".."),{recursive:true});writeFileSync(join(folder,path),text);};
  const get=path=>readFileSync(join(folder,path),"utf8");
  function draft(files){
    const now=view(folder),at=p=>now.metadata.get(p)?.stamp;
    const d={id:"j",ready:true,open:[],base:now.version,plan:{hubTools:true,disk:true,untested:"demo",paths:["src/"],testInputs:[]},
      files:files.map(f=>({stamp:at(f.from||f.path),before:now.files.find(x=>x.path===f.path)?.text ?? null,...f}))};
    s.save("drafts-p",[d]);
    return d;
  }
  const save=()=>diskSave(desk,s,id,"j",s.load("drafts-p",[])[0],true,{});
  return {folder,store,map,s,desk,put,get,draft,save,undo:()=>diskUndo(desk,s,id,s.load("saves-p")[0],s.load("saves-p"))};
}
// Another program has the file open for reading, and does not let anybody replace it.
async function hold(t,file){
  const p=spawn(join(process.env.SystemRoot,"System32/WindowsPowerShell/v1.0/powershell.exe"),["-NoProfile","-NonInteractive","-Command",
    "$f=[IO.File]::Open($env:HELD,'Open','Read','Read');[Console]::WriteLine('held');$null=[Console]::ReadLine();$f.Dispose()"],
    {env:{...process.env,HELD:file},windowsHide:true,stdio:["pipe","pipe","ignore"]});
  t.after(()=>p.kill());
  await once(p.stdout,"data");
  return async()=>{p.stdin.end("\n");await once(p,"close");};
}

test("a held file stops the save, everything goes back, and the next press saves",win,async t=>{
  const w=place(t);
  w.put("src/a.vb","a1");w.put("src/b.vb","b1");
  w.draft([{path:"src/a.vb",after:"a2"},{path:"src/b.vb",after:"b2"}]);
  const free=await hold(t,join(w.folder,"src/b.vb"));
  await assert.rejects(w.save());
  assert.deepEqual([w.get("src/a.vb"),w.get("src/b.vb"),w.s.load("saves-p",[]).length],["a1","b1",0]);
  await free();
  await w.save();
  assert.deepEqual([w.get("src/a.vb"),w.get("src/b.vb")],["a2","b2"]);
  w.undo();
  assert.deepEqual([w.get("src/a.vb"),w.get("src/b.vb")],["a1","b1"]);
});
test("a PC that goes off in the middle of a save: the next press puts back and saves, or throws away",async t=>{
  for(const end of ["save","drop"]){
    const w=place(t),asset=Buffer.concat([Buffer.alloc(5e6,7),Buffer.from([0])]);
    w.put("src/a.vb","a1");w.put("src/tex.asset",asset);w.put("src/b.vb","b1");
    w.draft([{path:"src/new/n.vb",after:"n"},{path:"src/a.vb",after:"a2"},{path:"src/tex.asset",action:"delete",after:null},{path:"src/b.vb",after:"b2"}]);
    // The state on disk at that moment: the record is there, half of the files are written.
    let record;
    w.s.saving=(k,v)=>{if(k==="saves-p" && v[0]?.partial){record=structuredClone(v);w.s.saving=undefined;}};
    const blocks=new Map();
    await w.save();
    assert.ok(record[0].partial);
    w.undo();
    for(const [k,v] of w.map)if(k.startsWith("asset-"))blocks.set(k,v);
    w.draft([{path:"src/new/n.vb",after:"n"},{path:"src/a.vb",after:"a2"},{path:"src/tex.asset",action:"delete",after:null},{path:"src/b.vb",after:"b2"}]);
    w.s.save("saves-p",record);
    w.put("src/new/n.vb","n");w.put("src/a.vb","a2");rmSync(join(w.folder,"src/tex.asset"));
    writeFileSync(join(w.folder,"src/b.vb.01234567-89ab-cdef-0123-456789abcdef.tmp"),"half");
    if(end==="drop"){
      diskDrop(w.desk,w.s,id,"j");
      assert.deepEqual(readdirSync(join(w.folder,"src")).sort(),["a.vb","b.vb","tex.asset"]);
      assert.deepEqual([w.get("src/a.vb"),w.get("src/b.vb")],["a1","b1"]);
      assert.ok(readFileSync(join(w.folder,"src/tex.asset")).equals(asset));
      assert.equal(w.s.load("saves-p").length,0);
    }else{
      await w.save();
      assert.deepEqual([w.get("src/a.vb"),w.get("src/b.vb"),w.get("src/new/n.vb")],["a2","b2","n"]);
      assert.equal(existsSync(join(w.folder,"src/tex.asset")),false);
      w.undo();
      assert.ok(readFileSync(join(w.folder,"src/tex.asset")).equals(asset));
    }
  }
});
test("what a build puts beside a new file does not keep the undo from working",async t=>{
  const w=place(t);
  w.put("src/a.cs","a1");
  w.draft([{path:"src/new/B.cs",after:"b"},{path:"src/a.cs",after:"a2"}]);
  await w.save();
  w.put("src/new/B.cs.meta","unity");
  w.undo();
  assert.equal(w.get("src/a.cs"),"a1");
  assert.deepEqual(readdirSync(join(w.folder,"src/new")),["B.cs.meta"]);
});
test("undo after full rights: another spelling, a folder instead of a file, and files the owner changed",async t=>{
  const w=place(t);
  w.put("Tax.vb","tax");w.put("b.vb","b1");w.put("c.vb","c1");w.put("note","text");w.put("dir/x.vb","x1");
  beginDirect(w.s,"p",w.folder);
  renameSync(join(w.folder,"Tax.vb"),join(w.folder,"tax.vb"));
  w.put("b.vb","ruined");w.put("c.vb","c2");
  rmSync(join(w.folder,"note"));w.put("note/deep/y.vb","y");
  rmSync(join(w.folder,"dir"),{recursive:true});w.put("dir","now a file");
  finishDirect(w.s,"p",w.folder,w.s.load("direct-p").files);
  w.put("c.vb","mine");
  assert.throws(()=>restoreDirect(w.desk,w.s,"p",w.folder),/đã đổi sau khi AI làm: c\.vb/);
  assert.equal(w.get("b.vb"),"ruined");
  restoreDirect(w.desk,w.s,"p",w.folder,true);
  assert.deepEqual(readdirSync(w.folder).sort(),["Tax.vb","b.vb","c.vb","dir","note"]);
  assert.deepEqual([w.get("Tax.vb"),w.get("b.vb"),w.get("c.vb"),w.get("note"),w.get("dir/x.vb")],["tax","b1","mine","text","x1"]);
  assert.throws(()=>restoreDirect(w.desk,w.s,"p",w.folder),/Không có mốc/);
});
test("passwords in the settings of a .NET program are masked, everything else stays readable",()=>{
  const secret=["Hoadon2026x","Kho#8812","Dai&amp;Ly77","A1B2C3D4E5F60718","ak93kd02kd","Tach9931"];
  const source=`<configuration>
  <appSettings>
    <add key="SmtpPassword" value="${secret[0]}" />
    <add name='DbPassword' value='${secret[1]}'/>
    <add key="ApiKey" value="${secret[4]}" />
    <add key="PageSize" value="50" /><add key="KeyboardLayout" value="vietnam1" />
    <add key="MinPasswordLength" value="12" /><add key="RequirePassword" value="true" />
  </appSettings>
  <setting name="GatePassword" serializeAs="String"><value>${secret[2]}</value></setting>
  <smtp><password>${secret[5]}</password></smtp>
  <machineKey validationKey="${secret[3]}" validation="SHA1" />
</configuration>`;
  const data=Buffer.from(source),doc=decodeFile(data,"Web.config");
  for(const s of secret)assert.ok(!doc.text.includes(s),s);
  assert.equal(doc.secrets.length,secret.length);
  for(const s of ["vietnam1",'"50"','"12"','"true"','"SHA1"'])assert.ok(doc.text.includes(s),s);
  assert.ok(encodeFile(doc,doc.text).equals(data));
});
test("line ends of a large file are kept at once, a tone and its letter read as one sign",()=>{
  const text="Dim a = 1\r\n".repeat(90000),doc=decodeFile(Buffer.from(text),"a.vb"),at=performance.now();
  assert.ok(encodeFile(doc,text.replaceAll("\r\n","\n")).equals(Buffer.from(text)));
  const mixed=text+"x\n",other=decodeFile(Buffer.from(mixed),"a.vb");
  assert.ok(encodeFile(other,mixed).equals(Buffer.from(mixed)));
  assert.ok(performance.now()-at<2000);
  const old=Buffer.from([0x54,0x69,0xea,0xec,0x6e,0x20,0x68,0x61,0x6e,0x67]); // "Tiếng" with a separate tone, windows-1258
  const read=decodeFile(old,"a.vb");
  assert.equal(read.encoding,"windows-1258");
  assert.equal(read.text,read.text.normalize("NFC"));
  assert.ok(encodeFile(read,read.text).equals(old));
});
test("more text than an AI can read goes along like a picture, and a copy that was stopped is swept",t=>{
  const w=place(t),cache=join(w.store,"copy");
  w.put("a.vb","a");w.put("old/b.vb","b");w.put("backup.sql","insert 1;\n".repeat(2.2e6));
  const first=view(w.folder,cache,refreshCopy(w.folder,cache));
  assert.deepEqual(first.files.map(f=>f.path).sort(),["a.vb","old/b.vb"]);
  assert.ok(first.metadata.get("backup.sql").binary);
  writeFileSync(join(cache,"old/.copy-01234567-89ab-cdef-0123-456789abcdef"),"x");
  writeFileSync(join(cache,".copy-01234567-89ab-cdef-0123-456789abcdef"),"x");
  renameSync(join(w.folder,"old"),join(w.folder,"new"));
  assert.deepEqual(view(w.folder,cache,refreshCopy(w.folder,cache)).files.map(f=>f.path).sort(),["a.vb","new/b.vb"]);
  assert.deepEqual(readdirSync(cache).sort(),["a.vb","backup.sql","new"]);
});
