// Run the product's Node test command only in these two synthetic projects.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { revision, run } from "../agent/runner.mjs";

export function sampleNode(folder, file, expected) {
  return async options => {
    const { id, cwd, write, signal } = options;
    assert.equal(id,"test");
    assert.ok(!write);
    assert.equal(cwd,folder);
    signal.throwIfAborted();
    const before = await revision(cwd);
    assert.equal(readFileSync(join(folder,file),"utf8"),expected);
    const result = await run(options);
    const { text } = result;
    assert.match(text,/# tests 1\b/);
    assert.match(text,/# pass 1\b/);
    assert.match(text,/# fail 0\b/);
    const after = await revision(cwd);
    assert.equal(before,after);
    assert.equal(result.ok, true);
    assert.equal(result.report.revision, before);
    assert.equal(result.report.after, after);
    return result;
  };
}
