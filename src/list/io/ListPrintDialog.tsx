/**
 * ListPrintDialog (0.12.0-record.3) — the list's own printout ("⋯ → Print", Desk's report-view Print) through the DS
 * print flow: the Core `PrintDocumentsDialog` (format, page size, custom size validation) with a preview of exactly what
 * will print (`PrintPreviewFrame` over `printListDocument`, the same string), and the browser's print dialog only as the
 * last step (`printHtmlDocument`, a hidden frame — only the document prints). Frappe-free: the host passes the columns
 * and the rows it wants printed (e.g. the rows loaded in the list and its visible columns).
 *
 * A list has no print format or letter head of its own: the dialog offers the one format "List (visible columns)" and
 * "No Letterhead" (nothing is invented). Values print as text (`listCellText`).
 *
 * 0.12.0-record.4 — scope. With `scope`, the dialog asks what to print: the current page (`rows`), the selected records
 * (`scope.selected`, when there is a selection) or every matching record (`scope.all`). The host loads the last two
 * (e.g. through its backend with the list's filters, sort and permissions); at most `scope.cap` (default 500) records print,
 * and when more match the dialog AND the printout say so ("First 500 of 1,234") — never a silent subset. Print stays
 * disabled while records load; a refused load shows its error and prints nothing. Without `scope`: as before.
 */
import * as React from "react";
import { PrintDocumentsDialog, type PrintDocumentsValue } from "../../record/PrintDocumentsDialog";
import { PrintPreviewFrame } from "../../record/PrintPreviewFrame";
import { printListDocument, type PrintListColumn } from "../../record/printList";
import { printHtmlDocument } from "../../record/browserPrint";
import { NO_LETTERHEAD, PRINT_PAGE_SIZES, type PrintPageSpec } from "../../record/printDocument";
import { loc } from "../../lib/localized";
import { useLocale } from "../../theme/ThemeProvider";
import { fieldOf, type ColumnDef } from "../model/columns";
import { RadioGroup, RadioGroupItem } from "../../primitives/radio-group";
import { Loader2 } from "lucide-react";
import { intlLocale } from "../../lib/intlLocale";
import { errorText } from "../../lib/errorText";

const NUMERIC = new Set(["Int", "Float", "Currency", "Percent"]);

/** A cell value as print text (Check → Yes / No, dates and numbers in the page language, rich text as plain text). */
export function listCellText<T>(value: unknown, col: ColumnDef<T>, language: "en" | "ar", yesNo: [string, string] = ["Yes", "No"]): string {
  if (value === null || value === undefined || value === "") return "";
  const ft = col.fieldtype ?? ({ number: "Float", date: "Date", boolean: "Check" } as Record<string, string>)[col.type ?? ""];
  const locale = intlLocale(language, { english: "en-GB" });
  if (ft === "Check") return value === true || value === 1 || value === "1" || value === "true" ? yesNo[0] : yesNo[1];
  if (ft === "Date" || ft === "Datetime") {
    const d = new Date(String(value));
    return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleDateString(locale, { year: "numeric", month: "short", day: "numeric", ...(ft === "Datetime" ? { hour: "2-digit", minute: "2-digit" } : {}) });
  }
  if (ft && NUMERIC.has(ft)) {
    const n = Number(value);
    if (Number.isNaN(n)) return String(value);
    return n.toLocaleString(intlLocale(language), ft === "Currency" ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : {}) + (ft === "Percent" ? "%" : "");
  }
  if (typeof value === "string" && /<[a-z][\s\S]*>/i.test(value)) return value.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
  if (Array.isArray(value)) return value.map(String).join(", ");
  return typeof value === "object" ? "" : String(value);
}

export interface ListPrintDialogProps<T> {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The printout's heading (e.g. the DocType or page title). */
  title: string;
  subtitle?: string;
  /** The columns to print, in order. The row-actions column (`__actions`) is left out. */
  columns: ColumnDef<T>[];
  rows: T[];
  /** A column's print text; default `listCellText` of `row[field ?? key]`. */
  cellText?: (row: T, col: ColumnDef<T>) => string;
  /** Under the title (default: "The {n} records loaded in the list, with its visible columns."). */
  description?: React.ReactNode;
  /** 0.12.0-record.4: offer a choice of records (see the file header). Omit: the dialog prints `rows`, as before. */
  scope?: ListPrintScope<T>;
}

/** One loadable set of records: `load(limit)` answers at most `limit` rows, in print order. */
export interface ListPrintSource<T> {
  /** How many records the set holds, when known (the selection's size, the list's exact count). */
  count?: number | null;
  load: (limit: number) => Promise<T[]>;
}
export type ListPrintScopeKind = "page" | "selected" | "all";
export interface ListPrintScope<T> {
  /** The selected records (offered when `count` > 0). */
  selected?: ListPrintSource<T>;
  /** Every record matching the list's filters. */
  all?: ListPrintSource<T>;
  /** At most this many records print (default 500, `LIST_PRINT_CAP`). */
  cap?: number;
  /** The scope chosen when the dialog opens. Default: "selected" with a selection, else "page". */
  initial?: ListPrintScopeKind;
}
/** 0.12.0-record.4: the most records one list printout holds (the same practical limit as Desk's bulk print, 500). */
export const LIST_PRINT_CAP = 500;

export function ListPrintDialog<T>({ open, onOpenChange, title, subtitle, columns, rows, cellText, description, scope }: ListPrintDialogProps<T>) {
  const { t, language, isRTL } = useLocale();
  const tx = t as unknown as (k: string) => string;
  const pageDir: "ltr" | "rtl" = isRTL ? "rtl" : "ltr";
  const [value, setValue] = React.useState<PrintDocumentsValue>({ letterhead: NO_LETTERHEAD, format: "list", pageSize: "A4", pageHeight: "", pageWidth: "" });
  const [error, setError] = React.useState("");
  const cols = React.useMemo(() => columns.filter((c) => c.key !== "__actions"), [columns]);
  const printCols: PrintListColumn[] = cols.map((c) => ({ key: c.key, label: loc(c.label, language), align: c.align ?? (NUMERIC.has(c.fieldtype ?? "") ? "end" : "start") }));
  const yesNo: [string, string] = [t("yes"), t("no")];
  // record.4: the scope and the records it loaded (cap + 1 asked, so a hit cap is KNOWN, never guessed)
  const cap = Math.max(1, Math.trunc(scope?.cap ?? LIST_PRINT_CAP));
  const hasSelected = !!scope?.selected && (scope.selected.count ?? 0) > 0;
  const [kind, setKind] = React.useState<ListPrintScopeKind>(() => (scope?.initial && (scope.initial !== "selected" || hasSelected) && (scope.initial !== "all" || scope.all) ? scope.initial : hasSelected ? "selected" : "page"));
  const [loaded, setLoaded] = React.useState<{ kind: ListPrintScopeKind; rows: T[]; capped: boolean } | null>(null);
  const [loading, setLoading] = React.useState(false);
  const seq = React.useRef(0);
  React.useEffect(() => {
    if (!open || kind === "page") { seq.current++; setLoaded(null); setLoading(false); setError(""); return; }
    const src = kind === "selected" ? scope?.selected : scope?.all;
    if (!src) return;
    const my = ++seq.current;
    setLoading(true); setError(""); setLoaded(null);
    src.load(cap + 1).then((got) => {
      if (my !== seq.current) return;
      setLoaded({ kind, rows: got.slice(0, cap), capped: got.length > cap });
      setLoading(false);
    }, (e: unknown) => {
      if (my !== seq.current) return;
      setLoading(false);
      setError(errorText(e, { stringify: true }));
    });
  }, [open, kind]); // eslint-disable-line react-hooks/exhaustive-deps
  const printRows = kind === "page" ? rows : loaded?.kind === kind ? loaded.rows : [];
  const ready = kind === "page" || (!loading && loaded?.kind === kind);
  const capped = kind !== "page" && !!loaded?.capped;
  const srcCount = kind === "selected" ? scope?.selected?.count : kind === "all" ? scope?.all?.count : rows.length;
  const fmtN = (n: number) => n.toLocaleString(intlLocale(language));
  const fill = (k: string, v: Record<string, number | string>) => Object.entries(v).reduce((s, [a, b]) => s.split(`{${a}}`).join(typeof b === "number" ? fmtN(b) : b), tx(k));
  // the printout says its scope too (under the title), so a capped printout can never pass for the whole list
  const scopeLine = !scope ? undefined
    : kind === "page" ? fill("listPrintSubPage", { n: rows.length })
    : !ready ? undefined
    : capped ? (srcCount != null && srcCount > cap ? fill("listPrintSubCapped", { cap, total: srcCount }) : fill("listPrintSubCappedMore", { cap }))
    : fill(kind === "selected" ? "listPrintSubSelected" : "listPrintSubAll", { n: printRows.length });
  const printSubtitle = [subtitle, scopeLine].filter(Boolean).join(" · ") || undefined;
  const textRows = React.useMemo(() => printRows.map((r) => Object.fromEntries(cols.map((c) => [c.key, cellText ? cellText(r, c) : listCellText((r as Record<string, unknown>)[fieldOf(c)], c, language, yesNo)]))),
    [printRows, cols, cellText, language]); // eslint-disable-line react-hooks/exhaustive-deps
  const pageOf = (v: PrintDocumentsValue): PrintPageSpec => ({
    ...(v.pageSize === "Custom" ? { pageSize: "Custom", heightMm: Number(v.pageHeight), widthMm: Number(v.pageWidth) } : { pageSize: v.pageSize }),
    orientation: cols.length > 6 ? "landscape" : "portrait", margin: "12mm",
  });
  const docFor = (v: PrintDocumentsValue): string | null => {
    try { return printListDocument({ title, subtitle: printSubtitle, columns: printCols, rows: textRows, dir: pageDir, lang: language, page: pageOf(v) }); } catch { return null; }
  };
  const preview = open && ready ? docFor(value) : null;
  const allLabel = scope?.all?.count != null ? fill("listPrintScopeAllCount", { n: scope.all.count, cap }) : fill("listPrintScopeAll", { cap });
  const scopeNode = scope ? (
    <fieldset className="mb-3 space-y-2" data-testid="sf-list-print-scope">
      <legend className="mb-1 text-sm font-medium">{tx("listPrintScope")}</legend>
      <RadioGroup value={kind} onValueChange={(k) => setKind(k as ListPrintScopeKind)} className="gap-1.5" aria-label={tx("listPrintScope")}>
        <label className="flex cursor-pointer items-center gap-2 text-sm"><RadioGroupItem value="page" data-scope="page" />{fill("listPrintScopePage", { n: rows.length })}</label>
        {hasSelected && <label className="flex cursor-pointer items-center gap-2 text-sm"><RadioGroupItem value="selected" data-scope="selected" />{fill("listPrintScopeSelected", { n: scope.selected!.count ?? 0 })}</label>}
        {scope.all && <label className="flex cursor-pointer items-center gap-2 text-sm"><RadioGroupItem value="all" data-scope="all" />{allLabel}</label>}
      </RadioGroup>
      {loading && <p className="flex items-center gap-1.5 text-xs text-muted-foreground" role="status"><Loader2 className="size-3.5 animate-spin" aria-hidden />{tx("listPrintScopeLoading")}</p>}
      {capped && <p className="text-xs font-medium text-warning" role="status" data-testid="sf-list-print-capped">
        {srcCount != null && srcCount > cap ? fill("listPrintScopeCappedOf", { cap, total: srcCount }) : fill("listPrintScopeCapped", { cap })}</p>}
    </fieldset>
  ) : null;
  return (
    <PrintDocumentsDialog open={open} onOpenChange={(o) => { setError(""); onOpenChange(o); }}
      title={t("listPrintListTitle")}
      description={description ?? (scope ? tx("listPrintListColumns") : t("listPrintListLoaded").replace("{n}", String(rows.length)))}
      letterheads={[NO_LETTERHEAD]} formats={["list"]} formatLabel={() => t("listPrintListFormat")} pageSizes={PRINT_PAGE_SIZES}
      value={value} onValueChange={setValue}
      preview={scopeNode ? <div>{scopeNode}<PrintPreviewFrame title={t("listPrintListTitle")} srcDoc={preview} dir={pageDir} height="55vh" /></div> : <PrintPreviewFrame title={t("listPrintListTitle")} srcDoc={preview} dir={pageDir} height="60vh" />}
      error={error || undefined}
      // while the chosen records load (or failed to): the scope choice and its state only — no Print, Cancel → Close
      // the same width while records load as with the preview (no jump between the two layouts)
      className={scope ? "sm:max-w-5xl" : undefined}
      status={scopeNode && !ready ? <div className="space-y-2">{scopeNode}</div> : undefined}
      onPrint={(v) => {
        if (!ready) return;
        const doc = docFor(v);
        if (!doc) return;
        // the browser's print dialog is the LAST step (a hidden frame prints only this document)
        printHtmlDocument(doc).then(() => onOpenChange(false), (e: unknown) => setError(errorText(e, { stringify: true })));
      }} />
  );
}
