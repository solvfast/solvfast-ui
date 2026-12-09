/**
 * FrappeListView — `ListView` over a Frappe DocType: `<FrappeListView doctype="ToDo" />`. Columns, filter fields,
 * quick filters, title and default sort come from the DocType; everything else is a `ListView` prop (row click, row
 * actions, selection and bulk actions, toolbar, controls, storage). Works without any provider (one is created).
 */
import * as React from "react";
import { QueryClientContext, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { ListView, type ListViewProps } from "../list/ListView";
import type { ListLikeConfig } from "../list/parts/ListTable";
import type { FrappeFilter } from "./query";
import { reportviewGet } from "./list/reportview";
import { FrappeProvider } from "./FrappeProvider";
import { useFrappeClient } from "./FrappeProvider";
import { useLocale } from "../theme/ThemeProvider";
import { usePermissions } from "./hooks/usePermissions";
import { FrappeListNotPermitted, isSelectOnly } from "./list/notPermitted";
import { invalidateFrappeList, useFrappeList, type FrappeListOptions } from "./useFrappeList";
import { sortOptionsFromMeta } from "./meta";
import type { FrappeBulkOptions } from "./list/FrappeBulkActions";
import { useFrappeSelectionActions } from "./list/useFrappeSelectionActions";
import type { RealtimePort } from "./contract";
import { createFrappeSavedFilters, createFrappeUserSettings } from "./list/storage";
import { Download, FileSpreadsheet, Lock, MoreHorizontal, PanelLeft, Plus, Printer, RefreshCw, Settings2, ShieldCheck, Upload, Wrench } from "lucide-react";
import { ListPrintDialog, listCellText } from "../list/io/ListPrintDialog";
import type { RecordMenuItem } from "../record/RecordMenu";
import type { ColumnDef } from "../list/model/columns";
import { FrappeListSettingsDialog } from "./list/FrappeListSettingsDialog";
import { hasIndicator as hasIndicatorFn, indicatorWorkflowFromMeta } from "./list/indicator";
import { DEFAULT_SIDEBAR_GROUP_BY, FrappeGroupBySidebar } from "./list/FrappeGroupBySidebar";
import { Button } from "../primitives/button";
import { Denied } from "../primitives/denied";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "../primitives/dropdown-menu";
import { useDeniedControls, useFrappeSettings } from "./FrappeProvider";
import { withFrappeApi } from "./client";
import { actsAsSystemManagerFor, canExport, canImport } from "./services/permissions";
import { FrappeReportExportDialog } from "./list/FrappeReportExportDialog";
import { FrappeExportDialog, type ExportDialogLabels } from "./list/FrappeExportDialog";
import type { ListQueryState } from "../list/useListState";
import type { FilterQuery } from "../list/model/filters";
import { queryToTuples } from "./list/tuples";
import type { FrappeDoc } from "./contract";
import { FrappeQuickEntry } from "./form/FrappeQuickEntry";
import { newDoc, type DefaultsContext } from "./form/model/defaults";
import { quickEntryFields } from "./form/model/quickEntry";
import { resolveMenuTarget, type MenuTarget } from "./record/formMenu";
import { applyLikeToDoc } from "./record/like";

type Managed = "rows" | "columns" | "rowKey" | "mode" | "total" | "onStateChange" | "loading" | "error" | "onRetry" | "onLoadMore"
  | "totalLabel" | "hasMore" | "onTotalClick" | "searchHint" | "selectionScope" | "filterFields" | "groupByOptions" | "searchFields" | "pageSize" | "fiscalYears" | "loadFiscalYears" | "like" | "activity" | "totalPending";

export interface FrappeListViewProps<T> extends Omit<ListViewProps<T>, Managed>, FrappeListOptions<T> {
  /** Default: the document `name`. */
  rowKey?: (row: T) => string;
  /**
   * Desk's Like heart on every row and the "Liked by me" header toggle (list_view.js:729-735, 985-991, 1431-1455). On by
   * default when the provider's session names a logged-in user (none for Guest / no session); `false` turns it off.
   * The heart reads `_liked_by` (requested with every list, as Desk's std_fields_list), toggles through
   * `frappe.desk.like.toggle_like` (not optimistic: the row changes only after the server answers) and updates the
   * cached rows without reloading the list, as Desk does. "Liked by me" adds `_liked_by like %user%` (always ANDed).
   */
  like?: boolean;
  /** A like / unlike failed. Desk is quiet (the heart keeps its state); this lets the host show something. */
  onLikeError?: (error: unknown, row: T) => void;
  /**
   * Keep saved filters and the user's list settings on the server (`List Filter` rows; `user_settings`) instead of
   * localStorage. An explicit `storage` prop wins. `user` (the session user) is required for saved filters.
   */
  /**
   * Desk's Actions on the selection, in Desk's order (`list_view.js:2088-2128`): Edit, Export, Assign To, Clear
   * Assignment, Apply Assignment Rule, Add Tags, Print, Submit, Cancel, Delete, then the workflow's actions — each offered
   * only when `permissions` allow it (Export always). Turns `selectable` on. Runs next to the app's own `bulkActions`.
   * Default (0.11.0-dev.17): on, as in Desk — every list has its row checkboxes and the Actions the user's rights allow.
   * 0.12.0-record.3: also when the list brings its own (`bulkActions`, `renderBulkActions`, `renderActionsMenu`) — they
   * are added next to Desk's (0.11.0-dev.18 to record.2: only the app's). `false` = no Desk actions (and no checkboxes
   * unless `selectable`); `{ exclude: [...] }` drops single ones.
   * `bulk.print` passes the site's Print Settings and a background-print task subscriber; `bulk.hasWorkflow` defaults to
   * the DocType's active Workflow (`__workflow_docs`).
   *
   * Default `selectionMode="header"` (Desk's own layout, list_view.js:590-598, 1613-1634; the default since 0.7.0): the
   * actions are the items of the toolbar's Actions menu that replaces `primaryAction` / "Add {DocType}" while rows are
   * selected — no bar row; the workflow's actions are asked from the server each time the menu opens, and Assign To opens
   * Desk's dialog (Assign to me, users, Complete By, Priority, Comment). After an action the selection follows Desk
   * (`selectionAfterBulk`): Assign To / Clear Assignment / Apply Assignment Rule / Add Tags / Delete clear it, Submit /
   * Cancel clear it only when every document went through, Edit / Workflow / Print / Export keep it; dismissing Clear
   * Assignment's confirmation clears it too (Desk's reject action). `selectionMode="bar"` (opt-in, not Desk) shows the
   * same actions as buttons in a bar above the table.
   */
  bulk?: FrappeBulkOptions | false;
  /** Offers "Create your first {DocType}" in the empty list — only when the user may create (level-0 `create`, from
   *  `session.roles`; unknown rights → not offered, rule 9). */
  onCreate?: () => void;
  /**
   * Desk's primary "Add {DocType}" button (list_view.js:279-296 `set_primary_action`), shown only when the user may create
   * (`frappe.model.can_create`; here the level-0 `create` right from `session.roles` — unknown rights hide it). Omit: no
   * built-in button (`primaryAction` / `onCreate` as before). `false`: never (also no empty-state create). An object:
   * `label` (default "Add {DocType}"), `onCreate` (e.g. route to the new form), or `render` — a dialog the list opens
   * (e.g. a Quick Entry); its `onCreated(doc)` reloads the list and closes it. An app `primaryAction` still wins.
   */
  create?: false | FrappeListCreate;
  /**
   * Desk's list sidebar (list_sidebar.js, list_sidebar_group_by.js): group-by counts from the server
   * (`get_group_by_count`) for "Assigned To", "Created By" and the user's `user_settings.group_by_fields` (or `fields`),
   * plus the tag stats unless List View Settings `disable_sidebar_stats`; clicking a value filters the list. Adds
   * "Toggle Sidebar" to the list menu. Off by default (no extra requests); `true` = open, `{ open: false }` = closed.
   */
  sidebar?: boolean | { open?: boolean; fields?: string[]; tags?: boolean;
    /** 0.11.0 final acceptance (INV G-2): `false` drops the "Assigned To" counts (as does a `fields` list without
     *  `assigned_to`). Default on, as Desk's sidebar (parity C-04). Frappe's `get_group_by_count(field="assigned_to")`
     *  counts ToDo rows over a sub-query built with `frappe.qb.get_query` (desk/listview.py:36-61), which applies no user
     *  permission — the counts may cover records the user cannot read (a Frappe-core disclosure; Desk shows the same). */
    assignedTo?: boolean };
  /** Reload on the server's `list_update` (debounced 2 s, 15 s for large tables; not while rows are selected). Default:
   *  the FrappeProvider's `realtime`; `false`: off. */
  realtime?: RealtimePort | false;
  /** Override the realtime quiet period (ms). Default 2000, 15000 for large tables. */
  realtimeDebounceMs?: number;
  /** Server storage (List Filter rows, user_settings). 0.11.0-rc.2: `savedFilters: { fallback: "local" }` keeps a filter
   *  in this browser when the server refuses or cannot be read, marked "(this browser)"; with it the user may arrive late
   *  (`user` omitted: the provider's session user, read at each call). */
  serverStorage?: boolean | { user?: string; savedFilters?: boolean | { fallback?: "local"; onFallback?: (reason: "unreadable" | "refused" | "no-user", error?: unknown) => void }; userSettings?: boolean; global?: boolean; legacyLocal?: boolean | string };
  /**
   * The list menu's "Import" (Desk `list_view.js:1703-1712`), offered only when `canImport` (DocType `allow_import` and
   * System Manager or the level-0 `import` right — needs `session.roles`), as Desk gates it. Default: Desk's Data Import
   * LIST filtered on the DocType, `/app/data-import?reference_doctype=…` — Desk's `set_route("list", "data-import",
   * {reference_doctype})` keeps the object in `frappe.route_options` and pushes `/app/data-import` (`router.js:431-440`,
   * `:466-472`); from outside Desk the same options travel as the query string, which Desk reads back into
   * `route_options` (`router.js:548-566`). `onImport` replaces the navigation (e.g. your own dialog over `startDataImport`).
   */
  onImport?: () => void;
  /**
   * Turn the menu entries off: `{ import: false }`, `{ export: false }`, or `false` for both. Default: Import gated by
   * `canImport`; Export ALWAYS offered, as Desk does (`list_view.js:2075-2092`, owner decision Phase 27 #1) — the server
   * refuses a user without the right (`exporter.py:116-126`) and the dialog shows that refusal. An app that prefers to
   * hide it can pass `menu={{ export: canExport(roles, levels[0]) }}`.
   */
  /** `reportExport: true` adds "Export as report" (Report-view `export_query`, gated by `canExport` as Desk's report view,
   *  report_view.js:1646). Off by default: Desk's List View has no such entry (Phase 27.5 decision review). */
  /**
   * P35 — Desk's other menu entries (list_view.js:1714-1785), each on by default and offered only to System Managers
   * (the Administrator user included): `userPermissions` (`/app/user-permission?allow=<doctype>`), `rolePermissions`
   * (`/app/permission-manager?doctype=<doctype>`), `customize` (`/app/customize-form?doc_type=<doctype>`, or the DocType
   * form for a custom DocType; since 0.11.0-dev.17 offered to the Administrator user only, as it leaves the app for
   * Desk), `listSettings` (the List Settings dialog, `save_listview_settings`). `false`
   * turns one off; `menu={false}` turns every entry off.
   * 0.12.0-record.3, on by default, each with its own opt-out: `new` ("New {DocType}": the list's create path — `create`
   * / `onCreate` — offered as the create right allows; nothing without a create path), `reload` (rows and count again,
   * filters kept), `print` (the list printout: `ListPrintDialog` — page size, preview, then the browser's print dialog;
   * the level-0 `print` right, known-refused ⇒ disabled with the reason).
   */
  menu?: boolean | { import?: boolean; export?: boolean; reportExport?: boolean; userPermissions?: boolean; rolePermissions?: boolean; customize?: boolean; listSettings?: boolean; new?: boolean; reload?: boolean; print?: boolean };
  /**
   * 0.12.0-record.3: the app's own ⋯ menu entries, ADDED after the standard ones (never replacing them) — the same item
   * shape as `FrappeRecordMenu extra` (Core `RecordMenuItem`): `id`, `label`, `icon`, `group` (groups are separated),
   * `onSelect`, `hidden`, `permitted` (only `true` / omitted draws it), `disabled` + `disabledReason`, `denied` (lock +
   * reason), `destructive`. `confirm` and `shortcut` are not used here (ask inside `onSelect`).
   */
  menuExtra?: RecordMenuItem[];
  /**
   * 0.11.0-rc.3 (D-C3), opt-in strict mode for the setup entries: with `menuTargets`, Import, User Permissions, Role
   * Permissions and Customize are offered only when the user has the right (as before: `canImport` for Import, System
   * Manager for the others) AND the host gives a destination here (`import` may also come from `onImport`). An entry
   * without one is hidden — no broken / Desk-only link for business users. A URL navigates through `onNavigate` (else
   * `location.assign`); `{ onSelect }` runs the host's action; `false` / `{ allowed: false }` hides. Without `menuTargets`
   * the Desk URLs below are used, as before.
   */
  menuTargets?: Partial<Record<"import" | "userPermissions" | "rolePermissions" | "customize", MenuTarget>>;
  /** Where menu entries navigate (Import without `onImport`, User Permissions, Role Permissions Manager, Customize).
   *  Default: `location.assign(url)`. `url` is Desk's route as a URL (`/app/…` with route options as the query string). */
  onNavigate?: (url: string, entry: "import" | "userPermissions" | "rolePermissions" | "customize") => void;
  /** The applied list state (filters, sort, search, page) after each change — e.g. to carry the filters into another view
   *  (`FrappeViews` does). P35 integration. */
  onQueryStateChange?: (state: ListQueryState) => void;
  /** 0.11.0-rc.3 (G-13): the Export dialog shows each field's technical name under its label (Desk). `false` = labels only,
   *  for business users. Default true. */
  exportShowFieldnames?: boolean;
  /** Labels of the Import / Export entries (default: the message catalogue) and of the Export dialog (English by default). */
  ioLabels?: Partial<ExportDialogLabels & { importEntry: string; exportEntry: string; moreActions: string; reportExportEntry: string }>;
}

export interface FrappeListCreate {
  label?: string;
  /** 0.11.0-rc.4 (DSGAPS R-L2): replaces the list DocType's create right when given (e.g. a family list that creates
   *  records in child DocTypes). Default: the level-0 `create` right from `session.roles`. */
  canCreate?: boolean;
  onCreate?: () => void;
  /** The create dialog. Default (P35 integration, when neither `render` nor `onCreate` / the `onCreate` prop is given):
   *  `FrappeQuickEntry` for a Quick Entry eligible DocType (`quickEntryFields(meta).eligible`); for any other DocType
   *  `onOpenFullForm(newDoc)` is called directly when given, else the Quick Entry dialog shows the whole form. */
  render?: (p: { open: boolean; onOpenChange(open: boolean): void; onCreated(doc: Record<string, unknown>): void }) => React.ReactNode;
  /** The host's full-form route (P35): Quick Entry's "Edit Full Form", and the target of "Add" for a DocType that is not
   *  Quick Entry eligible — receives the unsaved new document. */
  onOpenFullForm?: (doc: FrappeDoc) => void;
  /** New-document defaults for the default Quick Entry (`routeOptions`, `userDefaults`, …). */
  defaults?: DefaultsContext;
  /** 0.11.0-rc.3 (D-C1): `false` = never the Quick Entry dialog — "Add" always goes to `onOpenFullForm` (e.g. an app's own
   *  type-aware creation flow; give `onOpenFullForm` too — without it the dialog shows the whole form, as for any DocType
   *  that is not Quick Entry eligible). Default: Quick Entry when the DocType's metadata allows it (`quick_entry` and only the
   *  fields Desk's Quick Entry shows are mandatory). */
  quickEntry?: boolean;
}

/** Moved to `./list/useFrappeSelectionActions` (P36b bulk: shared with the Report view); re-exported unchanged. */
export { documentNamesForKeys } from "./list/useFrappeSelectionActions";

/** Desk's page lengths (base_list.js:375). FrappeListView offers them by default; `pageSizes={[]}` hides the picker. */
export const DESK_PAGE_SIZES = [20, 100, 500, 2500];

/** Desk's `set_route("list", "user-permission", { allow })` as a URL (list_view.js:1714-1722; router.js:431-440, 548-566). */
export const userPermissionsUrl = (doctype: string) => `/app/user-permission?allow=${encodeURIComponent(doctype)}`;
/** Desk's `set_route("permission-manager", { doctype })` as a URL (list_view.js:1725-1733). */
export const rolePermissionsUrl = (doctype: string) => `/app/permission-manager?doctype=${encodeURIComponent(doctype)}`;
/** Desk's Customize (list_view.js:1735-1754): the DocType form for a custom DocType, else Customize Form with `doc_type`. */
export const customizeUrl = (doctype: string, custom = false) => (custom ? `/app/doctype/${encodeURIComponent(doctype)}` : `/app/customize-form?doc_type=${encodeURIComponent(doctype)}`);

export const dataImportListUrl = (doctype: string) => `/app/data-import?reference_doctype=${encodeURIComponent(doctype)}`;

export function FrappeListView<T = Record<string, unknown>>(props: FrappeListViewProps<T>) {
  const hasQueryClient = React.useContext(QueryClientContext);
  return hasQueryClient ? <Inner {...props} /> : <FrappeProvider client={props.client}><Inner {...props} /></FrappeProvider>;
}

/** `frappe.model.std_fields_list` + child-table fields (model.js:6-20): never prefilled from a filter. */
const STD_FIELDS = new Set(["name", "owner", "creation", "modified", "modified_by", "_user_tags", "_comments", "_assign", "_liked_by", "docstatus", "idx", "parent", "parentfield", "parenttype"]);

function Inner<T>({ like = true, onLikeError, doctype, columns, baseFilters, searchFields, groupByFields, chunkSize, pageSize, fieldLabels, client, fiscalYears, rowMeta, workflow, getIndicator, listSettings, formatContext, serverStorage, bulk, onCreate, create, sidebar, onNavigate, realtime, realtimeDebounceMs, rowKey, onImport, menu, menuTargets, exportShowFieldnames, ioLabels, treeDoctypes, columnLimit, hideNameColumn, urlFilters, urlState, metaCache, onQueryStateChange, formHref, linkTitleDoctypes, menuExtra, selectColours, ...rest }: FrappeListViewProps<T>) {
  // `columnLimit` defaults ON here: Desk always caps the generated columns by window width (list_view.js:432-444);
  // app-curated `columns` are never capped. `columnLimit={false}` keeps every `in_list_view` column.
  // Like: the session user decides; "Liked by me" narrows the list server-side like Desk's filter (always ANDed)
  const { session: likeSession } = useFrappeSettings();
  const likeUser = like && likeSession?.user && likeSession.user !== "Guest" ? likeSession.user : undefined;
  const [likedByMe, setLikedByMe] = React.useState(false);
  const effectiveBaseFilters = React.useMemo<FrappeFilter[] | undefined>(
    () => (likeUser && likedByMe ? [...(baseFilters ?? []), ["_liked_by", "like", `%${likeUser}%`]] : baseFilters),
    [baseFilters, likeUser, likedByMe],
  );
  // Merged rc.5 + dev.10: ONE realtime subscription per list — useFrappeList's (`realtime` prop, else the provider's);
  // rows selected or a bulk run pause it (known only once the selection exists, below; read when a change arrives).
  const realtimePaused = React.useRef(false);
  // 0.11.0-dev.19: the app's `rowHref` is the Subject's link too (not Desk's /app/… URL); read through a ref, the
  // generated columns keep their first `formHref`
  const rowHrefRef = React.useRef(rest.rowHref);
  rowHrefRef.current = rest.rowHref;
  const rowFormHref = React.useCallback((_name: string, row: Record<string, unknown>) => rowHrefRef.current?.(row as T) ?? "", []);
  const f = useFrappeList<T>({ realtime, realtimePaused, realtimeDebounceMs, doctype, columns, baseFilters: effectiveBaseFilters, searchFields, groupByFields, chunkSize, pageSize, fieldLabels, client, fiscalYears, rowMeta, workflow, getIndicator, listSettings, formatContext, treeDoctypes, columnLimit: columnLimit ?? true, hideNameColumn, urlFilters, urlState, metaCache, formHref: formHref ?? (rest.rowHref ? rowFormHref : undefined), linkTitleDoctypes, selectColours });
  const { quickFilterFields, loadOptions, ...data } = f.listProps;
  const fallbackClient = useFrappeClient();
  const c = client ?? fallbackClient;
  const api = React.useMemo(() => withFrappeApi(c), [c]);
  const queryClient = useQueryClient();
  const likeConfig = React.useMemo<ListLikeConfig<T> | undefined>(() => {
    if (!likeUser) return undefined;
    return {
      isLiked: (row) => likedBy(row).includes(likeUser),
      likedByTitle: (row) => likedBy(row).map((u) => f.userName(u)).join(", ") || undefined,
      onToggle: async (row, next) => {
        const name = String((row as { name?: unknown }).name ?? "");
        await c.call("frappe.desk.like.toggle_like", { doctype, name, add: next ? "Yes" : "No" });
        // Desk updates the heart in place (ui/like.js:31-50), no reload: rewrite the cached rows of this DocType's lists
        queryClient.setQueriesData<InfiniteData<{ rows: T[] }>>({ queryKey: ["sf-frappe", "list", doctype] }, (data) => data && {
          ...data,
          pages: data.pages.map((p) => ({ ...p, rows: p.rows.map((r) => {
            if (String((r as { name?: unknown }).name) !== name) return r;
            const users = likedBy(r).filter((u) => u !== likeUser);
            return { ...r, _liked_by: JSON.stringify(next ? [...users, likeUser] : users) };
          }) })),
        });
        // rc.3: and the cached document, so a record page open on it (FrappeSidebarLikes) shows the same like — no reload
        applyLikeToDoc(queryClient, doctype, name, likeUser, next);
      },
      onError: onLikeError,
      filter: { active: likedByMe, onChange: setLikedByMe },
    };
  }, [likeUser, likedByMe, c, doctype, queryClient, onLikeError, f.userName]); // eslint-disable-line react-hooks/exhaustive-deps
  const fallbackRef = React.useRef<((reason: "unreadable" | "refused" | "no-user", error?: unknown) => void) | undefined>(undefined);
  fallbackRef.current = typeof serverStorage === "object" && typeof serverStorage.savedFilters === "object" ? serverStorage.savedFilters.onFallback : undefined;
  const sessionRef = React.useRef<string | undefined>(undefined);
  // rc.4 (R3 decision): global saved filters are removed by authorized administrators only (Desk's "Is Global" users)
  const sysManagerRef = React.useRef(false);
  sysManagerRef.current = actsAsSystemManagerFor(likeSession);
  sessionRef.current = likeSession?.user && likeSession.user !== "Guest" ? likeSession.user : undefined;
  const metaRef = React.useRef(f.meta);
  metaRef.current = f.meta;
  const effectiveRowKey = (rowKey ?? data.rowKey) as (row: T) => string;
  // bulk gates: the user's rights on the DocType (Desk's `frm.perm`); the `permissions` prop overrides
  const perms = usePermissions(f.bundle);
  const { t, language } = useLocale();

  // Import / Export (docs/release/LISTVIEW-FRAPPE-PARITY.md). Import keeps Desk's client gate (model.js:434-442 via
  // list_view.js:1703); the server decides anyway (data_import.py:59-75). Export is offered to everyone, exactly as Desk
  // pushes it unconditionally (list_view.js:2075-2092) — owner decision Phase 27 #1, reversing the Phase 26 rule D.1
  // gate: the server is the authority (exporter.py:116-126 `can_export`) and FrappeExportDialog shows its refusal as a
  // permission error (FrappeErrorState), with no file and no success.
  const settings = useFrappeSettings();
  const { session } = settings;
  const menuOn = menu === false
    ? { import: false, export: false, reportExport: false, userPermissions: false, rolePermissions: false, customize: false, listSettings: false, new: false, reload: false, print: false }
    : { import: true, export: true, reportExport: false, userPermissions: true, rolePermissions: true, customize: true, listSettings: true, new: true, reload: true, print: true, ...(typeof menu === "object" ? menu : {}) };
  // Desk: `frappe.user_roles.includes("System Manager")` (list_view.js:1714-1733, 1772-1776); Customize needs create on
  // Custom Field + Property Setter (:1735-1754) — System Manager / Administrator in stock Frappe
  const sysManager = actsAsSystemManagerFor(session) && !!f.bundle;
  // Customize opens Desk's Customize Form: offered to the Administrator only (owner decision 2026-12-06), not to every
  // System Manager as in Desk
  const administrator = session?.user === "Administrator" && !!f.bundle;
  // 0.12.0-record.3 ("complete experience by default"): Desk's Actions are ALWAYS the default — a list that brings its
  // own (`bulkActions`, `renderBulkActions`, `renderActionsMenu`) gets them NEXT TO Desk's, no longer instead of them
  // (that was the 0.11.0-dev.18 / owner decision 2026-12-06 rule). Opt out with `bulk={false}` (no Desk actions) or
  // narrow with `bulk={{ exclude: [...] }}` / `only`.
  const bulkOn = bulk === false ? undefined : bulk ?? {};
  // rc.3 D-C3: with `menuTargets` an entry needs the host's destination too (strict); without, Desk's URL
  const targetOf = (key: "import" | "userPermissions" | "rolePermissions" | "customize", desk: string) =>
    menuTargets ? resolveMenuTarget(menuTargets[key], doctype) : { href: desk } as { href?: string; onSelect?: () => void };
  const navEntries = ([
    ["userPermissions", menuOn.userPermissions, t("listMenuUserPermissions"), targetOf("userPermissions", userPermissionsUrl(doctype))],
    ["rolePermissions", menuOn.rolePermissions, t("listMenuRolePermissions"), targetOf("rolePermissions", rolePermissionsUrl(doctype))],
    ["customize", menuOn.customize, t("listMenuCustomize"), targetOf("customize", customizeUrl(doctype, !!(f.bundle?.meta as { custom?: unknown } | undefined)?.custom))],
  ] as const).filter(([key, on, , target]) => on !== false && !!target && (key === "customize" ? administrator : sysManager));
  const showListSettings = menuOn.listSettings !== false && sysManager && !!f.meta;
  const [listSettingsOpen, setListSettingsOpen] = React.useState(false);
  const navigate = (url: string, entry: "import" | "userPermissions" | "rolePermissions" | "customize") => {
    if (onNavigate) onNavigate(url, entry); else if (typeof location !== "undefined") location.assign(url);
  };
  const importTarget = onImport ? { onSelect: onImport } : targetOf("import", dataImportListUrl(doctype));
  // 0.11.0 unified (final acceptance §5.2 + dev.15 owner decision 2026-12-06). Rights UNKNOWN (no roles yet / meta
  // loading) ⇒ Import and Export are not offered (fail closed). Rights KNOWN and refused ⇒ the entry stays, DISABLED with
  // the reason (a user sees what exists but cannot use it). Known and allowed ⇒ offered. Export's right is `canExport`
  // (System Manager or the level-0 export right — exporter.py:116-126 → permissions.py can_export).
  const rightsKnown = perms.known && !!f.bundle;
  // the provider's `deniedControls`: "hide" ⇒ a known refusal is not rendered either (0.11.0 final acceptance)
  const showDenied = useDeniedControls() === "disable";
  const doctypeName = f.translate(doctype, null);
  const importAllowed = canImport(f.bundle?.meta, session, perms.levels[0]);
  const importOffered = menuOn.import !== false && !!importTarget && !!f.bundle && !!Number((f.bundle.meta as { allow_import?: unknown }).allow_import ?? 0);
  const importDenied = importOffered && rightsKnown && showDenied && !importAllowed ? t("listNoImportRight").replace("{doctype}", doctypeName) : undefined;
  const showImport = menuOn.import !== false && !!importTarget && (importAllowed || !!importDenied);
  const exportAllowed = canExport(session, perms.levels[0]);
  const exportDenied = menuOn.export !== false && !!f.bundle && rightsKnown && showDenied && !exportAllowed ? t("listNoExportRight").replace("{doctype}", doctypeName) : undefined;
  const showExport = menuOn.export !== false && !!f.bundle && (exportAllowed || !!exportDenied);
  // Report-view export (export_query): Desk's report view offers it only with `frappe.model.can_export` (report_view.js:1646)
  const showReportExport = menuOn.reportExport === true && !!f.bundle && !!f.reportExport && canExport(session, perms.levels[0]);
  const [reportExporting, setReportExporting] = React.useState(false);
  // record.3: the ⋯ Print (the list printout) and the visible columns it prints (the user's column choice)
  const [printingList, setPrintingList] = React.useState(false);
  // record.4 list print scope: rows read beyond the page, and the full names of their users (reportview's user_info)
  const printUsers = React.useRef<Record<string, string>>({});
  const loadPrintRows = (names?: string[]) => async (limit: number): Promise<T[]> => {
    const req = f.request;
    if (!req) return [];
    const res = await reportviewGet<T>(c, doctype, {
      fields: req.fields, order_by: req.order_by, limit_start: 0, limit_page_length: limit, withCommentCount: false, group_by: req.group_by,
      ...(names ? { filters: [[doctype, "name", "in", names]] as FrappeFilter[] } : { filters: req.filters, or_filters: req.or_filters }),
    });
    for (const [id, u] of Object.entries(res.userInfo ?? {})) if (u?.fullname) printUsers.current[id] = String(u.fullname);
    // `user_info` covers assignees only (reportview.py:282-284): the owner / modified_by of rows beyond the page are looked
    // up as the list does (best effort: a site that hides the User list leaves ids), so a record prints the same either way
    const ids = new Set<string>();
    for (const r of res.rows as Record<string, unknown>[]) for (const k of ["owner", "modified_by"]) { const v = r[k]; if (typeof v === "string" && v && v !== "Administrator" && !printUsers.current[v] && f.userName(v) === v) ids.add(v); }
    if (ids.size) {
      try {
        const us = await c.getList<{ name: string; full_name?: string }>("User", { fields: ["name", "full_name"], filters: [["name", "in", [...ids]]], limit_page_length: ids.size });
        for (const u of us) if (u.full_name) printUsers.current[u.name] = u.full_name;
      } catch { /* ids stay */ }
    }
    return res.rows;
  };
  const [visibleColumnKeys, setVisibleColumnKeys] = React.useState<string[] | null>(null);
  const L = { importEntry: t("listMenuImport"), exportEntry: t("listBulkExport"), moreActions: t("listMenuMore"), reportExportEntry: t("listMenuReportExport"), ...ioLabels };
  // Desk's Actions on the checked rows (shared with FrappeReportView, P36b bulk): selection → document names, the
  // header Actions menu (default) or the opt-in bar, the dialogs and the outcome line
  const [exporting, setExporting] = React.useState<{ names?: string[]; allMatching?: boolean } | null>(null);
  const sa = useFrappeSelectionActions<T>({
    client: c, doctype, meta: f.meta, bundle: f.bundle, perms, allowEdit: !!f.settings?.allow_edit, rows: (data.rows ?? []) as T[], rowKey: effectiveRowKey, bulk: bulkOn,
    // the selection's Export: with canExport (refused and known ⇒ disabled with the reason), or — the documented opt-out —
    // `bulk.exportNeedsRight: false` (Desk's unconditional entry; the server refuses without the right). The ⋯ menu's
    // Export stays canExport-gated.
    exportAction: bulkOn?.exportNeedsRight === false && menuOn.export !== false && !!f.bundle
      ? { label: L.exportEntry, open: setExporting }
      : showExport ? { label: L.exportEntry, open: setExporting, denied: exportDenied } : undefined,
    host: { selectionMode: rest.selectionMode, renderBulkActions: rest.renderBulkActions, bulkActions: rest.bulkActions, renderActionsMenu: rest.renderActionsMenu, onActionsOpenChange: rest.onActionsOpenChange, onSelectionChange: rest.onSelectionChange },
  });
  const selectedCount = sa.selectedCount;
  const bulkBusy = sa.busy;
  const bulkMessage = sa.message;
  realtimePaused.current = selectedCount > 0 || bulkBusy;
  // Desk: frappe.set_route("list", "data-import", { reference_doctype }) — the Data Import LIST (list_view.js:1703-1712)
  const doImport = () => (importTarget?.onSelect ? importTarget.onSelect() : navigate(importTarget?.href ?? dataImportListUrl(doctype), "import"));
  // Desk's sidebar (opt-in) and its "Toggle Sidebar" menu entry (list_view.js:1756-1762)
  const sidebarCfg = sidebar ? (typeof sidebar === "object" ? sidebar : {}) : null;
  const [sidebarOpen, setSidebarOpen] = React.useState(sidebarCfg?.open !== false);

  // Create: Desk shows "Add {DocType}" and the empty-state create only with `frappe.model.can_create` (list_view.js:279-296, 497-537)
  // `create.canCreate` (rc.4) replaces the DocType's create right when given — a host's `false` is a known refusal
  const createRight = typeof create === "object" && typeof create.canCreate === "boolean" ? create.canCreate : undefined;
  const mayCreate = create !== false && (createRight ?? perms.can("create"));
  // Known and refused → "Add {DocType}" stays, disabled with the reason (dev.15); unknown → hidden as before (rule 9)
  const createDenied = create !== false && !mayCreate && showDenied && (createRight === false || rightsKnown) ? t("listNoCreateRight").replace("{doctype}", doctypeName) : undefined;
  // Run 1 B-61: the DocType's name in the session language (Desk __(doctype)) wherever the list says it
  const doctypeLabel = f.translate(doctype, null);
  const [creating, setCreating] = React.useState(false);
  const createCfgRaw = typeof create === "object" ? create : undefined;
  // Run 1 B-48 (Desk list_view.js:308-326 make_new_doc): a new document starts with the list's "=" / tree filters on
  // editable non-standard fields; the app's own route options win
  // rc.4 (R3, B-48 race): from the filters the user SEES — the list's applied query, else the query it starts with (URL,
  // `initialQuery`) — plus the app's base filters; not from the row request, which does not exist until List View Settings
  // answered and the list reported its state (an early "Add" then started the document without the filters)
  const shownQuery = f.appliedQuery ?? (data as { initialQuery?: FilterQuery }).initialQuery ?? rest.initialQuery;
  const filterOptions = React.useMemo(() => {
    const out: Record<string, unknown> = {};
    const fields = new Map(((f.bundle?.meta.fields ?? []) as { fieldname: string; read_only?: unknown }[]).map((df) => [df.fieldname, df]));
    let fromQuery: unknown[] = [];
    if (shownQuery && f.meta) { try { fromQuery = queryToTuples(shownQuery, f.meta); } catch { fromQuery = []; } }
    for (const flt of [...((effectiveBaseFilters ?? []) as unknown[]), ...fromQuery]) {
      if (!Array.isArray(flt) || flt.length < 3) continue;
      // [doctype, field, op, value] or the 3-item [field, op, value] form
      const [dt, field, op, value] = (flt.length >= 4 ? flt : [doctype, ...flt]) as [string, string, string, unknown];
      if (dt !== doctype || !["=", "descendants of (inclusive)", "descendants of", "ancestors of"].includes(String(op))) continue;
      const df = fields.get(String(field));
      if (df && !Number(df.read_only ?? 0) && !STD_FIELDS.has(String(field))) out[String(field)] = value;
    }
    return out;
  }, [shownQuery, effectiveBaseFilters, f.meta, f.bundle, doctype]);
  const createCfg = createCfgRaw ? { ...createCfgRaw, defaults: { ...createCfgRaw.defaults, routeOptions: { ...filterOptions, ...createCfgRaw.defaults?.routeOptions } } } : undefined;
  // P35 integration: `create` without render / onCreate → Quick Entry (eligible DocType) or the host's full form
  const qeDefault = !!createCfg && !createCfg.render && !createCfg.onCreate && !onCreate;
  const qeEligible = qeDefault && f.bundle ? createCfg?.quickEntry !== false && quickEntryFields(f.bundle.meta).eligible : undefined;
  const toFullForm = qeDefault && qeEligible === false && createCfg?.onOpenFullForm && f.bundle
    ? () => createCfg.onOpenFullForm!(newDoc(f.bundle!, { user: session?.user, userFullname: session?.fullName, userDefaults: settings.userDefaults, ...createCfg.defaults }))
    : undefined;
  const renderCreate = createCfg?.render ?? (qeDefault && f.bundle && !toFullForm ? (p: { open: boolean; onOpenChange(open: boolean): void; onCreated(doc: Record<string, unknown>): void }) => {
    const qe = <FrappeQuickEntry doctype={doctype} open={p.open} onOpenChange={p.onOpenChange} onCreated={p.onCreated} defaults={createCfg?.defaults}
      onOpenFullForm={createCfg?.onOpenFullForm ? (d) => { p.onOpenChange(false); createCfg.onOpenFullForm!(d); } : undefined} />;
    return client ? <FrappeProvider client={client} serverMessages={false}>{qe}</FrappeProvider> : qe;
  } : undefined);
  const startCreate = toFullForm ?? (renderCreate ? () => setCreating(true) : (createCfg?.onCreate ?? onCreate));
  const addButton = (mayCreate || createDenied) && createCfg && startCreate ? (
    <Denied reason={createDenied}>
      <Button className="gap-1.5 shrink-0" onClick={startCreate} data-testid="sf-list-add"><Plus className="h-4 w-4" aria-hidden /> {createCfg.label ?? t("listAddDoctype").replace("{doctype}", doctypeLabel)}</Button>
    </Denied>
  ) : undefined;
  const createdNode = mayCreate && renderCreate ? renderCreate({
    open: creating, onOpenChange: setCreating,
    onCreated: () => { setCreating(false); void invalidateFrappeList(queryClient, doctype); },
  }) : null;
  // 0.12.0-record.3 ("complete experience by default"): the ⋯ menu carries every applicable standard entry, each with its
  // own opt-out (`menu={{ new: false, reload: false, print: false, ... }}`) and the app's own entries after them
  // (`menuExtra`). New: the list's create path (the same as "Add {DocType}"), offered as the create right allows. Reload:
  // the list's rows and count again, keeping filters / sort / page. Print: the list printout through the DS print flow
  // (ListPrintDialog: format, page size, preview; the browser's dialog last), gated by the level-0 `print` right as
  // Desk's report view (report_view.js:1557-1558 `frappe.model.can_print`). Remind / Undo / Redo are record-level in the
  // DS (FrappeReminder, the form's history): a list has no document for them, so they are not offered here.
  const showNew = menuOn.new !== false && !!startCreate && (mayCreate || !!createDenied);
  const showReload = menuOn.reload !== false && !!f.bundle;
  const printAllowed = rightsKnown && perms.can("print");
  const printDenied = menuOn.print !== false && rightsKnown && showDenied && !printAllowed ? t("listNoPrintRight").replace("{doctype}", doctypeName) : undefined;
  const showPrint = menuOn.print !== false && !!f.bundle && (printAllowed || !!printDenied);
  const extraEntries = (menuExtra ?? []).filter((x) => !x.hidden && x.permitted !== false && x.permitted !== null);
  const lock = (reason?: string) => (reason ? <><Lock className="ms-auto size-4" aria-hidden /><span className="sr-only">{reason}</span></> : null);
  const firstGroup = showNew || showReload;
  const ioGroup = showImport || showExport || showReportExport || showPrint;
  const deskGroup = navEntries.length > 0 || !!sidebarCfg || showListSettings;
  const menuNode = firstGroup || ioGroup || deskGroup || extraEntries.length ? (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="icon" aria-label={L.moreActions} data-testid="sf-list-menu"><MoreHorizontal className="h-4 w-4" /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {showNew && <DropdownMenuItem data-menu="new" disabled={!!createDenied} title={createDenied} data-denied={createDenied} onSelect={() => startCreate?.()}><Plus className="me-2 h-4 w-4" /> {t("listMenuNew").replace("{doctype}", doctypeLabel)}{lock(createDenied)}</DropdownMenuItem>}
        {showReload && <DropdownMenuItem data-menu="reload" onSelect={() => { void invalidateFrappeList(queryClient, doctype); }}><RefreshCw className="me-2 h-4 w-4" /> {t("listMenuReload")}</DropdownMenuItem>}
        {firstGroup && ioGroup && <DropdownMenuSeparator />}
        {showPrint && <DropdownMenuItem data-menu="print" disabled={!!printDenied} title={printDenied} data-denied={printDenied} onSelect={() => setPrintingList(true)}><Printer className="me-2 h-4 w-4" /> {t("listBulkPrint")}{lock(printDenied)}</DropdownMenuItem>}
        {showImport && <DropdownMenuItem disabled={!!importDenied} title={importDenied} data-denied={importDenied} onSelect={() => doImport()}><Upload className="me-2 h-4 w-4" /> {L.importEntry}{lock(importDenied)}</DropdownMenuItem>}
        {showExport && <DropdownMenuItem disabled={!!exportDenied} title={exportDenied} data-denied={exportDenied} onSelect={() => setExporting({})}><Download className="me-2 h-4 w-4" /> {L.exportEntry}{lock(exportDenied)}</DropdownMenuItem>}
        {showReportExport && <DropdownMenuItem onSelect={() => setReportExporting(true)}><FileSpreadsheet className="me-2 h-4 w-4" /> {L.reportExportEntry}</DropdownMenuItem>}
        {deskGroup && (firstGroup || ioGroup) && <DropdownMenuSeparator />}
        {navEntries.map(([key, , label, target]) => (
          <DropdownMenuItem key={key} data-menu={key} onSelect={() => (target!.onSelect ? target!.onSelect() : navigate(target!.href!, key))}>{key === "customize" ? <Wrench className="me-2 h-4 w-4" /> : <ShieldCheck className="me-2 h-4 w-4" />} {label}</DropdownMenuItem>
        ))}
        {sidebarCfg && <DropdownMenuItem onSelect={() => setSidebarOpen((o) => !o)}><PanelLeft className="me-2 h-4 w-4" /> {t("listToggleSidebar")}</DropdownMenuItem>}
        {showListSettings && <DropdownMenuItem data-menu="listSettings" onSelect={() => setListSettingsOpen(true)}><Settings2 className="me-2 h-4 w-4" /> {t("listMenuListSettings")}</DropdownMenuItem>}
        {extraEntries.length > 0 && (firstGroup || ioGroup || deskGroup) && <DropdownMenuSeparator />}
        {extraEntries.map((x, i) => {
          const reason = x.disabled ? x.disabledReason : undefined;
          return (
            <React.Fragment key={x.id}>
              {i > 0 && (x.group ?? "") !== (extraEntries[i - 1].group ?? "") && <DropdownMenuSeparator />}
              <DropdownMenuItem data-menu={`extra:${x.id}`} disabled={!!x.disabled} title={reason} data-denied={x.denied ? reason : undefined}
                className={x.destructive ? "text-destructive focus:text-destructive" : undefined} onSelect={() => { void x.onSelect?.(); }}>
                {x.icon ? <span className="me-2 inline-flex [&_svg]:h-4 [&_svg]:w-4" aria-hidden>{x.icon}</span> : null}{x.label}{x.denied ? lock(reason) : null}
              </DropdownMenuItem>
            </React.Fragment>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  ) : null;
  const asideNode = React.useMemo(() => {
    if (!sidebarCfg || !f.meta) return undefined;
    const meta = f.meta;
    const own = Array.isArray(f.userSettings?.group_by_fields) ? (f.userSettings!.group_by_fields as unknown[]).map(String) : [];
    // G-2: the host may drop "assigned_to" (`sidebar.assignedTo: false`); default kept for Desk parity
    const optIn = (sidebarCfg as { assignedTo?: boolean }).assignedTo !== false;
    const fields = [...new Set(sidebarCfg.fields ?? [...DEFAULT_SIDEBAR_GROUP_BY, ...own].filter((x) => x !== "assigned_to" || optIn))].filter((x) => x === "assigned_to" || meta.known.has(x));
    const labelOf = (x: string) => (x === "assigned_to" ? t("listAssigned") : x === "owner" ? t("listOwner") : meta.filterFields.find((ff) => ff.name === x)?.label ?? x);
    const userFields = Object.values(meta.fieldDefs).filter((d) => d.fieldtype === "Link" && d.options === "User").map((d) => d.fieldname).concat(["owner", "modified_by"]);
    const checkFields = [...meta.fieldtypes.entries()].filter(([, ft]) => ft === "Check").map(([n]) => n);
    return (
      <FrappeGroupBySidebar doctype={doctype} client={c} fields={fields} filters={f.request?.filters} labelOf={labelOf} userName={f.userName}
        userFields={userFields} checkFields={checkFields} user={session?.user} tags={sidebarCfg.tags !== false && !f.settings?.disable_sidebar_stats} />
    );
  }, [sidebarCfg?.fields?.join(","), sidebarCfg?.tags, (sidebarCfg as { assignedTo?: boolean } | null)?.assignedTo, !!sidebarCfg, f.meta, f.userSettings, f.request?.filters, f.settings, f.userName, doctype, c, session?.user, t]); // eslint-disable-line react-hooks/exhaustive-deps
  const server = typeof serverStorage === "object" ? serverStorage : serverStorage ? {} : null;
  const storage = React.useMemo(() => {
    if (rest.storage !== undefined || !server || !f.ready) return rest.storage;
    return {
      prefs: server.userSettings === false ? undefined : createFrappeUserSettings(c, { doctype, initial: f.userSettings, meta: () => metaRef.current }),
      saved: server.savedFilters === false ? undefined
        : typeof server.savedFilters === "object" && server.savedFilters.fallback === "local"
          ? createFrappeSavedFilters(c, { user: () => server.user ?? sessionRef.current, meta: () => metaRef.current, global: server.global, doctype, canDeleteGlobal: () => sysManagerRef.current, legacyLocal: server.legacyLocal ?? true, fallback: "local", localLabel: t("sfThisBrowser"), onFallback: (r, e) => fallbackRef.current?.(r, e) })
          : !server.user ? undefined : createFrappeSavedFilters(c, { user: server.user, meta: () => metaRef.current, global: server.global, doctype, legacyLocal: server.legacyLocal, canDeleteGlobal: () => sysManagerRef.current }),
    };
  }, [rest.storage, server?.user, server?.userSettings, typeof server?.savedFilters === "object" ? server.savedFilters.fallback ?? "object" : server?.savedFilters, server?.global, server?.legacyLocal, !!server, f.ready, c, doctype, t]); // eslint-disable-line react-hooks/exhaustive-deps
  // record.5: known rights with select but not read — Frappe would answer names only; show Desk's "Not permitted" instead
  if (isSelectOnly(perms)) return <FrappeListNotPermitted doctypeLabel={doctypeLabel} toolbar={rest.toolbarLeading} />;
  return (
    <>
    <ListView<T>
      // remount once the DocType is known, so default columns and quick filters initialise from it
      // rc.4: and again when the URL changed under it (Back / Forward with `urlState`), so it restarts from the URL
      key={`${f.ready ? "ready" : "meta"}-${f.reloads}-${f.urlGeneration}`}
      viewKey={doctype}
      quickFilterFields={rest.quickFilterFields ?? quickFilterFields}
      loadOptions={rest.loadOptions ?? loadOptions}
      {...rest}
      // Run 1 B-26: with the Sort-by menu on, its options are Desk's (sort_selector.js), not just the visible columns
      // record.3: the Sort-by menu is on by default (ListView `controls.sortMenu`), so Desk's options apply unless `false`
      controls={rest.controls?.sortMenu !== false && !rest.controls?.sortMenuOptions?.options && f.bundle
        ? { ...rest.controls, sortMenuOptions: { ...rest.controls?.sortMenuOptions, options: sortOptionsFromMeta(f.bundle.meta as never, t, (x, c) => f.translate(x, c)) } }
        : rest.controls}
      storage={storage}
      emptyMessage={rest.emptyMessage ?? t("listEmptyNone").replace("{doctype}", doctypeLabel)}
      emptyFilteredMessage={rest.emptyFilteredMessage ?? t("listEmptyFilteredDoctype").replace("{doctype}", doctypeLabel)}
      emptyAction={rest.emptyAction ?? (mayCreate && startCreate ? { label: t("listCreateFirst").replace("{doctype}", doctypeLabel), onClick: startCreate } : undefined)}
      // Run 1 B-55 (decision B-D5): the filtered-empty state also offers "Create a new …" to a user who may create;
      // the DocType's description under the first-record message
      emptyFilteredAction={rest.emptyFilteredAction ?? (mayCreate && startCreate ? { label: t("formCreateNew").replace("{doctype}", doctypeLabel), onClick: startCreate } : undefined)}
      emptyDescription={rest.emptyDescription ?? (f.bundle?.meta.description ? f.translate(String(f.bundle.meta.description), null) : undefined)}
      // 0.11.0 final acceptance: checkboxes only when a selection can lead to an action (no checkboxes for a user who may
      // do nothing with the selection); an explicit `selectable={false}` still wins. Desk's Actions are on by default
      // (`bulk` defaults to {}, 0.11.0-dev.17)
      selectable={rest.selectable === false ? false : bulkOn || rest.selectable ? sa.canSelect : undefined}
      primaryAction={rest.primaryAction ?? addButton}
      pageSizes={rest.pageSizes ?? DESK_PAGE_SIZES}
      // Desk offers "Is Global" to System Managers / the Administrator only (list_filter.js:6)
      savedFiltersGlobal={rest.savedFiltersGlobal ?? actsAsSystemManagerFor(session)}
      aside={rest.aside ?? asideNode}
      asideOpen={rest.asideOpen ?? (asideNode ? sidebarOpen : undefined)}
      toolbarActions={menuNode || rest.toolbarActions ? <>{rest.toolbarActions}{menuNode}</> : undefined}
      {...sa.listProps}
      {...data}
      onVisibleColumnsChange={(keys: string[]) => { setVisibleColumnKeys(keys); rest.onVisibleColumnsChange?.(keys); }}
      onStateChange={onQueryStateChange ? (st: ListQueryState) => { data.onStateChange(st); onQueryStateChange(st); } : data.onStateChange}
      like={likeConfig}
      rowKey={rowKey ?? data.rowKey}
    />
    {sa.dialogs}
    {createdNode}
    {showListSettings && f.bundle && listSettingsOpen && (
      <FrappeListSettingsDialog client={c} doctype={doctype} meta={f.bundle.meta as never} settings={f.settings} open onOpenChange={setListSettingsOpen}
        hasIndicator={!!f.meta && hasIndicatorFn({ isSubmittable: f.meta.isSubmittable, workflow: workflow === undefined ? indicatorWorkflowFromMeta(f.bundle.meta) : workflow || undefined, states: f.meta.states, hasField: f.meta.hasField, getIndicator })} />
    )}
    {printingList && (
      <ListPrintDialog<T> open onOpenChange={setPrintingList} title={doctypeLabel} rows={(data.rows ?? []) as T[]}
        // record.4: Current page / Selected records / All matching records — the last two read through the list's own
        // request (reportview.get: same fields, filters, sort; the server applies the permissions), capped (LIST_PRINT_CAP)
        scope={{
          selected: sa.selectedNames.length ? { count: sa.selectedNames.length, load: loadPrintRows(sa.selectedNames) } : undefined,
          all: f.request ? { count: data.totalLabel === undefined && !data.totalPending && typeof data.total === "number" ? data.total : null, load: loadPrintRows() } : undefined,
        }}
        columns={printColumns(data.columns as ColumnDef<T>[], visibleColumnKeys)} cellText={(row, col) => frappeCellText(row as Record<string, unknown>, col, language, (id) => printUsers.current[id] || f.userName(id), f.indicatorLabel, t("yes"), t("no"))} />
    )}
    {bulkMessage && <p className="mt-2 text-sm text-muted-foreground" role="status">{bulkMessage}</p>}
    {f.bundle && exporting && (
      <FrappeExportDialog api={api} bundle={f.bundle} open onOpenChange={(o) => !o && setExporting(null)} selectedNames={exporting.names} defaultRecords={exporting.allMatching ? "by_filter" : undefined}
        filters={f.request?.filters} levels={perms.known ? perms.levels : undefined} labels={ioLabels} showFieldnames={exportShowFieldnames} />
    )}
    {f.bundle && f.reportExport && reportExporting && (
      <FrappeReportExportDialog api={api} doctype={doctype} open onOpenChange={(o) => !o && setReportExporting(false)} {...f.reportExport} offerTranslate={language !== "en"}
        // Run 1 E-19: the checked rows are exported as selected_items (report_view.js:1646-1723), not every matching row
        selectedNames={sa.selectedNames.length ? sa.selectedNames : undefined} />
    )}
    </>
  );
}

/** record.3: the columns the list printout shows — the user's visible columns (plus always-visible ones), else the
 *  columns not hidden by default. */
function printColumns<T>(columns: ColumnDef<T>[], visible: string[] | null): ColumnDef<T>[] {
  if (!visible) return columns.filter((c) => !c.hidden);
  const locked = columns.filter((c) => c.alwaysVisible && !visible.includes(c.key));
  return [...locked, ...visible.map((k) => columns.find((c) => c.key === k)).filter((c): c is ColumnDef<T> => !!c)];
}

/** record.3: Desk's row-meta columns as print text (status indicator, tags, assignees, likes, comment count); other
 *  columns through Core `listCellText` (with user ids as full names). */
function frappeCellText<T>(row: Record<string, unknown>, col: ColumnDef<T>, language: "en" | "ar", userName: (id: string) => string, indicatorLabel: (row: Record<string, unknown>) => string, yes: string, no: string): string {
  const field = col.field ?? col.key;
  const v = row[field];
  const list = (x: unknown): unknown[] => { if (Array.isArray(x)) return x; if (typeof x !== "string" || !x) return []; try { const a = JSON.parse(x); return Array.isArray(a) ? a : []; } catch { return []; } };
  if (col.key === "__indicator") return indicatorLabel(row);
  if (field === "_user_tags") return String(v ?? "").split(",").map((x) => x.trim()).filter(Boolean).join(", ");
  if (field === "_assign" || field === "_liked_by") return list(v).map((u) => userName(String(u))).join(", ");
  if (field === "_comments") { const n = list(v).length; return n ? String(n) : ""; }
  if ((field === "owner" || field === "modified_by") && typeof v === "string") return userName(v);
  return listCellText(v, col, language, [yes, no]);
}

/** `_liked_by` is a JSON list of user ids (desk/like.py); anything else counts as nobody. */
function likedBy(row: unknown): string[] {
  const v = (row as { _liked_by?: unknown })?._liked_by;
  if (Array.isArray(v)) return v.map(String);
  if (typeof v !== "string" || !v) return [];
  try { const a = JSON.parse(v); return Array.isArray(a) ? a.map(String) : []; } catch { return []; }
}
