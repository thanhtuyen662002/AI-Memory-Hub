const shop = encodeURIComponent("Website bán hàng");
export default async ({ open }) => {
  const a = await open();
  await a.go("#work");
  const ids = await a.page.evaluate(() => window.hub.ids);
  await a.context.close();
  await Promise.all([[844, 390, "dark"], [568, 320, "light"], [390, 700, "light"]].map(async ([w, h, theme]) => {
    const b = await open({ viewport: { width: w, height: h }, colorScheme: theme });
    await b.go("#work/" + ids.t5 + "/" + shop);
    await b.shot("low-" + w);
    console.log(w, h, await b.page.evaluate(() => { const c = document.querySelector(".composer").getBoundingClientRect(); return [Math.round(c.top), Math.round(c.bottom), innerHeight, Math.round(document.querySelector(".approveBody").getBoundingClientRect().height)]; }));
  }));
};
