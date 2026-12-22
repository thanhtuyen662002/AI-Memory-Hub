// The box that renames an account, while the same account gets another name on another machine.
export default async ({ page, d, shot, theme, size, button, label }) => {
  const e = d.engine, handle = e.handle.bind(e), sent = [];
  let who, late = 0;
  e.handle = async (actor, a) => {
    who = actor;
    if (a.op === "account" && a.actionType === "rename") sent.push(a.previous + " > " + a.name);
    const v = await handle(actor, a);
    // The page has not heard of the new name yet when it saves.
    if (a.op === "info" && !a.rosterOnly && late) await new Promise((ok) => setTimeout(ok, late));
    return v;
  };
  const names = async () => (await handle(who, { op: "info", rosterOnly: true })).profiles.map((p) => p.name).join(", ");
  const mochi = d.profiles.find((p) => p.name === "Mochi").id;
  const elsewhere = (previous, name) => handle(who, { op: "account", actionType: "rename", id: mochi, previous, name });
  await page.evaluate(() => (location.hash = "#settings/accounts"));
  const open = async (name) => {
    await button("Tùy chọn cho " + name).click();
    await page.getByRole("menuitem", { name: "Đổi tên" }).click();
    await label("Tên gọi").waitFor();
  };
  const box = page.getByRole("dialog", { name: "Đổi tên tài khoản" });
  const said = async () => (await box.locator(".notice, .fieldError").allInnerTexts()).join(" | ") || "nothing";
  // The page hears of the other name within a few seconds.
  const heard = () => box.locator(".notice").waitFor().catch(() => {});
  const saved = async (step) => {
    const ok = await box.waitFor({ state: "detached", timeout: 5000 }).then(() => true, () => false);
    console.log(step, ok ? "saved" : "NOT SAVED, " + (await said()), "| now", await names());
    return ok;
  };

  // Renamed elsewhere while something else is typed here.
  await open("Mochi");
  await label("Tên gọi").fill("Mận");
  await elsewhere("Mochi", "Cam");
  await heard();
  console.log("typed:", await label("Tên gọi").inputValue(), "| told:", await said());
  await shot("rename-told");
  await theme("dark");
  await size(320, 640);
  await shot("rename-told-320-dark");
  await theme("light");
  await size(1440, 900);
  await button("Lưu tên").click();
  if (!(await saved("1. renamed elsewhere:"))) await button("Đóng").last().click();

  // The other name arrives between the last look and the press.
  const now = async () => (await names()).split(", ")[2];
  let at = await now();
  await page.getByRole("button", { name: "Tùy chọn cho " + at, exact: true }).waitFor();
  await open(at);
  await label("Tên gọi").fill("Dâu");
  late = 1500;
  await elsewhere(at, "Nho");
  await button("Lưu tên").click();
  await page.waitForTimeout(4000);
  console.log("typed:", await label("Tên gọi").inputValue(), "| told:", await said());
  await shot("rename-late");
  late = 0;
  await button("Lưu tên").click();
  if (!(await saved("2. renamed at the same moment:"))) await button("Đóng").last().click();

  // Nothing typed, or the first name typed again.
  at = await now();
  await page.getByRole("button", { name: "Tùy chọn cho " + at, exact: true }).waitFor();
  await open(at);
  await elsewhere(at, "Ổi");
  await heard();
  console.log("untouched box shows:", await label("Tên gọi").inputValue());
  await label("Tên gọi").fill(at);
  await button("Lưu tên").click();
  await saved("3. the first name again:");
  console.log("sent:", sent.join(", "));
};
