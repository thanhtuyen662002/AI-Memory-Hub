import test from "node:test";
import assert from "node:assert/strict";
import { probe } from "../ops/probe-windows.mjs";

test("L1 · a new version suffix is accepted, but only an explicit isolation echo counts", async () => {
  for (const isolatedDynamicTools of [undefined, false, true]) {
    const report = await probe({ laptop: true, find: id => id, execute: async (file, args, opts) => {
      if (args[0] === "--version") return "codex-cli 0.180.0-alpha.5.1";
      if (args[0] === "--help") return "";
      const queue = [], send = m => queue.push(m);
      opts.input(send);
      while (queue.length) {
        const q = queue.shift();
        if (!q?.id) continue;
        if (q.method === "thread/start") {
          assert.deepEqual(q.params.environments, []);
          assert.equal(q.params.isolatedDynamicTools, true);
          assert.equal(q.params.dynamicTools[0].type, "function");
          assert.ok(q.params.baseInstructions && q.params.developerInstructions);
        } else assert.ok(["initialize","windowsSandbox/readiness"].includes(q.method));
        opts.event({ id:q.id, result:{ isolatedDynamicTools, status:"notConfigured" } },send);
      }
    } });
    if (!isolatedDynamicTools) assert.equal(report.rows.find(r=>r.test.startsWith("thread/start")).note,"Thiếu cờ");
    assert.equal(report.versions.Codex, "0.180.0-alpha.5.1");
    assert.equal(report.rows.find(r => r.test.startsWith("thread/start")).result,
      isolatedDynamicTools ? "được" : "chưa thử");
  }
});
