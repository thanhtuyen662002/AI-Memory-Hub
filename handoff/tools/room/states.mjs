const shop = encodeURIComponent("Website bán hàng");
const id = (n) => "00000000-0000-4000-8000-" + String(n).padStart(12, "0");
export default async ({ open }) => {
  const a = await open();
  await a.go("#work");
  await a.page.evaluate(() => 0);
  const ids = await a.page.evaluate(() => window.hub.ids);
  const at = (t) => "#work/" + ids[t] + "/" + shop;
  const jobs = [];
  for (const [theme, size] of [["light", [1440, 900]], ["dark", [1440, 900]]])
    jobs.push((async () => {
      const b = await open({ colorScheme: theme, viewport: { width: size[0], height: size[1] } });
      const tag = theme === "dark" ? "-dark" : "";
      for (const t of ["t1", "t2", "t4", "t5", "t6"]) {
        await b.go(at(t));
        await b.shot(t + tag);
      }
      await b.go("#work//" + shop);
      await b.page.evaluate(() => 0);
      await b.context.close();
    })());
  await Promise.all(jobs);
};
