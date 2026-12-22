import { Worker } from "node:worker_threads";
import {
  existsSync,
  mkdirSync,
  createWriteStream,
  renameSync,
  rmSync,
} from "node:fs";
import { pipeline } from "node:stream/promises";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { seal, open } from "./log.mjs";
import { modelFiles } from "./model.mjs";
import { taxonomy, knowledge } from "./tree.mjs";
import { piece, pieces } from "./words.mjs";
export const dot = (a, b) => {
  let n = 0;
  for (let i = 0; i < 384; i++) n += a[i] * b[i];
  return n;
};
const allowed = new Set([
  "user",
  "answer",
  "import",
  "request",
  "test",
  "note",
  "progress",
]);
const tag = "e5-int8-v1";
const topics = [
  "Kiểm thử phần mềm, tìm lỗi bằng test tự động và xác minh kết quả",
  "Vận hành máy chủ đám mây, triển khai dịch vụ lên VPS",
  "Thiết kế giao diện người dùng, bố cục và trải nghiệm trên màn hình",
  "Cơ sở dữ liệu và truy vấn bảng thông tin",
  "Lập trình phần mềm, viết mã nguồn, sửa lỗi chương trình",
  "Lưu ngữ cảnh, ghi nhớ kinh nghiệm và đồng bộ lịch sử hội thoại",
  "Điều phối các trợ lý trí tuệ nhân tạo cùng làm việc",
  "An toàn tài khoản, xác thực và bảo vệ thông tin bí mật",
  "Sao lưu dự phòng, lấy lại tệp đã mất và khôi phục dữ liệu",
  "Vẽ tranh, tạo ảnh minh họa và thiết kế đồ họa",
  "Viết bài, sáng tác nội dung và làm kịch bản video",
  "Lên lịch công việc, quản lý kế hoạch và tiến độ dự án",
  "Kinh doanh bán hàng, tiếp thị và quản lý chi phí",
  "Thói quen sinh hoạt và sở thích cá nhân",
];
const envelope = (id, base) => ({ id, kind: tag, base });
export class Semantic {
  constructor(log, folder = join(log.dir, "model-e5-v1"), sharedEncode) {
    this.log = log;
    this.folder = folder;
    this.sharedEncode=sharedEncode
    this.pending = new Map();
    this.records = new Map();
    this.seq = 0;
    this.state = "missing";
    this.total = 0;
    log.db.exec(
      "CREATE TABLE IF NOT EXISTS e5 (id TEXT, part INTEGER, body TEXT, PRIMARY KEY(id,part)); CREATE TRIGGER IF NOT EXISTS e5_purge AFTER DELETE ON log BEGIN DELETE FROM e5 WHERE id=old.id; END;",
    );
    this.ready = this.start();
    this.interval = setInterval(() => this.refresh(), 4500);
    this.interval.unref();
  }
  status() {
    return {
      state: this.state,
      indexed: this.records.size,
      total: this.total,
      working: !!this.building,
      downloaded: this.state === "downloading" ? this.downloaded : undefined,
    };
  }
  async install() {
    if (!["error", "missing"].includes(this.state)) return;
    this.state = "downloading";
    this.downloaded = 0;
    try {
      await this.drop();
      mkdirSync(this.folder, { recursive: true });
      for (const [name, hash] of Object.entries(modelFiles)) {
        const r = await fetch(
          "https://huggingface.co/Xenova/multilingual-e5-small/resolve/761b726dd34fb83930e26aab4e9ac3899aa1fa78/" +
            (name.endsWith("onnx") ? "onnx/" : "") +
            name,
          { signal: AbortSignal.timeout(240000) },
        );
        if (!r.ok) throw Error();
        const dest = join(this.folder, name);
        const part = dest + ".part";
        const digest = createHash("sha256");
        try {
          await pipeline(
            r.body,
            async function* (chunks) {
              for await (const chunk of chunks) {
                this.downloaded += chunk.length;
                if (this.downloaded > 140000000 || this.state !== "downloading")
                  throw Error();
                digest.update(chunk);
                yield chunk;
              }
            }.bind(this),
            createWriteStream(part, { mode: 0o600 }),
          );
          if (digest.digest("hex") !== hash) throw Error();
          renameSync(part, dest);
        } finally {
          rmSync(part, { force: true });
        }
      }
      if (this.state === "closed") return;
      this.ready = this.start();
      await this.ready;
    } catch {
      if (this.state !== "closed") this.state = "error";
    }
  }
  async start() {
    if (!Object.keys(modelFiles).every((n) => existsSync(join(this.folder, n))))
      return;
    this.state = "loading";
    try {
      await this.drop();
      if(this.sharedEncode){
        this.anchors=await this.sharedEncode(topics.map(t=>"query: "+t))
        if(this.state==="closed")return
        this.state="ready"
        await this.refresh()
        return
      }
      const worker = (this.worker = new Worker(
        new URL("./embedding.mjs", import.meta.url),
        { workerData: this.folder, execArgv: [] },
      ));
      await new Promise((resolve, reject) => {
        const fail = () => {
          if (this.worker !== worker) return;
          this.state = "error";
          reject(Error("E5"));
          for (const p of this.pending.values()) p.reject(Error("E5"));
          this.pending.clear();
        };
        worker.on("error", fail);
        worker.on("exit", fail);
        worker.on("message", ({ ready, id, error, vectors }) => {
          if (ready) return resolve();
          const job = this.pending.get(id);
          if (!job) return;
          this.pending.delete(id);
          if (error) job.reject(Error("E5"));
          else job.resolve(vectors);
        });
      });
      this.anchors = await this.encode(topics.map((t) => "query: " + t));
      this.state = "ready";
      await this.refresh();
    } catch {
      this.fail();
    }
  }
  // Tried again after a while, each time a little later.
  fail() {
    if (this.state === "closed") return;
    this.state = "error";
    this.pause = Math.min((this.pause || 30000) * 2, 3600000);
    this.again = Date.now() + this.pause;
  }
  async drop() {
    const w = this.worker;
    this.worker = null;
    await w?.terminate();
  }
  encode(texts) {
    if(this.sharedEncode)return this.sharedEncode(texts)
    const id = ++this.seq;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.worker.postMessage({ id, texts });
    });
  }
  async refresh() {
    if (this.state === "error" && Date.now() > this.again) this.ready = this.start();
    if (this.building || this.state !== "ready") return;
    this.building = true;
    try {
      const db = this.log.db;
      for (const id of this.records.keys())
        if (!this.log.events.has(id)) this.records.delete(id);
      const all = this.log.all.filter((e) => allowed.has(e.type) && e.text);
      this.total = all.length;
      const get = db.prepare(
        "SELECT part,body FROM e5 WHERE id=? ORDER BY part",
      );
      const put = db.prepare("INSERT OR REPLACE INTO e5 VALUES(?,?,?)");
      const pending = all
        .filter((e) => !this.records.has(e.id))
        .sort(
          (a, b) =>
            Number(b.type === "note") - Number(a.type === "note") ||
            b.at - a.at,
        );
      let work = [];
      const flush = async () => {
        if (!work.length) return;
        const vectors = await this.encode(
          work.map((v) => "passage: " + v.text),
        );
        db.exec("BEGIN");
        try {
          for (const [i, w] of work.entries()) {
            if (!this.log.events.has(w.id)) continue;
            const v = vectors[i];
            const raw = Buffer.from(
              v.buffer,
              v.byteOffset,
              v.byteLength,
            ).toString("base64");
            put.run(
              w.id,
              w.index,
              seal(this.log.key, envelope(w.id, w.index), raw),
            );
            w.vecs[w.index] = v;
            if (w.vecs.filter(Boolean).length === w.vecs.length)
              this.records.set(w.id, w.vecs);
          }
          db.exec("COMMIT");
        } catch (e) {
          db.exec("ROLLBACK");
          throw e;
        }
        work = [];
      };
      for (const e of pending) {
        if (this.state !== "ready") break;
        const chunks = pieces(e.text),
          vecs = new Array(chunks.length);
        for (const { part, body } of get.all(e.id)) {
          try {
            const buf = Buffer.from(
              open(this.log.key, { ...envelope(e.id, part), blob: body }),
              "base64",
            );
            if (part < chunks.length && buf.length === 1536)
              vecs[part] = new Float32Array(
                buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length),
              );
          } catch {}
        }
        if (vecs.filter(Boolean).length === chunks.length) {
          this.records.set(e.id, vecs);
          continue;
        }
        for (let index = 0; index < chunks.length; index++)
          if (!vecs[index]) {
            work.push({ id: e.id, index, vecs, text: chunks[index] });
            if (work.length >= 6) await flush();
          }
      }
      await flush();
      this.pause = 0;
    } catch {
      this.fail();
    } finally {
      this.building = false;
    }
  }
  async query(text) {
    if (this.state !== "ready" || !text?.trim()) return null;
    try {
      const key = text.slice(0, 1400);
      if (this.last?.key === key) return this.last.query;
      const [v] = await this.encode(["query: " + key]);
      const ref = this.anchors.map((a) => dot(a, v)).sort((a, b) => a - b);
      const query = { v, cut: Math.max(0.745, ref[6] - 0.012) };
      this.last = { key, query };
      return query;
    } catch {
      return null;
    }
  }
  scores(q, ids, limit = 10) {
    const out = new Map();
    if (!q) return out;
    const list = [];
    for (const id of ids) {
      const vectors = this.records.get(id);
      if (!vectors || !this.log.events.has(id)) continue;
      let best = 0,
        part = 0;
      for (let i = 0; i < vectors.length; i++) {
        const score = dot(vectors[i], q.v);
        if (score > best) {
          best = score;
          part = i;
        }
      }
      list.push({ id, score: best, part });
    }
    list.sort((a, b) => b.score - a.score);
    if (!list.length) return out;
    const median = list[Math.floor(list.length / 2)].score;
    const threshold = Math.max(
      q.cut,
      list[0].score - 0.035,
      list.length > 4 ? median + 0.012 : 0,
    );
    for (const e of list.slice(0, limit))
      if (e.score >= threshold)
        out.set(e.id, { ...e, bonus: 2 + (e.score - threshold) * 45 });
    return out;
  }
  async tree(rows, text, filter) {
    const q = await this.query(text);
    const scores = this.scores(
      q,
      rows.map((e) => e.id),
      24,
    );
    const hits = new Map(),
      seeds = new Map();
    for (const e of rows) {
      const h = scores.get(e.id);
      if (h && (!hits.has(e.task) || hits.get(e.task).score < h.score))
        hits.set(e.task, {
          ...h,
          text: piece(e.text, h.part).slice(0, 240),
          ref: e.type === "note" ? e.ref : e.id,
        });
      if (!["user", "request", "import", "answer", "note"].includes(e.type))
        continue;
      const v = this.records.get(e.id)?.[0];
      if (!v) continue;
      if (!seeds.has(e.task)) seeds.set(e.task, []);
      const arr = seeds.get(e.task);
      if (arr.length < 4) arr.push(v);
    }
    const paths = new Map();
    for (const [task, vs] of seeds) {
      const ranked = this.anchors
        .map((v, i) => ({
          i,
          n: vs.reduce((n, u) => n + dot(u, v), 0) / vs.length,
        }))
        .sort((a, b) => b.n - a.n);
      if (ranked[0].n > 0.76 && ranked[0].n - ranked[1].n > 0.009)
        paths.set(task, taxonomy[ranked[0].i][0]);
    }
    return knowledge(rows, text, filter, { hits, paths });
  }
  async close() {
    this.state = "closed";
    clearInterval(this.interval);
    for (const p of this.pending.values()) p.reject(Error("closed"));
    this.pending.clear();
    await this.drop();
  }
}
