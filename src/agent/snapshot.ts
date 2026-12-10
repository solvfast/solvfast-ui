/** FR-CTX-05/06/08 and §5.2: the `context_v1` snapshot — redacted, trimmed and held under the token cap — and its diff. */
import type { AgentFormState, AgentListState, ContextSnapshotV1 } from "./types";
import { displayValue, trimText } from "./redact";

export const TOKEN_CAP = 1000;

/** Rough token count: Latin text ~4 characters a token, Arabic and other scripts ~2.5 (kept on the safe side). */
export function estimateTokens(value: unknown): number {
  const s = typeof value === "string" ? value : JSON.stringify(value);
  let latin = 0;
  for (let i = 0; i < s.length; i++) if (s.charCodeAt(i) < 0x250) latin++;
  return Math.ceil(latin / 4 + (s.length - latin) / 2.5);
}

const isEmpty = (v: unknown) => v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0);

export function formSection(id: string, f: AgentFormState): NonNullable<ContextSnapshotV1["form"]> {
  const visible = f.fields.filter((x) => x.visible !== false);
  const filled: Record<string, string> = {};
  const missing: string[] = [];
  const errors: string[] = [];
  const tables: { id: string; label: string; rows: number }[] = [];
  for (const x of visible) {
    const label = trimText(x.label || x.name, 60);
    if (x.rows !== undefined || /^table/i.test(x.type)) {
      tables.push({ id: `${id}.${x.name}`, label, rows: x.rows ?? (Array.isArray(x.value) ? x.value.length : 0) });
      if (x.required && !(x.rows ?? (Array.isArray(x.value) ? x.value.length : 0))) missing.push(label);
      continue;
    }
    const shown = displayValue(x);
    if (shown !== null) filled[label] = shown;
    else if (x.required && isEmpty(x.value)) missing.push(label);
    if (x.error) errors.push(trimText(`${label}: ${x.error}`));
  }
  return {
    id, entity: f.entity, record: f.record ?? null, is_new: !!f.isNew, unsaved: !!f.unsaved, status: f.status ?? null,
    active_tab: f.activeTab ?? null, filled, missing_required: missing, errors,
    focused: f.focused ? `${id}.${f.focused}` : null, tables,
  };
}

export function listSection(id: string, l: AgentListState): ContextSnapshotV1["lists"][number] {
  return {
    id, entity: l.entity, rows: l.rowCount, total: l.total, selected: l.selected.length,
    filters: l.filters.slice(0, 10).map((c) => trimText(`${c.field} ${c.operator} ${c.value ?? ""}`, 80)),
    sort: l.sort ? `${l.sort.field} ${l.sort.dir}` : null,
  };
}

/** Holds the snapshot under `cap` tokens: drops `filled` values from the end, then old events, then extras; sets
 *  `truncated`. Returns a new object. */
export function capSnapshot(s: ContextSnapshotV1, cap = TOKEN_CAP): ContextSnapshotV1 {
  if (estimateTokens(s) <= cap) return s;
  const out: ContextSnapshotV1 = JSON.parse(JSON.stringify(s));
  out.truncated = true;
  if (out.form) {
    const keys = Object.keys(out.form.filled);
    while (keys.length && estimateTokens(out) > cap) delete out.form.filled[keys.pop()!];
  }
  while (out.events.length && estimateTokens(out) > cap) out.events.shift();
  if (estimateTokens(out) > cap) out.extra = {};
  if (out.form && estimateTokens(out) > cap) out.form.tables = out.form.tables.slice(0, 5);
  if (estimateTokens(out) > cap) out.lists = out.lists.slice(0, 2);
  if (out.form && estimateTokens(out) > cap) out.form.missing_required = out.form.missing_required.slice(0, 15);
  return out;
}

/** FR-CTX-08: only what changed since `prev` (top-level keys, and `form.filled` per field). `null` = nothing changed. */
export function diffSnapshot(prev: ContextSnapshotV1 | null, next: ContextSnapshotV1): Record<string, unknown> | null {
  if (!prev || prev.route !== next.route || prev.app !== next.app) return { ...next, diff: false };
  const out: Record<string, unknown> = {};
  for (const k of Object.keys(next) as (keyof ContextSnapshotV1)[]) {
    if (k === "form" && prev.form && next.form && prev.form.id === next.form.id) {
      const f: Record<string, unknown> = {};
      for (const [fk, fv] of Object.entries(next.form)) {
        if (fk === "filled") {
          const changed: Record<string, string | null> = {};
          const a = prev.form.filled, b = next.form.filled;
          for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) if (a[key] !== b[key]) changed[key] = b[key] ?? null;
          if (Object.keys(changed).length) f.filled = changed;
        } else if (JSON.stringify(fv) !== JSON.stringify((prev.form as Record<string, unknown>)[fk])) f[fk] = fv;
      }
      if (Object.keys(f).length) out.form = f;
      continue;
    }
    if (JSON.stringify(next[k]) !== JSON.stringify(prev[k])) out[k] = next[k];
  }
  delete out.v;
  return Object.keys(out).length ? { v: next.v, diff: true, route: next.route, ...out } : null;
}
