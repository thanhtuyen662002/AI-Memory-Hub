// How long the owner waits, with an AI that starts writing after one second.
// HUB_OUT=.local/peek node handoff/tools/speed.mjs <repo root>   (second argument `select` for release 0a8f0d6)
import { resolve } from "node:path";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
import { basename, join } from "node:path";
import { demo } from "./seed.mjs";
const root = resolve(process.argv[2]);
const { chromium } = createRequire(join(root, "package.json"))("playwright-core");
const d = await demo({ root });
const calls = [];
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms));
let words = "Kết quả", mark = {};
const answer = async (opts, seat) => {
  const who = d.profiles.find((p) => p.id === basename(opts.home))?.name;
  calls.push({ who, at: Date.now() });
  const say = (text) => ("live" in seat || true) && (seat.partial = text);
  await sleep(1000);
  say(words + " đang viết");
  mark.wrote ??= Date.now();
  await sleep(1500);
  mark.ended = Date.now();
  return { text: words + " đã xong.", usage: { input: 10, output: 5, cached: 0, total: 15 } };
};
d.engine.perform = answer;
const browser = await chromium.launch({ channel: "msedge" });
try {
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
  page.setDefaultTimeout(9000);
  const label = (name) => page.getByLabel(name, { exact: true });
  await page.goto(d.invite);
  await label("Mật khẩu").fill(d.password);
  await label("Nhập lại mật khẩu").fill(d.password);
  const old = process.argv[3] === "select";
  if (!old) await page.getByText("Ghi nhớ đăng nhập trên máy này").click();
  await page.getByRole("button", { name: /^Kích hoạt/ }).click();
  await label("Tin nhắn").waitFor();
  d.seed();
  if (old) {
    await page.getByText("Website bán hàng", { exact: true }).first().waitFor({ timeout: 5000 }).catch(() => {});
    await page.locator(".project select, .projectPick select, select").first().selectOption("Website bán hàng");
  } else {
    await page.reload();
    await label("Tin nhắn").waitFor();
    const { choose } = await import(pathToFileURL(join(root, "tests/ui.mjs")).href);
    await choose(page, "Dự án", "Website bán hàng");
  }
  await page.waitForTimeout(1500);
  const seen = (text) => page.evaluate((text) => new Promise((ok) => {
    const at = () => [...document.querySelectorAll(".feed")].some((e) => e.innerText.includes(text)) && (clearInterval(t), ok(Date.now()));
    const t = setInterval(at, 15);
    at();
  }), text);
  for (const [i, ask] of ["Câu hỏi số một về giỏ hàng", "Câu hỏi số hai về thanh toán"].entries()) {
    words = "Trả lời " + (i + 1);
    mark = {};
    const before = calls.length;
    await label("Tin nhắn").fill(ask);
    const own = seen(ask), live = seen(words + " đang viết"), done = seen(words + " đã xong.");
    const start = Date.now();
    await label("Tin nhắn").press("Enter");
    const mine = (await own) - start;
    const first = await Promise.race([live, sleep(8000).then(() => 0)]);
    const last = await Promise.race([done, sleep(12000).then(() => 0)]);
    await page.waitForFunction(() => !document.querySelector('[aria-label="Dừng chạy"], [aria-label="Dừng"]'), null, { timeout: 12000, polling: 20 });
    const free = Date.now() - start;
    await page.waitForTimeout(700);
    console.log(JSON.stringify({ ask: i + 1, ownMessage: mine, aiStarted: calls[before]?.at - start, liveAfterWritten: first && first - mark.wrote, doneAfterEnd: last && last - (calls[before]?.at + 2500), answer: last && last - start, free, aiCalls: calls.length - before }));
  }
} catch (e) {
  console.log("FAILED", e.message.split("\n").slice(0, 5).join("\n"));
  await browser.contexts()[0]?.pages()[0]?.screenshot({ path: join(root, ".local/speed-failed.png") });
} finally {
  await browser.close();
  await d.close();
  process.exit();
}
