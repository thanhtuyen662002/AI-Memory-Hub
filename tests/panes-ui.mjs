// The panel with the conversations and the one with the memories: width, folding,
// keyboard, small windows, and what is still there after a reload. And a message
// box that grows with its text without taking the room.
import assert from "node:assert/strict";
import { account, stories } from "./room-fixture.mjs";
import { fits, themes } from "./ui.mjs";

const answer = async (c) => ({ text: "Đã xem: " + c.last });
function look(t) {
  const { p, button } = t, area = (s) => p.locator(s).boundingBox(), bar = (side) => p.getByRole("separator", { name: "Chiều rộng thanh " + side });
  const width = async (s) => Math.round((await area(s)).width);
  return {
    area, bar, width,
    // A pane may slide or grow. Only its last place counts.
    is: (s, want) => p.waitForFunction(([s, want]) => {
      const e = document.querySelector(s);
      return e?.checkVisibility() && Math.abs(e.getBoundingClientRect().width - want) <= 1 && !e.getAnimations().length;
    }, [s, want]).catch(async () => assert.equal(await width(s), want, s)),
    gone: (s) => p.locator(s).waitFor({ state: "hidden" }),
    memory: () => button("Mở Ghi nhớ").click(),
    stored: () => p.evaluate(() => localStorage.getItem("hub-panes")),
    drag: async (side, dx) => {
      const b = await bar(side).boundingBox(), x = b.x + b.width / 2;
      await p.mouse.move(x, 400);
      await p.mouse.down();
      await p.mouse.move(x + dx / 2, 420, { steps: 3 });
      await p.mouse.move(x + dx, 420, { steps: 3 });
      await p.mouse.up();
    },
    focused: (s) => p.waitForFunction((s) => document.activeElement?.matches(s), s),
  };
}

async function wide({ world, enter }) {
  const w = await world({ profiles: [account("Mây ☁️")], answer }), t = await enter(w), { p, button, box } = t;
  const { area, bar, width, is, gone, memory, stored, drag, focused } = look(t);
  await t.say("Chào bạn");
  await t.feed("Đã xem: Chào bạn").waitFor();
  assert.equal(await stored(), null, "nothing is written before the owner changes something");
  assert.equal(await p.locator(".panel").isVisible(), false);

  // The message box: compact, grows, stops growing, and shrinks again.
  const idle = (await area(".composer")).height;
  assert(idle <= 112, "an empty message box takes " + idle);
  await box.fill("Dòng\n".repeat(5));
  assert((await area(".composer")).height > idle + 60, "grows with the text");
  await box.fill("Dòng\n".repeat(80));
  assert((await area(".composer")).height < 900 * 0.45, "stops growing");
  assert(await box.evaluate((e) => e.scrollHeight > e.clientHeight));
  await box.fill("");
  await p.waitForFunction((h) => document.querySelector(".composer").getBoundingClientRect().height === h, idle);

  // The mouse: any width within the limits, a double click for the usual one.
  const left = await width(".rail");
  await drag("trái", 80);
  await is(".rail", left + 80);
  await drag("trái", 900);
  await is(".rail", Math.round(1440 * 0.28));
  assert.equal(await p.locator(".divider:focus").count(), 0, "the mouse leaves no focus mark");
  await bar("trái").dblclick();
  await is(".rail", left);
  await memory();
  const right = await width(".panel");
  await drag("phải", -120);
  await is(".panel", right + 120);
  await fits(p, "wide right");
  await themes(p, async (v) => {
    await t.axe("both panels " + v);
    await t.shot("both-" + v);
  });

  // The keyboard: arrows, both ends, and Enter folds.
  await bar("trái").focus();
  await p.keyboard.press("ArrowRight");
  await is(".rail", left + 16);
  assert.equal(await bar("trái").getAttribute("aria-valuenow"), String(left + 16));
  await p.keyboard.press("End");
  await is(".rail", Number(await bar("trái").getAttribute("aria-valuemax")));
  await p.keyboard.press("Home");
  await is(".rail", 200);
  await fits(p, "narrow left");
  await t.shot("narrow");
  await p.keyboard.press("Enter");
  await gone(".rail");
  await focused(".leftToggle");
  await bar("phải").focus();
  await p.keyboard.press("ArrowLeft");
  await is(".panel", right + 136);
  await p.keyboard.press("ArrowRight");
  await is(".panel", right + 120);
  // The focus goes to the button that opens it again, so Enter brings it back.
  await p.keyboard.press("Enter");
  await gone(".panel");
  await focused(".rightToggle");
  await p.keyboard.press("Enter");
  await is(".panel", right + 120);

  // Dragged shut, the conversation takes the whole width. All of it survives a reload.
  await drag("phải", 420 + 120);
  await gone(".panel");
  const whole = () => p.waitForFunction(() => { const r = document.querySelector("main").getBoundingClientRect(); return r.left < 2 && r.right > innerWidth - 2; });
  await whole();
  await t.shot("folded");
  await p.reload();
  await box.waitFor();
  await whole();
  assert.equal(await p.locator(".rail").isVisible(), false);
  await button("Mở thanh bên").click();
  await is(".rail", 200);
  await memory();
  await is(".panel", right + 120);
  await p.reload();
  await is(".rail", 200);
  await is(".panel", right + 120);
  await button("Đóng Ghi nhớ").first().click();
  await gone(".panel");
  await button("Thu gọn thanh bên").first().click();
  await gone(".rail");
  // Only sizes and what is open are kept, never what was written.
  assert.deepEqual(Object.keys(JSON.parse(await stored())).sort(), ["left", "right", "shown", "shut"]);

  // A narrower window keeps the chosen width inside its own limits.
  await button("Mở thanh bên").click();
  await bar("trái").focus();
  await p.keyboard.press("End");
  await t.size(1100, 800);
  await is(".rail", Math.round(1100 * 0.28));
  await fits(p, "1100");
  // Something odd in the storage does not stop the page.
  await p.evaluate(() => localStorage.setItem("hub-panes", '{"left":"x","right":-9,"shut":7}'));
  await t.size(1440, 900);
  await p.reload();
  await is(".rail", left);
}

async function small({ world, enter }) {
  const w = await world({ profiles: [account("Mây ☁️")], answer }), t = await enter(w), { p, button, box } = t;
  const { area, bar, is, gone, memory, focused } = look(t);
  await t.say("Chào bạn");
  await t.feed("Đã xem: Chào bạn").waitFor();
  for (const [width, height] of [[945, 949], [390, 844], [320, 568]]) {
    await t.size(width, height);
    // The side bar closes a moment after the window has become narrow.
    if (width < 700) await gone(".rail");
    await fits(p, String(width));
    const c = await area(".composer");
    assert(c.height <= 112 && c.y + c.height <= height, width + ": message box " + JSON.stringify(c));
  }
  // Between: the memories cover the conversation instead of squeezing it.
  await t.size(945, 949);
  await gone(".panel");
  await memory();
  await is(".panel", 340);
  assert.equal(await bar("phải").count(), 0, "what covers has nothing to drag");
  assert((await area(".composer")).width > 600, "the conversation stays where it is");
  await themes(p, (v) => t.shot("cover-" + v));
  await p.keyboard.press("Escape");
  await gone(".panel");
  await focused(".rightToggle");

  // A phone: both cover, there is nothing to drag, and a wide choice does not stick.
  await t.size(390, 844);
  await gone(".rail");
  await button("Mở thanh bên").click();
  await is(".rail", 304);
  assert.equal(await p.locator(".divider:visible").count(), 0);
  await themes(p, async (v) => {
    await t.axe("phone " + v);
    await t.shot("phone-left-" + v);
  });
  await p.keyboard.press("Escape");
  await gone(".rail");
  await focused(".leftToggle");
  await memory();
  await is(".panel", 340);
  await fits(p, "phone right");
  await t.shot("phone-right");
  // A press beside it closes it too. Going to a conversation as well.
  await p.mouse.click(12, 500);
  await gone(".panel");
  await button("Mở thanh bên").click();
  await p.getByRole("navigation", { name: "Các cuộc trò chuyện" }).getByRole("button", { name: "Chào bạn", exact: true }).click();
  await gone(".rail");
  await box.waitFor();
  await t.size(320, 568);
  await memory();
  await fits(p, "320 right");
  await t.shot("phone-320");
  await p.keyboard.press("Escape");
  // Back on a large screen the left one is open as before.
  await t.size(1440, 900);
  await p.locator(".rail").waitFor();
}

await stories({ wide, small });
