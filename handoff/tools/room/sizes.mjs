const shop = encodeURIComponent("Website bán hàng");
export default async ({ open }) => {
  const a = await open();
  await a.go("#work");
  const ids = await a.page.evaluate(() => window.hub.ids);
  await a.context.close();
  const at = (t) => "#work/" + ids[t] + "/" + shop;
  const one = async (w, h, theme, t, memory) => {
    const b = await open({ viewport: { width: w, height: h }, colorScheme: theme });
    await b.go(at(t));
    if (memory) await b.button("Mở Ghi nhớ").click();
    await b.shot("size-" + w + "-" + t + (theme === "dark" ? "-dark" : ""));
    await b.context.close();
  };
  await Promise.all([one(1920, 1080, "light", "t6", true), one(1024, 768, "dark", "t5", false), one(844, 390, "light", "t2", false), one(1024, 768, "light", "t4", true), one(768, 1024, "dark", "t1", false), one(844, 390, "dark", "t5", false)]);
};
