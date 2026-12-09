/**
 * The content of a refused action's dialog — pure (no React, no provider), shared by `createRefusalDialogs` (rc.4) and
 * the message host's `showError` (dev.11) so both say the same thing the same way.
 */
import { visibleMessages } from "../client";
import type { FrappeError } from "../client";
import type { FrappeErrorKind, FrappeMessage } from "../contract";
import { htmlToText } from "./ServerHtml";
import { createDoctypeNameSwap, translateDoctypeNames } from "./doctypeNames";

const squash = (x: string) => x.replace(/\s+/g, " ").trim();

/**
 * 0.12.0-record.5 (dedup): THE rule for what an error says — the server's visible messages, else (or on a 403, whose
 * `_error_message` reads better than the generic server messages, as Desk's 403 handler does) the error's own message.
 * `each` maps a server message, `own` the error's message. Was written twice (describeError, refusalTextsOf).
 */
export function errorBodiesOf(error: FrappeError, each: (s: string) => string = (s) => s, own: (s: string) => string = (s) => s): string[] {
  const shown = visibleMessages(error.messages ?? []).map((m) => each(m.message)).filter(Boolean);
  return error.status === 403 || !shown.length ? [own(error.message ?? "")] : shown;
}

/** The plain sentences a person reads for this error (HTML stripped, whitespace squashed) — Studio's `refusalTexts`. */
export function refusalTextsOf(error: FrappeError): string[] {
  return errorBodiesOf(error, (m) => squash(htmlToText(m)), squash);
}

/**
 * Merged rc.5 + dev.11 — THE dialog content of a refused action, used by `createRefusalDialogs` and by the message
 * host's `showError` (one decision path): a permission refusal (PermissionError / any 403) titled "Not permitted" with
 * Frappe's `_error_message` (when the raw body is known) else the server messages / the error's text; otherwise the
 * server's visible messages (red unless they say otherwise) or the error's text; the page's own `title` when the server
 * gave none (unless it only repeats the text); DocType names swapped for business names (`labels`, text nodes only).
 */
export function buildRefusalMessages(error: FrappeError, o: {
  title?: string; labels?: Readonly<Record<string, string>>; body?: Record<string, unknown>;
  notPermittedTitle: string; notPermittedMessage: string;
  /** The messages to consider (default: the error's own). */
  messages?: FrappeMessage[];
}): FrappeMessage[] {
  const own = o.title && !refusalTextsOf(error).includes(squash(o.title)) ? o.title : undefined;
  const swap = createDoctypeNameSwap(o.labels);
  const named = (m: FrappeMessage): FrappeMessage => ({ ...m, message: translateDoctypeNames(m.message, o.labels), ...(m.title ? { title: swap(m.title) } : {}) });
  const body = o.body ?? {};
  const shown = visibleMessages(o.messages ?? error.messages ?? []);
  if (error.kind === "permission" || error.status === 403) {
    const raw = typeof body._error_message === "string" && body._error_message.trim() ? body._error_message : undefined;
    const message = raw ?? (shown.length ? shown.map((m) => m.message).join("<br>") : error.message?.trim() ? error.message : o.notPermittedMessage);
    return [named({ title: o.notPermittedTitle, indicator: "red", message })];
  }
  if (!shown.length) return [named({ ...(own ? { title: own } : {}), indicator: "red", message: error.message })];
  return shown.map((m) => named({ ...m, ...(m.title ? {} : own ? { title: own } : {}), indicator: m.indicator || "red" }));
}


/** Kinds a person must read before going on (round-2 rule D-01..D-07): Desk's message dialog. Transient / server kinds
 *  (network, server, rate_limited, unavailable, too_large, session_expired) are not refusals: the caller's own error
 *  state, a toast, a retry. */
/** 0.11.0 (DEDUP R12, one decision): kinds a FORM resolves in place rather than in the refusal dialog — a timestamp
 *  conflict shows the form's inline "Reload" box (Desk-like). `createRefusalDialogs` keeps the error for these
 *  (`keepsFormDetail`) so the form can still show it. */
export const FORM_INLINE_KINDS: readonly FrappeErrorKind[] = ["timestamp"];

/** Is this a blocking refusal that a FORM shows in the refusal dialog (blocking, and not resolved in place)? */
export const isFormDialogRefusal = (e: unknown): boolean =>
  isBlockingRefusalError(e) && !FORM_INLINE_KINDS.includes((e as { kind?: FrappeErrorKind }).kind as FrappeErrorKind);

export const DEFAULT_BLOCKING_KINDS: readonly FrappeErrorKind[] = ["validation", "mandatory", "link", "duplicate", "timestamp", "permission", "not_found", "csrf"];

/**
 * THE classifier (merged rc.4 + dev.11): does this error open the message dialog? By the error's KIND, never its text —
 * duck-typed, so an error from another copy of the package counts. An app's own refusal without a kind but with its
 * sentences (`{ messages: string[] }`, Sear's shape) counts too. Plain `Error`s and strings do not.
 */
export function isBlockingRefusalError(e: unknown, kinds: readonly FrappeErrorKind[] = DEFAULT_BLOCKING_KINDS): boolean {
  if (!e || typeof e !== "object") return false;
  const kind = (e as { kind?: unknown }).kind;
  if (typeof kind === "string") return kinds.includes(kind as FrappeErrorKind);
  const own = (e as { messages?: unknown }).messages;
  return !(e instanceof Error && !Array.isArray(own)) && Array.isArray(own) && own.length > 0;
}
