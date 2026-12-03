/**
 * `frappe.publish_progress` — ONE implementation (merged 0.11.0-rc.1 GAP-04 + 0.11.0-dev.11): the payload parser, the
 * state hook over a port and the dialog. Used by `useFrappeProgress` / `FrappeProgressDialog` (rc.1, opt-in, per task /
 * document) and by the message host's site-wide progress dialog (dev.11, `FrappeProvider realtime`). No import of the
 * provider here (the provider's message host uses this module).
 *
 * One dialog on screen: while an app's own `FrappeProgressDialog` is mounted under a provider, the provider's site-wide
 * dialog stands down (`ProgressOwnerContext`) — the same event never opens two dialogs.
 */
import * as React from "react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../../primitives/dialog";
import { Progress } from "../../primitives/progress";
import { useLocale } from "../../theme/ThemeProvider";
import type { RealtimePort } from "../contract";
import { realtimeEventsOf } from "../services/realtime";

export interface FrappeProgressState { percent: number; title?: string; description?: string; taskId?: string; done: boolean }

/** `publish_progress` payload → state (Desk: `progress: [n, total]` → percent). Null when it carries no percent. */
export function progressOf(data: unknown): FrappeProgressState | null {
  const d = (data ?? {}) as { percent?: unknown; progress?: unknown; title?: unknown; description?: unknown; task_id?: unknown };
  let percent = d.percent != null && d.percent !== "" ? Number(d.percent) : Number.NaN;
  if (Array.isArray(d.progress) && d.progress.length >= 2 && Number(d.progress[1])) percent = (Number(d.progress[0]) / Number(d.progress[1])) * 100;
  if (!Number.isFinite(percent)) return null;
  const p = Math.max(0, Math.min(100, percent));
  return {
    percent: p, done: p >= 100,
    ...(typeof d.title === "string" && d.title ? { title: d.title } : {}),
    ...(typeof d.description === "string" && d.description ? { description: d.description } : {}),
    ...(d.task_id ? { taskId: String(d.task_id) } : {}),
  };
}

export interface ProgressStateOptions {
  /** Also listen in this document's room (the server sends a document's progress there). */
  doctype?: string;
  name?: string;
  /** Join this background task's room and keep only its events. */
  taskId?: string;
  /** Forget a finished progress after this many ms (default 1500; Desk hides on completion). */
  clearAfterMs?: number;
  enabled?: boolean;
}

/** The latest `progress` event the port delivers (no-op without a port that carries named events). */
export function useProgressState(port: RealtimePort | undefined, o: ProgressStateOptions = {}): FrappeProgressState | null {
  const [state, setState] = React.useState<FrappeProgressState | null>(null);
  const enabled = o.enabled !== false;
  React.useEffect(() => {
    const on = enabled ? realtimeEventsOf(port) : undefined;
    if (!on || !port) return;
    const hub = port as { subscribeTask?: (taskId: string) => () => void };
    const offs: Array<() => void> = [];
    const take = (data: unknown) => {
      const s = progressOf(data);
      if (!s) return;
      if (o.taskId && s.taskId && s.taskId !== o.taskId) return;
      setState(s);
    };
    offs.push(on("progress", take));
    if (o.taskId) { offs.push(on("task_progress", take)); if (hub.subscribeTask) offs.push(hub.subscribeTask(o.taskId)); }
    if (o.doctype && o.name) offs.push(port.subscribeDoc(o.doctype, o.name, () => {}));
    return () => { for (const off of offs) off(); };
  }, [port, enabled, o.taskId, o.doctype, o.name]);
  React.useEffect(() => {
    if (!state?.done) return;
    const id = setTimeout(() => setState(null), o.clearAfterMs ?? 1500);
    return () => clearTimeout(id);
  }, [state, o.clearAfterMs]);
  return state;
}

/** Desk's progress dialog (`frappe.show_progress`) for a state: open while not done; closable (until the next event). */
export function ProgressDialogView({ state, title }: { state: FrappeProgressState | null; title?: string }) {
  const { t } = useLocale();
  const [dismissed, setDismissed] = React.useState(false);
  const last = React.useRef(state);
  // a new event after a close opens it again (Desk shows each publish_progress)
  if (state !== last.current) { last.current = state; if (dismissed) setDismissed(false); }
  const open = !!state && !state.done && !dismissed;
  const name = state?.title || title || t("rtProgress");
  const percent = Math.round(state?.percent ?? 0);
  return (
    <Dialog open={open} onOpenChange={(v) => { if (!v) setDismissed(true); }}>
      <DialogContent className="max-w-md" data-progress-dialog="">
        <DialogTitle>{name}</DialogTitle>
        <DialogDescription>{state?.description || `${percent}%`}</DialogDescription>
        <Progress value={state?.percent ?? 0} aria-label={name} data-progress-percent={percent} />
      </DialogContent>
    </Dialog>
  );
}

/** An app's own progress dialog registers here; the provider's site-wide dialog is off while one is mounted. */
export const ProgressOwnerContext = React.createContext<((on: boolean) => void) | null>(null);

/** For `FrappeProgressDialog`: tell the nearest message host that this dialog owns the progress UI while mounted. */
export function useOwnProgressUi(): void {
  const claim = React.useContext(ProgressOwnerContext);
  React.useEffect(() => {
    if (!claim) return;
    claim(true);
    return () => claim(false);
  }, [claim]);
}
