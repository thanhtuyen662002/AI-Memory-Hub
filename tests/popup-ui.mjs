// The small window of the browser extension, with an invented browser around it.
import { chromium } from "playwright-core";
import { AxeBuilder } from "@axe-core/playwright";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import assert from "node:assert/strict";

const browser = await chromium.launch({ channel: "msedge" }),
  errors = [];
// What the browser and the Hub answer. `log` keeps what the window asked for.
function fake({ url, hub, saved, live, allow = true }) {
  const store = saved ? { "watch-openai": saved } : {},
    scripts = saved?.auto ? [{ id: "watch-openai" }] : [];
  window.log = [];
  window.store = store;
  const note = (name, v) => void window.log.push([name, v]);
  window.chrome = {
    tabs: {
      query: async () => [{ id: 7, url }],
      sendMessage: async (_id, m) => {
        if (m.type !== "state") return note("page", m), "";
        if (!live) throw Error("Receiving end does not exist.");
        return live;
      },
    },
    runtime: {
      sendNativeMessage: async () => {
        if (!hub) throw Error("Specified native messaging host not found.");
        return hub;
      },
    },
    permissions: { request: async (v) => (note("allow", v), allow), remove: async (v) => note("forbid", v) },
    scripting: {
      getRegisteredContentScripts: async () => scripts,
      unregisterContentScripts: async () => void (scripts.length = 0),
      registerContentScripts: async (v) => void scripts.push(...v),
      executeScript: async () => note("inject"),
    },
    storage: {
      local: {
        get: async (k) => ({ [k]: store[k] }),
        set: async (v) => void Object.assign(store, v),
        remove: async (k) => void delete store[k],
      },
    },
  };
}
const files = { "/popup.html": "text/html; charset=utf-8", "/popup.js": "text/javascript", "/icon.png": "image/png" };
async function open(state, colorScheme = "light") {
  const context = await browser.newContext({ viewport: { width: 332, height: 420 }, colorScheme });
  const page = await context.newPage();
  page.setDefaultTimeout(5000);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("http://popup.test/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    return files[path]
      ? route.fulfill({ contentType: files[path], body: readFileSync("extension" + path) })
      : route.fulfill({ status: 404 });
  });
  await page.addInitScript(fake, state);
  await page.goto("http://popup.test/popup.html");
  const button = (name) => page.getByRole("button", { name, exact: true });
  const says = (text) => page.getByText(text, { exact: false }).waitFor();
  const look = async (name) => {
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa"]).analyze();
    assert.deepEqual(violations.map((v) => v.id + " " + v.nodes[0].target), []);
    if (process.env.HUB_SHOTS) await page.screenshot({ path: join(process.env.HUB_SHOTS, "popup-" + name + "-" + colorScheme + ".png") });
  };
  return { page, button, says, look, close: () => context.close() };
}
const chat = "https://chatgpt.com/c/demo",
  hub = { ok: true, enabled: true, project: "Website bán hàng", alias: "Chính" };
try {
  // Where nothing can be saved, the window says what to do and shows no button.
  for (const [state, text] of [
    [{ url: "https://example.test/", hub }, "Mở ChatGPT, Claude hoặc Gemini"],
    [{ url: "http://chatgpt.com/c/demo", hub }, "Mở ChatGPT, Claude hoặc Gemini"],
    [{ url: chat }, "Chưa nối được với Memory Hub"],
    [{ url: chat, hub: { ok: false } }, "Chưa nối được với Memory Hub"],
    [{ url: chat, hub: { ok: true, enabled: false } }, "ChatGPT đang tắt trong Hub"],
  ]) {
    const w = await open(state);
    await w.says(text);
    assert.equal(await w.page.getByRole("button").count(), 0, text);
    await w.close();
  }
  for (const colorScheme of ["light", "dark"]) {
    const w = await open({ url: chat, hub }, colorScheme);
    await w.says("Lưu ChatGPT vào dự án Website bán hàng.");
    assert.equal(await w.button("Dừng lưu").count(), 0);
    await w.look("begin");
    const name = w.page.getByLabel("Tên tài khoản");
    assert.equal(await name.inputValue(), "Chính");
    await name.fill("  ");
    await w.button("Tự lưu trên trang này").click();
    await w.says("Hãy nhập tên tài khoản.");
    await w.look("error");
    await name.fill("Công việc");
    await name.press("Enter");
    await w.says("Đang tự lưu ChatGPT vào dự án Website bán hàng, tên Công việc.");
    await w.look("saving");
    assert.deepEqual(await w.page.evaluate(() => [window.log.map(([n]) => n), window.store["watch-openai"]]), [
      ["allow", "inject", "page"],
      { enable: true, auto: true, alias: "Công việc", project: "Website bán hàng" },
    ]);
    // Another name: stop is not needed first.
    await w.button("Đổi tên tài khoản").click();
    assert.equal(await name.inputValue(), "Công việc");
    await w.button("Tự lưu trên trang này").click();
    await w.button("Dừng lưu").click();
    await w.button("Tự lưu trên trang này").waitFor();
    // Nothing stays behind: no setting, no script, no right to read the page.
    assert.deepEqual(await w.page.evaluate(() => [window.store, window.log.at(-1)]), [{}, ["forbid", { origins: ["https://chatgpt.com/*"] }]]);
    await w.close();
  }
  // The project was changed in the Hub: saving goes on, into the new one.
  let w = await open({ url: chat, hub, saved: { enable: true, auto: true, alias: "Chính", project: "Dự án cũ" } });
  await w.says("Đang tự lưu ChatGPT vào dự án Website bán hàng, tên Chính.");
  assert.equal(await w.page.evaluate(() => window.store["watch-openai"].project), "Website bán hàng");
  await w.close();
  // One conversation only. The page itself knows about it.
  w = await open({ url: chat, hub, live: { enable: true, auto: false, alias: "Riêng", project: "Dự án cũ" } });
  await w.says("Đang lưu cuộc trò chuyện này vào dự án Website bán hàng, tên Riêng.");
  // It goes on into the project of today, or the Hub would refuse every message.
  assert.deepEqual(await w.page.evaluate(() => window.log), [["page", { enable: true, auto: false, alias: "Riêng", project: "Website bán hàng" }]]);
  await w.close();
  // The browser's own question was answered with no: nothing is stored.
  w = await open({ url: chat, hub, allow: false });
  await w.button("Tự lưu trên trang này").click();
  await w.says("Trình duyệt chưa cho phép đọc trang này.");
  assert.deepEqual(await w.page.evaluate(() => window.store), {});
  await w.button("Chỉ lưu cuộc trò chuyện này").click();
  await w.says("Đang lưu cuộc trò chuyện này vào dự án Website bán hàng, tên Chính.");
  assert.deepEqual(await w.page.evaluate(() => window.store), {});
  await w.close();
  assert.deepEqual(errors, []);
  console.log("PASS extension window: guidance, form, saving, stop, changed project and one conversation, light and dark");
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  await browser.close();
}
