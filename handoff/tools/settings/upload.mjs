// An upload that meets a change on the VPS and a running edit, and what stays out.
import { digest } from "../../../server/files.mjs";
export default async ({ page, d, shot, size, theme, button }) => {
  const e = d.engine, handle = e.handle.bind(e);
  let scope, sent = [];
  e.handle = (actor, a) => { if (a.op === "info" && !a.rosterOnly) scope = e.scope(actor); if (a.op === "upload") sent.push(a.files.length + "/" + (a.withheld?.length ?? "-")); return handle(actor, a); };
  await page.evaluate(() => (location.hash = "#work"));
  await button("Dự án: Cá nhân").click();
  await page.getByText("Website bán hàng", { exact: true }).click();
  await page.evaluate(() => (location.hash = "#settings/files"));
  await button("package.json").waitFor();
  const key = "work-" + digest("Website bán hàng");
  const chooser = page.waitForEvent("filechooser");
  await button("Tải lên").click();
  await page.getByRole("menuitem", { name: "Chọn cả thư mục" }).click();
  await (await chooser).setFiles(".local/samples/upload/cua-hang");
  const go = page.getByRole("button", { name: /^Tải lên \d/ });
  await go.waitFor();
  // Another PC writes meanwhile.
  scope.save(key, [...scope.load(key, []), { path: "src/new.mjs", text: "export {};\n" }]);
  await go.click();
  await page.getByText("Tệp trên VPS vừa thay đổi").waitFor();
  await shot("upload-changed");
  // An edit runs.
  e.jobs.set("x", { id: "x", status: "running", actor: scope.actor, locks: true, project: key });
  await go.click();
  await page.getByText("Dự án đang được sửa trên VPS").waitFor();
  await shot("upload-busy");
  e.jobs.delete("x");
  await go.click();
  await page.getByText("Đã tải lên 2 tệp").waitFor();
  await button("Xong").click();
  await page.waitForTimeout(500);
  console.log("sent", sent.join(" "), "stored", scope.load(key, []).map((f) => f.path).join(" "));
  await page.locator(".setPage").evaluate((x) => x.scrollTo(0, 9999));
  await shot("upload-withheld");
  console.log((await page.getByText(/^AI không thấy/).allTextContents()).join());
};
