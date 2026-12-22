import { sample } from "./world.mjs";
import { run } from "./view.mjs";
// The buttons of the Windows program that open the website, and where they lead.
await run(sample, async (w, v) => {
  const { pc } = w,
    s = w.engine.scope(w.actor);
  s.save("profiles", [
    { id: "11111111-1111-4111-8111-111111111111", name: "Bơ", agent: "codex", method: "token", state: "login", created: Date.now(), limits: [] },
  ]);
  const { url } = await pc.open();
  const p = await v.page(url),
    opened = [];
  await p.context().route((u) => u.hostname !== "127.0.0.1", (r) => r.fulfill({ contentType: "text/html", body: "web" }));
  const press = async (name) => {
    const popup = p.waitForEvent("popup");
    await p.getByRole("button", { name }).click();
    const tab = await popup;
    await tab.waitForLoadState();
    opened.push(name + " -> " + tab.url());
    await tab.close();
  };
  await press("Mở Finora trên web");
  await p.evaluate(() => (location.hash = "#settings/accounts"));
  await p.getByRole("button", { name: "Thay trên web" }).waitFor();
  await v.all(p, "web-button", { large: [1440], tall: 844 });
  await press("Thay trên web");
  console.log(opened.join("\n"));
});
