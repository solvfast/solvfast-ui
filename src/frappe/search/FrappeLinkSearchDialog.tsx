/**
 * 0.11.0-rc.4 (GAP-10 / A-01 "Link Advanced Search"): Desk's link selector (form/link_selector.js — the "Advanced
 * Search" entry of a Link field's dropdown) as a dialog: a search text, the target DocType's standard filters
 * (`in_standard_filter` Data / Link / Select fields of its meta), a result list with each row's description, "More"
 * (20 more rows) and a pick → `onSelect(value)`.
 *
 * Server: the stock `frappe.desk.search.search_link` (through the client's `searchLink`, so a field's `get_query`
 * — `query`, `filters`, extra args — and `reference_doctype` apply exactly as in the dropdown) and the target's meta
 * (`getdoctype`). `search_link` has no start offset; "More" asks again with a larger `page_length`, as Desk's selector
 * does. Permissions are the server's: the result only holds what the user may select / read.
 *
 * The Link field wiring (an "Advanced Search" item in FrappeLinkField's dropdown) belongs to the form layer
 * (RESPLAYOUT); hosts may also open the dialog themselves.
 */
import * as React from "react";
import { Search } from "lucide-react";
import { Button } from "../../primitives/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../../primitives/dialog";
import { Input } from "../../primitives/input";
import { Label } from "../../primitives/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../primitives/select";
import { Skeleton } from "../../primitives/skeleton";
import { loc, type Localized } from "../../lib/localized";
import { useLocale } from "../../theme/ThemeProvider";
import type { FrappeDocField, SearchLinkOptions, SearchResult } from "../contract";
import type { FrappeFilter } from "../query";
import { useFrappeApi } from "../FrappeProvider";
import { useMetaBundle } from "../hooks/useDoc";
import { useFrappeTranslate } from "../services/useTranslate";
import { errorText } from "../../lib/errorText";

const PAGE = 20;
const ANY = "\u0000any";

const DEFAULT_LABELS = {
  title: { en: "Search {0}", ar: "بحث في {0}" },
  description: { en: "Search by name or the fields below, then pick a record.", ar: "ابحث بالاسم أو بالحقول أدناه ثم اختر سجلًا." },
  text: { en: "Beginning with", ar: "يبدأ بـ" },
  search: { en: "Search", ar: "بحث" },
  any: { en: "Any", ar: "الكل" },
  more: { en: "More", ar: "المزيد" },
  empty: { en: "No records found", ar: "لا توجد سجلات" },
  results: { en: "Results", ar: "النتائج" },
} satisfies Record<string, Localized>;
export type FrappeLinkSearchLabels = Partial<Record<keyof typeof DEFAULT_LABELS, Localized>>;

export interface FrappeLinkSearchDialogProps {
  /** The Link's target DocType. */
  doctype: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The picked value (the record's name). The dialog closes after it. */
  onSelect: (value: string, row: SearchResult) => void;
  /** Text to start with (e.g. what was typed in the field). */
  initialText?: string;
  /** The field's `get_query` result and reference DocType, as the dropdown sends them. Base `filters` are AND-ed with
   *  the dialog's own. */
  searchOptions?: Omit<SearchLinkOptions, "pageLength">;
  /** Which standard filters to show (fieldnames). Default: the target's `in_standard_filter` Data / Link / Select fields (max 4). */
  filterFields?: readonly string[];
  labels?: FrappeLinkSearchLabels;
}

const FILTERABLE = new Set(["Data", "Link", "Select", "Dynamic Link", "Small Text", "Phone", "Read Only"]);

function baseFilters(f: SearchLinkOptions["filters"]): FrappeFilter[] {
  if (!f) return [];
  if (Array.isArray(f)) return f;
  return Object.entries(f).map(([k, v]) => (Array.isArray(v) ? [k, String(v[0]), v[1]] : [k, "=", v]) as FrappeFilter);
}

export function FrappeLinkSearchDialog({ doctype, open, onOpenChange, onSelect, initialText = "", searchOptions, filterFields, labels }: FrappeLinkSearchDialogProps) {
  const { language } = useLocale();
  const L = (k: keyof typeof DEFAULT_LABELS) => loc(labels?.[k] ?? DEFAULT_LABELS[k], language);
  const api = useFrappeApi();
  const metaQ = useMetaBundle(open ? doctype : undefined);
  const tr = useFrappeTranslate(metaQ.data);
  const fields: FrappeDocField[] = React.useMemo(() => {
    const all = metaQ.data?.meta.fields ?? [];
    if (filterFields) return all.filter((f) => filterFields.includes(f.fieldname));
    return all.filter((f) => Number(f.in_standard_filter ?? 0) && FILTERABLE.has(f.fieldtype)).slice(0, 4);
  }, [metaQ.data, filterFields]);
  const [text, setText] = React.useState(initialText);
  const [values, setValues] = React.useState<Record<string, string>>({});
  const [rows, setRows] = React.useState<SearchResult[] | null>(null);
  const [pageLength, setPageLength] = React.useState(PAGE);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const seq = React.useRef(0);

  const run = React.useCallback(async (length: number, given?: { text: string; values: Record<string, string> }) => {
    const q = given ?? { text, values };
    const id = ++seq.current;
    setBusy(true); setError(null);
    const own: FrappeFilter[] = Object.entries(q.values).filter(([, v]) => v !== "").map(([k, v]) => {
      const df = fields.find((f) => f.fieldname === k);
      return (df?.fieldtype === "Select" ? [k, "=", v] : [k, "like", `%${v}%`]) as FrappeFilter;
    });
    try {
      const res = await api.searchLink(doctype, q.text, { ...searchOptions, filters: [...baseFilters(searchOptions?.filters), ...own], pageLength: length });
      if (id === seq.current) { setRows(res); setPageLength(length); }
    } catch (e) {
      if (id === seq.current) setError(errorText(e, { stringify: true }));
    } finally {
      if (id === seq.current) setBusy(false);
    }
  }, [api, doctype, text, values, fields, searchOptions]);

  // each opening starts fresh (the text the field had, no filters) and searches at once, as Desk does — with the fresh
  // values passed explicitly (state set here is not visible to this run yet)
  const runRef = React.useRef(run);
  runRef.current = run;
  React.useEffect(() => {
    if (!open) return;
    setText(initialText); setValues({}); setRows(null); setPageLength(PAGE); setError(null);
    void runRef.current(PAGE, { text: initialText, values: {} });
  }, [open, initialText]);

  const pick = (r: SearchResult) => { onSelect(r.value, r); onOpenChange(false); };
  const name = tr(doctype, null);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl" data-link-search={doctype}>
        <DialogTitle>{L("title").replace("{0}", name)}</DialogTitle>
        <DialogDescription>{L("description")}</DialogDescription>
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); void run(PAGE); }}>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="sf-link-search-text" className="text-xs">{L("text")}</Label>
              <Input id="sf-link-search-text" value={text} autoFocus onChange={(e) => setText(e.target.value)} />
            </div>
            {fields.map((f) => {
              const id = `sf-link-search-${f.fieldname}`;
              const label = tr(f.label || f.fieldname);
              const options = f.fieldtype === "Select" ? String(f.options ?? "").split("\n").filter(Boolean) : null;
              return (
                <div key={f.fieldname} className="space-y-1">
                  <Label htmlFor={id} className="text-xs">{label}</Label>
                  {options ? (
                    <Select value={values[f.fieldname] || ANY} onValueChange={(v) => setValues((s) => ({ ...s, [f.fieldname]: v === ANY ? "" : v }))}>
                      <SelectTrigger id={id}><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value={ANY}>{L("any")}</SelectItem>
                        {options.map((o) => <SelectItem key={o} value={o}>{tr(o)}</SelectItem>)}
                      </SelectContent>
                    </Select>
                  ) : <Input id={id} value={values[f.fieldname] ?? ""} onChange={(e) => setValues((s) => ({ ...s, [f.fieldname]: e.target.value }))} />}
                </div>
              );
            })}
          </div>
          <div className="flex justify-end">
            <Button type="submit" size="sm" disabled={busy}><Search aria-hidden />{L("search")}</Button>
          </div>
        </form>
        <div className="max-h-[50vh] min-h-24 overflow-auto rounded-md border border-border" aria-busy={busy || undefined}>
          {error ? <p role="alert" className="p-3 text-sm text-destructive">{error}</p>
            : rows === null ? <div className="space-y-2 p-3"><Skeleton className="h-5" /><Skeleton className="h-5" /></div>
            : rows.length === 0 ? <p className="p-3 text-sm text-muted-foreground">{L("empty")}</p>
            : (
              <ul aria-label={L("results")} className="divide-y divide-border">
                {rows.map((r) => (
                  <li key={r.value}>
                    <button type="button" onClick={() => pick(r)} data-link-search-row={r.value}
                      className="w-full px-3 py-2 text-start text-sm hover:bg-accent focus-visible:bg-accent focus-visible:outline-none">
                      <span className="block font-medium">{r.label || r.value}</span>
                      {r.label && r.label !== r.value ? <span className="block text-xs text-muted-foreground">{r.value}</span> : null}
                      {r.description ? <span className="block truncate text-xs text-muted-foreground">{r.description}</span> : null}
                    </button>
                  </li>
                ))}
              </ul>
            )}
        </div>
        {rows && rows.length >= pageLength ? (
          <div className="flex justify-center">
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => void run(pageLength + PAGE)}>{L("more")}</Button>
          </div>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
