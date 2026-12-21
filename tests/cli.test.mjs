import { test } from "node:test";
import assert from "node:assert/strict";
import {
  codexLimits,
  agyLimits,
  tokens,
  recordClaude,
  claudeMeter,
} from "../agent/meter.mjs";
import { installCli } from "../agent/quota.mjs";
test("remaining quota uses provider units and excludes unreported limits", () => {
  assert.deepEqual(
    codexLimits({
      rateLimits: {
        primary: { usedPercent: 63, windowDurationMins: 300, resetsAt: 123 },
        secondary: null,
      },
    }),
    [{ name: "5 giờ", remaining: 37, reset: 123000 }],
  );
  assert.deepEqual(codexLimits({}), []);
  assert.deepEqual(
    agyLimits({
      status: "SUCCESS",
      response:
        "Gemini Models\tWeekly Limit Remaining\t92%\t\nClaude and GPT models\tFive Hour Limit Remaining\t0%\t\n",
    }).map((v) => v.remaining),
    [92, 0],
  );
  recordClaude({
    rate_limit_info: {
      rateLimitType: "five_hour",
      status: "allowed",
      utilization: 0.27,
      resetsAt: 121,
    },
  });
  assert.equal(claudeMeter.get("5 giờ").remaining, 73);
  recordClaude({
    rate_limit_info: { rateLimitType: "seven_day", status: "allowed" },
  });
  assert.equal(claudeMeter.get("7 ngày").remaining, null);
});
test("usage totals use actual counts and never count Codex cache twice", () => {
  assert.equal(
    tokens("codex", {
      input_tokens: 175,
      cached_input_tokens: 123,
      output_tokens: 25,
    }).total,
    200,
  );
  assert.equal(
    tokens("antigravity", {
      total_tokens: 222,
      input_tokens: 168,
      output_tokens: 32,
      thinking_tokens: 22,
    }).total,
    222,
  );
  assert.equal(
    tokens("claudecode", {
      input_tokens: 20,
      cache_read_input_tokens: 10,
      cache_creation_input_tokens: 5,
      output_tokens: 12,
    }).total,
    47,
  );
  assert.equal(
    tokens("gemini", {
      totalTokenCount: 120,
      promptTokenCount: 50,
      candidatesTokenCount: 60,
      thoughtsTokenCount: 10,
    }).output,
    70,
  );
  assert.equal(tokens("codex", {}), undefined);
});
test("installation denies arbitrary executables and switching during a turn", async () => {
  await assert.rejects(installCli({}, "../x", "1.0.0"));
  await assert.rejects(installCli({ runs: new Set([1]) }, "codex", "1.0.0"));
});
