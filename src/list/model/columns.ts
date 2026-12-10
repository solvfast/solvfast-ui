/** Column model: PMO's `ColumnDef` (renderer per column, lib/list-view.ts) + Sear's type-driven defaults. */
import type { ReactNode } from "react";
import type { FieldType, FilterField } from "./filters";
import type { Localized } from "../../lib/localized";
import type { Tone } from "../../record/types";

export interface ColumnDef<T> {
  key: string;
  label: Localized;
  /** Row value lives at `row[field ?? key]`. */
  field?: string;
  /** Drives the default cell, the filter input and the sort. */
  type?: FieldType;
  /** Raw backend type, e.g. "Currency" (default cell formatting). */
  fieldtype?: string;
  /** Custom cell. Default: a type-aware cell. */
  render?: (row: T) => ReactNode;
  /** Run 1 (B-02): the cell is a link to this URL (a new tab / copy link with Ctrl/⌘ or the middle button). A plain click
   *  still opens the row (`onRowClick`) without leaving the page; without `onRowClick` the browser follows the link. */
  href?: (row: T) => string | undefined;
  /** Run 1 (B-02): a tooltip for the cell (e.g. the full title of a truncated subject). */
  title?: (row: T) => string | undefined;
  /** Run 1 (E-14): summed in the totals row (`ListView totals`). Default: numeric fieldtypes (Int, Float, Currency,
   *  Percent) when totals are on. `false` = never. */
  total?: boolean;
  /** Run 1 (E-14): a row's currency for this column — totals are then per currency, side by side, never converted. */
  currency?: (row: T) => string | undefined;
  /** Sortable primitive (overrides the type-aware comparison). */
  sortValue?: (row: T) => string | number;
  align?: "start" | "end";
  /** 0.12.0-record.3: this column's cells may wrap onto several lines in the desktop table (default: one line with an
   *  ellipsis and the full value as the tooltip; `ListView multiline` does it for every column). */
  multiline?: boolean;
  className?: string;
  /** Start hidden (the user can show it from the column manager). */
  hidden?: boolean;
  /** Always shown; cannot be hidden or moved by the user. */
  alwaysVisible?: boolean;
  /** Default true. `false` = not offered in the column manager. */
  hideable?: boolean;
  /** Default true. */
  sortable?: boolean;
  /** Default true when `type` is set. */
  filterable?: boolean;
  /** Select options (filters and quick filters). */
  options?: { value: string; label: string }[];
  /** Field names this column already represents (dedupes generated columns — PMO `metaFields`). */
  metaFields?: string[];
  /** Card layout (`ListTable layout="cards"` / `"auto"` on phones): `"primary"` = the card's title (default: the first
   *  column); `"status"` = the badge beside the title (default: a column with `status`, or the `__indicator` column);
   *  `"secondary"` = shown first among the card's label / value lines; `false` = not shown on the card. Other columns
   *  follow in their order, up to the list's `cardFields` (default 4). 0.11.0-rc.4: "status" and "secondary". */
  mobile?: "primary" | "status" | "secondary" | false;
  /** P35 (G17): a status column — the default cell is a `StatusBadge` with the row's configured `color` (any CSS colour
   *  or palette token, e.g. a lifecycle stage's colour) and/or semantic `tone`; empty values keep the "—" cell. A custom
   *  `render` still wins. */
  status?: {
    color?: (value: unknown, row: T) => string | null | undefined;
    tone?: (value: unknown, row: T) => Tone | undefined;
    variant?: "pill" | "dot";
  };
}

export const fieldOf = <T,>(c: ColumnDef<T>) => c.field ?? c.key;

/** Curated columns first, then generated ones whose field no curated column covers (PMO useMetaColumns). */
export function mergeColumns<T>(curated: ColumnDef<T>[], generated: ColumnDef<T>[]): ColumnDef<T>[] {
  const covered = new Set<string>();
  for (const c of curated) { covered.add(c.key); covered.add(fieldOf(c)); for (const f of c.metaFields ?? []) covered.add(f); }
  return [...curated, ...generated.filter((g) => !covered.has(fieldOf(g)))];
}

/** Filter fields derived from columns (those with a type, unless `filterable: false`). */
export function filterFieldsFromColumns<T>(columns: ColumnDef<T>[], label: (l: Localized) => string): FilterField[] {
  return columns
    .filter((c) => c.type && c.filterable !== false)
    .map((c) => ({ name: fieldOf(c), label: label(c.label), type: c.type!, fieldtype: c.fieldtype, options: c.options }));
}
