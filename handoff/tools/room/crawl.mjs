// Press every control of the room once, each time from a fresh page, and list those that do nothing.
const shop = encodeURIComponent("Website bán hàng");
const all = "button, a[href], [role=button], [role=option], [role=switch], [role=checkbox], [role=radio], [role=tab], [role=menuitem], input:not([type=file])";
export default async ({ open }) => {
  const a = await open();
  await a.go("#work");
  const ids = await a.page.evaluate(() => window.hub.ids);
  await a.context.close();
  const at = (t) => "#work/" + ids[t] + "/" + shop;
  const click = (name) => async (b) => b.button(name).first().click();
  const screens = [
    ["blank", async (b) => { await b.go(at("t1")); await b.page.getByText("Cuộc trò chuyện mới", { exact: true }).click(); }],
    ["t1", (b) => b.go(at("t1"))],
    ["t1 work", async (b) => { await b.go(at("t1")); await b.page.locator(".workSum button").first().click(); }],
    ["t2", (b) => b.go(at("t2"))],
    ["t3", (b) => b.go(at("t3"))],
    ["t4", (b) => b.go(at("t4"))],
    ["t5", (b) => b.go(at("t5"))],
    ["t6", (b) => b.go(at("t6"))],
    ["memory", async (b) => { await b.go(at("t1")); await click("Mở Ghi nhớ")(b); }],
    ["memory add", async (b) => { await b.go(at("t1")); await click("Mở Ghi nhớ")(b); await click("Thêm ghi nhớ")(b); }],
    ["projects", async (b) => { await b.go(at("t1")); await b.page.getByRole("button", { name: /^Dự án:/ }).click(); }],
    ["menu", async (b) => { await b.go(at("t1")); await click("Tùy chọn cuộc trò chuyện")(b); }],
    ["people", async (b) => { await b.go(at("t1")); await b.page.getByRole("button", { name: /^Người nhận/ }).click(); }],
    ["models", async (b) => { await b.go(at("t1")); await b.page.getByRole("button", { name: /^Model:/ }).click(); }],
    ["changes", async (b) => { await b.go(at("t1")); await click("Xem thay đổi")(b); }],
    ["search", async (b) => { await b.go(at("t1")); await b.label("Tìm cuộc trò chuyện").fill("ảnh"); await b.page.waitForTimeout(500); }],
  ];
  const jobs = [], report = [];
  const state = (page) => page.evaluate(() => {
    const text = document.body.innerHTML.replace(/data-(tip|active)="[^"]*"/g, "");
    return [location.hash, window.hub.calls.filter((c) => c.op !== "view").length, text.length, text, document.activeElement?.value || ""].join("|");
  });
  let done = 0, count = 0;
  const work = async () => {
    const b = await open();
    await b.page.addInitScript(() => (localStorage.clear(), sessionStorage.clear()));
    let ready = "";
    while (jobs.length || done < screens.length) {
      const job = jobs.shift();
      if (!job) { await b.page.waitForTimeout(40); continue; }
      const [name, make, i] = job;
      if (ready !== name) { await make(b); await b.page.waitForTimeout(60); }
      // The side bar is the same everywhere, so it is tried once.
      const part = { t1: "body", memory: ".panel", "memory add": ".panel", search: ".rail", "t1 work": ".workSum" }[name] || ({ projects: 1, menu: 1, people: 1, models: 1, changes: 1 }[name] ? ".popover, .menu, .dialog, [role=dialog], [role=menu], [role=listbox]" : "main");
      const els = b.page.locator(part).locator(all).filter({ visible: true });
      if (i === undefined) {
        const n = await els.count();
        for (let k = 0; k < n; k++) jobs.push([name, make, k]);
        count += n; done++; ready = name;
        continue;
      }
      const el = els.nth(i);
      const label = await el.evaluate((e) => (e.getAttribute("aria-label") || e.innerText || e.placeholder || e.className).replace(/\s+/g, " ").slice(0, 50)).catch(() => "gone");
      if (await el.isDisabled().catch(() => true)) { report.push(name + " · off: " + label); ready = name; continue; }
      const before = await state(b.page);
      const failed = await el.click({ timeout: 1500 }).then(() => "", (e) => e.message.split("\n").slice(0, 1) + "");
      await b.page.waitForTimeout(70);
      const after = await state(b.page);
      if (failed) report.push(name + " · CANNOT CLICK: " + label + " " + failed);
      else if (before === after) report.push(name + " · nothing: " + label);
      ready = before === after && !failed ? name : "";
    }
    await b.context.close();
  };
  for (const [name, make] of screens) jobs.push([name, make]);
  await Promise.all(Array.from({ length: 10 }, work));
  console.log(count + " controls\n" + [...new Set(report)].sort().join("\n"));
};
