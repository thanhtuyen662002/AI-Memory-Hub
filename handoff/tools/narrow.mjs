// The settings at 320 px, light and dark: no small button on a line of its own.
export default async ({ page, shot, theme, size }) => {
  await size(320, 700);
  for (const part of ["accounts", "files", "sync", "import", "look", "security", "members", "server"]) {
    await page.evaluate((p) => (location.hash = "#settings/" + p), part);
    await page.waitForTimeout(500);
    const bad = await page.evaluate(() => [...document.querySelectorAll(".line")].filter((l) => {
      const t = l.querySelector(".lineText"), b = l.querySelector(".lineSide > .iconBtn:only-child");
      return t && b && b.getBoundingClientRect().top >= t.getBoundingClientRect().bottom - 1;
    }).map((l) => l.innerText.split("\n")[0]));
    console.log(part, bad.length ? "own line: " + bad.join(", ") : "ok", await page.evaluate(() => location.hash));
    await shot("narrow-" + part);
  }
};
