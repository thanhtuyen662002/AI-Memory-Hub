// A person watches a team work, speaks to one of them midway, and approves edits.
import { chromium } from "playwright-core";
import { AxeBuilder } from "@axe-core/playwright";
import { randomBytes, randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { basename, join } from "node:path";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
import { createPortal, digest } from "../enterprise/service.mjs";
import { web } from "../enterprise/http.mjs";
import { rooms } from "../enterprise/rooms.mjs";
import { Engine } from "../server/engine.mjs";

const dir = mkdtempSync(join(tmpdir(), "finora-crew-")),
  ticket = randomBytes(32).toString("hex"),
  origin = "http://127.0.0.1",
  errors = [], calls = [];
const profiles = [["Mây ☁️", "codex"], ["Bơ 🥑", "codex"], ["Mochi", "antigravity"]].map(([name, agent]) => ({
  id: randomUUID(), name, agent, method: "browser", state: "ready", checked: Date.now(),
  limits: [{ name: "7 ngày", remaining: 60, reset: Date.now() + 3600000 }],
}));
const gate = () => Promise.withResolvers();
const helpers = gate(), review = gate(), writing = gate();
const hub = (v) => "\n```hub\n" + JSON.stringify(v) + "\n```";
const engine = new Engine(dir, randomBytes(32).toString("hex"), async (opts, seat, prompt) => {
  const who = profiles.find((p) => p.id === basename(opts.home))?.name;
  calls.push({ who, prompt, tuning: opts.models?.[opts.id] || {} });
  if (opts.id === "test") return { ok: true, text: "PASS", report: { complete: true, exit: 0, failed: 0, passed: 2 } };
  if (prompt.includes("TEAM_PLAN")) return { text: JSON.stringify({
    work: [
      { member: "a1", task: "Viết hàm cộng", paths: ["sum.mjs"], model: "gpt-6-luna", effort: "low" },
      { member: "a2", task: "Viết kiểm thử", paths: ["sum.test.mjs"], model: "gpt-6.3-astra", effort: "high" },
    ],
    reviews: [{ member: "a3", task: "Đối chiếu phép cộng", effort: "high" }],
  }) };
  if (prompt.includes("TEAM_EDIT")) {
    await writing.promise;
    const [path, after] = who.startsWith("Mây") ? ["sum.mjs", "export const sum=(a,b)=>a+b;"] : ["sum.test.mjs", "import './sum.mjs';"];
    return { text: JSON.stringify({ note: "Đã viết " + path, edits: [{ path, before: "", after }] }) };
  }
  if (prompt.includes("TEAM_REVIEW")) return await review.promise, { text: '{"ok":true,"note":"Đúng yêu cầu"}' };
  if (prompt.includes(", trợ lý được")) {
    seat.step = "Đang xử lý · Lệnh · rg sum";
    seat.partial = "Đã đọc 3 tệp trong dự án.";
    await helpers.promise;
    return { text: "Kết quả của " + who };
  }
  if (prompt.includes("nhớ xem cả phần đăng nhập")) return { text: prompt.includes("trả lời bạn") ? "Tổng hợp xong, có cả đăng nhập." : "Đã nhận, mình sẽ gộp phần đăng nhập." };
  if (prompt.includes("Rà soát dự án")) return { text: "Mình chia hai phần." + hub({ spawn: [
    { name: "Tìm lỗi bảo mật", task: "Đọc mã và tìm lỗi", account: "a2", model: "gpt-6.3-astra", effort: "xhigh" },
    { name: "Liệt kê tệp", task: "Liệt kê tệp chính", model: "gpt-6-luna", effort: "low" },
  ] }) };
  return { text: "Chào bạn." };
});
let init = false;
const portal = createPortal(dir, randomBytes(32), (d, k, db) =>
  rooms(d, k, db, async (actor, a) => {
    if (!init) init = !engine.scope(actor).save("profiles", profiles);
    try {
      return Response.json(await engine.handle(actor, a));
    } catch (e) {
      return Response.json({ error: e.message }, { status: 400 });
    }
  }),
);
portal.bootstrap("admin@example.test", digest(ticket));
const srv = web(portal, (process.env.HUB_OUT || ".local/enterprise") + "/public", origin);
srv.listen(0, "127.0.0.1");
await once(srv, "listening");
const port = srv.address().port, url = origin + ":" + port;
srv.prependListener("request", (req) => {
  if (req.headers.host === "127.0.0.1:" + port) req.headers.host = "127.0.0.1";
  if (req.headers.origin === url) req.headers.origin = origin;
});
const browser = await chromium.launch({ channel: "msedge" });
const p = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
p.setDefaultTimeout(9000);
p.on("pageerror", (e) => errors.push(e.message));
const button = (name) => p.getByRole("button", { name, exact: true });
const label = (name) => p.getByLabel(name, { exact: true });
const shot = async (name) => {
  if (process.env.HUB_SHOTS) await p.screenshot({ path: join(process.env.HUB_SHOTS, "crew-" + name + ".png") });
};
const fits = async () => assert(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "overflow");
const clean = async () => {
  const { violations } = await new AxeBuilder({ page: p }).withTags(["wcag2a", "wcag2aa"]).analyze();
  assert.deepEqual(violations.map((v) => v.id + " " + v.nodes[0].target), []);
};
try {
  await p.goto(url + "/#invite=" + ticket);
  const pass = "Sample-password-2026!";
  await label("Mật khẩu").fill(pass);
  await label("Nhập lại mật khẩu").fill(pass);
  await button("Kích hoạt và đăng nhập").click();
  const input = label("Tin nhắn");
  await input.waitFor();

  // One account answers a small question alone.
  await input.fill("@Mây ☁️ chào bạn");
  await button("Gửi").click();
  await p.getByText("Chào bạn.", { exact: true }).waitFor();
  assert.equal(calls.length, 1);

  // A larger one is split. Both helpers are visible while they work.
  await input.fill("@Mây ☁️ Rà soát dự án");
  await button("Gửi").click();
  const panel = p.getByLabel("Các AI đang làm việc");
  await panel.getByText("2 AI đang làm").waitFor();
  assert.equal(await panel.locator("li").count(), 3);
  await panel.getByText("gpt-6.3-astra · Suy luận Rất cao").waitFor();
  await panel.getByText("gpt-6-luna · Suy luận Thấp").waitFor();
  await panel.getByText("Đã đọc 3 tệp trong dự án.").first().waitFor();
  assert.deepEqual(calls.slice(2).map((c) => [c.who, c.tuning.model]).toSorted(), [["Bơ 🥑", "gpt-6.3-astra"], ["Mây ☁️", "gpt-6-luna"]]);
  const apart = async () => {
    const [send, stop] = await Promise.all([button("Gửi cho nhóm đang chạy"), button("Dừng chạy")].map((b) => b.boundingBox()));
    assert(send.x + send.width <= stop.x, "send and stop overlap");
  };
  await apart();
  await clean();
  await shot("live");
  for (const [width, height] of [[390, 844], [320, 568]]) {
    await p.setViewportSize({ width, height });
    await fits();
    await apart();
    await shot("live-" + width);
  }
  await p.setViewportSize({ width: 1440, height: 900 });

  // The user speaks to the lead while the helpers are still busy.
  await input.fill("nhớ xem cả phần đăng nhập");
  await input.press("Enter");
  await p.getByText("Đã nhận, mình sẽ gộp phần đăng nhập.").waitFor();
  const note = p.getByText("Nhắn khi đang chạy · tới @Mây", { exact: false });
  await note.waitFor();
  assert.equal(await note.evaluate((e) => getComputedStyle(e).textAlign), "right");
  await panel.getByText("2 AI đang làm").waitFor();
  // Then picks a helper by name.
  await button("Nhắn Mây_1").click();
  assert.equal(await input.inputValue(), "@Mây_1 ");
  await p.getByText("Gửi ngay cho @Mây_1", { exact: true }).waitFor();
  await input.fill("@");
  assert.equal(await p.locator("#agentChoices [role=option]").count(), 3);
  await input.fill("");
  helpers.resolve();
  await p.getByText("Tổng hợp xong, có cả đăng nhập.", { exact: true }).waitFor();
  await p.getByText(/Hoàn tất · 3 AI/).waitFor();
  await panel.waitFor({ state: "hidden" });
  await shot("done");

  // Edits still need approval. Two parts run together after it.
  await input.fill("@Mây ☁️ @Bơ 🥑 @Mochi viết hàm cộng có kiểm thử");
  await label("Cách trao đổi").selectOption("team");
  await label("Tự phân công, sửa và kiểm thử").check();
  await button("Gửi").click();
  const grant = p.locator(".teamGrant");
  await grant.getByText(/2 phần chạy song song/).waitFor();
  await grant.getByText(/tối đa 7 lượt AI/).waitFor();
  await p.locator(".planCard").getByText(/gpt-6.3-astra · Suy luận Cao · Tiêu chuẩn|gpt-6.3-astra · Suy luận Cao/).waitFor();
  assert.equal(calls.filter((c) => c.prompt?.includes("TEAM_EDIT")).length, 0);
  // The approval must come into view by itself.
  await p.waitForFunction(() => {
    const b = document.querySelector(".grant .primary")?.getBoundingClientRect(), f = document.querySelector(".feed").getBoundingClientRect();
    return b && b.top >= f.top && b.bottom <= f.bottom + 1;
  });
  await shot("grant");
  await button("Duyệt và chạy").click();
  await panel.getByText("2 AI đang làm").waitFor();
  assert.equal(await panel.getByText("Sửa tệp", { exact: true }).count(), 2);
  await shot("build");
  writing.resolve();
  await panel.getByText("1 AI đang làm").waitFor();
  review.resolve();
  await p.getByText(/Kiểm thử và phản biện đạt/).first().waitFor();

  // Automatic choice can be turned off, and it stays off.
  await button("Model và suy luận").click();
  const auto = p.getByLabel(/Người phân công chọn model/);
  assert.equal(await auto.isChecked(), true);
  await clean();
  await shot("models");
  await auto.uncheck();
  await button("Lưu cấu hình").click();
  await p.getByText("Đã lưu cấu hình AI cho dự án.").waitFor();
  const before = calls.length;
  await input.fill("@Mây ☁️ chào lại");
  await button("Gửi").click();
  await p.getByText("Chào bạn.", { exact: true }).nth(1).waitFor();
  assert(!calls[before].prompt.includes("gpt-6-luna"));
  await p.reload();
  assert.deepEqual(errors, []);
  console.log("PASS Edge · trợ lý song song, chọn model theo việc, nhắn chen, gọi đúng người, duyệt sửa song song, 320 px và axe");
} catch (e) {
  console.log(errors, await p.locator("[role=alert],[role=status]").allTextContents(), calls.map((c) => c.who));
  if (process.env.HUB_SHOTS) await shot("failed");
  throw e;
} finally {
  for (const g of [helpers, review, writing]) g.resolve();
  await browser.close();
  srv.closeAllConnections();
  srv.close();
  portal.close();
  rmSync(dir, { recursive: true, force: true, maxRetries: 4 });
}
