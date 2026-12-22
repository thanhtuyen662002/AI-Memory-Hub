// The personal Hub on every window: each size from a phone to a large screen, the
// two themes, the keyboard, and only controls that the Hub draws itself.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { parts } from "./pc-fixture.mjs";
import { fits } from "./ui.mjs";

const sizes = [[2560, 1440], [1917, 948], [1440, 900], [1366, 768], [1171, 760], [1080, 768], [1024, 768], [960, 720], [844, 390], [781, 710], [768, 1024], [667, 375], [600, 800], [390, 844], [375, 667], [320, 568]];
const box = (t) => t.label("Tin nhắn");
// Drawn by the Hub, so both themes and every window look the same.
const own = async (t, where) =>
  assert.deepEqual(await t.p.evaluate(() => [...document.querySelectorAll("select, input[type=checkbox], input[type=radio], input[type=range], dialog:not([open])")].filter((e) => e.checkVisibility({ opacityProperty: true })).map((e) => e.outerHTML.slice(0, 90))), [], "controls of the browser in " + where);

async function room({ world, visit }) {
  const w = await world(), pc = await w.main(), { log } = pc.hub, task = randomUUID(), project = "Cá nhân";
  const long = "Đường dẫn " + "rat-dai/".repeat(30) + "tep.mjs, bảng dưới đây:\n\n|" + " Cột dài |".repeat(12) + "\n|" + "---|".repeat(12) + "\n|" + " 1.250.000 |".repeat(12) + "\n\n```js\nconst gia = " + "1000 + ".repeat(40) + "0;\n```";
  log.add(task, { type: "user", project, title: "Mẫu hiển thị trên mọi màn hình", text: "Cho mình xem bảng giá", source: "Bạn" });
  log.add(task, { type: "answer", project, text: long, source: "codex", usage: { input: 190, output: 21, total: 211 } });
  const other = randomUUID();
  log.add(other, { type: "user", project, title: "Cuộc trò chuyện khác", text: "Xin chào", source: "Bạn" });
  for (const x of [task, other]) log.add(x, { type: "finish", project, state: "done", text: "Đã xong 1 bước." });
  const t = await visit(pc.url), { p, button } = t, list = p.getByRole("navigation", { name: "Các cuộc trò chuyện" });
  await list.getByText("Mẫu hiển thị trên mọi màn hình").click();
  await p.locator(".answer table").waitFor();
  for (const [width, height] of sizes) {
    await t.size(width, height);
    const at = width + " × " + height;
    await fits(p, at);
    // The page fills the window, and one can always write and send.
    await p.waitForFunction(() => {
      const inside = (e) => {
        const b = e?.getBoundingClientRect();
        return b && b.width > 0 && b.left >= 0 && b.right <= innerWidth && b.top >= 0 && b.bottom <= innerHeight;
      };
      return document.scrollingElement.scrollHeight <= innerHeight && inside(document.querySelector('[aria-label="Tin nhắn"]')) && inside(document.querySelector(".send"));
    }, undefined, { timeout: 4000 }).catch(() => assert.fail("the message box is not all on the window " + at));
    // On a phone nothing to press is smaller than a finger needs.
    if (width < 600) {
      const small = await p.evaluate(() => [...document.querySelectorAll("header button, .dock button")].filter((e) => e.checkVisibility()).map((e) => [e.getAttribute("aria-label") || e.innerText, e.getBoundingClientRect()]).filter(([, b]) => b.width < 24 || b.height < 24).map(([name]) => name));
      assert.deepEqual(small, [], at);
    }
  }
  await t.size(1440, 900);
  await t.look("room", [1024, 768, 390]);
  await own(t, "the room");

  // Names: a part of one is enough, and the keyboard chooses.
  await box(t).fill("@co");
  await p.getByRole("option", { name: /Codex/ }).waitFor();
  await t.look("names", [390, 320]);
  await box(t).press("Enter");
  assert.equal(await box(t).inputValue(), "@Codex ");
  // A file goes along, or not. What is not text is refused.
  const pick = (name, mimeType, bytes) => p.locator('.dock input[type="file"]').setInputFiles({ name, mimeType, buffer: Buffer.from(bytes) });
  await pick("mau.txt", "text/plain", "demo");
  await p.getByText("mau.txt").waitFor();
  await button("Bỏ tệp đính kèm").click();
  await p.getByText("mau.txt").waitFor({ state: "detached" });
  // What is written waits, also when the page is opened again.
  await box(t).fill("Đang viết dở");
  await list.getByText("Cuộc trò chuyện khác").click();
  await p.waitForFunction(() => document.querySelector('[aria-label="Tin nhắn"]').value === "");
  await list.getByText("Mẫu hiển thị trên mọi màn hình").click();
  await p.waitForFunction(() => document.querySelector('[aria-label="Tin nhắn"]').value === "Đang viết dở");
  await p.reload();
  await p.waitForFunction(() => document.querySelector('[aria-label="Tin nhắn"]')?.value === "Đang viết dở");

  // On a phone the two sides come and go, also by the keyboard.
  await t.size(390);
  const rail = p.getByRole("complementary", { name: "Dự án và cuộc trò chuyện" }), side = p.getByRole("complementary", { name: "Ghi nhớ" });
  await rail.waitFor({ state: "hidden" });
  await button("Mở thanh bên").click();
  await rail.waitFor();
  await t.look("rail", [390, 320]);
  await p.keyboard.press("Escape");
  await rail.waitFor({ state: "hidden" });
  await button("Mở thanh bên").click();
  await list.getByText("Cuộc trò chuyện khác").click();
  await rail.waitFor({ state: "hidden" });
  await p.getByText("Xin chào").first().waitFor();
  await button("Mở Ghi nhớ").click();
  await side.getByText("Chưa có ghi nhớ").waitFor();
  await t.look("notes", [390, 320]);
  await p.keyboard.press("Escape");
  await side.waitFor({ state: "hidden" });

  // The theme that was chosen stays, whatever the device says.
  await t.size(1440, 900);
  await p.emulateMedia({ colorScheme: "light" });
  const dark = (want) => p.waitForFunction((want) => getComputedStyle(document.documentElement).backgroundColor.match(/\d+/g).slice(0, 3).every((n) => n < 80) === want, want);
  await dark(false);
  await button("Chuyển sang giao diện tối").click();
  await dark(true);
  await p.reload();
  await box(t).waitFor();
  await dark(true);
  await p.goto(pc.url);
  await button("Chuyển sang giao diện sáng").click();
  await dark(false);
}

// Every section of the settings, on a large screen and on a phone.
const settings = (half) => async ({ world, visit }) => {
  const w = await world();
  const versions = () => ((w.engine.latest = { codex: "0.99.1" }), pc.act("status"));
  const pc = await w.main("PC-01", { given: { "hybrid/versions": versions } }), t = await visit(pc.url), { p } = t;
  const names = ["Tài khoản AI", "Dự án & tệp", "Đồng bộ", "Nhập hội thoại", "Giao diện", "Tài khoản và thành viên", "Máy chủ", "Hội thoại trên máy này", "Công cụ AI trên máy", "Sao lưu và khởi động"];
  await p.getByRole("button", { name: "Cài đặt", exact: true }).first().click();
  const nav = p.getByRole("navigation", { name: "Các mục cài đặt" });
  await nav.waitFor();
  assert.deepEqual(await nav.getByRole("button").allInnerTexts(), names);
  for (const [i, name] of names.entries()) {
    if (i % 2 !== half) continue;
    await t.size(1440, 900);
    await t.button(name, nav).click();
    await nav.locator("[aria-current]", { hasText: name }).waitFor();
    await p.waitForFunction(() => !document.querySelector(".settings [aria-busy=true], .settings .waiting"));
    await t.look("settings-" + i, [1024, 768, 390, 320]);
    await own(t, name);
    // A long section scrolls inside its window, not the page behind it.
    assert(await p.evaluate(() => document.scrollingElement.scrollHeight <= innerHeight), name);
  }
};

await parts("responsive", { room, "settings 1": settings(0), "settings 2": settings(1) });
