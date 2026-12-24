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

test("R36 · mixed documents, NFC and explicit page selection on long text",async t=>{
  const {hub,root}=(await world(t)).machine("pc"),desk=hub.connector.desk;
  const p="mixed",id=stable("workspace:"+p);
  mkdirSync(root,{recursive:true});hub.bindings[id]={folder:root};
  writeFileSync(join(root,"giá.csv".normalize("NFD")),"bánh\n".repeat(9000)+"cuối bảng");
  writeFileSync(join(root,"bad.pdf"),"fake");
  await desk.inventory(p);
  const ask=q=>desk.localContext([...desk.names.keys()][0],q,{});
  const first=await ask("giá.csv bad.pdf");
  assert.match(first.attached,/bánh/);
  assert.match(first.attached,/bad.pdf.*hỏng/i);
  assert.match((await ask("giá.csv phần 3")).attached,/cuối bảng/);
  assert.match((await ask("giá.csv phần 3".normalize("NFD"))).attached,/cuối bảng/);
});
test("R37 R39 · reject disguised structures, XML expansion and locked files with reasons",async()=>{
  const gif=Buffer.alloc(30);gif.write("GIF89a");gif[6]=gif[8]=1;gif[13]=44;gif[29]=59;
  const web=Buffer.alloc(40);web.write("RIFF");web.writeUInt32LE(32,4);web.write("WEBPVP8X",8);web[16]=10;
  for (const [name,data] of [["bad.gif",gif],["bad.webp",web]])await assert.rejects(convert(name,data),/hỏng/);
  await assert.rejects(convert("a.docx",Buffer.from("d0cf11e0a1b11ae1","hex")),/mật khẩu/);
  await assert.rejects(convert("a.pdf",Buffer.from("%PDF-1.5\n/Encr#79pt\n%%EOF")),/mật khẩu/);
  await assert.rejects(convert("a.pdf",Buffer.from("%PDF-1.5\n/Java#53cript\n%%EOF")),/mã thực thi/);
  await assert.rejects(convert("a.docx",await zip({...doc,"word/x.xml":'<!DOCTYPE a [<!ENTITY x "X">]>'})),/mã thực thi/);
  await assert.rejects(convert("a.docx",await zip({...doc,"word/vbaProject.bin":"a"})),/mã thực thi/);
});
test("R37 · correctly ordered UTF-16 page content and empty cover",async()=>{
  const body="%PDF-1.7\n1 0 obj <</Type /Pages /Kids [3 0 R 2 0 R]>> endobj\n2 0 obj <</Type /Page /Contents 4 0 R>> endobj\n3 0 obj <</Type /Page>> endobj\n4 0 obj <<>>stream\nBT <FEFF005601B01EDD006E> Tj ET\nendstream endobj\n%%EOF";
  assert.match((await convert("a.pdf",Buffer.from(body))).text,/Trang 2\nVườn/);
});
test("R38 · fake image transport strips descriptive metadata",async()=>{
  const {crc32}=await import("node:zlib");
  const png=PNG.sync.write(new PNG({width:1,height:1}));
  const data=Buffer.from("tEXtTitle\0private");
  const chunk=Buffer.alloc(data.length+8);
  chunk.writeUInt32BE(data.length-4);data.copy(chunk,4);chunk.writeUInt32BE(crc32(data),chunk.length-4);
  const bytes=Buffer.concat([png.subarray(0,33),chunk,png.subarray(33)]);
  await visual("x.png",bytes,async value=>assert.ok(!value.bytes.includes("private")));
});

import AdmZip from "adm-zip";
test("R39 · a real high-ratio deflate stream is refused before expansion",async()=>{
  const z=new AdmZip();
  for(const [k,v] of Object.entries(doc)) z.addFile(k,Buffer.from(v));
  z.addFile("word/notes.xml",Buffer.alloc(3000000,65));
  const b=z.toBuffer();
  assert.ok(b.length<10000);
  await assert.rejects(convert("a.docx",b),/quá lớn/);
});
test("R39 · GIF image descriptor and trailer",async()=>{
  const data=Buffer.from("R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==","base64");
  assert.equal((await convert("a.gif",data)).width,1);
});

test("R37 · active content and compound filters stay out",async()=>{
  for (const tag of ["/AA","/XFA","/EmbeddedFiles","/Filter [/FlateDecode /ASCIIHexDecode]"]) {
    const file=Buffer.from("%PDF-1.4\n1 0 obj <</Type /Page "+tag+">> endobj\n%%EOF");
    await assert.rejects(convert("a.pdf",file),/thực thi|hỗ trợ/);
  }
});
test("R41 · two blank pages, absolute slide target and presentation order",async()=>{
  const blank="%PDF-1.7\n1 0 obj <</Type /Pages /Kids [3 0 R 2 0 R]>> endobj\n2 0 obj <</Type /Page>> endobj\n3 0 obj <</Type /Page>> endobj\n%%EOF";
  assert.match((await convert("x.pdf",Buffer.from(blank))).text,/Trang 2/);
  const data=await zip({"[Content_Types].xml":'<Override PartName="/ppt/presentation.xml"/>',
    "ppt/presentation.xml":'<p:presentation><p:sldId r:id="b"/><p:sldId r:id="a"/></p:presentation>',
    "ppt/_rels/presentation.xml.rels":'<Relationship Id="b" Target="/ppt/slides/slide2.xml"/><Relationship Id="a" Target="slides/slide1.xml"/>',
    "ppt/slides/slide1.xml":"<a:p>one</a:p>","ppt/slides/slide2.xml":"<a:p>two &AMP; &#X41;</a:p>"});
  assert.match((await convert("test.pptx",data)).text,/Trang 1\ntwo & A\nTrang 2\none/);
});
test("R42 · byte arrays are accepted by the fake adapter",async()=>{
  const a=new Uint8Array(PNG.sync.write(new PNG({width:1,height:1})));
  await visual("a.png",a,({bytes})=>assert.ok(Buffer.isBuffer(bytes)));
});

test("R37 R43 · embedded file denied, unrelated picture filter accepted",async()=>{
  const pdf=obj=>Buffer.from("%PDF-1.5\n1 0 obj <</Type /Page /Contents 2 0 R>> endobj\n2 0 obj <<>>stream\nBT (sample) Tj ET\nendstream endobj\n3 0 obj <<"+obj+">> endobj\n%%EOF");
  assert.match((await convert("a.pdf",pdf("/Subtype /Image /Filter /DCTDecode"))).text,/sample/);
  await assert.rejects(convert("a.pdf",pdf("/Subtype /FileAttachment /FS <</Type /Filespec /EF <</F 2 0 R>>>>")),/thực thi/);
});

test("N14 · a PDF printed by Edge has readable text or an accurate format warning", async () => {
  const { chromium } = await import("playwright-core");
  const browser = await chromium.launch({ channel:"msedge" });
  try {
    const page = await browser.newPage();
    await page.setContent('<meta charset="utf-8"><h1>Quán Mây</h1><p>Giá cà phê 25</p>');
    const bytes = await page.pdf();
    assert.match(bytes.toString("latin1"), /\/ToUnicode|\/ObjStm/);
    try {
      assert.match((await convert("quán.pdf", bytes)).text, /Quán Mây[\s\S]*Giá cà phê 25/);
    } catch (e) {
      assert.equal(e.message, "Hub chưa đọc được loại PDF này, hãy lưu thành DOCX hoặc dán chữ");
    }
  } finally { await browser.close(); }
});

test("N14 · print settings and chart data do not replace Office text", async t => {
  const book = {
    "[Content_Types].xml":'<Override PartName="/xl/workbook.xml"/>',
    "xl/workbook.xml":'<workbook><sheet name="Giá" r:id="r1"/></workbook>',
    "xl/_rels/workbook.xml.rels":'<Relationship Id="r1" Target="worksheets/sheet1.xml"/>',
    "xl/worksheets/sheet1.xml":'<worksheet><row><c r="A1"><v>25</v></c></row></worksheet>',
    "xl/printerSettings/printerSettings1.bin":"ignored"
  };
  const slides = {"[Content_Types].xml":'<Override PartName="/ppt/presentation.xml"/>',
    "ppt/presentation.xml":"<p:presentation/>", "ppt/slides/slide1.xml":"<a:p><a:t>Doanh thu</a:t></a:p>"};
  for (const [name, content, pattern] of [
    ["giá.xlsx", book, /A1 25/],
    ["quán.docx", {...doc, "word/embeddings/data.xlsx":"ignored"}, /Quán & Hoa/],
    ["bài.pptx", {...slides, "ppt/embeddings/data.xlsx":"ignored"}, /Doanh thu/]
  ]) await t.test(name, async () => {
    const {text} = await convert(name, await zip(content));
    assert.match(text, pattern);
    assert.doesNotMatch(text, /ignored/);
  });
});
