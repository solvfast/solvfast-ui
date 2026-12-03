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
 * Whether there is an assistant comes from the server: `readShellAssistant(boot.assistant)`. AppShell reads
 * `window.__sf_boot.assistant` by itself; a page without AppShell mounts `<AssistantLauncher assistant={…} />`.
 */
import * as React from "react";
import { Sparkles } from "lucide-react";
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
  const { language, t } = useLocale();
  const [open, setOpen] = React.useState(false);
  const [loaded, setLoaded] = React.useState(false);
  const frameRef = React.useRef<HTMLIFrameElement>(null);
  const buttonRef = React.useRef<HTMLButtonElement>(null);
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
          className="sf-glass-elevated !fixed bottom-[88px] end-6 z-40 flex size-14 items-center justify-center rounded-full border border-black/10 text-primary shadow-lg transition-transform duration-150 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 md:bottom-6 dark:border-white/10 dark:text-white"
        >
          {assistant.icon ? (
            <span
              aria-hidden
              className="size-7 bg-current"
              style={{ WebkitMaskImage: `url("${assistant.icon}")`, maskImage: `url("${assistant.icon}")`, WebkitMaskSize: "contain", maskSize: "contain", WebkitMaskRepeat: "no-repeat", maskRepeat: "no-repeat", WebkitMaskPosition: "center", maskPosition: "center" }}
            />
          ) : (
            <Sparkles aria-hidden className="size-7" />
          )}
        </button>
      )}
      {loaded && (
        <aside
          aria-label={panelName}
          hidden={!open}
          data-assistant-panel=""
          // `hidden` alone loses to the `flex` display utility, so the display class follows `open` too. `!fixed`:
          // glass.css, loaded after Tailwind, gives the glass classes `position: relative` (as NotificationPanel).
          className={`sf-glass-pane !fixed inset-y-0 end-0 z-[60] ${open ? "flex" : "hidden"} w-[440px] max-w-full flex-col overflow-hidden border-s border-black/10 shadow-2xl dark:border-white/10`}
        >
          <iframe ref={frameRef} src={assistant.url} title={panelName} className="size-full flex-1 border-0 bg-transparent" />
        </aside>
      )}
    </>
  );
}
