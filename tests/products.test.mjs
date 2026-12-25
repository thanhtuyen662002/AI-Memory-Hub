import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {mkdtempSync,readFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {pack} from "../src/zip.ts";
import {roomPictures,picture,eraseAttachments} from "../agent/attachments.mjs";
const zip=async(path,text)=>Buffer.from(await pack([{path,text}]).arrayBuffer()).toString("base64");
test("K9 · isolated product, owner-only local shelf, no overwrite, drop with chat",async t=>{
  const dir=mkdtempSync(join(tmpdir(),"hub-shelf-")),task=randomUUID(),msg=randomUUID(),project="Demo";
  t.after(()=>rmSync(dir,{recursive:true,force:true,maxRetries:5}));
  const log={dir,key:Buffer.alloc(32,5),events:new Map([[msg,{type:"user",task,project}]])};
  const media=roomPictures(log,project,task,msg,()=>true);
  const data=await zip("note.txt","Cà phê");
  await media.product("report.zip",data);
  await assert.rejects(media.product("report.docx",data));
  await assert.rejects(media.product("report.zip",await zip("secret.exe","Demo")));
  await assert.rejects(media.product("report.zip",await zip("note.txt","DB_PASSWORD=Demo123456")));
  const list=()=>picture(log,project,task,{msg,action:"list"}).items;
  const [f]=list();
  assert.equal(list().length,1);
  assert.equal(f.name,"report.zip");
  assert.deepEqual(picture(log,"Other",task,{msg,action:"list"}).items,[]);
  const save=()=>picture(log,project,task,{action:"save",msg,ref:f.id},dir);
  assert.equal(save().path,"report.zip");
  assert.equal(readFileSync(join(dir,"report.zip")).toString("base64"),data);
  assert.throws(save);
  eraseAttachments(log,task);
  assert.equal(list().length,0);
});
test("K9 · Office sheets, slides, text and a basic PDF go through the local product reader",async t=>{
  const dir=mkdtempSync(join(tmpdir(),"hub-products-")),task=randomUUID(),msg=randomUUID(),project="Demo";
  t.after(()=>rmSync(dir,{recursive:true,force:true,maxRetries:5}));
  const log={dir,key:Buffer.alloc(32,8),events:new Map([[msg,{type:"user",task,project}]])};
  const media=roomPictures(log,project,task,msg,()=>true);
  const doc=async(path,text,other={})=>Buffer.from(await pack(Object.entries({
    "[Content_Types].xml":'<Types><Override PartName="/'+path+'"/></Types>',[path]:text,...other
  }).map(([path,text])=>({path,text}))).arrayBuffer()).toString("base64");
  const book=await doc("xl/workbook.xml",'<workbook><sheet name="Giá" r:id="a"/></workbook>',{
    "xl/_rels/workbook.xml.rels":'<Relationships><Relationship Id="a" Target="worksheets/sheet1.xml"/></Relationships>',
    "xl/worksheets/sheet1.xml":'<worksheet><row><c r="A1"><v>2</v></c><c r="B1"><f>A1*2</f><v>4</v></c></row></worksheet>'
  });
  await media.product("Bảng.xlsx",book);
  await media.product("Bài.docx",await doc("word/document.xml","<w:document><w:p><w:t>Đà Nẵng</w:t></w:p></w:document>"));
  await media.product("Bài.pptx",await doc("ppt/presentation.xml","<p:presentation/>",{"ppt/slides/slide1.xml":"<a:p><a:t>Đà Nẵng</a:t></a:p>"}));
  const pdf="%PDF-1.4\n1 0 obj << /Type /Page /Contents 2 0 R >> endobj\n2 0 obj << >>stream\nBT <FEFF011000E0> Tj ET\nendstream\nendobj\n%%EOF";
  await media.product("trial.pdf",Buffer.from(pdf).toString("base64"));
  await assert.rejects(media.product("bad.pdf",Buffer.from(pdf.replace("/Page","/OpenAction /Page")).toString("base64")));
  assert.equal(picture(log,project,task,{action:"shelf"}).items.length,4);
});
