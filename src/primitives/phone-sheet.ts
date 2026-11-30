/**
 * Phone presentation of Dialog / AlertDialog / Sheet content (0.11.0-rc.4, R3 TASK-2026-03241).
 *
 * The LOOK is pure CSS (styles/src/sf-components.css, `@media not all and (min-width: 768px)`): below 768 px a dialog is a
 * bottom sheet — full width, anchored to the bottom, rounded top corners, a drag handle drawn by `::before`, safe-area
 * padding, its own vertical scroll and a height capped to the visible viewport. Desktop markup and styles are untouched,
 * and server-rendered HTML is already right (no JS needed to lay it out).
 *
 * This module adds the BEHAVIOUR that CSS cannot do:
 *  - the virtual keyboard: while a phone sheet is open, `visualViewport` resize/scroll set two custom properties on
 *    <html> — `--sf-vvh` (the visible height) and `--sf-kb` (how much of the layout viewport the keyboard covers) — which
 *    the CSS uses to lift the sheet above the keyboard and cap its height; a focused field is scrolled into view.
 *    One listener pair for the page, however many sheets are open; removed after the last closes.
 *  - drag to dismiss from the handle zone (the top 28 px): the sheet follows the finger; released past 80 px (or a
 *    fast flick) it closes through Escape — so a `dismissible={false}` dialog (which ignores Escape) never closes by drag.
 * Focus trap, Escape, outside click and focus return stay Radix's / focus-return.ts's.
 */
import * as React from "react";
import { PHONE_QUERY, matchesMedia } from "../lib/breakpoints";

/** How dialog content is presented below 768 px. "sheet" (default): bottom sheet. "fullscreen": the whole screen.
 *  "dialog": the centred dialog of earlier versions (opt-out). */
export type PhonePresentation = "sheet" | "fullscreen" | "dialog";

/* ---- visual viewport → CSS custom properties ---------------------------------------------------------------------- */

let vvUsers = 0;
let vvCleanup: (() => void) | null = null;

function applyViewport() {
  const vv = window.visualViewport;
  const root = document.documentElement;
  if (!vv) return;
  const kb = Math.max(0, Math.round(window.innerHeight - vv.height - vv.offsetTop));
  root.style.setProperty("--sf-vvh", `${Math.round(vv.height)}px`);
  root.style.setProperty("--sf-kb", `${kb}px`);
}

/** Start tracking the visual viewport (refcounted). Returns the release function. No-op without `visualViewport`. */
export function trackVisualViewport(): () => void {
  if (typeof window === "undefined" || !window.visualViewport) return () => {};
  vvUsers++;
  if (vvUsers === 1) {
    const vv = window.visualViewport;
    applyViewport();
    vv.addEventListener("resize", applyViewport);
    vv.addEventListener("scroll", applyViewport);
    vvCleanup = () => {
      vv.removeEventListener("resize", applyViewport);
      vv.removeEventListener("scroll", applyViewport);
      document.documentElement.style.removeProperty("--sf-vvh");
      document.documentElement.style.removeProperty("--sf-kb");
    };
  }
  let released = false;
  return () => {
    if (released) return;
    released = true;
    vvUsers--;
    if (vvUsers === 0) { vvCleanup?.(); vvCleanup = null; }
  };
}

/* ---- the hook ------------------------------------------------------------------------------------------------------ */

const HANDLE_ZONE = 28;
const DISMISS_DISTANCE = 80;
const DISMISS_VELOCITY = 0.6; // px per ms

export interface PhoneSheetOptions {
  presentation: PhonePresentation;
  /** Drag-to-dismiss (default true for "sheet"). False for AlertDialog and non-dismissible dialogs. */
  draggable?: boolean;
}

type PointerHandlers = Pick<React.HTMLAttributes<HTMLElement>, "onPointerDown" | "onPointerMove" | "onPointerUp" | "onPointerCancel" | "onFocus">;

/** Handlers for the content element; merges with the caller's own handlers via `compose`. */
export function usePhoneSheet({ presentation, draggable = true }: PhoneSheetOptions): PointerHandlers {
  const active = presentation !== "dialog";
  React.useEffect(() => {
    if (!active || !matchesMedia(PHONE_QUERY)) return;
    return trackVisualViewport();
  }, [active]);

  const drag = React.useRef<{ y0: number; t0: number; dy: number; id: number } | null>(null);
  const canDrag = active && presentation === "sheet" && draggable;

  return React.useMemo<PointerHandlers>(() => ({
    onPointerDown: (e) => {
      if (!canDrag || e.button !== 0 || !matchesMedia(PHONE_QUERY)) return;
      const el = e.currentTarget as HTMLElement;
      const top = el.getBoundingClientRect().top;
      if (e.clientY - top > HANDLE_ZONE || el.scrollTop > 0) return;
      drag.current = { y0: e.clientY, t0: performance.now(), dy: 0, id: e.pointerId };
      el.setPointerCapture?.(e.pointerId);
    },
    onPointerMove: (e) => {
      const d = drag.current;
      if (!d || d.id !== e.pointerId) return;
      d.dy = Math.max(0, e.clientY - d.y0);
      const el = e.currentTarget as HTMLElement;
      // a custom property, not style.transform: the phone rule's `transform: … !important` would beat an inline value
      el.style.setProperty("--sf-drag", `${d.dy}px`);
      el.style.transition = "none";
    },
    onPointerUp: (e) => {
      const d = drag.current;
      if (!d || d.id !== e.pointerId) return;
      drag.current = null;
      const el = e.currentTarget as HTMLElement;
      el.releasePointerCapture?.(e.pointerId);
      const v = d.dy / Math.max(1, performance.now() - d.t0);
      el.style.removeProperty("--sf-drag");
      el.style.transition = "";
      if (d.dy > DISMISS_DISTANCE || (d.dy > 24 && v > DISMISS_VELOCITY)) {
        // Escape goes through Radix's dismiss path: onEscapeKeyDown, `dismissible`, focus return.
        el.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true, cancelable: true }));
      }
    },
    onPointerCancel: (e) => {
      if (!drag.current) return;
      drag.current = null;
      const el = e.currentTarget as HTMLElement;
      el.style.removeProperty("--sf-drag");
      el.style.transition = "";
    },
    // a field focused inside the sheet stays visible above the virtual keyboard
    onFocus: (e) => {
      if (!active || !matchesMedia(PHONE_QUERY)) return;
      const t = e.target as HTMLElement;
      if (!/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && !t.isContentEditable) return;
      window.setTimeout(() => { if (t.isConnected) t.scrollIntoView?.({ block: "nearest" }); }, 300);
    },
  }), [active, canDrag]);
}

/** Calls the caller's handler first, then ours unless the caller prevented the default. */
export function compose<E extends React.SyntheticEvent>(theirs: ((e: E) => void) | undefined, ours: ((e: E) => void) | undefined) {
  if (!theirs) return ours;
  if (!ours) return theirs;
  return (e: E) => { theirs(e); if (!e.defaultPrevented) ours(e); };
}
