/**
 * 0.11.0 final acceptance (DEDUP L7, owner task §6.10 focus management): keep keyboard focus inside a shell panel while it
 * is open — Tab / Shift+Tab from the panel's last / first focusable element wrap around. Focus moved elsewhere ON PURPOSE
 * (a click on the page, a Radix dialog or menu with its own focus scope) is NOT pulled back: that fought other focus
 * managers. Leaving an embedded frame by Tab lands on a sentinel the panel places after the frame (`data-focus-sentinel`),
 * which sends focus to the first element. Esc and focus return stay with the panel. Internal to the shell.
 */
import * as React from "react";

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), iframe, [tabindex]:not([tabindex="-1"])';

const focusables = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => !el.hasAttribute("hidden") && el.getAttribute("aria-hidden") !== "true" && !el.hasAttribute("data-focus-sentinel"));

export function useFocusTrap(ref: React.RefObject<HTMLElement | null>, active: boolean): void {
  React.useEffect(() => {
    if (!active) return;
    const onKey = (e: KeyboardEvent) => {
      const root = ref.current;
      if (e.key !== "Tab" || !root) return;
      const list = focusables(root);
      if (!list.length) { e.preventDefault(); root.focus(); return; }
      const first = list[0], last = list[list.length - 1];
      const cur = document.activeElement as HTMLElement | null;
      const inside = !!cur && root.contains(cur);
      if (!inside) return; // focus is elsewhere on purpose (a page control, another overlay): not ours to move
      if (e.shiftKey && (!inside || cur === first || cur === root)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (!inside || cur === last)) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [ref, active]);
}

/** 0.12.0 final (verdict review: side-panel fragment): Escape anywhere on the page closes an open shell panel — the one
 *  listener of NotificationPanel and AssistantLauncher (each keeps its own focus-on-open target). Internal to the shell. */
export function useEscapeToClose(open: boolean, close: () => void): void {
  React.useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); close(); } };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, close]);
}
