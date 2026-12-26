// All of the Hub goes to another folder. Invented data. The power goes at every
// step, played by a process that ends there.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { AccountFolders, accountName, askMove, askTidy, describe, dropOld, homeOf, meaningOf, memoryOf, missing, move, oldOnes, placeOf, placesOf, projectsOf, retire, settled, tidy, untidy, weighOld } from "../agent/place.mjs";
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
  const names = { [may]: "Codex - May", [bo]: "Antigravity - Bo" };
  return { dir, base, root, drive, put, ask: (to = drive) => askMove(base, to, { root: placeOf(base).program || root, people: { [me]: email }, names }) };
}
const all = (dir) => (existsSync(dir) ? readdirSync(dir, { recursive: true, withFileTypes: true }) : []).filter((e) => e.isFile())
  .map((e) => join(e.parentPath, e.name).slice(dir.length + 1).replaceAll("\\", "/")).filter((f) => !f.includes("/link/")).sort();
const prints = (dir) => all(dir).map((f) => f + " " + createHash("sha256").update(readFileSync(join(dir, f))).digest("hex"));
const wanted = [".hub-place", "Search/model-e5-v1/model.bin", email + "/Memory/backups/2026-12-25.sqlite", email + "/Memory/work.db", email + "/Work/big.enc", email + "/Work/copy-1/src/a.js",
  email + "/Work/drafts-a.enc", email + "/Work/profiles.enc", email + "/Accounts/Antigravity - Bo/.gemini/oauth_creds.json", email + "/Accounts/Antigravity - Bo/.hub-account",
  email + "/Accounts/Codex - May/.codex/auth.json", email + "/Accounts/Codex - May/.codex/sessions/1.jsonl", email + "/Accounts/Codex - May/.hub-account", "session.dpapi"].sort();

test("the Hub moves with everything it has, under names one can read, and the old copy waits for a yes", (t) => {
  const m = machine(t), { to } = m.ask();
  assert.equal(to, join(m.drive, "Hub Windows"));
  assert.equal(homeOf(m.base), m.base, "nothing has happened yet");
  const before = prints(m.base).filter((x) => !x.startsWith("place.json"));
  assert.equal(move(m.base), true);
  const home = homeOf(m.base);
  assert.deepEqual(all(home), wanted);
  assert.deepEqual(prints(m.base).filter((x) => !x.startsWith("place.json")), before);
  assert.deepEqual(all(join(to, "App")), [".hub-place", "agent/finora.mjs", "node/node.exe"]);
  assert.equal(memoryOf(home, me, email), join(home, email, "Memory"));
  const at = placesOf(memoryOf(home, me, email)), folders = new AccountFolders(at.accounts);
  assert.equal(folders.of({ id: may, agent: "codex", name: "Mây" }), join(at.accounts, "Codex - May"));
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
    if (at === "copy") m.put(join(m.drive, "Hub Windows", "Data", email, "Memory", "work.db"), "ha");
    assert.equal(homeOf(m.base) === m.base, at !== "switched", at);
    assert.equal(move(m.base), at !== "switched", at);
    assert.deepEqual(all(homeOf(m.base)), wanted, at);
    assert.equal(readFileSync(join(homeOf(m.base), email, "Memory", "work.db"), "utf8"), join(m.base, me + "/work.db"));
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
  m.put(join(m.drive, "Hub Windows", "Data", ".hub-place"), JSON.stringify({ id: randomUUID(), done: true }));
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
  m.put(join(first, email, "Temp", "session-1", "x"));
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
  assert.equal(f.of(p), join(at.accounts, "Codex - May (2)"));
  assert.equal(f.rename(p), false);
  assert.equal(f.rename({ ...p, name: 'Lan <"1">' }), true);
  assert.equal(new AccountFolders(at.accounts).of(p), join(at.accounts, "Codex - Lan --1--"));
  let size;
  measure({ accounts: [{ name: "Mây", agent: "codex", path: f.of({ id: may, agent: "codex", name: "Mây" }) }], ai: at.ai, projects: [], memory: [dir], meaning: "", programs: [], old: describe(m.base).old }, (v) => (size = v));
  assert.ok(size.accounts[0].talks > 0 && size.old > 3e6 && size.memory > 0 && size.work > 0);
  forget(dir);
  assert.ok(existsSync(join(at.accounts, "Codex - May", ".codex", "auth.json")) && !existsSync(join(at.accounts, "Codex - May", ".codex", "sessions")) && !existsSync(join(at.ai, "drafts-a.enc")));
});

// ---- The one day on which these folders had Vietnamese names

const before = { Memory: "Bộ nhớ", Accounts: "Tài khoản AI", Work: "Dự án", Temp: "Tạm", Search: "Tìm theo ý nghĩa", App: "Chương trình", Data: "Dữ liệu" };
function yesterday(t) {
  const m = machine(t), to = join(m.drive, "Hub Windows"), own = join(to, "Data", email);
  m.ask();
  move(m.base);
  m.put(join(own, "Temp", "x"));
  for (const n of ["Memory", "Accounts", "Work", "Temp"]) renameSync(join(own, n), join(own, before[n]));
  renameSync(join(to, "Data", "Search"), join(to, "Data", before.Search));
  for (const n of ["App", "Data"]) renameSync(join(to, n), join(to, before[n]));
  settled(m.base);
  writeFileSync(join(m.base, "place.json"), JSON.stringify({ ...placeOf(m.base), home: join(to, before.Data), program: join(to, before.App) }));
  return { ...m, to, own, app: all(join(to, before.App)) };
}
const now = [...wanted, email + "/Temp/x"].sort();

test("the names from before change only when asked, and every folder is found meanwhile", (t) => {
  const m = yesterday(t), home = homeOf(m.base), dir = memoryOf(home, me, email);
  assert.deepEqual([untidy(m.base), tidy(m.base), homeOf(m.base)], [true, false, join(m.to, before.Data)], "an update that fails must find the old names");
  assert.equal(dir, join(home, email, before.Memory));
  assert.equal(meaningOf(home), join(home, before.Search));
  assert.ok(Object.values(placesOf(dir)).filter((x) => typeof x === "string").every(existsSync));
  const old = describe(m.base).old;
  askTidy(m.base);
  assert.equal(tidy(m.base), true);
  assert.deepEqual([all(homeOf(m.base)), homeOf(m.base), placeOf(m.base).program], [now, join(m.to, "Data"), join(m.to, "App")]);
  assert.deepEqual(all(join(m.to, "App")), m.app);
  assert.deepEqual([untidy(m.base), tidy(m.base), settled(m.base), settled(m.base, "projects"), settled(m.base, "projects")], [false, false, true, true, false]);
  // The program under its old name goes by itself. What waited for a yes still waits.
  assert.deepEqual([oldOnes(m.base, true), describe(m.base).old], [[join(m.to, before.App)], old]);
  dropOld(m.base, true);
  assert.deepEqual([readdirSync(m.to).sort(), oldOnes(m.base, true), describe(m.base).old], [["App", "Data"], [], old]);
  dropOld(m.base);
  assert.deepEqual([all(homeOf(m.base)), describe(m.base).old], [now, []]);
});

test("the power goes in the middle of the new names, or a folder is held, and nothing is lost", (t) => {
  const same = (m) => prints(homeOf(m.base)).map((x) => x.split(" ").at(-1)).sort();
  for (const at of ["inside", "renamed", "copied"]) {
    const m = yesterday(t), files = same(m);
    askTidy(m.base);
    const code = `import {tidy} from ${JSON.stringify(new URL("../agent/place.mjs", import.meta.url).href)};tidy(process.argv[1],s=>s===${JSON.stringify(at)}&&process.exit(9))`;
    assert.throws(() => execFileSync(process.execPath, ["--input-type=module", "-e", code, m.base], { stdio: "ignore" }), (e) => e.status === 9);
    // The Hub opens as it is, with all it had.
    assert.deepEqual([missing(m.base), same(m), readFileSync(join(memoryOf(homeOf(m.base), me, email), "work.db"), "utf8")], ["", files, join(m.base, me + "/work.db")], at);
    assert.ok(existsSync(join(placeOf(m.base).program, "agent", "finora.mjs")), at);
    assert.equal(tidy(m.base), false, "not at every start");
    assert.equal(untidy(m.base), true, at);
    askTidy(m.base);
    assert.equal(tidy(m.base), true, at);
    assert.deepEqual([all(homeOf(m.base)), all(placeOf(m.base).program)], [now, m.app], at);
  }
  // Something of the owner has the name. The old one stays in use, and it ends after three tries.
  const m = yesterday(t);
  m.put(join(m.to, "App", "mine.txt"));
  for (let i = 0; i < 3; i++) (assert.equal(untidy(m.base), true), askTidy(m.base), tidy(m.base));
  assert.deepEqual([untidy(m.base), placeOf(m.base).program, all(join(m.to, "App")), all(homeOf(m.base))], [false, join(m.to, before.App), ["mine.txt"], now]);
});

test("a second move brings the new names, and the projects of the owner stay where they are", (t) => {
  const m = yesterday(t), far = join(m.dir, "E");
  mkdirSync(far);
  m.put(join(m.to, "Projects", "Game", "main.cs"));
  m.ask(far);
  assert.equal(move(m.base), true);
  assert.deepEqual(all(homeOf(m.base)), wanted);
  dropOld(m.base);
  assert.deepEqual(all(m.drive), ["Hub Windows/Projects/Game/main.cs"]);
  // And back, beside them.
  askMove(m.base, m.drive, { root: placeOf(m.base).program, taken: [join(m.to, "Projects")] });
  assert.equal(move(m.base), true);
  assert.deepEqual([all(homeOf(m.base)), projectsOf(homeOf(m.base)), projectsOf(memoryOf(homeOf(m.base), me, email)), projectsOf(m.base)], [wanted, join(m.to, "Projects"), join(m.to, "Projects"), ""]);
  assert.ok(existsSync(join(m.to, "Projects", "Game", "main.cs")));
});

test("names of accounts are plain on the disk, and two that look the same stay apart", (t) => {
  const name = (name, agent = "codex") => accountName({ name, agent });
  assert.deepEqual([name("Mây☁️"), name("Nếp🌾"), name("Đồng Bộ"), name("日本", "antigravity"), name("🥑")], ["Codex - May", "Codex - Nep", "Codex - Dong Bo", "Antigravity - Account", "Codex - Account"]);
  const m = yesterday(t), at = placesOf(memoryOf(homeOf(m.base), me, email)).accounts, p = { id: randomUUID(), agent: "codex", name: "Lan" };
  renameSync(join(at, "Codex - May"), join(at, "Codex - Mây☁️"));
  const f = new AccountFolders(at);
  f.of({ ...p, name: "May" });
  assert.equal(f.rename({ id: may, agent: "codex", name: "Mây☁️" }), true);
  assert.equal(new AccountFolders(at).of({ id: may, agent: "codex", name: "Mây☁️" }), join(at, "Codex - May (2)"));
  assert.ok(existsSync(join(at, "Codex - May (2)", ".codex", "auth.json")));
});
