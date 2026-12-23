// Q4. The product refuses unisolated commands. Only the two synthetic
// projects in the handoff tests can use this real Node Test transport.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { revision } from "../agent/runner.mjs";

export function sampleNode(folder, file, expected) {
  return async ({ id, cwd, write, signal }) => {
    assert.equal(id,"test");
    assert.ok(!write);
    assert.equal(cwd,folder);
    signal.throwIfAborted();
    const before = await revision(cwd);
    assert.equal(readFileSync(join(folder,file),"utf8"),expected);
    const text = execFileSync(process.execPath, ["--test","--test-reporter=tap",file],
      { cwd, windowsHide:true, timeout:10000, encoding:"utf8", env:{ SystemRoot:process.env.SystemRoot } });
    assert.match(text,/# tests 1\b/);
    assert.match(text,/# pass 1\b/);
    assert.match(text,/# fail 0\b/);
    const after = await revision(cwd);
    assert.equal(before,after);
    return { text, ok:true, report:{ revision:before, after, tests:1, passed:1, failed:0, exit:0 } };
  };
}
