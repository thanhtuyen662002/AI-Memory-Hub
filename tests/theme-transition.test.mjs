import test from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import { themes } from "./ui.mjs";

test("N9 · the color sampled on both schemes is the final color", async t => {
  const browser = await chromium.launch({ channel: "msedge" });
  t.after(() => browser.close());
  const page = await browser.newPage({ colorScheme: "dark" });
  await page.setContent(`<style>
    button { color: black; transition: color 180ms linear }
    @media(prefers-color-scheme: dark) {button { color:white }}
  </style><button>Chọn</button>`);
  const color = () => page.evaluate(() => getComputedStyle(document.querySelector("button")).color);
  assert.equal(await color(), "rgb(255, 255, 255)");
  await themes(page, async theme => {
    assert.equal(await color(), theme === "light" ? "rgb(0, 0, 0)" : "rgb(255, 255, 255)");
  });
});
