// The small pages that a PC serves by itself, in a real browser: connecting to
// the website (agent/finora.html) and the first page of the older Hub
// (agent/first.html). Nothing leaves this machine.
import assert from "node:assert/strict";
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";
import Axe from "@axe-core/playwright";
import { first } from "../agent/first.mjs";
import { windows } from "./windows-fixture.mjs";

const w = await windows(),
  secret = () => randomBytes(32).toString("hex"),
  issues = [];
const browser = await chromium.launch({ channel: "msedge" });
let setup;
try {
  const context = await browser.newContext(),
    p = await context.newPage();
  p.setDefaultTimeout(10000);
  p.on("pageerror", (e) => issues.push(e.message));
  p.on("console", (m) => m.type() === "error" && !m.text().includes("load resource") && issues.push(m.text()));
  const button = (name) => p.getByRole("button", { name, exact: true }),
    click = (name) => button(name).click();
  // Fits every width, in both themes, and can be read by everybody.
  async function check(name) {
    for (const colorScheme of ["light", "dark"]) {
      await p.emulateMedia({ colorScheme });
      for (const width of [320, 390, 1280]) {
        await p.setViewportSize({ width, height: 760 });
        assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), name + " " + width);
        if (process.env.HUB_SHOTS)
          await p.screenshot({ path: join(process.env.HUB_SHOTS, [name, colorScheme, width].join("-") + ".png") });
      }
      const { violations } = await new Axe({ page: p }).analyze();
      assert.deepEqual(violations.map((v) => v.id + " " + v.nodes.map((n) => n.target)), [], name + " " + colorScheme);
    }
  }

  // The website is only a page that sends the browser back.
  await p.route("https://memory.finora.io.vn/**", (r) => r.fulfill({ contentType: "text/html", body: "web" }));
  const program = w.boot(),
    start = await program.next(),
    { origin } = new URL(start),
    box = p.getByLabel("Thư mục dự án"),
    folder = join(w.dir, "Của tôi"),
    full = join(w.dir, "đầy");
  mkdirSync(full);
  writeFileSync(join(full, "a.txt"), "x");
  await p.goto(start);
  assert.equal(await p.getByText(/đã hết hạn hoặc bị thu hồi/).isVisible(), false);
  await check("connect");
  await box.fill(full);
  await click("Kết nối máy này");
  const wrong = p.getByText(/Thư mục này đã có tệp/);
  await wrong.waitFor();
  await box.fill(folder);
  assert.equal(await wrong.isVisible(), false);
  await p.reload();
  assert.ok(!p.url().includes("#"));
  const allow = async () => {
    await box.fill(folder);
    await click("Kết nối máy này");
    await p.waitForURL(/^https:.*#connect=/);
    return new URL(p.url()).hash.split(".")[1];
  };
  // The answer to "Cho phép" was not usable. The page is ready for another try.
  const back = (state) => p.goto(origin + "/#connected=" + "c".repeat(24) + "." + state);
  w.site.answer = () => [403, { error: "Lượt cho phép này đã hết hạn hoặc đã sử dụng." }];
  await back(await allow());
  await p.getByText(/đã sử dụng\. Bấm Kết nối máy này để thử lại/).waitFor();
  assert.equal(await box.inputValue(), folder);
  await check("again");
  const known = { id: randomUUID(), sid: randomUUID(), email: "a@example.test", access: secret(), vault: secret() };
  w.site.answer = (a) => [200, a.op === "enroll" ? known : {}];
  await back(await allow());
  // The whole Hub starts now, which takes a busy PC longer than a page.
  await p.waitForURL(/#(unlock|home|work|settings)/, { timeout: 40000 });
  assert.ok(existsSync(w.session));
  program.child.kill();
  await program.gone;

  // The connection ended while nobody was here.
  rmSync(w.session);
  const later = w.boot("--ended");
  await p.goto(await later.next());
  await p.getByText(/đã hết hạn hoặc bị thu hồi/).waitFor();
  assert.equal(await box.inputValue(), folder);
  await check("ended");
  await click("Không dùng trên máy này nữa");
  await p.getByText(/không tự mở cùng Windows nữa/).waitFor();
  assert.equal(await button("Kết nối máy này").count(), 0);
  await later.gone;
  assert.ok(!existsSync(w.atSignIn));

  // The older Hub: with the key folder of the VPS.
  const word = "Test-10xyz",
    asked = [];
  const open = async (name, says) => {
    setup?.server.close();
    setup = await first(join(w.dir, name), false, async (op, input) => {
      asked.push([op, input]);
      if (op === "inspect") return { ip: "192.0.2.1", pin: "SHA256:" + "a".repeat(43), registered: true, pending: [], ...says };
      if (input.password !== word) throw Error("Chưa ghép được máy mẫu.");
      return { ok: true };
    });
    await p.goto(setup.origin + "/#" + setup.token);
  };
  const inspect = async () => {
    await p.getByRole("button", { name: /^Dùng khóa VPS/ }).click();
    await p.getByLabel("Thư mục VPS").fill("D:\\Test\\VPS");
    await click("Kiểm tra VPS");
    await p.getByText("Đã xác minh VPS 192.0.2.1").waitFor();
  };
  const type = async (values) => {
    for (const [id, value] of Object.entries(values)) await p.locator("#" + id).fill(value);
  };
  const twice = (value) => ({ devicePassword: value, deviceRepeat: value });
  await open("own", { registered: false });
  for (const [headers, path] of [
    [{ Origin: setup.origin }, "choose-key"],
    [{ Origin: "https://example.test", "X-Hub-Pair": setup.token }, "inspect"],
    [{ Origin: "https://example.test", "X-Hub-Pair": setup.token }, "direct"],
  ])
    assert.equal((await context.request.post(setup.origin + "/" + path, { headers })).status(), 403);
  await check("first");
  await p.reload();
  await inspect();
  assert.equal(await button("Ghép máy này").isVisible(), false);
  await p.getByRole("radio", { name: /Tạo dữ liệu riêng/ }).check();
  await check("own");
  await type({ owner: "chu@example.test", adminPassword: word + "admin", adminRepeat: word + "admin", ...twice(word + "x") });
  await p.getByRole("checkbox").check();
  await click("Ghép máy này");
  await p.getByText("Chưa ghép được máy mẫu.").waitFor();
  assert.equal(await p.locator("#devicePassword").inputValue(), "");
  assert.deepEqual(asked.map(([op]) => op), ["inspect", "direct"]);
  assert.equal(asked[1][1].mode, "separate");

  const code = "aaaaaaaa-1111-2222-3333-bbbbbbbbbbbb";
  await open("shared", { pending: [code] });
  await inspect();
  assert.ok(await p.getByRole("radio", { name: /Mã máy aaaaaaaa-111/ }).isChecked());
  await type({ devicePassword: word });
  assert.equal(await p.locator("#deviceRepeat").isVisible(), false);
  await p.locator("#devicePassword").press("Enter");
  await p.getByText(/Đã ghép với dữ liệu chung/).waitFor();
  assert.deepEqual([asked.at(-1)[1].mode, asked.at(-1)[1].id], ["primary", code]);

  await open("recover", { recovery: true, primaryOnly: true });
  await inspect();
  await check("recover");
  assert.equal(await p.getByRole("radio").count(), 1);
  await type({ recoveryPassword: word, ...twice(word) });
  await click("Ghép máy này");
  await p.getByText("Dùng mật khẩu máy khác mật khẩu khôi phục.").waitFor();
  await type({ recoveryPassword: word + "-recovery" });
  await click("Ghép máy này");
  await p.getByText(/Đã ghép với dữ liệu chung/).waitFor();
  assert.equal(asked.at(-1)[1].recoveryPassword, word + "-recovery");
  assert.equal(setup.server.listening, false);

  // With a file from the other PC.
  await open("file");
  const choose = (name, text) =>
    p.getByLabel("Chọn tệp kết nối").setInputFiles({ name, mimeType: "application/json", buffer: Buffer.from(text) });
  await choose("may.aimember", JSON.stringify({ kind: "company-v1", companion: true, email: "a@example.test" }));
  await button("Đăng nhập").waitFor();
  assert.equal(await p.locator("#path").isVisible(), false);
  await type({ pass: word });
  await click("Bỏ tệp");
  assert.equal(await p.locator("#pass").inputValue(), "");
  await choose("sai.txt", "x");
  await p.getByText(/Chọn tệp \.aimember hoặc \.aimh/).waitFor();
  await choose("goi.aimh", "x");
  await type({ pass: word, path: "D:\\không có.key" });
  await click("Ghép và mở Hub");
  await p.getByText("Kiểm tra đường dẫn khóa SSH trên máy này.").waitFor();
  await check("file");
  assert.deepEqual(issues, []);
  console.log("PASS small pages: connect, failed step, reload, ended, VPS folder, recovery, file, both themes, 3 widths, axe");
} finally {
  await browser.close();
  setup?.server.close();
  await w.end();
}
