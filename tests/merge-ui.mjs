// A laptop with data of its own takes it over into the data it shares with the
// PC: looked at first, dropped, then done while the line to the VPS is cut.
import assert from "node:assert/strict";
import { once } from "node:events";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { edge, fixture, tidy } from "./merge-fixture.mjs";
import { createWebServer } from "../agent/web.mjs";
assert.equal(process.env.HUB_LOCAL_TEST, "1");
const f = await fixture(),
  server = createWebServer(f.hub, f.gate, f.call, async () => ({ at: Date.now(), sources: {} }));
const { browser, end } = await edge();
try {
  server.listen(process.env.HUB_PORT || 0, "127.0.0.1");
  await once(server, "listening");
  f.hub.origin = "http://127.0.0.1:" + server.address().port;
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" }),
    page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(8500);
  await page.goto(f.hub.origin + "/#unlock/" + f.hub.token);
  const click = (name, where = page) => where.getByRole("button", { name, exact: typeof name === "string" }).last().click();
  await page.getByRole("button", { name: "Cài đặt" }).first().click();
  await click("Tài khoản", page.getByRole("navigation", { name: "Các mục cài đặt" }));
  await page.getByText("Gộp dữ liệu riêng vào dữ liệu chung").waitFor();
  await tidy(page, "laptop-data");
  const box = page.getByRole("dialog", { name: "Gộp dữ liệu của laptop" }),
    { log } = f.hub,
    size = log.all.length;
  const type = async (laptop, primary) => {
    await box.getByLabel("Mật khẩu của dữ liệu riêng trên laptop", { exact: true }).fill(laptop);
    await box.getByLabel("Mật khẩu máy khi ghép dữ liệu chung", { exact: true }).fill(primary);
    await click("Xem trước", box);
  };
  const facts = async () =>
    Object.fromEntries(await box.locator("dl.facts > div").evaluateAll((all) => all.map((e) => [e.querySelector("dt").textContent, +e.querySelector("dd").textContent])));
  // One wrong password opens nothing, and the owner types only that one again.
  await click("Xem trước");
  await type("laptop--11", "primary-10");
  await box.getByRole("alert").getByText("Sai mật khẩu máy.").waitFor();
  assert.equal(await box.getByLabel("Mật khẩu máy khi ghép dữ liệu chung", { exact: true }).inputValue(), "primary-10");
  assert(!f.merge.preview);

  // The preview tells what would come. Nothing is written, also after leaving it.
  await type("laptop--10", "primary-10");
  await box.getByText("Khác nhau, giữ cả hai bản").waitFor();
  const seen = await facts();
  assert.deepEqual([seen["Ghi nhớ"], seen["Đã xóa ở dữ liệu chung, bỏ qua"], seen["Khác nhau, giữ cả hai bản"]], [2, 1, 1]);
  assert(!(await box.innerText()).includes(f.text), "private text in the preview");
  await click(/^Xem 1 cuộc trò chuyện khác nhau$/, box);
  await box.getByText("[Laptop] Laptop", { exact: true }).waitFor();
  await tidy(page, "merge-preview");
  await click("Hủy", box);
  await box.waitFor({ state: "detached" });
  for (let i = 0; f.merge.preview; i++) {
    assert(i < 50, "a dropped preview is still held");
    await new Promise((ok) => setTimeout(ok, 50));
  }
  assert.deepEqual([log.events.has(f.entry), log.all.length, existsSync(join(f.dir, "merge-backups"))], [false, size, false]);

  // Now for real. The VPS does not answer, so the page says that it is not done.
  await click("Xem trước");
  await type("laptop--10", "primary-10");
  const { send } = f.hub;
  await box.getByText("Khác nhau, giữ cả hai bản").waitFor();
  f.hub.send = async (body) => {
    if (body.batch.length) throw new TypeError("fetch failed");
    return send(body);
  };
  await click(/^Sao lưu và gộp \d+ mục$/, box);
  await box.getByText("Đã lưu trên máy này. Hub tự gửi lên VPS khi có mạng.").waitFor();
  assert(log.events.has(f.entry) && log.pending > 0);
  assert.equal(await box.getByText(/Đã gộp và VPS đã xác nhận/).count(), 0);
  f.hub.send = send;
  await click("Kiểm tra lại", box);
  await box.getByText("Đã gộp và VPS đã xác nhận. Dữ liệu riêng của laptop vẫn còn.").waitFor();
  await tidy(page, "merge-done");
  await click("Đóng", box);

  // Both versions of what differed, nothing that was deleted, a copy of both sides.
  assert.equal(log.events.get(f.id).text, "pc");
  assert(log.all.some((e) => e.title === "[Laptop] Laptop"));
  assert(!log.all.some((e) => e.task === f.deleted));
  assert(f.laptop.events.has(f.entry));
  const [batch] = readdirSync(join(f.dir, "merge-backups"));
  for (const name of ["primary.sqlite", "laptop.sqlite"]) {
    const raw = readFileSync(join(f.dir, "merge-backups", batch, name));
    for (const secret of [f.text, "laptop--10", "primary-10"]) assert(!raw.includes(secret), name);
  }
  // A second time there is nothing left to take over.
  await click("Xem trước");
  await type("laptop--10", "primary-10");
  await box.getByText("Không có gì mới để gộp.").waitFor();
  assert.equal(await box.getByRole("button", { name: /^Sao lưu và gộp/ }).count(), 0);
  await click("Đóng", box);
  assert.deepEqual(errors, []);
  console.log("PASS · merge of a laptop: wrong password, preview, cancel, a cut line, confirmed once, both versions and encrypted copies kept");
} finally {
  await end();
  server.closeAllConnections();
  server.close();
  await f.close();
}
process.exit();
