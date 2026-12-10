/**
 * useFrappeMessages — Desk's `frappe.msgprint` semantics for server messages (docs 14 §B3-B4; JS ui/messages.js):
 *  - an array where ANY message has `raise_exception` shows ONLY those;
 *  - `alert` / `toast` messages go to a transient alert (Desk `show_alert`, 7 s), the others to ONE shared message
 *    dialog where successive messages stack (title = the last message's title, else "Message");
 *  - `indicator` is a semantic (blue info default, green success, orange/yellow warning, red error);
 *  - message bodies may hold HTML: rendered through an allow-list (ServerHtml), never as raw HTML.
 * Messages of a server RESPONSE replace what the dialog shows (Desk hides the open msgprint first, request.js cleanup);
 * `show()` from code appends, as msgprint does.
 *
 * 0.11.0-dev.11 adds Desk's other feedback:
 *  - `showError(error)`: a refused action (save, submit, cancel, delete …) in the same dialog, as request.js shows the
 *    `_server_messages` of a failed call (`frappe.throw`, LinkExistsError's "Cannot delete or cancel because …");
 *  - "Server Error": a 500 whose response carries the traceback (`exc`, sent when System Settings allows tracebacks)
 *    shows its last line, the possible source and the whole traceback (as text) with "Copy error to clipboard"
 *    (request.js `report_error`);
 *  - `alert(text)`: Desk's `show_alert` ("Saved") — the alert region, or the host's `onAlert`;
 *  - the progress dialog of `frappe.publish_progress` (the realtime `progress` event, `[n, total]` or `percent`),
 *    closed at 100 % as Desk's `hide_on_completion`, and closable at any time.
 *
 * Merged with rc.1–rc.5 (one decision path):
 *  - `showError` builds its dialog with the refusal policy's builder (`buildRefusalMessages`: "Not permitted" for a 403,
 *    business DocType names from the nearest `FrappeDoctypeNames`), and an error already shown — by
 *    `createRefusalDialogs` or by an earlier `showError` — is not shown twice (`feedback/shown.ts`);
 *  - showError opens the dialog ONLY for a blocking refusal (`isBlockingRefusalError`, the rc.4 classifier): a 500, a
 *    network error or an expired session stays the caller's own error state (round-2 rule);
 *  - the Server Error dialog (traceback, its possible source, "Copy error") opens ONLY for a viewer the host authorised
 *    (owner decision D-D2: `FrappeProvider developerMode` AND `canSeeTraceback`, resolved by the provider into
 *    `canSeeTraceback` here); for anyone else nothing extra opens;
 *  - the progress dialog is `realtime/progress.tsx` (the same as `FrappeProgressDialog`, which takes over while an app
 *    mounts one).
 */
import * as React from "react";
import { Copy, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../../primitives/dialog";
import { cn } from "../../lib/cn";
import { useLocale } from "../../theme/ThemeProvider";
import { FrappeError, visibleMessages, type FrappeApi } from "../client";
import type { FrappeMessage, RealtimePort } from "../contract";
import { Button } from "../../primitives/button";
import { ServerHtml } from "./ServerHtml";
import { ProgressDialogView, ProgressOwnerContext, progressOf as progressStateOf, useProgressState } from "../realtime/progress";
import { buildRefusalMessages, isBlockingRefusalError } from "./refusalModel";
import { markErrorShown, wasErrorShown } from "./shown";
import { useDoctypeLabels } from "./doctypeNames";
import { TONE_DOT, indicatorTone } from "./tone";
import { errorText } from "../../record/format";

export interface FrappeMessagesApi {
  /** Show messages with msgprint semantics. `replace`: drop what the dialog currently shows (a new server response). */
  show(messages: FrappeMessage[], opts?: { replace?: boolean }): void;
  /** A refused action: its server messages (or its message) in the dialog — only for a BLOCKING refusal
   *  (`isBlockingRefusalError`: validation, mandatory, link, duplicate, timestamp, permission, not_found, csrf, or an
   *  app's own `{ messages }`); anything else is ignored and stays the caller's own state. */
  showError?(error: unknown): void;
  /** Desk's `show_alert`: a short note that goes away ("Saved"). */
  alert?(text: string, indicator?: string): void;
  /** 0.12.0-record.5: how many alerts this host has shown so far (server and client). A caller compares it around a
   *  request to show its own fallback alert only when the response brought none (no double "Saved"). */
  alertCount?(): number;
}

const MessagesContext = React.createContext<FrappeMessagesApi | null>(null);
let warned = false;
const fallback: FrappeMessagesApi = {
  show(messages) {
    if (!warned && messages.length) { warned = true; console.warn("[@solvfast/ui/frappe] useFrappeMessages: no FrappeProvider (serverMessages) above — messages not shown."); }
  },
};

/** The messages a refused action shows: the visible server messages, else the error's text (Sear-style errors carry
 *  `messages` as strings). Undefined: nothing to show here. */
export function errorMessages(error: unknown, o: { labels?: Readonly<Record<string, string>>; title?: string; body?: Record<string, unknown>; notPermittedTitle?: string; notPermittedMessage?: string } = {}): FrappeMessage[] | undefined {
  if (error instanceof FrappeError) {
    if (error.kind === "session_expired" || (error.status >= 500 && error.traceback)) return undefined;
    return buildRefusalMessages(error, {
      messages: error.messages.filter((m) => m && m.message && !m.alert),
      labels: o.labels, title: o.title, body: o.body,
      notPermittedTitle: o.notPermittedTitle ?? "Not permitted", notPermittedMessage: o.notPermittedMessage ?? "You are not permitted to do this.",
    });
  }
  const own = (error as { messages?: unknown; title?: unknown } | null)?.messages;
  const title = typeof (error as { title?: unknown } | null)?.title === "string" ? (error as { title: string }).title : undefined;
  if (Array.isArray(own) && own.length) return own.map((m) => ({ message: String(m), indicator: "red", ...(title ? { title } : {}) }));
  const text = errorText(error);
  return text ? [{ message: text, indicator: "red" }] : undefined;
}

interface ProgressState { title: string; percent: number; description?: string }

/** The `progress` event's payload → percent (Desk socketio_client.js:76-89: `progress: [n, total]` wins over `percent`).
 *  The message host's shape over the one parser (`realtime/progress.tsx` `progressOf`); nothing at 0. */
export function progressOf(data: unknown): ProgressState | null {
  const s = progressStateOf(data);
  if (!s || s.percent <= 0) return null;
  return { title: s.title ?? "", percent: s.percent, description: s.description };
}

/** The nearest message host (FrappeProvider renders one by default). Without one, `show` only warns once. */
export function useFrappeMessages(): FrappeMessagesApi {
  return React.useContext(MessagesContext) ?? fallback;
}

interface AlertItem { id: number; message: FrappeMessage }
const ALERT_MS = 7000;

export interface FrappeMessagesProviderProps {
  /** Show the messages of this client's successful responses (FrappeApi.subscribeMessages), and the Server Error
   *  dialog for its failed ones (`subscribeErrors`, when the client has it). */
  source?: Pick<FrappeApi, "subscribeMessages"> & Partial<Pick<FrappeApi, "subscribeErrors">>;
  /** The site's realtime connection: `publish_progress` shows the progress dialog (named events: `on` / `subscribeEvent`). */
  realtime?: RealtimePort;
  /** The viewer may see a server traceback (owner decision D-D2). FrappeProvider passes `developerMode && canSeeTraceback`;
   *  default false: the Server Error dialog then shows the generic sentence only. */
  canSeeTraceback?: boolean;
  /** Route alerts elsewhere (e.g. sonner's `toast`). Default: the built-in alert region. */
  onAlert?: (message: FrappeMessage) => void;
  children: React.ReactNode;
}

export function FrappeMessagesProvider({ source, onAlert, realtime, canSeeTraceback = false, children }: FrappeMessagesProviderProps) {
  const { t, isRTL } = useLocale();
  const [dialog, setDialog] = React.useState<FrappeMessage[]>([]);
  const [serverError, setServerError] = React.useState<FrappeError | null>(null);
  const [traceOpen, setTraceOpen] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  const labels = useDoctypeLabels();
  const labelsRef = React.useRef(labels);
  labelsRef.current = labels;
  const tRef = React.useRef(t);
  tRef.current = t;
  const rtlRef = React.useRef(isRTL);
  rtlRef.current = isRTL;
  const [alerts, setAlerts] = React.useState<AlertItem[]>([]);
  const nextId = React.useRef(0);
  const shown = React.useRef(0);
  const onAlertRef = React.useRef(onAlert);
  onAlertRef.current = onAlert;
  // A host inside another (a nested FrappeProvider) passes its alerts to the outer one (the app's toaster) unless given
  // its own `onAlert`, and leaves the site-wide progress to it.
  const outerHost = React.useContext(MessagesContext);
  const outerRef = React.useRef(outerHost);
  outerRef.current = outerHost;

  const dismissAlert = React.useCallback((id: number) => setAlerts((a) => a.filter((x) => x.id !== id)), []);
  const api = React.useMemo<FrappeMessagesApi>(() => {
    const self: FrappeMessagesApi = {
    show(messages, opts = {}) {
      const visible = visibleMessages(messages.filter((m) => m && m.message));
      const toAlert = visible.filter((m) => m.alert);
      const toDialog = visible.filter((m) => !m.alert);
      for (const m of toAlert) {
        shown.current++;
        if (onAlertRef.current) onAlertRef.current(m);
        else if (outerRef.current) outerRef.current.show([m]);
        else {
          const id = ++nextId.current;
          setAlerts((a) => [...a, { id, message: m }]);
          setTimeout(() => dismissAlert(id), ALERT_MS);
        }
      }
      if (toDialog.length || opts.replace) setDialog((d) => (opts.replace ? toDialog : [...d, ...toDialog]));
    },
    showError(error) {
      // one decision (round-2 rule, rc.4 classifier): only a blocking refusal opens the dialog — a 500, a network
      // error, an expired session stay the caller's own state. Callers check `isBlockingRefusalError` first.
      if (wasErrorShown(error) || !isBlockingRefusalError(error)) return;
      const rtl = rtlRef.current;
      const messages = errorMessages(error, {
        labels: labelsRef.current ?? undefined, notPermittedTitle: tRef.current("feErrPermission"),
        // the same fallback sentence as createRefusalDialogs (no key of its own in rc.4)
        notPermittedMessage: rtl ? "غير مسموح لك بهذا الإجراء." : "You are not permitted to do this.",
      });
      if (!messages) return;
      self.show(messages, { replace: true });
      markErrorShown(error);
    },
    alert(text, indicator = "green") {
      self.show([{ message: text, indicator, alert: true }]);
    },
    alertCount: () => shown.current,
    };
    return self;
  }, [dismissAlert]);

  React.useEffect(() => source?.subscribeMessages((messages) => api.show(messages, { replace: true })), [source, api]);
  React.useEffect(() => source?.subscribeErrors?.((error) => {
    // only for a viewer the host authorised (D-D2); anyone else: the caller's own error state, as before dev.11
    if (canSeeTraceback && error.status >= 500 && error.traceback) { setTraceOpen(false); setCopied(false); setServerError(error); }
  }), [source, canSeeTraceback]);
  // The site-wide progress dialog: the outermost host only, and not while an app's own FrappeProgressDialog is mounted.
  const outerClaim = React.useContext(ProgressOwnerContext);
  const [owned, setOwned] = React.useState(0);
  const claim = React.useCallback((on: boolean) => setOwned((n) => Math.max(0, n + (on ? 1 : -1))), []);
  const progress = useProgressState(realtime, { enabled: !outerHost && !owned, clearAfterMs: 0 });
  const showTrace = canSeeTraceback && !!serverError?.traceback;

  const copyError = async () => {
    if (!serverError || !showTrace) return;
    const text = [serverError.exception ?? serverError.message, serverError.excSource ? `Source: ${serverError.excSource}` : "", "", serverError.traceback ?? ""].join("\n").trim();
    try { await navigator.clipboard.writeText(text); setCopied(true); } catch { setTraceOpen(true); }
  };

  const title = [...dialog].reverse().find((m) => m.title)?.title ?? t("feMessage");
  const tone = indicatorTone(dialog[dialog.length - 1]?.indicator);
  return (
    <MessagesContext.Provider value={api}>
      <ProgressOwnerContext.Provider value={outerHost ? outerClaim : claim}>{children}</ProgressOwnerContext.Provider>
      <Dialog open={dialog.length > 0} onOpenChange={(open) => { if (!open) setDialog([]); }}>
        <DialogContent className="sm:max-w-lg">
          <DialogTitle className="flex items-center gap-2">
            <span aria-hidden className={cn("h-2 w-2 shrink-0 rounded-full", TONE_DOT[tone])} />
            {title}
          </DialogTitle>
          <DialogDescription asChild>
            <div className="space-y-3 text-sm text-foreground">
              {dialog.map((m, i) => (
                <React.Fragment key={i}>
                  {i > 0 && <hr className="border-border" />}
                  <ServerHtml html={m.message} className="break-words [&_p]:my-1" />
                </React.Fragment>
              ))}
            </div>
          </DialogDescription>
        </DialogContent>
      </Dialog>
      <Dialog open={!!serverError} onOpenChange={(open) => { if (!open) setServerError(null); }}>
        <DialogContent className="sm:max-w-2xl" data-server-error="">
          <DialogTitle className="flex items-center gap-2">
            <span aria-hidden className={cn("h-2 w-2 shrink-0 rounded-full", TONE_DOT.destructive)} />
            {t("feServerError")}
          </DialogTitle>
          <DialogDescription asChild>
            <div className="min-w-0 space-y-3 text-sm text-foreground">
              {showTrace ? (
                <>
                  <p className="break-words">{serverError?.exception ?? serverError?.message}</p>
                  {serverError?.excSource ? <p className="text-muted-foreground">{t("feErrorSource").replace("{0}", serverError.excSource)}</p> : null}
                  <details open={traceOpen} onToggle={(e) => setTraceOpen((e.currentTarget as HTMLDetailsElement).open)}>
                    <summary className="cursor-pointer text-xs text-muted-foreground">{t("feShowTraceback")}</summary>
                    <pre dir="ltr" data-traceback="" className="mt-2 max-h-72 overflow-auto whitespace-pre rounded-md bg-muted p-3 text-[11px] leading-snug">{serverError?.traceback}</pre>
                  </details>
                </>
              ) : (
                // not authorised (D-D2): no traceback, no exception line, no source — the generic sentence
                <p className="break-words">{t("feErrServer")}</p>
              )}
            </div>
          </DialogDescription>
          {showTrace ? (
            <div className="flex justify-end">
              <Button type="button" size="sm" variant="outline" onClick={() => void copyError()}><Copy aria-hidden />{copied ? t("feCopied") : t("feCopyError")}</Button>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
      {!outerHost && !owned ? <ProgressDialogView state={progress} /> : null}
      {alerts.length > 0 && (
        <div className="pointer-events-none fixed bottom-4 end-4 z-[60] flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2" aria-live="polite">
          {alerts.map(({ id, message }) => (
            <div key={id} role="status" className="pointer-events-auto flex items-start gap-3 rounded-md border border-border bg-card p-3 text-sm text-card-foreground shadow-lg">
              <span aria-hidden className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", TONE_DOT[indicatorTone(message.indicator)])} />
              <ServerHtml html={message.message} className="min-w-0 flex-1 break-words" />
              <button type="button" onClick={() => dismissAlert(id)} aria-label={t("feDismiss")} className="shrink-0 rounded-sm text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </MessagesContext.Provider>
  );
}
