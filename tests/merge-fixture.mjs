import {
  mkdtempSync,
  writeFileSync,
  readFileSync,
  rmSync,
  mkdirSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createHash, randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { Hub } from "../agent/hub.mjs";
import { Log } from "../agent/log.mjs";
import { Ledger } from "../server/ledger.mjs";
import { LaptopMerge } from "../agent/merge.mjs";
import { Gate } from "../agent/gate.mjs";
export async function fixture() {
  const root = mkdtempSync(join(tmpdir(), "hub-merge-")),
    dir = join(root, "primary");
  mkdirSync(dir);
  const ip = "192.0.2.1",
    member = randomUUID(),
    sourceId = randomUUID(),
    target = {
      ip,
      member,
      email: "may-" + member.slice(0, 12) + "@device.local",
      direct: "primary",
    };
  const source = {
    ip,
    member: sourceId,
    email: "laptop-0123456789abcdef@device.local",
    direct: "separate",
  };
  for (const [path, profile] of [
    [dir, target],
    [root, source],
  ]) {
    writeFileSync(join(path, "profile.json"), JSON.stringify(profile));
    writeFileSync(
      join(path, "oracle_hosts"),
      ip + " ssh-ed25519 " + "a".repeat(68),
    );
  }
  writeFileSync(join(dir, "enrolled"), String(Date.now() + 60000));
  const laptop = new Log(root),
    separate = new Ledger(root),
    owner = new Ledger(dir);
  const call = async (path, body) => {
    if (path === "/api/sync")
      return Response.json(owner.sync(JSON.parse(body)));
    throw Error("offline");
  };
  const hub = new Hub(dir, call);
  hub.member = member;
  hub.inbox.home = root;
  const authorize = async (path, p, pw) => {
    if (pw !== (path === dir ? "primary-10" : "laptop--10"))
      throw Error("Sai mật khẩu máy.");
    return {
      keyHash: createHash("sha256")
        .update(readFileSync(join(path, "vault.key"), "utf8"))
        .digest("hex"),
      close: async () => {},
      checkHead: async (cursor) => {
        if (cursor !== separate.sync({ cursor, batch: [] }).head)
          throw Error("Dữ liệu đã thay đổi.");
      },
    };
  };
  const merge = (hub.merger = new LaptopMerge(hub, authorize)),
    gate = new Gate(hub, target, call);
  const project = "Đồ án",
    task = randomUUID();
  const text = "SAMPLE-PRIVATE-XYZ",
    entry = laptop.add(task, { project, type: "user", text });
  const note = laptop.add(task, {
    project,
    type: "note",
    status: "accepted",
    text: "Nội dung thử",
    ref: entry,
  });
  laptop.add(task, { project, type: "share", shared: true, ref: note });
  laptop.add(task, { project, type: "branch", path: "Thử / Mẫu" });
  laptop.add(task, {
    project,
    type: "artifact",
    name: "test.txt",
    data: Buffer.from(text).toString("base64"),
  });
  laptop.add(
    task,
    { project, type: "progress", text: "hoàn tất" },
    { kind: "checkpoint", base: 0 },
  );
  const deleted = randomUUID();
  laptop.add(deleted, { project, type: "user", text: "must not return" });
  hub.log.add(deleted, { project, type: "erased" }, { kind: "delete" });
  const conflict = randomUUID(),
    id = randomUUID();
  laptop.add(
    conflict,
    { project, type: "user", title: "Laptop", text: "laptop" },
    { id },
  );
  laptop.add(conflict, {
    project,
    type: "note",
    ref: id,
    status: "candidate",
    text: "fork",
  });
  hub.log.add(
    conflict,
    { project, type: "user", title: "PC", text: "pc" },
    { id },
  );
  await laptop.sync((b) => separate.sync(b));
  await hub.sync();
  const run = (a, sid = "s", valid = () => true) => merge.run(a, sid, valid);
  const preview = () =>
    run({
      op: "mergePreview",
      laptopPassword: "laptop--10",
      primaryPassword: "primary-10",
    });
  const commit = (token) => run({ op: "mergeCommit", token });
  return {
    dir,
    root,
    laptop,
    owner,
    separate,
    hub,
    gate,
    call,
    merge,
    run,
    preview,
    commit,
    task,
    entry,
    project,
    text,
    deleted,
    id,
    close: async () => {
      merge.cancel();
      clearInterval(hub.poll);
      clearInterval(hub.heartbeat);
      clearTimeout(hub.timer);
      await hub.log.syncing?.catch(() => {});
      while (hub.log.saving) await delay(10);
      for (const instance of [laptop, separate, owner, hub.log])
        instance.db.close();
      rmSync(root, { recursive: true, force: true, maxRetries: 5 });
    },
  };
}
