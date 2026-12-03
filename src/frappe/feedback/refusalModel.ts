/**
 * The content of a refused action's dialog — pure (no React, no provider), shared by `createRefusalDialogs` (rc.4) and
 * the message host's `showError` (dev.11) so both say the same thing the same way.
 */
import { visibleMessages } from "../client";
import type { FrappeError } from "../client";
import type { FrappeMessage } from "../contract";
import { htmlToText } from "./ServerHtml";
import { createDoctypeNameSwap, translateDoctypeNames } from "./doctypeNames";

const squash = (x: string) => x.replace(/\s+/g, " ").trim();

/** The plain sentences a person reads for this error (HTML stripped, whitespace squashed) — Studio's `refusalTexts`. */
export function refusalTextsOf(error: FrappeError): string[] {
  const shown = visibleMessages(error.messages ?? []).map((m) => squash(htmlToText(m.message))).filter(Boolean);
  return error.status === 403 || !shown.length ? [squash(error.message ?? "")] : shown;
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

