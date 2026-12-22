// A message with a file fails and is sent again: the file has to go along.
// HUB_OUT=.local/peek node handoff/tools/hub.mjs .local/pictures handoff/tools/again.mjs
let first = true;
export const options = {
  reply: async ({ wait }) => {
    await wait(300);
    if (first) throw Object.assign(Error("Mất kết nối"), { kind: "lost", late: true });
    return { text: "Đã đọc tệp." };
  },
};
export default async ({ page, ai, label, button, shot }) => {
  await page.locator('.composer input[type="file"], form input[type="file"], input[type="file"]').first()
    .setInputFiles({ name: "gia.txt", mimeType: "text/plain", buffer: Buffer.from("Cà phê sữa: 29000 đồng") });
  await label("Tin nhắn").fill("Đọc bảng giá giúp mình");
  await page.keyboard.press("Enter");
  await button("Gửi lại").waitFor({ timeout: 15000 });
  await shot("again-failed");
  const before = ai.calls.length;
  first = false;
  await button("Gửi lại").click();
  await page.getByText("Đã đọc tệp.").first().waitFor({ timeout: 15000 });
  await shot("again-done");
  const seen = ai.calls.slice(before).some((c) => c.prompt.includes("Cà phê sữa: 29000 đồng"));
  console.log(seen ? "ok   the file went along" : "FAILED the AI did not get the file");
};
