import { chromium } from "playwright-core";
import {
  authLayout,
  workspaceLayout,
  accountLayout,
  layoutResult,
  inspect,
} from "./web-layout.mjs";
import { randomBytes, createHash } from "node:crypto";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import assert from "node:assert/strict";
import { TOTP } from "otpauth";
import { createPortal, digest } from "../enterprise/service.mjs";
import { web } from "../enterprise/http.mjs";
import { rooms } from "../enterprise/rooms.mjs";
import { Engine } from "../server/engine.mjs";
import { mockLogin } from "./browser-fixture.mjs";
const dir = mkdtempSync(join(tmpdir(), "finora-"));
const engine = new Engine(dir, randomBytes(32).toString("hex"));
const mockAuth = mockLogin(engine);
const sampleToken = () => "at-" + randomBytes(30).toString("hex");
const firstToken=sampleToken(), nextToken=sampleToken();
engine.tokenLogin.verify=async (_bin,token)=>[firstToken,nextToken].includes(token);
let mockJob;
const portal = createPortal(dir, randomBytes(32), (d, k, db) =>
    rooms(d, k, db, async (actor, a) => {
      if (a.op === "start") {
        mockJob = { actor, ...a };
        return Response.json({ id: a.job });
      }
      if (a.op === "poll" && mockJob?.actor === actor && a.job === mockJob.job)
        return Response.json({
          task: mockJob.task,
          status: "done",
          steps: [],
          outputs: mockJob.sequence.map(({ agent }) => ({
            agent,
            used: "demo",
            text:
              agent === "codex"
                ? "Phản hồi mẫu codex\n\nhttps://example.test/" +
                  "du-an/".repeat(45) +
                  "\n\n~~~js\nconst x = '" +
                  "ab".repeat(100) +
                  "'\n~~~\n\n| Bước | Kết quả |\n|---|---|\n| 1 | Đạt |"
                : "Phản hồi mẫu " + agent,
          })),
        });
      if (!["info", "download", "upload", "codexBrowser", "codexToken", "drop"].includes(a.op))
        throw Error("unexpected live AI request");
      const result = await engine.handle(actor, a);
      if (a.op === "info") result.routes = { codex: {}, antigravity: {} };
      return Response.json(result);
    }),
  ),
  ticket = randomBytes(32).toString("hex");
portal.bootstrap("admin@example.test", digest(ticket));
const origin = "http://127.0.0.1";
const srv = web(portal, (process.env.HUB_OUT || ".local/enterprise") + "/public", origin);
srv.listen(0, "127.0.0.1");
await once(srv, "listening");
const url = origin + ":" + srv.address().port;
srv.prependListener("request", (req) => {
  if (req.headers.host === new URL(url).host)
    req.headers.host = new URL(origin).host;
  if (req.headers.origin === url) req.headers.origin = origin;
});
const browser = await chromium.launch({ channel: "msedge" });
const errors = [];
const disconnected = new Set();
const pass = "Sample-password-2026!";
async function page(mobile = false) {
  const ctx = await browser.newContext({
    viewport: mobile
      ? { width: 360, height: 780 }
      : { width: 1320, height: 840 },
  });
  const p = await ctx.newPage();
  p.setDefaultTimeout(8000);
  p.on("pageerror", (e) => errors.push(e.message));
  p.on("console", (m) => {
    if (disconnected.has(p) && m.text() === "Failed to load resource: net::ERR_INTERNET_DISCONNECTED")
      return;
    if (m.type() === "error" && !m.text().includes("status of"))
      errors.push(m.text());
  });
  p.on("dialog", (d) => d.accept());
  return p;
}
const click = (p, name) => p.getByRole("button", { name, exact: true }).click();
const label = (p, name) => p.getByLabel(name, { exact: true });
const fits = async (p) =>
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    true,
  );
async function enter(p, link, email) {
  await p.goto(link);
  if (link.endsWith(ticket)) await authLayout(p, "activation");
  if (email) await authLayout(p, "login");
  if (email) await label(p, "Email").fill(email);
  else await label(p, "Nhập lại mật khẩu").fill(pass);
  await label(p, "Mật khẩu").fill(pass);
  await fits(p);
  await click(p, email ? "Đăng nhập" : "Kích hoạt và đăng nhập");
  await label(p, "Tin nhắn").waitFor();
  await p
    .locator(".execTarget")
    .getByText("Oracle VPS")
    .waitFor({ state: "attached" });
  await fits(p);
  if (link.endsWith(ticket))
    await p.screenshot({ path: ".local/room-check.png" });
  if (!email && !link.endsWith(ticket)) {
    await label(p, "Tin nhắn").fill("Bản nháp");
  }
  if (link.endsWith(ticket)) {
    await workspaceLayout(p);
    await click(p, "Model và suy luận");
    await label(p,"Agent").selectOption("antigravity");
    await label(p,"Model").selectOption("gemini-4-neon");
    await label(p,"Mức suy luận").selectOption("low");
    await click(p,"Lưu cấu hình");
    await p.getByText("Đã lưu cấu hình AI cho dự án.").waitFor();
    await label(p, "Tin nhắn").fill("@Codex kiểm tra @Antigravity phản biện");
    await click(p, "Trung tâm Hybrid");
    await p.locator(".hyTargets").waitFor();
    await p.locator(".hyNav").getByText("Tài khoản AI").click();
    await p.getByRole("heading", { name: "Tài khoản AI trên VPS" }).waitFor();
    await click(p,"Access Token");
    await label(p,"Bí danh").fill("Finora QA");
    const tokenInput=label(p,"Codex Access Token");
    const verify=p.getByRole("button",{name:"Xác minh và kết nối"});
    await tokenInput.fill(sampleToken());
    assert.equal(await tokenInput.getAttribute("type"),"password");
    assert.ok(await verify.isDisabled());
    await p.getByRole("checkbox",{name:/Tôi được phép/}).check();
    await verify.click();
    await p.getByText(/OpenAI chưa xác nhận token/).waitFor();
    assert.equal(await tokenInput.inputValue(),"");
    await tokenInput.fill(firstToken);
    await verify.click();
    await p.getByText("Finora QA",{exact:true}).waitFor();
    await click(p,"Thay token");
    const replacement=label(p,"Codex Access Token mới");
    assert.equal(await replacement.inputValue(),"");
    await replacement.fill(nextToken);
    await p.getByRole("checkbox",{name:/Tôi được phép/}).check();
    await click(p,"Xác minh và thay token");
    await p.getByText(/Đã thay token và giữ/).waitFor();
    const html=await p.content();
    assert.ok(!html.includes(firstToken) && !html.includes(nextToken));
    await click(p,"Gỡ khỏi VPS");
    await click(p,"Xác nhận gỡ");
    await p.getByText("Finora QA",{exact:true}).waitFor({state:"detached"});
    await p.locator(".hyBody").getByRole("button",{name:"Thêm",exact:true}).click();
    await click(p,"Tiện ích Windows");
    let channel, busyPort = true;
    await p.route("http://127.0.0.1:1455/**", async route => {
      const path = new URL(route.request().url()).pathname;
      if (route.request().method() === "POST") {
        const data=route.request().postDataJSON();
        if (path === "/bind") {
          assert.match(data.channel,/^[0-9a-f]{64}$/);
          channel=data.channel;
          assert.equal(data.expected,createHash("sha256").update(mockAuth.state).digest("hex"));
        }
        if(path === "/read") assert.equal(data.channel,channel);
      }
      await route.fulfill({
        headers:{"Access-Control-Allow-Origin":url,"Access-Control-Allow-Headers":"content-type,x-finora"},
        json: path === "/check" ? {finora:busyPort ? 0 : 1,version:2} : path === "/read"
          ? {code:mockAuth.code,state:mockAuth.state} : {ok:true}
      });
    });
    await label(p,"Bí danh").fill("Business QA");
    assert.ok(await p.getByRole("button",{name:"Bắt đầu đăng nhập"}).isDisabled());
    await p.getByRole("checkbox",{name:/Tôi được phép/}).check();
    await p.locator(".hyBox").screenshot({path:".local/oauth-form.png"});
    await click(p,"Bắt đầu đăng nhập");
    await p.getByText("Cổng 1455 đang được ứng dụng khác sử dụng.").waitFor();
    assert.equal(engine.browser.current,undefined);
    busyPort=false;
    await click(p,"Bắt đầu đăng nhập");
    await p.getByText("Business QA",{exact:true}).first().waitFor();
    await p.getByText("ChatGPT · Trình duyệt",{exact:false}).first().waitFor();
    await p.locator(".hyNav").getByText("Đồng bộ tệp").click();
    await p.getByRole("button", { name: "Tải Hub Windows" }).waitFor();
    await inspect(p, "sync");
    await p.getByText(/^Chọn và chuyển từng tệp/).click();
    await p
      .locator(".hyBody input[type=file]")
      .first()
      .setInputFiles({
        name: "sample.test.mjs",
        mimeType: "text/javascript",
        buffer: Buffer.from("export const demo = 1"),
      });
    await label(p, "Chọn sample.test.mjs").check();
    await click(p, "Đẩy lên VPS");
    await click(p, "Xác nhận");
    await p.getByText("Đã cập nhật các tệp đã chọn.").waitFor();
    await p.keyboard.press("Escape");
    await click(p, "Cây kiến thức");
    await p.locator(".engine").waitFor();
    await p.keyboard.press("Escape");
    await click(p, "Gửi");
    await p
      .getByText("Phản hồi mẫu antigravity", { exact: true })
      .first()
      .waitFor({ timeout: 15000 });
    assert.deepEqual(
      mockJob.sequence.map((x) => x.agent),
      ["codex", "antigravity"],
    );
    assert.equal(mockJob.models.antigravity.effort, "low");
    await p.getByText("Đã đồng bộ", { exact: true }).first().waitFor();
    await p.screenshot({ path: ".local/agents-check.png" });
    await inspect(p, "conversation", true);
    const code = p.locator(".bodyText pre").first();
    await code.focus();
    await p.keyboard.press("ArrowRight");
    await p.waitForFunction(
      () => document.querySelector(".bodyText pre")?.scrollLeft > 0,
    );
    for (const [i, name] of ["memory", "activity", "quota"].entries()) {
      await p.locator(".workTabs button").nth(i).click();
      await inspect(p, name);
    }
    await click(p, "Quản lý cuộc trò chuyện");
    await inspect(p, "options");
    await p.keyboard.press("Escape");
    await p.locator(".threadMenu").first().click();
    await click(p, "Đổi tên");
    await label(p, "Nội dung").fill("Thử đổi tên");
    await click(p, "Lưu");
    await p.locator(".threads").getByText("Thử đổi tên").waitFor();
    await p.locator(".threadMenu").first().click();
    await click(p, "Xóa cuộc trò chuyện");
    await p.keyboard.press("Escape");
    await p.locator(".threadMenu").first().click();
    await click(p, "Xóa cuộc trò chuyện");
    await click(p, "Xác nhận xóa");
    await p.locator(".threadRow").waitFor({ state: "hidden" });
    await p.goto(url + "/#hybrid");
    await p.locator(".hyTargets").waitFor();
    await p.keyboard.press("Escape");
  }
  await click(p, "Tài khoản và thành viên");
  await p
    .locator(".accountDesk")
    .getByText("Đã đồng bộ", { exact: true })
    .waitFor();
  await fits(p);
  assert.equal(
    await p.evaluate(() => "" + localStorage.length + sessionStorage.length),
    "00",
  );
}
const a = await page(),
  b = await page(true),
  c = await page();
try {
  await enter(a, url + "/#invite=" + ticket);
  await accountLayout(a);
  await click(a, "Thành viên");
  await click(a, "Đến Bảo mật");
  await click(a, "Bật xác minh hai bước");
  await a.getByText("Nhập khóa thủ công").click();
  const totp = new TOTP({
    secret: await a.locator(".accountDesk code").innerText(),
  });
  await label(a, "Mã xác minh").fill(totp.generate());
  await click(a, "Xác nhận mã");
  await click(a, "Đã lưu mã");
  await click(a, "Thành viên");
  const email = "member@example.test";
  await label(a, "Email công ty").fill(email);
  await click(a, "Tạo lời mời");
  const link = await label(a, "Liên kết mời").inputValue();
  await enter(b, link);
  await click(b, "Tạo ghi chú");
  await label(b, "Tiêu đề").fill("Chia sẻ");
  await label(b, "Nội dung").fill("Nội dung chỉ có trong kho");
  await click(b, "Lưu ghi chú");
  await b.getByText("Mã hóa trên trình duyệt").waitFor();
  await fits(b);
  await enter(c, url, email);
  await c.locator(".item").first().click();
  disconnected.add(c);
  await c.context().setOffline(true);
  await label(c, "Nội dung").fill("Nội dung trên máy thứ hai");
  await click(c, "Lưu ghi chú");
  await c.getByText(/Chưa kết nối được máy chủ/).waitFor();
  assert.equal(await c.locator(".accountDesk [role=status]").innerText(), "Mất kết nối · Đang thử lại");
  await label(b, "Chọn người nhận").selectOption("admin@example.test");
  await click(b, "Gửi bản sao");
  await b.getByText("Đã gửi bản sao").waitFor();
  await click(a, "Nhóm");
  await a.getByText("Nội dung chỉ có trong kho").waitFor();
  await label(b, "Nội dung").fill("Bản trên điện thoại");
  await click(b, "Lưu ghi chú");
  await b.getByText("Mã hóa trên trình duyệt").waitFor();
  await c.context().setOffline(false);
  disconnected.delete(c);
  await c.getByText("Có thay đổi chưa lưu").waitFor();
  assert.equal(await label(c, "Nội dung").inputValue(), "Nội dung trên máy thứ hai");
  await click(c, "Lưu ghi chú");
  await c.getByText(/Có phiên bản mới/).waitFor();
  await click(c, "Lưu bản sao");
  await c.locator(".item").nth(1).waitFor();
  await b.locator(".item").nth(1).waitFor({ timeout: 13000 });
  await click(a, "Thành viên");
  await click(a, "Khóa");
  await a.getByText(/Đã khóa/).waitFor();
  await b.getByText(/Phiên đã kết thúc/).waitFor({ timeout: 13000 });
  await c.getByText(/Phiên đã kết thúc/).waitFor({ timeout: 13000 });
  await c.goto(url);
  await label(c, "Email").fill("admin@example.test");
  await label(c, "Mật khẩu").fill(pass);
  await click(c, "Đăng nhập");
  await label(c, "Mã xác minh").waitFor();
  await authLayout(c, "otp");
  assert.deepEqual(errors, []);
  layoutResult();
  console.log(
    "PASS Edge desktop/mobile Hybrid file upload simulated Codex and Antigravity activation MFA invite login sync two devices encrypted share conflict copy revocation",
  );
} catch (e) {
  console.log(errors);
  for (const p of [a, b, c])
    console.log(
      await p.locator("[role=alert],[role=status]").allTextContents(),
    );
  throw e;
} finally {
  await browser.close();
  srv.closeAllConnections();
  srv.close();
  portal.close();
  rmSync(dir, { recursive: true, force: true, maxRetries: 4 });
}
