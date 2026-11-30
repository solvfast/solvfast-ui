/**
 * rc.4 (R3 loading delay, cause 3) — the DocType bundle `getdoctype` returns, kept in `localStorage` between page loads
 * and revalidated the way Desk does (`frappe.model.with_doctype` → `getdoctype(doctype, cached_timestamp)`, load.py:
 * the server answers "use_cache" when the meta's `modified` is unchanged). A list then builds its first row request from
 * the stored meta at once — one round trip earlier — while the meta is revalidated beside it; a changed meta replaces it.
 * Keyed by user + language + DocType; at most `MAX_ENTRIES` DocTypes (oldest dropped); entries over `MAX_BYTES` are not
 * stored; any storage error (private mode, quota) leaves the network path as before. Never stores documents or rows.
 */
const PREFIX = "sf-meta:v1:";
const INDEX = "sf-meta:v1:index";
const MAX_ENTRIES = 30;
const MAX_BYTES = 750_000;

export interface CachedBundle<B> { modified: string; bundle: B; at: number }

const store = (): Storage | null => { try { return typeof localStorage === "undefined" ? null : localStorage; } catch { return null; } };
export const metaCacheKey = (user: string | undefined, language: string, doctype: string) => `${PREFIX}${user ?? ""}:${language}:${doctype}`;

export function readMetaCache<B>(key: string): CachedBundle<B> | undefined {
  const s = store(); if (!s) return undefined;
  try { const v = JSON.parse(s.getItem(key) ?? "null") as CachedBundle<B> | null; return v && typeof v.modified === "string" && v.bundle ? v : undefined; } catch { return undefined; }
}

export function writeMetaCache<B>(key: string, modified: string, bundle: B): void {
  const s = store(); if (!s || !modified) return;
  try {
    const body = JSON.stringify({ modified, bundle, at: Date.now() } satisfies CachedBundle<B>);
    if (body.length > MAX_BYTES) return;
    const index = (JSON.parse(s.getItem(INDEX) ?? "[]") as string[]).filter((k) => k !== key);
    index.push(key);
    while (index.length > MAX_ENTRIES) { const old = index.shift(); if (old) s.removeItem(old); }
    s.setItem(key, body);
    s.setItem(INDEX, JSON.stringify(index));
  } catch { /* storage unavailable or full: no cache */ }
}

/** Forget every stored meta (e.g. on logout). */
export function clearMetaCache(): void {
  const s = store(); if (!s) return;
  try { for (const k of JSON.parse(s.getItem(INDEX) ?? "[]") as string[]) s.removeItem(k); s.removeItem(INDEX); } catch { /* ignore */ }
}
