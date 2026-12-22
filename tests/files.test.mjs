import assert from "node:assert/strict";
import { linkSync, mkdirSync, mkdtempSync, realpathSync, rmSync, statSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { checkFiles, location, materialize, pathIssue, scan, textIssue, visible } from "../server/files.mjs";
import { saveEdit, undo } from "../server/saves.mjs";

test("Project files · real keys and passwords stay out", () => {
  for (const text of [
    'password = "Zx81kfQ0pLm2"', 'password: "Hunter2!"', 'password: "correct horse battery"', '{"password":"Zx81kfQ0pLm2"}',
    'const m = old ? "a" : "b"; const password = "Hunter2!";', "'password' => 'hunter22x'", 'api_key: "9f8e7d6c5b4a39281706"',
    "  api_key: 9f8e7d6c5b4a39281706", "accessToken: 'abc123def456ghi789'", 'accessToken: "AbCdEfGhIjKlMnOpQrSt"', 'SECRET="q1w2e3r4t5y6u7i8"',
    "AWS_SECRET_ACCESS_KEY=" + "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY", 'SECRET_ACCESS_KEY="wJalrXUtnFEMI' + '/K7MDENG"',
    '{"private_key":"MIIEvQIBADANBgkqhkiG9w0BAQ"}', "DATABASE_URL=postgres://app:Zx81kfQ0@db.internal:5432/main",
    "export GITHUB_TOKEN=9f8e7d6c5b4a39281706", "sk-" + "a1".repeat(10), "ghp_" + "a".repeat(36), "AIza" + "b".repeat(35),
    "at-" + "Ab3x".repeat(8), "AKIA" + "ABCD1234EFGH5678", "eyJhbGciOi.eyJzdWIi.abc_def", "-----BEGIN RSA PRIVATE KEY-----",
  ]) assert.match(textIssue("const a = 1;\n" + text), /^Có khóa hoặc mật khẩu ở dòng 2$/, text);
});

test("Project files · ordinary source code goes in", () => {
  for (const text of [
    'autoComplete={isNew ? "new-password" : "current-password"}', 'p.method === "api" ? "--with-api-key" : "--device-auth"',
    "const token = getToken();", "password: string;", "accessToken: AccessTokenProviderV2", "if (token === saved) return;", "max_token: 500",
    'password: "Mật khẩu hiện tại"', 'apiKey: "VITE_API_KEY"', 'api_key: "YOUR_API_KEY"', "apiKey: process.env.API_KEY2", 'password: "${DB_PASSWORD}"',
    'type: "password", name: "password"', 'accesskey: "accessKey"', "git@github.com:me/app.git", "postgres://${user}:${pass}@db/main",
    "postgres://postgres:postgres@localhost/test",
  ]) assert.equal(textIssue(text), "", text);
});

test("Project files · names that belong to code pass, places for keys do not", () => {
  for (const path of ["src/auth.ts", "src/auth/login.ts", "src/token.ts", "src/tokens.css", "src/key-utils.ts", "app/access-control.ts", "src/password-reset.tsx", "src/pages/secrets.vue", "credentials.js", ".eslintrc.json", "app/.prettierrc.yaml"])
    assert.equal(pathIssue(path), "", path);
  for (const path of ["auth.json", "token.yaml", "password.txt", "access.md", "credentials.json", ".credentials.json", "secrets.toml", "secrets/a.ts", "id_rsa.txt", "service-account.json"])
    assert.equal(pathIssue(path), "Tên thường dùng cho nơi cất khóa", path);
  for (const path of [".env", ".env.json", ".mcp.json", ".gitignore", ".npmrc", ".github/ci.yml", ".codex/a.toml"])
    assert.equal(pathIssue(path), "Tệp hoặc thư mục ẩn", path);
  assert.equal(pathIssue("node_modules/a.js"), "Thư mục tạo tự động");
  assert.equal(pathIssue("logo.png"), "Không phải tệp mã hoặc văn bản");
  for (const path of ["../a.js", "a//b.js", "D:/a.js", "a\\b.js", "CON.js", "a.js "]) assert.ok(pathIssue(path), path);
});

test("Project files · everything left out is named with its reason", () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "hub-files-")));
  try {
    for (const dir of ["src", ".github", "node_modules"]) mkdirSync(join(root, dir));
    writeFileSync(join(root, "src/a.ts"), "export const a = 1;\n");
    writeFileSync(join(root, "src/conf.ts"), 'const x = 1;\nconst password = "Hunter2!";\n');
    writeFileSync(join(root, "big.txt"), "x".repeat(400001));
    writeFileSync(join(root, "logo.png"), "x");
    writeFileSync(join(root, ".env"), "A=1");
    const found = scan(root);
    assert.deepEqual(found.files, [{ path: "src/a.ts", text: "export const a = 1;\n" }]);
    assert.deepEqual(Object.fromEntries(found.withheld.map((w) => [w.path, w.why])), {
      "src/conf.ts": "Có khóa hoặc mật khẩu ở dòng 2",
      "big.txt": "Lớn hơn 400 KB",
      "logo.png": "Không phải tệp mã hoặc văn bản",
      ".env": "Tệp hoặc thư mục ẩn",
      ".github/": "Tệp hoặc thư mục ẩn",
      "node_modules/": "Thư mục tạo tự động",
    });
    assert.equal(found.skipped, 3);
    assert.throws(() => checkFiles([{ path: "src/a.ts", text: 'password = "Hunter2!"' }]), /^Error: Không nhận tệp src\/a\.ts\. Có khóa hoặc mật khẩu ở dòng 1\.$/);
    assert.throws(() => checkFiles([{ path: "a.js", text: "" }, { path: "A.js", text: "" }]), /cùng tên A\.js/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("Project files · many pictures never hide a file that somebody has to know of", () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "hub-files-")));
  try {
    for (const dir of ["anh", "node_modules", "src"]) mkdirSync(join(root, dir));
    for (let i = 0; i < 210; i++) writeFileSync(join(root, "anh/mon-" + i + ".jpg"), "x");
    writeFileSync(join(root, "src/conf.ts"), 'const password = "Hunter2!";\n');
    const { withheld, skipped } = scan(root);
    assert.deepEqual([withheld[0].path, withheld[0].why, withheld.length, skipped], ["src/conf.ts", "Có khóa hoặc mật khẩu ở dòng 1", 200, 211]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("Project files · nothing outside the folder gets in, and each text is read once", () => {
  const top = realpathSync(mkdtempSync(join(tmpdir(), "hub-files-"))), root = join(top, "du-an"), other = join(top, "khac");
  try {
    for (const dir of [root, join(root, "src"), other]) mkdirSync(dir);
    writeFileSync(join(root, "src/a.ts"), "export const a = 1;\n");
    writeFileSync(join(other, "rieng.ts"), "export const secret = 2;\n");
    symlinkSync(other, join(root, "lien-ket"), "junction");
    linkSync(join(other, "rieng.ts"), join(root, "hai-ten.ts"));
    const found = scan(root);
    assert.deepEqual(found.files, [{ path: "src/a.ts", text: "export const a = 1;\n" }]);
    assert.equal(found.withheld.find((w) => w.path === "hai-ten.ts")?.why, "Không đọc được");
    assert(!JSON.stringify(found).includes("secret"));
    // The time belongs to the text that was read, so nobody has to read it again.
    assert.deepEqual([...found.times], [["src/a.ts", statSync(join(root, "src/a.ts")).mtimeMs]]);
    assert.throws(() => location(root, "lien-ket/rieng.ts"), /liên kết/);
    assert.throws(() => location(root, "hai-ten.ts"), /liên kết/);
  } finally {
    rmSync(top, { recursive: true, force: true });
  }
});

test("Project files · a project stored under older rules stays whole, the AIs get the rest", () => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), "hub-files-")));
  const stored = [
    { path: "a.ts", text: "export const a = 1;\n" },
    { path: "db.ts", text: 'const url = "postgres://app:Zx81kfQ0@db.internal/main";\n' },
  ];
  try {
    const withheld = [{ path: "db.ts", why: "Có khóa hoặc mật khẩu ở dòng 1" }];
    assert.deepEqual(visible(stored), { files: [stored[0]], withheld });
    assert.deepEqual(materialize(root, stored), withheld);
    assert.deepEqual(scan(root).files, [stored[0]]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("Project files · an undo that failed halfway is done by the next press", () => {
  for (const broken of ["work-a", "saves-a"]) {
    const rows = new Map(), store = {
      full: "",
      load: (name, none) => structuredClone(rows.get(name) ?? none),
      save(name, v) {
        if (name === this.full) throw Error("ENOSPC");
        rows.set(name, structuredClone(v));
      },
    };
    const first = [{ path: "a.md", text: "trước\n" }];
    store.save("work-a", first);
    saveEdit(store, "work-a", "1", [{ path: "a.md", text: "AI viết\n" }, { path: "b.md", text: "mới\n" }]);
    store.full = broken;
    assert.throws(() => undo(store, "work-a", "1"), /ENOSPC/);
    store.full = "";
    undo(store, "work-a", "1");
    assert.deepEqual(rows.get("work-a"), first, broken);
  }
});
