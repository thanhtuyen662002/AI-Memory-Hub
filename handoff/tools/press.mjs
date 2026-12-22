// Press every control of the settings once and list those that do nothing.
// PARTS=accounts,files HUB_OUT=.local/peek node handoff/tools/hub.mjs .local/pictures handoff/tools/press.mjs
const all = "button, a[href], [role=option], [role=switch], [role=checkbox], [role=radio], [role=tab], [role=menuitem], input:not([type=file]), textarea";
const parts = (process.env.PARTS || "accounts,files,sync,import,look,security,members,server").split(",");
const danger = /^(Ẩn|Xóa|Tùy chọn cho Website|Gỡ|Ngắt|Đăng xuất|Thu hồi|Hủy|Tắt)/;
export default async ({ page, shot, errors, popups, choose }) => {
  await page.evaluate(() => {
    window.did = 0;
    const was = window.fetch;
    window.fetch = (...a) => { try { const v = JSON.parse(a[1].body), op = v.data?.op === "hybrid" ? v.data.action : v.data?.op || v.op; if (!["view", "state", "sessions"].includes(op)) window.did++; } catch {} return was(...a); };
    HTMLInputElement.prototype.showPicker = function () { window.did++; };
    const click = HTMLInputElement.prototype.click;
    HTMLInputElement.prototype.click = function () { if (this.type === "file") window.did++; else click.call(this); };
    const a = HTMLAnchorElement.prototype.click;
    HTMLAnchorElement.prototype.click = function () { window.did++; if (!this.download) a.call(this); };
    window.open = () => (window.did++, null);
  });
  const sign = () => page.evaluate(() => {
    const a = document.activeElement;
    return [location.hash, window.did, document.querySelectorAll("dialog[open], .popover, .toast").length, document.querySelector(".toast")?.innerText,
      document.body.innerHTML.replace(/data-(tip|active)="[^"]*"/g, "").replace(/\d+ (giây|phút) trước/g, ""), a?.tagName === "INPUT" || a?.tagName === "TEXTAREA" ? "typing" : ""].join("|");
  });
  const name = (el) => el.evaluate((e) => (e.getAttribute("aria-label") || e.innerText || e.labels?.[0]?.innerText || e.placeholder || e.className).replace(/\s+/g, " ").trim().slice(0, 60)).catch(() => "gone");
  const report = [], seen = new Set();
  let count = 0;
  const open = async (part) => {
    for (let i = 0; i < 4 && (await page.locator("dialog[open]").count()) > 1; i++) { await page.keyboard.press("Escape"); await page.waitForTimeout(120); }
    for (let i = 0; i < 2 && (await page.locator(".popover:visible").count()); i++) { await page.keyboard.press("Escape"); await page.waitForTimeout(60); }
    if ((await page.evaluate(() => location.hash)) !== "#settings/" + part) await page.evaluate((p) => (location.hash = "#settings/" + p), part);
    await page.locator(".setPage").waitFor();
    await page.waitForTimeout(120);
    // Choosing another project was a try. The next one starts from the same place.
    const project = page.locator(".setPage").getByRole("combobox").first();
    if (part === "files" && !(await project.innerText()).includes("Website bán hàng")) { await project.click({ timeout: 1500 }); await page.getByRole("option", { name: /^Website bán hàng/ }).click({ timeout: 1500 }); await page.waitForTimeout(500); }
  };
  const press = async (where, el) => {
    const label = await name(el);
    if (await el.isDisabled().catch(() => true)) { report.push(where + " · off: " + label); return false; }
    count++;
    const before = (await sign()) + popups.length, wrong = errors.length;
    const failed = await el.click({ timeout: 1500 }).then(() => "", (e) => e.message.split("\n")[0].slice(0, 90));
    await page.waitForTimeout(260);
    const after = (await sign()) + popups.length;
    if (errors.length > wrong) report.push(where + " · ERROR after " + label + ": " + errors.at(-1).slice(0, 160));
    if (failed) report.push(where + " · CANNOT CLICK: " + label + " · " + failed);
    else if (before === after) report.push(where + " · nothing: " + label);
    return label;
  };
  for (const part of parts) {
    await open(part);
    await page.waitForTimeout(900);
    const list = () => page.locator(".setPage").locator(all).filter({ visible: true });
    const names = [];
    for (const el of await list().all()) names.push(await name(el));
    console.log(part + ": " + names.length + " controls");
    // Those that take something away come last.
    for (const i of [...names.keys()].sort((a, b) => danger.test(names[a]) - danger.test(names[b]))) {
      const id = part + "|" + names[i];
      if (seen.has(id) && names[i].length > 2 && names.filter((n) => n === names[i]).length > 2) continue;
      seen.add(id);
      await open(part);
      const same = names.slice(0, i).filter((n) => n === names[i]).length;
      const now = [];
      for (const el of await list().all()) now.push(await name(el));
      const at = now.map((n, k) => [n, k]).filter(([n]) => n === names[i])[same]?.[1];
      if (at === undefined) { report.push(part + " · gone now: " + names[i]); continue; }
      const label = await press(part, list().nth(at));
      if (!label) continue;
      // What opened, one level deeper.
      const layer = page.locator(".popover:visible, dialog[open] ~ dialog[open], dialog[open]:not(.settings)").last();
      if (!(await layer.count())) continue;
      const inner = [];
      for (const el of await layer.locator(all).filter({ visible: true }).all()) inner.push(await name(el));
      const key = part + ">" + inner.join();
      if (seen.has(key)) continue;
      seen.add(key);
      console.log("  " + label + " → " + inner.join(" | ").slice(0, 400));
      for (const [k, n] of [...inner.entries()].sort((a, b) => danger.test(a[1]) - danger.test(b[1]))) {
        if (k > 13) { report.push(part + " > " + label + " · not tried: " + (inner.length - 14) + " more"); break; }
        if (!(await layer.count()) || !(await layer.locator(all).filter({ visible: true }).nth(k).count())) {
          await open(part);
          const again = [];
          for (const el of await list().all()) again.push(await name(el));
          const back = again.indexOf(names[i]);
          if (back < 0) break;
          await list().nth(back).click({ timeout: 1500 }).catch(() => {});
          await page.waitForTimeout(200);
        }
        const el = layer.locator(all).filter({ visible: true }).nth(k);
        if (!(await el.count()) || (await name(el)) !== n) continue;
        await press(part + " > " + label, el);
      }
    }
  }
  console.log(count + " pressed\n" + [...new Set(report)].join("\n"));
};
