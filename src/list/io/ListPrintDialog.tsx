/**
 * ListPrintDialog (0.12.0-record.3) — the list's own printout ("⋯ → Print", Desk's report-view Print) through the DS
 * print flow: the Core `PrintDocumentsDialog` (format, page size, custom size validation) with a preview of exactly what
 * will print (`PrintPreviewFrame` over `printListDocument`, the same string), and the browser's print dialog only as the
 * last step (`printHtmlDocument`, a hidden frame — only the document prints). Frappe-free: the host passes the columns
 * and the rows it wants printed (e.g. the rows loaded in the list and its visible columns).
 *
 * A list has no print format or letter head of its own: the dialog offers the one format "List (visible columns)" and
 * "No Letterhead" (nothing is invented). Values print as text (`listCellText`).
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

const NUMERIC = new Set(["Int", "Float", "Currency", "Percent"]);

/** A cell value as print text (Check → Yes / No, dates and numbers in the page language, rich text as plain text). */
export function listCellText<T>(value: unknown, col: ColumnDef<T>, language: "en" | "ar", yesNo: [string, string] = ["Yes", "No"]): string {
  if (value === null || value === undefined || value === "") return "";
  const ft = col.fieldtype ?? ({ number: "Float", date: "Date", boolean: "Check" } as Record<string, string>)[col.type ?? ""];
  const locale = language === "ar" ? "ar-EG" : "en-GB";
  if (ft === "Check") return value === true || value === 1 || value === "1" || value === "true" ? yesNo[0] : yesNo[1];
  if (ft === "Date" || ft === "Datetime") {
    const d = new Date(String(value));
    return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleDateString(locale, { year: "numeric", month: "short", day: "numeric", ...(ft === "Datetime" ? { hour: "2-digit", minute: "2-digit" } : {}) });
  }
  if (ft && NUMERIC.has(ft)) {
    const n = Number(value);
    if (Number.isNaN(n)) return String(value);
    return n.toLocaleString(language === "ar" ? "ar-EG" : "en-US", ft === "Currency" ? { minimumFractionDigits: 2, maximumFractionDigits: 2 } : {}) + (ft === "Percent" ? "%" : "");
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
  /** The columns to print, in order. Columns whose key starts with "__" (row actions, indicators) are left out. */
  columns: ColumnDef<T>[];
  rows: T[];
  /** A column's print text; default `listCellText` of `row[field ?? key]`. */
  cellText?: (row: T, col: ColumnDef<T>) => string;
  /** Under the title (default: "The {n} records loaded in the list, with its visible columns."). */
  description?: React.ReactNode;
}

export function ListPrintDialog<T>({ open, onOpenChange, title, subtitle, columns, rows, cellText, description }: ListPrintDialogProps<T>) {
  const { t, language, isRTL } = useLocale();
  const pageDir: "ltr" | "rtl" = isRTL ? "rtl" : "ltr";
  const [value, setValue] = React.useState<PrintDocumentsValue>({ letterhead: NO_LETTERHEAD, format: "list", pageSize: "A4", pageHeight: "", pageWidth: "" });
  const [error, setError] = React.useState("");
  const cols = React.useMemo(() => columns.filter((c) => !c.key.startsWith("__")), [columns]);
  const printCols: PrintListColumn[] = cols.map((c) => ({ key: c.key, label: loc(c.label, language), align: c.align ?? (NUMERIC.has(c.fieldtype ?? "") ? "end" : "start") }));
  const yesNo: [string, string] = [t("yes"), t("no")];
  const textRows = React.useMemo(() => rows.map((r) => Object.fromEntries(cols.map((c) => [c.key, cellText ? cellText(r, c) : listCellText((r as Record<string, unknown>)[fieldOf(c)], c, language, yesNo)]))),
    [rows, cols, cellText, language]); // eslint-disable-line react-hooks/exhaustive-deps
  const pageOf = (v: PrintDocumentsValue): PrintPageSpec => ({
    ...(v.pageSize === "Custom" ? { pageSize: "Custom", heightMm: Number(v.pageHeight), widthMm: Number(v.pageWidth) } : { pageSize: v.pageSize }),
    orientation: cols.length > 6 ? "landscape" : "portrait", margin: "12mm",
  });
  const docFor = (v: PrintDocumentsValue): string | null => {
    try { return printListDocument({ title, subtitle, columns: printCols, rows: textRows, dir: pageDir, lang: language, page: pageOf(v) }); } catch { return null; }
  };
  const preview = open ? docFor(value) : null;
  return (
    <PrintDocumentsDialog open={open} onOpenChange={(o) => { setError(""); onOpenChange(o); }}
      title={t("listPrintListTitle")}
      description={description ?? t("listPrintListLoaded").replace("{n}", String(rows.length))}
      letterheads={[NO_LETTERHEAD]} formats={["list"]} formatLabel={() => t("listPrintListFormat")} pageSizes={PRINT_PAGE_SIZES}
      value={value} onValueChange={setValue}
      preview={<PrintPreviewFrame title={t("listPrintListTitle")} srcDoc={preview} dir={pageDir} height="60vh" />}
      error={error || undefined}
      onPrint={(v) => {
        const doc = docFor(v);
        if (!doc) return;
        // the browser's print dialog is the LAST step (a hidden frame prints only this document)
        printHtmlDocument(doc).then(() => onOpenChange(false), (e: unknown) => setError(e instanceof Error ? e.message : String(e)));
      }} />
  );
}
