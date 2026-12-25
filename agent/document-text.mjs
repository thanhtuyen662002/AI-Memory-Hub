// The words of a document for the shared memory: with its pages, headings and
// tables, so that an AI can tell where something stands. Runs inside the worker
// of document.mjs. No scripts, no network, nothing embedded is opened.
export const scanned = "PDF này chỉ có ảnh chụp trang giấy, chưa có chữ để đọc. Hãy xuất lại từ phần mềm gốc hoặc dùng bản đã nhận dạng chữ (OCR).";
export const locked = "Không mở tài liệu có mật khẩu.";
export const broken = "Tệp hỏng, sai đuôi hoặc có cấu trúc chưa hỗ trợ.";
const check = (ok, reason = broken) => {
  if (!ok) throw Error(reason);
};
const entities = { lt: "<", gt: ">", quot: '"', amp: "&", apos: "'" };
const plain = (s) => s.replace(/<[^>]+>/g, "").replace(/&(lt|gt|quot|amp|apos|#x[\da-f]+|#\d+);/gi, (_, x) => {
  if (x[0] !== "#") return entities[x.toLowerCase()];
  const n = x[1].toLowerCase() === "x" ? parseInt(x.slice(2), 16) : +x.slice(1);
  return n > 0 && n < 0x110000 ? String.fromCodePoint(n) : "";
});
const attr = (s, n) => plain(new RegExp("(?:^|\\s)" + n + "\\s*=\\s*[\"']([^\"']*)[\"']").exec(s)?.[1] || "");
const tidy = (s) => s.replace(/[ \t\u00a0]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
const relations = (xml) => new Map([...(xml || "").matchAll(/<Relationship\b[^>]*>/g)].map(([s]) => [attr(s, "Id"), attr(s, "Target")]));

export async function pdfText(bytes) {
  // Only needed to draw a page, which never happens here.
  for (const name of ["DOMMatrix", "Path2D", "ImageData"]) globalThis[name] ??= class {};
  const warn = console.warn;
  console.warn = () => {};
  try {
    globalThis.pdfjsWorker = await import("pdfjs-dist/legacy/build/pdf.worker.min.mjs");
    const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.min.mjs");
    const task = getDocument({
      data: bytes, isEvalSupported: false, useSystemFonts: false, disableFontFace: true, enableXfa: false, useWasm: false,
      stopAtErrors: false, verbosity: 0,
    });
    let doc;
    try {
      doc = await task.promise;
    } catch (e) {
      throw Error(e?.name === "PasswordException" ? locked : broken);
    }
    check(doc.numPages <= 5000, "PDF quá nhiều trang. Hãy tách thành các tệp dưới 5.000 trang.");
    const pages = [];
    let blank = 0, size = 0;
    for (let i = 1; i <= doc.numPages; i++) {
      let text = "";
      try {
        const page = await doc.getPage(i), { items } = await page.getTextContent();
        text = tidy(items.map((x) => (x.str || "") + (x.hasEOL ? "\n" : "")).join(""));
        page.cleanup();
      } catch {}
      if (!text) blank++;
      size += text.length;
      check(size <= 8000000, "long");
      pages.push(text);
    }
    await task.destroy();
    check(blank < pages.length, scanned);
    return { pages: pages.length, blank, text: pages.map((t, i) => (t ? "Trang " + (i + 1) + "\n" + t : "")).filter(Boolean).join("\n\n") };
  } finally {
    console.warn = warn;
  }
}

function word(xml) {
  const doc = xml.get("word/document.xml");
  check(doc && /<w:document\b/.test(doc));
  const pages = doc
    // Taken out in a tracked change, a second copy for old programs, and fields.
    .replace(/<w:del\b[^>]*(?<!\/)>[^]*?<\/w:del>|<mc:Fallback>[^]*?<\/mc:Fallback>|<w:(instrText|delText)\b[^>]*>[^]*?<\/w:\1>/g, "")
    .replace(/<w:pStyle\b[^>]*w:val="(?:Heading|heading|u)\s?([1-6])"[^>]*>/g, (_, n) => "#".repeat(+n) + " ")
    .replace(/<w:pStyle\b[^>]*w:val="(?:Title|Tiu)"[^>]*>/g, "# ")
    .replace(/<w:numPr\b/g, "- <w:numPr")
    .replace(/<w:tab\b[^>]*\/>(?![^]{0,200}<\/w:tabs>)/g, "\t")
    .replace(/<\/w:p>\s*<\/w:tc>\s*<\/w:tr>|<\/w:tc>\s*<\/w:tr>/g, "\n").replace(/<\/w:p>\s*<\/w:tc>/g, " | ")
    .replace(/<\/w:p>/g, "\n")
    .split(/<w:(?:lastRenderedPageBreak\b[^>]*|br\b[^>]*type="page"[^>]*)>/)
    .map((page) => tidy(plain(page.replace(/<w:br\b[^>]*>/g, "\n"))));
  return pages.length > 1
    ? { pages: pages.length, text: pages.map((t, i) => (t ? "Trang " + (i + 1) + "\n" + t : "")).filter(Boolean).join("\n\n") }
    : { text: pages[0] };
}
function slides(xml) {
  const main = xml.get("ppt/presentation.xml");
  check(main);
  const refs = relations(xml.get("ppt/_rels/presentation.xml.rels"));
  const at = (target, from) => new URL(target || "", "http://x/" + from).pathname.slice(1);
  let list = [...main.matchAll(/<p:sldId\b[^>]*>/g)].map(([s]) => at(refs.get(attr(s, "r:id")), "ppt/")).filter((p) => xml.has(p));
  if (!list.length) list = [...xml.keys()].filter((p) => /^ppt\/slides\/slide\d+\.xml$/.test(p)).sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  check(list.length);
  const words = (s) => tidy(plain(s.replace(/<\/a:p>\s*<\/a:txBody>\s*(?:<a:tcPr[^]*?)?<\/a:tc>/g, " | ").replace(/<\/a:tr>|<\/a:p>|<a:br\b[^>]*>/g, "\n")));
  return {
    pages: list.length,
    text: list.map((p, i) => {
      // What the speaker wrote for a slide often says more than the slide.
      const note = [...relations(xml.get(p.replace("slides/", "slides/_rels/") + ".rels")).values()].find((t) => /notesSlide/.test(t));
      const said = note && xml.get(at(note, p))?.replace(/<p:sp>(?:(?!<\/p:sp>)[^])*type="sldNum"[^]*?<\/p:sp>/g, "");
      return "Trang " + (i + 1) + "\n" + [words(xml.get(p)), said && words(said) && "Ghi chú: " + words(said)].filter(Boolean).join("\n");
    }).join("\n\n"),
  };
}
// Excel stores a day as a number, and only its look says that it is one.
function dates(styles = "") {
  const own = new Set([...styles.matchAll(/<numFmt\b[^>]*>/g)]
    .filter(([s]) => /[dy]/i.test(attr(s, "formatCode").replace(/"[^"]*"|\[[^\]]*\]|\\./g, ""))).map(([s]) => attr(s, "numFmtId")));
  const cells = /<cellXfs\b[^>]*>([^]*?)<\/cellXfs>/.exec(styles)?.[1] || "";
  return new Set([...cells.matchAll(/<xf\b[^>]*>/g)].flatMap(([s], i) => {
    const id = attr(s, "numFmtId");
    return (+id >= 14 && +id <= 17) || +id === 22 || own.has(id) ? [String(i)] : [];
  }));
}
const day = (v, base) => {
  const n = Number(v), at = new Date(Math.round((n - 25569 + base) * 86400) * 1000);
  if (!(n > 0 && n < 2958466)) return v;
  const [date, time] = at.toISOString().split("T");
  return date.split("-").reverse().join("/") + (n % 1 ? " " + time.slice(0, 5) : "");
};
function sheets(xml) {
  const book = xml.get("xl/workbook.xml"), refs = relations(xml.get("xl/_rels/workbook.xml.rels"));
  check(book);
  const strings = [...(xml.get("xl/sharedStrings.xml") || "").matchAll(/<si\b[^>]*(?:\/>|>([^]*?)<\/si>)/g)].map((m) => plain((m[1] || "").replace(/<rPh\b[^]*?<\/rPh>/g, "")));
  const days = dates(xml.get("xl/styles.xml")), base = /<workbookPr\b[^>]*date1904="(?:1|true)"/.test(book) ? 1462 : 0;
  const list = [...book.matchAll(/<sheet\b[^>]*>/g)], out = [];
  let size = 0;
  check(list.length);
  for (const [sheet] of list) {
    const target = refs.get(attr(sheet, "r:id")) || "", page = xml.get(target.startsWith("/") ? target.slice(1) : "xl/" + target.replace(/^\.\//, ""));
    // A sheet that only holds a chart has no cells.
    if (!page || !/<worksheet\b/.test(page)) continue;
    const lines = [];
    for (const [, attrs, row] of page.matchAll(/<row\b([^>]*?)(?<!\/)>([^]*?)<\/row>/g)) {
      const cells = [];
      for (const [, of, cell] of row.matchAll(/<c\b([^>]*?)(?<!\/)>([^]*?)<\/c>/g)) {
        const raw = /<v\b[^>]*>([^]*?)<\/v>/.exec(cell)?.[1], kind = attr(of, "t");
        let v = raw === undefined ? plain(/<is>([^]*?)<\/is>/.exec(cell)?.[1] || "") : plain(raw);
        if (kind === "s") v = strings[Number(v)] ?? "";
        else if (kind === "b") v = v === "1" ? "Đúng" : "Sai";
        else if (!kind || kind === "n") v = days.has(attr(of, "s")) ? day(v, base) : /^-?\d+\.\d{9,}$/.test(v) ? String(+(+v).toPrecision(12)) : v;
        v = v.replace(/\s+/g, " ").trim();
        if (v) cells.push(v);
      }
      if (!cells.length) continue;
      const line = "Dòng " + (attr(attrs, "r") || lines.length + 1) + ": " + cells.join(" | ");
      size += line.length;
      check(size <= 8000000, "long");
      lines.push(line);
    }
    if (lines.length) out.push("Trang tính " + attr(sheet, "name") + "\n" + lines.join("\n"));
  }
  return { sheets: out.length, text: out.join("\n\n") };
}
export const officeText = (ext, xml) => (ext === ".docx" ? word : ext === ".pptx" ? slides : sheets)(xml);
// Notepad writes UTF-16 or UTF-8 with a mark in front. An older file of another kind
// would turn into wrong letters, so it is not taken.
export function fileText(bytes) {
  const kind = bytes[0] === 0xff && bytes[1] === 0xfe ? "utf-16le" : bytes[0] === 0xfe && bytes[1] === 0xff ? "utf-16be" : "utf-8";
  try {
    return { text: new TextDecoder(kind, { fatal: true }).decode(bytes) };
  } catch {
    throw Error("Tệp chữ này lưu theo bảng mã cũ. Mở bằng Notepad, chọn Lưu thành với mã hóa UTF-8 rồi thêm lại.");
  }
}
