import { test } from "node:test";
import assert from "node:assert/strict";
import { runInNewContext } from "node:vm";
import * as crypto from "node:crypto";
import {
  recoveryStore,
  revision,
  storageProgram,
} from "../agent/vault-recovery.mjs";

// Execute the same fixed VPS program, substituting a Linux-like in-memory
// filesystem so a Windows test can interrupt the write safely.
test("sealed recovery file uses 0600, detects conflicts, preserves old copy on failed replace, rejects symlinks", async () => {
  const path = ".ai-memory-hub-recovery-v1",
    files = new Map();
  let mode = 0o600,
    linked = false,
    fault = false;
  const client = {
    run: async (cmd, input) => {
      assert(cmd.includes("flock -w"));
      assert(cmd.endsWith("'" + storageProgram + "'"));
      assert(!storageProgram.includes("'"));
      let output = "";
      const fs = {
        readFileSync: (name) => (name === 0 ? input : files.get(name)),
        lstatSync: (name) =>
          files.has(name)
            ? {
                uid: 1234,
                mode,
                size: Buffer.byteLength(files.get(name)),
                nlink: 1,
                isFile: () => !linked,
              }
            : undefined,
        writeFileSync: (name, data, opts) => {
          assert.equal(opts.flag, "wx");
          assert.equal(opts.mode, 0o600);
          assert(opts.flush);
          assert(!files.has(name));
          files.set(name, data);
        },
        renameSync: (tmp, name) => {
          if (fault) throw Error("interrupted");
          files.set(name, files.get(tmp));
          files.delete(tmp);
        },
        existsSync: (name) => files.has(name),
        unlinkSync: (name) => {
          assert(files.delete(name));
        },
        openSync: () => 7,
        fsyncSync: () => {},
        closeSync: () => {},
      };
      runInNewContext(
        storageProgram,
        {
          Buffer,
          require: (id) => (id === "node:crypto" ? crypto : fs),
          process: {
            getuid: () => 1234,
            stdout: {
              write: (s) => {
                output += s;
              },
            },
          },
        },
        { timeout: 1000 },
      );
      return output;
    },
  };
  const store = recoveryStore(client);
  assert.equal(await store(), null);
  assert.equal(await store("none", "sealed-v1"), "sealed-v1");
  await assert.rejects(store("none", "duplicate"), /thay đổi/);
  const rev = revision("sealed-v1");
  fault = true;
  await assert.rejects(store(rev, "lost"), /interrupted/);
  assert.deepEqual([...files.keys()], [path]);
  fault = false;
  assert.equal(await store(), "sealed-v1");
  await assert.rejects(store(rev, "ă".repeat(600)));
  linked = true;
  await assert.rejects(store());
  linked = false;
  mode = 0o644;
  await assert.rejects(store());
  mode = 0o600;
  assert.equal(await store(rev, "sealed-v2"), "sealed-v2");
  await assert.rejects(store(rev, null), /thay đổi/);
  assert.equal(await store(revision("sealed-v2"), null), null);
  assert.equal(files.size, 0);
});
