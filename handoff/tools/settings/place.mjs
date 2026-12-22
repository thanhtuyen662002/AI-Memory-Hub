// The run place cannot change while the AIs work. Then work goes to a machine, the
// owner stops it from taking work, and at last it is switched off.
import { join } from "node:path";
import { pathToFileURL } from "node:url";
export default async ({ page, d, shot, theme, size, button, label }) => {
  const bridge = await import(pathToFileURL(join(process.cwd(), "server/bridge.mjs")).href);
  const Kind = Object.values(bridge).find((x) => x?.prototype?.peers), old = Kind.prototype.peers;
  let off = false, closed = false;
  const real = Date.now;
  Kind.prototype.peers = function (actor, a) {
    if (off && a.op === "pulse" && a.name === "PC-01") {
      const known = this.users.get(actor)?.devices.get(a.device);
      if (known) known.at = real() - 8 * 60000;
      return { devices: [] };
    }
    if (closed && a.op === "pulse" && a.name === "PC-01") a = { ...a, projects: [] };
    return old.call(this, actor, a);
  };
  await page.evaluate(() => (location.hash = "#work"));
  await button("Dự án: Cá nhân").click();
  await page.getByText("Website bán hàng", { exact: true }).click();
  const answer = d.engine.perform, work = Promise.withResolvers();
  d.engine.perform = async (...x) => (await work.promise, answer(...x));
  await label("Tin nhắn").fill("Nên đặt tên ảnh thế nào?");
  await page.keyboard.press("Enter");
  await button("Dừng").waitFor();
  await page.evaluate(() => (location.hash = "#settings/files"));
  const where = page.getByRole("combobox", { name: "Nơi AI làm việc" }), no = page.getByRole("alert");
  await where.click();
  await page.getByRole("option", { name: /PC-01/ }).click();
  await no.waitFor();
  console.log("at work:", await no.innerText(), "| place:", await where.innerText());
  await shot("place-refused");
  await theme("dark");
  await size(390, 844);
  await shot("place-refused-390-dark");
  await theme("light");
  await size(1440, 900);
  work.resolve();
  console.log("work is done:", await no.waitFor({ state: "detached", timeout: 12000 }).then(() => "the reason is gone", () => "THE REASON STAYS"));

  await where.click();
  await shot("place-open");
  await page.getByRole("option", { name: /PC-01/ }).click();
  await page.waitForTimeout(800);
  console.log("chosen:", await where.innerText());
  await shot("place-machine");
  closed = true;
  const told = page.locator(".notice.warn");
  await told.waitFor({ timeout: 30000 });
  console.log("on, but closed for this project:", await told.innerText());
  await shot("place-closed");
  closed = false;
  await told.waitFor({ state: "detached", timeout: 40000 });
  off = true;
  await page.locator(".setPage").getByText("đang ngoại tuyến").waitFor({ timeout: 45000 });
  console.log("away:", await where.innerText());
  await shot("place-away");
  await theme("dark");
  await size(390, 844);
  await shot("place-away-390-dark");
  await theme("light");
  await size(320, 640);
  await shot("place-away-320");
  await size(1440, 900);
  await where.click();
  await shot("place-away-open");
  await page.getByRole("option", { name: /VPS/ }).click();
  await page.waitForTimeout(900);
  console.log("after:", await where.innerText(), await told.count());
  await shot("place-back");
};
