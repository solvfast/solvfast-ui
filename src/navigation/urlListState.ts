/**
 * URL list state — a list's filters, search, sort, view, page and page length in the page URL, both ways, so that a
 * refresh restores the list, Back / Forward restore exactly what was on screen, and a shared URL reproduces it.
 *
 * Format (query string; parameters that are not the list's are kept as they are):
 *  - filters: the filter codec's own pairs. The Frappe codec (`frappeUrlFilterCodec`, `src/frappe/list/urlListState.ts`)
 *    writes Desk's list route format (`?status=Open&priority=["!=","Low"]`, `urlFilters.ts`), validated against the
 *    DocType's meta on read; `simpleUrlFilterCodec(fields)` does the same for a client list's known fields.
 *  - `_q` search text · `_sort` "<field> asc|desc" · `_view` the view ("report", "kanban", …) · `_page` 1-based page ·
 *    `_size` page length. The underscore keeps them apart from DocType fieldnames (Desk's filter keys).
 * Only list state is written: never a secret, a token or a record's values. Values are bounded on read (search ≤ 200
 * characters, page 1…100000, sort field known to the codec, view a lowercase word) — anything else is ignored.
 *
 * History: refinements of the same list (typing, a filter, sort, paging) REPLACE the entry (no history spam); a "new
 * list" navigation is the caller's `push`. `useUrlListState` reports a `generation` that changes only when the URL
 * changed under the list (Back / Forward, a link) — not after its own writes — so a list can re-read the URL then.
 */
import * as React from "react";
import type { FilterQuery } from "../list/model/filters";
import type { SortState } from "../list/model/sort";
import { useAdapterOrBrowser, useNavigationLocation } from "./NavigationProvider";

/** How filters travel in the URL. `parse` validates (unknown keys are ignored, never trusted); `isFilterKey` tells the
 *  list's own parameters apart from the app's (`?tab=…` is kept). */
export interface UrlFilterCodec {
  parse(params: URLSearchParams): { query: FilterQuery; ignored: string[] };
  /** The filter pairs of `query` (null: not writable, e.g. an OR query → the filter parameters are removed). */
  serialize(query: FilterQuery): [string, string][] | null;
  isFilterKey(key: string): boolean;
  /** Fields the sort may name (default: any field-like name). */
  isSortField?(field: string): boolean;
}

export interface UrlListKeys { search: string; sort: string; view: string; page: string; pageSize: string }
export const URL_LIST_KEYS: UrlListKeys = { search: "_q", sort: "_sort", view: "_view", page: "_page", pageSize: "_size" };

export interface UrlListState {
  query: FilterQuery;
  search: string;
  sort: SortState | null;
  view: string | null;
  /** 0-based (the URL is 1-based). */
  page: number;
  pageSize: number | null;
  /** Keys that were present but not used (unknown fields, bad values). */
  ignored: string[];
}
export type UrlListStateInput = Partial<Omit<UrlListState, "ignored">>;

const MAX_SEARCH = 200;
const FIELD = /^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_ ]*)?$/;
const VIEW = /^[a-z][a-z-]{0,30}$/;
const params = (search: string) => new URLSearchParams(search.startsWith("?") ? search.slice(1) : search);
const keysOf = (k?: Partial<UrlListKeys>): UrlListKeys => ({ ...URL_LIST_KEYS, ...k });

/** The list state a query string carries. */
export function parseUrlListState(search: string, codec: UrlFilterCodec | null, keyOverrides?: Partial<UrlListKeys>, opts: { views?: readonly string[] } = {}): UrlListState {
  const k = keysOf(keyOverrides);
  const p = params(search);
  const own = new Set(Object.values(k));
  const filterParams = new URLSearchParams();
  for (const [key, value] of p.entries()) if (!own.has(key)) filterParams.append(key, value);
  const parsed = codec ? codec.parse(filterParams) : { query: { conjunction: "and" as const, conditions: [] }, ignored: [] };
  const ignored = [...parsed.ignored];
  const q = p.get(k.search);
  const searchText = q && q.length <= MAX_SEARCH ? q : "";
  if (q && !searchText) ignored.push(k.search);
  let sort: SortState | null = null;
  const rawSort = p.get(k.sort);
  if (rawSort) {
    const [field, dir = "desc"] = rawSort.trim().split(/\s+/);
    const ok = !!field && FIELD.test(field) && (dir === "asc" || dir === "desc") && (codec?.isSortField ? codec.isSortField(field) : true);
    if (ok) sort = { key: field!, dir: dir as "asc" | "desc" }; else ignored.push(k.sort);
  }
  const rawView = p.get(k.view);
  const view = rawView && VIEW.test(rawView) && (!opts.views || opts.views.includes(rawView)) ? rawView : null;
  if (rawView && !view) ignored.push(k.view);
  const rawPage = p.get(k.page);
  const pageNum = rawPage && /^\d{1,6}$/.test(rawPage) ? Number(rawPage) : NaN;
  const page = pageNum >= 1 && pageNum <= 100000 ? pageNum - 1 : 0;
  if (rawPage && !(pageNum >= 1 && pageNum <= 100000)) ignored.push(k.page);
  const rawSize = p.get(k.pageSize);
  const sizeNum = rawSize && /^\d{1,5}$/.test(rawSize) ? Number(rawSize) : NaN;
  const pageSize = sizeNum >= 1 && sizeNum <= 10000 ? sizeNum : null;
  if (rawSize && pageSize === null) ignored.push(k.pageSize);
  return { query: parsed.query, search: searchText, sort, view, page, pageSize, ignored };
}

/**
 * The query string (`"?…"` or `""`) for `next` over `current`: the app's own parameters are kept in order; the list's
 * parameters given in `next` are replaced (an omitted part keeps its current value). Defaults are not written (page 1,
 * empty search, `defaults.sort` / `defaults.pageSize` / `defaults.view`), so a plain list keeps a plain URL.
 */
export function listStateToSearch(
  next: UrlListStateInput, current: string, codec: UrlFilterCodec | null,
  opts: { keys?: Partial<UrlListKeys>; defaults?: { sort?: SortState | null; pageSize?: number; view?: string } } = {},
): string {
  const k = keysOf(opts.keys);
  const cur = params(current);
  const own = new Set(Object.values(k));
  const out = new URLSearchParams();
  // the app's parameters first, in order (neither the list's own keys nor filter keys)
  for (const [key, value] of cur.entries()) if (!own.has(key) && !(codec?.isFilterKey(key))) out.append(key, value);
  // filters: the new query, else the current filter pairs as they are
  if (next.query && codec) { for (const [key, value] of codec.serialize(next.query) ?? []) out.append(key, value); }
  else if (codec) for (const [key, value] of cur.entries()) if (!own.has(key) && codec.isFilterKey(key)) out.append(key, value);
  const put = (key: string, value: string | null) => { if (value !== null && value !== "") out.set(key, value); };
  const keep = (key: string) => cur.get(key);
  const search = next.search !== undefined ? next.search.slice(0, MAX_SEARCH) : keep(k.search);
  put(k.search, search && search.trim() ? search : null);
  const sort = next.sort !== undefined ? next.sort : undefined;
  const d = opts.defaults ?? {};
  if (sort === undefined) put(k.sort, keep(k.sort));
  else put(k.sort, sort && sort.key && !(d.sort && d.sort.key === sort.key && d.sort.dir === sort.dir) ? `${sort.key} ${sort.dir}` : null);
  const view = next.view !== undefined ? next.view : keep(k.view);
  put(k.view, view && view !== (d.view ?? "list") ? view : null);
  const page = next.page !== undefined ? next.page : (Number(keep(k.page)) || 1) - 1;
  put(k.page, page > 0 ? String(page + 1) : null);
  const size = next.pageSize !== undefined ? next.pageSize : Number(keep(k.pageSize)) || null;
  put(k.pageSize, size && size !== d.pageSize ? String(size) : null);
  const s = out.toString();
  return s ? `?${s}` : "";
}

/** A stable signature of the list part of a query string (order-insensitive), to compare URLs. */
export function listSignature(search: string, codec: UrlFilterCodec | null, keyOverrides?: Partial<UrlListKeys>): string {
  const k = keysOf(keyOverrides);
  const own = new Set(Object.values(k));
  return [...params(search).entries()].filter(([key]) => own.has(key) || !!codec?.isFilterKey(key))
    .map(([key, v]) => `${key}=${v}`).sort().join("&");
}

/**
 * Filters as `field=value` (equals) or `field=["op","value"]` for a client list's known fields — the same shape as Desk's
 * routes. Unknown fields and unreadable values are ignored on read.
 */
export function simpleUrlFilterCodec(fields: readonly string[]): UrlFilterCodec {
  const known = new Set(fields);
  return {
    isFilterKey: (key) => known.has(key),
    isSortField: (f) => known.has(f),
    parse(p) {
      const conditions: FilterQuery["conditions"] = [];
      const ignored: string[] = [];
      let i = 0;
      for (const [key, raw] of p.entries()) {
        if (!known.has(key)) continue;
        if (raw.startsWith("[") && raw.endsWith("]")) {
          try {
            const v: unknown = JSON.parse(raw);
            if (Array.isArray(v) && typeof v[0] === "string" && v.length >= 2) { conditions.push({ id: `url${i++}`, field: key, operator: v[0] as never, value: String(v[1] ?? "") }); continue; }
          } catch { /* ignored below */ }
          ignored.push(key); continue;
        }
        conditions.push({ id: `url${i++}`, field: key, operator: "equals", value: raw });
      }
      return { query: { conjunction: "and", conditions }, ignored };
    },
    serialize(query) {
      if (query.conjunction === "or" && query.conditions.length > 1) return null;
      return query.conditions.filter((c) => known.has(c.field)).map((c) => [c.field, c.operator === "equals" ? c.value : JSON.stringify([c.operator, c.value])]);
    },
  };
}

export interface UseUrlListStateOptions {
  /** How filters travel (`frappeUrlFilterCodec(meta)` for a Frappe list). null / undefined: filters are not read or written
   *  — e.g. while the meta is loading; `state` is then undefined. */
  codec?: UrlFilterCodec | null;
  /** Default true. False: nothing is read or written. */
  enabled?: boolean;
  keys?: Partial<UrlListKeys>;
  /** Views the URL may select (others are ignored). */
  views?: readonly string[];
  /** Values not written to the URL (so a default list keeps a clean URL). */
  defaults?: { sort?: SortState | null; pageSize?: number; view?: string };
}

export interface UrlListStateApi {
  enabled: boolean;
  /** The list state in the current URL (undefined while there is no codec or when disabled). */
  state: UrlListState | undefined;
  /** Changes when the URL's list part changed under the list (Back / Forward / a link) — not after `write`. */
  generation: number;
  /** Write the list state: `replace` (default) for a refinement; `push: true` for a "new list" navigation. */
  write(next: UrlListStateInput, opts?: { push?: boolean }): void;
  /** The in-app URL of the list in this state (a shareable link). */
  hrefFor(next: UrlListStateInput): string;
}

/**
 * The list ⇄ URL hook. Reads and writes through the `NavigationProvider`'s adapter (else a shared History API adapter);
 * writes with `replace` unless asked to push.
 */
export function useUrlListState(o: UseUrlListStateOptions = {}): UrlListStateApi {
  const enabled = o.enabled !== false && typeof window !== "undefined";
  const nav = useAdapterOrBrowser().adapter;
  const loc = useNavigationLocation();
  const codec = o.codec ?? null;
  const keyId = JSON.stringify(o.keys ?? {});
  const viewsId = (o.views ?? []).join(",");
  const sig = listSignature(loc.search, codec, o.keys);
  const state = React.useMemo(
    () => (enabled && codec ? parseUrlListState(loc.search, codec, o.keys, { views: o.views }) : undefined),
    [enabled, codec, loc.search, keyId, viewsId], // eslint-disable-line react-hooks/exhaustive-deps
  );
  // generation: bump when the list part of the URL changes and it was not one of our own writes. Derived with state
  // (no ref mutation during render), so StrictMode's double render counts a change once.
  const written = React.useRef<string | null>(null); // the latest write not yet seen in the location
  const [track, setTrack] = React.useState({ sig, gen: 0 });
  const gen = track.sig === sig ? track.gen : written.current === sig ? track.gen : track.gen + 1;
  if (track.sig !== sig) setTrack({ sig, gen });
  React.useEffect(() => { if (written.current === track.sig) written.current = null; }, [track.sig]);
  const defaultsId = JSON.stringify(o.defaults ?? {});
  const hrefFor = React.useCallback((next: UrlListStateInput) => {
    const l = nav ? nav.getLocation() : { pathname: "/", search: "", hash: "" };
    return `${l.pathname}${listStateToSearch(next, l.search, codec, { keys: o.keys, defaults: o.defaults })}${l.hash}`;
  }, [nav, codec, keyId, defaultsId]); // eslint-disable-line react-hooks/exhaustive-deps
  const write = React.useCallback((next: UrlListStateInput, w?: { push?: boolean }) => {
    if (!enabled || !nav) return;
    const l = nav.getLocation();
    const search = listStateToSearch(next, l.search, codec, { keys: o.keys, defaults: o.defaults });
    if (search === l.search || (search === "" && l.search === "?")) return;
    written.current = listSignature(search, codec, o.keys);
    const href = `${l.pathname}${search}${l.hash}`;
    if (nav) nav.navigate(href, { replace: !w?.push });
  }, [enabled, nav, codec, keyId, defaultsId]); // eslint-disable-line react-hooks/exhaustive-deps
  return { enabled, state, generation: gen, write, hrefFor };
}
