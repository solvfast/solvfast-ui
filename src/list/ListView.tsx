/**
 * ListView — the batteries-included list: Sear's DataGrid layout and look (toolbar, glass table card, pill pager) on
 * `useListState`, with PMO's features available by props. Defaults reproduce Sear's DataGrid; PMO's extra controls
 * appear when used: `selectable` + `bulkActions`, `groupByOptions`, `controls.sortMenu`, `controls.quickFiltersCustomizable`,
 * `rowActions`, `error` + `onRetry`. Nothing here talks to a server: the Frappe entry wraps this component.
 */
import * as React from "react";
import { Search, SlidersHorizontal } from "lucide-react";
import { Badge } from "../primitives/badge";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "../primitives/sheet";
import { useIsPhone } from "../theme/breakpoints";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "../primitives/alert-dialog";
import { Button } from "../primitives/button";
import { Denied } from "../primitives/denied";
import { Input } from "../primitives/input";
import { cn } from "../lib/cn";
import { loc, type Localized } from "../lib/localized";
import { useLocale } from "../theme/ThemeProvider";
import type { ColumnDef } from "./model/columns";
import { FilterBuilder, type LoadOptions } from "./parts/FilterBuilder";
import { BulkActionBar, ListActionsMenu, ListPagination, selectionActionsMenu, type BulkAction, type BulkActionContext } from "./parts/ListFooter";
import { isActionAllowed } from "../lib/actions";
import { GroupedListTable, ListTable, type ListActivity, type ListLikeConfig } from "./parts/ListTable";
import { ColumnManager, GroupByMenu, QuickFilters, SavedFilters, SortMenu } from "./parts/Toolbar";
import { useListState, type UseListStateOptions } from "./useListState";
import { agentSlug, useAgentList } from "../agent/hooks";
import type { FilterCondition } from "./model/filters";

const AGENT_OPS: Record<string, Operator> = {
  "=": "equals", "==": "equals", equals: "equals", is: "equals", "!=": "not_equals", not_equals: "not_equals",
  like: "like", contains: "like", "not like": "not_like", not_like: "not_like", in: "in", "not in": "not_in", not_in: "not_in",
  ">": "gt", gt: "gt", "<": "lt", lt: "lt", ">=": "gte", gte: "gte", "<=": "lte", lte: "lte",
  set: "is_set", is_set: "is_set", "not set": "is_not_set", is_not_set: "is_not_set", between: "between", timespan: "timespan",
};
/** The agent's operator words ("=", ">", "like", "in"…) as the list's operators; default equals (in for a list). */
function agentOperator(op: string | undefined, value: unknown): Operator {
  return AGENT_OPS[String(op ?? "").trim().toLowerCase()] ?? (Array.isArray(value) ? "in" : "equals");
}
import type { FiscalYear, Operator } from "./model/filters";
import { ListActionsContext } from "./ListActionsContext";
import { EMPTY_QUERY } from "./model/filters";
import { intlLocale } from "../lib/intlLocale";

export interface RowAction<T> {
  key: string;
  label: Localized;
  icon: React.ComponentType<{ className?: string }>;
  /** "destructive" = Sear's delete button look. */
  tone?: "default" | "destructive";
  onSelect: (row: T) => void | Promise<void>;
  /** Ask first (AlertDialog). */
  confirm?: { title: Localized; description?: Localized; confirmLabel?: Localized };
  hidden?: (row: T) => boolean;
  /** 0.11.0 final acceptance (owner task §5.2): the effective permission. With the key present only `true` shows the
   *  action (unknown / loading / false ⇒ not drawn — in the row cell and on phone cards); without it, unchanged. When no
   *  action is left for any shown row, the actions column itself is not drawn. */
  permitted?: boolean | null | "unknown";
}

/** The row actions offered for `row` (canonical rule, src/lib/actions.ts): not hidden for it, permitted when gated. */
export function rowActionsFor<T>(actions: readonly RowAction<T>[] | undefined, row: T): RowAction<T>[] {
  return (actions ?? []).filter((a) => isActionAllowed({ hidden: !!a.hidden?.(row), ...("permitted" in a ? { permitted: a.permitted } : {}) }));
}

export interface ListViewControls {
  search?: boolean;
  savedFilters?: boolean;
  filter?: boolean;
  columns?: boolean;
  /** PMO's "Sort by" menu (with Clear). **Default on since 0.12.0-record.3** (it was off; header sorting is always there
   *  too); `false` hides it. */
  sortMenu?: boolean;
  /** Run 1 (B-26, Desk sort_selector.js): the Sort-by menu's options independent of the visible columns (e.g. modified,
   *  name, creation, the title field — `frappeSortOptions(meta)`); a separate direction button; `clearable: false` drops
   *  Clear. Only with `sortMenu`. Defaults: the visible columns, no direction button, clearable (the 0.6 menu). */
  sortMenuOptions?: { options?: { key: string; label: import("../lib/localized").Localized }[]; directionToggle?: boolean; clearable?: boolean };
  /** PMO's quick-filter picker (users choose the fields). Default off. */
  quickFiltersCustomizable?: boolean;
}

export interface ListViewProps<T> extends UseListStateOptions<T> {
  /** 0.13.0 AI Copilot layer: this list's id for the agent (default `<agentEntity>_list` or `list`); `false` keeps it out
   *  of the agent's view. No effect outside an AgentProvider. */
  agentId?: string | false;
  /** 0.13.0: the entity (DocType) the list shows, for the agent's snapshot. */
  agentEntity?: string;
  /** Desk's Like heart per row and "Liked by me" header toggle (`ListTable`'s `like`). */
  like?: ListLikeConfig<T>;
  /** Desk's header count and row activity in the last cell, before the heart (`ListTable`'s `activity`). */
  activity?: ListActivity<T>;
  /** Desk's "20 of 24" in the header's last cell: the rows on this page of the rows matching the search and filters.
   *  An `activity.header` wins. */
  count?: boolean;
  onRowClick?: (row: T) => void;
  /** 0.11.0-dev.19: the row's URL — the primary column becomes a real link (`ListTable`'s `rowHref`). */
  rowHref?: (row: T) => string | undefined;
  rowClassName?: (row: T) => string | undefined;
  rowActions?: RowAction<T>[];
  selectable?: boolean;
  bulkActions?: BulkAction<T>[];
  renderBulkActions?: (ctx: { keys: string[]; rows: T[]; clear: () => void }) => React.ReactNode;
  loading?: boolean;
  error?: React.ReactNode | boolean;
  onRetry?: () => void;
  /** Shown when there are no rows and nothing is filtered (default: "No data yet"). */
  emptyMessage?: React.ReactNode;
  /** Trailing toolbar content (always shown; on phones inside the filter sheet's "more" row). */
  toolbarActions?: React.ReactNode;
  /** 0.11.0-rc.4: leading toolbar content that stays in the toolbar at every width (e.g. the view switcher). */
  toolbarLeading?: React.ReactNode;
  /**
   * The page's primary action (e.g. "New" / Desk's "Add {DocType}"), last in the toolbar. In the default header mode it
   * gives way to the Actions menu while ANY row is selected and comes back when the selection is empty (Desk's
   * toggle_actions_menu_button, list_view.js:590-598, called from on_row_checked :1634 whatever the menu holds).
   */
  primaryAction?: React.ReactNode;
  /**
   * What the user may do here. `create: false` shows `primaryAction`, `emptyAction` and `emptyFilteredAction` DISABLED
   * with the reason (`createDeniedReason`, default "You don't have permission to create") instead of usable — the
   * control stays visible so the user sees it exists. Omitted / `true` / unknown = as given. Source-agnostic: a Frappe
   * list fills it from the DocType rights (`useCan`), an app from its own rules.
   */
  permissions?: { create?: boolean; createDeniedReason?: string };
  /**
   * Where a selection's actions live.
   * - `"header"` (default since 0.7.0 — Frappe Desk's own layout, owner decision P36): no extra row. While rows are
   *   selected the table header shows "{n} items selected" + Clear instead of the column titles, and the toolbar's
   *   `primaryAction` is replaced, in the same place, by an **Actions** menu of `bulkActions` (+ `renderActionsMenu`);
   *   with nothing to offer no menu is drawn (0.11.0 final acceptance; before, a disabled "No actions available" item).
   *   `renderBulkActions` content stays in the toolbar next to it. Clearing the selection restores `primaryAction`.
   *   0.11.0 final acceptance (owner task §5.2): when NOTHING may be done with the selection (no visible / permitted
   *   action and no `renderActionsMenu` content) no Actions trigger is drawn — no "No actions available" item — and
   *   `primaryAction` stays in its place.
   * - `"bar"` (explicit opt-in, NOT Desk; the 0.4.x–0.6.x default): a bulk bar above the table with one button per action;
   *   the header and `primaryAction` never change.
   */
  selectionMode?: "bar" | "header";
  /** Header mode: extra Actions-menu content (DropdownMenuItems), e.g. actions the server computes when the menu opens. */
  renderActionsMenu?: (ctx: BulkActionContext<T>) => React.ReactNode;
  /** Header mode: the Actions menu opened / closed (Desk asks the server for workflow actions on every opening). */
  onActionsOpenChange?: (open: boolean) => void;
  /** Header mode: the Actions button's label (default "Actions"). */
  actionsLabel?: React.ReactNode;
  controls?: ListViewControls;
  /** Link-field options for filters. */
  loadOptions?: LoadOptions;
  /** Loads fiscal years for the date filters' "Fiscal Year" when the filter first opens (or pass `fiscalYears`). */
  loadFiscalYears?: () => Promise<FiscalYear[]>;
  /** A note under the toolbar about how search works right now (the Frappe entry uses it for rule C2). */
  searchHint?: React.ReactNode;
  /** Server mode + grouped: fetch the next chunk (the banner's "Load more"). */
  onLoadMore?: () => void;
  /** Server mode: text shown instead of the numeric total (e.g. "1,000+", or "" when the count is off). */
  totalLabel?: string;
  /** Server mode: the total is still being counted — no "Select all matching" until it is known. */
  totalPending?: boolean;
  /** Server mode: more rows may follow the current page even though `total` says otherwise (capped or unknown count). */
  hasMore?: boolean;
  /** Empty list with nothing filtered: a button under the message (e.g. "Create your first …"). */
  emptyAction?: { label: React.ReactNode; onClick: () => void };
  /** Message when filters or search hide every row (default: "No records match the current filters."). */
  emptyFilteredMessage?: React.ReactNode;
  /** Run 1 (B-55, Desk list_view.js:497-537): a second button in the filtered-empty state, beside Clear filters (e.g.
   *  "Create a new …" for a user who may create). */
  emptyFilteredAction?: { label: React.ReactNode; onClick: () => void };
  /** Run 1 (E-14, the CRM's money lists, Desk report view "Show Totals"): a totals row (`<tfoot>`) summing the total
   *  columns (`ColumnDef.total`, default numeric fieldtypes) over every filtered row (server mode: the loaded rows), per
   *  currency when a column has `currency`; the user's "Show totals row" switch in the column manager, remembered with
   *  the prefs (`defaultShown`, default true). */
  totals?: boolean | { label?: React.ReactNode; defaultShown?: boolean };
  /** Run 1 (B-55): a line under the empty message (e.g. the DocType's description) and an illustration above it. */
  emptyDescription?: React.ReactNode;
  emptyIllustration?: React.ReactNode;
  /** Content between the toolbar and the table (e.g. a row of state chips). */
  belowToolbar?: React.ReactNode;
  /**
   * A side panel next to the list (Desk's list sidebar, e.g. a `GroupBySidebar`), at the inline start; it stacks above the
   * list on narrow screens. Rendered inside the list's `ListActionsContext`, so it can apply / remove conditions.
   */
  aside?: React.ReactNode;
  /** Show the `aside` (default true when given) — Desk's "Toggle Sidebar". */
  asideOpen?: boolean;
  /**
   * `selectionMode="header"`: once every row on the page is checked, the header offers "Select all {n} matching" (D-crm
   * G5). Then `BulkActionContext.allMatching` is set and only actions marked `allMatching: true` run (they must act on the
   * query, not on `keys`); the others are shown disabled. Unchecking a row, Clear, or a query change ends it. Default off.
   */
  selectAllMatching?: boolean;
  /** Saved filters: offer "Is Global" when saving (Desk: System Managers only, list_filter.js:6). Default false. Since
   *  0.11.0-rc.4 also who may REMOVE a global saved filter (owner decision R3: authorized administrators only). */
  savedFiltersGlobal?: boolean;
  /** 0.11.0-rc.4: override which saved filters offer Remove (default: personal ones always, global ones only with
   *  `savedFiltersGlobal`). */
  canDeleteSavedFilter?: (f: import("./model/storage").SavedFilter) => boolean;
  /** The table, or one card per row (`"cards"`), or cards on phones only (`"auto"`) — `ListTable`'s `layout`.
   *  **Default "auto" since 0.11.0-rc.4** (owner decision R3: phone lists are stacked cards, never sideways scrolling); the
   *  desktop / tablet table is unchanged. `"table"` restores the 0.11.0-rc.3 behaviour. */
  layout?: "table" | "cards" | "auto";
  /** 0.11.0-rc.4: label / value lines per card (`ListTable` `cardFields`). Default 4. */
  cardFields?: number;
  /** 0.12.0-record.3: desktop / tablet cells wrap onto several lines, as before record.3. Default false: one line per
   *  cell (ellipsis, full value in the tooltip, ids never wrap), so rows have one height. Per column:
   *  `ColumnDef.multiline`. */
  multiline?: boolean;
  /**
   * 0.11.0-rc.4 (R3): on phones (< 768 px) the toolbar is the search, ONE "Filters" button (with the active-filter count)
   * and the primary action / Actions menu; the button opens a bottom sheet with the quick filters, the filter editor,
   * saved filters, sort, group-by, columns and `toolbarActions` — the same list state and server query as on desktop.
   * `false` keeps the desktop toolbar at every width. Default true.
   */
  phoneControls?: boolean;
  /** Called when the set of selected rows changes (keys). */
  onSelectionChange?: (keys: string[]) => void;
  /** Makes the total a button (Desk: click "1,000+" to count exactly). */
  onTotalClick?: () => void;
  /** Page lengths the user may choose in the pager (Desk: 20 / 100 / 500 / 2500, base_list.js:374-418); the choice is
   *  stored with the list prefs (`storage`). Omit: no picker (the fixed `pageSize`). */
  pageSizes?: number[];
  className?: string;
}

function RowActionsCell<T>({ row, actions }: { row: T; actions: RowAction<T>[] }) {
  const { language, t } = useLocale();
  const [asking, setAsking] = React.useState<RowAction<T> | null>(null);
  return (
    <div className="flex items-center justify-start gap-2" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
      {rowActionsFor(actions, row).map((a) => {
        const Icon = a.icon;
        return (
          <Button key={a.key} aria-label={loc(a.label, language)} variant="outline" size="icon-sm"
            className={cn("!rounded-lg", a.tone === "destructive" && "!border-destructive/25 text-destructive")}
            onClick={() => (a.confirm ? setAsking(a) : a.onSelect(row))}>
            <Icon className="size-4" />
          </Button>
        );
      })}
      {asking?.confirm && (
        <AlertDialog open onOpenChange={(o) => !o && setAsking(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{loc(asking.confirm.title, language)}</AlertDialogTitle>
              {asking.confirm.description && <AlertDialogDescription>{loc(asking.confirm.description, language)}</AlertDialogDescription>}
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{t("cancel")}</AlertDialogCancel>
              {/* a destructive action confirms with the destructive button (as Sear's and PMO's delete dialogs do) */}
              <AlertDialogAction asChild onClick={() => { const a = asking; setAsking(null); a.onSelect(row); }}>
                <Button variant={asking.tone === "destructive" ? "destructive" : "default"}>
                  {asking.confirm.confirmLabel ? loc(asking.confirm.confirmLabel, language) : t("confirm")}
                </Button>
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  );
}

export function ListView<T>(props: ListViewProps<T>) {
  const { t, language } = useLocale();
  const {
    like, activity: activityProp, count, onRowClick, rowHref, rowClassName, rowActions, selectable, bulkActions, renderBulkActions, loading, error, onRetry,
    emptyMessage, toolbarActions, toolbarLeading, primaryAction, permissions, selectionMode = "header", renderActionsMenu, onActionsOpenChange, actionsLabel, controls = {}, loadOptions, onLoadMore, searchHint, className, totalLabel, totalPending, hasMore, onTotalClick, onSelectionChange, belowToolbar, emptyAction, emptyFilteredMessage, emptyFilteredAction, emptyDescription, emptyIllustration, pageSizes, aside, asideOpen, selectAllMatching, layout = "auto", savedFiltersGlobal, cardFields, phoneControls = true, multiline,
  } = props;
  const createDenied = permissions?.create === false ? (permissions.createDeniedReason ?? t("listNoCreateRightAny")) : undefined;
  const phone = useIsPhone();
  const compact = phone && phoneControls;
  const [sheetOpen, setSheetOpen] = React.useState(false);
  const totalsCfg = props.totals ? (props.totals === true ? {} : props.totals) : null;
  const s = useListState({ ...props, totalsDefaultShown: totalsCfg?.defaultShown });
  // 0.13.0 AI Copilot layer: the list's filters, sort, counts and selection, and filter / select for the agent
  useAgentList(props.agentId === false ? null : props.agentId ?? (props.agentEntity ? `${agentSlug(props.agentEntity)}_list` : "list"), () => ({
    getState: () => ({
      entity: props.agentEntity,
      filters: s.query.conditions.map((c) => ({ field: c.field, operator: c.operator, value: c.value })),
      sort: s.sort?.key ? { field: s.sort.key, dir: s.sort.dir } : null,
      rowCount: s.rows.length, total: s.total, selected: [...s.selected],
    }),
    setFilters: (filters) => {
      const refused: string[] = [];
      const conditions: FilterCondition[] = [];
      filters.forEach((f, i) => {
        const ff = s.filterFields.find((x) => x.name === f.field || x.label.toLowerCase() === String(f.field).toLowerCase());
        if (!ff) { refused.push(String(f.field)); return; }
        conditions.push({ id: `agent-${Date.now()}-${i}`, field: ff.name, operator: agentOperator(f.operator, f.value), value: Array.isArray(f.value) ? f.value.join(",") : f.value == null ? "" : String(f.value) });
      });
      if (conditions.length || !filters.length) s.setQuery({ conjunction: "and", conditions });
      return { applied: conditions.length, refused };
    },
    selectRows: (ids, on = true) => {
      const want = new Set(ids);
      const rows = s.rows.filter((r) => want.has(props.rowKey(r)));
      s.setRowsSelected(rows, on);
      return rows.length;
    },
    getRows: (from, to, fields) => s.rows.slice(from, to).map((r) => {
      const o = r as unknown as Record<string, unknown>;
      const keys = fields ?? s.visibleColumns.map((c) => c.field ?? c.key);
      return Object.fromEntries(keys.map((k) => [k, o[k]]));
    }),
  }));
  const c = { search: true, savedFilters: true, filter: true, columns: true, sortMenu: true, quickFiltersCustomizable: false, ...controls };

  // Row actions stay the last column and are not offered in the column manager, filters or sort (Sear's Field Library
  // modelled them as an `actions` field, so it could be hidden, moved, filtered and sorted — docs/FEATURES.md, fixes).
  // 0.11.0 final acceptance: no actions column (desktop) / card action row (phone) when no shown row has an action
  const anyRowAction = !!rowActions?.length && s.rows.some((r) => rowActionsFor(rowActions, r).length > 0);
  const columns: ColumnDef<T>[] = React.useMemo(() => anyRowAction && rowActions
    ? [...s.visibleColumns, { key: "__actions", label: t("actions"), sortable: false, filterable: false, hideable: false, render: (row: T) => <RowActionsCell row={row} actions={rowActions} /> }]
    : s.visibleColumns, [s.visibleColumns, rowActions, anyRowAction, t]);

  const filtered = s.activeCount > 0 || !!s.search.trim();
  const countNumber = (n: number) => n.toLocaleString(intlLocale(language));
  const activity = count && !activityProp?.header && !loading
    ? { ...activityProp, header: <span className="whitespace-nowrap text-xs font-normal normal-case tracking-normal tabular-nums" data-list-count={s.total}>{t("listCountOf").replace("{shown}", countNumber(s.rows.length)).replace("{total}", countNumber(s.total))}</span> }
    : activityProp;
  const tableProps = {
    selectionHeader: selectable && selectionMode === "header" ? {
      count: s.selected.size, onClear: s.clearSelection,
      matching: selectAllMatching && !s.grouped && !totalPending ? { total: s.total, label: totalLabel || undefined, active: s.allMatching, onSelect: s.selectAllMatching } : undefined,
    } : undefined,
    layout, cardFields, multiline,
    totals: totalsCfg && s.showTotals ? { rows: s.totalRows, label: totalsCfg.label } : undefined,
    columns, rowKey: s.rowKey, sort: s.sort, onSortToggle: s.toggleSort, onRowClick, rowHref, rowClassName, like, activity,
    selection: selectable ? { isSelected: s.isSelected, toggleRow: s.toggleRow, setRowsSelected: s.setRowsSelected } : undefined,
    loading, error, onRetry,
    // Desk (list_view.js:497-537): "no matching records" (with a way out) is not "you have none yet" (with the create action)
    empty: filtered ? (
      <div className="flex flex-col items-center gap-2">
        {emptyIllustration ? <div aria-hidden data-empty-illustration="">{emptyIllustration}</div> : null}
        <span>{emptyFilteredMessage ?? t("listEmptyFiltered")}</span>
        {emptyFilteredAction ? (
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button variant="outline" size="sm" onClick={() => { s.setQuery(EMPTY_QUERY); s.setSearch(""); }}>{t("listClearFilters")}</Button>
            <Denied reason={createDenied}><Button size="sm" onClick={emptyFilteredAction.onClick}>{emptyFilteredAction.label}</Button></Denied>
          </div>
        ) : <Button variant="outline" size="sm" onClick={() => { s.setQuery(EMPTY_QUERY); s.setSearch(""); }}>{t("listClearFilters")}</Button>}
      </div>
    ) : (
      <div className="flex flex-col items-center gap-2">
        {emptyIllustration ? <div aria-hidden data-empty-illustration="">{emptyIllustration}</div> : null}
        <span>{emptyMessage ?? t("noData")}</span>
        {emptyDescription ? <span className="max-w-md text-xs text-muted-foreground" data-empty-description="">{emptyDescription}</span> : null}
        {emptyAction && <Denied reason={createDenied}><Button size="sm" onClick={emptyAction.onClick}>{emptyAction.label}</Button></Denied>}
      </div>
    ),
  };
  const partial = s.mode === "server" && s.grouped && s.rows.length < s.total;
  const selectedKeys = [...s.selected];
  // every change of the selected SET is reported (not only of its size: unchecking A and checking B is a change)
  const selectionSig = selectedKeys.join("\u0001");
  // 0.11.0 final acceptance: selection switched off (e.g. the rights narrowed so no action is possible any more) — drop
  // what was checked, so nothing invisible stays selected (and a host's realtime pause on a selection ends)
  React.useEffect(() => { if (!selectable && s.selected.size) s.clearSelection(); }, [selectable, s.selected.size]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => { onSelectionChange?.([...s.selected]); }, [selectionSig]); // eslint-disable-line react-hooks/exhaustive-deps
  const header = selectable && selectionMode === "header";
  const actionCtx: BulkActionContext<T> = {
    keys: selectedKeys, rows: header && selectedKeys.length ? s.selectedRows() : [], clear: s.clearSelection,
    ...(header && selectAllMatching && s.allMatching ? { allMatching: { total: s.total } } : {}),
  };
  // Desk swaps on the selection (on_row_checked → toggle_actions_menu_button(checked > 0), list_view.js:1634). 0.11.0 final
  // acceptance (owner task §5.2): only when the menu holds something — no trigger opening onto "No actions available";
  // with nothing permitted for this selection the primary action stays.
  const menu = header ? selectionActionsMenu(bulkActions, actionCtx, renderActionsMenu) : { show: false, extra: null };
  const hasActions = menu.show;
  const actions = React.useMemo(() => ({
    applyCondition: (field: string, operator: Operator, value: string) =>
      s.setQuery({ ...s.query, conditions: [...s.query.conditions.filter((c) => c.field !== field), { id: `c${Date.now()}`, field, operator, value }] }),
    removeCondition: (field: string) => s.setQuery({ ...s.query, conditions: s.query.conditions.filter((c) => c.field !== field) }),
    query: s.query,
  }), [s.query]); // eslint-disable-line react-hooks/exhaustive-deps
  // rc.4: on phones the sidebar (e.g. group-by counts) lives in the Filters sheet instead of a block above the list
  const showAside = !!aside && asideOpen !== false && !compact;
  const asideInSheet = !!aside && asideOpen !== false && compact;

  const body = (
    <div className={cn("space-y-3 sf-datagrid", showAside && "min-w-0 flex-1", className)}
      // 0.12.0 final (D5): AppShell's Back scroll restoration waits for a list's rows (attributes only, no style)
      data-sf-list="" data-sf-list-loading={loading ? "" : undefined}>
      {compact ? (
        <>
          {/* the primary action moves to a second line when it does not fit beside a usable search box */}
          <div className="flex min-w-0 flex-wrap items-center justify-end gap-2" data-list-toolbar="phone">
            {toolbarLeading ? <div className="shrink-0 [&_button]:min-h-11" data-list-leading="">{toolbarLeading}</div> : null}
            {c.search && (
              <div className="relative min-w-[9rem] flex-1 basis-40">
                <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input className="h-11 ps-9" type="search" placeholder={t("listSearch")} aria-label={t("listSearch")} value={s.search} onChange={(e) => s.setSearch(e.target.value)} />
              </div>
            )}
            {/* 0.12.0-record.3: beside the search box the Filters button is icon-only: a 32 px `sf-icon-button` (44 px hit
                area on touch) with the active-filter count as a corner badge; without a search box it keeps its label. */}
            <Button type="button" variant="outline" size={c.search ? "icon-sm" : "default"} className={c.search ? "relative shrink-0" : "relative h-11 shrink-0 gap-1.5 px-3"} onClick={() => setSheetOpen(true)}
              aria-haspopup="dialog" aria-expanded={sheetOpen} data-testid="sf-list-controls"
              aria-label={s.activeCount ? `${t("filters")} (${s.activeCount})` : t("filters")}>
              <SlidersHorizontal className="h-4 w-4" aria-hidden />
              {!c.search && <span>{t("filters")}</span>}
              {s.activeCount > 0 && <Badge variant="info" className={c.search ? "pointer-events-none absolute -top-1.5 -end-1.5 h-4 min-w-4 justify-center px-1 text-[10px] leading-none" : "h-5 px-1.5"} data-active-filters={s.activeCount}>{s.activeCount}</Badge>}
            </Button>
            {header && selectedKeys.length > 0 && renderBulkActions?.(actionCtx)}
            {hasActions
              ? <ListActionsMenu actions={bulkActions} ctx={actionCtx} label={actionsLabel} onOpenChange={onActionsOpenChange}
                  extra={menu.extra} />
              : primaryAction ? <div className="shrink-0 [&_button]:min-h-11" data-list-primary=""><Denied reason={createDenied}>{primaryAction}</Denied></div> : null}
          </div>
          <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
            <SheetContent side="bottom" className="max-h-[85dvh] overflow-y-auto" data-testid="sf-list-sheet">
              <SheetHeader>
                <SheetTitle>{t("filters")}</SheetTitle>
                <SheetDescription className="sr-only">{`${t("filters")} · ${t("sortBy")} · ${t("saved")}`}</SheetDescription>
              </SheetHeader>
              <div className="mt-3 space-y-5" data-list-sheet-body="">
                {(s.quickFields.length > 0 || c.quickFiltersCustomizable) && (
                  <div className="flex flex-wrap items-center gap-2 [&_button]:min-h-11 [&_input]:min-h-11" data-sheet-section="quick">
                    <QuickFilters fields={s.filterFields} shown={s.quickFields} onShownChange={s.setQuickFields} customizable={c.quickFiltersCustomizable} query={s.query} onChange={s.setQuery} />
                  </div>
                )}
                {c.filter && <section data-sheet-section="filter"><FilterBuilder inline fields={s.filterFields} query={s.query} onChange={s.setQuery} activeCount={s.activeCount} loadOptions={loadOptions} fiscalYears={props.fiscalYears} loadFiscalYears={props.loadFiscalYears} /></section>}
                {c.savedFilters && s.canSave && <section data-sheet-section="saved"><SavedFilters inline saved={s.saved} activeCount={s.activeCount} onApply={s.applySaved} onSave={s.saveCurrent} onDelete={s.removeSaved} canSaveGlobal={savedFiltersGlobal} canDelete={props.canDeleteSavedFilter} /></section>}
                {/* cards have no sortable header: sorting is always offered here on a phone */}
                <section data-sheet-section="sort"><SortMenu inline columns={c.sortMenuOptions?.options ? (c.sortMenuOptions.options as unknown as ColumnDef<T>[]) : s.visibleColumns} sort={s.sort} onChange={s.setSort}
                  directionToggle={c.sortMenuOptions?.directionToggle} clearable={c.sortMenuOptions?.clearable} /></section>
                {asideInSheet && <section data-sheet-section="aside">{aside}</section>}
                {s.groupByOptions.length > 0 && <section data-sheet-section="group"><GroupByMenu inline options={s.groupByOptions} value={s.groupBy} onChange={s.setGroupBy} /></section>}
                {(c.columns || toolbarActions) && (
                  // an action chosen from a menu here (Import, Export, List Settings…) opens its own dialog: the sheet closes first
                  // (menu items are portalled, but React events still reach this section)
                  <section className="flex flex-wrap items-center gap-2 [&_button]:min-h-11" data-sheet-section="more"
                    onClick={(e) => { if ((e.target as HTMLElement).closest?.("[role=menuitem]")) setSheetOpen(false); }}>
                    {c.columns && <ColumnManager columns={s.columns} visibleKeys={s.visibleKeys} onChange={s.setVisibleKeys}
                      totalsToggle={totalsCfg ? { checked: s.showTotals, onChange: s.setShowTotals } : undefined} />}
                    {toolbarActions}
                  </section>
                )}
              </div>
              <SheetFooter className="mt-5 flex-row justify-between gap-2 sm:justify-between">
                <Button variant="ghost" className="min-h-11" disabled={!filtered && !s.sort.key}
                  onClick={() => { s.setQuery(EMPTY_QUERY); s.setSearch(""); }} data-testid="sf-list-sheet-clear">{t("listClearFilters")}</Button>
                <Button className="min-h-11" onClick={() => setSheetOpen(false)} data-testid="sf-list-sheet-done">{t("close")}</Button>
              </SheetFooter>
            </SheetContent>
          </Sheet>
        </>
      ) : (
      <div className="flex flex-wrap items-center gap-2">
        {toolbarLeading}
        {c.search && (
          <div className="relative max-w-xs flex-1">
            <Search className="pointer-events-none absolute start-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input className="h-8 ps-8" placeholder={t("listSearch")} aria-label={t("listSearch")} value={s.search} onChange={(e) => s.setSearch(e.target.value)} />
          </div>
        )}
        <QuickFilters fields={s.filterFields} shown={s.quickFields} onShownChange={s.setQuickFields} customizable={c.quickFiltersCustomizable} query={s.query} onChange={s.setQuery} />
        {/* Sear's group with `flex-wrap justify-end`: on a phone its buttons wrap instead of widening the page (Sear's
            list page was 506 px wide at 390 px). One line wherever they fit, as in Sear. */}
        <div className="ms-auto flex flex-wrap items-center justify-end gap-2">
          {c.savedFilters && s.canSave && <SavedFilters saved={s.saved} activeCount={s.activeCount} onApply={s.applySaved} onSave={s.saveCurrent} onDelete={s.removeSaved} canSaveGlobal={savedFiltersGlobal} canDelete={props.canDeleteSavedFilter} />}
          {c.filter && <FilterBuilder fields={s.filterFields} query={s.query} onChange={s.setQuery} activeCount={s.activeCount} loadOptions={loadOptions} fiscalYears={props.fiscalYears} loadFiscalYears={props.loadFiscalYears} />}
          {s.groupByOptions.length > 0 && <GroupByMenu options={s.groupByOptions} value={s.groupBy} onChange={s.setGroupBy} />}
          {c.sortMenu && <SortMenu columns={c.sortMenuOptions?.options ? (c.sortMenuOptions.options as unknown as ColumnDef<T>[]) : s.visibleColumns} sort={s.sort} onChange={s.setSort}
            directionToggle={c.sortMenuOptions?.directionToggle} clearable={c.sortMenuOptions?.clearable} />}
          {c.columns && <ColumnManager columns={s.columns} visibleKeys={s.visibleKeys} onChange={s.setVisibleKeys}
            totalsToggle={totalsCfg ? { checked: s.showTotals, onChange: s.setShowTotals } : undefined} />}
          {toolbarActions}
          {header && selectedKeys.length > 0 && renderBulkActions?.(actionCtx)}
          {hasActions
            ? <ListActionsMenu actions={bulkActions} ctx={actionCtx} label={actionsLabel} onOpenChange={onActionsOpenChange}
                extra={menu.extra} />
            : <Denied reason={createDenied}>{primaryAction}</Denied>}
        </div>
      </div>
      )}

      {belowToolbar}

      {searchHint && s.search.trim() && <p className="text-xs text-muted-foreground" role="status">{searchHint}</p>}

      {partial && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2 text-sm text-muted-foreground" role="status">
          <span>{t("partialGroups").replace("{loaded}", String(s.rows.length)).replace("{total}", String(s.total))}</span>
          {onLoadMore && <Button variant="outline" size="sm" onClick={onLoadMore}>{t("loadMore")}</Button>}
        </div>
      )}

      {selectable && !header && (bulkActions?.length || renderBulkActions) ? (
        <BulkActionBar count={selectedKeys.length} actions={bulkActions} render={renderBulkActions} onClear={s.clearSelection} keys={selectedKeys} rows={s.selectedRows()} />
      ) : null}

      {s.groups ? <GroupedListTable {...tableProps} groups={s.groups} partial={partial} /> : <ListTable {...tableProps} rows={s.rows} />}

      {/* The pager must be the last child (pill styles, styles/src/sf-overrides.css); while grouped there is no paging (rule
          C1), and with an error there is nothing to page or count, so an empty element keeps those selectors from
          matching anything else. */}
      {s.grouped || error ? <div hidden /> : <ListPagination total={s.total} totalLabel={totalLabel} onTotalClick={onTotalClick} page={s.page} hasPrev={s.hasPrev} hasNext={s.hasNext || (!!hasMore && s.mode === "server" && s.rows.length >= s.pageSize)} onPage={s.setPage}
        pageSize={s.pageSize} pageSizes={pageSizes} onPageSize={pageSizes?.length ? s.setPageSize : undefined} />}
    </div>
  );
  return (
    <ListActionsContext.Provider value={actions}>
      {showAside ? (
        <div className="flex flex-col gap-4 md:flex-row md:items-start" data-sf-list-layout="">
          <aside className="w-full shrink-0 md:sticky md:top-2 md:w-56">{aside}</aside>
          {body}
        </div>
      ) : body}
    </ListActionsContext.Provider>
  );
}
