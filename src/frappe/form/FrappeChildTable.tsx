/**
 * FrappeChildTable — a Table field (docs `12` §5): the generic DataGrid plus Frappe's rows, columns, row form and
 * rules.
 *  - Columns: child fields with `in_list_view`, not hidden, not layout; width `columns` else 2 (Small Text 3, Check 1);
 *    the running total starts at 1 and the column that takes it past 11 ends the list (Desk's `return false`).
 *    UNVERIFIED: Desk's choice when no field has `in_list_view` — here the first value fields, same width rule.
 *  - Editable when the grid's status is Write and the table is not `static_rows`; inline editing when the child
 *    DocType has `editable_grid`, otherwise a click opens the row form. Cells are FrappeFields (`onlyInput`) with the
 *    row's own dependencies (`doc` = the row, `parent` = the form's document); a Read grid makes its cells Read.
 *  - `cannot_add_rows` hides add / insert / duplicate; `cannot_delete_rows` hides delete. Pages of
 *    `grid_page_length` (default 50). A required empty table is flagged.
 *  - Row form: a dialog with the child DocType's layout and fields, and Insert Above / Insert Below / Duplicate /
 *    Delete. Opening it fires `form_render` and `<table>_on_form_rendered` (through the form's controller).
 *  - Rows: new rows get `__islocal` and a `new-…` name (docStore); `idx` stays 1…n.
 * Standalone (no form controller), the table edits `rows` through `onRowsChange` with the same row model.
 */
import * as React from "react";
import { ChevronRight, Download, Plus, Upload, X } from "lucide-react";
import { cn } from "../../lib/cn";
import { useIsPhone } from "../../theme/breakpoints";
import { buildCsv, parseCsv, saveBlob } from "../../list/io/export";
import { fmt } from "../../record/format";
import { useLocale } from "../../theme/ThemeProvider";
import { Button } from "../../primitives/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "../../primitives/dialog";
import { DataGrid, type DataGridColumn } from "../../fields/DataGrid";
import { interpolate } from "../../fields/FieldShell";
import type { DocPermissions, DocTypeMeta, FieldDisplayStatus, FrappeDoc, FrappeDocField, MetaBundle } from "../contract";
import { createDocStore } from "./model/docStore";
import { isEmptyValue, resolveFields, type EffectiveField } from "./model/depends";
import { LAYOUT_TYPES, NO_VALUE_TYPES, TABLE_TYPES } from "./model/fieldtypes";
import { buildLayout, sectionFields } from "./model/layout";
import { controlStatus, ladderStatus } from "./model/status";
import { usePermissions } from "../hooks";
import { parseUserDate } from "../services/format";
import { useFormServices } from "./services";
import { FrappeField, type FrappeFieldProps } from "./FrappeField";

/** Rows of one table field, and what may be done to them. FrappeForm provides one over its docStore. */
export interface TableController {
  rows: FrappeDoc[];
  add(index?: number, values?: Record<string, unknown>): FrappeDoc;
  duplicate(index: number): FrappeDoc;
  /** Resolves after the rows are removed (or the removal was stopped by `before_<table>_remove`). */
  remove(indexes: number[]): Promise<void> | void;
  move(from: number, to: number): void;
  setCell(rowName: string, fieldname: string, value: unknown): void;
  /** Effective DocFields of a row (dependencies evaluated). */
  fieldsFor?(row: FrappeDoc): Map<string, EffectiveField>;
  /** Display status of a cell. */
  statusFor?(df: EffectiveField, row: FrappeDoc): FieldDisplayStatus;
  /** 0.11.0: the form's read right at a permlevel (the SAME rights as the form: docinfo, sharing) — the grid's columns. */
  canRead?(permlevel: number): boolean;
  /** Extra FrappeField props for a cell (Link queries, fetch handling, button clicks). */
  cellProps?(df: EffectiveField, row: FrappeDoc): Partial<FrappeFieldProps>;
  onRowFormOpen?(row: FrappeDoc): void;
  /** 0.11.0-rc.1: the table's current row count (live; `rows` is the snapshot of the last render). */
  count?(): number;
  /** 0.11.0-rc.1: replace every row at once (grid Upload on a standalone table). */
  replace?(values: Record<string, unknown>[]): void;
}

/** Desk's `frappe.model.is_value_type`: the child fields a bulk-edit template carries. */
const bulkFields = (meta: DocTypeMeta) => meta.fields.filter((f) => !NO_VALUE_TYPES.has(f.fieldtype) && !TABLE_TYPES.has(f.fieldtype));

/**
 * 0.11.0-rc.1 (A-08): Desk's bulk-edit CSV template (grid.js `setup_download`): row 1 "Bulk Edit {label}", row 2 the
 * labels, row 3 the fieldnames, row 4 the descriptions, rows 5-6 two notes, row 7 "------", then one row per child row.
 * Dates stay ISO (yyyy-mm-dd, noted in the description row) where Desk writes the user's date format.
 */
export function gridTemplateCsv(title: string, meta: DocTypeMeta, rows: FrappeDoc[], notes: { caseNote: string; headerNote: string; dateHint: string }, label: (df: FrappeDocField) => string = (df) => df.label || df.fieldname): string {
  const fields = bulkFields(meta);
  const desc = (df: FrappeDocField) => `${df.description ?? ""} ${df.fieldtype === "Date" ? notes.dateHint : ""}`.trim();
  const head: unknown[][] = [
    fields.map(label), fields.map((f) => f.fieldname), fields.map(desc), [notes.caseNote], [notes.headerNote], ["------"],
    ...rows.map((r) => fields.map((f) => (r[f.fieldname] == null ? "" : r[f.fieldname]))),
  ];
  return buildCsv([title], head);
}

/** Rows of an uploaded bulk-edit CSV (grid.js upload `on_success`): the fieldnames row names the columns; data after
 *  the "------" row (else after the fieldnames row); blank rows skipped; Int / Check / Float / Currency converted. */
export function parseGridCsv(text: string, meta: DocTypeMeta): { rows: Record<string, unknown>[]; columns: string[] } | null {
  const table = parseCsv(text);
  const names = new Set(bulkFields(meta).map((f) => f.fieldname));
  const at = table.findIndex((r) => r.some((c) => names.has(c.trim())) && r.every((c) => !c.trim() || names.has(c.trim())));
  if (at < 0) return null;
  const columns = table[at]!.map((c) => c.trim());
  const sep = table.findIndex((r, i) => i > at && (r[0] ?? "").trim().startsWith("------"));
  const byName = new Map(meta.fields.map((f) => [f.fieldname, f]));
  const conv = (df: FrappeDocField | undefined, v: string): unknown => {
    if (!df) return v;
    if (df.fieldtype === "Int" || df.fieldtype === "Check" || df.fieldtype === "Long Int") return Number.parseInt(v, 10) || 0;
    if (df.fieldtype === "Float" || df.fieldtype === "Currency" || df.fieldtype === "Percent") return Number.parseFloat(v) || 0;
    return v;
  };
  const rows = table.slice(sep >= 0 ? sep + 1 : at + 1)
    .filter((r) => r.some((c) => c.trim() !== ""))
    .map((r) => Object.fromEntries(columns.map((c, i) => [c, r[i] ?? ""] as const).filter(([c]) => names.has(c)).map(([c, v]) => [c, conv(byName.get(c), v)])));
  return { rows, columns: columns.filter((c) => names.has(c)) };
}

/**
 * 0.11.0-rc.3 (A-08): Desk's grid paste (controls/table.js:19-117) as data. `text` is tab-separated (a spreadsheet's
 * copy); one single cell → null (an ordinary paste). When the first row's first cell names a child field (fieldname or
 * label, case-insensitive), that row is the header; otherwise the values fill the visible columns from `fromColumn` on.
 * Blank rows are skipped; Date values are read in the user's date format (`parseDate`), Int / Check → integer,
 * Float / Currency / Percent → number.
 */
export function parseGridPaste(text: string, meta: DocTypeMeta, visible: readonly string[], fromColumn: string, parseDate?: (v: string) => string | null, label: (df: FrappeDocField) => string = (df) => df.label || ""): { columns: string[]; rows: Record<string, unknown>[] } | null {
  const table = parseCsv(text.replace(/\r?\n$/, ""), { delimiter: "\t" });
  if (!table.length || (table.length === 1 && table[0]!.length === 1)) return null;
  const fields = meta.fields.filter((f) => !NO_VALUE_TYPES.has(f.fieldtype));
  const fieldOf = (name: string) => {
    const n = name.trim().toLowerCase();
    return n ? fields.find((f) => f.fieldname.toLowerCase() === n || (f.label || "").toLowerCase() === n || label(f).toLowerCase() === n) : undefined;
  };
  let columns: (string | undefined)[];
  let body = table;
  if (fieldOf(table[0]![0] ?? "")) { columns = table[0]!.map((c) => fieldOf(c)?.fieldname); body = table.slice(1); }
  else { const at = visible.indexOf(fromColumn); columns = at < 0 ? [] : visible.slice(at); }
  const byName = new Map(meta.fields.map((f) => [f.fieldname, f]));
  const conv = (name: string, v: string): unknown => {
    const ft = byName.get(name)?.fieldtype;
    if (ft === "Date") return v ? (parseDate?.(v) ?? v) : v;
    if (ft === "Int" || ft === "Check" || ft === "Long Int") return Number.parseInt(v, 10) || 0;
    if (ft === "Float" || ft === "Currency" || ft === "Percent") return Number.parseFloat(v.replace(/,/g, "")) || 0;
    return v;
  };
  const rows = body.filter((r) => r.some((c) => c.trim() !== "")).map((r) => {
    const out: Record<string, unknown> = {};
    r.forEach((v, i) => { const c = columns[i]; if (c) out[c] = conv(c, v); });
    return out;
  });
  return { columns: columns.filter((c): c is string => !!c), rows };
}

/** A file's text (`Blob.text`, else FileReader). */
const readText = (file: Blob): Promise<string> => (typeof file.text === "function" ? file.text() : new Promise((res, rej) => {
  const r = new FileReader(); r.onload = () => res(String(r.result ?? "")); r.onerror = () => rej(r.error); r.readAsText(file);
}));

export function childMetaOf(df: FrappeDocField, bundle?: MetaBundle): DocTypeMeta | undefined {
  return df.options ? bundle?.children?.[df.options] : undefined;
}

/** A controller over a plain rows array (standalone tables), with the docStore's row model. */
export function useLocalTableController(df: FrappeDocField, childMeta: DocTypeMeta | undefined, parent: FrappeDoc, rows: FrappeDoc[], onRowsChange?: (rows: FrappeDoc[]) => void): TableController {
  const latest = React.useRef({ parent, rows, onRowsChange });
  latest.current = { parent, rows, onRowsChange };
  return React.useMemo<TableController>(() => {
    const withStore = <T,>(op: (store: ReturnType<typeof createDocStore>) => T): T => {
      const { parent: p, rows: r, onRowsChange: cb } = latest.current;
      const meta = childMeta ?? { name: String(df.options ?? "Row"), fields: [] };
      const store = createDocStore({ doctype: p.doctype, meta: { name: p.doctype, fields: [df] }, children: { [meta.name]: meta } }, { ...p, [df.fieldname]: r });
      const out = op(store);
      cb?.(store.getRows(df.fieldname));
      return out;
    };
    return {
      get rows() { return latest.current.rows; },
      add: (index, values) => withStore((s) => s.addRow(df.fieldname, { index, values, unedited: true })),
      duplicate: (index) => withStore((s) => s.duplicateRow(df.fieldname, index)),
      remove: (indexes) => { withStore((s) => s.deleteRows(df.fieldname, indexes)); },
      move: (from, to) => withStore((s) => s.moveRow(df.fieldname, from, to)),
      replace: (list) => withStore((s) => {
        s.deleteRows(df.fieldname, s.getRows(df.fieldname).map((_, i) => i));
        for (const values of list) s.addRow(df.fieldname, { values, unedited: true });
      }),
      setCell: (rowName, fieldname, value) => withStore((s) => s.setValue(fieldname, value, { parentfield: df.fieldname, name: rowName })),
    };
  }, [df, childMeta]);
}

/** Visible grid columns (grid.js `setup_visible_columns`). */
export function gridColumns(childMeta: DocTypeMeta, canRead?: (df: FrappeDocField) => boolean): { df: FrappeDocField; width: number }[] {
  // grid.js:1015-1021: `frm.get_perm(df.permlevel, "read")` filters the columns BEFORE the width budget is spent
  const candidates = (childMeta.fields ?? []).filter((f) => !LAYOUT_TYPES.has(f.fieldtype) && !f.hidden && (!canRead || canRead(f)));
  const listed = candidates.filter((f) => f.in_list_view);
  const pool = listed.length ? listed : candidates.filter((f) => !NO_VALUE_TYPES.has(f.fieldtype) && f.fieldtype !== "Table");
  const out: { df: FrappeDocField; width: number }[] = [];
  let total = 1;
  for (const df of pool) {
    const width = Number(df.columns) || (df.fieldtype === "Small Text" ? 3 : df.fieldtype === "Check" ? 1 : 2);
    total += width;
    if (total > 11) break;
    out.push({ df, width });
  }
  return out;
}

export interface FrappeChildTableProps {
  /** The Table DocField. */
  df: FrappeDocField;
  bundle?: MetaBundle;
  /** The child DocType's meta (default: `bundle.children[df.options]`). */
  childMeta?: DocTypeMeta;
  /** The form's document. */
  parent: FrappeDoc;
  rows: FrappeDoc[];
  onRowsChange?: (rows: FrappeDoc[]) => void;
  controller?: TableController;
  /** The grid's display status (Read: no editing). */
  status?: FieldDisplayStatus;
  /** Rights per permlevel for a standalone table (Desk's no-permission branch is for dialogs only, perm.js:196-203);
   *  a form's controller supplies cell statuses itself. */
  permissions?: DocPermissions;
  label?: string;
  invalid?: boolean;
  className?: string;
}

export function FrappeChildTable({ df, bundle, childMeta: metaProp, parent, rows, onRowsChange, controller, status: statusProp, permissions, label, invalid, className }: FrappeChildTableProps) {
  const { t } = useLocale();
  const s = useFormServices();
  const childMeta = metaProp ?? childMetaOf(df, bundle);
  const status: FieldDisplayStatus = statusProp ?? (permissions ? ladderStatus(df, parent, permissions) : "Write");
  // inside a form (a controller) Desk filters columns by the read right of their permlevel; a standalone grid has no frm and shows all
  const perms = usePermissions(bundle, parent);
  const local = useLocalTableController(df, childMeta, parent, rows, onRowsChange);
  const ctl = controller ?? local;
  const [openRow, setOpenRow] = React.useState<string | null>(null);
  const phone = useIsPhone();
  const [bulkNote, setBulkNote] = React.useState<{ text: string; error: boolean } | null>(null);
  const fileInput = React.useRef<HTMLInputElement>(null);
  if (!childMeta) return <p className="text-sm text-destructive">{df.options}</p>;

  const data = controller ? controller.rows : rows;
  const editable = status === "Write" && !df.static_rows;
  const fieldsFor = (row: FrappeDoc) => ctl.fieldsFor?.(row) ?? resolveFields(childMeta.fields, row, parent, s.evaluator);
  const statusFor = (f: EffectiveField, row: FrappeDoc): FieldDisplayStatus => {
    const base = ctl.statusFor?.(f, row) ?? controlStatus(ladderStatus(f, row, permissions), f, row, { gridStatus: status });
    return status === "Read" && base === "Write" && !f.allow_on_submit ? "Read" : base;
  };
  // 0.11.0 (§5.4): columns by the FORM's rights (controller.canRead / the `permissions` prop) — not a second, docinfo-less
  // computation that could hide every column of a shared record or show a column the form does not
  const readAt = ctl.canRead ? (l: number) => ctl.canRead!(l)
    : permissions ? (l: number) => !!permissions[l]?.read
    : controller && bundle ? (l: number) => perms.can("read", l) : undefined;
  const cols = gridColumns(childMeta, readAt ? (f) => readAt(Number(f.permlevel) || 0) : undefined);
  const columns: DataGridColumn<FrappeDoc>[] = cols.map(({ df: col, width }) => ({
    key: col.fieldname,
    label: s.translate(bundle, col.label || col.fieldname),
    width,
    align: ["Int", "Float", "Currency", "Percent"].includes(col.fieldtype) ? "end" : "start",
    required: !!col.reqd,
    renderCell: (row) => {
      const eff = fieldsFor(row).get(col.fieldname) ?? col;
      if (eff.hidden_due_to_dependency) return null;
      if (col.fieldtype === "Check") return Number(row[col.fieldname]) ? "✓" : "";
      return s.formatValue(row[col.fieldname], eff, row);
    },
    renderEditor: (row) => {
      const eff = fieldsFor(row).get(col.fieldname) ?? col;
      const st = statusFor(eff, row);
      return (
        <FrappeField df={eff} value={row[col.fieldname]} onChange={(v) => ctl.setCell(row.name, col.fieldname, v)} doc={row} parent={parent} bundle={bundle}
          status={st === "None" && !eff.hidden_due_to_dependency ? "Read" : st} onlyInput markMissing={false} {...ctl.cellProps?.(eff, row)} />
      );
    },
    isInvalid: (row) => { const eff = fieldsFor(row).get(col.fieldname); return !!eff?.reqd && !eff.hidden_due_to_dependency && isEmptyValue(row[col.fieldname]); },
  }));

  const canAdd = editable && !df.cannot_add_rows;
  const canDelete = editable && !df.cannot_delete_rows;
  const inline = childMeta.editable_grid == null ? true : !!childMeta.editable_grid;
  const rowIndex = openRow ? data.findIndex((r) => r.name === openRow) : -1;
  const row = rowIndex >= 0 ? data[rowIndex] : undefined;
  const open = (i: number) => { const r = data[i]; if (!r) return; setOpenRow(r.name); ctl.onRowFormOpen?.(r); };
  const pageSize = Number(childMeta.grid_page_length) || 50;
  // A-08 (opt-in): Desk's Download / Upload for a Table field with allow_bulk_edit
  const bulkEdit = !!s.gridBulkEdit && !!df.allow_bulk_edit;
  // rc.3 A-08 (opt-in gridParity): paste from a spreadsheet and drag reorder, as Desk does on every editable grid
  const parity = !!s.gridParity && editable;
  const fc = s.formatContext;
  // 0.11.0 (§5.4): a paste / CSV upload writes only the cells this user may write on that row (Write status: permlevel,
  // read_only, hidden, set_only_once and docstatus rules) — a read-only or restricted column keeps its value
  const writeAllowed = (row: FrappeDoc, values: Record<string, unknown>) => {
    const eff = fieldsFor(row);
    for (const [k, v] of Object.entries(values)) {
      const f = eff.get(k) ?? childMeta.fields.find((x) => x.fieldname === k);
      if (f && statusFor(f as EffectiveField, row) === "Write") ctl.setCell(row.name, k, v);
    }
  };
  const paste = (rowIndex: number, column: string, text: string): boolean => {
    const parsed = parseGridPaste(text, childMeta, cols.map((c) => c.df.fieldname), column, (v) => parseUserDate(v, fc), (f) => s.translate(bundle, f.label || ""));
    if (!parsed || !parsed.rows.length) return false;
    let at = rowIndex;
    for (const values of parsed.rows) {
      // Desk adds a row when the paste runs past the last one (table.js:78-80); only where rows may be added
      const target = (ctl.count ? at < ctl.count() : at < data.length) ? (ctl.rows[at] ?? data[at]) : canAdd ? ctl.add() : undefined;
      if (!target) break;
      writeAllowed(target, values);
      at++;
    }
    setBulkNote({ text: fmt(t("gridPasted"), at - rowIndex), error: false });
    return true;
  };
  const title = label || s.translate(bundle, df.label || df.fieldname);
  const download = () => {
    const csv = gridTemplateCsv(fmt(t("gridBulkTitle"), title), childMeta, data, { caseNote: t("gridCsvCase"), headerNote: t("gridCsvHeaders"), dateHint: t("gridDateHint") }, (f) => s.translate(bundle, f.label || f.fieldname));
    saveBlob(new Blob([csv], { type: "text/csv;charset=utf-8" }), `${title}.csv`);
  };
  const upload = async (file: File) => {
    setBulkNote(null);
    const parsed = parseGridCsv(await readText(file), childMeta);
    if (!parsed || !parsed.columns.length) return setBulkNote({ text: t("gridBadFile"), error: true });
    if (parsed.rows.length > 5000) return setBulkNote({ text: t("gridTooMany"), error: true });
    // Desk clears the table, then adds a row per data row (frm.clear_table + add_child)
    if (ctl.replace) { ctl.replace(parsed.rows); return setBulkNote({ text: fmt(t("gridUpdated"), parsed.rows.length), error: false }); }
    if (data.length) await ctl.remove(data.map((_, i) => i));
    // a `before_<table>_remove` handler may keep rows: then nothing is added (an upload replaces, never appends)
    if (ctl.count && ctl.count() > 0) return setBulkNote({ text: t("gridRemoveRefused"), error: true });
    for (const values of parsed.rows) { const row = ctl.add(); if (row) writeAllowed(row, values); }
    setBulkNote({ text: fmt(t("gridUpdated"), parsed.rows.length), error: false });
  };

  return (
    <>
      {bulkEdit ? (
        <div className="mb-2 flex flex-wrap items-center justify-end gap-2" data-grid-bulk-edit={df.fieldname}>
          {bulkNote ? <span role={bulkNote.error ? "alert" : "status"} className={bulkNote.error ? "text-xs text-destructive" : "text-xs text-muted-foreground"}>{bulkNote.text}</span> : null}
          <Button type="button" variant="outline" size="sm" onClick={download} data-grid-download=""><Download className="size-4" aria-hidden />{t("gridDownload")}</Button>
          {canAdd && canDelete ? (
            <>
              <Button type="button" variant="outline" size="sm" onClick={() => fileInput.current?.click()} data-grid-upload=""><Upload className="size-4" aria-hidden />{t("gridUpload")}</Button>
              <input ref={fileInput} type="file" accept=".csv,text/csv" className="hidden" data-grid-upload-input=""
                onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void upload(f); }} />
            </>
          ) : null}
        </div>
      ) : null}
      {phone ? (
        // R3 (mobile): rows as cards — the first columns as label / value pairs; a tap opens the row editor (a bottom sheet
        // on phones) with every field, Insert / Duplicate / Delete. No sideways-scrolling grid on a phone.
        <div className={cn("space-y-2", className)} data-grid-cards={df.fieldname} role="list" aria-label={label}>
          {data.length === 0 ? <p className="rounded-lg border border-dashed border-border p-3 text-center text-sm text-muted-foreground">{t("rlNoRows")}</p> : null}
          {data.map((r, i) => {
            const bad = columns.some((c) => c.isInvalid?.(r, i));
            return (
              <div key={r.name} role="listitem">
                <button type="button" onClick={() => open(i)} aria-label={fmt(t("rlEditRow"), i + 1)} data-grid-card={r.name}
                  className={cn("w-full rounded-xl border bg-card p-3 text-start text-sm transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", bad || invalid ? "border-destructive" : "border-border")}>
                  <span className="mb-1.5 flex items-center justify-between gap-2 text-xs text-muted-foreground"><span>{fmt(t("rlRowN"), i + 1)}</span><ChevronRight className="size-4 rtl:rotate-180" aria-hidden /></span>
                  <dl className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-x-3 gap-y-1">
                    {columns.slice(0, 4).map((c) => (
                      <React.Fragment key={c.key}>
                        <dt className="truncate text-muted-foreground">{c.label}</dt>
                        <dd className={cn("min-w-0 break-words", c.isInvalid?.(r, i) && "text-destructive")}>{c.renderCell(r, i) || "—"}</dd>
                      </React.Fragment>
                    ))}
                  </dl>
                </button>
              </div>
            );
          })}
          {canAdd ? (
            <Button type="button" variant="outline" size="sm" className="w-full" data-grid-card-add=""
              onClick={() => { const r = ctl.add(); setOpenRow(r.name); ctl.onRowFormOpen?.(r); }}>
              <Plus className="size-4" aria-hidden />{t("rlAddRow")}
            </Button>
          ) : null}
        </div>
      ) : (
      <DataGrid<FrappeDoc>
        label={label}
        rows={data}
        getRowKey={(r) => r.name}
        columns={columns}
        editable={editable}
        inlineEdit={inline}
        canAdd={canAdd}
        canDelete={canDelete}
        pageSize={pageSize}
        invalid={invalid}
        className={className}
        onAddRow={() => { const r = ctl.add(); if (!inline) setTimeout(() => { setOpenRow(r.name); ctl.onRowFormOpen?.(r); }); }}
        onInsertRow={(i) => ctl.add(i)}
        onDuplicateRow={(i) => ctl.duplicate(i)}
        onDeleteRows={(idx) => void ctl.remove(idx)}
        onMoveRow={(f, to) => ctl.move(f, to)}
        onOpenRow={open}
        rowDrag={parity}
        canDragRow={(r) => (r as { _sortable?: unknown })._sortable !== false}
        onPasteCells={parity ? paste : undefined}
      />
      )}
      {parity && bulkNote && !bulkEdit ? <p role="status" className="mt-1 text-xs text-muted-foreground">{bulkNote.text}</p> : null}
      <Dialog open={!!row} onOpenChange={(o) => { if (!o) setOpenRow(null); }}>
        {row && (
          <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{interpolate(t("formRowTitle"), { n: rowIndex + 1 })}{label ? ` · ${label}` : ""}</DialogTitle>
            </DialogHeader>
            <div className="space-y-6">
              {buildLayout(childMeta).tabs.flatMap((tab) => tab.sections).map((sec) => {
                const eff = fieldsFor(row);
                const shown = sectionFields(sec).filter((f) => statusFor(eff.get(f.fieldname) ?? f, row) !== "None");
                if (!shown.length) return null;
                return (
                  <div key={sec.key} className="space-y-3">
                    {sec.df?.label && <h4 className="text-sm font-semibold">{s.translate(bundle, sec.df.label)}</h4>}
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-[repeat(var(--sf-cols),minmax(0,1fr))]" style={{ "--sf-cols": Math.max(1, sec.columns.length) } as React.CSSProperties}>
                      {sec.columns.map((c) => (
                        <div key={c.key} className="min-w-0 space-y-4">
                          {c.fields.map((f) => {
                            const e = eff.get(f.fieldname) ?? f;
                            return <FrappeField key={f.fieldname} df={e} value={row[f.fieldname]} onChange={(v) => ctl.setCell(row.name, f.fieldname, v)} doc={row} parent={parent} bundle={bundle} status={statusFor(e, row)} {...ctl.cellProps?.(e, row)} />;
                          })}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
            <DialogFooter className="flex-wrap gap-2 sm:justify-between">
              <div className="flex flex-wrap gap-2">
                {canAdd && <Button type="button" variant="outline" size="sm" onClick={() => { const r = ctl.add(rowIndex); setOpenRow(r.name); }}>{t("formInsertAbove")}</Button>}
                {canAdd && <Button type="button" variant="outline" size="sm" onClick={() => { const r = ctl.add(rowIndex + 1); setOpenRow(r.name); }}>{t("formInsertBelow")}</Button>}
                {canAdd && <Button type="button" variant="outline" size="sm" onClick={() => { const r = ctl.duplicate(rowIndex); setOpenRow(r.name); }}>{t("formDuplicateRow")}</Button>}
                {canDelete && <Button type="button" variant="destructive" size="sm" onClick={() => { setOpenRow(null); void ctl.remove([rowIndex]); }}>{t("formDelete")}</Button>}
              </div>
              <Button type="button" size="sm" onClick={() => setOpenRow(null)}><X className="size-4" aria-hidden />{t("formCloseRow")}</Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </>
  );
}
