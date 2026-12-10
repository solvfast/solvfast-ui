/**
 * agent-widget's on-page parts (lazy-loaded by AgentProvider): the highlight outline with its message (FR-GUI-01/05),
 * the step-by-step tour (FR-GUI-04), the confirmation card (FR-HITL-01/02) and the short toast (FR-GUI-06).
 * DS look: Sky Blue for guidance and focus, Flame Orange for the confirm button; RTL-first, dark mode, keyboard,
 * and a polite live region so screen readers hear what the assistant does.
 */
import * as React from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { cn } from "../lib/cn";
import { useLocale, usePortalContainer } from "../theme/ThemeProvider";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from "../primitives/alert-dialog";
import type { AgentConfirmRequest } from "./types";

export interface AgentOverlayHandle {
  highlight(el: HTMLElement, message: string, placement?: "top" | "bottom" | "start" | "end"): void;
  clear(): void;
  tour(steps: { el: HTMLElement; message: string }[]): Promise<"finished" | "closed">;
  toast(message: string, type?: "info" | "success" | "warning" | "error"): void;
  confirm(request: AgentConfirmRequest): Promise<boolean>;
}

type Spot = { el: HTMLElement; message: string; placement?: "top" | "bottom" | "start" | "end"; step?: { n: number; total: number } };
const PAD = 6;
const TOOL_TITLE: Record<string, "agentDoSave" | "agentDoSubmit" | "agentDoCancel" | "agentDoDelete" | "agentDoNavigate" | "agentDoSetValues"> = {
  save: "agentDoSave", submit: "agentDoSubmit", cancel: "agentDoCancel", delete: "agentDoDelete",
  navigate: "agentDoNavigate", set_values: "agentDoSetValues",
};

const AgentOverlay = React.forwardRef<AgentOverlayHandle | null>(function AgentOverlay(_props, ref) {
  const { t, isRTL } = useLocale();
  const container = usePortalContainer();
  const [spot, setSpot] = React.useState<Spot | null>(null);
  const [rect, setRect] = React.useState<DOMRect | null>(null);
  const [toast, setToast] = React.useState<{ message: string; type: string; key: number } | null>(null);
  const [ask, setAsk] = React.useState<{ req: AgentConfirmRequest; resolve: (ok: boolean) => void } | null>(null);
  const [live, setLive] = React.useState("");
  const tourRef = React.useRef<{ steps: { el: HTMLElement; message: string }[]; i: number; resolve: (o: "finished" | "closed") => void } | null>(null);

  const showStep = (i: number) => {
    const tr = tourRef.current;
    if (!tr) return;
    tr.i = i;
    const s = tr.steps[i]!;
    s.el.scrollIntoView({ block: "center", behavior: "smooth" });
    setSpot({ el: s.el, message: s.message, step: { n: i + 1, total: tr.steps.length } });
    setLive(s.message);
  };
  const endTour = (o: "finished" | "closed") => {
    const tr = tourRef.current;
    tourRef.current = null;
    setSpot(null);
    tr?.resolve(o);
  };

  React.useImperativeHandle(ref, () => ({
    highlight(el, message, placement) {
      if (tourRef.current) endTour("closed");
      setSpot({ el, message, placement });
      setLive(message);
    },
    clear() { if (tourRef.current) endTour("closed"); else setSpot(null); },
    tour(steps) {
      if (tourRef.current) endTour("closed");
      if (!steps.length) return Promise.resolve("finished");
      return new Promise((resolve) => { tourRef.current = { steps, i: 0, resolve }; showStep(0); });
    },
    toast(message, type = "info") { setToast({ message, type, key: Date.now() }); setLive(message); },
    confirm(req) {
      return new Promise<boolean>((resolve) => {
        setAsk((prev) => { prev?.resolve(false); return { req, resolve }; });
      });
    },
  }), []); // eslint-disable-line react-hooks/exhaustive-deps

  // follow the element while it moves (scroll, resize, layout)
  React.useEffect(() => {
    if (!spot) { setRect(null); return; }
    let raf = 0;
    let last = "";
    const loop = () => {
      if (!spot.el.isConnected) { setSpot(null); return; }
      const r = spot.el.getBoundingClientRect();
      const key = `${r.x}|${r.y}|${r.width}|${r.height}`;
      if (key !== last) { last = key; setRect(r); }
      raf = requestAnimationFrame(loop);
    };
    loop();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") (tourRef.current ? endTour("closed") : setSpot(null)); };
    window.addEventListener("keydown", onKey);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("keydown", onKey); };
  }, [spot]); // eslint-disable-line react-hooks/exhaustive-deps

  React.useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 4500);
    return () => window.clearTimeout(id);
  }, [toast]);

  // a plain highlight fades after 12 s (a tour stays until finished)
  React.useEffect(() => {
    if (!spot || spot.step) return;
    const id = window.setTimeout(() => setSpot((s) => (s === spot ? null : s)), 12000);
    return () => window.clearTimeout(id);
  }, [spot]);

  const vw = typeof window !== "undefined" ? window.innerWidth : 1024;
  const vh = typeof window !== "undefined" ? window.innerHeight : 768;
  let bubble: React.CSSProperties = {};
  if (rect) {
    const width = Math.min(320, vw - 24);
    const below = spot?.placement === "bottom" || (spot?.placement !== "top" && rect.bottom + 140 < vh);
    const startX = isRTL ? rect.right - width : rect.left;
    const left = Math.max(12, Math.min(startX, vw - width - 12));
    bubble = below ? { top: rect.bottom + PAD + 8, left, width } : { top: Math.max(12, rect.top - PAD - 8), left, width, transform: "translateY(-100%)" };
  }

  const title = ask ? (TOOL_TITLE[ask.req.tool] ? t(TOOL_TITLE[ask.req.tool]!) : ask.req.title) : "";
  const close = (ok: boolean) => { ask?.resolve(ok); setAsk(null); };

  const layer = (
    <div className="sf-theme" data-agent-overlay="" dir={isRTL ? "rtl" : "ltr"}>
      <div aria-live="polite" className="sr-only">{live}</div>
      {spot && rect && (
        <>
          <div aria-hidden className="pointer-events-none fixed rounded-lg transition-all duration-200 motion-reduce:transition-none"
            style={{
              zIndex: "var(--z-tooltip, 400)" as unknown as number, top: rect.top - PAD, left: rect.left - PAD, width: rect.width + PAD * 2, height: rect.height + PAD * 2,
              boxShadow: "0 0 0 2px hsl(var(--brand-sky, 193 99% 57%)), 0 0 0 6px hsl(var(--brand-sky, 193 99% 57%) / 0.25)",
            }}
            data-agent-highlight="" />
          <div role="dialog" aria-label={spot.message} className="fixed rounded-lg border border-[hsl(var(--brand-sky,193_99%_57%)/0.5)] bg-popover p-3 text-sm text-popover-foreground shadow-lg"
            style={{ ...bubble, zIndex: "var(--z-tooltip, 400)" as unknown as number }} data-agent-tooltip="">
            <div className="flex items-start gap-2">
              <p className="min-w-0 flex-1 leading-relaxed">{spot.message}</p>
              <button type="button" className="-m-1 rounded p-1 text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label={t("agentClose")} onClick={() => (tourRef.current ? endTour("closed") : setSpot(null))}>
                <X className="size-3.5" aria-hidden />
              </button>
            </div>
            {spot.step && (
              <div className="mt-3 flex items-center gap-2">
                <span className="me-auto text-xs tabular-nums text-muted-foreground">
                  {t("agentTourStep").replace("{n}", String(spot.step.n)).replace("{total}", String(spot.step.total))}
                </span>
                {spot.step.n > 1 && (
                  <button type="button" className="rounded-md px-2 py-1 text-xs hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    onClick={() => showStep(tourRef.current!.i - 1)}>{t("agentTourBack")}</button>
                )}
                {spot.step.n < spot.step.total ? (
                  <button type="button" autoFocus className="rounded-md bg-[hsl(var(--brand-sky,193_99%_57%))] px-2.5 py-1 text-xs font-medium text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    onClick={() => showStep(tourRef.current!.i + 1)}>{t("agentTourNext")}</button>
                ) : (
                  <button type="button" autoFocus className="rounded-md bg-[hsl(var(--brand-sky,193_99%_57%))] px-2.5 py-1 text-xs font-medium text-black focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    onClick={() => endTour("finished")}>{t("agentTourFinish")}</button>
                )}
              </div>
            )}
          </div>
        </>
      )}
      {toast && (
        <div key={toast.key} role="status" data-agent-toast={toast.type}
          className={cn("fixed bottom-6 start-1/2 max-w-[min(420px,calc(100vw-24px))] -translate-x-1/2 rtl:translate-x-1/2 rounded-lg border bg-popover px-4 py-2.5 text-sm text-popover-foreground shadow-lg",
            toast.type === "error" && "border-destructive/50", toast.type === "success" && "border-emerald-500/50", toast.type === "warning" && "border-amber-500/50")}
          style={{ zIndex: "var(--z-toast, 700)" as unknown as number }}>
          {toast.message}
        </div>
      )}
    </div>
  );

  return (
    <>
      {typeof document !== "undefined" ? createPortal(layer, container ?? document.body) : null}
      <AlertDialog open={!!ask} onOpenChange={(o) => { if (!o) close(false); }}>
        <AlertDialogContent data-agent-confirm={ask?.req.tool ?? ""}>
          <AlertDialogHeader>
            <AlertDialogDescription className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{t("agentConfirmHeading")}</AlertDialogDescription>
            <AlertDialogTitle>{title}</AlertDialogTitle>
          </AlertDialogHeader>
          {ask && (ask.req.record || ask.req.changes || ask.req.summary) && (
            <div className="space-y-2 text-sm">
              {ask.req.record && (
                <p><span className="text-muted-foreground">{t("agentRecord")}: </span><span className="font-medium">{ask.req.record}</span></p>
              )}
              {ask.req.summary && <p className="text-muted-foreground">{ask.req.summary}</p>}
              {ask.req.changes && (
                <div>
                  <p className="mb-1 text-muted-foreground">{t("agentChanges")}</p>
                  <dl className="max-h-48 overflow-auto rounded-md border text-xs">
                    {Object.entries(ask.req.changes).map(([k, v]) => (
                      <div key={k} className="flex gap-3 border-b px-3 py-1.5 last:border-b-0">
                        <dt className="w-1/3 shrink-0 text-muted-foreground">{k}</dt>
                        <dd className="min-w-0 break-words font-medium">{v}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              )}
            </div>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => close(false)}>{t("agentReject")}</AlertDialogCancel>
            <AlertDialogAction data-agent-confirm-ok="" className="bg-[hsl(var(--brand-flame,14_99%_55%))] text-white hover:bg-[hsl(var(--brand-flame,14_99%_55%)/0.9)]"
              onClick={() => close(true)}>{t("agentConfirm")}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
});

export default AgentOverlay;
