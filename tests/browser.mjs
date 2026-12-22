import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { AxeBuilder } from "@axe-core/playwright";
import { readFileSync } from "node:fs";
import { join } from "node:path";
const browser = await chromium.launch({ channel: "msedge" });
const base = "http://127.0.0.1:" + (process.env.HUB_PORT || 47830);
try {
  const context = await browser.newContext({ reducedMotion: "reduce" });
  const p = await context.newPage(),
    errors = [];
  p.setDefaultTimeout(10000);
  p.on("pageerror", (e) => errors.push(e.message));
  const btn = (name) => p.getByRole("button", { name, exact: true });
  const infra = p.locator(".infra");
  const apps = infra.locator("li");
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
  const token = readFileSync(
    join(process.env.LOCALAPPDATA, "AI-Memory-Hub", "browser"),
    "utf8",
  ).trim();
  await p.goto(base + "/#unlock/" + token);
  await p.locator(".writer").waitFor();
  // A link saved before the header pages moved opens the same information.
  await p.evaluate(() => (location.hash = "server"));
  await apps.first().waitFor();
  assert.equal(new URL(p.url()).hash, "#hybrid/infra");
  assert.equal(await p.locator("header a").count(), 0);
  assert.equal(await apps.count(), 6);
  assert.equal(await infra.locator("progress").count(), 2);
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
  await infra
    .getByText("Đã cập nhật kết quả kiểm tra.")
    .waitFor({ timeout: 36000 });
  const waitFile = p.waitForEvent("download");
  await btn("Xuất báo cáo").click();
  const file = await waitFile;
  const report = JSON.parse(readFileSync(await file.path(), "utf8"));
  assert(
    report.snapshot.sources.antigravity.found &&
      report.snapshot.sources.codex.stream,
  );
  assert(!/token|password|private key|Users\\\\/i.test(JSON.stringify(report)));
  assert.equal(await apps.getByText("Trên web", { exact: true }).count(), 1);
  for (const width of [320, 360, 390, 600, 768, 781, 940, 1280, 1536]) {
    await p.setViewportSize({ width, height: 800 });
    await fit();
  }
  await p.setViewportSize({ width: 360, height: 800 });
  await audit();
  const old = await infra.locator("dl").innerText();
  await p.route("**/api/status", (r) => r.fulfill({ status: 503 }));
  await btn("Kiểm tra lại").click();
  await infra.getByRole("alert").waitFor();
  assert.equal(await infra.locator("dl").innerText(), old);
  await p.unroute("**/api/status");
  await btn("Kiểm tra lại").click();
  await infra.getByRole("alert").waitFor({ state: "detached", timeout: 36000 });
  await p.route("**/api/status", (r) =>
    r.fulfill({
      json: {
        ...report,
        snapshot: { ...report.snapshot, at: Date.now() - 920000 },
      },
    }),
  );
  await p.reload();
  await infra.getByText(/quá 15 phút/).waitFor();
  await p.keyboard.press("Escape");
  await p.evaluate(() => (location.hash = "simulate/codex"));
  await p.waitForURL(/#work$/);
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
    "PASS · no header pages, old links, 6 apps, export, scan, 9 widths, WCAG automated checks, stale / offline / recovery, access boundaries",
  );
} finally {
  await browser.close();
}
