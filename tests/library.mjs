import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { AxeBuilder } from "@axe-core/playwright";
import { Hub } from "../agent/hub.mjs";
import { Semantic } from "../agent/semantic.mjs";
import { first } from "../agent/first.mjs";
import { secret } from "../agent/log.mjs";
import {
  mkdtempSync,
  writeFileSync,
  readFileSync,
  mkdirSync,
  existsSync,
  rmSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
const base = "http://127.0.0.1:" + (process.env.HUB_PORT || 47830);
const dir = mkdtempSync(join(tmpdir(), "hub-ui-fake-"));
const hub = new Hub(dir, async () => {
  throw Error("offline");
});
hub.inbox.home = dir;
if (process.env.HUB_E5_TEST === "1") hub.semantic = new Semantic(hub.log);
const folder = join(dir, ".codex", "sessions");
mkdirSync(folder, { recursive: true });
writeFileSync(
  join(folder, "demo.jsonl"),
  JSON.stringify({
    type: "response_item",
    payload: {
      type: "message",
      role: "user",
      content: [{ type: "input_text", text: "Mình thích giao diện rõ ràng" }],
    },
  }) + "\n",
);
const browser = await chromium.launch({ channel: "msedge" });
const context = await browser.newContext({
  viewport: { width: 1366, height: 820 },
});
const p = await context.newPage();
const issues = [];
p.on("pageerror", (err) => issues.push(err.message));
p.setDefaultTimeout(7000);
const btn = (name) => p.getByRole("button", { name, exact: true }).last();
const click = async (name) => btn(name).click();
const check = async () => {
  const r = await new AxeBuilder({ page: p })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  for (const x of r.violations)
    console.log(
      x.id,
      x.nodes.map((n) => [n.target, n.failureSummary]).slice(0, 3),
    );
  assert.equal(r.violations.length, 0);
};
let setup;
try {
  await p.addInitScript(() => localStorage.setItem("hub-session", "test-only"));
  await p.route("**/hub/account", (r) =>
    r.fulfill({ json: { member: false, email: "", locked: false } }),
  );
  await p.route("**/hub/action", async (r) => {
    try {
      const body = r.request().postDataJSON();
      const x = await hub.dispatch(body);
      await r.fulfill({ json: x || { ok: true } });
    } catch (e) {
      await r.fulfill({ status: 400, json: { error: e.message } });
    }
  });
  await p.goto(base);
  await click("Nguồn & đồng bộ");
  await p
    .locator(".libList button")
    .filter({ hasText: "Codex" })
    .first()
    .click();
  await check();
  assert(await p.getByLabel("Chỉ phần mới từ khi bật").isChecked());
  await p.getByLabel("Lịch sử cũ và tin nhắn mới").check();
  await click("Bật đồng bộ Codex");
  await btn("Tạm dừng").waitFor();
  await click("Quét ngay");
  await click("Tạm dừng");
  await btn("Tiếp tục với bí danh Chính").waitFor();
  assert.equal(hub.log.all.filter((e) => e.type === "import").length, 1);
  await p.keyboard.press("Escape");
  await click("Cây kiến thức");
  await btn("Duyệt").waitFor();
  if (hub.semantic) {
    await click("Tải E5 · 135 MB");
    await p
      .getByText(/Đang tải E5/)
      .first()
      .waitFor();
    await p
      .getByText("Tìm theo nghĩa", { exact: false })
      .first()
      .waitFor({ timeout: 250000 });
    await p.locator(".engine input").uncheck();
    await p.getByText("Đang dùng từ khóa").waitFor();
    await p.locator(".engine input").check();
    await p.getByText(/E5 đa ngôn ngữ/).waitFor();
    console.log(
      "PASS · downloaded, verified and indexed E5 via UI in temporary profile",
    );
  }
  await check();
  await click("Duyệt");
  await click("Dùng chung mọi dự án");
  await click("Xác nhận dùng chung");
  await btn("Chỉ dự án này").waitFor();
  await click("Chỉ dự án này");
  await btn("Dùng chung mọi dự án").waitFor();
  await click("Chuyển nhánh");
  await p
    .getByLabel("Tên nhánh, dùng dấu / để chia cấp")
    .fill("Nghiệm thu / UX / Web");
  await click("Lưu nhánh");
  await p.locator(".libPath").filter({ hasText: "Nghiệm thu" }).waitFor();
  await p.getByLabel("Tìm trong cây").fill("giao dien");
  await p.waitForTimeout(350);
  for (const width of [320, 360, 390, 609, 768, 800, 910, 1070, 1440]) {
    await p.setViewportSize({ width, height: 710 });
    await p.locator(".leaf").first().click();
    assert(
      await p.evaluate(() =>
        [
          ...document.querySelectorAll("dialog,.libGrid,.libDetail,.libList"),
        ].every(
          (el) =>
            el.scrollWidth <= el.clientWidth + 1 &&
            el.getBoundingClientRect().bottom <= innerHeight,
        ),
      ),
      "overflow " + width,
    );
    if (width <= 760) await click("Cây chủ đề");
  }
  await click("Xem nguồn");
  await p.locator(".entry.flash").first().waitFor();
  await click("Nguồn & đồng bộ");
  await click("Máy & sao lưu");
  secret(dir, "access");
  writeFileSync(join(dir, "profile.json"), JSON.stringify({ ip: "192.0.2.1" }));
  writeFileSync(join(dir, "oracle_hosts"), "192.0.2.1 ssh-ed25519 dummy");
  const word = "Test-10xyz";
  for (const field of await p.locator("input[type=password]").all())
    await field.fill(word);
  const wait = p.waitForEvent("download");
  await click("Tải gói ghép máy");
  const file = await wait;
  const path = join(dir, "test.aimh");
  await file.saveAs(path);
  assert(!readFileSync(path, "utf8").includes(word));
  const dummy = join(dir, "fixture.key");
  writeFileSync(dummy, "fake");
  const peer = join(dir, "new-profile");
  const directCalls = [];
  setup = await first(peer, false, async (op, input) => {
    directCalls.push(op);
    if (op === "inspect")
      return {
        ip: "192.0.2.1",
        pin: "SHA256:" + "a".repeat(43),
        registered: false,
        pending: [],
      };
    throw Error("Không thể ghép máy mẫu.");
  });
  await p.goto(setup.origin + "/#" + setup.token);
  assert.equal(
    (
      await context.request.post(setup.origin + "/choose-key", {
        headers: { Origin: setup.origin },
      })
    ).status(),
    403,
  );
  assert(!(await p.locator("#pass").isVisible()));
  for (const path of ["inspect", "direct", "choose-vps"]) {
    assert.equal(
      (
        await context.request.post(setup.origin + "/" + path, {
          headers: {
            Origin: "https://example.test",
            "X-Hub-Pair": setup.token,
          },
        })
      ).status(),
      403,
    );
  }
  await p.locator("#folder").fill("D:\\Test\\VPS");
  await click("Kiểm tra VPS");
  await p.locator("#verified").waitFor();
  assert.deepEqual(directCalls, ["inspect"]);
  await p.locator("#scope").selectOption("separate");
  for (const width of [320, 390, 768, 1280]) {
    await p.setViewportSize({ width, height: 710 });
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  }
  await check();
  await p.locator("#owner").fill("owner@example.test");
  for (const id of ["adminPassword", "adminRepeat"])
    await p.locator("#" + id).fill(word + "admin");
  for (const id of ["devicePassword", "deviceRepeat"])
    await p.locator("#" + id).fill(word);
  await p.locator("#consent").check();
  await click("Ghép và bật đồng bộ");
  await p.getByText("Không thể ghép máy mẫu.").waitFor();
  assert.equal(await p.locator("#devicePassword").inputValue(), "");
  assert.deepEqual(directCalls, ["inspect", "direct"]);
  await click("Dùng tệp kết nối");
  await p.locator("#file").setInputFiles({
    name: "device.aimember",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        kind: "company-v1",
        companion: true,
        email: "sample@example.test",
      }),
    ),
  });
  await btn("Đăng nhập").waitFor();
  assert(!(await p.locator("#path").isVisible()));
  await p.locator("#pass").fill(word);
  await click("Bỏ tệp");
  assert.equal(await p.locator("#pass").inputValue(), "");
  await p.locator("#file").setInputFiles(path);
  await p.locator("#pass").fill(word);
  await p.route("**/choose-key", (r) => r.fulfill({ body: dummy }));
  await click("Chọn tệp khóa SSH");
  await p.waitForFunction(
    (value) => document.querySelector("#path").value === value,
    dummy,
  );
  await click("Ghép và mở Hub");
  await p.getByText(/Đã ghép máy/).waitFor();
  assert(existsSync(join(peer, "profile.json")));
  assert.equal(
    readFileSync(join(peer, "vault.key"), "utf8"),
    readFileSync(join(dir, "vault.key"), "utf8"),
  );
  const pending = "aaaaaaaa-1111-2222-3333-bbbbbbbbbbbb";
  setup = await first(join(dir, "direct-peer"), false, async (op, input) => {
    if (op === "inspect")
      return {
        ip: "192.0.2.1",
        pin: "SHA256:" + "a".repeat(43),
        registered: true,
        pending: [pending],
      };
    if (
      input.mode !== "primary" ||
      input.id !== pending ||
      input.password !== word
    )
      throw Error("Sai thông tin");
    return { ok: true };
  });
  await p.goto(setup.origin + "/#" + setup.token);
  await p.route("**/choose-vps", (r) => r.fulfill({ body: "D:\\Test\\VPS" }));
  await click("Chọn…");
  await p.waitForFunction(
    () => document.querySelector("#folder").value.length > 0,
  );
  await click("Kiểm tra VPS");
  await p.locator("#verified").waitFor();
  assert.equal(await p.locator("#scope").inputValue(), pending);
  assert(!(await p.locator("#adminPassword").isVisible()));
  for (const id of ["devicePassword", "deviceRepeat"])
    await p.locator("#" + id).fill(word);
  await p.locator("#deviceRepeat").press("Enter");
  await p.getByText(/Đã ghép kho chính/).waitFor();
  setup = await first(join(dir, "recovery-peer"), false, async (op, input) => {
    if (op === "inspect")
      return {
        ip: "192.0.2.1",
        pin: "SHA256:" + "a".repeat(43),
        registered: true,
        pending: [],
        recovery: true,
      };
    if (
      input.mode !== "recover" ||
      input.recoveryPassword !== word + "-recovery" ||
      input.password !== word
    )
      throw Error("Thông tin không đúng.");
    return { ok: true };
  });
  await p.setViewportSize({ width: 320, height: 675 });
  await p.goto(setup.origin + "/#" + setup.token);
  await p.locator("#folder").fill("D:\\Test\\VPS");
  await click("Kiểm tra VPS");
  await p.locator("#recoverVault").waitFor();
  assert.equal(await p.locator("#scope").inputValue(), "recover");
  assert(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  await check();
  await p.locator("#recoveryPassword").fill(word);
  for (const id of ["devicePassword", "deviceRepeat"])
    await p.locator("#" + id).fill(word);
  await click("Ghép và bật đồng bộ");
  await p.getByText("Dùng mật khẩu máy khác mật khẩu khôi phục.").waitFor();
  await p.locator("#recoveryPassword").fill(word + "-recovery");
  await click("Ghép và bật đồng bộ");
  await p.getByText(/Đã ghép kho chính/).waitFor();
  assert.deepEqual(issues, []);
  console.log(
    "PASS · opt-in scanner, manual branch, approve, share/revoke, source, 9 widths, axe, paired fresh Windows profile via GUI",
  );
} finally {
  setup?.server.close();
  clearInterval(hub.poll);
  clearInterval(hub.heartbeat);
  clearTimeout(hub.timer);
  await browser.close();
  await hub.semantic?.close();
  hub.log.db.close();
  rmSync(dir, { recursive: true, force: true, maxRetries: 4 });
}
