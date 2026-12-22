import { join } from "node:path";
const at = (n) => join(".local/samples/import", n);
export default async ({ page, d, shot, size, button }) => {
  const seen = [];
  page.on("request", (r) => { if (r.url().endsWith("/v1")) { const b = r.postData() || ""; const op = b.match(/"op":"(\w+)"[^{]*$/)?.[1] || b.slice(0, 80).match(/"data":\{"op":"(\w+)/)?.[1]; if (/preview|import|discard/.test(b.slice(0, 300) + b.slice(-200))) seen.push([Date.now(), (b.slice(0, 300) + b.slice(-200)).match(/preview|import|discard/)[0], b.length]); } });
  const give = async (...names) => {
    const chooser = page.waitForEvent("filechooser");
    await page.locator(".fileDrop").click();
    await (await chooser).setFiles(names.map(at));
  };
  await page.evaluate(() => (location.hash = "#settings/import"));
  await page.locator(".fileDrop").waitFor();
  const t0 = Date.now();
  await give("chatgpt-big.zip");
  await page.getByText(/Đang so với/).waitFor({ timeout: 30000 });
  console.log("read in", Date.now() - t0);
  await page.waitForTimeout(1500);
  await shot("import-big-count");
  await page.getByText(/tin nhắn, /).waitFor({ timeout: 60000 });
  console.log("counted in", Date.now() - t0, seen.map((x) => x[1] + " " + (x[2] / 1e6).toFixed(1) + "MB").join(", "));
  seen.length = 0;
  const t1 = Date.now();
  // The page has the press at once. The browser tool needs seconds to say so while the large requests go out.
  await button("Thêm vào Cá nhân").click({ noWaitAfter: true });
  console.log("pressed in", Date.now() - t1);
  await page.waitForTimeout(1500);
  await shot("import-big-add");
  await page.locator(".notice.good").waitFor({ timeout: 90000 });
  console.log("added in", Date.now() - t1, await page.locator(".notice.good").innerText(), seen.map((x) => x[1]).join(","));
};
