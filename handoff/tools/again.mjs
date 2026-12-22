// A message with a file fails and is sent again: the file has to go along. Then
// it is opened by its name and saved, byte for byte what was sent.
// HUB_OUT=.local/peek node handoff/tools/hub.mjs .local/pictures handoff/tools/again.mjs
import { readFileSync } from "node:fs";
let first = true;
export const options = {
  reply: async ({ wait }) => {
    await wait(300);
    if (first) throw Object.assign(Error("Mất kết nối"), { kind: "lost", late: true });
    return { text: "Đã đọc tệp." };
  },
};
export default async ({ page, ai, label, button, shot, theme, size }) => {
  const check = (ok, text) => console.log((ok ? "ok   " : "FAILED ") + text);
  const attach = async (name, text) => {
    await page.locator('.composer input[type="file"]').setInputFiles({ name, mimeType: "text/csv", buffer: Buffer.from(text) });
    await page.locator(".chip", { hasText: name }).waitFor();
  };
  // The way Excel writes it: with a mark in front and Windows line ends.
  const excel = "\uFEFFMón,Giá\r\nCà phê sữa,29000\r\nTrà đào,35000\r\n", plain = "Món,Giá\nBánh mì,15000";
  await attach("gia.csv", excel);
  await label("Tin nhắn").fill("Đọc bảng giá giúp mình");
  await page.keyboard.press("Enter");
  await button("Gửi lại").waitFor({ timeout: 15000 });
  await shot("again-failed");
  const before = ai.calls.length;
  first = false;
  await button("Gửi lại").click();
  await page.getByText("Đã đọc tệp.").first().waitFor({ timeout: 15000 });
  await shot("again-done");
  check(ai.calls.slice(before).some((c) => c.prompt.includes("Cà phê sữa,29000")), "the file went along");

  await button("Gửi").waitFor();
  await attach("banh.csv", plain);
  await label("Tin nhắn").fill("Đọc thêm bảng này");
  await page.keyboard.press("Enter");
  await page.getByText("Đã đọc tệp.").nth(1).waitFor({ timeout: 15000 });
  for (const [name, text] of [["gia.csv", excel], ["banh.csv", plain]]) {
    await button(name).last().click();
    const box = page.getByRole("dialog"), body = box.locator(".fileText");
    await body.waitFor();
    check((await body.textContent()).replace("\uFEFF", "").trim() === text.replace("\uFEFF", "").trim(), name + " shows its own text");
    if (name === "gia.csv") {
      await shot("again-file");
      await theme("dark");
      await size(390, 844);
      await shot("again-file-phone-dark");
      await theme("light");
      await size(1440, 900);
    }
    const [file] = await Promise.all([page.waitForEvent("download"), box.getByRole("button", { name: "Tải xuống" }).click()]);
    const got = readFileSync(await file.path());
    check(file.suggestedFilename() === name && got.equals(Buffer.from(text)), name + " is saved byte for byte (" + got.length + " of " + Buffer.byteLength(text) + ")");
    await page.keyboard.press("Escape");
  }
};
