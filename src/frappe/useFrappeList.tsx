/**
 * useFrappeMeta / useFrappeList — the List View in server mode over a Frappe DocType (Sear hooks/useDataGrid.ts,
 * whose Frappe path had never run). `useFrappeList` returns the props to spread onto `ListView`: it builds the
 * request from the list's state (query.ts), fetches rows and the count with the SAME filters, loads grouped lists in
 * chunks with "Load more" (rule C1), and explains narrowed search (rule C2).
 */
import * as React from "react";
import { invalidateListAndCount } from "./services/cache";
import { keepPreviousData, useInfiniteQuery, useQueries, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { fieldOf, mergeColumns, type ColumnDef } from "../list/model/columns";
import type { GroupByOption } from "../list/model/group";
import type { FilterField, FilterQuery, FiscalYear } from "../list/model/filters";
import type { LoadOptions } from "../list/parts/FilterBuilder";
import type { ListQueryState } from "../list/useListState";
import { loc, type Localized } from "../lib/localized";
import { useLocale } from "../theme/ThemeProvider";
import { toMetaBundle, type DocMeta, type FrappeClient } from "./client";
import { useFrappeClient, useFrappeSettings } from "./FrappeProvider";
import { buildFrappeListMeta, restrictMetaToReadable, type ListDocMeta } from "./meta";
import { buildListRequest, type FrappeFilter } from "./query";
import { coloursFor, ListCount, parseTags, RowActivity, rowMetaColumns, SelectCell, semanticPill, type SelectColoursOption } from "./list/cells";
import { StatusBadge } from "../record/StatusBadge";
import { FrappeErrorState } from "./feedback/FrappeErrorState";
import { Clock, RefreshCw } from "lucide-react";
import { Button } from "../primitives/button";
import { datetimeEpoch, formatValue, type FormatContext } from "./services/format";
import { useFormatContext } from "./FrappeProvider";
import { frappeKeys, type DocPerm, type MetaBundle, type RealtimePort } from "./contract";
import { useListRealtime } from "./list/realtime";
import { rolePermissions } from "./services/permissions";
import { getIndicator as indicatorOf, hasIndicator, indicatorFields, indicatorWorkflowFromMeta, type IndicatorConfig, type IndicatorWorkflow } from "./list/indicator";
import { commentCount, COUNT_UPPER_BOUND, reportviewCount, reportviewGet, type ReportviewUser } from "./list/reportview";
import { applyColumnSettings, capDefaultColumns, deskColumnLimit, fetchListSettings, listedFields, type ListViewSettings } from "./list/settings";
import { parseUrlFilters, type ParsedUrlFilters } from "./list/urlFilters";
import { useFrappeUrlListState } from "./list/urlListState";
import { reportExportFields } from "./list/reportExport";
import { deskSlug } from "./search/awesomebar";
import { DefaultCell } from "../list/parts/ListTable";
import { Badge } from "../primitives/badge";
import { useFrappeTranslate } from "./services/useTranslate";
import { metaCacheKey, readMetaCache, writeMetaCache } from "./list/metaCache";
import { intlLocale } from "../lib/intlLocale";

/**
 * Desk's width-based column limit (`list_view.js:433-444`: 4 at ≤ 1366 px, 10 at ≥ 1920 px, else 6), following the
 * window: it re-renders only when the width crosses one of those bounds (Desk reads `innerWidth` once per setup; the
 * package keeps up with a resize). Without a window (SSR) and during hydration: 6.
 */
function useDeskColumnLimit(enabled: boolean): number {
  const subscribe = React.useCallback((notify: () => void) => {
    if (!enabled || typeof window === "undefined") return () => {};
    window.addEventListener("resize", notify);
    return () => window.removeEventListener("resize", notify);
  }, [enabled]);
  return React.useSyncExternalStore(subscribe, () => deskColumnLimit(typeof window === "undefined" ? undefined : window.innerWidth), () => deskColumnLimit(undefined));
}

/** `getdoctype`: the DocType first, then its child-table DocTypes; plus the user's saved `user_settings` (JSON string). */
type DocTypeBundle = { meta: ListDocMeta; children: Record<string, DocMeta>; userSettings: Record<string, unknown> };
export async function loadDocTypeBundle(client: FrappeClient, doctype: string, cached?: { modified: string; bundle: DocTypeBundle }): Promise<DocTypeBundle> {
  const res = await client.call("frappe.desk.form.load.getdoctype", cached ? { doctype, cached_timestamp: cached.modified } : { doctype });
  // rc.4: Desk's revalidation — the meta is unchanged (load.py getdoctype → "use_cache"); user_settings are always fresh
  if (cached && res.message === "use_cache") {
    let us: Record<string, unknown> = cached.bundle.userSettings;
    try { const raw = res.user_settings; const p = typeof raw === "string" ? JSON.parse(raw || "{}") : raw; if (p && typeof p === "object") us = p as Record<string, unknown>; } catch { /* keep */ }
    return { ...cached.bundle, userSettings: us };
  }
  // 0.12.0 final (dedup "getdoctype meta loaded under two cache keys"): the ONE split of a getdoctype answer — the
  // record's toMetaBundle (the DocType, its child tables by name, the missing-meta error). The list keeps the DocType's
  // own `__messages` only (a top-level `__messages` is not folded in, as before), plus user_settings and revalidation.
  const split = toMetaBundle(doctype, { ...res, __messages: undefined });
  const meta = split.meta as unknown as ListDocMeta;
  let userSettings: Record<string, unknown> = {};
  try { const raw = res.user_settings; const p = typeof raw === "string" ? JSON.parse(raw || "{}") : raw; if (p && typeof p === "object") userSettings = p as Record<string, unknown>; } catch { /* ignore */ }
  return { meta, children: split.children as unknown as Record<string, DocMeta>, userSettings };
}

export function useFrappeMeta(doctype: string, opts: { client?: FrappeClient; /** Desk's `frappe.boot.nested_set_doctypes` (Link targets that are trees). */ treeDoctypes?: readonly string[]; /** rc.4: keep the meta between page loads (localStorage, revalidated). Default true. */ metaCache?: boolean } = {}) {
  const fallback = useFrappeClient();
  const client = opts.client ?? fallback;
  const { t } = useLocale();
  // rc.4 (R3 loading delay, cause 3): the meta stored by an earlier visit starts the list at once (initialData, stale:
  // revalidated immediately with `cached_timestamp`). `metaCache: false` turns it off.
  const { language } = useLocale();
  const cacheOn = opts.metaCache !== false;
  const cacheKey = metaCacheKey(useFrappeSettings().session?.user, language, doctype);
  const stored = React.useMemo(() => (cacheOn ? readMetaCache<DocTypeBundle>(cacheKey) : undefined), [cacheOn, cacheKey]);
  const q = useQuery({
    queryKey: frappeKeys.listMeta(doctype),
    queryFn: async () => {
      const b = await loadDocTypeBundle(client, doctype, stored);
      if (cacheOn) writeMetaCache(cacheKey, String((b.meta as { modified?: unknown }).modified ?? ""), b);
      return b;
    },
    staleTime: 5 * 60_000,
    ...(stored ? { initialData: stored.bundle, initialDataUpdatedAt: 0 } : {}),
  });
  // permlevel: with the session's roles, fields at a level the user cannot read are dropped (restrictMetaToReadable)
  const roles = useFrappeSettings().session?.roles;
  const readable = React.useMemo(() => {
    if (!q.data) return undefined;
    const perms = (q.data.meta as { permissions?: DocPerm[] }).permissions;
    const levels = roles && perms ? rolePermissions(perms, roles).levels : undefined;
    return restrictMetaToReadable(q.data.meta, q.data.children, levels);
  }, [q.data, roles]);
  const treeKey = (opts.treeDoctypes ?? []).join("\u0000");
  // Run 1 B-61: the list layer consults the provider's translations (and the meta's own __messages), as the form does
  const rawBundle = React.useMemo<MetaBundle | undefined>(() => (q.data ? ({ doctype, meta: q.data.meta, children: q.data.children } as unknown as MetaBundle) : undefined), [q.data, doctype]);
  const translate = useFrappeTranslate(rawBundle);
  const meta = React.useMemo(() => (readable ? buildFrappeListMeta(readable.meta, t, readable.children, { treeDoctypes: treeKey ? treeKey.split("\u0000") : [], translate }) : undefined), [readable, t, treeKey, translate]);
  // plain types only: React Query's own types live in @tanstack/query-core, which consumers may not be able to resolve
  const refetch = React.useCallback(async (): Promise<void> => { await q.refetch(); }, [q]);
  const bundle = rawBundle;
  return { meta, bundle, doc: q.data?.meta, userSettings: q.data?.userSettings, loading: q.isPending, error: q.error as Error | null, refetch, translate };
}

/** After the app writes (insert, delete, update), reload a DocType's lists and counts — or every Frappe list. */
export async function invalidateFrappeList(queryClient: QueryClient, doctype?: string): Promise<void> {
  // 0.11.0 final acceptance (DEDUP L1): the one cache-invalidation implementation
  return invalidateListAndCount(queryClient, doctype);
}

/** Link-field options from Frappe's own link search (`frappe.desk.search.search_link`). */
export function frappeLinkSearch(client: FrappeClient, referenceDoctype?: string): LoadOptions {
  return async (field: FilterField, text: string) => {
    if (!field.link_doctype) return [];
    const res = await client.searchLink(field.link_doctype, text, { referenceDoctype });
    return res.map((r) => ({ value: r.value, label: r.label || r.value }));
  };
}

export interface FrappeListOptions<T> {
  doctype: string;
  /** Curated columns; the DocType's other fields are added after them (hidden unless `in_list_view`). */
  columns?: ColumnDef<T>[];
  /** Always AND-ed into every request (e.g. a project scope). Changing them clears the selection. */
  baseFilters?: FrappeFilter[];
  /** Search these fields. Default: title field + the DocType's search fields + ID. */
  searchFields?: string[];
  /** Fields offered in "Group by" (opt-in). */
  groupByFields?: string[];
  /** Grouped lists load this many rows at a time. Default 200. */
  chunkSize?: number;
  /** Default 20. */
  pageSize?: number;
  /** Labels for the DocType's fields (DocField labels come as defined on the server, untranslated). A curated column's
   *  label also names its field in filters and search. */
  fieldLabels?: Record<string, Localized>;
  client?: FrappeClient;
  /** "Fiscal Year" in the date filters. Default: the site's Fiscal Year records when it has them (ERPNext), read as the
   *  logged-in user; `false` = never offer it. */
  fiscalYears?: FiscalYear[] | false;
  /**
   * Row metadata columns Desk draws (indicator, assignees, comment count, likes). Default: offered in the column
   * manager, hidden at first (0.3.x lists look as before). `true`: shown by default. `false`: none. An object turns
   * single columns off (`false`) or shows them by default (`true`, 0.7.0-dev.17); the rest stay offered, hidden.
   */
  rowMeta?: boolean | { indicator?: boolean; assignees?: boolean; comments?: boolean; likes?: boolean; tags?: boolean };
  /** Run 1 (B-02, Desk list_view.js:1062-1103): the Subject cell is a link to the document — default Desk's form URL
   *  `/app/<doctype-slug>/<name>`; a function gives the app's URL; `false` = no link. A plain click still opens the row
   *  in the app (`onRowClick`); Ctrl/⌘ / middle click opens a new tab. */
  formHref?: false | ((name: string, row: Record<string, unknown>) => string);
  /**
   * The DocType's Workflow, for the indicator. Default: derived from the DocType's active Workflow (getdoctype's
   * `__workflow_docs`, `indicatorWorkflowFromMeta`) as Desk's `frappe.workflow.setup` does; `false` = never show the
   * workflow state (status / docstatus only).
   */
  workflow?: IndicatorWorkflow | false;
  /** `listview_settings.get_indicator` equivalent. */
  getIndicator?: IndicatorConfig["getIndicator"];
  /** Read List View Settings (`get_list_settings`). Default true. */
  listSettings?: boolean;
  /** Site / user formats for `formatValue` (number format, currency, date format …). Default: the provider's `formatContext`. */
  formatContext?: FormatContext;
  /**
   * Link targets that are trees (nested set): their Link fields offer Descendants Of / Ancestors Of … (Desk reads
   * `frappe.boot.nested_set_doctypes`, `filter.js:440-446`; a React page has no boot). The DocType itself and its child
   * tables are detected from their metas (an `lft` field or `is_tree`).
   */
  treeDoctypes?: string[];
  /**
   * Desk's default columns (opt-in, default false = the 0.4.0-dev columns): without curated `columns`, cap them as Desk
   * does (`list_view.js:375-457`) — List View Settings `total_fields`, else 4 slots at a window ≤ 1366 px, 6 by
   * default, 10 at ≥ 1920 px, following the window as it is resized — counted as `capDefaultColumns` documents
   * (Subject, Desk's hidden Tag slot, the Status slot, then fields), and append the ID column when the DocType has a
   * `title_field` other than `name`. Curated `columns` are never capped by width.
   */
  columnLimit?: boolean;
  /** With `columnLimit`: Desk's `listview_settings.hide_name_column` — no ID column after the capped ones (list_view.js:446-457). */
  hideNameColumn?: boolean;
  /**
   * Filters in the page URL, as Desk's list routes (`?status=Open&priority=["!=","Low"]`; `list/urlFilters.ts`). Opt-in.
   * `read`: at mount, the URL's filters replace the restored ones (list_view.js:559-571, 2130-2183) — keys that are not
   * fields of the DocType are ignored, never sent; `routeOptions` (Desk's `frappe.route_options`) is read when the query
   * string is empty. `write`: the current filters are written back with `history.replaceState` (list_view.js:1664-1696),
   * other query parameters kept. `true` = both. Never on the server (no `window`).
   */
  urlFilters?: boolean | { read: boolean; write: boolean; routeOptions?: Record<string, unknown> };
  /**
   * 0.11.0-rc.4 (R3): the whole list state in the URL — Desk's filter pairs plus `_q` search, `_sort` "field asc|desc",
   * `_page` (1-based), `_size` page length (`src/navigation/urlListState.ts`). Refresh restores it, Back / Forward restore
   * it exactly (the list restarts from the URL), refinements REPLACE the history entry, a shared URL reproduces the list.
   * Through the `NavigationProvider`'s adapter (else the History API). Keys that are not fields are ignored, never sent.
   * Implies `urlFilters`. Default off.
   */
  urlState?: boolean;
  /** rc.4 (R3 loading): keep the DocType's meta between page loads (localStorage per user / language, revalidated with
   *  `cached_timestamp` as Desk does) so a repeat visit asks for the rows at once. Default true; `false` = network only. */
  metaCache?: boolean;
  /**
   * 0.11.0-rc.3 (P36 DS-C1): Desk's `frappe.boot.link_title_doctypes` — Link targets whose DocType has
   * `show_title_field_in_link`. A Link column to one of them shows the linked record's title, as Desk's list
   * (list_view.js:227-245, 203-210, 814-817): the target's meta is read once, the rows ask `<link>.<title_field> as
   * <link>_<title_field>`, and the cell shows that title (the name when the title is empty; the name stays the value
   * filters and sorting use). Default: the provider's `linkTitleDoctypes` (FrappeProvider), else none — names, as before.
   */
  linkTitleDoctypes?: readonly string[];
  /**
   * 0.12.0-record.4: Select values (and a `status` / `priority` field) are drawn as Desk's coloured pill —
   * `frappe.utils.guess_colour` (list_view.js:866-872), a DocType State row for `status` — filterable on click. Default
   * true; `false` restores the neutral badge of record.3. record.5 (§7.5): a STATUS Link (a Link named `status` /
   * `priority`, or a Link to a "… Status" DocType) gets the same pill, with the linked record's title as its label when
   * the list shows titles; no other Link is coloured. A map `{ fieldname: { value: colour } }` adds the app's own colours
   * (any field it names; Desk's colour names: red, orange, green, blue, …).
   */
  selectColours?: SelectColoursOption;
  /** Refresh when a record of the DocType is saved (`list_update`). Default: the FrappeProvider's `realtime`; `false`:
   *  off. List View Settings "Disable Auto Refresh" turns it off too (Desk list_view.js:1479). */
  realtime?: RealtimePort | false;
  /** Changes arriving while this is true are dropped (FrappeListView: rows selected or a bulk operation running). */
  realtimePaused?: React.RefObject<boolean>;
  /** Quiet period before the refresh (ms). Default 2000, 15000 for large tables. */
  realtimeDebounceMs?: number;
}

type Row = Record<string, unknown>;
const parseJsonList = (v: unknown): string[] => { if (Array.isArray(v)) return v.map(String); try { const l = JSON.parse(String(v || "[]")) as unknown; return Array.isArray(l) ? l.map(String).filter(Boolean) : []; } catch { return []; } };
const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
/** A list still loading this long asks again for what it waits on; this long, it offers Reload instead of the skeleton. */
export const LIST_RETRY_MS = 3000;
export const LIST_SLOW_MS = 6000;

function ListSlowState({ message, action, onReload }: { message: string; action: string; onReload: () => void }) {
  return (
    <div role="status" data-list-slow className="flex items-center gap-3 rounded-lg border border-border bg-muted/40 p-4 text-sm">
      <Clock aria-hidden className="h-4 w-4 shrink-0 text-muted-foreground" />
      <p className="min-w-0 flex-1 text-start text-foreground">{message}</p>
      <Button size="sm" variant="outline" onClick={onReload}><RefreshCw aria-hidden />{action}</Button>
    </div>
  );
}

const USER_NAMES_KEY = ["sf-frappe", "user-full-names"];
/** A row-metadata column's key → its `rowMeta` option. */
const META_KEY: Record<string, string> = { __indicator: "indicator", _assign: "assignees", _comments: "comments", _liked_by: "likes", _user_tags: "tags" };

/**
 * record.5 (dedup "List View Settings query x3"): the one List View Settings query (`get_list_settings`, base_list.js:72-78)
 * under `frappeKeys.listSettings(doctype)` (`["sf-frappe", "list-settings", doctype]`) — the List, Report and Image views share the entry. `metaCache`
 * (the List view, rc.4 R3): the answer is kept with the meta (localStorage) and a repeat visit starts from it.
 */
export function useListViewSettings(client: FrappeClient, doctype: string, o: { enabled?: boolean; metaCache?: boolean } = {}) {
  const { language } = useLocale();
  const providerSettings = useFrappeSettings();
  const enabled = o.enabled !== false;
  const settingsKey = `${metaCacheKey(providerSettings.session?.user, language, doctype)}:list-settings`;
  const storedSettings = React.useMemo(() => (o.metaCache && enabled ? readMetaCache<{ value: ListViewSettings | null }>(settingsKey) : undefined), [settingsKey]); // eslint-disable-line react-hooks/exhaustive-deps
  return useQuery({
    queryKey: frappeKeys.listSettings(doctype),
    queryFn: async () => { const v = await fetchListSettings(client, doctype); if (o.metaCache) writeMetaCache(settingsKey, "settings", { value: v }); return v; },
    enabled, staleTime: 5 * 60_000,
    ...(storedSettings ? { initialData: storedSettings.bundle.value, initialDataUpdatedAt: 0 } : {}),
  });
}

export function useFrappeList<T = Row>(o: FrappeListOptions<T>) {
  const fallback = useFrappeClient();
  const client = o.client ?? fallback;
  const { t, language } = useLocale();
  const m = useFrappeMeta(o.doctype, { client, treeDoctypes: o.treeDoctypes, metaCache: o.metaCache });
  const meta = m.meta;
  // rc.4 (R3 loading, cause 3 — measured on a repeat visit): List View Settings are kept with the meta and revalidated,
  // so a repeat visit does not wait one more round trip for them before asking for the rows
  const settingsQ = useListViewSettings(client, o.doctype, { enabled: o.listSettings !== false, metaCache: o.metaCache !== false });
  const settings = settingsQ.data ?? null;
  const settingsReady = o.listSettings === false || !settingsQ.isPending;
  useListRealtime({ port: o.realtime, doctype: o.doctype, enabled: !settings?.disable_auto_refresh, isLargeTable: meta?.isLargeTable, suppressed: o.realtimePaused, debounceMs: o.realtimeDebounceMs });
  // DS-C1: link titles (Desk list_view.js:227-245) — the targets' metas, then `<link>.<title_field>` per Link field
  const providerLinkTitles = useFrappeSettings().linkTitleDoctypes;
  const linkTitleDoctypes = o.linkTitleDoctypes ?? providerLinkTitles;
  const linkTargets = React.useMemo(() => {
    if (!meta || !linkTitleDoctypes?.length) return [] as string[];
    return [...new Set(Object.values(meta.fieldDefs).filter((d) => d.fieldtype === "Link" && d.options && linkTitleDoctypes.includes(String(d.options))).map((d) => String(d.options)))];
  }, [meta, linkTitleDoctypes]);
  const targetMetas = useQueries({ queries: linkTargets.map((dt) => ({ queryKey: frappeKeys.listMeta(dt), queryFn: () => loadDocTypeBundle(client, dt), staleTime: 5 * 60_000, retry: false })) });
  const linkTitleKey = targetMetas.map((q) => (q.data ? `${q.data.meta.name}:${String(q.data.meta.title_field ?? "")}:${String((q.data.meta as { show_title_field_in_link?: unknown }).show_title_field_in_link ?? "")}` : "")).join("|");
  const linkTitleField = React.useMemo(() => {
    const byTarget = new Map<string, string>();
    for (const q of targetMetas) {
      const tm = q.data?.meta as { name: string; title_field?: string; show_title_field_in_link?: unknown } | undefined;
      if (tm && Number(tm.show_title_field_in_link ?? 0) && tm.title_field && tm.title_field !== "name") byTarget.set(tm.name, tm.title_field);
    }
    const out: Record<string, string> = {};
    for (const d of Object.values(meta?.fieldDefs ?? {})) if (d.fieldtype === "Link" && byTarget.has(String(d.options))) out[d.fieldname] = byTarget.get(String(d.options))!;
    return out;
  }, [linkTitleKey, meta]); // eslint-disable-line react-hooks/exhaustive-deps
  const [userInfo, setUserInfo] = React.useState<Record<string, ReportviewUser>>({});
  // rc.4 (R3 loading, cause 5): full names are shared by every list of the session (React Query cache), so a list opened
  // again — or another list naming the same users — does not ask again after its rows
  const namesQc = useQueryClient();
  const [userNames, setUserNamesState] = React.useState<Record<string, string>>(() => namesQc.getQueryData<Record<string, string>>(USER_NAMES_KEY) ?? {});
  const setUserNames = React.useCallback((up: (p: Record<string, string>) => Record<string, string>) => {
    setUserNamesState((p) => { const n = up(p); namesQc.setQueryData(USER_NAMES_KEY, { ...(namesQc.getQueryData<Record<string, string>>(USER_NAMES_KEY) ?? {}), ...n }); return n; });
  }, [namesQc]);
  // rc.4 (R3 loading delay, cause 1): link titles are looked up beside the rows ("<target>::<name>" → title), not joined
  // into the row request — the rows no longer wait for the link targets' metas
  const [linkTitles, setLinkTitles] = React.useState<Record<string, string>>({});
  const [exactCount, setExactCount] = React.useState(false);
  const providerFormat = useFormatContext();
  const formatCtx = React.useMemo<FormatContext>(() => ({ checkLabels: { yes: t("yes"), no: t("no") }, ...providerFormat, ...o.formatContext }), [providerFormat, o.formatContext, t]);

  // a field's label: the app's `fieldLabels`, else the label of a curated column showing that field, else the DocType's
  const curatedLabel = React.useMemo(() => new Map((o.columns ?? []).map((c) => [fieldOf(c), c.label])), [o.columns]);
  const label = React.useCallback((name: string, fallbackLabel: Localized) => loc(o.fieldLabels?.[name] ?? curatedLabel.get(name) ?? fallbackLabel, language), [o.fieldLabels, curatedLabel, language]);
  const metaWorkflow = React.useMemo(() => indicatorWorkflowFromMeta(m.doc as never), [m.doc]);
  const workflow = o.workflow === false ? undefined : (o.workflow ?? metaWorkflow);
  const indicatorCfg = React.useMemo<IndicatorConfig | null>(() => {
    if (!meta || o.rowMeta === false || (typeof o.rowMeta === "object" && o.rowMeta.indicator === false)) return null;
    const cfg: IndicatorConfig = {
      isSubmittable: meta.isSubmittable, workflow, states: meta.states, hasField: meta.hasField, getIndicator: o.getIndicator,
      words: { draft: t("listDraft"), cancelled: t("listCancelled"), submitted: t("listSubmitted"), enabled: t("yes"), disabled: t("no") },
      // Run 1 B-61 / B-03: status and workflow-state words in the session language (Desk __(status))
      translate: (x: string) => m.translate(x),
    };
    return hasIndicator(cfg) ? cfg : null;
  }, [meta, o.rowMeta, workflow, o.getIndicator, t, m.translate]);
  const rm = o.rowMeta === false ? {} : typeof o.rowMeta === "object" ? o.rowMeta : {};
  const commentsOff = !!settings?.disable_comment_count;
  const curated = !!o.columns?.length;
  const widthCap = o.columnLimit === true && !curated;
  const widthLimit = useDeskColumnLimit(widthCap && !(Number(settings?.total_fields) > 0));
  // Desk counts a Status slot whenever the DocType has an indicator, whatever the package draws (`rowMeta`)
  const deskIndicator = React.useMemo(() => !!meta && hasIndicator({ isSubmittable: meta.isSubmittable, workflow, states: meta.states, hasField: meta.hasField, getIndicator: o.getIndicator }), [meta, workflow, o.getIndicator]);
  const columns = React.useMemo<ColumnDef<T>[]>(() => {
    const generated = (meta?.columns ?? []).map((c) => ({ ...c, label: label(c.key, c.label) })) as unknown as ColumnDef<T>[];
    // Desk always puts the Subject (title field, else the ID) first and shows it (list_view.js:375-486). Apps that curate
    // their own columns keep full control.
    const subjectKey = generated.some((c) => c.key === meta?.titleField) ? meta?.titleField : "name";
    // Run 1 B-02: the Subject is a link to the document (Desk's /app/<slug>/<name>), titled with its full text; an empty
    // title shows the document's name (list_view.js:1062-1103)
    const hrefOf = o.formHref === false ? undefined : (row: T) => {
      const r = row as Row; const name = r.name == null ? "" : String(r.name);
      if (!name) return undefined;
      return typeof o.formHref === "function" ? o.formHref(name, r) : `/app/${encodeURIComponent(deskSlug(o.doctype))}/${encodeURIComponent(name)}`;
    };
    const subject = !o.columns?.length ? generated.filter((c) => c.key === subjectKey).map((c) => ({
      ...c, hidden: false, href: hrefOf,
      title: (row: T) => { const r = row as Row; const v = r[fieldOf(c)]; return v == null || v === "" ? (r.name == null ? undefined : String(r.name)) : String(v); },
      ...(subjectKey !== "name" && !c.render ? { render: (row: T) => { const r = row as Row; const v = r[fieldOf(c)]; return v == null || v === "" ? <span className="truncate">{String(r.name ?? "")}</span> : <DefaultCell value={v} col={c} row={row} />; } } : {}),
    })) : [];
    const rest = subject.length ? generated.filter((c) => c.key !== subjectKey) : generated;
    const merged = mergeColumns(o.columns ?? [], [...subject, ...rest]);
    const on = (k: "assignees" | "comments" | "likes" | "tags") => o.rowMeta !== false && rm[k] !== false && (k !== "comments" || !commentsOff) && !!meta?.hasField(k === "assignees" ? "_assign" : k === "comments" ? "_comments" : k === "tags" ? "_user_tags" : "_liked_by");
    const extra = rowMetaColumns({
      indicator: indicatorCfg, assignees: on("assignees"), comments: on("comments"), likes: on("likes"), tags: on("tags"), userInfo,
      hidden: o.rowMeta === true ? false
        : typeof o.rowMeta === "object" ? (key: string) => (rm as Record<string, boolean | undefined>)[META_KEY[key]] !== true
        // Run 1 B-03 (decision B-D2): Desk's Status column is shown by default with the DocType's own columns; an app that
        // curates its columns decides (offered, hidden) — no second Status beside its own. Other row-metadata: offered.
        : (key: string) => key !== "__indicator" || curated,
      labels: { indicator: t("listIndicator"), assigned: t("listAssigned"), comments: t("listComments"), likes: t("listLikes"), tags: t("listTags") },
    });
    // Desk's order: subject, status indicator, the DocType's own columns, then assignees / comments / likes. While the
    // indicator column is shown, the `status` field's own column is not (list_view.js:412-416): it stays offered, hidden.
    const indicatorShown = !!extra.indicator && !extra.indicator.hidden;
    const statusless = indicatorShown && !curated ? merged.map((c) => (fieldOf(c) === "status" ? { ...c, hidden: true } : c)) : merged;
    const withIndicator = extra.indicator ? [statusless[0], extra.indicator as unknown as ColumnDef<T>, ...statusless.slice(1)].filter(Boolean) : statusless;
    // rc.4 (R3 cards): without a shown indicator, the DocType's status field (`status`, else the workflow state field) is the
    // card's status badge — an app's own `mobile` choice wins
    const statusField = indicatorShown ? undefined : (meta?.hasField("status") ? "status" : workflow?.stateField);
    const withStatusRole = statusField ? withIndicator.map((c) => (fieldOf(c) === statusField && c.mobile === undefined ? { ...c, mobile: "status" as const } : c)) : withIndicator;
    const all = [...withStatusRole, ...(extra.trailing as unknown as ColumnDef<T>[])];
    // cell display = Desk's formatter (docs 12 §9): numbers, currency, dates by the site's formats
    const FORMATTED = new Set(["Int", "Float", "Percent", "Currency", "Date", "Datetime", "Time"]);
    const formatted = all.map((c) => {
      const df = meta?.fieldDefs[fieldOf(c)];
      const f = fieldOf(c);
      // User links (owner, modified_by, Link → User) show the full name, as Desk does; the id when it is not known
      if (!c.render && (f === "owner" || f === "modified_by" || (df?.fieldtype === "Link" && df.options === "User"))) {
        return { ...c, render: (row: T) => {
          const id = (row as Row)[f];
          if (id === null || id === undefined || id === "") return <span className="text-muted-foreground">—</span>;
          const key = String(id);
          return <span title={key}>{userInfo[key]?.fullname || userNames[key] || formatCtx.linkTitles?.[`User::${key}`] || key}</span>;
        } };
      }
      // record.5 (§7.5): a STATUS Link (or one the app mapped) is the semantic pill, as Select; the label stays the backend's
      // (the linked record's title when the list shows titles, else the stored name), the colour comes from the stored value
      if (!c.render && !c.status && df?.fieldtype === "Link" && semanticPill(f, df, o.selectColours)) {
        const tkey = linkTitleField[f] ? `${f}_${linkTitleField[f]}` : undefined;
        const target = String(df.options);
        const colours = coloursFor(o.selectColours, f);
        return { ...c, render: (row: T) => {
          const v = (row as Row)[f];
          const title = tkey ? linkTitles[`${target}::${String(v)}`] ?? (row as Row)[tkey] : undefined;
          return <SelectCell value={v} label={v == null || v === "" ? undefined : title ? String(title) : String(v)} title={v == null ? undefined : String(v)} fieldname={f} states={meta?.states} colours={colours} />;
        } };
      }
      // DS-C1: a Link to a `show_title_field_in_link` DocType shows the linked record's title (Desk list_view.js:814-817)
      if (!c.render && df?.fieldtype === "Link" && linkTitleField[f]) {
        const tkey = `${f}_${linkTitleField[f]}`;
        const target = String(df.options);
        return { ...c, render: (row: T) => {
          const v = (row as Row)[f];
          if (v === null || v === undefined || v === "") return <span className="text-muted-foreground">—</span>;
          const title = linkTitles[`${target}::${String(v)}`] ?? (row as Row)[tkey];
          return <span title={String(v)} data-link-title={title ? "" : undefined}>{title ? String(title) : String(v)}</span>;
        } };
      }
      // Run 1 B-61: a Select value is shown in the session language (Desk formatters.js Select → __(value)); filtering
      // and sorting keep the stored value
      // record.4: in Desk's colour (`SelectCell`: guess_colour / DocType State), one line, truncated with the colour kept; a
      // curated column's own `status` colouring (ColumnDef.status) is kept as given
      // a curated `status` colouring on a Select column: its own colour / tone, the value still in the session language
      if (!c.render && c.status && df?.fieldtype === "Select") {
        const st = c.status;
        return { ...c, render: (row: T) => { const v = (row as Row)[f]; return v === null || v === undefined || v === "" ? <span className="text-muted-foreground">—</span> : <StatusBadge label={m.translate(String(v), meta?.doctype)} color={st.color?.(v, row)} tone={st.tone?.(v, row)} variant={st.variant} />; } };
      }
      if (!c.render && !c.status && (df?.fieldtype === "Select" || (o.selectColours !== false && df?.fieldtype !== "Link" && semanticPill(f, df, o.selectColours)))) {
        if (o.selectColours === false) return { ...c, render: (row: T) => { const v = (row as Row)[f]; return v === null || v === undefined || v === "" ? <span className="text-muted-foreground">—</span> : <Badge variant="secondary" className="max-w-full font-normal"><span className="truncate">{m.translate(String(v), meta?.doctype)}</span></Badge>; } };
        const colours = coloursFor(o.selectColours, f);
        return { ...c, render: (row: T) => { const v = (row as Row)[f]; return <SelectCell value={v} label={v == null || v === "" ? undefined : m.translate(String(v), meta?.doctype)} fieldname={f} states={meta?.states} colours={colours} />; } };
      }
      if (c.render || !df || !FORMATTED.has(df.fieldtype)) return c;
      return { ...c, render: (row: T) => { const v = (row as Row)[fieldOf(c)]; return v === null || v === undefined || v === "" ? <span className="text-muted-foreground">—</span> : <span dir="ltr" className="whitespace-nowrap tabular-nums">{formatValue(v, df, row as never, formatCtx)}</span>; } };
    });
    if (!widthCap || !meta) return applyColumnSettings(formatted, settings, meta?.titleField ?? "name");
    // Desk's default columns: List View Settings `fields` order (no cap yet), then Desk's slot count (list_view.js:375-457)
    const ordered = applyColumnSettings(formatted, settings ? { ...settings, total_fields: undefined } : settings, meta.titleField);
    const rawTitle = (m.doc as { title_field?: string } | undefined)?.title_field;
    return capDefaultColumns(ordered, {
      limit: Number(settings?.total_fields) || widthLimit, subjectKey: subjectKey ?? "name", hasIndicator: deskIndicator,
      settingsFields: listedFields(settings), uncounted: ["_assign", "_comments", "_liked_by", "_user_tags"],
      nameColumn: !o.hideNameColumn && !!rawTitle && rawTitle !== "name" && meta.hasField(rawTitle),
    });
  }, [formatCtx, meta, o.columns, o.rowMeta, label, indicatorCfg, userInfo, userNames, commentsOff, settings, t, widthCap, widthLimit, deskIndicator, o.hideNameColumn, m.doc, m.translate, linkTitleField, linkTitles, o.selectColours]); // eslint-disable-line react-hooks/exhaustive-deps
  const filterFields = React.useMemo(() => (meta?.filterFields ?? []).map((f) => ({ ...f, label: label(f.name, f.label) })), [meta, label]);

  const [state, setState] = React.useState<ListQueryState | null>(null);

  // URL state (opt-in), through the NavigationAdapter (src/navigation): `urlFilters` = Desk's filter pairs only;
  // `urlState` = filters + search + sort + page + page length. Read when the list starts and again when the URL changes
  // under it (Back / Forward / a link: `generation`), written back with REPLACE on every applied change (no history spam).
  const urlCfg = o.urlFilters === true ? { read: true, write: true } : o.urlFilters || null;
  const urlStateOn = !!o.urlState;
  const urlApi = useFrappeUrlListState(meta, { enabled: !!urlCfg || urlStateOn });
  const urlGen = urlApi.generation;
  const urlRead = React.useMemo<ParsedUrlFilters | undefined>(() => {
    if (!(urlCfg?.read || urlStateOn) || !meta || typeof window === "undefined") return undefined;
    const search = window.location.search;
    const source = search && search !== "?" ? search : urlCfg?.routeOptions;
    return source ? parseUrlFilters(source, meta) : undefined;
  }, [meta, urlGen]); // eslint-disable-line react-hooks/exhaustive-deps -- the URL when the list (re)starts, not after our own write-back
  const urlFull = React.useMemo(() => (urlStateOn && meta ? urlApi.state : undefined), [meta, urlGen]); // eslint-disable-line react-hooks/exhaustive-deps
  const urlWrite = !!urlCfg?.write || urlStateOn;
  const defaultPageSize = o.pageSize ?? 20;
  React.useEffect(() => {
    if (!urlWrite || !meta || !state) return;
    if (urlStateOn) urlApi.write({ query: state.query, search: state.search, sort: state.sort.key ? state.sort : null, page: state.page, pageSize: state.pageSize === defaultPageSize ? null : state.pageSize });
    else urlApi.write({ query: state.query });
  }, [state]); // eslint-disable-line react-hooks/exhaustive-deps
  // Only the list built from the DocType reports state: the placeholder shown while the meta loads has no columns, and
  // its state would fetch rows with `name` only before the real request.
  const metaRef = React.useRef(meta);
  metaRef.current = meta;
  // The list reports its state once per change, so a report that came before the meta is kept and used when the meta
  // arrives (and after Reload): without it the rows would never be asked for.
  const lastReported = React.useRef<ListQueryState | null>(null);
  const onStateChange = React.useCallback((next: ListQueryState) => {
    lastReported.current = next;
    if (metaRef.current) setState((prev) => (sameJson(prev, next) ? prev : next));
  }, []);
  React.useEffect(() => {
    if (meta && !state && lastReported.current) setState(lastReported.current);
  }, [meta, state]);

  // Fiscal years (ERPNext's "Fiscal Year" DocType; none when the site lacks it or the user can't read it). Loaded only
  // when needed — the filter opens, or the query already has a Fiscal Year condition — and once per session.
  const qc = useQueryClient();
  const fyQuery = React.useMemo(() => ({
    queryKey: ["sf-frappe", "fiscal-years"],
    queryFn: () => client
      .getList<{ name: string; year_start_date: string; year_end_date: string }>("Fiscal Year", { fields: ["name", "year_start_date", "year_end_date"], order_by: "year_start_date desc", limit_page_length: 50 })
      .then((rows) => rows.map((r) => ({ name: r.name, from: String(r.year_start_date).slice(0, 10), to: String(r.year_end_date).slice(0, 10) })))
      .catch(() => [] as FiscalYear[]),
    staleTime: 60 * 60_000,
    retry: false,
  }), [client]);
  const auto = o.fiscalYears === undefined;
  const needFy = !!state?.query.conditions.some((c) => c.operator === "fiscal_year");
  const fy = useQuery({ ...fyQuery, enabled: auto && needFy });
  const fiscalYears = o.fiscalYears === false ? undefined : (o.fiscalYears ?? fy.data);
  const loadFiscalYears = React.useMemo(() => (auto ? () => qc.fetchQuery(fyQuery) : undefined), [auto, qc, fyQuery]);
  // a Fiscal Year condition waits for the years' dates (else it would be dropped and the list shown unfiltered)
  const waitFy = auto && needFy && fiscalYears === undefined;

  // a Currency column shows its amount in the currency named by its `options` field, which the row must carry
  const currencyFields = React.useMemo(() => Object.values(meta?.fieldDefs ?? {}).filter((d) => d.fieldtype === "Currency" && d.options && !String(d.options).includes(":")).map((d) => String(d.options)), [meta]);
  const req = React.useMemo(
    () => (meta && state && !waitFy && settingsReady ? buildListRequest({ meta, columns: columns as never, state, baseFilters: o.baseFilters, searchFields: o.searchFields, chunkSize: o.chunkSize, fiscalYears, rowFields: true, extraFields: [...(indicatorCfg ? indicatorFields(indicatorCfg) : []), ...currencyFields] }) : null),
    // rc.4 (R3 loading delay): `settingsReady` is a dependency — List View Settings that answer AFTER the meta with
    // `null` (most DocTypes) change nothing else, and without it the rows were never requested (stuck until Reload)
    // rc.4 (R3 loading delay, cause 1): the rows no longer wait for the link targets' metas (`linkMetasReady`): titles
    // are looked up beside them (below), so the first row request leaves one round trip earlier
    [meta, state, waitFy, settingsReady, columns, o.baseFilters, o.searchFields, o.chunkSize, fiscalYears],
  );

  const list = useInfiniteQuery({
    queryKey: [...frappeKeys.list(o.doctype), req && [req.fields, req.filters, req.or_filters, req.order_by, req.limit_start, req.limit_page_length, commentsOff]],
    enabled: !!req,
    initialPageParam: req?.limit_start ?? 0,
    // Desk's own row source (`reportview.get`): comment counts and assignee profiles exist only there (docs 13 §1.3)
    queryFn: async ({ pageParam }) => (await reportviewGet<T>(client, o.doctype, {
      fields: req!.fields, filters: req!.filters, or_filters: req!.or_filters, order_by: req!.order_by,
      limit_start: pageParam, limit_page_length: req!.limit_page_length, withCommentCount: !commentsOff, group_by: req!.group_by,
    })),
    // grouped: the next chunk starts where the loaded rows end; paged: one page per query
    getNextPageParam: (last, _all, lastParam) => (req?.grouped && last.rows.length === req.limit_page_length ? lastParam + last.rows.length : undefined),
    placeholderData: keepPreviousData,
  });
  const countOff = !!settings?.disable_count;
  const count = useQuery({
    queryKey: [...frappeKeys.count(o.doctype), req && [req.filters, req.or_filters, exactCount]],
    enabled: !!req && !countOff,
    queryFn: () => reportviewCount(client, o.doctype, { filters: req!.filters, or_filters: req!.or_filters, distinct: req!.joinsChild, limit: exactCount ? undefined : COUNT_UPPER_BOUND }),
    placeholderData: keepPreviousData,
  });

  const rows = React.useMemo(() => list.data?.pages.flatMap((p) => p.rows) ?? [], [list.data]);
  // DS-C1 link titles (Desk list_view.js:814-817), rc.4: one `get_list(<target>, [name, <title_field>])` per target for the
  // values on screen, in parallel with nothing blocking the rows; cached by React Query. A refused or failed lookup
  // leaves the names (R-L4: the rows never fail because of titles).
  const titleLookups = React.useMemo(() => {
    const byTarget = new Map<string, { field: string; names: Set<string> }>();
    for (const d of Object.values(meta?.fieldDefs ?? {})) {
      const tf = linkTitleField[d.fieldname];
      if (d.fieldtype !== "Link" || !tf) continue;
      const target = String(d.options);
      const e = byTarget.get(target) ?? { field: tf, names: new Set<string>() };
      for (const r of rows as Row[]) { const v = r[d.fieldname]; if (typeof v === "string" && v) e.names.add(v); }
      byTarget.set(target, e);
    }
    return [...byTarget.entries()].filter(([, e]) => e.names.size).map(([target, e]) => ({ target, field: e.field, names: [...e.names].sort() }));
  }, [rows, meta, linkTitleField]);
  const titleQueries = useQueries({ queries: titleLookups.map((l) => ({
    queryKey: ["sf-frappe", "link-titles", l.target, l.field, l.names],
    queryFn: () => client.getList<Record<string, unknown>>(l.target, { fields: ["name", l.field], filters: [["name", "in", l.names]], limit_page_length: l.names.length })
      .then((res) => Object.fromEntries(res.filter((r) => r[l.field] != null && r[l.field] !== "").map((r) => [`${l.target}::${String(r.name)}`, String(r[l.field])]))),
    staleTime: 5 * 60_000, retry: false,
  })) });
  const titleKey = titleQueries.map((q) => q.dataUpdatedAt).join(",");
  React.useEffect(() => {
    const merged = Object.assign({}, ...titleQueries.map((q) => q.data ?? {})) as Record<string, string>;
    if (Object.keys(merged).length) setLinkTitles((prev) => (Object.keys(merged).every((k) => prev[k] === merged[k]) ? prev : { ...prev, ...merged }));
  }, [titleKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // Full names of the users the rows mention in owner / User-link columns that `user_info` (assignees only) does not cover.
  // Best effort: a site that hides the User list leaves ids.
  const userFields = React.useMemo(() => Object.values(meta?.fieldDefs ?? {}).filter((d) => d.fieldname === "owner" || d.fieldname === "modified_by" || (d.fieldtype === "Link" && d.options === "User")).map((d) => d.fieldname).concat(["owner", "modified_by"]), [meta]);
  React.useEffect(() => {
    const ids = new Set<string>();
    for (const r of rows as Row[]) for (const f of userFields) { const v = r[f]; if (typeof v === "string" && v && !userInfo[v] && !userNames[v] && v !== "Administrator") ids.add(v); }
    if (!ids.size) return;
    let live = true;
    void client.getList<{ name: string; full_name?: string }>("User", { fields: ["name", "full_name"], filters: [["name", "in", [...ids]]], limit_page_length: ids.size })
      .then((us) => { if (live) setUserNames((p) => ({ ...p, ...Object.fromEntries([...ids].map((id) => [id, us.find((u) => u.name === id)?.full_name || id])) })); })
      .catch(() => { if (live) setUserNames((p) => ({ ...p, ...Object.fromEntries([...ids].map((id) => [id, id])) })); });
    return () => { live = false; };
  }, [rows, userFields, userInfo, userNames, client]);
  React.useEffect(() => {
    const merged = Object.assign({}, ...(list.data?.pages.map((p) => p.userInfo) ?? []));
    if (Object.keys(merged).length) setUserInfo((prev) => (sameJson(prev, { ...prev, ...merged }) ? prev : { ...prev, ...merged }));
  }, [list.data]);
  // The count runs beside the rows and never holds them up: while it is counted (or recounted after a filter change)
  // the header and footer show a placeholder, and a count that fails leaves the rows on screen without a total.
  const err = m.error ?? list.error;
  const counting = !countOff && !count.error && (count.isPending || count.isPlaceholderData);
  const countNumber = (n: number) => n.toLocaleString(intlLocale(language));
  const countText = count.data?.capped ? `${countNumber(count.data.count - 1)}+` : countNumber(count.data?.count ?? rows.length);
  // A list still loading after a few seconds asks again for what it is waiting on (a request may have gone unanswered);
  // a little later it offers Reload, which drops the list's requests and remounts it — what a page refresh would do.
  const loadingNow = !err && (m.loading || !state || list.isPending);
  const [reloads, setReloads] = React.useState(0);
  const [slow, setSlow] = React.useState(false);
  const retryRef = React.useRef<() => void>(() => {});
  retryRef.current = () => {
    // A first load's refetch() would join the unanswered request: cancel what is still fetching, then ask again.
    const keys = [frappeKeys.listMeta(o.doctype), frappeKeys.listSettings(o.doctype), frappeKeys.list(o.doctype),
      frappeKeys.count(o.doctype)];
    void Promise.all(keys.map((queryKey) => qc.cancelQueries({ queryKey, fetchStatus: "fetching" }))).then(() => {
      if (m.loading) void m.refetch();
      if (o.listSettings !== false && settingsQ.isPending) void settingsQ.refetch();
      if (req) { void list.refetch(); if (!countOff) void count.refetch(); }
    });
  };
  // rc.4 (R3 loading delay, cause 2): the timers count from the start of what the list is waiting for NOW (the meta, then
  // the rows) — not from the mount. On a slow phone network the row request used to be cancelled and sent again ~0.5 s
  // after it left, because the meta had used up the 3 s (duplicate reportview.get / get_count, and a later first paint).
  const phase = !loadingNow ? "done" : m.loading ? "meta" : !req ? "state" : "rows";
  React.useEffect(() => {
    setSlow(false);
    if (!loadingNow) return;
    const retry = setTimeout(() => retryRef.current(), LIST_RETRY_MS);
    const notice = setTimeout(() => setSlow(true), LIST_SLOW_MS);
    return () => { clearTimeout(retry); clearTimeout(notice); };
  }, [loadingNow, reloads, phase]);
  const reload = React.useCallback(() => {
    void qc.resetQueries({ queryKey: frappeKeys.list(o.doctype) });
    void qc.resetQueries({ queryKey: frappeKeys.count(o.doctype) });
    // Settings and meta that did load are kept: only what is still waiting is asked again.
    if (o.listSettings !== false && settingsQ.isPending) void qc.resetQueries({ queryKey: frappeKeys.listSettings(o.doctype) });
    if (m.loading || m.error) void qc.resetQueries({ queryKey: frappeKeys.listMeta(o.doctype) });
    lastReported.current = null;
    setState(null);
    setSlow(false);
    setReloads((n) => n + 1);
  }, [qc, o.doctype, o.listSettings, settingsQ.isPending, m.loading, m.error]);
  // What a Report-view export of this list sends (`FrappeReportExportDialog` props): the visible columns' fields, the
  // current filters and order, the rows shown and the count (null when off or capped: "Export all matching rows?")
  const reportExport = React.useMemo(() => {
    if (!req || !meta || !state) return null;
    const visibleFields = state.visible.map((k) => { const c = columns.find((x) => x.key === k); return c ? fieldOf(c) : ""; });
    return {
      fields: reportExportFields(visibleFields, meta.known), filters: req.filters, or_filters: req.or_filters, order_by: req.order_by,
      shownCount: rows.length, totalCount: countOff || count.data?.capped ? null : count.data?.count,
    };
  }, [req, meta, state, columns, rows.length, countOff, count.data]);
  const titleLabel = filterFields.find((f) => f.name === meta?.titleField)?.label ?? meta?.titleField ?? "";

  // Group by: one bucket per value; "Assigned To" (`_assign`, JSON list) and "Tags" (`_user_tags`, ",a,b") put a row in one
  // bucket PER user / tag, as Desk's sidebar counts them (listview.py:33-60, reportview.py:750-765); User links (owner,
  // modified_by, Link → User) are labelled with the user's full name, as the cells are.
  const userLabel = React.useCallback((id: string) => userInfo[id]?.fullname || userNames[id] || formatCtx.linkTitles?.[`User::${id}`] || id, [userInfo, userNames, formatCtx.linkTitles]);
  const groupByOptions = React.useMemo<GroupByOption<T>[]>(() => (o.groupByFields ?? []).filter((f) => meta?.known.has(f)).map((f) => {
    const isCheck = meta?.fieldtypes.get(f) === "Check";
    const df = meta?.fieldDefs[f];
    const isUser = f === "owner" || f === "modified_by" || (df?.fieldtype === "Link" && df.options === "User");
    const none = { key: "__none__", label: f === "_user_tags" ? t("listNoTags") : t("listNotSet") };
    return {
      key: f,
      label: filterFields.find((x) => x.name === f)?.label ?? f,
      groupOf: (row: T) => {
        const v = (row as Row)[f];
        if (f === "_assign") { const users = parseJsonList(v); return users.length ? users.map((u) => ({ key: u, label: userLabel(u) })) : none; }
        if (f === "_user_tags") { const tags = parseTags(v); return tags.length ? tags.map((tag) => ({ key: tag, label: tag })) : none; }
        if (v === null || v === undefined || v === "") return none;
        return { key: String(v), label: isCheck ? (v ? t("yes") : t("no")) : isUser ? userLabel(String(v)) : String(v) };
      },
    };
  }), [o.groupByFields, meta, filterFields, t, userLabel]);

  const loadOptions = React.useMemo(() => frappeLinkSearch(client, o.doctype), [client, o.doctype]);

  return {
    meta,
    bundle: m.bundle,
    userSettings: m.userSettings,
    settings,
    ready: !!meta,
    /** How many times Reload was pressed: the list remounts on each, as on a page refresh. */
    reloads,
    request: req,
    refetch: () => { if (m.error) void m.refetch(); else { void list.refetch(); void count.refetch(); } },
    /** A user's display name as far as the list knows it (assignee profiles, User lookups), else the user id. */
    userName: (id: string) => userInfo[id]?.fullname || userNames[id] || id,
    /** 0.12.0-record.3: the row's status indicator as text (the list printout); "" without an indicator. */
    indicatorLabel: (row: Record<string, unknown>) => (indicatorCfg ? indicatorOf(row, indicatorCfg)?.label ?? "" : ""),
    /** Props for `FrappeReportExportDialog` (fields, filters, or_filters, order_by, shownCount, totalCount); null until loaded. */
    reportExport,
    /** Run 1 (B-61): Desk's `__(text, null, context)` over the provider's translations and the meta's `__messages`. */
    translate: m.translate,
    /** URL filters read at mount (`urlFilters`): what was applied and which keys were ignored. */
    urlFilters: urlRead,
    /** rc.4: the filter query the list has applied (its last reported state), or undefined before it reported one. */
    appliedQuery: state?.query,
    /** rc.4: changes when the URL changed under the list (Back / Forward) — the list restarts from the URL (FrappeListView keys on it). */
    urlGeneration: urlGen,
    /** rc.4: the in-app URL of this list in another state (a shareable link), or undefined without `urlState` / `urlFilters`. */
    urlHref: urlWrite ? urlApi.hrefFor : undefined,
    listProps: {
      // only when the URL had usable filters (Desk replaces the restored ones only then, list_view.js:565-570)
      ...(urlRead?.query.conditions.length ? { initialQuery: urlRead.query as FilterQuery } : {}),
      // rc.4 `urlState`: what the URL says wins over stored prefs; after Back / Forward the list restarts from it
      ...(urlFull ? {
        ...(urlFull.search ? { initialSearch: urlFull.search } : {}), ...(urlFull.sort ? { initialSort: urlFull.sort } : {}),
        ...(urlFull.page ? { initialPage: urlFull.page } : {}), ...(urlFull.pageSize ? { initialPageSize: urlFull.pageSize } : {}),
      } : {}),
      mode: "server" as const,
      rows,
      total: count.data?.count ?? rows.length,
      // Desk: "1,000+" at the 1001 bound (click to count exactly); no count at all when List View Settings disable it
      totalLabel: countOff || count.error ? "" : counting ? t("listCounting") : count.data?.capped ? countText : undefined,
      totalPending: counting,
      hasMore: countOff || counting || !!count.error || !!count.data?.capped,
      onTotalClick: count.data?.capped && !counting ? () => setExactCount(true) : undefined,
      // Desk's "20 of 24" before the header heart, and each row's last modified · comment count before its heart
      activity: {
        header: countOff || count.error || list.isPending ? undefined
          : <ListCount shown={countNumber(rows.length)} total={countText} counting={counting} onExact={count.data?.capped && !counting ? () => setExactCount(true) : undefined} />,
        row: (row: T) => <RowActivity at={datetimeEpoch((row as Row).modified, formatCtx)} comments={commentsOff ? undefined : commentCount(row as Row)} />,
      },
      loading: loadingNow && !slow,
      // FrappeErrorState: the server's message and one action per error kind (Retry only when retrying can help)
      error: err ? <FrappeErrorState error={err} onRetry={() => { if (m.error) void m.refetch(); else { void list.refetch(); void count.refetch(); } }} />
        : loadingNow && slow ? <ListSlowState message={t("listSlow")} action={t("listReload")} onReload={reload} /> : undefined,
      onStateChange,
      onLoadMore: req?.grouped && list.hasNextPage ? () => void list.fetchNextPage() : undefined,
      searchHint: req?.searchNarrowed ? t("searchTitleOnly").replace("{field}", titleLabel) : undefined,
      columns,
      filterFields,
      quickFilterFields: meta?.quickFilterFields,
      groupByOptions,
      loadOptions,
      fiscalYears,
      loadFiscalYears,
      rowKey: (row: T) => String((row as Row).name),
      selectionScope: JSON.stringify(o.baseFilters ?? []),
      pageSize: o.pageSize,
    },
  };
}
