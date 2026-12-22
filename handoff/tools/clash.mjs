// Class names that start a selector in more than one style file. Run from the repository root.
import { readFileSync, existsSync } from "node:fs";
const files = ["src/theme.css", "src/ui.css", "src/room.css", "src/settings.css", "src/local.css", "enterprise/auth.css", "enterprise/fonts.css"].filter(existsSync);
const at = new Map();
for (const f of files) {
  let css = readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  while (/\([^()]*\)/.test(css)) css = css.replace(/\([^()]*\)/g, "");
  for (const m of css.matchAll(/(?:^|[{}])\s*([^{}@]+)\{/g))
    for (const sel of m[1].split(",")) {
      const c = sel.trim().match(/^\.([\w-]+)/)?.[1];
      if (c) at.set(c, (at.get(c) || new Set()).add(f));
    }
}
console.log([...at].filter(([, s]) => s.size > 1).map(([c, s]) => c + ": " + [...s].join(", ")).join("\n") || "no clash");
