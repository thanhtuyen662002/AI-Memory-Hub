import { AxeBuilder } from "@axe-core/playwright";
import { mkdirSync } from "node:fs";
import assert from "node:assert/strict";

const sizes = [
  [1524, 826],
  [1366, 768],
  [1280, 640],
  [1024, 768],
  [961, 700],
  [820, 900],
  [780, 640],
  [721, 640],
  [390, 844],
  [360, 740],
  [320, 568],
  [844, 390],
  [1280, 720],
  [1920, 1080],
  [781, 620],
  [3048, 1652],
];
const audit = process.env.FINORA_AUDIT !== "0";
const reports = [];
const folder = ".local/layout";
if (audit) mkdirSync(folder, { recursive: true });
const button = (p, name) => p.getByRole("button", { name, exact: true });
export async function inspect(p, name, all = false) {
  const original = p.viewportSize();
  for (const [width, height] of all
    ? sizes
    : [sizes[0], sizes[4], sizes[6], sizes[9], sizes[11]]) {
    await p.setViewportSize({ width, height });
    if (["memory", "activity", "quota"].includes(name) && width <= 1060) {
      await button(p, "Mở bộ nhớ").click();
      await p.locator(".studio.notes .memoryPanel").waitFor();
    }
    const flags = await p.evaluate(async (name) => {
      await document.fonts.ready;
      await new Promise((ok) =>
        requestAnimationFrame(() => requestAnimationFrame(ok)),
      );
      const flags = [];
      const root =
        document.querySelector("dialog[open]") || document.documentElement;
      const auth = document.querySelector(
        ".finora form input[name=password]",
      )?.form;
      if (auth && !root.matches("dialog")) {
        const form = auth.getBoundingClientRect();
        const submit = auth
          .querySelector("button.primary")
          .getBoundingClientRect();
        if (form.width < Math.min(310, innerWidth - 56))
          flags.push("form too narrow " + Math.round(form.width));
        if (innerHeight >= 640 && submit.bottom > innerHeight + 1)
          flags.push("submit below viewport " + Math.round(submit.bottom));
        if (
          name === "login" &&
          innerHeight >= 640 &&
          root.scrollHeight > innerHeight + 2
        )
          flags.push("excess login height " + root.scrollHeight);
        const intro = document.querySelector("aside h1");
        if (
          intro?.offsetHeight &&
          intro.offsetHeight >
            parseFloat(getComputedStyle(intro).lineHeight) * 3 + 2
        )
          flags.push("broken heading");
      }
      if (
        root.matches(".accountDesk") &&
        root.querySelectorAll("nav button[aria-current=page]").length !== 1
      )
        flags.push("active section missing");
      if (
        name === "hybrid-profiles" &&
        innerHeight >= 730 &&
        innerWidth <= 540
      ) {
        const submit = root.querySelector("form button.primary");
        if (
          !submit ||
          submit.getBoundingClientRect().bottom >
            root.querySelector(".hyBody").getBoundingClientRect().bottom
        )
          flags.push("provider button not visible");
      }
      const nav = document.querySelector("header .wrap.top");
      const user = document.querySelector(".profileButton");
      if (nav && user && root === document.documentElement) {
        const u = user.getBoundingClientRect();
        for (const a of nav.children) {
          const r = a.getBoundingClientRect();
          const right = r.right - parseFloat(getComputedStyle(a).paddingRight);
          if (
            r.left < 0 ||
            r.right > innerWidth + 1 ||
            (right > u.left && r.top < u.bottom && r.bottom > u.top)
          )
            flags.push("header collision " + a.textContent);
        }
      }
      for (const el of [
        root,
        ...root.querySelectorAll(
          "main,form,nav,.hyBody,.hyRoot,.hyMain,.studio,.room,.composer,.panel,.workDialog article,.accountDesk aside,.accountDesk header,.welcome,.library,.writer,.box,button,.bodyText,.threadContent,.feed,.entry,.scrollArea",
        ),
      ]) {
        if (
          !el.clientWidth ||
          el.closest("dialog:not([open])") ||
          getComputedStyle(el).visibility === "hidden"
        )
          continue;
        if (
          el.scrollWidth > el.clientWidth + 2 &&
          getComputedStyle(el).textOverflow !== "ellipsis"
        )
          flags.push(
            (el.className || el.tagName) +
              " overflow " +
              (el.scrollWidth - el.clientWidth),
          );
      }
      return flags;
    }, name);
    if (flags.length) reports.push([name, width, ...flags]);
    if (audit && [1524, 961, 360, 844].includes(width))
      await p.screenshot({
        path: folder + "/" + name + "-" + width + ".png",
        animations: "disabled",
      });
    if (await p.locator(".studio.notes").count())
      await p.keyboard.press("Escape");
  }
  await p.setViewportSize(original);
  if (audit) {
    const result = await new AxeBuilder({ page: p })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    for (const issue of result.violations)
      reports.push([
        name,
        "axe",
        issue.id,
        ...issue.nodes.slice(0, 3).map((n) => n.target.join(" ")),
      ]);
  }
}
export async function authLayout(p, name) {
  await p.locator('form input[name="password"]').waitFor();
  await inspect(p, name, true);
  await button(p, "Hiện mật khẩu").click();
  assert.equal(
    await p.locator("input[name=password]").getAttribute("type"),
    "text",
  );
  await button(p, "Ẩn mật khẩu").click();
  assert.equal(
    await p.locator("input[name=password]").getAttribute("type"),
    "password",
  );
}
export async function workspaceLayout(p) {
  await inspect(p, "room", true);
  const visit = (hash) => p.evaluate((h) => (location.hash = h), hash);
  assert.equal(await p.locator("header a").count(), 0);
  // Links saved before the header pages moved still work.
  await visit("server");
  await p.locator(".infraMeter").first().waitFor();
  assert.equal(new URL(p.url()).hash, "#hybrid/infra");
  await p.keyboard.press("Escape");
  await visit("overview");
  await p.locator("dialog[open]").waitFor({ state: "detached" });
  await p.locator(".writer").waitFor();
  assert.equal(new URL(p.url()).hash, "#work");
  await visit("hybrid/accounts/gemini");
  await p.locator(".hyBody input[type=password]").waitFor();
  assert.equal(
    await p.locator(".hyBody form select").first().inputValue(),
    "gemini",
  );
  await p.keyboard.press("Escape");
  await button(p, "Trung tâm Hybrid").click();
  await p.locator(".hyTargets").waitFor();
  for (const [i, tab] of [
    "project",
    "profiles",
    "devices",
    "files",
    "history",
    "share",
    "infra",
  ].entries()) {
    await p.locator(".hyNav button").nth(i).click();
    await inspect(p, "hybrid-" + tab);
  }
  await p.keyboard.press("Escape");
  for (const [label, name] of [
    ["Cây kiến thức", "tree"],
    ["Nguồn & đồng bộ", "sources"],
    ["Nhập hội thoại", "import"],
    ["Chọn AI và quy trình", "flow"],
    ["Xem ngữ cảnh", "context"],
    ["Tìm trong nội dung", "search"],
    ["Đã đồng bộ", "sync"],
  ]) {
    await p
      .getByRole("button", {
        name: label,
        exact: !["flow", "context"].includes(name),
      })
      .first()
      .click();
    await p.locator("dialog[open]").waitFor();
    await inspect(p, name);
    await p.keyboard.press("Escape");
  }
}
export async function accountLayout(p) {
  for (const [tab, name] of [
    ["Kho cá nhân", "notes"],
    ["Nhóm", "team"],
    ["Bảo mật", "security"],
    ["Thành viên", "admin"],
    ["Kho cá nhân", "editor"],
  ]) {
    await p
      .locator("dialog[open] nav")
      .getByRole("button", { name: tab })
      .click();
    if (name === "editor") await button(p, "Tạo ghi chú").click();
    await inspect(p, name);
  }
}
export function layoutResult() {
  for (const r of reports) console.log(...r);
  assert.deepEqual(reports, [], "Check visible layout and accessibility");
  console.log(
    "PASS web layout",
    sizes.length,
    "viewport sizes",
    audit ? "with axe and screenshots" : "",
  );
}
