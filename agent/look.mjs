// The look of the small pages that a PC serves by itself. The values are those
// of src/theme.css, which is not in the Windows package. A test compares them.
export const light = `
  --bg: #f5f5f8;
  --surface: #ffffff;
  --raised: #ffffff;
  --hover: #ebebf1;
  --line: #e3e3ea;
  --control: #a5a5b5;
  --text: #1a1a23;
  --muted: #565668;
  --faint: #67677e;
  --accent: #5b45d6;
  --accent-hover: #4a35bd;
  --on-accent: #ffffff;
  --soft: #eeebfd;
  --link: #4c36c2;
  --ring: #7a66ea;
  --good-soft: #e2f4ea;
  --warn-soft: #fcf0da;
  --bad-soft: #fdebe9;
  --info-soft: #e6effb;
  --shadow-2: 0 6px 18px #1a1a231a, 0 1px 3px #1a1a2312;
  --radius: 10px;
  --radius-l: 14px;
  --radius-xl: 18px;`;
export const dark = `
  --bg: #101014;
  --surface: #17171c;
  --raised: #1f1f26;
  --hover: #26262f;
  --line: #2b2b35;
  --control: #565667;
  --text: #ececf1;
  --muted: #b0b0bf;
  --faint: #9292a4;
  --accent: #6f58ea;
  --accent-hover: #634bdf;
  --soft: #29244a;
  --link: #b3a5ff;
  --ring: #8f7dff;
  --good-soft: #14301f;
  --warn-soft: #33260f;
  --bad-soft: #3a1a17;
  --info-soft: #14253f;
  --shadow-2: 0 8px 24px #00000066, 0 0 0 1px #ffffff08;`;
const css = `
:root { color-scheme: light; ${light}
  --h: 36px;
}
:root[data-theme="dark"] { color-scheme: dark; ${dark}
}
@media (prefers-color-scheme: dark) {
  :root:not([data-theme]) { color-scheme: dark; ${dark}
  }
}
@media (pointer: coarse), (max-width: 780px) {
  :root { --h: 42px; }
}
* { box-sizing: border-box; }
[hidden] { display: none !important; }
html {
  font: 14px/1.5 system-ui, "Segoe UI", sans-serif;
  background: var(--bg);
  color: var(--text);
}
body {
  display: grid;
  place-items: safe center;
  min-width: 300px;
  min-height: 100dvh;
  margin: 0;
  padding: 24px 16px;
}
main {
  display: grid;
  gap: 16px;
  width: min(404px, 100%);
  padding: 26px 28px 28px;
  border: 1px solid var(--line);
  border-radius: var(--radius-xl);
  background: var(--surface);
  box-shadow: var(--shadow-2);
  overflow-wrap: anywhere;
}
main > *, form > *, label > * { min-width: 0; }
.brand {
  display: flex;
  align-items: center;
  gap: 9px;
  color: var(--text);
  font-size: 15px;
  font-weight: 600;
  letter-spacing: -0.2px;
}
.brand svg { flex: none; }
h1 {
  margin: 0;
  font-size: 21px;
  font-weight: 640;
  line-height: 1.3;
  letter-spacing: -0.4px;
}
p { margin: 0; color: var(--muted); }
p:empty { display: none; }
b { color: var(--text); font-weight: 600; }
small { display: block; color: var(--muted); font-size: 12.5px; line-height: 1.45; }
form, .field { display: grid; gap: 14px; margin: 0; }
.field { gap: 6px; }
label { font-size: 13px; font-weight: 550; }
button, input { margin: 0; font: inherit; color: inherit; }
input {
  appearance: none;
  width: 100%;
  min-height: var(--h);
  padding: 7px 12px;
  border: 1px solid var(--control);
  border-radius: var(--radius);
  background: var(--surface);
  font: 14px/1.5 system-ui, "Segoe UI", sans-serif;
}
input::placeholder { color: var(--faint); opacity: 1; }
input:hover:not(:disabled) { border-color: var(--faint); }
button {
  min-height: var(--h);
  padding: 6px 14px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--raised);
  font-weight: 550;
  cursor: pointer;
}
button:hover:not(:disabled) { background: var(--hover); }
button.primary { border-color: transparent; background: var(--accent); color: var(--on-accent); }
button.primary:hover:not(:disabled) { background: var(--accent-hover); }
button.quiet { border-color: transparent; background: none; color: var(--link); }
button.quiet:hover:not(:disabled) { background: var(--soft); }
button:disabled, input:disabled { opacity: 0.5; cursor: default; }
:focus-visible { outline: 2px solid var(--ring); outline-offset: 2px; }
.notice {
  padding: 10px 13px;
  border-radius: var(--radius);
  background: var(--info-soft);
  color: var(--text);
}
.notice.good { background: var(--good-soft); }
.notice.warn { background: var(--warn-soft); }
.notice.bad { background: var(--bad-soft); }
@media (pointer: coarse) {
  input { font-size: 16px; }
}
`;
// The same drawing as public/hub.svg. A test compares them.
const brand = `
    <p class="brand"><svg width="24" height="24" viewBox="0 0 64 64" aria-hidden="true"><defs><linearGradient id="h4-tile" gradientUnits="userSpaceOnUse" x1="14" y1="2" x2="51" y2="64"><stop stop-color="#6545e9"/><stop offset="1" stop-color="#301385"/></linearGradient><linearGradient id="h4-ice" gradientUnits="userSpaceOnUse" x1="10" y1="30" x2="37" y2="13"><stop stop-color="#29b8e8"/><stop offset="1" stop-color="#97fff1"/></linearGradient><linearGradient id="h4-iris" gradientUnits="userSpaceOnUse" x1="10" y1="30" x2="37" y2="13"><stop stop-color="#9760ff"/><stop offset="1" stop-color="#f5bdff"/></linearGradient><linearGradient id="h4-pearl" gradientUnits="userSpaceOnUse" x1="10" y1="30" x2="37" y2="13"><stop stop-color="#aba8ff"/><stop offset="1" stop-color="#ffffff"/></linearGradient></defs><rect width="64" height="64" rx="16" fill="url(#h4-tile)"/><path fill="url(#h4-ice)" d="M10 30C10 18 19 8.5 31 8.5C37 8.5 41 12.5 41 18C41 24 36 28 30 27Q18 24 10 30Z"/><path transform="rotate(120 32 32)" fill="url(#h4-iris)" d="M10 30C10 18 19 8.5 31 8.5C37 8.5 41 12.5 41 18C41 24 36 28 30 27Q18 24 10 30Z"/><path transform="rotate(240 32 32)" fill="url(#h4-pearl)" d="M10 30C10 18 19 8.5 31 8.5C37 8.5 41 12.5 41 18C41 24 36 28 30 27Q18 24 10 30Z"/></svg>Memory Hub</p>`;
// Without a choice made in the Hub the page follows the device.
export function dress(html, cookie = "") {
  const theme = cookie.match(/(?:^|; )hub-theme=(light|dark)/)?.[1];
  return html
    .replace("<html", theme ? '<html data-theme="' + theme + '"' : "<html")
    .replace(/<style[^>]*>/, (tag) => tag + css)
    .replace("<main>", "<main>" + brand);
}
