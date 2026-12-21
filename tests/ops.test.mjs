import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, readdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Log, secret } from "../agent/log.mjs";
import { Ledger } from "../server/ledger.mjs";
import { pack, unpack } from "../agent/transfer.mjs";
import { recover } from "../agent/recover.mjs";
import { execFileSync } from "node:child_process";
import { DatabaseSync } from "node:sqlite";
test("encrypted pairing, wrong passphrase, independent replica, local and server clean restore", async () => {
  const dir = mkdtempSync(join(tmpdir(), "hub-recovery-"));
  const folder = () => mkdtempSync(join(dir, "db-"));
  const a = new Log(folder()),
    task = crypto.randomUUID(),
    other = crypto.randomUUID();
  secret(a.dir, "access");
  const ssh = join(dir, "dummy.key");
  writeFileSync(ssh, "this-is-a-placeholder-only");
  writeFileSync(
    join(a.dir, "oracle_hosts"),
    "192.0.2.1 ssh-ed25519 dummy-host",
  );
  writeFileSync(
    join(a.dir, "profile.json"),
    JSON.stringify({ ip: "192.0.2.1", key: ssh }),
  );
  const target = folder();
  const pair = pack(a.dir, "test-only-passphrase");
  assert(!pair.includes("this-is-a-placeholder-only"));
  assert.throws(() => unpack(target, "wrong", pair, ssh));
  unpack(target, "test-only-passphrase", pair, ssh);
  assert.throws(() => unpack(target, "test-only-passphrase", pair, ssh));
  const b = new Log(target);
  const server = new Ledger(folder()),
    send = (m) => server.sync(m);
  a.add(task, { text: "erased" });
  a.add(other, { text: "retained" });
  await a.sync(send);
  await a.snapshot();
  await server.snapshot();
  await b.sync(send);
  assert.equal(b.events.size, 2);
  const snapshot = (p) =>
    join(p, "backups", readdirSync(join(p, "backups"))[0]);
  a.add(task, { type: "erased" }, { kind: "delete" });
  await a.sync(send);
  const out = join(dir, "restore");
  assert.equal(await recover(snapshot(a.dir), a.dir, out), 1);
  const copy = new Log(out);
  await copy.sync(send);
  assert.deepEqual(
    copy.all.map((e) => e.text),
    ["retained"],
  );
  const path = join(dir, "restored.sqlite");
  execFileSync(process.execPath, [
    "ops/restore-relay.mjs",
    snapshot(server.dir),
    join(server.dir, "events.db"),
    path,
  ]);
  const db = new DatabaseSync(path);
  assert.equal(
    db.prepare("select count(*) n from events where kind='delete'").get().n,
    1,
  );
  assert.equal(
    db.prepare("select count(*) n from events where kind='entry'").get().n,
    1,
  );
});
