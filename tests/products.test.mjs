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
  await assert.rejects(media.video(data));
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

import {convert} from "../agent/document.mjs";
import {deflateSync} from "node:zlib";
test("R267 · accept two compressed streams with NUL, reject secrets in metadata and decoded content",async()=>{
  function pdf(metadata="",comment=""){
    let body="%PDF-1.4\n"+metadata+"\n";
    for(let i=1;i<=2;i++){
      const stream=deflateSync(Buffer.from(comment+"\nBT (Page "+i+") Tj ET"),{level:0});
      assert.ok(stream.includes(0));
      body+=i+" 0 obj << /Type /Page /Contents "+(i+2)+" 0 R >> endobj\n"+(i+2)+" 0 obj << /Filter /FlateDecode >>stream\n"+stream.toString("latin1")+"\nendstream\nendobj\n";
    }
    return convert("doc.pdf",Buffer.from(body+"%%EOF","latin1"),undefined,true);
  }
  assert.match((await pdf()).text,/Page 2/);
  const marker='% password="demo_23456789"';
  await assert.rejects(pdf(marker),/khóa/);
  await assert.rejects(pdf("",marker),/khóa/);
});
test("R268 · reject embedded and active Office parts even when the extension is XML",async()=>{
  for(const path of ["word/activeX/entry.xml","word/embeddings/file.xml","word/printerSettings/_rels/part.rels"]){
    const bytes=Buffer.from(await pack([
      {path:"[Content_Types].xml",text:'<Types><Override PartName="/word/document.xml"/></Types>'},
      {path:"word/document.xml",text:"<w:document><w:t>Trial</w:t></w:document>"},
      {path,text:"<node/>"}
    ]).arrayBuffer());
    await assert.rejects(convert("trial.docx",bytes,undefined,true),/mã thực thi/);
  }
});

test("R270 · check all product PDF data before grouping pages by id",async()=>{
  const marker='% password="demo_23456789"';
  const bytes=deflateSync(Buffer.from(marker)).toString("latin1");
  const parts=[
    "% sample stream\n"+marker,
    "5 0 obj << >>#73tream\n"+marker+"\nendstream\nendobj",
    "5 0 obj << /Subtype /Image >>stream\n"+marker+"\nendstream\nendobj",
    ...["5 0","5 2"].map(id=>id+" obj << /Filter /FlateDecode >>stream\n"+bytes+"\nendstream\nendobj\n5 0 obj << >> endobj")
  ];
  for(const part of parts){
    const pdf="%PDF-1.4\n"+part+"\n1 0 obj << /Type /Page /Contents 2 0 R >> endobj\n2 0 obj << >>stream\nBT (Trial) Tj ET\nendstream\nendobj\n%%EOF";
    await assert.rejects(convert("test.pdf",Buffer.from(pdf,"latin1"),undefined,true),/khóa/);
  }
});

test("R272 · unsupported stream syntax, combined filters and decode parameters fail closed",async()=>{
  const pdf=(options,gap)=>{
    const stream=deflateSync(Buffer.from("sample")).toString("latin1");
    return convert("sample.pdf",Buffer.from("%PDF-1.4\n1 0 obj << /Type /Page >> endobj\n8 2 obj << "+options+" >>stream"+gap+stream+"\nendstream\nendobj\n%%EOF","latin1"),undefined,true);
  };
  await assert.rejects(pdf("/Filter /FlateDecode"," \r"));
  await assert.rejects(pdf("/Filter /FlateDecode","\t\n"));
  await assert.rejects(pdf("/Filter /FlateDecode /Filter /FlateDecode","\n"));
  await assert.rejects(pdf("/Filter /FlateDecode /DecodeParms << /Predictor 1 >>","\n"));
});
