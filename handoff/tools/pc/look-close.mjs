// Finds small text, weak colours, nameless buttons and tight targets on a page.
export async function close(p, name) {
  for (const scheme of ["light", "dark"]) {
    await p.emulateMedia({ colorScheme: scheme });
    await p.waitForTimeout(250);
    for (const [w, h] of [[1440, 900], [390, 844]]) {
      await p.setViewportSize({ width: w, height: h });
      await p.waitForTimeout(200);
      const found = await p.evaluate((phone) => {
        const out = [];
        const rgb = (c) => (c.match(/[\d.]+/g) || []).map(Number);
        const lum = ([r, g, b]) => {
          const f = [r, g, b].map((v) => v / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
          return 0.2126 * f[0] + 0.7152 * f[1] + 0.0722 * f[2];
        };
        const behind = (e) => {
          for (; e; e = e.parentElement) {
            const c = rgb(getComputedStyle(e).backgroundColor);
            if (c.length === 3 || c[3] === 1) return c;
          }
          return [255, 255, 255];
        };
        const top = [...document.querySelectorAll("dialog[open]")].at(-1) || document.body;
        const seen = (e) => {
          const r = e.getBoundingClientRect(),
            s = getComputedStyle(e);
          return r.width > 1 && r.height > 1 && s.visibility === "visible" && !e.closest(".sr");
        };
        const label = (e) => (e.className?.baseVal ?? e.className ?? e.tagName) + " «" + (e.innerText || e.value || "").trim().slice(0, 40) + "»";
        for (const e of top.querySelectorAll("*")) {
          if (e.hasAttribute("title")) out.push("title= " + label(e));
          if (!seen(e)) continue;
          const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
          const s = getComputedStyle(e);
          if (own) {
            if (parseFloat(s.fontSize) < 12) out.push("small " + s.fontSize + " " + label(e));
            if (!e.closest(":disabled, [aria-disabled=true]")) {
              const a = lum(rgb(s.color)),
                b = lum(behind(e)),
                ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
              if (ratio < 4.5) out.push("weak " + ratio.toFixed(2) + " " + label(e));
            }
            if (/[0-9a-f]{8}-[0-9a-f]{4}-|\b[0-9a-f]{32,}\b|undefined|\bnull\b|NaN|\[object/.test(e.innerText)) out.push("raw " + label(e));
          }
          if (e.matches("button, a[href], input, textarea, [role=button], [role=switch], [role=option], [tabindex='0']")) {
            const by = e.getAttribute("aria-labelledby")?.split(" ").map((i) => document.getElementById(i)?.textContent).join("");
            const named = e.getAttribute("aria-label") || by || e.innerText?.trim() || (e.labels && [...e.labels].map((l) => l.textContent).join(""));
            if (!named) out.push("no name " + e.outerHTML.slice(0, 120));
            const r = e.getBoundingClientRect();
            if (e.tagName !== "A" && (r.height < (phone ? 32 : 24) || r.width < 24)) out.push("tight " + Math.round(r.width) + "x" + Math.round(r.height) + " " + label(e));
          }
        }
        if (document.documentElement.scrollWidth > innerWidth) out.push("page is wider than the screen");
        return [...new Set(out)];
      }, w < 700);
      if (found.length) console.log(name, scheme, w, "\n   " + found.join("\n   "));
    }
  }
  await p.emulateMedia({ colorScheme: "light" });
  await p.setViewportSize({ width: 1440, height: 900 });
}
