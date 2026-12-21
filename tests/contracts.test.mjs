import test from "node:test";
import assert from "node:assert/strict";
import { scenarioFor } from "../src/simulation.ts";
import { valid, decode, ids } from "../server/schema.mjs";
const sample = () => ({
  at: Date.now(),
  sources: Object.fromEntries(
    ids.map((id) => [
      id,
      {
        version: null,
        login: "unknown",
        found: false,
        hook: false,
        stream: false,
      },
    ]),
  ),
});
test("allowlisted Windows snapshot", () => {
  const v = sample();
  Object.assign(v.sources.codex, {
    found: true,
    version: "0.179.0-alpha.5.1",
    stream: true,
    login: "signedIn",
  });
  assert.deepEqual(decode(JSON.stringify(v)), v);
});
test("rejects secrets, paths, chats, unknown keys and invalid status", () => {
  for (const field of [
    { token: "sample" },
    { version: "C:/user" },
    { login: "account@example.org" },
    { chat: "hello" },
    { stream: true },
    { hook: "yes" },
  ]) {
    const v = sample();
    Object.assign(v.sources.codex, field);
    assert.equal(valid(v), false);
  }
  const v = sample();
  v.raw = "private";
  assert.throws(() => decode(JSON.stringify(v)));
  assert.throws(() => decode(" ".repeat(4097)));
  assert.throws(() => decode("{}"));
  assert.throws(() => decode("null"));
});
test("reject malformed timestamps or missing sources", () => {
  const v = sample();
  v.at += 90000;
  assert.equal(valid(v), false);
  delete v.sources.claude;
  v.at = Date.now();
  assert.equal(valid(v), false);
});

for (const id of ids)
  test("synthetic normalized cases · " + id, () => {
    for (const [scenario, status] of Object.entries({
      success: "verified",
      denied: "blocked",
      stopped: "cancelled",
    })) {
      const events = scenarioFor(id, scenario);
      assert.equal(events.at(-1).state, status);
      assert(events.every((e) => e.source === id && e.mode === "simulated"));
      assert.deepEqual(
        events.map((e) => e.seq),
        [1, 2, 3],
      );
    }
  });
