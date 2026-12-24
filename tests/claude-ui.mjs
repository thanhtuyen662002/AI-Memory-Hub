// Windows · run after vite build. Real Desk and Edge, local fake Claude only.
import assert from "node:assert/strict";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import { createWebServer } from "../agent/web.mjs";
import { claudeFixture } from "./claude-fixture.mjs";
import { edge, tidy } from "./merge-fixture.mjs";
import { project } from "./run-world.mjs";
import { choose } from "./ui.mjs";

const { browser, end } = await edge(),
  cleanup = [];
let server, p;
try {
  const { hub } = await claudeFixture({ after: (f) => cleanup.push(f) });

  hub.token = randomBytes(32).toString("hex");
  const gate = {
    checked: true,
    email: "owner@example.test",
    valid: () => true,
    api: (_, res) => {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ member: true, email: gate.email, locked: false, companion: true }));
    },
  };
  server = createWebServer(hub, gate, hub.call, async () => ({ at: Date.now(), sources: {} }));
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  hub.origin = "http://127.0.0.1:" + server.address().port;
  p = await (await browser.newContext({ viewport: { width: 1280, height: 850 }, reducedMotion: "reduce" })).newPage();
  p.setDefaultTimeout(20000);
  const btn = (name, root = p) => root.getByRole("button", { name, exact: typeof name === "string" }).last();
  const dialog = p.getByRole("dialog").last();
  await p.goto(hub.origin + "/#unlock/" + hub.token);
  await btn("Trò chuyện với AI trên máy này").click();
  await choose(p, "Dự án", project);
  await p.evaluate(()=>location.hash="#settings/accounts");
  await p.getByRole("heading",{name:"Tài khoản AI trên máy này",exact:true}).waitFor();
  await btn(/^Claude Code/).click();
  await btn(/^Khóa API/,dialog).click();
  await p.getByRole("link",{name:/Tạo khóa ở trang của Anthropic/}).waitFor();
  await btn("Quay lại",dialog).click();
  await btn(/^Mở Claude Code/,dialog).waitFor();
  await tidy(p,"k1-signin");
  await btn(/^Mở Claude Code/,dialog).click();
  await p.getByText("Đã kết nối Claude Code").waitFor();
  await p.getByLabel("Tên gọi",{exact:true}).fill("Hạ");
  await btn("Xong",dialog).click();
  await p.getByText(/Gói Claude trên máy này/).first().waitFor();
  await btn("Tùy chọn cho Hạ").click();
  await p.getByRole("menuitem",{name:"Đăng xuất Claude Code"}).click();
  await btn("Đăng nhập lại").click();
  await btn(/^Đăng nhập lại bằng Claude Code/,dialog).click();
  await p.getByText(/Gói Claude trên máy này/).first().waitFor();
  assert.ok(!(await p.locator("body").innerText()).includes("private-"));
  console.log("PASS · K1 Claude local subscription, API option, rename, logout and login again");
} catch (e) {
  if (p) console.error((await p.locator("body").innerText()).slice(-1400));
  throw e;
} finally {
  await end();
  server?.closeAllConnections();
  server?.close();
  for (const f of cleanup) await f();
}
