import test from "node:test";
import assert from "node:assert/strict";
import { deflateSync } from "node:zlib";
import { PNG } from "pngjs";
import { convert,visual } from "../agent/document.mjs";
import { pack } from "../src/zip.ts";
import { world } from "./pair-world.mjs";
import { stable } from "../agent/log.mjs";
import { writeFileSync,mkdirSync,readFileSync } from "node:fs";
import { join } from "node:path";

const zip=async entries=>Buffer.from(await pack(Object.entries(entries).map(([path,text])=>({path,text}))).arrayBuffer());
const doc={
  "[Content_Types].xml":'<Types><Override PartName="/word/document.xml"/></Types>',
  "word/document.xml":'<w:document><w:p><w:t>Quán &amp; Hoa</w:t></w:p><w:br w:type="page"/><w:t>Mây</w:t></w:document>'
};
test("B3 · workbook order, shared strings, slide, document page break and CSV",async()=>{
  const book={"[Content_Types].xml":'<Types><Override PartName="/xl/workbook.xml"/></Types>',
    "xl/sharedStrings.xml":"<sst><si><t>Giá bán</t></si></sst>"};
  const ids=[3,1,2];
  book["xl/workbook.xml"]="<workbook>"+ids.map(i=>'<sheet name="Tên '+i+'" r:id="r'+i+'"/>').join("")+"</workbook>";
  book["xl/_rels/workbook.xml.rels"]="<Relationships>"+ids.map(i=>'<Relationship Id="r'+i+'" Target="worksheets/sheet'+i+'.xml"/>').join("")+"</Relationships>";
  for(const i of ids)book["xl/worksheets/sheet"+i+".xml"]='<worksheet><row><c r="A1" t="s"><v>0</v></c><c r="B1"><v>'+i+'</v></c></row></worksheet>';
  const table=await convert("giá.xlsx",await zip(book));
  assert.match(table.text,/Tên 3\nA1 Giá bán\nB1 3[\s\S]*Tên 1[\s\S]*Tên 2/);
  const slides={"[Content_Types].xml":'<Override PartName="/ppt/presentation.xml"/>',"ppt/presentation.xml":"<p:presentation/>",
    "ppt/slides/slide1.xml":"<a:p><a:t>Buổi sáng</a:t></a:p>"};
  assert.match((await convert("bài.pptx",await zip(slides))).text,/Trang 1\nBuổi sáng/);
  assert.match((await convert("a.docx",await zip(doc))).text,/Quán & Hoa[\s\S]*Trang 2.*\nMây/);
  assert.match((await convert("a.csv",Buffer.from("Tên,Giá\nBánh,10"))).text,/Trang tính CSV\nTên/);
});
test("B3 · compressed streams across twenty text pages",async()=>{
  let data="%PDF-1.4\n";
  for(let i=1;i<=20;i++){
    const stream=deflateSync(Buffer.from("BT (hello "+i+") Tj ET")).toString("latin1");
    data+=i+" 0 obj << /Type /Page /Contents "+(i+20)+" 0 R >> endobj\n"+(i+20)+" 0 obj << /Filter /FlateDecode >>stream\n"+stream+"\nendstream\nendobj\n";
  }
  const result=await convert("a.pdf",Buffer.from(data+"%%EOF","latin1"));
  assert.match(result.text,/Trang 20\nhello 20/);
});
test("B3 · reject forged extensions, corrupt, encrypted, macro, expansion, secrets and cancellation",async()=>{
  for (const [name,bytes] of [
    ["a.pdf",Buffer.from("%PDF-1.7\n/Encrypt\n%%EOF")],["a.docx",Buffer.from("invalid")],
    ["a.xlsx",await zip(doc)],["a.pptx",await zip({...doc,"ppt/vbaProject.bin":"fake"})],
    ["a.docx",await zip({...doc,"word/vbaProject.bin":"fake"})],
    ["a.pdf",Buffer.from("fake")],["a.csv",Buffer.from('password="1234567890abcdef"')],
    ["a.gif",Buffer.from("not a GIF")],["a.docx",Buffer.alloc(20000001)]])
    await assert.rejects(convert(name,bytes));
  const bomb=await zip(doc);
  bomb.writeUInt32LE(100000000,bomb.indexOf(Buffer.from([80,75,1,2]))+24);
  await assert.rejects(convert("a.docx",bomb));
  const controller=new AbortController();
  const waiting=convert("a.csv",Buffer.from("normal"),controller.signal);
  controller.abort();
  await assert.rejects(waiting,/dừng/);
});
test("B3 · only a fake vision adapter accepts a verified image envelope",async()=>{
  const png=PNG.sync.write(new PNG({width:2,height:1}));
  await assert.rejects(visual("a.png",png),/Chưa xác minh/);
  assert.equal(await visual("a.png",png,async({image})=>image.width),2);
  const bad=PNG.sync.write(new PNG({width:13000,height:1}));
  await assert.rejects(convert("a.png",bad),/Kích thước/);
});
test("B3 · extract a named document in a local room, no modification",async t=>{
  const {hub,root}=(await world(t)).machine("pc"),desk=hub.connector.desk;
  const p="abc",id=stable("workspace:"+p);
  mkdirSync(root,{recursive:true});
  hub.bindings[id]={folder:root};
  const original=await zip(doc),path=join(root,"Bản thử.docx");
  writeFileSync(path,original);
  await desk.inventory(p);
  const result=await desk.localContext([...desk.names.keys()][0],"Xem Bản thử.docx",{});
  assert.match(result.attached,/Quán & Hoa/);
  assert.deepEqual(readFileSync(path),original);
});
