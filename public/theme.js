// Runs before the first paint, so a dark screen never flashes white.
// A cookie, because the Windows Hub opens on a new port every time.
(() => {
  const choice = document.cookie.match(/(?:^|; )hub-theme=(light|dark)/)?.[1];
  const dark = choice ? choice === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  document.documentElement.dataset.theme = dark ? "dark" : "light";
})();
