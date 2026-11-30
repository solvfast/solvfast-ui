/**
 * 0.11.0-rc.4 (R-DS-2, ARCH; owner round-2 decision D-01..D-07: "dialogs for blocking errors, toasts for success;
 * structured error classification instead of toast-text matching"): a server REFUSAL shown as Desk shows it — the
 * package's message dialog (`useFrappeMessages`, msgprint semantics) with the server's own sanitised HTML. Lifted from
 * ServeFast `lib/refusal.ts` (same design as Sayr Studio `lib/serverRefusal.ts`, whose duck-typed kind check is kept;
 * Studio's wording de-duplication is not carried over); the apps keep only their data (DocType label maps).
 *
 * The decision is the error's KIND (from Frappe's `exc_type`, a subclass the package does not list falling back to its
 * HTTP status — `frappeErrorKind`), never its text:
 *  - blocking kinds (default validation, mandatory, link, duplicate, timestamp, permission, not_found, csrf) → the
 *    dialog; transient ones (network, server, rate_limited, unavailable, …) are left to the caller (a toast, a retry);
 *  - a permission refusal is titled "Not permitted" and shows Frappe's `_error_message` when the host remembered the raw
 *    body (`rememberBody`), else the server messages / the error's message (Desk's 403 handler, request.js);
 *  - DocType names in the dialog read as business names (`labels`, or the nearest `FrappeDoctypeNames`) — text nodes
 *    only, links keep working;
 *  - the same error object is shown once (a second `refusalDialog(e)` is true without a second dialog).
 *
 * `withRefusalDialogs(api)` wraps a client's WRITE methods (saveDoc / cancelDoc / deleteDoc) so the package's own forms
 * and menus open the dialog too (I-F1 / I-F2). A save / cancel then rejects with a "quiet copy" (same kind, no text: the
 * form keeps its error state without repeating the sentence) except where the form shows more than the sentence
 * (`keepError`, default: timestamp conflicts and Mandatory / Link validation errors, which carry field marks and Reload);
 * a delete rejects with the error itself (already shown). Reads are never wrapped. Prefer the per-component hooks where
 * they exist (`FrappeRecordMenu onError`, `FrappeForm onSaveError` once available): this wrapper is the app-wide
 * fallback the apps used in rc.3.
 *
 * Mount `<RefusalBridge />` once under the FrappeProvider (it hands the provider's message dialog to the instance).
 * Without a mounted bridge nothing is shown and every call returns false (the caller's own fallback runs).
 */
import * as React from "react";
import { FrappeError, visibleMessages } from "../client";
import type { FrappeErrorKind, FrappeMessage } from "../contract";
import { useLocale } from "../../theme/ThemeProvider";
import { useFrappeMessages } from "./messages";
import { createDoctypeNameSwap, translateDoctypeNames, useDoctypeLabels } from "./doctypeNames";

export const DEFAULT_BLOCKING_KINDS: readonly FrappeErrorKind[] = ["validation", "mandatory", "link", "duplicate", "timestamp", "permission", "not_found", "csrf"];

/** Timestamp conflicts and Mandatory / Link validation errors: the form shows field marks / Reload — keep the error itself. */
export const keepsFormDetail = (e: FrappeError): boolean => e.kind === "timestamp" || e.excType === "MandatoryError" || e.excType === "LinkValidationError";

export interface RefusalDialogsOptions {
  /** Kinds that open the dialog. Default `DEFAULT_BLOCKING_KINDS`. */
  blockingKinds?: readonly FrappeErrorKind[];
  /** Internal DocType name → business name (or per direction). Default: the nearest `FrappeDoctypeNames` of the bridge. */
  labels?: Readonly<Record<string, string>> | ((rtl: boolean) => Readonly<Record<string, string>>);
  /** Saves of these DocTypes are left alone by `withRefusalDialogs` (their own screen shows the refusal). Default `["Data Import"]`. */
  ownScreenDoctypes?: readonly string[];
  /** A refused save / cancel rejects with the error itself (true) or a quiet copy (false). Default `keepsFormDetail`. */
  keepError?: (e: FrappeError) => boolean;
  /** Right-to-left now? Default: `document.documentElement.dir === "rtl"`. */
  isRTL?: () => boolean;
}

export interface RefusalDialogs {
  /** Mount once under the FrappeProvider. */
  RefusalBridge: () => null;
  /** Keep a refusal's raw response body (its `_error_message` HTML) for the dialog — call it where the app builds errors. */
  rememberBody(error: FrappeError, body: Record<string, unknown>): void;
  /** A refusal that blocks the action (by kind). */
  isBlockingRefusal(e: unknown): e is FrappeError;
  /** Desk's dialog content for a refusal, with business DocType names. */
  refusalMessages(error: FrappeError, rtl?: boolean): FrappeMessage[];
  /** Open the dialog for a blocking refusal (true; once per error object), else false. */
  refusalDialog(e: unknown): boolean;
  /** This error was already shown in the dialog. */
  shownInDialog(e: unknown): boolean;
  /** A form's caught error: the dialog for a blocking refusal (the inline line cleared), else the message inline. */
  reportInline(e: unknown, setInline: (message: string) => void): void;
  /** The dialog for a blocking refusal, else `fallback(e)` (e.g. a toast). */
  notify(e: unknown, fallback: (e: unknown) => void): void;
  /** Wrap a client's saveDoc / cancelDoc / deleteDoc (see the module comment). */
  withRefusalDialogs<A extends object>(api: A): A;
}

const defaultRTL = () => typeof document !== "undefined" && document.documentElement.dir === "rtl";

export function createRefusalDialogs(options: RefusalDialogsOptions = {}): RefusalDialogs {
  const blocking = new Set<FrappeErrorKind>(options.blockingKinds ?? DEFAULT_BLOCKING_KINDS);
  const ownScreen = new Set(options.ownScreenDoctypes ?? ["Data Import"]);
  const keepError = options.keepError ?? keepsFormDetail;
  const isRTL = options.isRTL ?? defaultRTL;
  const bodies = new WeakMap<FrappeError, Record<string, unknown>>();
  const presented = new WeakSet<object>();
  // set by the mounted bridge
  let sink: ((messages: FrappeMessage[]) => void) | null = null;
  let notPermitted: (rtl: boolean) => string = (rtl) => (rtl ? "غير مسموح" : "Not permitted");
  let contextLabels: Readonly<Record<string, string>> | null = null;

  const labelsFor = (rtl: boolean) => (typeof options.labels === "function" ? options.labels(rtl) : options.labels ?? contextLabels ?? undefined);
  // duck-typed as in Studio's serverRefusal.ts: an error from another copy of the package (or a quiet copy) still counts
  const isBlockingRefusal = (e: unknown): e is FrappeError =>
    !!e && typeof e === "object" && (e instanceof FrappeError || (typeof (e as FrappeError).status === "number" && e instanceof Error))
    && typeof (e as FrappeError).kind === "string" && blocking.has((e as FrappeError).kind);

  function refusalMessages(error: FrappeError, rtl = isRTL()): FrappeMessage[] {
    const labels = labelsFor(rtl);
    const swap = createDoctypeNameSwap(labels);
    const named = (m: FrappeMessage): FrappeMessage => ({ ...m, message: translateDoctypeNames(m.message, labels), ...(m.title ? { title: swap(m.title) } : {}) });
    const body = bodies.get(error) ?? {};
    const shown = visibleMessages(error.messages);
    if (error.kind === "permission") {
      const raw = typeof body._error_message === "string" && body._error_message.trim() ? body._error_message : undefined;
      return [named({ title: notPermitted(rtl), indicator: "red", message: raw ?? (shown.length ? shown.map((m) => m.message).join("<br>") : error.message) })];
    }
    if (!shown.length) return [named({ indicator: "red", message: error.message })];
    return shown.map((m) => named({ ...m, indicator: m.indicator || "red" }));
  }

  function refusalDialog(e: unknown): boolean {
    if (!!e && typeof e === "object" && presented.has(e)) return true;
    if (!isBlockingRefusal(e) || !sink) return false;
    sink(refusalMessages(e));
    presented.add(e);
    return true;
  }

  function RefusalBridge(): null {
    const { show } = useFrappeMessages();
    const { t } = useLocale();
    const labels = useDoctypeLabels();
    React.useEffect(() => {
      sink = (messages) => show(messages, { replace: true });
      return () => { sink = null; };
    }, [show]);
    contextLabels = labels;
    const title = t("feErrPermission");
    notPermitted = () => title;
    return null;
  }

  function withRefusalDialogs<A extends object>(api: A): A {
    const target = api as Record<string, unknown>;
    const wrapped: Record<string, unknown> = Object.create(api);
    const quiet = (e: FrappeError) => {
      const copy = new FrappeError("", e.status, e.excType, { kind: e.kind, messages: [], exception: e.exception, traceback: e.traceback });
      presented.add(copy);
      return copy;
    };
    for (const method of ["saveDoc", "cancelDoc"] as const) {
      const fn = target[method];
      if (typeof fn !== "function") continue;
      wrapped[method] = async (...args: unknown[]) => {
        try {
          return await (fn as (...a: unknown[]) => unknown).apply(api, args);
        } catch (e) {
          const doctype = method === "saveDoc" ? (args[0] as { doctype?: string } | undefined)?.doctype : String(args[0]);
          if (isBlockingRefusal(e) && !ownScreen.has(doctype ?? "") && refusalDialog(e)) throw keepError(e) ? e : quiet(e);
          throw e;
        }
      };
    }
    const del = target.deleteDoc;
    if (typeof del === "function") {
      wrapped.deleteDoc = async (...args: unknown[]) => {
        try {
          return await (del as (...a: unknown[]) => unknown).apply(api, args);
        } catch (e) {
          refusalDialog(e);
          throw e;
        }
      };
    }
    return wrapped as A;
  }

  return {
    RefusalBridge,
    rememberBody: (error, body) => { bodies.set(error, body); },
    isBlockingRefusal,
    refusalMessages,
    refusalDialog,
    shownInDialog: (e) => !!e && typeof e === "object" && presented.has(e),
    reportInline(e, setInline) {
      if (refusalDialog(e)) { setInline(""); return; }
      setInline(e instanceof Error ? e.message : String(e));
    },
    notify(e, fallback) { if (!refusalDialog(e)) fallback(e); },
    withRefusalDialogs,
  };
}
