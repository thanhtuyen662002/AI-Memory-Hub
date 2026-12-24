import { test } from "node:test";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { CodexSession } from "../server/codex-live.mjs";
import { RAW } from "../server/sandbox.mjs";
import { codexApp } from "./codex-app.mjs";

const start = (reply, opts = {}, own) => {
  const { apps, launch } = codexApp(reply, own), seat = { step: "", partial: "" };
  const session = new CodexSession({ id: "codex", machine:"vps", project:"fake", ...opts }, seat, launch);
  return { session, seat, app: apps[0] };
};

test("One thread takes every turn and counts each one by itself", async (t) => {
  const { session: s, app } = start(async ({ turn }) => (await delay(20), "đáp " + turn));
  t.after(() => s.close());
  const first = s.ask("một", { model: "gpt-6-luna", effort: "low", speed: "fast" });
  await delay(8);
  assert.equal(await s.steer("chen"), true);
  const one = await first;
  assert.deepEqual([one.text, one.usage.total, one.cut], ["đáp 1", 100, undefined]);
  assert.equal(await s.steer("rảnh"), false);
  const two = await s.ask("hai");
  assert.deepEqual([two.text, two.usage.total, app.sent.filter((m) => m.method === "thread/start").length], ["đáp 2", 100, 1]);
  const { params } = app.sent.find((m) => m.method === "thread/start");
  assert.deepEqual([params.sandbox, params.approvalPolicy, params.config.agents.enabled], ["read-only", "never", false]);
});

test("What one turn runs on is not left to the next one", async (t) => {
  const run = async (own, ...choices) => {
    const { session: s, app } = start(() => "xong", {}, own);
    t.after(() => s.close());
    for (const c of choices) await s.ask("x", c);
    return app.ran.map((r) => [r.model, r.effort, r.serviceTier]);
  };
  const easy = { model: "gpt-6-luna", effort: "low", speed: "fast" }, luna = ["gpt-6-luna", "low", "fast"];
  // Codex began without a level, then with one and a speed, then with a level that the models here do not have.
  assert.deepEqual(await run({}, easy, {}, { effort: "high" }, { model: "gpt-6.3-astra" }, undefined),
    [luna, ["gpt-6.2-sol", "medium", null], ["gpt-6.2-sol", "high", null], ["gpt-6.3-astra", "medium", null], ["gpt-6.2-sol", "medium", null]]);
  assert.deepEqual(await run({ effort: "xhigh", serviceTier: "flex" }, easy, { model: "gpt-6.3-astra", effort: "", speed: "standard" }, {}),
    [luna, ["gpt-6.3-astra", "xhigh", "default"], ["gpt-6.2-sol", "xhigh", "flex"]]);
  assert.deepEqual(await run({ effort: "minimal" }, easy, { model: "gpt-6.3-astra" }, {}), [luna, ["gpt-6.3-astra", "medium", null], ["gpt-6.2-sol", "minimal", null]]);
});

test("Codex is told what it runs on, once until that changes", async (t) => {
  const { session: s, app } = start(() => "xong", {}, { model: "gpt-6.3-astra", effort: "high", serviceTier: "fast" });
  t.after(() => s.close());
  const own = { model: "gpt-6.3-astra", effort: "high", speed: "fast" }, easy = { model: "gpt-6-luna", effort: "low", speed: "standard" };
  const said = [];
  for (const c of [{}, {}, easy, easy, undefined]) said.push(await s.ask("Bạn chạy model nào?", c));
  // Nobody chose anything, and the answer still says what it was.
  assert.deepEqual(said.map((r) => [r.reported, r.tuning]), [own, own, easy, easy, own].map((x) => [x.model, x]));
  const about = (x) => "[Hub]\nBạn đang chạy model " + x + ". Chỉ nói điều này khi người dùng hỏi.\n\nBạn chạy model nào?";
  const first = about("gpt-6.3-astra, mức suy luận (thinking) high, chế độ nhanh (fast mode) bật");
  assert.deepEqual(app.texts, [first, "Bạn chạy model nào?", about("gpt-6-luna, mức suy luận (thinking) low, chế độ nhanh (fast mode) tắt"), "Bạn chạy model nào?", first]);
});

test("Requests for more rights are declined, whatever they ask for", async (t) => {
  const { session: s, app } = start(async ({ app: a }) => {
    a.request(900, "item/commandExecution/requestApproval");
    a.request(901, "item/fileChange/requestApproval");
    a.request(902, "item/tool/requestUserInput");
    await delay(5);
    return "xong";
  });
  t.after(() => s.close());
  await s.ask("một");
  const said = (id) => app.sent.find((m) => m.id === id && !m.method);
  assert.deepEqual([said(900).result, said(901).result, !!said(902).error], [{ decision: "decline" }, { decision: "decline" }, true]);
});

test("What the provider reports decides what happens next", async (t) => {
  const cases = [
    [{ message: "", codexErrorInfo: "usageLimitExceeded" }, "quota"], [{ message: "nope", codexErrorInfo: "modelNotFound" }, "model"],
    [{ message: "x", codexErrorInfo: "serverOverloaded" }, "busy"], [{ message: "x", codexErrorInfo: { responseStreamDisconnected: { httpStatusCode: null } } }, "lost"],
    [{ message: "x", codexErrorInfo: "unauthorized" }, "login"], [{ message: "gì đó lạ" }, "lost"],
  ];
  const { session: s } = start(({ turn }) => (cases[turn - 1] ? { error: cases[turn - 1][0] } : []));
  t.after(() => s.close());
  for (const [error, kind] of cases) await assert.rejects(s.ask("x"), (e) => e.kind === kind, JSON.stringify(error));
  // A turn without a word is no answer, and the thread stays usable.
  await assert.rejects(s.ask("x"), (e) => e.kind === "empty" && !s.closed);
  const last = s.ask("y");
  s.close();
  await assert.rejects(last, /Đã dừng/);
});

test("Time that runs out brings what was written so far", async (t) => {
  const { session: s, seat, app } = start(({ turn, app: a }) => {
    if (turn > 1) return "lần sau";
    a.tell("item/agentMessage/delta", { delta: "Đã đọc xong hai tệp, " });
    a.tell("item/agentMessage/delta", { delta: "còn một tệp" });
  });
  t.after(() => s.close());
  s.time = 160;
  const out = await s.ask("đọc hết đi");
  assert.deepEqual([out.text, out.cut, out[RAW]], ["Đã đọc xong hai tệp, còn một tệp", true, ["Đã đọc xong hai tệp, còn một tệp"]]);
  // It was told before the end, and shown while it was being written.
  assert(app.sent.some((m) => m.method === "turn/steer" && m.params.input[0].text.includes("Còn 2 phút")));
  assert.equal(seat.partial, "Đã đọc xong hai tệp, còn một tệp");
  assert.deepEqual([(await s.ask("tiếp")).text, s.closed], ["lần sau", undefined]);
  const mute = start(() => undefined);
  mute.session.time = 40;
  await assert.rejects(mute.session.ask("x"), (e) => e.kind === "lost" && e.late);
  mute.session.close();
});

test("Remarks between two steps are no answer, and keys stay hidden from the page", async (t) => {
  const key = "sk-proj-" + "Zx9Cv8Bn7Mm6Lk5Jh4Gf3Ds2";
  const { session: s, seat } = start(async ({ app: a }) => {
    a.tell("item/completed", { item: { type: "agentMessage", text: "Để mình xem tệp.", phase: "commentary" } });
    a.tell("item/started", { item: { type: "commandExecution", command: "cat src/a.ts" } });
    a.tell("item/agentMessage/delta", { delta: "Khóa là " + key + " đó.\n```hub\n{\"send\":[]" });
    await delay(150);
    seen.push(seat.partial, seat.step);
    return ["Khóa là " + key + " đó.", "Hết."];
  });
  const seen = [];
  t.after(() => s.close());
  const out = await s.ask("x");
  assert(seen[0].startsWith("Khóa là ") && !seen[0].includes(key) && !seen[0].includes("hub"), seen[0]);
  assert(!out.text.includes(key) && out.text.endsWith("Hết.") && !out.text.includes("Để mình xem"));
  // The room reads the untouched parts. They never leave memory by accident.
  assert.deepEqual([out[RAW][0].includes(key), JSON.stringify(out).includes(key)], [true, false]);
});

test("What is left of the account comes with the answers", async (t) => {
  const { session: s } = start(({ app: a }) => {
    a.tell("account/rateLimits/updated", { rateLimits: { limitId: "codex", primary: { usedPercent: 40, windowDurationMins: 300, resetsAt: 2e9 } } });
    return "ok";
  });
  t.after(() => s.close());
  const news = [];
  s.onLimits = (l) => news.push(l);
  await s.ask("x");
  assert.deepEqual(news.map((l) => l[0].remaining), [60]);
});
