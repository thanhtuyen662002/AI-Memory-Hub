import assert from "node:assert/strict";
const shop = encodeURIComponent("Website bán hàng");
export default async ({ open }) => {
  const b = await open();
  const { page, go, button, label } = b;
  await go("#work");
  const ids = await page.evaluate(() => window.hub.ids);
  await go("#work/" + ids.t2 + "/" + shop);
  const wide = (s) => page.evaluate((s) => document.querySelector(s)?.getBoundingClientRect().width, s);
  const start = await wide(".rail");
  const bar = page.getByRole("separator", { name: "Chiều rộng thanh trái" });
  const at = await bar.boundingBox();
  await page.mouse.move(at.x + 4, 400); await page.mouse.down(); await page.mouse.move(at.x + 64, 400, { steps: 4 }); await page.mouse.up();
  assert.equal(Math.round(await wide(".rail")), Math.round(start + 60));
  await bar.focus(); await page.keyboard.press("ArrowLeft");
  assert.equal(Math.round(await wide(".rail")), Math.round(start + 44));
  await bar.dblclick();
  assert.equal(await wide(".rail"), start);
  await button("Thu gọn thanh bên").click();
  assert.equal(await page.locator(".rail").isVisible(), false);
  await page.waitForFunction(() => document.activeElement.getAttribute("aria-label") === "Mở thanh bên", null, { timeout: 1500 });
  await button("Mở thanh bên").click();
  assert.equal(await wide(".rail"), start);
  assert.equal(await page.locator(".panel").count(), 0);
  await button("Mở Ghi nhớ").click();
  assert.equal(await page.locator(".panel").count(), 1);
  await page.reload(); await label("Tin nhắn").waitFor();
  assert.equal(await page.locator(".panel").count(), 1, "remembered after a reload");
  await button("Đóng Ghi nhớ").first().click();
  assert.equal(await page.locator(".panel").count(), 0);
  // Escape closes a covering pane on a phone and gives the focus back.
  await b.size(390, 800);
  await button("Mở thanh bên").click();
  assert.equal(await page.locator(".rail.cover").count(), 1);
  await page.keyboard.press("Escape");
  assert.equal(await page.locator(".rail.cover").count(), 0);
  await page.waitForFunction(() => document.activeElement.getAttribute("aria-label") === "Mở thanh bên", null, { timeout: 1500 });
  // A tablet that is turned: nothing may stay over the wider room.
  for (const name of ["Mở Ghi nhớ", "Mở thanh bên"]) {
    await b.size(700, 1000);
    await button(name).click();
    await page.locator(".veil").waitFor();
    await b.size(1280, 700);
    await page.locator(".veil").waitFor({ state: "detached", timeout: 1500 });
    assert.equal(await page.locator(".cover").count(), 0);
    await label("Tin nhắn").click({ timeout: 1500 });
  }
  console.log("panes ok");
};
