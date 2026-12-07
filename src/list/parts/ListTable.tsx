/**
 * The table — Sear's DataGrid markup (design_system components/data-grid/DataGrid.tsx at v0.3.0, as Sear renders it)
 * plus PMO's ListTable features (solvfast_pmo components/lists/ListTable.tsx, GroupedListTable.tsx).
 *
 * From PMO: selection column with select-all, keyboard-openable rows (Enter), `rowClassName`, selected-row tint,
 * collapsible groups with counts — in one shared table (PMO drew a table per group, so columns didn't line up).
 * Fixes: non-sortable columns no longer render a sort button that does nothing (Sear's `actions` column) — their
 * label keeps the same case as the sortable ones (Tailwind's preflight sets `text-transform: none` on buttons, so
 * Sear's `uppercase` header row never showed uppercase); `aria-sort` on sorted headers; select-all reflects only the
 * rows it acts on (PMO's grouped select-all compared a group's rows with the whole selection).
 */
import * as React from "react";
import { AlertTriangle, ArrowDown, ArrowUp, Check, ChevronDown, ChevronRight, Heart, X } from "lucide-react";
import { Badge } from "../../primitives/badge";
import { StatusBadge } from "../../record/StatusBadge";
import { Button } from "../../primitives/button";
import { Card } from "../../primitives/card";
import { Checkbox } from "../../primitives/checkbox";
import { Skeleton } from "../../primitives/skeleton";
import { cn } from "../../lib/cn";
import { loc } from "../../lib/localized";
import { useLocale } from "../../theme/ThemeProvider";
import { useIsPhone } from "../../theme/breakpoints";
import { pluralText } from "../model/pluralText";
import { LikeToggle } from "../../record/LikeToggle";
import { fieldOf, type ColumnDef } from "../model/columns";
import type { SortState } from "../model/sort";
import type { RowGroup } from "../model/group";

const fmtDate = (v: unknown, lang: string, withTime = false) => {
  const d = new Date(String(v));
  if (Number.isNaN(d.getTime())) return String(v ?? "");
  return d.toLocaleDateString(lang === "ar" ? "ar-EG" : "en-GB", { year: "numeric", month: "short", day: "numeric", ...(withTime ? { hour: "2-digit", minute: "2-digit" } : {}) });
};
const fmtNumber = (v: unknown, lang: string, currency = false) => {
  const n = Number(v);
  if (Number.isNaN(n)) return String(v ?? "");
  return n.toLocaleString(lang === "ar" ? "ar-EG" : "en-US", currency ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : {});
};

/** record.3: the tooltip of a one-line cell — the full text of a text-like value (not of numbers, dates or checks, whose
 *  cell already shows them whole); a column's own `title` wins. */
const NO_TITLE_TYPES = new Set(["Check", "Date", "Datetime", "Currency", "Int", "Float", "Percent", "Attach Image", "Image", "Color"]);
function cellTitle<T>(c: ColumnDef<T>, row: T): string | undefined {
  const f = fieldOf(c);
  // Desk's row-meta fields (`_assign`, `_user_tags`, `_comments`, `_liked_by`) hold raw JSON / ids: their cells say it
  if (f.startsWith("_")) return undefined;
  const v = (row as Record<string, unknown>)[f];
  if (typeof v !== "string" && typeof v !== "number") return undefined;
  if (typeof v === "string" && /^\s*[[{]/.test(v)) return undefined;
  if (v === "" || NO_TITLE_TYPES.has(c.fieldtype ?? "") || c.type === "number" || c.type === "date" || c.type === "boolean") return undefined;
  const ft = c.fieldtype ?? "";
  return ft === "Text Editor" || ft === "Markdown Editor" || ft === "HTML Editor" ? htmlToText(String(v)) || undefined : String(v);
}

/** Rich-text field values (Frappe "Text Editor" stores HTML) as plain text. An inert parsed document: nothing runs. */
const htmlToText = (html: string) =>
  (typeof DOMParser === "undefined" ? html.replace(/<[^>]*>/g, " ") : new DOMParser().parseFromString(html, "text/html").body.textContent ?? "")
    .replace(/\s+/g, " ").trim();

/** 0.12.0-record.3: the desktop table draws its cells on one line (the default) — `DefaultCell` then renders rich text
 *  inline, so the cell's ellipsis applies, instead of its 2-line clamp. */
const CellLinesContext = React.createContext<"single" | "multi">("multi");

/** Type-aware default cell — Sear's `Cell` (lib/data-grid/cell-render.tsx) by Frappe fieldtype, falling back to the
 *  column `type` (PMO MetaCell). Numbers and dates are `dir="ltr"` so Arabic pages keep digits readable. */
export function DefaultCell<T>({ value, col, row }: { value: unknown; col: ColumnDef<T>; row?: T }) {
  const { language, t } = useLocale();
  const lines = React.useContext(CellLinesContext);
  if (value === null || value === undefined || value === "") return <span className="text-muted-foreground">—</span>;
  // P35 (G17): status columns render a StatusBadge with the row's configured colour / tone
  if (col.status && row !== undefined) {
    return <StatusBadge label={String(value)} color={col.status.color?.(value, row)} tone={col.status.tone?.(value, row)} variant={col.status.variant} />;
  }
  const ft = col.fieldtype ?? ({ number: "Float", date: "Date", boolean: "Check", select: "Select", link: "Link" } as Record<string, string>)[col.type ?? ""];
  switch (ft) {
    case "Check": {
      const yes = value === true || value === 1 || value === "1" || value === "true";
      return yes ? <Check className="h-4 w-4 text-success" aria-label={t("yes")} /> : <X className="h-4 w-4 text-muted-foreground" aria-label={t("no")} />;
    }
    case "Date": return <span dir="ltr" className="whitespace-nowrap tabular-nums">{fmtDate(value, language)}</span>;
    case "Datetime": return <span dir="ltr" className="whitespace-nowrap tabular-nums">{fmtDate(value, language, true)}</span>;
    case "Currency": return <span dir="ltr" className="whitespace-nowrap font-medium tabular-nums">{fmtNumber(value, language, true)}</span>;
    case "Int": case "Float": case "Percent":
      return <span dir="ltr" className="whitespace-nowrap tabular-nums">{fmtNumber(value, language)}{ft === "Percent" ? "%" : ""}</span>;
    case "Select": return <Badge variant="secondary" className="max-w-full font-normal"><span className="truncate">{String(value)}</span></Badge>;
    case "Link": case "Dynamic Link": return <span className="font-medium text-foreground">{String(value)}</span>;
    case "Text Editor": case "Markdown Editor": case "HTML Editor": return <span className={lines === "single" ? undefined : "line-clamp-2"}>{htmlToText(String(value))}</span>;
    default: return <span className="truncate">{String(value)}</span>;
  }
}

/**
 * Desk's Like heart per row (list_view.js:985-991): the last cell of the row, hidden below 768 px like Desk's `hidden-xs`.
 * Frappe-free: the host says what is liked and performs the toggle (`FrappeListView` wires `frappe.desk.like.toggle_like`).
 */
export interface ListLikeConfig<T> {
  isLiked: (row: T) => boolean;
  /** Tooltip: the names of the users who liked the row. */
  likedByTitle?: (row: T) => string | undefined;
  /** Requested state; a returned promise keeps the heart pending, the state changes only after it resolves. */
  onToggle: (row: T, next: boolean) => void | Promise<unknown>;
  onError?: (error: unknown, row: T) => void;
  disabled?: (row: T) => boolean;
  /** Desk's "Liked by me" header toggle (list_view.js:729-735, 1440-1455). */
  filter?: { active: boolean; onChange: (active: boolean) => void };
}

export interface ListActivity<T> {
  header?: React.ReactNode;
  row?: (row: T) => React.ReactNode;
}

export interface ListTableProps<T> {
  columns: ColumnDef<T>[];
  rows: T[];
  rowKey: (row: T) => string;
  sort: SortState;
  onSortToggle: (key: string) => void;
  onRowClick?: (row: T) => void;
  /** 0.11.0-dev.19: the row's URL. The primary column (`ColumnDef.mobile: "primary"`, else the first column) becomes a
   *  link to it, so a new tab / new window / copy link work from the browser's menu, Ctrl/⌘ and the middle button; a
   *  plain click still opens the row with `onRowClick`. A column's own `href` wins. */
  rowHref?: (row: T) => string | undefined;
  rowClassName?: (row: T) => string | undefined;
  /** Selection (omit to hide the checkbox column). */
  selection?: { isSelected: (row: T) => boolean; toggleRow: (row: T) => void; setRowsSelected: (rows: T[], on: boolean) => void };
  loading?: boolean;
  error?: React.ReactNode | boolean;
  onRetry?: () => void;
  empty?: React.ReactNode;
  /** Extra classes for the card. */
  className?: string;
  /** Grouped display: one table, one header, a collapsible section per group (`rows` is then ignored). */
  groups?: RowGroup<T>[];
  /** Only part of the records is loaded (server mode, rule C1): group counts end in "+". */
  partial?: boolean;
  /** Desk's Like heart and "Liked by me" toggle (omit: no extra column, markup unchanged). */
  like?: ListLikeConfig<T>;
  /** Desk's activity in the same last cell, before the heart (list_view.js:729-735, 946-998): `header` in the header
   *  row (the count, "20 of 24"), `row` in each row (last modified, comment count). Hidden below 768 px with the heart. */
  activity?: ListActivity<T>;
  /**
   * Desk's header in selection mode (list_view.js:1613-1634, 740-760): with `count > 0` the column titles give way to
   * "{n} items selected" and a Clear button, in the same header row (no extra row). Omit: the header never changes.
   */
  selectionHeader?: { count: number; onClear: () => void; matching?: SelectionMatching };
  /**
   * `"table"` (default here; `ListView` defaults to `"auto"` since 0.11.0-rc.4): the table. `"cards"`: one stacked card
   * per row (phones — D-crm G1, owner decision R3): the title column, a status badge beside it, then up to `cardFields`
   * visible columns as label / value lines, the row actions at the end (`ColumnDef.mobile` picks roles: `"primary"`,
   * `"status"`, `"secondary"`, `false`). `"auto"`: cards below 768 px (`useIsPhone`), the table otherwise. Selection,
   * row click, groups, likes, the selection header, loading / empty / error work in both. No horizontal scrolling.
   */
  layout?: "table" | "cards" | "auto";
  /** 0.11.0-rc.4: how many label / value lines a card shows under its title (after the title and status columns). Default 4. */
  cardFields?: number;
  /** 0.12.0-record.3: desktop / tablet table cells wrap onto several lines (the pre-record.3 look). Default false: one
   *  line per cell — long text, badges, ids and links end in an ellipsis, the full value in the cell's tooltip — so every
   *  row has the same height. Per column: `ColumnDef.multiline`. Phone cards are not affected. */
  multiline?: boolean;
  /** Run 1 (E-14): a totals row (`<tfoot>`) over these rows: a "Total" row header, then the sum of each total column
   *  (`ColumnDef.total`, default numeric fieldtypes), per currency when the column has `currency`. */
  totals?: { rows: T[]; label?: React.ReactNode };
}

const NUMERIC_TYPES = new Set(["Int", "Float", "Currency", "Percent"]);
/** Run 1 (E-14): the columns a totals row sums. */
export const totalColumn = <T,>(c: ColumnDef<T>) => c.total ?? (NUMERIC_TYPES.has(c.fieldtype ?? "") || c.type === "number");
/** Run 1 (E-14): a column's sum over rows, per currency ("" = none). Non-numbers are skipped. */
export function columnSums<T>(c: ColumnDef<T>, rows: T[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const r of rows) {
    const v = Number((r as Record<string, unknown>)[fieldOf(c)]);
    if ((r as Record<string, unknown>)[fieldOf(c)] == null || (r as Record<string, unknown>)[fieldOf(c)] === "" || !Number.isFinite(v)) continue;
    const cur = c.currency?.(r) ?? "";
    out.set(cur, (out.get(cur) ?? 0) + v);
  }
  return out;
}

/** "Select all {n} matching" in the selection header (D-crm G5). */
export interface SelectionMatching {
  /** Records matching the query (all pages). */
  total: number;
  /** How to show `total` (e.g. "1,000+"). */
  label?: string;
  /** All matching records are selected. */
  active: boolean;
  onSelect: () => void;
}

/** "{n} items selected" / "All {n} matching records selected", the "Select all {n} matching" offer, and Clear. Exported
 *  (P36c views) so the non-table views (Image) show the same selection header. */
export function SelectionHeaderContent({ count, onClear, matching, allShownSelected }: { count: number; onClear: () => void; matching?: SelectionMatching; allShownSelected: boolean }) {
  const { t, language } = useLocale();
  const n = matching?.label ?? String(matching?.total ?? "");
  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <span className="text-sm text-foreground" aria-live="polite">
        {matching?.active ? pluralText(t as never, "listAllMatchingSelected", matching.total, language, n) : pluralText(t as never, "listItemsSelected", count, language)}
      </span>
      {matching && !matching.active && allShownSelected && matching.total > count && (
        <Button type="button" variant="text" size="sm" className="h-7 px-1 text-xs" onClick={matching.onSelect} data-select-all-matching="">
          {t("listSelectAllMatching").replace("{n}", n)}
        </Button>
      )}
      <Button type="button" variant="ghost" size="sm" className="h-7 gap-1 px-2 text-xs" onClick={onClear}>
        <X className="size-4" aria-hidden /> {t("clearSelection")}
      </Button>
    </span>
  );
}

/**
 * Grouping keeps ONE table: every group is a `<tbody>` led by a header row (collapse toggle, label, count, and the
 * group's select-all), so all groups share the header's column order and widths. PMO drew a separate table per group,
 * so columns didn't line up from group to group. The header's select-all covers the rows on screen (expanded groups).
 */
export function ListTable<T>({
  columns, rows, rowKey, sort, onSortToggle, onRowClick, rowHref, rowClassName, selection, loading, error, onRetry, empty, className,
  groups, partial, like, activity, selectionHeader, layout = "table", totals, cardFields = 4, multiline = false,
}: ListTableProps<T>) {
  const { language, t } = useLocale();
  const phoneNow = useIsPhone();
  const phone = layout === "auto" && phoneNow;
  const cards = layout === "cards" || (layout === "auto" && phone);
  const [collapsed, setCollapsed] = React.useState<Set<string>>(() => new Set());
  const toggleGroup = (key: string) => setCollapsed((s) => { const n = new Set(s); n.has(key) ? n.delete(key) : n.add(key); return n; });
  const shown = groups ? groups.flatMap((g) => (collapsed.has(g.key) ? [] : g.rows)) : rows;
  const any = groups ? groups.some((g) => g.rows.length > 0) : rows.length > 0;
  const endCell = !!(like || activity);
  const colCount = Math.max(columns.length, 1) + (selection ? 1 : 0) + (endCell ? 1 : 0);
  const likeCell = cn("hidden px-2 md:table-cell", activity ? "w-px whitespace-nowrap" : "w-10");
  const allOn = !!selection && shown.length > 0 && shown.every((r) => selection.isSelected(r));
  const someOn = !!selection && !allOn && shown.some((r) => selection.isSelected(r));

  // Desk's shift-click (list_view.js:1400-1421): checks every row between the last clicked checkbox and this one
  const cursor = React.useRef<string | null>(null);
  const onCheckClick = (row: T, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!selection) return;
    const k = rowKey(row);
    if (e.shiftKey && cursor.current && cursor.current !== k) {
      const i1 = shown.findIndex((r) => rowKey(r) === cursor.current), i2 = shown.findIndex((r) => rowKey(r) === k);
      if (i1 >= 0 && i2 >= 0) {
        const [a, b] = i1 < i2 ? [i1, i2] : [i2, i1];
        const between = shown.slice(a + 1, b);
        if (between.length) selection.setRowsSelected(between, true);
      }
    }
    cursor.current = k;
  };
  const selecting = !!selection && !!selectionHeader && selectionHeader.count > 0;
  // Desk's Ctrl/⌘-click on a row (list_view.js:1296-1306): ticks / unticks the row instead of opening it; a link inside
  // the row keeps its own Ctrl/⌘-click (new tab)
  const onRowActivate = (row: T, e: React.MouseEvent) => {
    // Run 1 B-02: a modified click on a link inside the row is the browser's (new tab) — the row does not open
    if ((e.target as HTMLElement).closest?.("a[href]") && (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0)) return;
    if (selection && (e.ctrlKey || e.metaKey) && !(e.target as HTMLElement).closest?.("a")) {
      e.preventDefault();
      selection.toggleRow(row);
      return;
    }
    onRowClick?.(row);
  };

  // Run 1 B-56 (Desk list_view.js:1152-1259): the rows are one Tab stop (roving tabindex); ↑ / ↓ move between rows,
  // Space ticks the focused row, Shift+↑ / ↓ extends the selection, Enter opens. Never while typing in a control.
  const focusable = !!onRowClick || !!selection;
  const [activeKey, setActiveKey] = React.useState<string | null>(null);
  const firstKey = shown.length ? rowKey(shown[0]!) : null;
  const tabStop = activeKey !== null && shown.some((r) => rowKey(r) === activeKey) ? activeKey : firstKey;
  const rowIndex = React.useMemo(() => new Map(shown.map((r, i) => [rowKey(r), i])), [shown, rowKey]);
  const onRowKey = (row: T, e: React.KeyboardEvent<HTMLElement>) => {
    if (e.target !== e.currentTarget) return; // a control inside the row has the key
    const i = rowIndex.get(rowKey(row)) ?? -1;
    if (e.key === "Enter") { if (onRowClick) onRowClick(row); return; }
    if (e.key === " " && selection) { e.preventDefault(); selection.toggleRow(row); return; }
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
    e.preventDefault();
    const j = e.key === "ArrowDown" ? Math.min(i + 1, shown.length - 1) : Math.max(i - 1, 0);
    if (j === i) return;
    const next = shown[j]!;
    if (e.shiftKey && selection) { if (!selection.isSelected(row)) selection.setRowsSelected([row], true); selection.setRowsSelected([next], true); }
    setActiveKey(rowKey(next));
    const container = (e.currentTarget as HTMLElement).closest("[data-list-rows]");
    container?.querySelector<HTMLElement>(`[data-row-index="${j}"]`)?.focus();
  };

  // Run 1 B-02: a column with `href` is a link; a plain click opens the row in the app (the browser's navigation is
  // prevented) when the list opens rows, else the browser follows it
  // the row's title: the card's title on phones, the cell `rowHref` links
  const primary = columns.find((c) => c.mobile === "primary") ?? columns.find((c) => c.key !== "__actions" && c.mobile !== false && c.mobile !== "status") ?? columns[0];
  const linked = (c: ColumnDef<T>, row: T, content: React.ReactNode) => {
    const own = c.href?.(row);
    const href = own ?? (c === primary ? rowHref?.(row) : undefined);
    if (!href) return content;
    // the row link fills the cell (the whole cell answers the browser's link menu); the row is already the Tab stop
    return (
      <a href={href} tabIndex={own === undefined ? -1 : undefined}
        className={cn("rounded-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", own === undefined ? "block min-w-0 [[data-cell-line=single]_&]:truncate" : "hover:underline")}
        onClick={(e) => { if (onRowClick && !(e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.button !== 0)) e.preventDefault(); }}>
        {content}
      </a>
    );
  };

  // a row can sit in several groups (multi-bucket `groupOf`): its React key carries the group
  const renderRow = (row: T, group?: string) => {
    const on = !!selection?.isSelected(row);
    return (
      <tr
        key={group === undefined ? rowKey(row) : `${group}\u0000${rowKey(row)}`}
        tabIndex={focusable ? (rowKey(row) === tabStop ? 0 : -1) : undefined}
        data-row-index={rowIndex.get(rowKey(row))}
        onFocus={(e) => { if (e.target === e.currentTarget) setActiveKey(rowKey(row)); }}
        onClick={(e) => onRowActivate(row, e)}
        onKeyDown={(e) => onRowKey(row, e)}
        aria-selected={selection ? on : undefined}
        className={cn(
          "border-b border-border last:border-0",
          onRowClick && "cursor-pointer outline-none hover:bg-accent/50 focus-visible:bg-accent/60",
          on && "bg-primary/5",
          rowClassName?.(row),
        )}
      >
        {selection && (
          <td className="px-3 py-3" onClick={(e) => onCheckClick(row, e)}>
            <Checkbox checked={on} onCheckedChange={() => selection.toggleRow(row)} aria-label={t("selectRow")} />
          </td>
        )}
        {columns.map((c) => {
          const content = linked(c, row, c.render ? c.render(row) : <DefaultCell value={(row as Record<string, unknown>)[fieldOf(c)]} col={c} row={row} />);
          // record.3: one line per cell by default (consistent row height): the cell never wraps, long content ends in an
          // ellipsis and the full value is the cell's tooltip; `multiline` (list) / `ColumnDef.multiline` keep wrapping
          if (multiline || c.multiline || c.key === "__actions") {
            return <td key={c.key} className={cn("px-4 py-3", c.align === "end" && "text-end", c.className)} title={c.title?.(row)}>{content}</td>;
          }
          return (
            <td key={c.key} className={cn("whitespace-nowrap px-4 py-2.5", c.align === "end" && "text-end", c.className)} title={c.title?.(row) ?? cellTitle(c, row)} data-cell-line="single">
              <CellLinesContext.Provider value="single">
                <div className="-m-1 max-w-[20.5rem] truncate p-1 leading-6 [&_.flex-wrap]:flex-nowrap" data-cell-text="">{content}</div>
              </CellLinesContext.Provider>
            </td>
          );
        })}
        {endCell && (
          <td className={cn(likeCell, "py-2")} onClick={like ? (e) => e.stopPropagation() : undefined} data-like-cell="">
            <div className="flex items-center justify-end gap-2">
              {activity?.row?.(row)}
              {like && <LikeToggle liked={like.isLiked(row)} title={like.likedByTitle?.(row)} disabled={like.disabled?.(row)}
                onToggle={(next) => like.onToggle(row, next)} onError={(err) => like.onError?.(err, row)} />}
            </div>
          </td>
        )}
      </tr>
    );
  };

  const renderGroup = (g: RowGroup<T>) => {
    const open = !collapsed.has(g.key);
    const gAll = !!selection && g.rows.length > 0 && g.rows.every((r) => selection.isSelected(r));
    const gSome = !!selection && !gAll && g.rows.some((r) => selection.isSelected(r));
    return (
      <tbody key={g.key} data-group={g.key}>
        <tr data-group-header="" className="border-y border-border bg-muted/20">
          {selection && (
            <td className="w-10 px-3 py-2">
              <Checkbox checked={gAll ? true : gSome ? "indeterminate" : false} onCheckedChange={(c) => selection.setRowsSelected(g.rows, c === true)}
                aria-label={t("selectGroup").replace("{group}", g.label)} />
            </td>
          )}
          <td colSpan={Math.max(columns.length, 1) + (endCell ? 1 : 0)} className="px-4 py-2">
            <button type="button" onClick={() => toggleGroup(g.key)} aria-expanded={open} className="flex items-center gap-2 rounded-md text-sm font-semibold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4 rtl:rotate-180" />}
              <span>{g.label}</span>
              <span className="rounded-full bg-muted px-2 text-xs font-normal text-muted-foreground">{g.rows.length}{partial ? "+" : ""}</span>
            </button>
          </td>
        </tr>
        {open && g.rows.map((r) => renderRow(r, g.key))}
      </tbody>
    );
  };

  if (cards) {
    // phones (D-crm G1, R3): a stacked card per row — title + status, the next visible columns as label / value lines,
    // the row actions last. Columns the user hid (or the server did not give) are not on the card either.
    const actionsCol = columns.find((c) => c.key === "__actions");
    const rest0 = columns.filter((c) => c !== actionsCol && c.mobile !== false);
    const statusCol = columns.find((c) => c.mobile === "status" && c !== primary)
      ?? rest0.find((c) => c !== primary && c.mobile !== "secondary" && (!!c.status || c.key === "__indicator"));
    const others = rest0.filter((c) => c !== primary && c !== statusCol);
    const details = [...others.filter((c) => c.mobile === "secondary"), ...others.filter((c) => c.mobile !== "secondary")].slice(0, Math.max(0, cardFields));
    const cell = (c: ColumnDef<T>, row: T) => (c.render ? c.render(row) : <DefaultCell value={(row as Record<string, unknown>)[fieldOf(c)]} col={c} row={row} />);
    const renderCard = (row: T, group?: string) => {
      const on = !!selection?.isSelected(row);
      return (
        <li key={group === undefined ? rowKey(row) : `${group}\u0000${rowKey(row)}`} data-card="" data-selected={selection ? String(on) : undefined}
          tabIndex={focusable ? (rowKey(row) === tabStop ? 0 : -1) : undefined} onClick={(e) => onRowActivate(row, e)}
          data-row-index={rowIndex.get(rowKey(row))}
          onFocus={(e) => { if (e.target === e.currentTarget) setActiveKey(rowKey(row)); }}
          onKeyDown={(e) => onRowKey(row, e)}
          aria-selected={selection ? on : undefined}
          className={cn("flex min-w-0 items-start gap-3 border-b border-border px-3 py-3 last:border-0", onRowClick && "cursor-pointer outline-none hover:bg-accent/50 focus-visible:bg-accent/60", on && "bg-primary/5", rowClassName?.(row))}>
          {selection && (
            // a 44 px touch target around the 16 px checkbox
            <div className="-m-2 flex h-11 w-11 shrink-0 items-center justify-center" onClick={(e) => onCheckClick(row, e)} data-card-check="">
              <Checkbox checked={on} onCheckedChange={() => selection.toggleRow(row)} aria-label={t("selectRow")} />
            </div>
          )}
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex min-w-0 items-start gap-2">
              {primary && <div className="min-w-0 flex-1 text-sm font-medium leading-snug text-foreground [overflow-wrap:anywhere] [&_.truncate]:whitespace-normal" data-card-title="" title={primary.title?.(row)}>{linked(primary, row, cell(primary, row))}</div>}
              {statusCol && <div className="max-w-[45%] shrink-0" data-card-status="">{cell(statusCol, row)}</div>}
            </div>
            {details.length > 0 && (
              <dl className="grid grid-cols-[minmax(0,auto)_minmax(0,1fr)] gap-x-3 gap-y-1 text-xs" data-card-fields="">
                {details.map((c) => (
                  <React.Fragment key={c.key}>
                    <dt className="max-w-[9rem] truncate text-muted-foreground">{loc(c.label, language)}</dt>
                    <dd className="min-w-0 truncate" title={c.title?.(row)}>{linked(c, row, cell(c, row))}</dd>
                  </React.Fragment>
                ))}
              </dl>
            )}
            {actionsCol && (
              <div className="flex justify-end pt-1" onClick={(e) => e.stopPropagation()} data-card-actions="">{cell(actionsCol, row)}</div>
            )}
          </div>
          {like && (
            <div onClick={(e) => e.stopPropagation()} data-like-cell="">
              <LikeToggle liked={like.isLiked(row)} title={like.likedByTitle?.(row)} disabled={like.disabled?.(row)}
                onToggle={(next) => like.onToggle(row, next)} onError={(err) => like.onError?.(err, row)} />
            </div>
          )}
        </li>
      );
    };
    const state = (loading && !any) ? (
      <ul aria-hidden className="divide-y divide-border">{Array.from({ length: 4 }).map((_, i) => <li key={i} className="space-y-2 p-3"><Skeleton className="h-4 w-40" /><Skeleton className="h-3 w-24" /></li>)}</ul>
    ) : !loading && React.isValidElement(error) ? (
      <div className="p-6">{error}</div>
    ) : !loading && error ? (
      <div className="flex flex-col items-center gap-3 p-8 text-center" role="alert">
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-destructive/10 text-destructive"><AlertTriangle className="h-5 w-5" /></div>
        <p className="text-sm text-muted-foreground">{error === true ? t("loadError") : error}</p>
        {onRetry && <Button variant="outline" size="sm" onClick={onRetry}>{t("retry")}</Button>}
      </div>
    ) : !any ? (
      <div className="p-8 text-center text-sm text-muted-foreground">{empty ?? t("noData")}</div>
    ) : null;
    return (
      <Card className={cn("min-w-0 overflow-hidden", className)} data-layout="cards" data-list-rows="">
        {selection && any && (
          <div className="flex min-h-11 flex-wrap items-center gap-3 border-b border-border bg-muted/40 px-3 py-1.5 text-xs text-muted-foreground" data-selection-header={selecting ? "" : undefined}>
            <Checkbox checked={allOn ? true : someOn ? "indeterminate" : false} onCheckedChange={(c) => selection.setRowsSelected(shown, c === true)} aria-label={t("selectAll")} />
            {selecting && <SelectionHeaderContent count={selectionHeader!.count} onClear={selectionHeader!.onClear} matching={selectionHeader!.matching} allShownSelected={allOn} />}
          </div>
        )}
        {state ?? (groups ? groups.map((g) => {
          const open = !collapsed.has(g.key);
          const gAll = !!selection && g.rows.length > 0 && g.rows.every((r) => selection.isSelected(r));
          const gSome = !!selection && !gAll && g.rows.some((r) => selection.isSelected(r));
          return (
            <section key={g.key} data-group={g.key}>
              <div data-group-header="" className="flex items-center gap-3 border-y border-border bg-muted/20 px-3 py-2">
                {selection && <Checkbox checked={gAll ? true : gSome ? "indeterminate" : false} onCheckedChange={(c) => selection.setRowsSelected(g.rows, c === true)} aria-label={t("selectGroup").replace("{group}", g.label)} />}
                <button type="button" onClick={() => toggleGroup(g.key)} aria-expanded={open} className="flex items-center gap-2 rounded-md text-sm font-semibold text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                  {open ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4 rtl:rotate-180" />}
                  <span>{g.label}</span>
                  <span className="rounded-full bg-muted px-2 text-xs font-normal text-muted-foreground">{g.rows.length}{partial ? "+" : ""}</span>
                </button>
              </div>
              {open && <ul>{g.rows.map((r) => renderCard(r, g.key))}</ul>}
            </section>
          );
        }) : <ul>{rows.map((r) => renderCard(r))}</ul>)}
      </Card>
    );
  }

  return (
    <Card className={cn("overflow-hidden", className)}>
      <div className="overflow-x-auto">
        <table className="w-full text-sm" data-list-rows="">
          <thead className="border-b border-border bg-muted/40 text-xs uppercase tracking-wide text-muted-foreground">
            <tr>
              {selection && (
                <th className="w-10 px-3 py-2.5" data-list-select="">
                  <Checkbox checked={allOn ? true : someOn ? "indeterminate" : false} onCheckedChange={(c) => selection.setRowsSelected(shown, c === true)} aria-label={t("selectAll")} />
                </th>
              )}
              {selecting && (
                <th colSpan={Math.max(columns.length, 1) + (endCell ? 1 : 0)} className="px-4 py-1.5 text-start font-medium normal-case tracking-normal" data-selection-header="">
                  <SelectionHeaderContent count={selectionHeader!.count} onClear={selectionHeader!.onClear} matching={selectionHeader!.matching} allShownSelected={allOn} />
                </th>
              )}
              {!selecting && columns.map((c) => {
                const active = sort.key === c.key;
                const label = loc(c.label, language);
                return (
                  <th key={c.key} className={cn("px-4 py-2.5 font-medium", c.align === "end" ? "text-end" : "text-start")}
                    aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}>
                    {c.sortable === false ? <span className="normal-case">{label}</span> : (
                      <button type="button" className="inline-flex items-center gap-1 rounded-sm hover:text-foreground disabled:cursor-default disabled:hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={() => onSortToggle(c.key)}>
                        {label} {active ? (sort.dir === "asc" ? <ArrowUp className="h-3 w-3" /> : <ArrowDown className="h-3 w-3" />) : null}
                      </button>
                    )}
                  </th>
                );
              })}
              {endCell && !selecting && (
                <th className={cn(likeCell, "py-1.5")} data-list-end="">
                  <div className="flex items-center justify-end gap-2">
                  {activity?.header}
                  {!like ? null : like.filter ? (
                    <button type="button" aria-pressed={like.filter.active} aria-label={t("likedByMe")} title={t("likedByMe")}
                      onClick={() => like.filter!.onChange(!like.filter!.active)}
                      className={cn("inline-flex h-7 w-7 items-center justify-center rounded-md hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        like.filter.active ? "text-destructive" : "text-muted-foreground hover:text-foreground")}>
                      <Heart className={cn("h-4 w-4", like.filter.active && "fill-current")} aria-hidden />
                    </button>
                  ) : <span className="sr-only">{t("like")}</span>}
                  </div>
                </th>
              )}
            </tr>
          </thead>
          {(loading && !any) || error || !any ? (
            <tbody>
              {loading && !any &&
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i} className="border-b border-border last:border-0" aria-hidden>
                    {selection && <td className="px-3 py-3" />}
                    {columns.map((c) => <td key={c.key} className="px-4 py-3"><Skeleton className="h-4 w-24" /></td>)}
                    {endCell && <td className={likeCell} />}
                  </tr>
                ))}
              {!loading && React.isValidElement(error) && (
                // an element is the caller's own error state (e.g. FrappeErrorState with its per-kind actions): rendered as is
                <tr><td colSpan={colCount} className="py-12"><div className="mx-auto max-w-lg">{error}</div></td></tr>
              )}
              {!loading && error && !React.isValidElement(error) && (
                <tr><td colSpan={colCount} className="py-12 text-center">
                  <div className="flex flex-col items-center gap-3" role="alert">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-destructive/10 text-destructive"><AlertTriangle className="h-5 w-5" /></div>
                    <p className="text-sm text-muted-foreground">{error === true ? t("loadError") : error}</p>
                    {onRetry && <Button variant="outline" size="sm" onClick={onRetry}>{t("retry")}</Button>}
                  </div>
                </td></tr>
              )}
              {!loading && !error && !any && (
                <tr><td colSpan={colCount} className="py-12 text-center text-muted-foreground">{empty ?? t("noData")}</td></tr>
              )}
            </tbody>
          ) : groups ? groups.map(renderGroup) : <tbody>{rows.map((r) => renderRow(r))}</tbody>}
          {totals && any ? (
            <tfoot className="border-t-2 border-border bg-muted/30 text-sm font-semibold" data-totals-row="">
              <tr>
                {selection && <td className="px-3 py-3" />}
                {columns.map((c, i) => {
                  if (i === 0) return <th key={c.key} scope="row" className="px-4 py-3 text-start">{totals.label ?? t("listTotalsRow")}</th>;
                  if (!totalColumn(c)) return <td key={c.key} className="px-4 py-3" />;
                  const sums = [...columnSums(c, totals.rows)];
                  return (
                    <td key={c.key} className={cn("px-4 py-3", c.align === "end" && "text-end")} data-total-for={c.key}>
                      {sums.length === 0 ? <span className="text-muted-foreground">—</span> : sums.map(([cur, v], k) => (
                        <span key={cur || k} className="block whitespace-nowrap" data-currency={cur || undefined}>
                          <DefaultCell value={v} col={{ ...c, render: undefined }} />{cur ? <span className="ms-1 text-xs font-normal text-muted-foreground">{cur}</span> : null}
                        </span>
                      ))}
                    </td>
                  );
                })}
                {endCell && <td className={likeCell} />}
              </tr>
            </tfoot>
          ) : null}
        </table>
      </div>
    </Card>
  );
}

/** Grouped display (PMO GroupedListTable): the same single table as `ListTable` with `groups`. */
export function GroupedListTable<T>({ groups, partial, ...table }: Omit<ListTableProps<T>, "rows" | "groups"> & { groups: RowGroup<T>[]; partial?: boolean }) {
  return <ListTable {...table} rows={[]} groups={groups} partial={partial} />;
}
