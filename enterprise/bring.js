// Brings the style and the program of the page, also over a line that loses
// much. The build puts this into the page itself, so there is always something
// to see: what is going on, and a button when it takes long.
(() => {
  const wait = document.getElementById("wait"),
    [text, again] = wait.children,
    { app, css } = document.currentScript.dataset;
  wait.style.colorScheme = document.documentElement.dataset.theme;
  again.onclick = () => location.reload();
  // A usual line is done before anybody could read it.
  setTimeout(() => (text.style.visibility = "visible"), 400);
  const slow = () => {
    text.textContent = "Mạng đang yếu nên trang chưa tải xong. Trang đang tự thử lại.";
    text.style.visibility = again.style.visibility = "visible";
  };
  setTimeout(slow, 8000);
  // Keeps the file in the browser. A transfer that stands still is given up and
  // begun again. Every second try goes without the cookie, because browsers then
  // take another connection, and the first may be the one that hangs.
  async function keep(url) {
    for (let n = 0; ; n++) {
      const stop = new AbortController();
      let timer;
      const moving = () => {
        clearTimeout(timer);
        timer = setTimeout(() => stop.abort(), 6000);
      };
      try {
        moving();
        const r = await fetch(url, { signal: stop.signal, credentials: n % 2 ? "omit" : "same-origin" });
        if (!r.ok) throw Error(r.status);
        for (const body = r.body.getReader(); !(await body.read()).done; ) moving();
        return;
      } catch {
        slow();
        await new Promise((go) => setTimeout(go, Math.min(1000 * (n + 1), 5000)));
      } finally {
        clearTimeout(timer);
      }
    }
  }
  const add = (tag, values) =>
    new Promise((done, fail) => document.head.append(Object.assign(document.createElement(tag), values, { onload: done, onerror: fail })));
  // The style is there before the program draws anything.
  const style = keep(css).then(() => add("link", { rel: "stylesheet", href: css }));
  Promise.all([style, keep(app)])
    .then(() => add("script", { type: "module", src: app }))
    .catch(slow);
})();
