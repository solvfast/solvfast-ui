/**
 * 0.11.0 final acceptance (DEDUP L7, owner task §6.10 focus management): keep keyboard focus inside a shell panel while it
 * is open — Tab / Shift+Tab cycle through its focusable elements, and focus that lands outside (e.g. tabbing out of an
 * embedded frame, whose keys the page never sees) is brought back to the panel's first focusable element. Esc and focus
 * return stay with the panel. Internal to the shell (the NotificationPanel and the AssistantLauncher panel).
 */
import * as React from "react";

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), iframe, [tabindex]:not([tabindex="-1"])';

const focusables = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => !el.hasAttribute("hidden") && el.getAttribute("aria-hidden") !== "true");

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
      if (e.shiftKey && (!inside || cur === first || cur === root)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (!inside || cur === last)) { e.preventDefault(); first.focus(); }
    };
    const onFocusIn = (e: FocusEvent) => {
      const root = ref.current;
      const target = e.target as Node | null;
      if (!root || !target || root.contains(target)) return;
      (focusables(root)[0] ?? root).focus();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("focusin", onFocusIn);
    return () => { document.removeEventListener("keydown", onKey); document.removeEventListener("focusin", onFocusIn); };
  }, [ref, active]);
}
