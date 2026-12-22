// Light, dark, or whatever the device uses. Only this choice is stored.
import { useSyncExternalStore } from "react";

export type Theme = "system" | "light" | "dark";
const device = matchMedia("(prefers-color-scheme: dark)");
const listeners = new Set<() => void>();
const load = () => (document.cookie.match(/(?:^|; )hub-theme=(light|dark)/)?.[1] || "system") as Theme;
let choice = load();
function paint() {
  const dark = choice === "dark" || (choice === "system" && device.matches);
  document.documentElement.dataset.theme = dark ? "dark" : "light";
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute("content", dark ? "#101014" : "#f5f5f8");
  listeners.forEach((f) => f());
}
device.addEventListener("change", paint);
// Another tab may have changed it. A cookie tells nobody, so look again.
addEventListener("focus", () => {
  const now = load();
  if (now === choice) return;
  choice = now;
  paint();
});
paint();
export function setTheme(next: Theme) {
  choice = next;
  document.cookie =
    "hub-theme=" + (next === "system" ? "; Max-Age=0" : next + "; Max-Age=31536000") + "; Path=/; SameSite=Lax";
  paint();
}
const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => void listeners.delete(f);
};
export function useTheme() {
  return {
    theme: useSyncExternalStore(subscribe, () => choice),
    dark: useSyncExternalStore(subscribe, () => document.documentElement.dataset.theme === "dark"),
  };
}
