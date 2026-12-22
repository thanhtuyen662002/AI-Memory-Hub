// Keys and passwords never reach an AI or the history. Harmless code does. The
// samples are put together here, so no text in this file looks like a real key.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { clean, secretsIn } from "../agent/log.mjs";
import { checkText } from "../server/files.mjs";

let seed = 0;
const all = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789", hex = "0123456789abcdef";
const make = (n, set = all) => {
  let s = "";
  while (s.length < n) for (const b of createHash("sha256").update("sample" + seed++).digest()) if (s.length < n) s += set[b % set.length];
  return s;
};
const words = (...parts) => parts.join("");

test("real key formats are hidden wherever they stand", () => {
  for (const [name, key] of Object.entries({
    openai: words("sk", "-proj-", make(48)), anthropic: words("sk", "-ant-api03-", make(80)), google: words("AI", "za", make(35)),
    aws: words("AK", "IA", make(16, "ABCDEFGHIJKLMNOPQRSTUVWXYZ")), awsShort: words("AS", "IA", make(16, "ABCDEFGHIJKLMNOPQRSTUVWXYZ")),
    stripe: words("sk", "_live_", make(24)), stripeLimited: words("rk", "_live_", make(24)), hook: words("whs", "ec_", make(32)),
    github: words("gh", "p_", make(36)), gitlab: words("gl", "pat-", make(20)), slack: words("xo", "xb-", make(40)), npm: words("np", "m_", make(36)),
    mail: words("S", "G.", make(22), ".", make(43)), telegram: words("123456789", ":AA", make(33)), face: words("h", "f_", make(34)),
    ocean: words("dop", "_v1_", make(64, hex)), grok: words("xa", "i-", make(80)), signed: words("ey", "J", make(20), ".", make(40), ".", make(40)),
  })) {
    const text = "Khóa đây: " + key + " nhé.";
    assert.equal(clean(text), "Khóa đây: [đã ẩn] nhé.", name);
    assert.equal(checkText("const x = '" + key + "';"), false, name);
  }
});

test("values next to a telling name are hidden, the name stays", () => {
  const long = make(40);
  for (const [text, want] of [
    ["AWS_SECRET_ACCESS_KEY=" + long, "AWS_SECRET_ACCESS_KEY=[đã ẩn]"],
    ["AccountKey=" + long + ";Suffix=net", "AccountKey=[đã ẩn];Suffix=net"],
    ["DB_PASSWORD=hoalan2026", "DB_PASSWORD=[đã ẩn]"],
    ["password: Mat.Khau2026", "password: [đã ẩn]"],
    ['password = "abc12"', 'password = "[đã ẩn]"'],
    ["Mật khẩu là hoalan2026 nhé", "Mật khẩu là [đã ẩn] nhé"],
    ["redis://:abc12345@cache:6379", "redis://[đã ẩn]@cache:6379"],
    ["postgres://shop:Mat.Khau2026@db.example.com/shop", "postgres://[đã ẩn]@db.example.com/shop"],
  ]) {
    assert.equal(clean(text), want);
    assert.equal(checkText(text), false, text);
  }
});

test("code and sentences about passwords stay as they are", () => {
  for (const text of [
    "if (token === saved) return true;", "max_tokens: 500", '{ password: "Mật khẩu" }', "const secret = process.env.APP_SECRET;",
    "password: form.password2,", "password: Yup.string().min(6)", "Mật khẩu là 8 ký tự trở lên", "Password: required", 'token = "v1.2"',
    'cookie: "hub-theme=dark"', "npm_package_dependencies_react", "password: ${DB_PASSWORD}", 'api_key: "YOUR_API_KEY"', "git@github.com:me/repo.git",
    "Quên mật khẩu? Nhập email để đặt lại.", 'path: "/reset-password/:token"',
  ]) {
    assert.equal(clean(text), text);
    assert.equal(checkText(text), true, text);
  }
});

test("a text made to be slow is still read quickly", () => {
  const k = 30000, start = performance.now();
  for (const text of ["sk-".repeat(k), "eyJ-".repeat(k), " ".repeat(k * 3), "Bearer" + "\t".repeat(k), "password:".repeat(k) + "(", "a://b:".repeat(k), "xapp-".repeat(k)]) secretsIn(text);
  assert(performance.now() - start < 5000);
});
