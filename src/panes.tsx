// Width and visibility of the two side panes. The left one starts open, the
// right one closed. Only what the person changed is stored, never content.
import { useSyncExternalStore, type PointerEvent } from "react";

export type Side = "left" | "right";
type Saved = { left?: number; right?: number; shut?: Side[]; shown?: Side[] };
const key = "hub-panes";
const least = { left: 200, right: 240 };
const clamp = (min: number, value: number, max: number) =>
  Math.max(min, Math.min(max, Math.round(value)));

function load(): Saved {
  try {
    const v = JSON.parse(localStorage.getItem(key) || "{}");
    const size = (n: unknown) =>
      typeof n === "number" && Number.isFinite(n) ? n : undefined;
    return {
      left: size(v?.left),
      right: size(v?.right),
      shut: v?.shut?.includes?.("left") ? ["left"] : [],
      shown: v?.shown?.includes?.("right") ? ["right"] : [],
    };
  } catch {
    return {};
  }
}
let saved = load();
const listeners = new Set<() => void>();
function save(next: Saved) {
  saved = { ...saved, ...next };
  try {
    localStorage.setItem(key, JSON.stringify(saved));
  } catch {} // Storage may be blocked. The sizes still apply until a reload.
  listeners.forEach((f) => f());
}
export const resize = (side: Side, width?: number) => save({ [side]: width });
export const toggle = (side: Side, open: boolean) =>
  save(side === "left" ? { shut: open ? [] : [side] } : { shown: open ? [side] : [] });

function measure() {
  const w = innerWidth,
    small = w <= 1060;
  // On small windows a pane covers the room instead of sitting beside it.
  const over = { left: w <= 780 || (small && innerHeight <= 480), right: small };
  const max = {
    left: clamp(least.left, w * (small ? 0.4 : 0.28), 480),
    right: clamp(least.right, w * (small ? 0.75 : 0.34), 640),
  };
  // Steps of 8 keep a window resize from redrawing the room at every pixel.
  const step = (n: number) => Math.round(n / 8) * 8;
  const usual = {
    left: over.left ? 304 : clamp(232, step(w * 0.17), 288),
    right: over.right ? 340 : clamp(280, step(w * 0.22), 360),
  };
  // Phones have no divider, so a width chosen on a large screen must not stick.
  const pane = (side: Side) => ({
    size: over.left ? usual[side] : clamp(least[side], saved[side] ?? usual[side], max[side]),
    min: least[side],
    max: max[side],
    over: over[side],
    open: !over[side] && (side === "left" ? !saved.shut?.length : !!saved.shown?.length),
  });
  return JSON.stringify({ left: pane("left"), right: pane("right") });
}
export type Pane = { size: number; min: number; max: number; over: boolean; open: boolean };
export function usePanes(): Record<Side, Pane> {
  return JSON.parse(
    useSyncExternalStore((f) => {
      listeners.add(f);
      addEventListener("resize", f);
      return () => {
        listeners.delete(f);
        removeEventListener("resize", f);
      };
    }, measure),
  );
}

export function Divider({ side, pane, close }: { side: Side; pane: Pane; close: () => void }) {
  const name = side === "left" ? "--rail" : "--inspector",
    away = side === "left" ? 1 : -1;
  // Move the pane without redrawing the conversation, then save once at the end.
  function drag(e: PointerEvent<HTMLDivElement>) {
    if (e.button) return;
    e.preventDefault();
    const bar = e.currentTarget,
      room = bar.closest<HTMLElement>(".room")!,
      from = e.clientX;
    let wanted = pane.size;
    bar.setPointerCapture(e.pointerId);
    const move = (m: globalThis.PointerEvent) => {
      wanted = pane.size + (m.clientX - from) * away;
      room.style.setProperty(name, clamp(pane.min, wanted, pane.max) + "px");
      bar.classList.toggle("closing", wanted < pane.min - 60);
    };
    const end = (m: globalThis.PointerEvent) => {
      bar.removeEventListener("pointermove", move);
      bar.removeEventListener("pointerup", end);
      bar.removeEventListener("pointercancel", end);
      bar.classList.remove("closing");
      const drop = m.type === "pointerup" && wanted < pane.min - 60;
      if (drop || m.type !== "pointerup") room.style.setProperty(name, pane.size + "px");
      if (drop) close();
      else if (m.type === "pointerup" && wanted !== pane.size)
        resize(side, clamp(pane.min, wanted, pane.max));
    };
    bar.addEventListener("pointermove", move);
    bar.addEventListener("pointerup", end);
    bar.addEventListener("pointercancel", end);
  }
  return (
    <div
      className={"divider " + side}
      role="separator"
      tabIndex={0}
      aria-orientation="vertical"
      aria-label={side === "left" ? "Chiều rộng thanh trái" : "Chiều rộng thanh phải"}
      aria-valuenow={pane.size}
      aria-valuemin={pane.min}
      aria-valuemax={pane.max}
      data-tip="Kéo để đổi chiều rộng, nhấp đúp để về mặc định"
      onPointerDown={drag}
      onDoubleClick={() => resize(side)}
      onKeyDown={(e) => {
        const to = {
          ArrowLeft: pane.size - 16 * away,
          ArrowRight: pane.size + 16 * away,
          Home: pane.min,
          End: pane.max,
        }[e.key];
        if (to !== undefined) resize(side, clamp(pane.min, to, pane.max));
        else if (e.key === "Enter") close();
        else return;
        e.preventDefault();
      }}
    />
  );
}
