import { chromium } from "playwright-core";
import { AxeBuilder } from "@axe-core/playwright";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
const base = "http://127.0.0.1:" + (process.env.HUB_PORT || 47830);
const token = readFileSync(
  join(process.env.LOCALAPPDATA, "AI-Memory-Hub", "browser"),
  "utf8",
).trim();
const browser = await chromium.launch({ channel: "msedge" });
const context = await browser.newContext(),
  p = await context.newPage();
const issues = [];
p.on("pageerror", (e) => issues.push(e.message));
p.setDefaultTimeout(6500);
const transport = new StdioClientTransport({
  command: process.execPath,
  args: ["agent/mcp.mjs", "Cá nhân"],
});
const cli = new Client({ name: "smoke-test", version: "1.0" });
const post = async (data) => {
  const r = await context.request.post(base + "/hub/action", {
    headers: { "X-Hub-Session": token, Origin: base },
    data: { project: "Cá nhân", ...data },
  });
  assert(r.ok(), await r.text().then((t) => (r.ok() ? "" : t.slice(0, 200))));
  return r.json();
};
const button = (name) => p.getByRole("button", { name, exact: true }).last();
const pending = [];
const unique = "Mẫu Hub " + crypto.randomUUID().slice(0, 8);
try {
  await p.goto(base);
  await p.locator(".lockbox").waitFor();
  assert.equal(
    (
      await context.request.post(base + "/hub/action", { data: { op: "view" } })
    ).status(),
    403,
  );
  await p.goto(base + "/#unlock/" + token);
  await p.reload();
  await p.locator(".studio").waitFor();
  await p.locator(".studio .newThread").waitFor();
  for (const width of [320, 360, 390, 609, 768, 800, 910, 1070, 1440]) {
    await p.setViewportSize({ width, height: 820 });
    assert(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "overflow " + width,
    );
  }
  const axe = await new AxeBuilder({ page: p })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  for (const v of axe.violations)
    console.log(
      v.id,
      v.nodes.map((n) => [n.target, n.failureSummary]),
    );
  assert.equal(axe.violations.length, 0);
  await button("Chọn AI và quy trình").click();
  await button("Thêm bước").click();
  await button("Xóa bước 3").click();
  await button("Xong").click();
  await button("Xem ngữ cảnh").click();
  await p.locator("dialog input[type=checkbox]").uncheck();
  await button("Xong").click();
  await button("Nhập hội thoại").click();
  const json = JSON.stringify([
    {
      id: unique,
      title: unique,
      mapping: {
        a: {
          message: {
            author: { role: "user" },
            content: { parts: [unique + " đồng bộ an toàn"] },
          },
        },
      },
    },
  ]);
  await p.locator("dialog input[type=file]").setInputFiles({
    name: "demo.json",
    mimeType: "application/json",
    buffer: Buffer.from(json),
  });
  await button("Xem trước").click();
  await button("Xác nhận nhập").click();
  const thread = p.locator(".threads button").filter({ hasText: unique });
  await thread.first().click();
  await p.locator(".entry").first().waitFor();
  const task = p.url().split("/").at(-1);
  pending.push(task);
  await button("Lưu vào bộ nhớ").click();
  await button("Lưu").click();
  await p.locator(".lesson").filter({ hasText: unique }).waitFor();
  await button("Sửa tiến độ").click();
  await p.locator("dialog textarea").fill("Đối soát trên máy thứ hai");
  await button("Lưu").click();
  await p.getByText("Đối soát trên máy thứ hai", { exact: true }).waitFor();
  await cli.connect(transport);
  const ask = async (name, args) => {
    const r = await cli.callTool({ name, arguments: args });
    assert(!r.isError, r.content[0].text);
    return JSON.parse(r.content[0].text);
  };
  const memory = await ask("get_context", { task, text: "dong bo an toan" });
  assert(memory.some((x) => x.text.includes(unique)));
  const job = await ask("delegate_task", {
    source: "codex",
    text: unique + " · chỉ chạy sau khi duyệt",
  });
  pending.push(job.task);
  assert.equal(
    (await ask("get_task_status", { task: job.task })).task.state,
    "pending",
  );
  await p
    .locator(".threads button")
    .filter({ hasText: "chỉ chạy sau khi duyệt" })
    .first()
    .click();
  await button("Từ chối").click();
  await p.getByText("Đã từ chối yêu cầu.", { exact: true }).waitFor();
  await button("Quản lý cuộc trò chuyện").click();
  await button("Xóa cuộc trò chuyện").click();
  await button("Xác nhận xóa").click();
  await p.locator(".welcome").waitFor();
  pending.pop();
  await p.setViewportSize({ width: 360, height: 790 });
  await button("Mở lịch sử").click();
  await p
    .locator(".threads button")
    .filter({ hasText: unique })
    .first()
    .click();
  await button("Mở bộ nhớ").click();
  await p.locator(".memoryPanel .lesson").filter({ hasText: unique }).waitFor();
  await p.keyboard.press("Escape");
  assert.deepEqual(issues, []);
  console.log(
    "PASS · lock, 9 widths, axe, flow controls, import, checkpoint, project memory, MCP, rejection, delete and mobile panels",
  );
} finally {
  if (pending.length)
    for (const task of pending)
      await post({ op: "delete", task }).catch(() => {});
  await post({ op: "sync" }).catch(() => {});
  await cli.close();
  await browser.close();
}
