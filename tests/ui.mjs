// Small helpers for the screen tests. The Hub draws its own controls, so
// choosing from a list means opening it first.
import assert from "node:assert/strict";

const starts = (text) =>
  text instanceof RegExp ? text : new RegExp("^" + text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "(?![\\p{L}\\p{N}])", "u");

// A list shows its choice in its name: "Model gpt-6.3-astra" or "Dự án: Website bán hàng".
export async function choose(where, label, value) {
  const page = where.page?.() ?? where, name = starts(label);
  await where.getByRole("combobox", { name }).or(where.getByRole("button", { name })).first().click();
  const open = page.locator(".popover").last();
  let item = open.getByRole("option", { name: starts(value) });
  for (const role of ["menuitem", "menuitemcheckbox", "checkbox", "radio", "button"]) item = item.or(open.getByRole(role, { name: starts(value) }));
  await item.first().click();
}

// Nothing may be wider than the window.
export async function fits(page, what = "") {
  const wide = await page.evaluate(() => {
    const max = document.documentElement.clientWidth;
    if (document.documentElement.scrollWidth <= max + 1) return "";
    const e = [...document.querySelectorAll("body *")].find((x) => x.getBoundingClientRect().right > max + 1 && x.checkVisibility());
    return e ? e.tagName + "." + e.className : "page";
  });
  assert.equal(wide, "", "wider than the window " + what);
}

// Let the media query and its change listener run. A canceled transition
// can be replaced by another one, so check again before sampling.
export async function settledColors(page) {
  await page.evaluate(async () => {
    const frame = () => new Promise(resolve => requestAnimationFrame(resolve));
    await frame();
    for (;;) {
      await frame();
      const active = document.getAnimations().filter(a =>
        a instanceof CSSTransition && a.playState === "running");
      if (!active.length) return;
      await Promise.allSettled(active.map(a => a.finished));
    }
  });
}

// The same screen in both themes. Without a stored choice the page follows the device.
export async function themes(page, look) {
  for (const colorScheme of ["light", "dark"]) {
    await page.emulateMedia({ colorScheme });
    await settledColors(page);
    await look(colorScheme);
  }
  await page.emulateMedia({ colorScheme: null });
}
