/** NFR-SEC-01: secret values never leave the page. Pure, framework-free. */
import type { AgentFieldState } from "./types";

export const REDACTED = "***";
export const MAX_TEXT = 120;

const SECRET_NAME = /(pass(word|wd|phrase)?|pwd|api[_-]?key|api[_-]?secret|secret|token|private[_-]?key|client[_-]?secret|otp|pin[_-]?code|credential)/i;
const SECRET_TYPES = new Set(["password"]);
const RICH_TYPES = new Set(["text editor", "html editor", "html", "markdown editor", "code", "rich text", "json"]);
const ATTACH_TYPES = new Set(["attach", "attach image", "image", "signature", "file"]);

/** True for a field whose value is never sent or read by the agent. */
export function isSensitive(f: Pick<AgentFieldState, "name" | "type" | "sensitive" | "label">): boolean {
  if (f.sensitive) return true;
  if (SECRET_TYPES.has(String(f.type || "").toLowerCase())) return true;
  return SECRET_NAME.test(f.name || "") || SECRET_NAME.test(String(f.label || "").replace(/\s+/g, "_"));
}

export function trimText(s: string, max = MAX_TEXT): string {
  const one = s.replace(/\s+/g, " ").trim();
  return one.length > max ? `${one.slice(0, max - 1)}…` : one;
}

const plain = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ");

/** The value as the snapshot shows it: `***` for secrets, a description for rich text and attachments, row counts for
 *  tables, everything else as text cut at 120 characters. `null` = empty (left out of `filled`). */
export function displayValue(f: AgentFieldState): string | null {
  const type = String(f.type || "").toLowerCase();
  if (f.rows !== undefined || type === "table" || type === "table multiselect") return null;
  const v = f.value;
  if (v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0)) return null;
  if (isSensitive(f)) return REDACTED;
  if (type === "check") return v ? "Yes" : "No";
  if (RICH_TYPES.has(type)) return `[rich text, ${plain(String(v)).trim().length} chars]`;
  if (ATTACH_TYPES.has(type)) return Array.isArray(v) ? `[${v.length} attachments]` : "[1 attachment]";
  if (typeof v === "object") {
    try { return trimText(JSON.stringify(v)); } catch { return "[object]"; }
  }
  return trimText(String(v));
}

/** Deep copy of params with secret-looking keys masked (audit lines, confirmation cards). */
export function redactParams(value: unknown, depth = 0): unknown {
  if (depth > 6 || value === null || typeof value !== "object") return typeof value === "string" ? trimText(value, 200) : value;
  if (Array.isArray(value)) return value.slice(0, 50).map((v) => redactParams(v, depth + 1));
  return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([k, v]) =>
    [k, SECRET_NAME.test(k) ? REDACTED : redactParams(v, depth + 1)]));
}
