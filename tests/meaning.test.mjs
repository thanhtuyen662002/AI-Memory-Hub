// The search by meaning of Hub Windows: it fetches its engine and its model by
// itself, runs in a program of its own and is gone when nobody asks.
// HUB_MODEL names a folder with the real model for the last test.
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID as uuid } from "node:crypto";
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { Log } from "../agent/log.mjs";
import { engine, modelFiles } from "../agent/model.mjs";
import { elsewhere } from "../agent/digest.mjs";
import { roomContext } from "../agent/memory.mjs";
import { Semantic } from "../agent/semantic.mjs";

const project = "Quán Mây", model = process.env.HUB_MODEL;
function start(t, load) {
  const dir = mkdtempSync(join(tmpdir(), "hub-dữ liệu-")), log = new Log(dir), parts = { dir: join(dir, "meaning", engine.name), load };
  const index = new Semantic(log, join(dir, "meaning", "model-e5-v1"), undefined, parts);
  // The test says when.
  clearInterval(index.interval);
  t.after(async () => {
    await index.close();
    log.db.close();
    await delay(300);
    rmSync(dir, { recursive: true, force: true, maxRetries: 20, retryDelay: 200 });
  });
  return { dir, log, index, parts };
}
const until = async (what, name) => {
  for (let i = 0; i < 400; i++) {
    if (await what()) return;
    await delay(50);
  }
  assert.fail("Waited for " + name);
};
// A ZIP as the website hands it out.
function zip(dir, from, what = "node_modules") {
  const file = join(dir, "test.zip");
  execFileSync(join(process.env.SystemRoot, "System32", "tar.exe"), ["-a", "-cf", "test.zip", "-C", relative(dir, from), what], { cwd: dir });
  return readFileSync(file);
}

test("it waits a minute, takes no engine it does not know, and tries again", async (t) => {
  let asked = 0, data = Buffer.from("not a package");
  const { dir, index, parts } = start(t, async () => (asked++, data));
  index.get = () => assert.fail("no model without an engine");
  await index.ready;
  await index.refresh();
  assert.deepEqual([index.state, asked], ["missing", 0], "what the owner waits for comes first");
  index.begins = 0;
  await index.refresh();
  await index.ready;
  assert.deepEqual([index.state, asked, existsSync(parts.dir)], ["error", 1, false]);
  assert.match(index.status().issue, /Chưa tải được/);
  // A whole package with one other file in it.
  const other = join(dir, "other");
  mkdirSync(join(other, "node_modules/onnxruntime-node"), { recursive: true });
  writeFileSync(join(other, "node_modules/onnxruntime-node/package.json"), "{}");
  data = zip(dir, other);
  await index.refresh();
  assert.equal(asked, 1, "not again at once");
  index.again = 0;
  await index.refresh();
  await index.ready;
  assert.deepEqual([index.state, asked, readdirSync(join(dir, "meaning"))], ["error", 2, []]);
  assert.equal(await index.query("Chào"), null);
});

test("the owner turns it off at any moment, and nothing of it stays", async (t) => {
  let arrive;
  const { dir, index, parts } = start(t, () => new Promise((ok) => (arrive = ok)));
  index.turn(true);
  assert.equal(index.state, "missing", "on is how it begins");
  index.begins = 0;
  await index.refresh();
  assert.equal(index.status().state, "downloading");
  index.turn(false);
  const first = arrive, before = index.ready;
  // On again while the first download is still under way: only the second counts.
  index.turn(true);
  await index.ready;
  await index.refresh();
  first(Buffer.from("late"));
  await before;
  assert.equal(index.state, "downloading");
  mkdirSync(parts.dir, { recursive: true });
  index.turn(false);
  await until(() => !existsSync(parts.dir), "the files to go");
  arrive(Buffer.from("late too"));
  await index.ready;
  await index.refresh();
  assert.deepEqual([index.state, existsSync(join(dir, "meaning", engine.name))], ["off", false]);
});

test("digests that mean the same come along, beside those with the same words", () => {
  const list = Array.from({ length: 9 }, (_, i) => ({ id: "d" + i, title: "Việc " + i, text: i === 7 ? "Chỉnh sắc xanh cho nút" : "Nấu phở gà", at: 9 - i }));
  assert.deepEqual(elsewhere(list, "Đổi màu giao diện").map((d) => d.id), ["d0", "d1", "d2"]);
  const near = (ids) => new Map(ids.filter((id) => id === "d7").map((id) => [id, { id, score: 0.9, bonus: 3 }]));
  assert.deepEqual(elsewhere(list, "Đổi màu giao diện", near).map((d) => d.id), ["d0", "d1", "d2", "d7"]);
});

test("the real engine and model: fetched, asleep after a while, awake for a question, repaired when damaged", { skip: !model && "HUB_MODEL is not set" }, async (t) => {
  execFileSync(process.execPath, ["ops/pack-search.mjs"]);
  const data = readFileSync(".local/Hub-Tim-Y.zip");
  let engines = 0, files = 0;
  const { log, index, parts } = start(t, async () => (engines++, data));
  index.get = async (url) => (files++, new Response(readFileSync(join(model, url.split("/").at(-1)))));
  const add = (text) => log.add(uuid(), { project, type: "note", status: "accepted", tag: "Bài học", source: "Bạn", text });
  for (const text of ["Wifi của quán tên MayCoffee", "Quán đóng cửa mỗi thứ hai", "Công thức nấu phở gà", "Thiết kế giao diện trên điện thoại", "Viết bài truyền thông cho nhãn hiệu", "Phân quyền cho tài khoản khách"]) add(text);
  const chat = uuid();
  log.add(uuid(), { project, type: "digest", chat, through: 1, title: "Dọn máy", text: "Lấy lại tài liệu vô tình xóa khỏi máy tính" });
  index.begins = 0;
  await index.refresh();
  await index.ready;
  assert.deepEqual([index.state, index.records.size, engines, files], ["ready", 7, 1, 3], index.issue);
  assert.equal(index.status().downloaded, undefined);
  const found = async (text) => index.scores(await index.query(text), [...index.records.keys()], 4);
  const first = async (text) => log.events.get([...await found(text)][0]?.[0])?.text;
  assert.equal(await first("recover deleted files"), "Lấy lại tài liệu vô tình xóa khỏi máy tính");
  const vector = await index.query("Khách truy cập internet kiểu gì?");
  assert.match(roomContext(log, project, uuid(), "Khách truy cập internet kiểu gì?", index, vector).memory, /MayCoffee/);
  // It rests: the program is gone and so is its memory. A question brings it back.
  const { pid } = index.child, gone = () => {
    try {
      return !process.kill(pid, 0);
    } catch {
      return true;
    }
  };
  index.rest = 200;
  await index.query("Câu gì đó");
  await until(() => index.asleep && gone(), "the program to end");
  assert.equal(index.state, "ready");
  index.rest = 60000;
  const at = performance.now();
  assert.equal(await first("undelete my documents"), "Lấy lại tài liệu vô tình xóa khỏi máy tính");
  // About a second alone. The Hub waits four, then it goes on with the words only.
  t.diagnostic("awake after " + Math.round(performance.now() - at) + " ms");
  assert.notEqual(index.child.pid, pid);
  // A file of the engine is lost, then one of the model.
  index.drop();
  await delay(300);
  rmSync(join(parts.dir, "node_modules/onnxruntime-common/package.json"));
  rmSync(join(parts.dir, "node_modules/onnxruntime-common/dist"), { recursive: true });
  const again = async () => {
    index.last = undefined;
    add("Điều mới " + uuid());
    await index.refresh();
    assert.equal(index.state, "error");
    index.again = 0;
    await index.refresh();
    await index.ready;
    assert.equal(index.state, "ready", index.issue);
  };
  await again();
  assert.deepEqual([engines, files], [2, 3]);
  index.drop();
  await delay(300);
  writeFileSync(join(index.folder, "tokenizer_config.json"), "{}");
  await again();
  assert.deepEqual([engines, files], [2, 4]);
  // Its vectors are kept, so a start reads nothing anew.
  const texts = [], next = new Semantic(log, index.folder, undefined, parts), encode = next.encode;
  next.encode = function (list) { texts.push(...list); return encode.call(this, list); };
  await next.ready;
  assert.deepEqual([next.state, texts.filter((s) => s.startsWith("passage"))], ["ready", []]);
  await next.close();
  index.turn(false);
  await until(() => !existsSync(parts.dir) && !existsSync(index.folder), "the files to go");
});
