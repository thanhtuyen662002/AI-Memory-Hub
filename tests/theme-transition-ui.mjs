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

test("R19/R20 · matchMedia, replacement, restore on failure and a deadline", async t => {
  const { settledColors } = await import("./ui.mjs");
  const browser = await chromium.launch({ channel: "msedge" });
  t.after(() => browser.close());
  const page = await browser.newPage({ colorScheme:"light" });
  await page.emulateMedia({colorScheme:null});
  const initial = await page.evaluate(() => matchMedia("(prefers-color-scheme:dark)").matches);
  await page.setContent(`<style>button {color:black;transition:color 150ms}
    [data-theme=dark] button {color:white}</style><button>Chọn</button>
    <script>
    const mq=matchMedia("(prefers-color-scheme:dark)");
    const paint=()=>document.documentElement.dataset.theme=mq.matches?"dark":"light";
    mq.addEventListener("change",paint);
    paint();
    </script>`);
  await assert.rejects(themes(page,async scheme => {
    if (scheme==="dark") {
      assert.equal(await page.locator("button").evaluate(b=>getComputedStyle(b).color),"rgb(255, 255, 255)");
      throw Error("stop");
    }
  }),/stop/);
  assert.equal(await page.locator("button").evaluate(b=>getComputedStyle(b).color),initial?"rgb(255, 255, 255)":"rgb(0, 0, 0)");
  await page.evaluate(()=>{
    const b=document.querySelector("button");
    b.ontransitionstart=()=>{b.ontransitionstart=null;b.style.color="blue"};
    b.style.color="red";
  });
  await settledColors(page);
  assert.equal(await page.locator("button").evaluate(b=>getComputedStyle(b).color),"rgb(0, 0, 255)");
  await page.evaluate(()=>{
    const b=document.querySelector("button");
    b.style.transitionDuration="1s"; b.style.color="black";
  });
  await assert.rejects(settledColors(page,100),/Timeout|chuyển màu/);
});
