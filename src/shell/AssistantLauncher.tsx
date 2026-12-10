/**
 * The site's assistant, on every page: a floating button at the bottom-end corner (above the mobile bar) that opens a
 * side panel showing the assistant's own page (`assistant.url`, same origin) in a frame. The assistant app keeps its
 * code and data; the package only places it. The frame loads on the first open and stays loaded, so a conversation
 * survives closing the panel. Ctrl/Cmd+J toggles it.
 *
 * v2 (0.13.0; protocol in docs/guides/ai-copilot.md):
 * - Finding the assistant needs no host app: `assistant` prop → `boot.assistant` → announced later by the Frappe
 *   layer's FrappeProvider, which asks the server's `sf_assistant` method (any installed app may answer that name).
 * - `assistant.exclude`: path prefixes where the launcher stays hidden (the assistant's own app).
 * - The frame is told where it is: page path and title, the record on screen, theme and language (`context`), and
 *   whether it is showing (`visibility`).
 * - The frame can ask for things: `ready`, `close`, `navigate`, `unread` (a dot on the button), `open`.
 * - The page can open it: `window.dispatchEvent(new CustomEvent("sf-assistant:open", { detail: { prompt } }))`, and
 *   say which record it shows: `setAssistantRecord({ doctype, name })` or the `assistantContext` prop.
 * - The panel is resizable from its inner edge (360–720px, kept per browser, double-click resets) and full screen
 *   on phones. `--sf-assistant-bottom` lifts the button above a page footer.
 * - v3 (AI Copilot layer): the frame reads the page's `context_v1` snapshot and runs UI tools through the page's
 *   AgentProvider (`agent_snapshot`, `agent_call`, `agent_stop`; see `buildAgentBridge`).
 */
import * as React from "react";
import { Sparkles, X } from "lucide-react";
import { useEscapeToClose, useFocusTrap } from "./focusTrap";
import { useLocale, useTheme } from "../theme/ThemeProvider";
import { loc } from "../lib/localized";
import { buildAgentBridge } from "../agent/bridge";
import { ANNOUNCE_EVENT, readShellAssistant, type ShellAssistant } from "../lib/assistant";

export { announceShellAssistant, readShellAssistant } from "../lib/assistant";
export type { ShellAssistant } from "../lib/assistant";

const isPath = (v: unknown): v is string => typeof v === "string" && v.startsWith("/") && !v.startsWith("//");
const SOURCE_FRAME = "sf-assistant";
const SOURCE_HOST = "sf-assistant-host";
const OPEN_EVENT = "sf-assistant:open";
const RECORD_EVENT = "sf-assistant:record";
const WIDTH_KEY = "sf-assistant-width";
const MIN_WIDTH = 360;
const MAX_WIDTH = 720;
const DEFAULT_WIDTH = 440;
const PHONE = "(max-width: 767px)";

/** The record a page shows, told to the assistant so it can offer help about it. */
export interface AssistantRecord {
  doctype: string;
  name: string;
  /** What the page calls it, when it knows (saves the assistant a read). */
  title?: string;
}

export interface AssistantContext {
  record?: AssistantRecord | null;
}

export interface AssistantLauncherProps {
  assistant: ShellAssistant;
  /** Ctrl/Cmd+J toggles the panel (default true). */
  shortcut?: boolean;
  /** The record on screen; pages without AppShell can call `setAssistantRecord` instead. */
  context?: AssistantContext;
}

/** AppShell's assistant: the prop, else the page boot's `assistant` — also when it is announced later (FrappeProvider's
 *  discovery, `announceShellAssistant`). `false` hides it. */
export function useShellAssistant(prop: ShellAssistant | false | undefined): ShellAssistant | undefined {
  const read = () => readShellAssistant((globalThis as { __sf_boot?: { assistant?: unknown } | null }).__sf_boot?.assistant);
  const [booted, setBooted] = React.useState<ShellAssistant | undefined>(read);
  React.useEffect(() => {
    if (prop !== undefined) return;
    const on = () => setBooted(read());
    window.addEventListener(ANNOUNCE_EVENT, on);
    on();
    return () => window.removeEventListener(ANNOUNCE_EVENT, on);
  }, [prop]); // eslint-disable-line react-hooks/exhaustive-deps
  return prop === false ? undefined : prop ?? booted;
}

/** A page without AppShell's `assistantContext` tells the assistant which record it shows (null when none). */
export function setAssistantRecord(record: AssistantRecord | null): void {
  (globalThis as { __sf_assistant_record?: AssistantRecord | null }).__sf_assistant_record = record;
  window.dispatchEvent(new CustomEvent(RECORD_EVENT, { detail: record }));
}
function pageRecord(): AssistantRecord | null {
  return (globalThis as { __sf_assistant_record?: AssistantRecord | null }).__sf_assistant_record ?? null;
}

function storedWidth(): number {
  try {
    const n = Number(localStorage.getItem(WIDTH_KEY));
    return n ? Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, n)) : DEFAULT_WIDTH;
  } catch {
    return DEFAULT_WIDTH;
  }
}

function usePhone(): boolean {
  const [phone, setPhone] = React.useState(() => typeof window !== "undefined" && !!window.matchMedia?.(PHONE).matches);
  React.useEffect(() => {
    const mq = window.matchMedia?.(PHONE);
    if (!mq) return;
    const on = () => setPhone(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return phone;
}

/** Follows client-side navigation (pushState/replaceState/popstate) so the frame hears about the new page. */
function usePath(): string {
  const [path, setPath] = React.useState(() => window.location.pathname);
  React.useEffect(() => {
    const check = () => setPath(window.location.pathname);
    const id = window.setInterval(check, 800); // history.pushState has no event; a cheap poll keeps it simple
    window.addEventListener("popstate", check);
    return () => {
      window.clearInterval(id);
      window.removeEventListener("popstate", check);
    };
  }, []);
  return path;
}

export function AssistantLauncher({ assistant, shortcut = true, context }: AssistantLauncherProps) {
  const { language, t, isRTL: rtl } = useLocale();
  const { theme } = useTheme();
  const phone = usePhone();
  const path = usePath();
  const [open, setOpen] = React.useState(false);
  const [loaded, setLoaded] = React.useState(false);
  const [ready, setReady] = React.useState(false);
  const [unread, setUnread] = React.useState(false);
  const [width, setWidth] = React.useState(storedWidth);
  const [record, setRecord] = React.useState<AssistantRecord | null>(pageRecord);
  const frameRef = React.useRef<HTMLIFrameElement>(null);
  const buttonRef = React.useRef<HTMLButtonElement>(null);
  const panelRef = React.useRef<HTMLElement>(null);
  const closeRef = React.useRef<HTMLButtonElement>(null);
  const pendingPrompt = React.useRef<string | null>(null);
  const label = assistant.label ? loc(assistant.label, language) : t("assistantOpen");
  const panelName = assistant.label ? loc(assistant.label, language) : t("assistantPanel");
  const excluded = (assistant.exclude ?? []).some((p) => path === p || path.startsWith(p.endsWith("/") ? p : `${p}/`));
  const shownRecord = context?.record !== undefined ? context.record : record;

  const post = React.useCallback((message: Record<string, unknown>) => {
    frameRef.current?.contentWindow?.postMessage({ source: SOURCE_HOST, ...message }, window.location.origin);
  }, []);

  const agentBridge = React.useMemo(() => buildAgentBridge(post), [post]);

  const show = React.useCallback((prompt?: string) => {
    if (prompt) pendingPrompt.current = prompt;
    setLoaded(true);
    setOpen(true);
    setUnread(false);
  }, []);
  const hide = React.useCallback(() => {
    setOpen(false);
    requestAnimationFrame(() => buttonRef.current?.focus());
  }, []);

  // 0.11.0 final acceptance (L7, §6.10): Tab cycles inside the open panel (Close ↔ frame; tabbing out of the frame wraps
  // to Close through a sentinel); Esc closes it when focus is on the page (keys inside the frame belong to the
  // assistant, whose own "close" message also closes); focus moves to the panel on open and back to the button on close
  useFocusTrap(panelRef, open);
  React.useEffect(() => { if (open) requestAnimationFrame(() => closeRef.current?.focus()); }, [open]);
  useEscapeToClose(open, hide);

  React.useEffect(() => {
    const onRecord = (e: Event) => setRecord(((e as CustomEvent).detail as AssistantRecord | null) ?? null);
    const onOpen = (e: Event) => {
      const prompt = (e as CustomEvent).detail?.prompt;
      show(typeof prompt === "string" ? prompt : undefined);
    };
    window.addEventListener(RECORD_EVENT, onRecord);
    window.addEventListener(OPEN_EVENT, onOpen);
    return () => {
      window.removeEventListener(RECORD_EVENT, onRecord);
      window.removeEventListener(OPEN_EVENT, onOpen);
    };
  }, [show]);

  React.useEffect(() => {
    if (!shortcut || excluded) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.code === "KeyJ") {
        e.preventDefault();
        if (open) hide();
        else show();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [shortcut, excluded, open, show, hide]);

  // frame → host
  React.useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.origin !== window.location.origin || e.source !== frameRef.current?.contentWindow) return;
      const data = e.data as { source?: string; action?: string; url?: unknown; value?: unknown; id?: unknown; tool?: unknown; params?: unknown; full?: unknown } | null;
      if (!data || data.source !== SOURCE_FRAME) return;
      if (agentBridge(data)) return;
      if (data.action === "ready") setReady(true);
      else if (data.action === "close") hide();
      else if (data.action === "open") show();
      else if (data.action === "unread") setUnread(!!data.value && !open);
      else if (data.action === "navigate" && isPath(data.url)) window.location.assign(data.url);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [hide, show, open]);

  // host → frame: where it is, and whether it shows. Sent once the frame says it is ready, then on every change.
  React.useEffect(() => {
    if (!ready) return;
    post({ action: "context", page: { path, title: document.title }, record: shownRecord ?? null, theme, language });
  }, [ready, path, shownRecord?.doctype, shownRecord?.name, shownRecord?.title, theme, language, post]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => {
    if (!ready) return;
    post({ action: "visibility", open });
    if (open && pendingPrompt.current) {
      post({ action: "prompt", text: pendingPrompt.current });
      pendingPrompt.current = null;
    }
  }, [ready, open, post]);

  // inner-edge resize (pointer drag); the frame would swallow pointer events, so it is covered while dragging
  const [dragging, setDragging] = React.useState(false);
  const startDrag = (e: React.PointerEvent) => {
    e.preventDefault();
    setDragging(true);
    const move = (ev: PointerEvent) => {
      const w = rtl ? ev.clientX : window.innerWidth - ev.clientX;
      setWidth(Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, Math.round(w))));
    };
    const up = () => {
      setDragging(false);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      setWidth((w) => {
        try { localStorage.setItem(WIDTH_KEY, String(w)); } catch { /* storage blocked */ }
        return w;
      });
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  const resetWidth = () => {
    setWidth(DEFAULT_WIDTH);
    try { localStorage.removeItem(WIDTH_KEY); } catch { /* storage blocked */ }
  };

  if (excluded) return null;

  return (
    <>
      {!open && (
        <button
          ref={buttonRef}
          type="button"
          onClick={() => show()}
          aria-label={label}
          title={shortcut ? `${label} · Ctrl+J` : label}
          data-assistant-launcher=""
          // phones: above the 64 px mobile bar + the home indicator, clear of the notch side; md+: 24 px from the corner,
          // lifted by `--sf-assistant-bottom` above a page footer
          style={{
            [rtl ? "left" : "right"]: `max(1rem, env(safe-area-inset-${rtl ? "left" : "right"}))`,
            ...(phone ? {} : { bottom: "calc(var(--sf-assistant-bottom, 0px) + 24px)" }),
          }}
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
          {unread && <span aria-hidden data-assistant-unread="" className="absolute end-1 top-1 size-3 rounded-full border-2 border-white bg-blue-500 dark:border-neutral-900" />}
        </button>
      )}
      {loaded && (
        <aside
          ref={panelRef}
          role="dialog"
          aria-label={panelName}
          hidden={!open}
          data-assistant-panel=""
          style={phone ? undefined : { width }}
          className={`sf-glass-pane !fixed inset-y-0 end-0 z-[60] ${open ? "flex" : "hidden"} max-w-full flex-col overflow-hidden border-s border-black/10 shadow-2xl dark:border-white/10 max-md:inset-x-0 max-md:border-0 max-md:pb-[env(safe-area-inset-bottom)] max-md:pt-[env(safe-area-inset-top)]`}
        >
          {dragging && <div aria-hidden className="absolute inset-0 z-20 cursor-col-resize" />}
          <div className="flex shrink-0 items-center justify-end px-2 pt-2">
            <button ref={closeRef} type="button" onClick={hide} aria-label={t("close")} data-assistant-close=""
              className="flex size-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <X aria-hidden className="size-5" />
            </button>
          </div>
          {/* after Close in tab order (first stop stays Close; Shift+Tab from Close wraps to the frame) */}
          {!phone && (
            <div
              role="separator"
              aria-orientation="vertical"
              aria-valuemin={MIN_WIDTH}
              aria-valuemax={MAX_WIDTH}
              aria-valuenow={width}
              tabIndex={0}
              onPointerDown={startDrag}
              onDoubleClick={resetWidth}
              onKeyDown={(e) => {
                // the panel sits at the end edge: the arrow pointing into the page widens it
                const arrow = e.key === "ArrowLeft" || e.key === "ArrowRight";
                const step = !arrow ? 0 : (e.key === "ArrowLeft") !== rtl ? 16 : -16;
                if (step) { e.preventDefault(); setWidth((w) => Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, w + step))); }
              }}
              data-assistant-resize=""
              className="absolute inset-y-0 start-0 z-10 w-1.5 cursor-col-resize hover:bg-black/10 focus-visible:bg-black/20 focus-visible:outline-none dark:hover:bg-white/10"
            />
          )}
          <iframe ref={frameRef} src={assistant.url} title={panelName} className="size-full flex-1 border-0 bg-transparent" />
          {/* Tab out of the frame lands here and goes back to Close (the page never sees the frame's own keys) */}
          <span tabIndex={0} data-focus-sentinel="" className="sr-only" onFocus={() => closeRef.current?.focus()} />
        </aside>
      )}
    </>
  );
}
