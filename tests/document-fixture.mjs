// Invented documents, made the way real programs make them.
import { deflateSync } from "node:zlib";
import { pack } from "../src/zip.ts";

export const zip = async (entries) => Buffer.from(await pack(Object.entries(entries).map(([path, text]) => ({ path, text }))).arrayBuffer());
// Like Word and Edge write it: glyph numbers, a table that says which letters they
// are, everything packed. A page without words is one that was only scanned.
export function pdf(pages, more = "") {
  const glyphs = [...new Set(pages.join(""))].filter((c) => c !== "\n"), hex = (n) => n.toString(16).padStart(4, "0"), objects = [];
  const stream = (text) => {
    const data = deflateSync(Buffer.from(text, "latin1")).toString("latin1");
    return "<< /Length " + data.length + " /Filter /FlateDecode >>\nstream\n" + data + "\nendstream";
  };
  const map = "/CIDInit /ProcSet findresource begin 12 dict begin begincmap /CMapType 2 def 1 begincodespacerange <0000> <FFFF> endcodespacerange\n" +
    glyphs.map((c, i) => "1 beginbfchar <" + hex(i + 1) + "> <" + hex(c.charCodeAt(0)) + "> endbfchar").join("\n") + "\nendcmap end end";
  objects[1] = "<< /Type /Catalog /Pages 2 0 R " + more + ">>";
  objects[2] = "<< /Type /Pages /Count " + pages.length + " /Kids [" + pages.map((_, i) => 7 + i * 2 + " 0 R").join(" ") + "] >>";
  objects[3] = "<< /Type /Font /Subtype /Type0 /BaseFont /Thu /Encoding /Identity-H /DescendantFonts [4 0 R] /ToUnicode 6 0 R >>";
  objects[4] = "<< /Type /Font /Subtype /CIDFontType2 /BaseFont /Thu /CIDSystemInfo << /Registry (Adobe) /Ordering (Identity) /Supplement 0 >> /DW 500 /FontDescriptor 5 0 R >>";
  objects[5] = "<< /Type /FontDescriptor /FontName /Thu /Flags 4 /FontBBox [0 0 1000 1000] /ItalicAngle 0 /Ascent 800 /Descent -200 /CapHeight 700 /StemV 80 >>";
  objects[6] = stream(map);
  for (const [i, text] of pages.entries()) {
    objects[7 + i * 2] = "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 3 0 R >> >> /Contents " + (8 + i * 2) + " 0 R >>";
    objects[8 + i * 2] = stream(text ? "BT /F1 12 Tf 14 TL 50 790 Td " + text.split("\n").map((l) => "<" + [...l].map((c) => hex(glyphs.indexOf(c) + 1)).join("") + "> Tj T*").join(" ") + " ET" : "0 0 m 100 100 l S");
  }
  let out = "%PDF-1.7\n";
  const at = [];
  for (let i = 1; i < objects.length; i++) {
    at[i] = out.length;
    out += i + " 0 obj\n" + objects[i] + "\nendobj\n";
  }
  const from = out.length;
  out += "xref\n0 " + objects.length + "\n0000000000 65535 f \n" + at.slice(1).map((n) => String(n).padStart(10, "0") + " 00000 n \n").join("") +
    "trailer << /Size " + objects.length + " /Root 1 0 R >>\nstartxref\n" + from + "\n%%EOF";
  return Buffer.from(out, "latin1");
}
const p = (text, style = "") => "<w:p>" + (style && '<w:pPr><w:pStyle w:val="' + style + '"/></w:pPr>') + "<w:r><w:t>" + text + "</w:t></w:r></w:p>";
export const docx = (body) => zip({
  "[Content_Types].xml": '<Types><Override PartName="/word/document.xml"/></Types>',
  "word/document.xml": '<w:document xmlns:w="w"><w:body>' + body + "</w:body></w:document>",
});
export const wordFile = () => docx(
  p("Quy trình bán hàng", "Heading1") + p("Bước một: lập đơn &amp; báo giá.") +
  "<w:tbl><w:tr><w:tc>" + p("Vai trò") + "</w:tc><w:tc>" + p("Việc") + "</w:tc></w:tr><w:tr><w:tc>" + p("Kế toán") + "</w:tc><w:tc>" + p("Xuất hóa đơn") + "</w:tc></w:tr></w:tbl>" +
  '<w:p><w:del w:id="1"><w:r><w:delText>Câu đã bỏ</w:delText></w:r></w:del><w:r><w:t>Câu còn lại</w:t></w:r></w:p>' +
  '<w:p><w:r><w:br w:type="page"/></w:r></w:p>' + p("Đổi trả trong bảy ngày."));
export const excelFile = () => zip({
  "[Content_Types].xml": '<Types><Override PartName="/xl/workbook.xml"/></Types>',
  "xl/workbook.xml": '<workbook><sheets><sheet name="Bảng giá" sheetId="1" r:id="r1"/></sheets></workbook>',
  "xl/_rels/workbook.xml.rels": '<Relationships><Relationship Id="r1" Target="worksheets/sheet1.xml"/></Relationships>',
  "xl/sharedStrings.xml": "<sst><si><t>Tên hàng</t></si><si><t>Trà đào</t></si><si><t>Ngày áp dụng</t></si></sst>",
  "xl/styles.xml": '<styleSheet><numFmts><numFmt numFmtId="170" formatCode="dd/mm/yyyy"/></numFmts><cellXfs><xf numFmtId="0"/><xf numFmtId="170"/></cellXfs></styleSheet>',
  "xl/worksheets/sheet1.xml": '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="inlineStr"><is><t>Giá</t></is></c><c r="C1" t="s"><v>2</v></c></row>' +
    '<row r="3"><c r="A3" t="s"><v>1</v></c><c r="B3"><f>1+2</f><v>35000</v></c><c r="C3" s="1"><v>46023</v></c><c r="D3"/></row></sheetData></worksheet>',
});
export const slideFile = () => zip({
  "[Content_Types].xml": '<Override PartName="/ppt/presentation.xml"/>',
  "ppt/presentation.xml": '<p:presentation><p:sldIdLst><p:sldId id="1" r:id="b"/><p:sldId id="2" r:id="a"/></p:sldIdLst></p:presentation>',
  "ppt/_rels/presentation.xml.rels": '<Relationships><Relationship Id="a" Target="slides/slide1.xml"/><Relationship Id="b" Target="slides/slide2.xml"/></Relationships>',
  "ppt/slides/slide1.xml": "<a:p><a:t>Trang sau</a:t></a:p>",
  "ppt/slides/slide2.xml": "<a:p><a:t>Lối chơi</a:t></a:p>",
  "ppt/slides/_rels/slide2.xml.rels": '<Relationships><Relationship Id="n" Target="../notesSlides/notesSlide1.xml"/></Relationships>',
  "ppt/notesSlides/notesSlide1.xml": "<p:sp><a:p><a:t>Nhấn mạnh phần xây nhà</a:t></a:p></p:sp>",
});
