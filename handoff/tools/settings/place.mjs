// Work goes to a machine, and then that machine is switched off.
import { join } from "node:path";
import { pathToFileURL } from "node:url";
export default async ({ page, d, shot, theme, size, button }) => {
  const bridge = await import(pathToFileURL(join(process.cwd(), "server/bridge.mjs")).href);
  const Kind = Object.values(bridge).find((x) => x?.prototype?.peers), old = Kind.prototype.peers;
  let off = false, shift = 0;
  const real = Date.now;
  Kind.prototype.peers = function (actor, a) {
    if (off && a.op === "pulse" && a.name === "PC-01") {
      const known = this.users.get(actor)?.devices.get(a.device);
      if (known) known.at = real() - 8 * 60000;
      return { devices: [] };
    }
    return old.call(this, actor, a);
  };
  await page.evaluate(() => (location.hash = "#work"));
  await button("Dự án: Cá nhân").click();
  await page.getByText("Website bán hàng", { exact: true }).click();
  await page.evaluate(() => (location.hash = "#settings/files"));
  const where = page.getByRole("combobox", { name: "Nơi AI làm việc" });
  await where.click();
  await shot("place-open");
  await page.getByRole("option", { name: /PC-01/ }).click();
  await page.waitForTimeout(800);
  console.log("chosen:", await where.innerText());
  await shot("place-machine");
  off = true;
  await page.getByText("đang ngoại tuyến").waitFor({ timeout: 45000 });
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
  await page.getByRole("option", { name: /VPS/ }).click();
  await page.waitForTimeout(900);
  console.log("after:", await where.innerText(), await page.getByText("đang ngoại tuyến").count());
  await shot("place-back");
};
