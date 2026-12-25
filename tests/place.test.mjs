// All of the Hub goes to another folder. Invented data. The power goes at every
// step, played by a process that ends there.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { AccountFolders, askMove, describe, dropOld, homeOf, memoryOf, missing, move, placeOf, placesOf, retire, settled, weighOld } from "../agent/place.mjs";
import { forget, measure } from "../agent/storage.mjs";

const me = randomUUID(), may = randomUUID(), bo = randomUUID(), email = "chu@example.test";
function machine(t) {
  const dir = mkdtempSync(join(tmpdir(), "hub-place-")), base = join(dir, "C", "finora"), root = join(dir, "C", "Hub"), drive = join(dir, "D");
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));
  const put = (path, text = path) => (mkdirSync(dirname(path), { recursive: true }), writeFileSync(path, text));
  for (const f of ["session.dpapi", "meaning/model-e5-v1/model.bin", "update/old/x", me + "/work.db", me + "/backups/2026-12-25.sqlite", me + "/ai/profiles.enc", me + "/ai/drafts-a.enc", me + "/ai/copy-1/src/a.js",
    me + "/ai/session-x/work/a.js", me + "/ai/" + may + "/.codex/auth.json", me + "/ai/" + may + "/.codex/sessions/1.jsonl", me + "/ai/" + bo + "/.gemini/oauth_creds.json"]) put(join(base, f));
  writeFileSync(join(base, me, "ai", "big.enc"), Buffer.alloc(3e6, 7));
  symlinkSync(drive, join(base, me, "ai", may, "link"), "junction");
  for (const f of ["agent/finora.mjs", "node/node.exe"]) put(join(root, f));
  mkdirSync(drive);
  const names = { [may]: "Codex - Mây", [bo]: "Antigravity - Bơ" };
  return { dir, base, root, drive, put, ask: (to = drive) => askMove(base, to, { root: placeOf(base).program || root, people: { [me]: email }, names }) };
}
const all = (dir) => (existsSync(dir) ? readdirSync(dir, { recursive: true, withFileTypes: true }) : []).filter((e) => e.isFile())
  .map((e) => join(e.parentPath, e.name).slice(dir.length + 1).replaceAll("\\", "/")).filter((f) => !f.includes("/link/")).sort();
const prints = (dir) => all(dir).map((f) => f + " " + createHash("sha256").update(readFileSync(join(dir, f))).digest("hex"));
const wanted = [".hub-place", "Tìm theo ý nghĩa/model-e5-v1/model.bin", email + "/Bộ nhớ/backups/2026-12-25.sqlite", email + "/Bộ nhớ/work.db", email + "/Dự án/big.enc", email + "/Dự án/copy-1/src/a.js",
  email + "/Dự án/drafts-a.enc", email + "/Dự án/profiles.enc", email + "/Tài khoản AI/Antigravity - Bơ/.gemini/oauth_creds.json", email + "/Tài khoản AI/Antigravity - Bơ/.hub-account",
  email + "/Tài khoản AI/Codex - Mây/.codex/auth.json", email + "/Tài khoản AI/Codex - Mây/.codex/sessions/1.jsonl", email + "/Tài khoản AI/Codex - Mây/.hub-account", "session.dpapi"].sort();

test("the Hub moves with everything it has, under names one can read, and the old copy waits for a yes", (t) => {
  const m = machine(t), { to } = m.ask();
  assert.equal(to, join(m.drive, "Hub Windows"));
  assert.equal(homeOf(m.base), m.base, "nothing has happened yet");
  const before = prints(m.base).filter((x) => !x.startsWith("place.json"));
  assert.equal(move(m.base), true);
  const home = homeOf(m.base);
  assert.deepEqual(all(home), wanted);
  assert.deepEqual(prints(m.base).filter((x) => !x.startsWith("place.json")), before);
  assert.deepEqual(all(join(to, "Chương trình")), [".hub-place", "agent/finora.mjs", "node/node.exe"]);
  assert.equal(memoryOf(home, me, email), join(home, email, "Bộ nhớ"));
  const at = placesOf(memoryOf(home, me, email)), folders = new AccountFolders(at.accounts);
  assert.equal(folders.of({ id: may, agent: "codex", name: "Mây" }), join(at.accounts, "Codex - Mây"));
  assert.deepEqual([settled(m.base), settled(m.base), move(m.base)], [true, false, false]);
  // An old Hub that somebody opens finds no sign-in there.
  retire(m.base);
  assert.ok(!existsSync(join(m.base, "session.dpapi")));
  assert.deepEqual(describe(m.base, m.root).old, [m.base, m.root]);
  assert.ok(weighOld(m.base) > 3e6);
  dropOld(m.base);
  assert.deepEqual([all(m.base), existsSync(m.root), describe(m.base, m.root).old], [["place.json"], false, []]);
  assert.deepEqual(all(home), wanted);
});

test("when the power goes in the middle nothing is lost, and the next start moves again", (t) => {
  for (const at of ["copy", "copied", "switched"]) {
    const m = machine(t);
    m.ask();
    const before = prints(m.base).filter((x) => !x.startsWith("place.json")), code = `import {move} from ${JSON.stringify(new URL("../agent/place.mjs", import.meta.url).href)};move(process.argv[1],s=>s===${JSON.stringify(at)}&&process.exit(9))`;
    assert.throws(() => execFileSync(process.execPath, ["--input-type=module", "-e", code, m.base], { stdio: "ignore" }), (e) => e.status === 9);
    assert.deepEqual(prints(m.base).filter((x) => !x.startsWith("place.json")), before, at);
    // Half a file, as a disk leaves it.
    if (at === "copy") m.put(join(m.drive, "Hub Windows", "Dữ liệu", email, "Bộ nhớ", "work.db"), "ha");
    assert.equal(homeOf(m.base) === m.base, at !== "switched", at);
    assert.equal(move(m.base), at !== "switched", at);
    assert.deepEqual(all(homeOf(m.base)), wanted, at);
    assert.equal(readFileSync(join(homeOf(m.base), email, "Bộ nhớ", "work.db"), "utf8"), join(m.base, me + "/work.db"));
  }
});

test("a file that changes meanwhile, or a place that is taken, leaves the Hub where it is", (t) => {
  const m = machine(t);
  m.ask();
  assert.equal(move(m.base, (s) => s === "copied" && assert.fail("held")), false);
  assert.match(describe(m.base, m.root).issue, /vẫn dùng chỗ cũ/);
  assert.deepEqual([homeOf(m.base), placeOf(m.base).next, all(m.drive)], [m.base, undefined, []]);
  for (const [to, why] of [["D:relative", /có sẵn/], [join(m.dir, "none"), /có sẵn/], [m.base, /Hub đã ở/], [m.root, /Hub đã ở/]]) assert.throws(() => m.ask(to), why, to);
  assert.throws(() => askMove(m.base, m.drive, { root: m.root, taken: [m.drive] }), /dự án/);
  // The Hub of somebody else on this PC, or any other files.
  m.put(join(m.drive, "Hub Windows", "Dữ liệu", ".hub-place"), JSON.stringify({ id: randomUUID(), done: true }));
  assert.throws(() => m.ask(), /chứa tệp khác/);
  rmSync(join(m.drive, "Hub Windows"), { recursive: true });
  m.put(join(m.drive, "Hub Windows", "note.txt"));
  assert.throws(() => m.ask(), /chứa tệp khác/);
  assert.equal(all(m.drive).length, 1);
});

test("it can move once more, and says so when its drive is away", (t) => {
  const m = machine(t), far = join(m.dir, "E");
  mkdirSync(far);
  m.ask();
  move(m.base);
  const first = homeOf(m.base);
  m.put(join(first, email, "Tạm", "session-1", "x"));
  m.ask(far);
  assert.equal(move(m.base), true);
  assert.deepEqual(all(homeOf(m.base)), wanted);
  assert.equal(describe(m.base).old.length, 4);
  dropOld(m.base);
  assert.deepEqual([all(m.drive), all(homeOf(m.base))], [[], wanted]);
  assert.equal(missing(m.base), "");
  rmSync(far, { recursive: true });
  assert.match(missing(m.base), /Cắm lại ổ đĩa/);
  assert.throws(() => dropOld(m.base), /giữ lại/);
});

test("account folders follow the names, and tidying knows both ways to keep them", (t) => {
  const m = machine(t);
  m.ask();
  move(m.base);
  const dir = memoryOf(homeOf(m.base), me, email), at = placesOf(dir), f = new AccountFolders(at.accounts);
  const p = { id: randomUUID(), agent: "codex", name: "Mây" };
  assert.equal(f.of(p), join(at.accounts, "Codex - Mây (2)"));
  assert.equal(f.rename(p), false);
  assert.equal(f.rename({ ...p, name: 'Lan <"1">' }), true);
  assert.equal(new AccountFolders(at.accounts).of(p), join(at.accounts, "Codex - Lan --1--"));
  let size;
  measure({ accounts: [{ name: "Mây", agent: "codex", path: f.of({ id: may, agent: "codex", name: "Mây" }) }], ai: at.ai, projects: [], memory: [dir], meaning: "", programs: [], old: describe(m.base).old }, (v) => (size = v));
  assert.ok(size.accounts[0].talks > 0 && size.old > 3e6 && size.memory > 0 && size.work > 0);
  forget(dir);
  assert.ok(existsSync(join(at.accounts, "Codex - Mây", ".codex", "auth.json")) && !existsSync(join(at.accounts, "Codex - Mây", ".codex", "sessions")) && !existsSync(join(at.ai, "drafts-a.enc")));
});
