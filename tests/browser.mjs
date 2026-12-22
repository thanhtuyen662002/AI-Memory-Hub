import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { AxeBuilder } from "@axe-core/playwright";
import { readFileSync } from "node:fs";
const browser = await chromium.launch({ channel: "msedge" });
const base = "http://127.0.0.1:47830";
try {
  const context = await browser.newContext({ reducedMotion: "reduce" });
  const p = await context.newPage(),
    errors = [];
  p.setDefaultTimeout(10000);
  p.on("pageerror", (e) => errors.push(e.message));
  const btn = (name) => p.getByRole("button", { name, exact: true });
  const go = async (name) =>
    p.locator("nav").getByText(name, { exact: true }).click();
  const fit = async () =>
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  async function audit() {
    const result = await new AxeBuilder({ page: p })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    for (const v of result.violations)
      console.log(
        v.id,
        v.nodes.map((n) => [n.target, n.failureSummary]),
      );
    assert.equal(result.violations.length, 0);
  }
  await p.goto(base + "/#overview");
  await p.locator(".source").first().waitFor();
  assert.equal(await p.locator(".source").count(), 6);
  await p.evaluate(() =>
    Promise.all([...document.images].map((i) => i.decode())),
  );
  assert(
    await p.evaluate(() =>
      [...document.images].every((i) => i.naturalWidth > 0),
    ),
  );
  await audit();
  await btn("Kiểm tra lại").click();
  await p.locator(".toast").waitFor({ timeout: 36000 });
  const waitFile = p.waitForEvent("download");
  await btn("Xuất báo cáo").click();
  const file = await waitFile;
  const report = JSON.parse(readFileSync(await file.path(), "utf8"));
  assert(
    report.snapshot.sources.antigravity.found &&
      report.snapshot.sources.codex.stream,
  );
  assert(!/token|password|private key|Users\\\\/i.test(JSON.stringify(report)));
  await p.locator("input").fill("unknown");
  await btn("Xóa bộ lọc").click();
  await p.locator(".filter select").selectOption({ label: "Trên web" });
  assert.equal(await p.locator(".source").count(), 1);
  await p.locator(".filter select").selectOption({ label: "Tất cả" });
  await p.locator(".map").click();
  await p.locator("progress").first().waitFor();
  await audit();
  await go("Tổng quan");
  for (const width of [320, 360, 390, 600, 768, 781, 940, 1280, 1536]) {
    await p.setViewportSize({ width, height: 800 });
    await fit();
  }
  await p.setViewportSize({ width: 360, height: 800 });
  for (let i = 0; i < 6; i++) {
    const row = p.locator(".source").nth(i);
    await row.focus();
    await p.keyboard.press("Enter");
    await p.locator("dialog").waitFor();
    await fit();
    if (i === 0) await audit();
    await p.keyboard.press("Escape");
    await p.locator("dialog").waitFor({ state: "hidden" });
    assert(
      await row.evaluate((el) => el === document.activeElement),
      "focus return",
    );
  }
  await p.locator(".source").nth(3).click();
  await p.locator("dialog .btn").click();
  assert.equal(await p.locator(".sim select").first().inputValue(), "codex");
  await fit();
  await audit();
  await btn("Chạy mô phỏng").click();
  await btn("Dừng").click();
  await p.getByText("Đã dừng thủ công").waitFor();
  for (const id of [
    "claude",
    "claudecode",
    "openai",
    "codex",
    "gemini",
    "antigravity",
  ]) {
    await p.locator(".sim select").first().selectOption(id);
    for (const [scenario, label] of Object.entries({
      success: "Thành công",
      denied: "Bị từ chối",
      stopped: "Bị dừng",
    })) {
      await p.locator(".sim select").last().selectOption(scenario);
      await p.locator(".sim button").click();
      await p
        .locator(".trace span")
        .getByText(label, { exact: true })
        .or(p.locator(".trace span", { hasText: label }))
        .first()
        .waitFor();
      assert.equal(await p.locator(".trace li").count(), 3);
    }
  }
  await go("Hạ tầng");
  await fit();
  await go("Tổng quan");
  await p.locator(".source").first().waitFor();
  const old = await p.locator(".heading p").innerText();
  await p.route("**/api/status", (r) => r.fulfill({ status: 503 }));
  await btn("Kiểm tra lại").click();
  await p.getByRole("alert").waitFor();
  assert.equal(await p.locator(".heading p").innerText(), old);
  await p.unroute("**/api/status");
  await btn("Thử lại").click();
  await p.getByRole("alert").waitFor({ state: "hidden" });
  await p.route("**/api/status", (r) =>
    r.fulfill({
      json: {
        ...report,
        snapshot: { ...report.snapshot, at: Date.now() - 920000 },
      },
    }),
  );
  await p.reload();
  await p
    .locator(".alert")
    .getByText(/15 phút/)
    .or(p.locator(".alert", { hasText: "15 phút" }))
    .first()
    .waitFor();
  assert.equal(
    (
      await context.request.post(base + "/api/status", {
        headers: { Origin: "https://example.org" },
      })
    ).status(),
    403,
  );
  assert.equal(
    (await context.request.get(base + "/profile.json")).status(),
    404,
  );
  if (!process.env.HUB_LOCAL_TEST)
    assert.equal(
      (await context.request.get("http://127.0.0.1:47832/api/status")).status(),
      403,
    );
  assert.deepEqual(errors, []);
  console.log(
    "PASS · 6 sources, 18 simulated runs, stop, export, scan, filters, keyboard, 9 widths, WCAG automated checks, stale / offline / recovery, access boundaries",
  );
} finally {
  await browser.close();
}
