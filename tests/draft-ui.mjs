// Windows · run after vite build. Real Desk and Edge, local fake Codex only.
import assert from "node:assert/strict";
import { once } from "node:events";
import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { createWebServer } from "../agent/web.mjs";
import { fixture } from "./draft-fixture.mjs";
import { edge, tidy } from "./merge-fixture.mjs";
import { project } from "./run-world.mjs";
import { choose, themes, settledColors } from "./ui.mjs";
import { AxeBuilder } from "@axe-core/playwright";

const { browser, end } = await edge(),
  cleanup = [];
let server, p;
try {
  const { pc, hub, cli } = await fixture({ after: (f) => cleanup.push(f) });
  writeFileSync(join(cli, "mode"), "new");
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
  async function ask(message) {
    const input = p.getByRole("textbox", { name: "Tin nhắn" });
    await input.fill(message);
    await input.press("Enter");
    const card = p.locator(".approve");
    await card.getByText(/không có mạng/).waitFor();
    assert.match(await card.innerText(), /g4\//);
    assert.match(await card.innerText(), /Bản sao trên máy gồm/);
    assert.match(await card.innerText(), /tests\/prices\.test\.js/);
    assert.match(await card.innerText(), /package\.json/);
    await tidy(p, "l4-plan");
    const commands=card.getByRole("checkbox",{name:/Chạy lệnh trong Docker/});
    if(await commands.count() || process.argv.includes("--docker")){
      assert.equal(await commands.isChecked(),false);
      assert.ok((await commands.boundingBox())?.width>=16,"Cần thấy ô Docker");
      await commands.click();
      const download=card.getByRole("checkbox",{name:"Cho tải gói"});
      assert.ok((await download.boundingBox())?.width>=16,"Cần thấy ô tải gói");
      assert.equal(await download.isChecked(),false);
      await download.click();
      await card.getByRole("button",{name:/^node ·/}).first().click();
      await tidy(p,"k3-download");
      await commands.click();
      await commands.click();
      assert.equal(await download.isChecked(),false);
      await commands.click();
      console.log("PASS · K3 Docker and downloads visible, reset and accessible");
    }
    await btn(/^Duyệt/, card).click();
    await p
      .getByText(/Đã sửa 60 tệp/)
      .last()
      .waitFor();
    assert.equal(pc.get(project + "/g0/p0.mjs"), "export const price=25;");
  }
  await ask("Cập nhật giá");
  await btn("Xem thay đổi").click();
  await dialog.getByText("g0/p0.mjs", { exact: true }).waitFor();
  await tidy(p, "l4-diff");
  await btn("Lưu", dialog).click();
  await p
    .getByText(/Đã lưu 60 tệp/)
    .first()
    .waitFor();
  assert.equal(pc.get(project + "/g0/p0.mjs"), "export const price=30;");
  await btn("Hoàn tác").click();
  await btn("Hoàn tác", dialog).click();
  await p.getByText(/Đã hoàn tác 60 tệp/).waitFor();
  assert.equal(pc.get(project + "/g0/p0.mjs"), "export const price=25;");
  await ask("Thử bảng giá mới");
  await btn("Xem thay đổi").last().click();
  await btn("Lưu", dialog).waitFor();
  pc.put(project + "/g0/p0.mjs", "export const price=80;");
  await btn("Lưu", dialog).click();
  await dialog.getByText(/Tệp gốc đã đổi/).waitFor({timeout:5000});
  assert.equal(pc.get(project + "/g0/p0.mjs"), "export const price=80;");
  pc.put(project + "/g0/p0.mjs", "export const price=25;");
  await p.keyboard.press("Escape");
  await btn("Bỏ").click();
  const discard=btn("Bỏ bản nháp", dialog);
  await themes(p,async scheme=>{
    await discard.hover();
    await settledColors(p);
    assert.ok(await discard.evaluate(el=>el.matches(":hover")));
    const result=await new AxeBuilder({page:p}).include("dialog .btn.danger").withRules(["color-contrast"]).analyze();
    assert.ok(result.passes.some(v=>v.id==="color-contrast"),scheme+" "+JSON.stringify(result.violations.map(v=>v.nodes.map(n=>n.failureSummary))));
  });
  await discard.click();
  await p.getByText(/Đã bỏ bản nháp/).waitFor();
  assert.equal(pc.get(project + "/g0/p0.mjs"), "export const price=25;");
  console.log("PASS · L4 real Windows approval, review, diff, save, undo, discard");
} catch (e) {
  if (p) console.error((await p.locator("body").innerText()).slice(-1400));
  throw e;
} finally {
  await end();
  server?.closeAllConnections();
  server?.close();
  for (const f of cleanup) await f();
}
