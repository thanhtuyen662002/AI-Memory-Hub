import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { AxeBuilder } from "@axe-core/playwright";
import { Hub } from "../agent/hub.mjs";
import { first } from "../agent/first.mjs";
import { secret } from "../agent/log.mjs";
import {
  mkdtempSync,
  writeFileSync,
  readFileSync,
  mkdirSync,
  existsSync,
} from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
const base = "http://127.0.0.1:47830";
const dir = mkdtempSync(join(tmpdir(), "hub-ui-fake-"));
const hub = new Hub(dir, async () => {
  throw Error("offline");
});
hub.inbox.home = dir;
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
  await click("Bật đồng bộ Codex");
  await btn("Tạm dừng").waitFor();
  await click("Quét ngay");
  await click("Tạm dừng");
  await btn("Tiếp tục với bí danh Chính").waitFor();
  assert.equal(hub.log.all.filter((e) => e.type === "import").length, 1);
  await p.keyboard.press("Escape");
  await click("Cây kiến thức");
  await btn("Duyệt").waitFor();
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
  const word = "isolated-testing-passphrase";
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
  setup = await first(peer, false);
  await p.goto(setup.origin + "/#" + setup.token);
  await p.locator("#file").setInputFiles(path);
  await p.locator("#pass").fill(word);
  await p.locator("#path").fill(dummy);
  await click("Ghép và mở Hub");
  await p.getByText(/Đã ghép máy/).waitFor();
  assert(existsSync(join(peer, "profile.json")));
  assert.equal(
    readFileSync(join(peer, "vault.key"), "utf8"),
    readFileSync(join(dir, "vault.key"), "utf8"),
  );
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
  hub.log.db.close();
}
