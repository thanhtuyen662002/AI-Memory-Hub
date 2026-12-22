import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import {
  mkdtempSync,
  rmSync,
  readFileSync,
  writeFileSync,
  existsSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { createInterface } from "node:readline";
import ssh2 from "ssh2";
import { Accounts } from "../server/accounts.mjs";
import { Ledger } from "../server/ledger.mjs";
import { Hub } from "../agent/hub.mjs";
import { LaptopMerge } from "../agent/merge.mjs";
import { Log } from "../agent/log.mjs";
import { seal } from "../agent/log.mjs";
import {
  manageRecovery,
  wrapVault,
  unwrapVault,
  revision,
} from "../agent/vault-recovery.mjs";
import { setTimeout as delay } from "node:timers/promises";
import { prepare } from "../agent/first.mjs";
import { MemberLink, authenticate } from "../agent/member.mjs";
import { credentials, connect } from "../agent/vps.mjs";
import { inspect, pairDirect, directSession } from "../agent/direct.mjs";
const gen = () => ssh2.utils.generateKeyPairSync("ed25519");
const pin = (k) =>
  "SHA256:" +
  createHash("sha256")
    .update(Buffer.from(k.public.split(" ")[1], "base64"))
    .digest("base64")
    .replace(/=+$/, "");
const scratch = (t, beforeClean) => {
  const base = mkdtempSync(join(tmpdir(), "hub direct "));
  t.after(() => {
    beforeClean?.();
    rmSync(base, { recursive: true, force: true, maxRetries: 5 });
  });
  return base;
};
const windows = { skip: process.platform !== "win32", timeout: 30000 };
test(
  "direct SSH verifies both independent pins before authentication and rejects changed metadata",
  windows,
  async (t) => {
    const base = scratch(t),
      host = gen(),
      client = gen();
    const metadata = join(base, "VPS.txt");
    writeFileSync(join(base, "test.key"), client.private);
    const set = (h, k) =>
      writeFileSync(metadata, ["opc@127.0.0.1", pin(h), pin(k)].join("\n"));
    set(host, host);
    assert.throws(() => credentials(base), /không khớp/);
    set(host, client);
    let attempts = 0;
    const server = new ssh2.Server({ hostKeys: [host.private] }, (c) => {
      c.on("error", () => {}).on("authentication", (ctx) => {
        attempts++;
        if (
          ctx.method === "publickey" &&
          ctx.key.data.equals(credentials(base).key.getPublicSSH())
        )
          ctx.accept();
        else ctx.reject();
      });
    });
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    t.after(() => server.close());
    const config = { ...credentials(base), port: server.address().port };
    await assert.rejects(connect({ ...config, pin: pin(client) }), /vân tay/);
    assert.equal(attempts, 0);
    const link = await connect(config);
    assert.equal(link.known, "127.0.0.1 " + host.public.trim());
    link.close();
    const session = directSession(base, async () => ({
      admin: async () => Response.json({ email: false }),
      close() {},
    }));
    await session("inspect", { folder: base });
    set(client, client);
    await assert.rejects(session("direct", { folder: base }), /kiểm tra lại/);
  },
);
async function setup(t) {
  const base = scratch(t, () => {
      server.close();
      ledger.db.close();
      for (const item of acc.ledgers.values()) item.db.close();
      acc.db.close();
    }),
    dir = join(base, "May thu nghiem");
  prepare(dir);
  const host = gen(),
    keys = new Map(),
    acc = new Accounts(base),
    ledger = new Ledger(base);
  const server = new ssh2.Server({ hostKeys: [host.private] }, (client) => {
    let id;
    client
      .on("error", () => {})
      .on("authentication", (ctx) => {
        if (ctx.method !== "publickey" || ctx.username !== "aimh-link")
          return ctx.reject();
        id = [...keys.keys()].find(
          (i) => keys.get(i) === ctx.key.data.toString("base64"),
        );
        if (!id) return ctx.reject();
        const k = ssh2.utils.parseKey("ssh-ed25519 " + keys.get(id));
        if (ctx.signature && !k.verify(ctx.blob, ctx.signature, ctx.hashAlgo))
          return ctx.reject();
        ctx.accept();
      })
      .on("session", (ok) => {
        ok().on("shell", (accept) => {
          const channel = accept();
          channel.on("error", () => {});
          createInterface({ input: channel }).on("line", (line) => {
            const { seq, body, token, path } = JSON.parse(line);
            try {
              if (path === "/api/sync" && acc.device(token) !== id)
                throw Error("denied");
              const result =
                path === "/api/sync"
                  ? (acc.actor(id) === "owner" ? ledger : acc.store(id)).sync(
                      JSON.parse(body),
                    )
                  : acc.act({ ...JSON.parse(body), id }, false, token);
              channel.write(
                JSON.stringify({
                  seq,
                  status: 200,
                  body: JSON.stringify(result),
                }) + "\n",
              );
            } catch (e) {
              channel.write(
                JSON.stringify({
                  seq,
                  status: 403,
                  body: JSON.stringify({ error: e.message }),
                }) + "\n",
              );
            }
          });
        });
      });
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const original = MemberLink.prototype.connect;
  t.mock.method(MemberLink.prototype, "connect", function () {
    this.port = server.address().port;
    return original.call(this);
  });
  const call = (admin, token) => async (_, body) => {
    try {
      const r = acc.act(JSON.parse(body), admin, token);
      if (r.members) r.members = r.members.filter((m) => !keys.has(m.id));
      return Response.json(r);
    } catch (e) {
      return Response.json({ error: e.message }, { status: 403 });
    }
  };
  const vps = {
    store: async () => null,
    ip: "127.0.0.1",
    known: "127.0.0.1 " + host.public.trim(),
    admin: call(true),
    member: (token) => call(false, token),
    authorize: async (id, key, op) => {
      if (op === "remove") {
        if (keys.get(id) === key) keys.delete(id);
        return;
      }
      if (keys.has(id)) throw Error("duplicate");
      keys.set(id, key);
    },
  };
  return {
    dir,
    base,
    ledger,
    vps,
    acc,
    keys,
    read: (name) => readFileSync(join(dir, name), "utf8"),
  };
}
const password = randomUUID(),
  adminPassword = randomUUID();
const separate = {
  mode: "separate",
  email: "owner@example.test",
  consent: true,
  registered: false,
  password,
  repeat: password,
  adminPassword,
  adminRepeat: adminPassword,
};
test(
  "explicit owner bootstrap and isolated vault over real Windows OpenSSH, no admin secret saved",
  windows,
  async (t) => {
    const { dir, vps, acc, read, keys } = await setup(t);
    await assert.rejects(pairDirect(dir, vps, { ...separate, consent: false }));
    assert(!acc.get("owner"));
    await pairDirect(dir, vps, separate);
    const profile = JSON.parse(read("profile.json"));
    assert.equal(profile.direct, "separate");
    assert.equal(acc.actor(profile.member), profile.member);
    assert.equal(acc.device(read("access")), profile.member);
    assert.equal(keys.size, 1);
    assert(!read("profile.json").includes(adminPassword));
    assert(!read("profile.json").includes(password));
    assert(!read("profile.json").includes("owner@"));
    assert.equal(read("vault.key").length, 64);
    await assert.rejects(pairDirect(dir, vps, separate), /ghi đè/);
    assert.equal(keys.size, 1);
  },
);
test(
  "direct primary pairing rejects wrong password and expired grant, syncs same key, binds once, revokes",
  windows,
  async (t) => {
    const { dir, vps, acc, keys, read } = await setup(t);
    await authenticate(vps.admin, {
      op: "register",
      email: separate.email,
      password: adminPassword,
    });
    const v = acc.act({ op: "companion" }, true),
      vault = randomBytes(32).toString("hex");
    await authenticate(
      vps.admin,
      { op: "register", email: v.email, password },
      v.id,
      v.ticket,
      vault,
    );
    const a = { mode: "primary", password, repeat: password, id: v.id };
    acc.db.prepare("UPDATE people SET expires=0 WHERE id=?").run(v.id);
    await assert.rejects(pairDirect(dir, vps, a), /hết hạn/);
    acc.db
      .prepare("UPDATE people SET expires=? WHERE id=?")
      .run(v.expires, v.id);
    await assert.rejects(
      pairDirect(dir, vps, {
        ...a,
        password: password + "!",
        repeat: password + "!",
      }),
      /mật khẩu/,
    );
    assert.equal(keys.size, 0);
    assert(!existsSync(join(dir, "profile.json")));
    await pairDirect(dir, vps, a);
    assert.equal(read("vault.key"), vault);
    assert.equal(acc.actor(acc.device(read("access"))), "owner");
    assert.deepEqual((await inspect(vps)).pending, []);
    acc.act({ op: "disable", id: v.id }, true);
    assert(!acc.device(read("access")));
  },
);
test(
  "lost response after SSH grant removes own key and pending invitation, keeps owner",
  windows,
  async (t) => {
    const { dir, vps, acc, keys } = await setup(t);
    const authorize = vps.authorize;
    vps.authorize = async (...args) => {
      await authorize(...args);
      if (args[2] !== "remove") throw Error("offline");
    };
    await assert.rejects(pairDirect(dir, vps, separate), /offline/);
    assert.equal(keys.size, 0);
    assert.equal(acc.get("owner").email, separate.email);
    assert.equal(acc.act({ op: "list" }, true).members.length, 0);
    assert(!existsSync(join(dir, "profile.json")));
  },
);

test("recovery binds the host and ciphertext, rejects stale updates, replaces and removes only after verification", async () => {
  const known = "192.0.2.1 " + gen().public,
    vault = randomBytes(32).toString("hex"),
    pwd = randomUUID();
  let raw = null;
  const owner = {
    known,
    store: async (expected, next) => {
      if (expected !== undefined) {
        assert.equal(expected, revision(raw));
        raw = next;
      }
      return raw;
    },
  };
  const item = { id: randomUUID(), kind: "entry", seq: 1 };
  item.blob = seal(Buffer.from(vault, "hex"), item, { text: "fixture" });
  let empty = true;
  const call = async () =>
    Response.json(empty ? { items: [], head: 0 } : { items: [item], head: 1 });
  const change = (opts, valid = true) =>
    manageRecovery(
      owner,
      {
        op: "recoverySave",
        password: pwd,
        repeat: pwd,
        adminPassword,
        revision: "none",
        ...opts,
      },
      vault,
      call,
      () => valid,
    );
  await assert.rejects(
    change({ password: adminPassword, repeat: adminPassword }),
  );
  await assert.rejects(change({}), /chưa có dữ liệu/);
  empty = false;
  await assert.rejects(change({}, false), /Phiên/);
  assert.equal(raw, null);
  const saved = await change({});
  const first = raw;
  await assert.rejects(
    change({ revision: saved.revision }),
    /khác mật khẩu cũ/,
  );
  assert(saved.enabled);
  assert(!raw.includes(vault) && !raw.includes(pwd));
  assert.equal(await unwrapVault(known, pwd, raw), vault);
  await assert.rejects(unwrapVault("192.0.2.1 " + gen().public, pwd, raw));
  const damaged = JSON.parse(raw);
  damaged.blob = (damaged.blob[0] === "b" ? "a" : "b") + damaged.blob.slice(1);
  await assert.rejects(unwrapVault(known, pwd, JSON.stringify(damaged)));
  await assert.rejects(change({}), /thay đổi/);
  assert.equal(raw, first);
  const next = randomUUID();
  const rotated = await change({
    revision: saved.revision,
    password: next,
    repeat: next,
  });
  await assert.rejects(unwrapVault(known, pwd, raw));
  assert.equal(await unwrapVault(known, next, raw), vault);
  await assert.rejects(
    change({
      op: "recoveryRemove",
      revision: saved.revision,
      confirm: "remove",
    }),
  );
  await assert.rejects(
    change({ op: "recoveryRemove", revision: rotated.revision }),
  );
  assert.equal(
    (
      await change({
        op: "recoveryRemove",
        revision: rotated.revision,
        confirm: "remove",
      })
    ).enabled,
    false,
  );
  assert.equal(raw, null);
});
test(
  "password recovery via OpenSSH uses the owner ledger, automatically syncs both ways and can be revoked",
  windows,
  async (t) => {
    const { dir, base, acc, keys, vps, ledger, read } = await setup(t);
    const pcDir = join(base, "PC");
    prepare(pcDir);
    const relay = async (path, data) =>
      Response.json(ledger.sync(JSON.parse(data)));
    const pc = new Hub(pcDir, relay);
    let laptop, link;
    try {
      await authenticate(vps.admin, {
        op: "register",
        email: separate.email,
        password: adminPassword,
      });
      const task = randomUUID(),
        source = pc.log.add(task, { type: "user", text: "sample PC" });
      await pc.sync();
      const recoveryPassword = randomUUID();
      let raw = await wrapVault(
        vps.known,
        recoveryPassword,
        pc.log.key.toString("hex"),
      );
      vps.store = async () => raw;
      const params = {
        mode: "recover",
        revision: revision(raw),
        password,
        repeat: password,
        recoveryPassword,
      };
      await assert.rejects(
        pairDirect(dir, vps, { ...params, recoveryPassword: randomUUID() }),
        /Mật khẩu/,
      );
      assert.equal(keys.size, 0);
      assert.equal(acc.act({ op: "list" }, true).members.length, 0);
      const real = raw;
      raw = await wrapVault(
        vps.known,
        recoveryPassword,
        randomBytes(32).toString("hex"),
      );
      await assert.rejects(pairDirect(dir, vps, params), /thay đổi/);
      await assert.rejects(
        pairDirect(dir, vps, { ...params, revision: revision(raw) }),
        /không khớp dữ liệu/,
      );
      assert.equal(keys.size, 0);
      assert(!existsSync(join(dir, "vault.key")));
      assert(!existsSync(join(dir, "profile.json")));
      raw = real;
      await pairDirect(dir, vps, params);
      const profile = JSON.parse(read("profile.json"));
      assert.equal(profile.direct, "primary");
      assert.equal(acc.actor(profile.member), "owner");
      assert.equal(keys.size, 1);
      assert(!read("profile.json").includes(recoveryPassword));
      assert.equal(read("vault.key"), pc.log.key.toString("hex"));
      const token = read("access");
      link = new MemberLink(dir, vps.ip);
      laptop = new Hub(dir, (path, body) => link.call(path, body, token));
      assert.notEqual(pc.log.device, laptop.log.device);
      const until = async (check) => {
        const end = Date.now() + 14500;
        while (!check() && Date.now() < end) await delay(100);
        assert(check());
      };
      const laptopEntry = laptop.log.add(task, {
        type: "user",
        text: "sample laptop",
      });
      await until(
        () => pc.log.events.has(laptopEntry) && laptop.log.events.has(source),
      );
      assert.equal(pc.log.rows(task).length, 2);
      assert.equal(laptop.log.rows(task).length, 2);
      raw = null;
      assert.equal((await inspect(vps)).recovery, false);
      assert.equal(acc.device(token), profile.member);
      acc.act({ op: "disable", id: profile.member }, true);
      await assert.rejects(laptop.sync());
      assert(!acc.device(token));
    } finally {
      for (const hub of [pc, laptop].filter(Boolean)) {
        clearInterval(hub.poll);
        clearInterval(hub.heartbeat);
        clearTimeout(hub.timer);
        await hub.log.syncing?.catch(() => {});
        while (hub.log.saving) await delay(30);
        hub.log.db.close();
      }
      link?.close();
    }
  },
);

test(
  "laptop to primary via real OpenSSH: two ten-character passwords, source revoke, replay, two-way sync",
  windows,
  async (t) => {
    const { dir, base, vps, acc, ledger, read } = await setup(t);
    const laptopPassword = randomUUID().slice(0, 10),
      primaryPassword = randomUUID().slice(0, 10),
      recoveryPassword = randomUUID().slice(0, 10),
      ownerPassword = randomUUID().slice(0, 10);
    const primaryDir = join(dir, "primary"),
      pcDir = join(base, "PC");
    prepare(primaryDir);
    prepare(pcDir);
    await assert.rejects(
      pairDirect(dir, vps, {
        ...separate,
        password: "123456789",
        repeat: "123456789",
      }),
    );
    await pairDirect(dir, vps, {
      ...separate,
      password: laptopPassword,
      repeat: laptopPassword,
      adminPassword: ownerPassword,
      adminRepeat: ownerPassword,
    });
    const source = JSON.parse(read("profile.json"));
    const sourceLog = new Log(dir),
      pc = new Log(pcDir);
    const task = randomUUID(),
      project = "Bản thử";
    const fromLaptop = sourceLog.add(task, {
      project,
      type: "user",
      text: "sample laptop",
    });
    const fromPC = pc.add(randomUUID(), {
      project,
      type: "user",
      text: "sample PC",
    });
    await sourceLog.sync((b) => acc.store(source.member).sync(b));
    await pc.sync((b) => ledger.sync(b));
    const raw = await wrapVault(
      vps.known,
      recoveryPassword,
      pc.key.toString("hex"),
    );
    vps.store = async () => raw;
    await pairDirect(primaryDir, vps, {
      mode: "recover",
      revision: revision(raw),
      password: primaryPassword,
      repeat: primaryPassword,
      recoveryPassword,
    });
    const target = JSON.parse(
      readFileSync(join(primaryDir, "profile.json"), "utf8"),
    );
    const link = new MemberLink(primaryDir, vps.ip);
    const token = readFileSync(join(primaryDir, "access"), "utf8");
    const hub = new Hub(primaryDir, (path, body) =>
      link.call(path, body, token),
    );
    hub.member = target.member;
    const merge = (hub.merger = new LaptopMerge(hub));
    const preview = () =>
      merge.run(
        { op: "mergePreview", laptopPassword, primaryPassword },
        "mine",
        () => true,
      );
    const commit = (token) =>
      merge.run({ op: "mergeCommit", token }, "mine", () => true);
    try {
      await assert.rejects(
        merge.run(
          { op: "mergePreview", laptopPassword: "bad-secret", primaryPassword },
          "mine",
          () => true,
        ),
      );
      const first = await preview();
      assert.equal(first.events, 1);
      assert(hub.log.events.has(fromPC) && !hub.log.events.has(fromLaptop));
      acc.act({ op: "disable", id: source.member }, true);
      await assert.rejects(commit(first.token));
      assert(!hub.log.events.has(fromLaptop));
      acc.act({ op: "enable", id: source.member }, true);
      const second = await preview();
      const result = await commit(second.token);
      assert.equal(result.pending, false);
      assert(hub.log.events.has(fromLaptop));
      assert.equal(sourceLog.all.length, 1);
      await pc.sync((b) => ledger.sync(b));
      assert(pc.events.has(fromLaptop));
      const answer = pc.add(task, {
        project,
        type: "answer",
        text: "PC reply",
      });
      await pc.sync((b) => ledger.sync(b));
      await hub.sync();
      assert(hub.log.events.has(answer));
      assert.equal((await preview()).events, 0);
      assert.equal(
        acc.store(source.member).sync({ batch: [], cursor: 0 }).items.length,
        1,
      );
    } finally {
      merge.cancel();
      clearInterval(hub.poll);
      clearInterval(hub.heartbeat);
      clearTimeout(hub.timer);
      await hub.log.syncing?.catch(() => {});
      while (hub.log.saving) await delay(10);
      sourceLog.db.close();
      pc.db.close();
      hub.log.db.close();
      link.close();
    }
  },
);
