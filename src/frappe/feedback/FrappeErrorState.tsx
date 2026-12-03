/**
 * <FrappeErrorState error onRetry /> — the one rendering of a failed Frappe call for every component (contract §3).
 * Title from the error's `kind`; body = the server's own messages as sent (the raise_exception ones when present,
 * HTML through the allow-list), else the error's message; a hint for kinds that need the user to act. One action per
 * kind, never a pointless one (review R2 V5/V6):
 *   network, server, rate_limited, unavailable → Retry (`onRetry`, when given);
 *   timestamp → Reload (`onReload`, else `onRetry`: re-read the document — Desk's "Refresh"); its hint replaces the
 *     server sentence, which says the same thing;
 *   csrf → Reload page (the page's token is stale); session_expired → Log in (Desk redirects to
 *     `/login?redirect-to=<path>`, desk.js handle_session_expired);
 *   permission, not_found, duplicate, mandatory, link, validation, too_large → no action (retrying cannot succeed).
 */
import * as React from "react";
import { AlertTriangle, Bug, Lock, RefreshCw, SearchX, WifiOff } from "lucide-react";
import { Button } from "../../primitives/button";
import { cn } from "../../lib/cn";
import { useLocale } from "../../theme/ThemeProvider";
import type { Messages } from "../../theme/messages";
import { FrappeError, visibleMessages } from "../client";
import type { FrappeErrorKind } from "../contract";
import { ServerHtml } from "./ServerHtml";
import { FrappeTracebackDialog } from "./FrappeTracebackDialog";
import { useFrappeSettings } from "../FrappeProvider";
import { useDoctypeNameSwap } from "./doctypeNames";

const TITLE: Record<FrappeErrorKind, keyof Messages> = {
  permission: "feErrPermission", not_found: "feErrNotFound", duplicate: "feErrDuplicate", timestamp: "feErrTimestamp",
  mandatory: "feErrMandatory", link: "feErrLink", validation: "feErrValidation", csrf: "feErrSecurityToken",
  session_expired: "feErrSessionExpired", too_large: "feErrTooLarge", rate_limited: "feErrRateLimited", unavailable: "feErrUnavailable",
  network: "feErrNetwork", server: "feErrServer",
};
const HINT: Partial<Record<FrappeErrorKind, keyof Messages>> = {
  timestamp: "feHintTimestamp", csrf: "feHintSecurityToken", session_expired: "feHintSessionExpired", network: "feHintNetwork", too_large: "feHintTooLarge",
  rate_limited: "feHintRateLimited", unavailable: "feHintUnavailable",
};

/** Any thrown value → kind + messages, so the component also renders plain Errors (as "server"). */
export function describeError(error: unknown, t?: (key: keyof Messages) => string): { kind: FrappeErrorKind; bodies: string[] } {
  if (error instanceof FrappeError && error.messageKey && t) {
    // rc.2: the package's own error, in the UI language
    const text = t(error.messageKey as keyof Messages);
    const filled = text === error.messageKey ? error.message : (error.messageArgs ?? []).reduce((s, a, i) => s.split(`{${i}}`).join(a), text);
    return { kind: error.kind, bodies: [filled] };
  }
  if (error instanceof FrappeError) {
    const shown = visibleMessages(error.messages).map((m) => m.message).filter(Boolean);
    // a 403 with `_error_message` reads better than the generic server messages (Desk's 403 handler does the same)
    return { kind: error.kind, bodies: error.status === 403 || !shown.length ? [error.message] : shown };
  }
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  return { kind: "server", bodies: message ? [message] : [] };
}

/**
 * 0.11.0 (owner task §5 feedback: "error messages must not disclose sensitive information"): is this error's own text an
 * unexpected server failure's raw exception (a 5xx / kind "server" with no message the server chose to show — Frappe's
 * `exception` line, e.g. a SQL error)? Such text is shown only to an authorised developer (`developerMode &&
 * canSeeTraceback`); everyone else reads the generic title.
 */
export function isRawServerFailure(error: unknown): boolean {
  if (!(error instanceof FrappeError) || error.messageKey) return false;
  if (error.kind !== "server" && !(error.status >= 500)) return false;
  return visibleMessages(error.messages).every((m) => !m.message);
}

/** The sentence a component may print inline for a failure (the Sayr rail, the field designer): the error's text, or —
 *  for a raw server failure (`isRawServerFailure`) without an authorised viewer — `fallback` (e.g. "Server error"). */
export function safeErrorText(error: unknown, fallback: string, authorised = false): string {
  if (isRawServerFailure(error) && !authorised) return fallback;
  const text = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  return text || fallback;
}

export interface FrappeErrorStateProps {
  error: unknown;
  /** Re-run the failed request. Offered only for transient kinds (network, server, rate_limited, unavailable). */
  onRetry?: () => void;
  /** Re-read the document after a timestamp conflict. Default: `onRetry`. */
  onReload?: () => void;
  /** Where "Log in" goes for an expired session. Default `/login?redirect-to=<current path>`. */
  loginUrl?: string;
  /** Smaller, inline (inside a field or a row). */
  compact?: boolean;
  className?: string;
  /** 0.11.0-rc.1 (GAP-16): offer "Show traceback" when the error carries one. Default: the provider's
   *  `developerMode` (off unless the host turned it on). */
  developerMode?: boolean;
  /** 0.11.0-rc.3: the viewer may see a traceback (required with `developerMode`). Default: the provider's
   *  `canSeeTraceback` (no one unless the host said so). */
  canSeeTraceback?: boolean;
  /** 0.11.0-rc.4 (GAP-24 / G-13): DocType names shown by their business name in the server's sentences — a list
   *  (translated through the provider's translations) or an explicit map. Default: the nearest `FrappeDoctypeNames`
   *  (none → the server's text as sent, as before). Text nodes only; links keep working. */
  doctypeNames?: readonly string[] | Readonly<Record<string, string>>;
}

const RETRYABLE = new Set<FrappeErrorKind>(["network", "server", "rate_limited", "unavailable"]);

export function FrappeErrorState({ error, onRetry, onReload, loginUrl, compact, className, developerMode, canSeeTraceback, doctypeNames }: FrappeErrorStateProps) {
  const { t } = useLocale();
  const swapNames = useDoctypeNameSwap(doctypeNames);
  const settings = useFrappeSettings();
  const [showTrace, setShowTrace] = React.useState(false);
  // owner decision (rc.3): developer mode AND an authorized viewer (host's role check) — never developer mode alone
  const traceback = (developerMode ?? !!settings.developerMode) && (canSeeTraceback ?? !!settings.canSeeTraceback) && error instanceof FrappeError ? error.traceback : undefined;
  const { kind, bodies } = describeError(error, t);
  const Icon = kind === "permission" || kind === "session_expired" || kind === "csrf" ? Lock : kind === "not_found" ? SearchX : kind === "network" ? WifiOff : AlertTriangle;
  const destructive = kind === "server" || kind === "too_large";
  const title = t(TITLE[kind]);
  const hint = HINT[kind] ? t(HINT[kind]!) : undefined;
  const login = loginUrl ?? (typeof window !== "undefined" ? `/login?redirect-to=${encodeURIComponent(window.location.pathname + window.location.search)}` : "/login");
  // timestamp: the server's sentence and our hint say the same — say it once (the localized hint)
  // a raw server failure's text (an exception line) only for an authorised developer — the title alone otherwise
  const mayReadRaw = (developerMode ?? !!settings.developerMode) && (canSeeTraceback ?? !!settings.canSeeTraceback);
  const showBodies = kind === "timestamp" || (isRawServerFailure(error) && !mayReadRaw) ? [] : bodies.filter((b) => b && b !== title).map(swapNames);
  const reload = onReload ?? onRetry;
  const action =
    kind === "session_expired" ? <Button asChild size="sm" variant="outline"><a href={login}>{t("feLogIn")}</a></Button>
    : kind === "csrf" ? <Button size="sm" variant="outline" onClick={() => window.location.reload()}>{t("feReloadPage")}</Button>
    : kind === "timestamp" && reload ? <Button size="sm" variant="outline" onClick={reload}><RefreshCw aria-hidden />{t("feReload")}</Button>
    : RETRYABLE.has(kind) && onRetry ? <Button size="sm" variant="outline" onClick={onRetry}><RefreshCw aria-hidden />{t("retry")}</Button>
    : null;
  return (
    <div
      role="alert"
      data-kind={kind}
      className={cn(
        "flex items-start gap-3 rounded-lg border text-sm",
        compact ? "p-2" : "p-4",
        destructive ? "border-destructive/40 bg-destructive/5" : "border-border bg-muted/40",
        className,
      )}
    >
      <Icon aria-hidden className={cn("mt-0.5 h-4 w-4 shrink-0", destructive ? "text-destructive" : kind === "permission" || kind === "not_found" ? "text-muted-foreground" : "text-warning")} />
      <div className="min-w-0 flex-1 space-y-1 text-start">
        <p className="font-medium text-foreground">{title}</p>
        {showBodies.map((b, i) => <ServerHtml key={i} html={b} className="break-words text-muted-foreground" />)}
        {hint && <p className="text-muted-foreground">{hint}</p>}
        {(action || traceback) && (
          <div className={cn("flex flex-wrap gap-2", compact ? "pt-1" : "pt-2")}>
            {action}
            {traceback ? <Button size="sm" variant="ghost" onClick={() => setShowTrace(true)} data-show-traceback=""><Bug aria-hidden />{t("feShowTraceback")}</Button> : null}
          </div>
        )}
        {traceback ? <FrappeTracebackDialog open={showTrace} onOpenChange={setShowTrace} traceback={traceback} /> : null}
      </div>
    </div>
  );
}
