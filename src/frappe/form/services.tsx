/**
 * What the Frappe form components need from outside: link search / validation, formatting, translation, number
 * settings, permissions hooks for Link actions. Defaults come from the foundation (FrappeProvider: `useFrappeApi`,
 * `formatValue` + `useFormatContext`, `translateLabel`); `<FrappeFormServices>` overrides any part (tests, apps that
 * route "Create a new X" or open-record links their own way).
 */
import * as React from "react";
import type { FrappeDoc, FrappeDocField, MetaBundle, SearchLinkOptions, SearchResult, ValidateLinkResult } from "../contract";
import { useFormatContext, useFrappeApi, useFrappeSettings } from "../FrappeProvider";
import { formatValue as foundationFormat, type FormatContext } from "../services/format";
import { translateLabel } from "../services/translate";
import type { EvaluatorOptions } from "./model/depends";
import { slug } from "./model/fieldtypes";

/** "Create a new X" from a Link field: the app creates the record (quick entry, a route, a dialog) and calls
 *  `setValue(name)` to write it back (Desk `_from_link`). */
export interface CreateNewRequest {
  doctype: string;
  /** Text typed so far (Desk passes it as `name_field`). */
  typed: string;
  df: FrappeDocField;
  doc?: FrappeDoc;
  setValue: (name: string) => void;
}

/** 0.11.0-rc.4 (R-Y3): the props a registered field control receives (value in / value out; the stored format is
 *  unchanged — e.g. Geolocation's GeoJSON string). Structural: a control in an optional entry (e.g. `./fields/code`,
 *  `./fields/map`) satisfies it without importing the Frappe layer. */
export interface FrappeFieldControlProps {
  id: string;
  value: string | null;
  onChange: (value: string | null) => void;
  readOnly: boolean;
  df: { fieldtype: string; options?: string | null; label?: string | null; fieldname?: string };
  invalid?: boolean;
  placeholder?: string;
  "aria-describedby"?: string;
  "aria-labelledby"?: string;
  "aria-label"?: string;
}

export interface FormServices {
  searchLink(doctype: string, txt: string, opts: SearchLinkOptions): Promise<SearchResult[]>;
  validateLink(doctype: string, value: string, fetchFields?: string[]): Promise<ValidateLinkResult>;
  /** Read-only text of a value (`frappe.format`, docs `12` §9). */
  formatValue(value: unknown, df: FrappeDocField, doc?: FrappeDoc): string;
  /** Label translation for a bundle (meta `__messages`, then the provider's dictionary). */
  translate(bundle: MetaBundle | undefined, text: string): string;
  formatContext: FormatContext;
  /** `System Settings.link_field_results_limit` (Desk default 10, clamped 1-50). */
  pageLength: number;
  /** Whether "Create a new X" is offered (Desk: `frappe.model.can_create`, link.js:323-334). Default (P35 F4): the
   *  session's `create` right on the TARGET DocType (its DocPerm rows × the session roles, read from the target's meta
   *  when the Link field is focused; the Administrator user always) — missing information denies (rule 9). Before 0.7
   *  the default was "whenever `onCreateNew` is given". An app override decides alone. */
  canCreate(doctype: string): boolean;
  /** "Create a new X": the app creates the record. Without it, FrappeForm opens `FrappeQuickEntry` for a target that is
   *  quick-entry eligible (`quickEntryFields`) and writes the new name back. */
  onCreateNew?: (req: CreateNewRequest) => void;
  /** URL of a record (Desk `/app/<slug>/<name>`); undefined hides the open button. Default (P35 F4): Desk's URL only
   *  when the session may READ the target DocType (Administrator always; no roles → hidden, rule 9). An app override
   *  decides alone. */
  linkHref(doctype: string, name: string): string | undefined;
  onOpenLink?: (doctype: string, name: string, e: React.MouseEvent) => void;
  /** Expression evaluation (D-23: interpreter by default). */
  evaluator: EvaluatorOptions;
  /** Which of `canCreate` / `linkHref` are the built-in, permission-aware defaults (false = the app overrode it). */
  builtin: { canCreate: boolean; linkHref: boolean };
  /** Set by FrappeForm / FrappeQuickEntry: opens the Quick Entry dialog for a quick-entry eligible target. */
  quickEntry?: (req: CreateNewRequest) => void;
  /** P36d: `frappe.desk.search.get_link_title` (search.py:327-334) — the title of a record of a DocType with
   *  `show_title_field_in_link`, fetched when the link-title cache has none (link.js:120-132 set_link_title,
   *  utils.js:1585-1604 fetch_link_title). Default: that server method through the provider's client. */
  getLinkTitle?: (doctype: string, name: string) => Promise<string | null | undefined>;
  /** 0.11.0-rc.1 (GAP-10 / A-08), opt-in: Desk's grid **Download** / **Upload** (CSV, grid.js `setup_allow_bulk_edit`)
   *  on Table fields whose DocField has `allow_bulk_edit`. Default off (no buttons). `FrappeFormView gridBulkEdit` sets it. */
  gridBulkEdit?: boolean;
  /** 0.11.0-rc.1 (GAP-10 / A-01), opt-in: Copy on Code / JSON / HTML Editor / Markdown Editor, JSON validity flag,
   *  Edit / Preview for Markdown and HTML Editor, Show / Hide for Password (fieldExtras.tsx). Default off. */
  fieldTypeParity?: boolean;
  /** 0.11.0-rc.3 (A-08), opt-in: Desk's grid paste from a spreadsheet (tab-separated, with or without a header row,
   *  controls/table.js:19-117) and drag reorder by the row handle (grid.js:643-678) on editable tables. Default off. */
  gridParity?: boolean;
  /** 0.11.0-rc.4 (R-Y3): field controls by fieldtype (e.g. `{ Code: CodeEditor, Geolocation: MapInput }`); a registered
   *  control is used before the built-in one, in Read and Write. The core never imports them: the app passes them in. */
  fieldControls?: Partial<Record<string, React.ComponentType<FrappeFieldControlProps>>>;
  /** 0.11.0-rc.4 (R-Y7): the "Advanced Search" item in Link dropdowns (Desk link_selector.js). Default true; local
   *  (no-server) forms turn it off. Shown only when the session may read the target DocType. */
  linkAdvancedSearch?: boolean;
}

const OverridesContext = React.createContext<Partial<FormServices> | null>(null);

/** Override parts of the form services for everything below. */
export function FrappeFormServices({ value, children }: { value: Partial<FormServices>; children: React.ReactNode }) {
  const outer = React.useContext(OverridesContext);
  const merged = React.useMemo(() => ({ ...outer, ...value }), [outer, value]);
  return <OverridesContext.Provider value={merged}>{children}</OverridesContext.Provider>;
}

/**
 * 0.12.0 final (D9) — internal, not exported from the package: the Link validations still in flight in one form.
 * FrappeLinkField registers each `validate_link` round trip; FrappeFormView's Save waits for them before it posts, as
 * Desk's save waits for its pending requests (a typed value that does not exist is cleared BEFORE the save, not
 * re-applied on top of the saved copy afterwards).
 */
export interface PendingLinkWork {
  track(work: Promise<unknown>): void;
  /** Resolves once nothing registered is still running (a failed validation counts as done). */
  settled(): Promise<void>;
}
export function createPendingLinkWork(): PendingLinkWork {
  const live = new Set<Promise<void>>();
  return {
    track(work) {
      const done: Promise<void> = work.then(() => undefined, () => undefined);
      live.add(done);
      void done.then(() => { live.delete(done); });
    },
    async settled() {
      // a validation started while waiting (a canonical name written back) is waited for too; bounded
      for (let i = 0; i < 5 && live.size; i++) await Promise.all([...live]);
    },
  };
}
const PendingLinkContext = React.createContext<PendingLinkWork | null>(null);
export const PendingLinkWorkProvider = PendingLinkContext.Provider;
export function usePendingLinkWork(): PendingLinkWork | null {
  return React.useContext(PendingLinkContext);
}

/** Desk's record URL `/app/<slug>/<name>`. */
export const defaultLinkHref = (doctype: string, name: string) => `/app/${slug(doctype)}/${encodeURIComponent(name)}`;

const clampPage = (n: number) => Math.max(1, Math.min(50, Math.trunc(n) || 10));

export function useFormServices(): FormServices {
  const api = useFrappeApi();
  const fmt = useFormatContext();
  const { translations } = useFrappeSettings();
  const o = React.useContext(OverridesContext);
  return React.useMemo<FormServices>(() => {
    const formatContext = o?.formatContext ?? fmt;
    return {
      searchLink: o?.searchLink ?? ((dt, txt, opts) => api.searchLink(dt, txt, opts)),
      validateLink: o?.validateLink ?? ((dt, v, f) => api.validateLink(dt, v, f)),
      formatValue: o?.formatValue ?? ((v, df, doc) => foundationFormat(v, df, doc, formatContext)),
      translate: o?.translate ?? ((bundle, text) => translateLabel(bundle, text, translations)),
      formatContext,
      pageLength: clampPage(o?.pageLength ?? 10),
      // the built-in rights check needs the target's meta: FrappeLinkField applies it (`builtin`); these are the answers
      // when nothing else is known
      canCreate: o?.canCreate ?? (() => false),
      onCreateNew: o?.onCreateNew,
      linkHref: o?.linkHref ?? defaultLinkHref,
      onOpenLink: o?.onOpenLink,
      evaluator: o?.evaluator ?? {},
      builtin: { canCreate: !o?.canCreate, linkHref: !o?.linkHref },
      quickEntry: o?.quickEntry,
      getLinkTitle: o?.getLinkTitle ?? (async (doctype, docname) => {
        const r = await api.call("frappe.desk.search.get_link_title", { doctype, docname });
        return typeof r?.message === "string" ? r.message : null;
      }),
      ...(o?.gridBulkEdit ? { gridBulkEdit: true } : {}),
      ...(o?.fieldTypeParity ? { fieldTypeParity: true } : {}),
      ...(o?.gridParity ? { gridParity: true } : {}),
      ...(o?.fieldControls ? { fieldControls: o.fieldControls } : {}),
      ...(o?.linkAdvancedSearch === false ? { linkAdvancedSearch: false } : {}),
    };
  }, [api, fmt, translations, o]);
}
