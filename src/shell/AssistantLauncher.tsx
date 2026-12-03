/**
 * The site's assistant, on every page: a floating button at the bottom-end corner (above the mobile bar) that opens a
 * side panel showing the assistant's own page (`assistant.url`, same origin) in a frame. The assistant app keeps its
 * code and data; the package only places it. The frame loads on the first open and stays loaded, so a conversation
 * survives closing the panel. Ctrl/Cmd+J toggles it.
 *
 * The page in the frame talks back with `postMessage({ source: "sf-assistant", action })`:
 * - `close`: hide the panel;
 * - `navigate` + `url`: open a same-origin path in this tab (e.g. the assistant's full view).
 *
 * Phones (merged with rc.5's R3 layout): the button is 48 px (≥ 44 px target), fixed — it never widens the page — and
 * sits above the mobile bar and the safe areas (home indicator, notch side); the panel takes the whole width and keeps
 * its frame clear of the safe areas.
 *
 * Whether there is an assistant comes from the server: `readShellAssistant(boot.assistant)`. AppShell reads
 * `window.__sf_boot.assistant` by itself; a page without AppShell mounts `<AssistantLauncher assistant={…} />`.
 */
import * as React from "react";
import { Sparkles, X } from "lucide-react";
import { useFocusTrap } from "./focusTrap";
import { useLocale } from "../theme/ThemeProvider";
import { loc, type Localized } from "./nav";

export interface ShellAssistant {
  /** The assistant's panel page, a same-origin path ("/ai-copilot/panel"). */
  url: string;
  /** The button's tooltip and the panel's name; default "Open the assistant" / "Assistant". */
  label?: Localized;
  /** The button's mark (an image, shown in the button's text colour); default a sparkle icon. */
  icon?: string;
}

export interface AssistantLauncherProps {
  assistant: ShellAssistant;
  /** Ctrl/Cmd+J toggles the panel (default true). */
  shortcut?: boolean;
}

const isPath = (v: unknown): v is string => typeof v === "string" && v.startsWith("/") && !v.startsWith("//");

/** The assistant a page boot announces (`boot.assistant`), checked; undefined when there is none. */
export function readShellAssistant(source: unknown): ShellAssistant | undefined {
  if (!source || typeof source !== "object" || Array.isArray(source)) return undefined;
  const s = source as { url?: unknown; label?: unknown; icon?: unknown };
  if (!isPath(s.url)) return undefined;
  const label = typeof s.label === "string" || (s.label && typeof s.label === "object" && typeof (s.label as { en?: unknown }).en === "string")
    ? (s.label as Localized) : undefined;
  return { url: s.url, ...(label ? { label } : {}), ...(isPath(s.icon) ? { icon: s.icon } : {}) };
}

export function AssistantLauncher({ assistant, shortcut = true }: AssistantLauncherProps) {
  const { language, t, isRTL } = useLocale();
  const [open, setOpen] = React.useState(false);
  const [loaded, setLoaded] = React.useState(false);
  const frameRef = React.useRef<HTMLIFrameElement>(null);
  const buttonRef = React.useRef<HTMLButtonElement>(null);
  const panelRef = React.useRef<HTMLElement>(null);
  const closeRef = React.useRef<HTMLButtonElement>(null);
  const label = assistant.label ? loc(assistant.label, language) : t("assistantOpen");
  const panelName = assistant.label ? loc(assistant.label, language) : t("assistantPanel");

  const show = React.useCallback(() => { setLoaded(true); setOpen(true); }, []);
  const hide = React.useCallback(() => {
    setOpen(false);
    // The button comes back after this render; focus returns to it, where the user started.
    requestAnimationFrame(() => buttonRef.current?.focus());
  }, []);

  React.useEffect(() => {
    if (!shortcut) return;
    const onKey = (e: KeyboardEvent) => {
      // `code`, not `key`: an Arabic keyboard layout still sends KeyJ.
      if ((e.ctrlKey || e.metaKey) && e.code === "KeyJ") {
        e.preventDefault();
        if (open) hide(); else show();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shortcut, open, show, hide]);

  // 0.11.0 final acceptance (L7, §6.10): Tab cycles inside the open panel (Close ↔ frame; tabbing out of the frame wraps
  // to Close through a sentinel) without stealing focus the user moves elsewhere; Esc closes it (when focus is on the page — keys inside the frame belong to the assistant, whose own
  // "close" message also closes), focus moves to the panel on open and back to the button on close
  useFocusTrap(panelRef, open);
  React.useEffect(() => {
    if (!open) return;
    requestAnimationFrame(() => closeRef.current?.focus());
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); hide(); } };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, hide]);

  React.useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== frameRef.current?.contentWindow) return;
      const data = e.data as { source?: unknown; action?: unknown; url?: unknown } | null;
      if (!data || data.source !== "sf-assistant") return;
      if (data.action === "close") hide();
      else if (data.action === "navigate" && isPath(data.url)) window.location.assign(data.url);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [hide]);

  return (
    <>
      {!open && (
        <button
          ref={buttonRef}
          type="button"
          onClick={show}
          aria-label={label}
          title={label}
          data-assistant-launcher=""
          // phones: above the 64 px mobile bar + the home indicator, clear of the notch side; md+: 24 px from the corner
          style={{ [isRTL ? "left" : "right"]: `max(1rem, env(safe-area-inset-${isRTL ? "left" : "right"}))` }}
          className="sf-glass-elevated !fixed bottom-[calc(80px+env(safe-area-inset-bottom,0px))] z-40 flex size-12 items-center justify-center rounded-full border border-black/10 text-primary shadow-lg transition-transform duration-150 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 md:bottom-6 md:!end-6 md:size-14 dark:border-white/10 dark:text-white"
          data-sf-touch=""
        >
          {assistant.icon ? (
            <span
              aria-hidden
              className="size-7 bg-current"
              style={{ WebkitMaskImage: `url("${assistant.icon}")`, maskImage: `url("${assistant.icon}")`, WebkitMaskSize: "contain", maskSize: "contain", WebkitMaskRepeat: "no-repeat", maskRepeat: "no-repeat", WebkitMaskPosition: "center", maskPosition: "center" }}
            />
          ) : (
            <Sparkles aria-hidden className="size-6 md:size-7" />
          )}
        </button>
      )}
      {loaded && (
        <aside
          ref={panelRef}
          role="dialog"
          aria-label={panelName}
          hidden={!open}
          data-assistant-panel=""
          // `hidden` alone loses to the `flex` display utility, so the display class follows `open` too. `!fixed`:
          // glass.css, loaded after Tailwind, gives the glass classes `position: relative` (as NotificationPanel).
          className={`sf-glass-pane !fixed inset-y-0 end-0 z-[60] ${open ? "flex" : "hidden"} w-[440px] max-w-full flex-col overflow-hidden border-s border-black/10 pb-[env(safe-area-inset-bottom,0px)] pt-[env(safe-area-inset-top,0px)] shadow-2xl dark:border-white/10`}
        >
          <div className="flex shrink-0 items-center justify-end px-2 pt-2">
            <button ref={closeRef} type="button" onClick={hide} aria-label={t("close")} data-assistant-close=""
              className="flex size-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <X aria-hidden className="size-5" />
            </button>
          </div>
          <iframe ref={frameRef} src={assistant.url} title={panelName} className="size-full flex-1 border-0 bg-transparent" />
          {/* Tab out of the frame lands here and goes back to Close (the page never sees the frame's own keys) */}
          <span tabIndex={0} data-focus-sentinel="" className="sr-only" onFocus={() => closeRef.current?.focus()} />
        </aside>
      )}
    </>
  );
}
