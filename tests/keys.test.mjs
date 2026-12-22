// Keys and passwords never reach an AI or the history. Harmless code does. The
// samples are put together here, so no text in this file looks like a real key.
import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { clean, secretsIn } from "../agent/secrets.mjs";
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
    supabase: words("sb", "_secret_", make(31)), shopify: words("shp", "at_", make(32, hex)), vault: words("hv", "s.", make(40)), figma: words("fi", "gd_", make(40)), docker: words("dckr", "_pat_", make(27)),
    age: words("AGE-", "SECRET-", "KEY-1", make(58, "ABCDEFGHJKLMNPQRSTUVWXYZ023456789")), discord: words("M", make(23), ".", make(6), ".", make(38)),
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
    ["https://shop:P@ss$2026@git.example.com/a.git", "https://[đã ẩn]@git.example.com/a.git"],
    ["mk: hoalan2026", "mk: [đã ẩn]"],
    ["mật khẩu wifi là hoalan2026 nhé", "mật khẩu wifi là [đã ẩn] nhé"],
    ["Mật khẩu của mình là 123456", "Mật khẩu của mình là [đã ẩn]"],
    ["mật khẩu mới: Hoalan@26", "mật khẩu mới: [đã ẩn]"],
    ["Mat khau: hoalan2026", "Mat khau: [đã ẩn]"],
    ["Pass: hoalan2026", "Pass: [đã ẩn]"],
    ["DB_PASSWORD=Hoa$Sua(2026)", "DB_PASSWORD=[đã ẩn]"],
    ["admin password: Sen?Vang#77", "admin password: [đã ẩn]"],
    ["<p>password: hoalan2026</p>", "<p>password: [đã ẩn]</p>"],
    ["(mật khẩu: hoalan2026)", "(mật khẩu: [đã ẩn])"],
    ['API_KEY="long-demo-value"', 'API_KEY="[đã ẩn]"'],
    ["DATABASE_URL=https://admin:Tra$Dao9!@db.example/shop", "DATABASE_URL=https://[đã ẩn]@db.example/shop"],
    ["https://admin:Pass@word1@db.example/shop", "https://[đã ẩn]@db.example/shop"],
    ["Sao mình không đăng nhập được? `password=HoaLan2026`", "Sao mình không đăng nhập được? `password=[đã ẩn]`"],
    ["SESSION_SECRET=abcdefgh12345678", "SESSION_SECRET=[đã ẩn]"],
    ["auth: { user, pass: 'qwfpzxcvarstbnmk' }", "auth: { user, pass: '[đã ẩn]' }"],
    ["EMAIL_PASS=qwfpzxcvarstbnmk", "EMAIL_PASS=[đã ẩn]"],
    ["password is hoalan2026", "password is [đã ẩn]"],
    ["MAT_KHAU_ADMIN = 'hoalan2026'", "MAT_KHAU_ADMIN = '[đã ẩn]'"],
    ["DB_PASSWORD_PROD=hoalan2026", "DB_PASSWORD_PROD=[đã ẩn]"],
    ["const smtpPass = 'hoalan2026';", "const smtpPass = '[đã ẩn]';"],
    ["auth: { user: 'a@b.c', pass: 'hoalan2026' }", "auth: { user: 'a@b.c', pass: '[đã ẩn]' }"],
    ["pass: 'abcd efgh ijkl mnop'", "pass: '[đã ẩn]'"],
    ["GMAIL_APP_PASSWORD=abcd efgh ijkl mnop\nPORT=25", "GMAIL_APP_PASSWORD=[đã ẩn]\nPORT=25"],
    ["passphrase: 'hoalan2026'", "passphrase: '[đã ẩn]'"],
    ["define('DB_PASSWORD', 'hoalan2026');", "define('DB_PASSWORD', '[đã ẩn]');"],
    ["page.fill('#password', 'hoalan2026')", "page.fill('#password', '[đã ẩn]')"],
    ['if (password === "hoalan2026")', 'if (password === "[đã ẩn]")'],
    ['mysqli_connect("localhost", "root", "hoalan2026", "shop")', 'mysqli_connect("localhost", "root", "[đã ẩn]", "shop")'],
    ["new PDO($dsn, 'root', 'hoalan2026')", "new PDO($dsn, 'root', '[đã ẩn]')"],
    ["CREATE USER shop IDENTIFIED BY 'hoalan2026';", "CREATE USER shop IDENTIFIED BY '[đã ẩn]';"],
    ["ALTER USER shop WITH PASSWORD 'hoalan2026';", "ALTER USER shop WITH PASSWORD '[đã ẩn]';"],
    ["JWT_KEY='" + make(32, hex) + "'", "JWT_KEY='[đã ẩn]'"],
    ["SESSION_KEY=" + make(32, hex), "SESSION_KEY=[đã ẩn]"],
    [words("-----BEGIN PGP ", "PRIVATE KEY BLOCK-----\nabc\n-----END PGP ", "PRIVATE KEY BLOCK-----\nxong"), "[đã ẩn]\nxong"],
    ["https://discord.com/api/webhooks/109876543210987654/" + make(60), "https://discord.com/api/webhooks/109876543210987654/[đã ẩn]"],
    ["DB_PASSWORD=zrkKbLesWx", "DB_PASSWORD=[đã ẩn]"],
    ["SMTP_PASS=hoa.lan2026 PORT=25", "SMTP_PASS=[đã ẩn] PORT=25"],
    ["JWT_SECRET=hoalan2026", "JWT_SECRET=[đã ẩn]"],
    ["DISCORD_TOKEN=" + words(make(24), ".", make(6), ".", make(27)), "DISCORD_TOKEN=[đã ẩn]"],
    ["VAULT_TOKEN=" + words("hv", "s.", make(40)) + ")", "VAULT_TOKEN=[đã ẩn])"],
    ['client_secret: "' + words(make(12), "7.", make(13)) + '"', 'client_secret: "[đã ẩn]"'],
  ]) {
    assert.equal(clean(text), want);
    assert.equal(checkText(text), false, text);
  }
});

// Signs of every kind, words with a year, letters with tone marks. A comma, a
// space or a quote would end a value that has no quotes around it, and "=>" is
// a sign of its own.
test("no password that a person or a program makes up stays readable", () => {
  const signs = all + "!@#$%^&*()-_=+[]{}|:.<>?/~", low = "abcdefghijklmnopqrstuvwxyz";
  const made = [
    "aB3$dE6fG9hK", "Qw8?rT5yU1iO", "k(7Lm9)Qw2Zx", "Zx9|cV4bN7mQ", "x7[Kq2]Vb8Nm", "x7>Kq2Vb8Nm3", "HoaLan2026đẹp", "Mật2026đẹp", "hoa.lan2026", "Hoa.Lan26", "lan.nguyen88",
    "$ecret2026", "S3cr3t$Pass!", "E<-0R-qE*S254", "S[w?ZqgF*UN/7", "I(EPL%9=^H-a", "aB$cdEfGh",
    ...Array.from({ length: 300 }, (_, i) => (i % 3 ? make(9 + (i % 9), signs).replace(/^[>=]/, "#") + "7" : make(4, low) + "." + make(4, low) + (10 + (i % 90)))),
  ];
  for (const word of made) {
    for (const [a, b] of [["DB_PASSWORD=", "\nPORT=1"], ["password: ", "\n"], ["mật khẩu: ", " nhé"], ["Mật khẩu là ", " nhé"], ['const password = "', '";'], ['{"password": "', '"}']]) {
      assert.equal(clean(a + word + b), a + "[đã ẩn]" + b, a + word);
      assert.equal(checkText(a + word + b), false, a + word);
    }
    if (!word.includes("/")) assert.equal(clean("https://shop:" + word + "@git.example.com/a.git"), "https://[đã ẩn]@git.example.com/a.git", word);
  }
});

test("code and sentences about passwords stay as they are", () => {
  for (const text of [
    "if (token === saved) return true;", "max_tokens: 500", '{ password: "Mật khẩu" }', "const secret = process.env.APP_SECRET;",
    "password: form.password2,", "password: Yup.string().min(6)", "Mật khẩu là 8 ký tự trở lên", "Password: required", 'token = "v1.2"',
    'cookie: "hub-theme=dark"', "npm_package_dependencies_react", "password: ${DB_PASSWORD}", 'api_key: "YOUR_API_KEY"', "git@github.com:me/repo.git",
    "Quên mật khẩu? Nhập email để đặt lại.", 'path: "/reset-password/:token"', "secret: settings.oauth2ClientSecret", "secret: totp.secret.base32,",
    "password: process.env.DB1_PASSWORD", "password: req.body?.password2", "password=$password2", "password: %{password}", "password: z.string().min(8).max(64)",
    "password: hashSync(password1, 10)", "password: /^(?=.*\\d).{8,}$/", "'password' => $this->password", "token = getToken2(user1)", "secretKey: Uint8Array)", "PWD=/home/user1/app",
    "postgresql://app:{password}@localhost", "POSTGRES_PASSWORD=postgres", "password: newPassword", "mật khẩu là passwordHash", "PASSWORD=$dbPassword", "postgres://app:${DB_PASS1}@db", "https://app:$DB_PASS1@db.example.com", "postgres://app:<password>@db", "https://example.com:8080/a@2x.png",
    '"generate-password": "^1.7.1"', '"pbkdf2-password": "1.2.1",', "'password' => 'required|min:8|confirmed'", "return register({ email, password: password1 });", "if (password === password2) return;",
    "$password = md5($_POST['password']);", "password: sha256(input)", "password = hash_hmac('sha256', $password2, $key)", "userPass = found.exec(utf8Decoder.decode(decodeBase64(match[1])))",
    "DATABASE_URL=postgresql://user:password@localhost:5432/mydb", "mysql://root:root@127.0.0.1/shop", 'errors.password = "Password must be at least 8 characters";', 'password: "Password is required"', 'PASSWORD: "Wrong Password"', "errors.password = 'Please enter your password';", 'password: "Must be at least 8 characters"',
    '["email", "password", "password2"]', "form.append('password', 'password1')", 'hash("password", "salt1234")', '$table->string("password", 255);', '"pass": "The page has at least 1 heading"', '"pass": "1つのmainがあります"',
    'const type = show ? "password: text1" : "text"', '"generate-password": ">=1.7.1 <2.0.0"', "password: authentification", "PASS: 361/361 tests", "--- PASS: TestAdd2 (0.00s)", "pass: 361, fail: 0", "const compass = 'north1234';", "encryptionKey: Buffer.from(key, 'hex')", "sessionKey: 'chat-session-key'", '"password_changed_at": "2026-12-20T10:00:00Z"',
    'label="Mật khẩu quản trị" autoComplete="current-password1"', "mật khẩu mới: tối thiểu 12 ký tự", "Mật khẩu của mình là gì nhỉ", "new PDO($dsn, $user, $pass)", 'mysqli_connect("localhost", "root", "", "shop")', 'const pass = "Sample-password-2026!"',
    "![badge](https://example.com/badge.svg?token=B8EEK5709W)](https://example.com)", "secret=${enc(this.secret.base32)}&digits=6",
    "<h3>Mật khẩu: trống</h3>", "Mật khẩu là đúng!",
    "secret: process.env.AUTH_SECRET!,", "const secret = process.env.JWT_SECRET!;", "password: process.env.DB_PASSWORD!,", "password: form.password!.trim(),",
    "password: credentials!.password,", "password: import.meta.env.VITE_PASSWORD!,", "password: passwordRef.current!.value,", "token: session.token!,", "password: password!,", "password: user1.password,",
  ]) {
    assert.equal(clean(text), text);
    assert.equal(checkText(text), true, text);
  }
});

test("a text made to be slow is still read quickly", () => {
  const k = 30000, start = performance.now();
  for (const text of ["sk-".repeat(k), "eyJ-".repeat(k), " ".repeat(k * 3), "Bearer" + "\t".repeat(k), "password:".repeat(k) + "(", "token=".repeat(k * 5), "token=a1b.".repeat(k), "password: a1(".repeat(k), "mk=[".repeat(k), "secret=" + "a.".repeat(k) + "#", "password=a1" + ".b".repeat(k) + "(", "password=" + "a1.b(".repeat(k), "a://b:".repeat(k), "mật khẩu ".repeat(k), "mật khẩu a b c".repeat(k), 'mysqli("a","b",'.repeat(k), "PDO($a,".repeat(k), "'password','".repeat(k), "with password ".repeat(k), "M".repeat(k * 3), "pass: 'aaaa aaaa aaaa ".repeat(k), "password: '" + "a ".repeat(k * 3) + "'", "xapp-".repeat(k)]) secretsIn(text);
  assert(performance.now() - start < 5000);
});
