import { approvedWav } from "../agent/game-session.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { peerView } from "../agent/peer-view.mjs";
import { draftTools } from "../agent/draft-tools.mjs";
import { gameResult, prepareGame } from "../agent/game-session.mjs";
test("Live peers respect scope and report competing proposals", () => {
  const base = [{ path: "a", text: "old" }];
  const writers = ["A", "B"].map((tag) => ({
    member: { tag },
    branch: [
      { path: "a", text: "new" + tag },
      { path: "hidden", text: "private" },
    ],
  }));
  const read = (path) =>
    JSON.parse(peerView(base, writers, writers[0], (p) => p === "a", path, 0));
  assert.equal(read("").totalConflicts, 1);
  assert.deepEqual(read("").files[0].owners, ["A", "B"]);
  assert.equal(read("hidden").found, false);
  assert.match(read("a").diff, /newB/);
  writers[1].branch[0].text = "newA";
  assert.equal(read("").totalConflicts, 0);
});
test("A new test in a dedicated disk test folder cannot replace an existing one", async () => {
  const original = [{ path: "tests/old.test.mjs", text: "old" }];
  let files = original;
  const t = draftTools({
    plan: { disk: {}, paths: ["tests/", "src/"] },
    original,
    hidden: [],
    get: () => files,
    update: (f) => (files = f),
    blocked: () => [],
    log() {},
  });
  assert.equal(
    (await t.call("hub_create", { path: "tests/new.test.mjs", text: "ok" }))
      .success,
    true,
  );
  assert.equal(
    (await t.call("hub_create", { path: "src/new.test.mjs", text: "ok" }))
      .success,
    false,
  );
  assert.equal(
    (
      await t.call("hub_replace", {
        path: "tests/old.test.mjs",
        before: "old",
        after: "",
      })
    ).success,
    false,
  );
});
test("Browser checks fail closed on incomplete results, missing storage and invalid sizes", async () => {
  assert.throws(() => prepareGame(null, ["hub-game", '{"width":99999}'], []));
  await assert.rejects(
    gameResult({ ok: true, text: '{"frames":[],"errors":[]}' }),
  );
  assert.equal(
    (await gameResult({ ok: true, text: '{"frames":["abc"],"errors":[]}' })).ok,
    false,
  );
});
test("Audio consent cannot include hidden, oversized or unrelated input", () => {
  const disk = {
    metadata: new Map([
      ["a.wav", { size: 200, binary: true }],
      ["b.wav", { size: 1000001, binary: true }],
    ]),
  };
  for (const audioFile of ["a.wav", "b.wav", "missing.wav", "a.txt"])
    assert.throws(
      () =>
        approvedWav({
          disk,
          allowed: (p) => p !== "a.wav",
          config: { audioFile },
        }),
      /WAV/,
    );
});
