/**
 * Server-backed storage for the generic ListView (its `storage` prop), over Desk's own DocTypes and methods:
 *  - saved filters  → `List Filter` rows (docs 13 §5.1): `frappe.client.get_list/insert/delete`;
 *  - per-user prefs → `user_settings` (docs 13 §1.8): read from `getdoctype`, written with
 *    `frappe.model.utils.user_settings.save(doctype, user_settings)`. Sort and filters use Desk's own keys
 *    (`List.sort_by`, `List.sort_order`, `List.filters`); the package's extras (columns, quick filters, group-by) live
 *    in `List.sf_ui` (UNVERIFIED: that Desk's deep merge keeps unknown keys — read from `user_settings.js:9-29`).
 * Both are adapters: the generic list never imports Frappe.
 */
import type { FrappeClient } from "../client";
import type { FilterQuery } from "../../list/model/filters";
import type { ListPrefs, ListPrefsStorage, SavedFilter, SavedFiltersStorage } from "../../list/model/storage";
import type { FrappeListMeta } from "../meta";
import { queryToTuples, tuplesToQuery } from "./tuples";

type MetaSource = FrappeListMeta | undefined | (() => FrappeListMeta | undefined);
const metaOf = (m: MetaSource) => (typeof m === "function" ? m() : m);

export interface FrappeSavedFiltersOptions {
  /** The session user (`for_user` of personal filters; they are listed together with the global ones, `for_user` empty).
   *  0.11.0-rc.2: or a function, read on every call — the user may arrive late (boot still loading). */
  user: string | (() => string | undefined);
  meta: MetaSource;
  /** Store EVERY save as global (the 0.6.0 all-or-nothing switch). Per save: `save(…, { global: true })`, which the list's
   *  "Is Global" checkbox sends (Desk offers it to System Managers only, list_filter.js:6). Default false. */
  global?: boolean;
  /** 0.11.0-rc.1 (GAP-09): the DocType the filters belong to (`List Filter.reference_doctype`), whatever view key the
   *  list uses. Default: the view key (0.10.0). `FrappeListView` passes its DocType. */
  doctype?: string;
  /** 0.11.0-rc.1 (GAP-09): also list the filters this browser saved before (the core local adapter's
   *  `<prefix><viewKey>:saved` key, read-only, marked `legacy`), so moving to the server loses nothing. A string is the
   *  full localStorage key; `true` = `sf:list:<viewKey>:saved`. Removing one deletes it from this browser. */
  legacyLocal?: boolean | string;
  /**
   * 0.11.0-rc.2, opt-in: `"local"` — when the server cannot be read, or refuses a save (403 / PermissionError: stock
   * `List Filter` grants create to Desk Users only), or the user is not known yet, the filters live in this browser (the
   * same key as `legacyLocal`) instead of failing. Browser filters are listed after the server's, with `localLabel`
   * after their name, and can be removed. `onFallback` is told why (e.g. for a toast).
   */
  fallback?: "local";
  /** Text after the name of a filter kept in this browser (e.g. "(this browser)"). Default none. */
  localLabel?: string;
  onFallback?: (reason: "unreadable" | "refused" | "no-user", error?: unknown) => void;
  /** 0.11.0-rc.4 (owner decision R3): whether this user may remove a GLOBAL saved filter (authorized administrators only).
   *  A function is read on every call. Default false — a global filter is then refused before any request.
   *  `FrappeListView` passes `actsAsSystemManagerFor(session)` (Desk offers "Is Global" to the same users). */
  canDeleteGlobal?: boolean | (() => boolean);
}

/** `List Filter` rows as `SavedFiltersStorage`. `viewKey` is the DocType (or `o.doctype`). */
export function createFrappeSavedFilters(client: FrappeClient, o: FrappeSavedFiltersOptions): SavedFiltersStorage {
  const legacyKey = (viewKey: string) => (typeof o.legacyLocal === "string" ? o.legacyLocal : `sf:list:${viewKey}:saved`);
  const userOf = () => (typeof o.user === "function" ? o.user() : o.user) || undefined;
  const local = o.fallback === "local";
  const readRaw = (viewKey: string): SavedFilter[] => {
    try { const v = JSON.parse(localStorage.getItem(legacyKey(viewKey)) ?? "[]"); return Array.isArray(v) ? (v as SavedFilter[]) : []; } catch { return []; }
  };
  const readLegacy = (viewKey: string): SavedFilter[] => {
    if (!o.legacyLocal && !local) return [];
    return readRaw(viewKey).map((f) => ({ ...f, id: `legacy:${f.id}`, label: o.localLabel ? `${f.label} ${o.localLabel}` : f.label, legacy: true }) as SavedFilter);
  };
  const saveLocal = (viewKey: string, label: string, query: FilterQuery, global?: boolean) => {
    const prev = readRaw(viewKey);
    if (prev.some((f) => f.label === label)) throw new Error(`A filter named "${label}" already exists.`);
    try { localStorage.setItem(legacyKey(viewKey), JSON.stringify([...prev, { id: `f${Date.now()}`, label, query, ...(global ? { global: true } : {}) }])); } catch { /* storage unavailable */ }
  };
  const refused = (e: unknown) => { const x = e as { status?: number; kind?: string }; return x?.status === 403 || x?.kind === "permission"; };
  const listedOwner = new Map<string, string>();
  const serverList = async (doctype: string): Promise<SavedFilter[]> => {
    const rows = await client.getList<{ name: string; filter_name: string; for_user?: string; filters?: string }>("List Filter", {
      fields: ["name", "filter_name", "for_user", "filters"],
      filters: [["reference_doctype", "=", doctype]],
      or_filters: [["for_user", "=", userOf() ?? ""], ["for_user", "=", ""]],
      order_by: "filter_name asc", limit_page_length: 100,
    });
    const meta = metaOf(o.meta);
    // rc.3 (P36 F3): Frappe lets a writer of List Filter read and delete OTHER users' personal filters; the package lists
    // only this user's own and the global ones even if the server sends more, and remembers whose each listed one is
    const me = userOf() ?? "";
    const mine = rows.filter((r) => !r.for_user || r.for_user === me);
    listedOwner.clear();
    for (const r of mine) listedOwner.set(r.name, r.for_user ?? "");
    return mine.map((r) => {
      let tuples: unknown = [];
      try { tuples = JSON.parse(r.filters || "[]"); } catch { /* unreadable → no conditions */ }
      const query: FilterQuery = meta ? tuplesToQuery(tuples, meta) : { conjunction: "and", conditions: [] };
      return { id: r.name, label: r.filter_name, query, ...(r.for_user ? {} : { global: true }) };
    });
  };
  const dt = (viewKey: string) => o.doctype ?? viewKey;
  const list = async (viewKey: string): Promise<SavedFilter[]> => {
    let server: SavedFilter[] = [];
    if (local && !userOf()) { o.onFallback?.("no-user"); return readLegacy(viewKey); }
    try { server = await serverList(dt(viewKey)); } catch (e) {
      if (!local) throw e;
      o.onFallback?.("unreadable", e);
      return readLegacy(viewKey);
    }
    const legacy = readLegacy(viewKey).filter((l) => !server.some((s) => s.label === l.label || `${s.label} ${o.localLabel ?? ""}`.trim() === l.label));
    return [...server, ...legacy];
  };
  return {
    list,
    async save(viewKey, label, query, saveOpts) {
      const meta = metaOf(o.meta);
      if (!meta) throw new Error("The list's fields are not loaded yet.");
      const user = userOf();
      if (local && !user) { o.onFallback?.("no-user"); saveLocal(viewKey, label, query, saveOpts?.global); return list(viewKey); }
      let existing: SavedFilter[] = [];
      try { existing = await serverList(dt(viewKey)); } catch (e) {
        if (!local) throw e;
        o.onFallback?.("unreadable", e); saveLocal(viewKey, label, query, saveOpts?.global); return list(viewKey);
      }
      if (existing.some((f) => f.label === label)) throw new Error(`A filter named "${label}" already exists.`); // Desk rejects duplicates client-side
      const doc = { doctype: "List Filter", reference_doctype: dt(viewKey), filter_name: label, for_user: (saveOpts?.global ?? o.global) ? "" : user ?? "", filters: JSON.stringify(queryToTuples(query, meta)) };
      try { await client.call("frappe.client.insert", { doc: JSON.stringify(doc) }); } catch (e) {
        if (!local || !refused(e)) throw e;
        o.onFallback?.("refused", e); saveLocal(viewKey, label, query, saveOpts?.global);
      }
      return list(viewKey);
    },
    async remove(viewKey, id) {
      if (id.startsWith("legacy:")) {
        try {
          const key = legacyKey(viewKey);
          const rows = JSON.parse(localStorage.getItem(key) ?? "[]") as SavedFilter[];
          localStorage.setItem(key, JSON.stringify(rows.filter((f) => `legacy:${f.id}` !== id)));
        } catch { /* storage unavailable */ }
        return list(viewKey);
      }
      // rc.3 (P36 F3): only a filter this user was shown (their own or a global one) is deleted — never another
      // user's personal filter, whatever the server would allow
      if (!listedOwner.has(id)) await serverList(dt(viewKey));
      const owner = listedOwner.get(id);
      if (owner === undefined || (owner && owner !== (userOf() ?? ""))) throw new Error("You can remove only your own or shared saved filters.");
      const mayDeleteGlobal = typeof o.canDeleteGlobal === "function" ? o.canDeleteGlobal() : !!o.canDeleteGlobal;
      if (!owner && !mayDeleteGlobal) throw new Error("Only an administrator can remove a global saved filter.");
      await client.call("frappe.client.delete", { doctype: "List Filter", name: id });
      return list(viewKey);
    },
  };
}

export interface FrappeUserSettingsOptions {
  doctype: string;
  /** `user_settings` as `getdoctype` returned it (already parsed). */
  initial: Record<string, unknown> | undefined;
  meta: MetaSource;
  /** Write delay; the latest value wins. Default 500 ms (Desk writes on every render; this only batches). */
  delayMs?: number;
  onError?: (error: unknown) => void;
}

type ListSettings = { filters?: unknown; sort_by?: string; sort_order?: string; sf_ui?: { visible?: string[]; quick?: string[]; groupBy?: string; pageSize?: number } };

/** Per-user list preferences in `user_settings`. Loads synchronously from what `getdoctype` sent; saves are debounced. */
export function createFrappeUserSettings(client: FrappeClient, o: FrappeUserSettingsOptions): ListPrefsStorage & { persistQuery: true; flush: () => Promise<void> } {
  let settings: Record<string, unknown> = JSON.parse(JSON.stringify(o.initial ?? {}));
  let sent = JSON.stringify(settings);
  let timer: ReturnType<typeof setTimeout> | undefined;
  const flush = async () => {
    clearTimeout(timer); timer = undefined;
    const body = JSON.stringify(settings);
    if (body === sent) return; // Desk skips the call when nothing changed
    sent = body;
    try { await client.call("frappe.model.utils.user_settings.save", { doctype: o.doctype, user_settings: body }); } catch (e) { o.onError?.(e); }
  };
  return {
    persistQuery: true,
    flush,
    load() {
      const l = (settings.List ?? {}) as ListSettings;
      const meta = metaOf(o.meta);
      const prefs: ListPrefs = {};
      if (l.sort_by) prefs.sort = { key: l.sort_by, dir: l.sort_order === "asc" ? "asc" : "desc" };
      if (l.sf_ui?.visible) prefs.visible = l.sf_ui.visible;
      if (l.sf_ui?.quick) prefs.quick = l.sf_ui.quick;
      if (l.sf_ui?.groupBy) prefs.groupBy = l.sf_ui.groupBy;
      // Desk keeps no page length in user_settings (base_list.js:47 starts at 20 / 100 each time): the package's own key
      if (Number(l.sf_ui?.pageSize) > 0) prefs.pageSize = Number(l.sf_ui!.pageSize);
      if (Array.isArray(l.filters) && meta) prefs.query = tuplesToQuery(l.filters, meta);
      return prefs;
    },
    save(_viewKey, prefs) {
      const meta = metaOf(o.meta);
      const prev = (settings.List ?? {}) as ListSettings;
      const next: ListSettings = { ...prev, sf_ui: { visible: prefs.visible, quick: prefs.quick, groupBy: prefs.groupBy, ...(prefs.pageSize ? { pageSize: prefs.pageSize } : {}) } };
      if (prefs.sort?.key) { next.sort_by = prefs.sort.key; next.sort_order = prefs.sort.dir; }
      if (prefs.query && meta) { try { next.filters = queryToTuples(prefs.query, meta); } catch { /* an OR query is not storable: keep the last filters */ } }
      settings = { ...settings, last_view: "List", List: next };
      clearTimeout(timer);
      timer = setTimeout(() => void flush(), o.delayMs ?? 500);
    },
  };
}
