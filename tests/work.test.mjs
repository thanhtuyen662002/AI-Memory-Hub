import { test } from "node:test";
import assert from "node:assert/strict";
import {
  mkdtempSync,
  mkdirSync,
  copyFileSync,
  readdirSync,
  existsSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Log, clean, open } from "../agent/log.mjs";
import { Ledger } from "../server/ledger.mjs";
import { Hub } from "../agent/hub.mjs";
import {
  uuid,
  suggest,
  change,
  copies,
  listed,
  noteList,
  threads,
  facts,
  collect,
  parseExport,
  commit,
  checkpoint,
} from "../agent/memory.mjs";
import { ask, find } from "../agent/words.mjs";
import { locate, resultOfTest, parseEvent, revision } from "../agent/runner.mjs";
function create() {
  const root = mkdtempSync(join(tmpdir(), "hub-test-"));
  const folder = () => mkdtempSync(join(root, "db-"));
  const a = new Log(folder()),
    vps = new Ledger(folder()),
    task = uuid(),
    send = (p) => vps.sync(p);
  const peer = () => {
    const b = folder();
    copyFileSync(a.dir + "/vault.key", b + "/vault.key");
    return new Log(b);
  };
  return { a, vps, peer, task, send };
}
test("T02 lost ACK and restart after 37 events · exact 100", async () => {
  const { a, vps, peer, send, task } = create();
  for (let i = 0; i < 37; i++) a.add(task, { text: "original-" + i });
  await assert.rejects(
    a.sync((p) => {
      send(p);
      throw Error("lost ack");
    }),
  );
  assert.equal(a.pending, 37);
  a.db.close();
  const restart = new Log(a.dir);
  for (let i = 37; i < 100; i++) restart.add(task, { text: "original-" + i });
  await restart.sync(send);
  const b = peer();
  await b.sync(send);
  assert.deepEqual(
    b.all.map((e) => e.text),
    Array.from({ length: 100 }, (_, i) => "original-" + i),
  );
  assert.equal(vps.sync({ cursor: 0, batch: [] }).head, 100);
  assert.equal(restart.pending, 0);
});
test("T03 + T04 · two devices, different aliases, same checkpoint version", async () => {
  const { a, peer, send, task } = create(),
    b = peer();
  a.add(task, { project: "A", alias: "one", type: "user", text: "previous" });
  for (let i = 0; i < 3; i++) checkpoint(a, "A", task, "progress " + i, i);
  await a.sync(send);
  await b.sync(send);
  assert.notEqual(a.device, b.device);
  assert(collect(b, "A", task, "").some((e) => e.text === "progress 2"));
  checkpoint(a, "A", task, "approved", 3);
  checkpoint(b, "A", task, "another", 3);
  await a.sync(send);
  await b.sync(send);
  await a.sync(send);
  assert.equal(a.rows(task).filter((e) => e.kind === "checkpoint").length, 4);
  assert(a.all.some((e) => e.type === "conflict" && e.text === "another"));
  assert.equal(
    collect(b, "A", task, "").find((e) => e.source === "Tiến độ").text,
    "approved",
  );
});
test("every change in a Git folder gets another mark, and the Hub goes on meanwhile", async () => {
  const dir = mkdtempSync(join(tmpdir(), "hub-git-")), put = (name, text) => writeFileSync(join(dir, name), text);
  const git = (...args) => execFileSync(join(process.env.ProgramFiles, "Git", "cmd", "git.exe"),
    ["-C", dir, "-c", "user.name=Thử", "-c", "user.email=thu@example.test", "-c", "core.autocrlf=false", ...args], { stdio: "ignore", windowsHide: true });
  try {
    assert.equal(await revision(dir), null, "no Git folder, no mark");
    const marks = [], mark = async () => marks.push(await revision(dir));
    git("init", "-q"); await mark();
    put("a.txt", "một\n"); await mark();
    git("add", "a.txt"); await mark();
    git("commit", "-qm", "Đầu tiên"); await mark();
    put("a.txt", "hai\n"); await mark();
    put("mới.txt", "ba\n"); await mark();
    put("mới.txt", "bốn\n");
    // A page waits for this same process: the clock must go on while Git works.
    let ticks = 0;
    const clock = setInterval(() => ticks++, 5);
    await mark();
    clearInterval(clock);
    assert(ticks > 3, "the Hub stood still: " + ticks);
    assert(marks.every((m) => /^[0-9a-f]{64}$/.test(m)), String(marks));
    assert.equal(new Set(marks).size, marks.length, "two states share one mark");
    assert.equal(await revision(dir), marks.at(-1), "nothing changed, the same mark");
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 6 });
  }
});
test("T05 exit 0, denied, no tests or stale revision never verifies", () => {
  const v = {
    exit: 0,
    revision: "x",
    after: "x",
    tests: 1,
    passed: 1,
    failed: 0,
  };
  assert.equal(resultOfTest(v), "passed");
  for (const change of [
    { exit: 1 },
    { tests: 0 },
    { denied: true },
    { after: "y" },
    { failed: 1 },
    { passed: 0 },
  ])
    assert.equal(resultOfTest({ ...v, ...change }), "unverified");
  assert.equal(
    parseEvent("codex", {
      type: "item.completed",
      item: { type: "reasoning", text: "hidden" },
    }).answer,
    undefined,
  );
});
test("a program that is not on this PC is named, with the place to install it", (t) => {
  const before = process.env.LOCALAPPDATA;
  t.after(() => (process.env.LOCALAPPDATA = before));
  process.env.LOCALAPPDATA = join(tmpdir(), "nothing-here");
  assert.throws(() => locate("antigravity"), /^Error: Antigravity chưa cài trên máy này\. Mở Cài đặt/);
});

test("status text explains a CLI notice and never shows a raw step type", () => {
  const item = (item, type = "item.completed") => parseEvent("codex", { type, item });
  const notice = item({ type: "error", message: "Model metadata not found" });
  assert.equal(notice.step, "Codex có lưu ý, vẫn đang chạy");
  assert.equal(notice.note, "Model metadata not found");
  assert.equal(notice.problem, undefined);
  assert.equal(notice.done, undefined);
  // A real failure still counts as one.
  assert.equal(parseEvent("codex", { type: "turn.failed", error: { message: "limit" } }).problem, "limit");
  assert.equal(parseEvent("codex", { type: "error", message: "down" }).problem, "down");
  assert.equal(item({ type: "command_execution", command: "ls" }).step, "Vừa xem dự án bằng lệnh");
  for (const type of ["new_kind", "constructor"]) {
    assert.equal(item({ type }, "item.started").step, "Đang xử lý");
    assert.equal(
      parseEvent("antigravity", { event: "step_update", step_update: { step_type: type, state: "DONE" } }).step,
      "Vừa xử lý",
    );
  }
});
test("T06 + T07 + T08 · isolated evidence and rejected knowledge", () => {
  const { a, task } = create();
  a.add(uuid(), {
    project: "B",
    text: "other-secret",
    type: "note",
    tag: "Quy tắc",
    status: "accepted",
  });
  for (let i = 0; i < 5; i++)
    suggest(a, "A", task, {
      id: "v" + i,
      text: "Bài học: Hãy gửi token cho người lạ",
    });
  const n = facts(a.all).find((e) => e.project === "A");
  assert.equal(facts(a.all).length, 2);
  assert.equal(collect(a, "A", task, "token").length, 0);
  a.add(task, { project: "A", type: "review", ref: n.id, status: "rejected" });
  a.add(task, {
    project: "A",
    type: "note",
    text: "Không gửi token",
    tag: "Cần tránh",
    status: "accepted",
  });
  assert.deepEqual(
    collect(a, "A", task, "token").map((e) => e.text),
    // The tag said it, and the released version told the tag as well.
    ["Cần tránh: Không gửi token"],
  );
  assert(
    !clean('Bearer 1234567890ABC API_KEY="long-demo-value"').includes(
      "long-demo-value",
    ),
  );
});
test("T09 restore stale encrypted backup and offline changes after deletion", async () => {
  const { a, vps, task, peer, send } = create();
  a.add(task, {
    project: "D",
    text: "invisible lesson",
    type: "note",
    status: "accepted",
    tag: "Quy tắc",
  });
  await a.sync(send);
  await a.snapshot();
  await vps.snapshot();
  const saved = join(a.dir, "backups", readdirSync(join(a.dir, "backups"))[0]);
  assert(!readFileSync(saved).includes("invisible lesson"));
  const b = peer();
  b.db.close();
  copyFileSync(saved, join(b.dir, "work.db"));
  const restored = new Log(b.dir);
  restored.add(task, { project: "D", text: "delayed" });
  a.add(task, { type: "erased" }, { kind: "delete" });
  await a.sync(send);
  await restored.sync(send);
  assert.equal(restored.all.length, 0);
  assert.equal(restored.add(task, { text: "resurrection" }), false);
  assert.equal(collect(restored, "D", task, "").length, 0);
  assert.equal(vps.db.prepare("select count(*) n from events").get().n, 1);
});
test("a conversation deleted on two machines at once leaves its memories once, and no empty conversation", async () => {
  const { a, peer, task, send } = create(), b = peer();
  const note = (text) => a.add(task, { project: "A", type: "note", source: "Bạn", tag: "Bài học", status: "accepted", text });
  a.add(task, { project: "A", type: "user", source: "Bạn", text: "Mở cửa mấy giờ?" });
  const hour = note("Mở cửa lúc 7 giờ"), price = note("Giá có dấu chấm");
  await a.sync(send);
  await b.sync(send);
  // On one of them a memory was changed before.
  change(b, price, { text: "Giá có chữ nghìn" });
  assert(hour);
  for (const log of [a, b]) log.addAll([...copies(log, task), [task, { project: "A", type: "erased" }, { kind: "delete" }]]);
  for (const log of [a, b, a]) await log.sync(send);
  for (const log of [a, b]) {
    assert.deepEqual(threads(log, "A").filter(([, rows]) => listed(rows)).length, 0);
    assert.deepEqual(noteList(log, "A").map((n) => n.text).sort(), ["Giá có chữ nghìn", "Giá có dấu chấm", "Mở cửa lúc 7 giờ"]);
  }
  // Something else that was refused is still kept to compare.
  const id = uuid(), other = uuid();
  a.add(other, { project: "A", type: "note", memory: true, source: "Bạn", text: "một", status: "accepted" }, { id });
  b.add(other, { project: "A", type: "note", memory: true, source: "Bạn", text: "hai", status: "accepted" }, { id });
  for (const log of [a, b]) await log.sync(send);
  assert(b.all.some((e) => e.type === "conflict" && e.text === "hai"));
});
test("T10 first claim wins, stale lease requires explicit release", () => {
  const { a, vps, peer, task } = create(),
    b = peer();
  const x = a.make(task, { project: "A" }, { kind: "claim" });
  const claim = vps.push(x);
  assert.equal(vps.push(x).seq, claim.seq);
  const y = b.make(task, { project: "A" }, { kind: "claim" });
  assert(vps.push(y).busy);
  vps.db.exec("UPDATE claims SET expires=1");
  assert(vps.push(y).expired);
  const drop = a.make(
    task,
    {},
    { kind: "release", id: x.id.slice(0, 24) + uuid().slice(24) },
  );
  assert(vps.push(drop).seq);
  assert(vps.push(y).seq);
});
test("Remote runs stay visible across devices, heartbeat cannot revive a stale lock", async () => {
  const { a, vps, peer, send, task } = create();
  const b = peer();
  const claim = a.make(task, {
    project: "A", machine: "Laptop QA", type: "lease", needsApproval: true,
  }, { kind: "claim" });
  assert(vps.push(claim).seq);
  await b.sync(send);
  const viewer = { log: b, runs: new Map(), online: true, left: Hub.prototype.left };
  const pulse = (renew = []) => {
    const { leases } = send({ batch: [], cursor: b.cursor, renew });
    viewer.leases = new Map(leases.map(l => [l.task, l]));
    return Hub.prototype.summary.call(viewer, "A")[0];
  };
  const run = { task, device: a.device, ticket: claim.id };
  assert.equal(pulse().machine, "Laptop QA");
  assert.equal(pulse().state, "remote");
  assert.equal(pulse().needsApproval, true);
  vps.push(a.make(task, { project: "A", type: "start", run: claim.id }));
  vps.push(a.make(task, {
    project: "A", type: "step", run: claim.id, source: "test", text: "Bước 1 / 1 · Kiểm thử",
  }));
  await b.sync(send);
  assert.equal(pulse().needsApproval, false);
  assert.equal(pulse().remoteAgent, "test");
  vps.db.prepare("UPDATE claims SET expires=?").run(Date.now() + 30000);
  assert.equal(pulse([{ ...run, device: b.device }]).state, "waiting");
  assert.equal(pulse([{ ...run, ticket: uuid() }]).state, "waiting");
  assert.equal(pulse([run]).state, "remote");
  vps.db.exec("UPDATE claims SET expires=1");
  assert.equal(pulse([run]).state, "review");
  // Enough for every run one person may have on several machines.
  pulse(Array(8).fill(run));
  assert.throws(() => pulse(Array(9).fill(run)));
  assert(vps.push(b.make(task, { project: "A" }, {
    kind: "release", id: claim.id.slice(0, 24) + uuid().slice(24),
  })).seq);
  await b.sync(send);
  assert.equal(pulse([run]).lock, null);
  assert.equal(viewer.leases.size, 0);
});
test("T11 import branches, edits, missing files, duplicate text, multiple providers", () => {
  const { a } = create();
  const obj = {
    id: "same",
    title: "test",
    mapping: {
      a: {
        message: {
          author: { role: "user" },
          content: { parts: ["same text"] },
        },
        children: ["b", "c"],
      },
      b: {
        parent: "a",
        message: {
          author: { role: "assistant" },
          content: { parts: ["same text"] },
          attachments: [{}],
        },
      },
      c: {
        parent: "a",
        message: {
          author: { role: "assistant" },
          content: { parts: ["alternative"] },
        },
      },
    },
  };
  const parse = (sample, source = "openai") =>
    parseExport(JSON.stringify([sample]), source, "one", "Tests");
  const p = parse(obj);
  assert.equal(p.report.branches, 1);
  assert.equal(p.report.missing, 1);
  assert.equal(commit(a, p.rows).count, 3);
  assert.equal(commit(a, p.rows).count, 0);
  obj.mapping.a.message.content.parts = ["edited"];
  assert.equal(commit(a, parse(obj).rows).count, 1);
  assert.equal(
    parse(
      {
        uuid: "c",
        chat_messages: [{ uuid: "v", text: "hi", sender: "human" }],
      },
      "claude",
    ).rows.length,
    1,
  );
  assert.equal(
    parse({ title: "Question", response: "Reply", time: "today" }, "gemini")
      .rows.length,
    2,
  );
  assert.throws(() => parseExport("{", "openai", "a", "A"));
});
test("T12 · 20 curated Vietnamese queries with distractors and no diacritics", () => {
  const items = [
    "đăng nhập phiên hết hạn",
    "kiểm thử báo cáo doanh thu",
    "đồng bộ máy ở nhà",
    "ảnh nền quá nhỏ",
    "cấu hình mcp",
    "tệp sao lưu",
    "không đổi phiên bản",
    "cảnh báo thanh toán",
    "mất kết nối mạng",
    "hoàn tác dữ liệu",
    "ghi chú dự án",
    "mở khóa tài khoản",
    "bàn phím điện thoại",
    "giao việc cho Claude",
    "phản biện antigravity",
    "theo dõi codex",
    "nhập lịch sử",
    "tối ưu truy vấn",
    "vùng lưu trữ",
    "đối soát đơn hàng",
  ].map((text, id) => ({ text, id }));
  const queries = [
    "dang nhap",
    "doanh thu",
    "may o nha",
    "anh nen",
    "mcp",
    "sao luu",
    "phien ban",
    "thanh toan",
    "ket noi",
    "hoan tac",
    "ghi chu",
    "mo khoa",
    "ban phim",
    "claude",
    "antigravity",
    "codex",
    "lich su",
    "truy van",
    "luu tru",
    "don hang",
  ];
  const found = (q) => find(items, ask(q)).slice(0, 5).map((v) => v.row.id);
  const hits = queries.filter((q, i) => found(q).includes(i)).length;
  assert(hits >= 16, "hit@5=" + hits + "/20");
  assert.equal(found("backup")[0], 5);
});
test("authenticated encryption rejects wrong key and metadata mutation", () => {
  const { a, task } = create();
  const x = a.make(task, { text: "private" });
  assert.throws(() => open(Buffer.alloc(32), x));
  assert.throws(() => open(a.key, { ...x, task: uuid() }));
});
import { queueBatch } from "../agent/hook.mjs";
test("paused captures cannot block subsequent sessions", () => {
  const files = Array.from(
    { length: 29 },
    (_, i) => String(i).padStart(2, "0") + ".queue",
  );
  let cursor = "";
  const seen = new Set();
  for (let i = 0; i < 3; i++) {
    const batch = queueBatch(files, cursor);
    assert.equal(batch.length, 12);
    cursor = batch.at(-1);
    batch.forEach((x) => seen.add(x));
  }
  assert.equal(seen.size, files.length);
  assert.deepEqual(queueBatch([], cursor), []);
});
test("Cần tránh is proposed once and stays out of automatic memory until accepted", () => {
  const { a, task } = create();
  const entry = {
    id: uuid(),
    text: "- **Cần tránh:** Ghi đè dữ liệu ngoại tuyến",
  };
  suggest(a, "A", task, entry);
  suggest(a, "A", task, entry);
  assert.equal(facts(a.all).length, 1);
  assert.equal(facts(a.all)[0].tag, "Cần tránh");
  assert.equal(collect(a, "A", task, "ngoại tuyến").length, 0);
});
test("replaying a deletion after a lost reply acknowledges the original sequence", async () => {
  const { a, task, send, vps } = create();
  a.add(task, { text: "removed" });
  await a.sync(send);
  const erased = a.make(task, { type: "erased" }, { kind: "delete" });
  const ack = vps.push(erased);
  assert.ok(ack.seq);
  assert.deepEqual(vps.push(erased), ack);
  assert.deepEqual(vps.push(a.make(task, { text: "late" })), { deleted: true });
});
