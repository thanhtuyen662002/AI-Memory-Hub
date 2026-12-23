// Runs with the AI programs of this PC, one step after another. The test plays
// the programs, so nothing real starts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomUUID as uuid } from "node:crypto";
import { mkdtempSync, realpathSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { stable } from "../agent/log.mjs";
import { revision } from "../agent/runner.mjs";
import { project, start, until } from "./run-world.mjs";

// A PC whose project has a folder with Git. `play(id, options)` is every program.
function local(t, play) {
  const w = start(t), pc = w.pc(), folder = realpathSync(mkdtempSync(join(w.root, "shop-")));
  writeFileSync(join(folder, "package.json"), '{"type":"module"}');
  const git = (...a) => execFileSync("git", ["-C", folder, "-c", "user.name=a", "-c", "user.email=a@example.test", ...a]);
  git("init", "-q");
  git("add", ".");
  git("commit", "-qm", "a");
  delete pc.connector.cfg.targets[stable("workspace:" + project)];
  // As the older personal Hub does it. The Windows program has the engine of the VPS.
  delete pc.connector.desk;
  pc.bindings[stable("workspace:" + project)] = { folder };
  const did = [];
  pc.program = async (o) => {
    did.push(o.id + (o.write ? " writes" : ""));
    return play(o.id, o);
  };
  // As the page orders it, with the test ticked and allowed.
  const send = async (text, flow, more = {}) => {
    const task = uuid();
    did.length = 0;
    await pc.dispatch({
      op: "run", project, task, id: uuid(), new: true, text, flow, tagged: text.includes("@"), modes: flow.map((_, i) => (i ? "review" : "do")),
      target: "local", folder, models: {}, base: 0, approved: true, ...more,
    });
    await until(() => !pc.runs.size || [...pc.runs.values()][0].approval, "the end or a question");
    return pc.log.rows(task);
  };
  return { ...w, pc, did, send };
}
const report = async (failed, { cwd }) => ({ text: failed ? "not ok 1" : "ok 1", ok: !failed, report: { revision: await revision(cwd), tests: 1, passed: failed ? 0 : 1, failed } });
const last = (rows) => rows.findLast((e) => e.type === "finish");

test("the test that was ticked runs, whoever is named", async (t) => {
  const w = local(t, async (id, o) => {
    if (id === "test") return report(1, o);
    if (o.prompt.startsWith("Bạn là điều phối viên")) return { text: JSON.stringify({ steps: [{ source: "codex", mode: "do", task: "Liệt kê món", write: false }] }) };
    return { text: "Menu có một món." };
  });
  for (const [text, flow, steps] of [
    ["Liệt kê món trong menu", ["antigravity", "test"], ["antigravity", "test"]],
    ["@Codex liệt kê món trong menu được không?", ["codex", "test"], ["codex", "test"]],
    ["@Codex liệt kê món, @Antigravity soát lại", ["codex", "antigravity", "test"], ["codex", "antigravity", "test"]],
    // A talk between two. The test is no part of it.
    ["@Codex @Antigravity hai bạn chào nhau", ["codex", "antigravity", "test"], ["codex", "antigravity", "test"]],
    // One name and work to do: that one plans first, and may not drop the test.
    ["@Codex liệt kê các món trong menu", ["codex", "test"], ["codex", "codex", "test"]],
  ]) {
    const rows = await w.send(text, flow);
    assert.deepEqual([w.did, last(rows)?.state, last(rows)?.text], [steps, "unverified", "Kiểm thử chưa đạt. Xem kết quả kiểm thử ở trên."], text);
  }
  // A test named in the message is the last step already.
  await w.send("@Codex liệt kê món, @Test", ["codex", "test"]);
  assert.deepEqual(w.did, ["codex", "test"]);
});

test("a test ordered on another machine asks on this one first", async (t) => {
  const w = local(t, async (id, o) => (id === "test" ? report(0, o) : { text: o.prompt.startsWith("Bạn là điều phối viên") ? JSON.stringify({ steps: [{ source: "codex", mode: "do", task: "Liệt kê", write: false }] }) : "Một món." }));
  const key = stable("workspace:" + project), task = uuid(), id = uuid();
  w.pc.connector.cfg.permissions = { ...w.pc.connector.cfg.permissions, [key]: true };
  void w.pc.dispatch({ op: "run", project, task, id, text: "@Codex liệt kê các món trong menu", flow: ["codex", "test"], modes: ["do", "review"], tagged: true, approved: true, base: 0, new: true }, false, { request: id, from: "Laptop" }).catch(() => {});
  await until(() => w.pc.runs.get(task)?.approval, "the question");
  assert.ok(!w.did.includes("test"));
  await w.pc.dispatch({ op: "stop", project, task });
  await until(() => !w.pc.runs.size, "the end");
  assert.ok(!w.did.includes("test"));
});

test("when nobody is named, only the programs of this PC are asked", async (t) => {
  const w = local(t, async (id, o) => (id === "test" ? report(0, o) : { text: "Menu có một món." }));
  const all = ["codex", "antigravity", "test"], modes = ["do", "review"];
  for (const [there, did] of [
    [["codex", "antigravity"], all],
    [["codex"], ["codex", "test"]],
    [["antigravity"], ["antigravity", "test"]],
    [["claudecode"], ["claudecode", "test"]],
  ]) {
    w.pc.installed = (id) => there.includes(id);
    const rows = await w.send("Menu có gì", all, { modes, auto: true });
    assert.deepEqual([w.did, last(rows).state], [did, "done"], there.join());
  }
  // Somebody who was chosen is asked, and the reason is told when it is missing.
  w.pc.installed = () => false;
  await w.send("Menu có gì", ["antigravity"], { modes: ["do"] });
  assert.deepEqual(w.did, ["antigravity"]);
});

test("a planned edit asks first, then repairs what the test finds, as ticked", async (t) => {
  let tests = 0;
  const w = local(t, async (id, o) => {
    if (id === "test") return report(tests++ ? 0 : 1, o);
    if (o.prompt.startsWith("Bạn là điều phối viên")) return { text: JSON.stringify({ steps: [{ source: "codex", mode: "do", task: "Đổi giá", write: true }] }) };
    return { text: "Đã đổi giá." };
  });
  await w.send("@Codex đổi giá cà phê thành 30", ["codex", "test"], { write: true, repair: true });
  const [[task, run]] = w.pc.runs;
  assert.deepEqual([w.did, run.approval.write, run.approval.test], [["codex"], true, true]);
  await w.pc.dispatch({ op: "grant", project, task, id: run.approval.id, confirmed: true });
  await until(() => !w.pc.runs.size, "the end");
  assert.deepEqual(w.did, ["codex", "codex writes", "test", "codex writes", "test"]);
  assert.equal(last(w.pc.log.rows(task)).state, "done");
});
