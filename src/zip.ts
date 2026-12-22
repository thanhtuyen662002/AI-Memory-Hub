// Reads single files out of a large ZIP without loading all of it, and packs
// small text files into a new one. Nothing is imported, so tests load it as it is.
const u16 = (v: DataView, at: number) => v.getUint16(at, true);
const u32 = (v: DataView, at: number) => v.getUint32(at, true);
const u64 = (v: DataView, at: number) => Number(v.getBigUint64(at, true));
const broken = "Tệp ZIP bị hỏng hoặc tải về chưa đủ.";
const guard = (ok: unknown, text = broken) => {
  if (!ok) throw Error(text);
};
const view = async (b: Blob) => new DataView(await b.arrayBuffer());

export type Entry = { name: string; size: number; packed: number; at: number; method: number; locked: boolean };
export async function entries(file: Blob): Promise<Entry[]> {
  const tail = await view(file.slice(Math.max(0, file.size - 65557)));
  let end = tail.byteLength - 22;
  while (end >= 0 && u32(tail, end) !== 0x06054b50) end--;
  guard(end >= 0, "Đây không phải tệp ZIP đầy đủ.");
  let count = u16(tail, end + 10),
    size = u32(tail, end + 12),
    start = u32(tail, end + 16);
  // Files over 4 GB keep the real numbers in a second record.
  if (count === 0xffff || size === 0xffffffff || start === 0xffffffff) {
    guard(end >= 20 && u32(tail, end - 20) === 0x07064b50);
    const at = u64(tail, end - 12),
      more = await view(file.slice(at, at + 56));
    guard(more.byteLength === 56 && u32(more, 0) === 0x06064b50);
    count = u64(more, 32);
    size = u64(more, 40);
    start = u64(more, 48);
  }
  guard(count <= 75000 && size <= 64e6, "Tệp ZIP có quá nhiều tệp bên trong.");
  const list = await view(file.slice(start, start + size));
  guard(list.byteLength === size);
  const found: Entry[] = [];
  let at = 0;
  for (let i = 0; i < count; i++) {
    guard(at + 46 <= size && u32(list, at) === 0x02014b50);
    const name = u16(list, at + 28),
      extra = u16(list, at + 30),
      next = at + 46 + name + extra + u16(list, at + 32);
    guard(next <= size);
    const e = {
      name: new TextDecoder().decode(new Uint8Array(list.buffer, at + 46, name)),
      size: u32(list, at + 24),
      packed: u32(list, at + 20),
      at: u32(list, at + 42),
      method: u16(list, at + 10),
      locked: !!(u16(list, at + 8) & 0x41),
    };
    for (let x = at + 46 + name; x + 4 <= at + 46 + name + extra; x += 4 + u16(list, x + 2)) {
      if (u16(list, x) !== 1) continue;
      let y = x + 4;
      for (const key of ["size", "packed", "at"] as const)
        if (e[key] === 0xffffffff) {
          guard(y + 8 <= next);
          e[key] = u64(list, y);
          y += 8;
        }
    }
    found.push(e);
    at = next;
  }
  return found;
}
// The conversations inside the export of a chat service. The same limits as
// agent/archive.mjs, which reads such files on a PC.
const service = /(^|\/)(conversations(?:[-_]\d+)?\.json|[^/]*gemini[^/]*\/(?:my ?activity|hoạt động của tôi)\.(?:json|html))$/iu;
export async function exported(file: Blob) {
  const all = await entries(file),
    known = all.filter((e) => service.test(e.name.normalize("NFC"))),
    json = known.filter((e) => /json$/i.test(e.name));
  const list = json.length
    ? json
    : known.length
      ? known
      : all.filter((e) => /\.(?:jsonl?|md|txt)$/i.test(e.name) && !/(^|\/)(?:\.|__MACOSX\/)/.test(e.name));
  guard(list.length, "Không tìm thấy cuộc trò chuyện trong tệp ZIP này.");
  guard(!list.some((e) => e.locked), "Tệp ZIP này có mật khẩu. Hãy giải nén rồi chọn tệp JSON bên trong.");
  guard(!list.some((e) => /\\|^\/|^\w:|(^|\/)\.\.(\/|$)/.test(e.name)));
  guard(
    list.length <= 150 && list.reduce((n, e) => n + e.size, 0) <= 128 * 1048576,
    "Bản xuất này quá lớn để đọc một lần. Hãy giải nén rồi chọn từng tệp conversations.",
  );
  guard(!list.some((e) => e.size > Math.max(1048576, e.packed * 250)));
  return list;
}
export async function unpack(file: Blob, e: Entry): Promise<Uint8Array<ArrayBuffer>> {
  guard(!e.locked && (e.method === 8 || e.method === 0));
  const head = await view(file.slice(e.at, e.at + 30));
  guard(head.byteLength === 30 && u32(head, 0) === 0x04034b50);
  const start = e.at + 30 + u16(head, 26) + u16(head, 28);
  const data = file.slice(start, start + e.packed);
  const stream = e.method ? data.stream().pipeThrough(new DecompressionStream("deflate-raw")) : data.stream();
  const out = new Uint8Array(e.size),
    reader = stream.getReader();
  let done = 0;
  for (;;) {
    const part = await reader.read().catch(() => guard(false) as never);
    if (part.done) break;
    // More than the list promised: a damaged or hostile archive.
    if (done + part.value.length > e.size) {
      void reader.cancel().catch(() => {});
      guard(false);
    }
    out.set(part.value, done);
    done += part.value.length;
  }
  guard(done === e.size);
  return out;
}

const table = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let i = 0; i < 8; i++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n;
});
const crc = (data: Uint8Array) => {
  let c = ~0;
  for (const x of data) c = table[(c ^ x) & 255] ^ (c >>> 8);
  return ~c >>> 0;
};
export function pack(files: { path: string; text: string }[], now = new Date()): Blob {
  const parts: BlobPart[] = [],
    index: BlobPart[] = [];
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1),
    date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  // Writes numbers of two and four bytes, as [size, value].
  const row = (...list: [2 | 4, number][]) => {
    const v = new DataView(new ArrayBuffer(list.reduce((n, [size]) => n + size, 0)));
    let at = 0;
    for (const [size, value] of list) {
      if (size === 2) v.setUint16(at, value, true);
      else v.setUint32(at, value, true);
      at += size;
    }
    return v;
  };
  let at = 0,
    listed = 0;
  for (const f of files) {
    const name = new TextEncoder().encode(f.path),
      data = new TextEncoder().encode(f.text);
    // Stored as it is, with names in UTF-8.
    const common: [2 | 4, number][] = [[2, 20], [2, 0x800], [2, 0], [2, time], [2, date], [4, crc(data)], [4, data.length], [4, data.length], [2, name.length], [2, 0]];
    parts.push(row([4, 0x04034b50], ...common), name, data);
    index.push(row([4, 0x02014b50], [2, 20], ...common, [2, 0], [2, 0], [2, 0], [4, 0], [4, at]), name);
    at += 30 + name.length + data.length;
    listed += 46 + name.length;
  }
  const end = row([4, 0x06054b50], [2, 0], [2, 0], [2, files.length], [2, files.length], [4, listed], [4, at], [2, 0]);
  return new Blob([...parts, ...index, end], { type: "application/zip" });
}
