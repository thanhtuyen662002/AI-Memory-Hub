import { execFile, fork } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  createWriteStream,
  readFileSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { pipeline } from "node:stream/promises";
import { constants, setPriority } from "node:os";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { createHash } from "node:crypto";
import { seal, open } from "./log.mjs";
import { engine, modelFiles, treeHash } from "./model.mjs";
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
  "digest",
  "doc",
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
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
// `parts`: Hub Windows comes without the engine and the model. It fetches both by
// itself: `parts.dir` is where the engine goes, `parts.load()` brings its package.
export class Semantic {
  constructor(log, folder = join(log.dir, "model-e5-v1"), sharedEncode, parts) {
    this.log = log;
    this.folder = folder;
    this.sharedEncode = sharedEncode;
    this.parts = parts;
    this.pending = new Map();
    this.records = new Map();
    this.seq = 0;
    this.state = "missing";
    this.total = 0;
    // How long the model stays in memory after the last question.
    this.rest = 180000;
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
      ...(this.issue && { issue: this.issue }),
    };
  }
  // Both are on this machine, each file whole.
  get complete() {
    return Object.keys(modelFiles).every((n) => existsSync(join(this.folder, n))) && (!this.parts || existsSync(this.parts.dir));
  }
  async install() {
    if (!["error", "missing"].includes(this.state)) return;
    this.state = "downloading";
    this.downloaded = 0;
    this.issue = "";
    // Turned off and on again meanwhile, another round is under way.
    const round = (this.round = {});
    const going = () => {
      if (this.round !== round || this.state !== "downloading") throw Error("stopped");
    };
    try {
      this.drop();
      // Files of an engine that is no longer whole do not come back by themselves.
      if (this.spoiled && this.parts && existsSync(this.parts.dir) && treeHash(this.parts.dir) !== engine.hash)
        rmSync(this.parts.dir, { recursive: true, force: true, maxRetries: 5 });
      if (this.parts && !existsSync(this.parts.dir)) await this.fetchEngine(going);
      mkdirSync(this.folder, { recursive: true });
      for (const [name, hash] of Object.entries(modelFiles)) {
        const dest = join(this.folder, name), part = dest + ".part";
        // The large one must not come again because a small one failed.
        if (existsSync(dest) && createHash("sha256").update(readFileSync(dest)).digest("hex") === hash) continue;
        const r = await this.get(
          "https://huggingface.co/Xenova/multilingual-e5-small/resolve/761b726dd34fb83930e26aab4e9ac3899aa1fa78/" +
            (name.endsWith("onnx") ? "onnx/" : "") +
            name,
          { signal: AbortSignal.timeout(1800000) },
        );
        if (!r.ok) throw Error("HTTP " + r.status);
        const digest = createHash("sha256");
        try {
          await pipeline(
            r.body,
            async function* (chunks) {
              for await (const chunk of chunks) {
                this.downloaded += chunk.length;
                going();
                if (this.downloaded > 160000000) throw Error("Too large");
                digest.update(chunk);
                yield chunk;
              }
            }.bind(this),
            createWriteStream(part, { mode: 0o600 }),
          );
          if (digest.digest("hex") !== hash) throw Error("Another file than the known one");
          renameSync(part, dest);
        } finally {
          rmSync(part, { force: true });
        }
      }
      going();
      this.pause = 0;
      this.spoiled = false;
      this.ready = this.start();
      await this.ready;
    } catch (e) {
      if (this.round !== round || this.state !== "downloading") return;
      this.fail();
      this.issue = e.code === "ENOSPC" ? "Ổ đĩa đã đầy." : "Chưa tải được, có thể do mạng.";
    }
  }
  get(url, options) {
    return fetch(url, options);
  }
  // A program, so only the very files that this release knows are taken.
  async fetchEngine(going) {
    const { dir, load } = this.parts, fresh = dir + ".new";
    const data = await load();
    going();
    this.downloaded += data.length;
    rmSync(fresh, { recursive: true, force: true, maxRetries: 5 });
    mkdirSync(fresh, { recursive: true });
    try {
      writeFileSync(join(dirname(dir), "engine.zip"), data);
      // By a short way: the tar of Windows opens no path with Vietnamese letters.
      await promisify(execFile)(join(process.env.SystemRoot, "System32", "tar.exe"), ["-xf", join("..", "engine.zip")], { cwd: fresh, windowsHide: true, timeout: 120000 });
      if (treeHash(fresh) !== engine.hash) throw Error("Another engine than the known one");
      going();
      // A virus scanner may still look at the new files.
      for (let i = 0; ; i++)
        try {
          renameSync(fresh, dir);
          break;
        } catch (e) {
          if (i > 20) throw e;
          await wait(250);
        }
    } finally {
      rmSync(join(dirname(dir), "engine.zip"), { force: true });
      rmSync(fresh, { recursive: true, force: true, maxRetries: 5 });
    }
  }
  // The owner's switch. Off, nothing of it stays on the disk.
  turn(on) {
    if (on === (this.state !== "off") || this.state === "closed") return;
    this.issue = "";
    this.pause = this.again = 0;
    this.round = null;
    if (on) {
      // The owner asked for it now.
      this.begins = 0;
      this.state = "missing";
      this.ready = this.start();
      return;
    }
    this.state = "off";
    this.drop();
    this.records.clear();
    // The program that has them open needs a moment to end.
    void wait(300).then(async () => {
      for (let i = 0; i < 20 && this.state === "off"; i++)
        try {
          for (const dir of [this.folder, this.parts?.dir]) if (dir) rmSync(dir, { recursive: true, force: true });
          return;
        } catch {
          await wait(500);
        }
    });
  }
  async start() {
    if (!this.complete) return;
    this.state = "loading";
    try {
      this.drop();
      await this.known();
      if (this.state !== "loading") return;
      this.state = "ready";
      this.issue = "";
      await this.refresh();
    } catch (e) {
      this.fail(e);
    }
  }
  // What the subjects mean, to tell a near answer from a far one.
  async known() {
    this.anchors ??= await this.encode(topics.map((t) => "query: " + t));
  }
  // Tried again after a while, each time a little later.
  fail(e) {
    if (["closed", "off"].includes(this.state)) return;
    this.state = "error";
    if (e?.issue) this.issue = e.issue;
    this.pause = Math.min((this.pause || 30000) * 2, 3600000);
    this.again = Date.now() + this.pause;
  }
  // The model takes half a gigabyte of memory. So it lives in a program of its own,
  // which ends when nobody asked for a while, and is back within a second.
  get asleep() {
    return !this.sharedEncode && !this.child;
  }
  open() {
    if (this.child) return this.child.ready;
    const child = (this.child = fork(new URL("./embedding.mjs", import.meta.url), ["--serve", this.folder, this.parts?.dir || ""], {
      execArgv: [], serialization: "advanced", windowsHide: true, stdio: ["ignore", "ignore", "ignore", "ipc"],
    }));
    try {
      // Reading thousands of notes must not slow down what the owner does.
      setPriority(child.pid, constants.priority.PRIORITY_BELOW_NORMAL);
    } catch {}
    child.unref();
    child.channel?.unref();
    return (child.ready = new Promise((resolve, reject) => {
      const fail = (issue) => {
        reject(Object.assign(Error("E5"), { issue }));
        if (this.child !== child) return;
        this.drop();
      };
      child.on("error", () => fail());
      child.on("exit", () => fail());
      child.on("message", ({ ready, failed, id, error, vectors }) => {
        if (ready) return resolve();
        if (failed) this.spoiled = failed !== "ERR_DLOPEN_FAILED";
        if (failed) return fail(failed === "ERR_DLOPEN_FAILED" ? "Máy này thiếu Microsoft Visual C++ Redistributable (x64). Cài xong, Hub tự thử lại." : "");
        const job = this.pending.get(id);
        if (!job) return;
        this.pending.delete(id);
        if (error) job.reject(Error("E5"));
        else job.resolve(vectors);
        this.nap();
      });
    }));
  }
  nap() {
    clearTimeout(this.tired);
    if (this.pending.size || !this.child) return;
    this.tired = setTimeout(() => this.drop(), this.rest);
    this.tired.unref();
  }
  drop() {
    const { child } = this;
    clearTimeout(this.tired);
    this.child = null;
    for (const p of this.pending.values()) p.reject(Error("E5"));
    this.pending.clear();
    if (child) child.kill();
  }
  async encode(texts) {
    if (this.sharedEncode) return this.sharedEncode(texts);
    clearTimeout(this.tired);
    await this.open();
    const { child } = this, id = ++this.seq;
    if (!child) throw Error("E5");
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      child.send({ id, texts }, (e) => e && this.pending.delete(id) && reject(Error("E5")));
    });
  }
  async refresh() {
    if (this.state === "error" && Date.now() > this.again) this.ready = this.complete && !(this.spoiled && this.parts) ? this.start() : this.install();
    // Hub Windows brings it by itself, after what the owner waits for.
    else if (this.state === "missing" && this.parts && Date.now() > (this.begins ??= Date.now() + 60000)) this.ready = this.install();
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
            // A document can take an hour. Everything else comes first.
            Number(a.type === "doc") - Number(b.type === "doc") ||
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
      const { rev } = this.log.events;
      for (const e of pending) {
        if (this.state !== "ready") break;
        // What was said meanwhile does not wait until the documents are through.
        if (e.type === "doc" && this.log.events.rev !== rev) break;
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
    } catch (e) {
      this.fail(e);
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
    this.drop();
  }
}
