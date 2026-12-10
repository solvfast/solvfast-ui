/**
 * FrappeLinkField / FrappeDynamicLinkField — Desk's Link control over `search_link` and `validate_link`
 * (docs `12` §4, §6). Built on the generic LinkInput.
 *
 *  - Search: debounced 500 ms; `search_link {txt, doctype, reference_doctype, page_length, filters?, query?,
 *    ignore_user_permissions?}`; results show `label` (else the value) and the description when it differs.
 *  - Query resolution order (link.js `set_custom_query`): `link_filters` (JSON `[[dt, field, op, value]]`, `eval:`
 *    values evaluated with doc / parent) merged UNDER the field's query (`setQuery` / `query` prop: object, bare
 *    filters, method path, or a function of (doc, cdt, cdn)); empty filter values dropped unless the key is a Link /
 *    Dynamic Link field of the form; then `filters` (df.filters / prop) merged in. `link_filters` is client-only in
 *    15.110: the server accepts any existing, permitted value.
 *  - Validation: a hand-typed value, a picked value and a set value go through `validate_link(doctype, value,
 *    fetch fields)`; a null `name` CLEARS the field; the canonical name replaces the typed case; fetched values are
 *    handed to `onValidated` (the form writes the fetch targets). Clearing reports `onValidated(null)` (targets → "").
 *    `ignore_link_validation` skips it. A Dynamic Link with no DocType yet searches nothing and clears typed text.
 *  - Titles: a picked result's label is remembered per "DocType::name" and shown for the value (Desk's link-title
 *    cache, scoped to the provider's client and session user — linkTitles.ts). getdoc's `_link_titles` are seeded into
 *    that cache by FrappeFormView (P35 F3); a value set later shows its title once a search or pick has seen it.
 *  - "Create a new X" (link.js:323-334): not for `only_select`; offered when the session may create the target (P35 F4:
 *    the target's DocPerm rows × session roles, read from its meta once the field is focused; Administrator always; an
 *    app `canCreate` override decides alone) AND something can create it: the app's `onCreateNew`, else FrappeForm's
 *    Quick Entry when the target is quick-entry eligible (`quickEntryFields`). The new name is written back.
 *  - P36d: a value whose title is not cached yet is titled like Desk's set_link_title (link.js:117-132): when the target
 *    DocType shows titles in links (`show_title_field_in_link`, Desk's boot `link_title_doctypes`, boot.py:437-444) the
 *    title is fetched with `frappe.desk.search.get_link_title` (search.py:327-334) and remembered; otherwise the name.
 *    Without Desk's boot list the request is skipped only when the target's meta is already loaded and says no titles;
 *    otherwise the server decides (it answers the name itself for such DocTypes).
 *    The input has Desk's `maxlength` (`df.length || 140`, data.js:229-238) and its "Data Clipped" paste warning.
 *  - The open-record link (P35 F4): the default URL only when the session may read the target (same source; the
 *    target's meta is read when the field has a value and the user is neither the Administrator nor role-less); an app
 *    `linkHref` override decides alone.
 */
import * as React from "react";
import { Plus, Search as SearchIcon } from "lucide-react";
import { useLocale } from "../../theme/ThemeProvider";
import { LinkInput } from "../../fields/LinkInput";
import { ReadOnlyValue } from "../../fields/ReadOnlyValue";
import { interpolate } from "../../fields/FieldShell";
import type { Suggestion, SuggestionAction } from "../../fields/autocomplete";
import type { FieldDisplayStatus, FrappeDoc, FrappeDocField, SearchLinkOptions, ValidateLinkResult } from "../contract";
import { evaluateDepends, type DependsIssue } from "./model/depends";
import { resolveLinkQuery, type LinkQuery } from "./events";
import { useFormServices, usePendingLinkWork } from "./services";
import { useLinkTitles } from "./linkTitles";
import { FrappeError } from "../client";
import { useFrappeMessages } from "../feedback/messages";
import { useFrappeSettings } from "../FrappeProvider";
import { useMetaBundle } from "../hooks/useDoc";
import { isAdministrator, rolePermissions } from "../services/permissions";
import { quickEntryFields } from "./model/quickEntry";
import { FrappeLinkSearchDialog } from "../search/FrappeLinkSearchDialog";
import { errorText } from "../../lib/errorText";


type FilterDict = Record<string, unknown>;

/** `link_filters` JSON → `{ field: [op, value] }`; `eval:` values evaluated with doc / parent (docs `12` §4.4 step 1). */
export function parseLinkFilters(json: unknown, doc: FrappeDoc | undefined, parent: FrappeDoc | undefined, onIssue?: (i: DependsIssue) => void, fieldname = ""): FilterDict {
  if (typeof json !== "string" || !json.trim()) return {};
  let list: unknown;
  try { list = JSON.parse(json); } catch { return {}; }
  if (!Array.isArray(list)) return {};
  const out: FilterDict = {};
  for (const f of list) {
    if (!Array.isArray(f) || f.length < 4) continue;
    const [, field, op, raw] = f as [string, string, string, unknown];
    let value = raw;
    if (typeof raw === "string" && raw.startsWith("eval:")) {
      const d = doc ?? ({ doctype: "", name: "" } as FrappeDoc);
      value = evaluateDepends(raw, d, parent ?? d, { onIssue }, { doctype: d.doctype, fieldname, property: "link_filters" });
    }
    out[field] = [op, value];
  }
  return out;
}

const isEmptyFilter = (v: unknown) => v == null || v === "";

/** Merge the search filters in Desk's order. Arrays (list-of-tuples filters) are concatenated. */
export function mergeLinkFilters(
  linkFilters: FilterDict,
  queryFilters: FilterDict | unknown[] | undefined,
  extra: FilterDict | unknown[] | undefined,
  target: string,
  keepEmpty: (key: string) => boolean,
): FilterDict | unknown[] | undefined {
  const toTuples = (d: FilterDict) => Object.entries(d).map(([k, v]) => (Array.isArray(v) ? [target, k, v[0], v[1]] : [target, k, "=", v]));
  let merged: FilterDict | unknown[];
  if (Array.isArray(queryFilters)) merged = [...toTuples(linkFilters), ...queryFilters];
  else merged = { ...linkFilters, ...(queryFilters ?? {}) };
  if (!Array.isArray(merged)) for (const k of Object.keys(merged)) if (isEmptyFilter(merged[k]) && !keepEmpty(k)) delete merged[k];
  if (extra) {
    if (Array.isArray(merged) || Array.isArray(extra)) merged = [...(Array.isArray(merged) ? merged : toTuples(merged)), ...(Array.isArray(extra) ? extra : toTuples(extra))];
    else merged = { ...merged, ...extra };
  }
  return Array.isArray(merged) ? (merged.length ? merged : undefined) : Object.keys(merged).length ? merged : undefined;
}

export interface FrappeLinkFieldProps {
  /** The DocField: `options` (target), `link_filters`, `ignore_user_permissions`, `only_select`, `ignore_link_validation`. */
  df?: FrappeDocField;
  /** Target DocType (overrides `df.options`; required without a df). */
  options?: string;
  value: string | null | undefined;
  onChange: (value: string | null) => void;
  /** The document (or child row) the field belongs to, and the form's document. */
  doc?: FrappeDoc;
  parent?: FrappeDoc;
  /** The form's DocType: search_link `reference_doctype`. */
  referenceDoctype?: string;
  query?: LinkQuery;
  filters?: FilterDict | unknown[];
  /** Source columns of the fetch_from fields that follow this link. */
  fetchFields?: string[];
  onValidated?: (result: ValidateLinkResult | null) => void;
  /** Fields of the form (empty filters on Link / Dynamic Link fields are kept). */
  formFields?: Map<string, FrappeDocField>;
  status?: FieldDisplayStatus;
  invalid?: boolean;
  placeholder?: string;
  /** P36d: the input's maxlength (FrappeField passes `df.length || 140`). */
  maxLength?: number;
  /** P36d: paste handler (FrappeField's "Data Clipped" warning). */
  onPaste?: React.ClipboardEventHandler<HTMLInputElement>;
  id?: string;
  "aria-label"?: string;
  "aria-labelledby"?: string;
  "aria-describedby"?: string;
  className?: string;
  onIssue?: (i: DependsIssue) => void;
}

export function FrappeLinkField({
  df, options, value, onChange, doc, parent, referenceDoctype, query, filters, fetchFields, onValidated, formFields, status = "Write",
  invalid, placeholder, maxLength, onPaste, id, className, onIssue, ...aria
}: FrappeLinkFieldProps) {
  const { t } = useLocale();
  const s = useFormServices();
  const messages = useFrappeMessages();
  const titles = useLinkTitles();
  const { session, translatedDoctypes } = useFrappeSettings();
  const target = options ?? (df?.fieldtype === "Link" ? df.options : undefined) ?? "";
  const [busy, setBusy] = React.useState(false);
  const [advancedOpen, setAdvanced] = React.useState<{ text: string } | null>(null);
  const req = React.useRef(0);
  const latest = React.useRef({ doc, parent, value });
  latest.current = { doc, parent, value };

  const searchOptions = React.useCallback((): SearchLinkOptions => {
    const { doc: d, parent: p } = latest.current;
    const row = d ?? ({ doctype: referenceDoctype ?? "", name: "" } as FrappeDoc);
    const linkFilters = parseLinkFilters(df?.link_filters, d, p ?? d, onIssue ?? s.evaluator.onIssue, df?.fieldname);
    const q = resolveLinkQuery(query, p ?? row, row.doctype, row.name);
    const keepEmpty = (k: string) => { const f = formFields?.get(k); return !!f && (f.fieldtype === "Link" || f.fieldtype === "Dynamic Link"); };
    const extra = filters ?? (df?.filters as FilterDict | unknown[] | undefined);
    const merged = mergeLinkFilters(linkFilters, q.filters, extra, target, keepEmpty);
    return {
      pageLength: s.pageLength,
      ...(referenceDoctype ? { referenceDoctype } : {}),
      ...(merged ? { filters: merged as SearchLinkOptions["filters"] } : {}),
      ...(q.query ? { query: q.query } : {}),
      ...(q.searchfield ? { searchfield: q.searchfield } : {}),
      ...(q.args ? { args: q.args } : {}),
      ...(df?.ignore_user_permissions ? { ignoreUserPermissions: true } : {}),
    };
  }, [df, query, filters, formFields, referenceDoctype, target, s, onIssue]);

  const search = React.useCallback(async (txt: string): Promise<Suggestion[]> => {
    if (!target) return [];
    const res = await s.searchLink(target, txt, searchOptions());
    for (const r of res) if (r.label) titles.remember(target, r.value, r.label);
    // A translated DocType (Desk boot.translated_doctypes) lists its names in the UI language.
    return translatedDoctypes?.includes(target) ? res.map((r) => ({ ...r, label: r.label ?? s.translate(undefined, r.value) })) : res;
  }, [target, s, searchOptions, titles, translatedDoctypes]);

  const runCommit = React.useCallback(async (v: string | null) => {
    const id = ++req.current;
    if (!v) { setBusy(false); onChange(null); onValidated?.(null); return; }
    if (!target) { onChange(null); onValidated?.(null); return; }
    onChange(v);
    if (df?.ignore_link_validation) return;
    setBusy(true);
    try {
      const r = await s.validateLink(target, v, fetchFields?.length ? fetchFields : undefined);
      if (id !== req.current) return;
      if (r.name == null) onChange(null);
      else if (r.name !== v) onChange(r.name);
      onValidated?.(r);
    } catch (e) {
      // R1-F11: Desk shows the request error (e.g. the 403 "You do not have Read or Select Permissions" dialog,
      // client.py:443-454); the typed value stays — the server re-validates links on save
      if (id === req.current) messages.show(e instanceof FrappeError && e.messages.length ? e.messages : [{ message: errorText(e, { stringify: true }), indicator: "red" }]);
    } finally {
      if (id === req.current) setBusy(false);
    }
  }, [target, df, fetchFields, onChange, onValidated, s, messages]);
  // D9: the form's Save waits for this round trip (the validated value is what gets saved)
  const pendingWork = usePendingLinkWork();
  const commit = React.useCallback((v: string | null) => {
    const work = runCommit(v);
    pendingWork?.track(work);
    return work;
  }, [runCommit, pendingWork]);

  const knownTitle = value ? titles.get(target, value) ?? s.formatContext.linkTitles?.[`${target}::${value}`] : undefined;
  const [fetchedTitle, setFetchedTitle] = React.useState<{ key: string; title: string } | null>(null);
  const titleKey = `${target}::${value ?? ""}`;
  const translatedName = value && target && translatedDoctypes?.includes(target) ? s.translate(undefined, value) : undefined;
  const title = knownTitle ?? (fetchedTitle?.key === titleKey ? fetchedTitle.title : undefined) ?? (translatedName !== value ? translatedName : undefined);
  const wantsTitle = !!value && !!target && !title && status !== "None" && !!s.getLinkTitle;
  // ---- the target's rights (F4) and Quick Entry eligibility, from its meta when needed ----
  const [focused, setFocused] = React.useState(false);
  const admin = isAdministrator(session);
  const wantsCreate = status === "Write" && !!target && !df?.only_select && (s.builtin.canCreate || s.canCreate(target)) && (!!s.onCreateNew || !!s.quickEntry);
  // create: the rights (unless Administrator / role-less / overridden) or the Quick Entry eligibility — only once focused;
  // read: for the open link of a value. Nothing is fetched for the Administrator's plain links or a role-less session.
  const needCreateMeta = focused && wantsCreate && ((s.builtin.canCreate && !admin && !!session?.roles) || (!s.onCreateNew && !!s.quickEntry));
  const needReadMeta = !!value && s.builtin.linkHref && !admin && !!session?.roles;
  // rc.4 R-Y7: Advanced Search only for a target the session may read (its meta, once focused)
  const wantsAdvanced = status === "Write" && !!target && !df?.only_select && s.linkAdvancedSearch !== false;
  const needAdvancedMeta = focused && wantsAdvanced && !admin && !!session?.roles;
  const needMeta = !!target && (needCreateMeta || needReadMeta || needAdvancedMeta);
  const targetMeta = useMetaBundle(needMeta ? target : undefined).data?.meta;
  const level0 = targetMeta && session?.roles ? rolePermissions(targetMeta.permissions, session.roles).levels[0] : undefined;
  const mayRead = admin || !!level0?.read;
  const mayCreate = s.builtin.canCreate ? admin || !!level0?.create : s.canCreate(target);
  const quickEntryOk = !!targetMeta && quickEntryFields(targetMeta).eligible;
  // Desk gates the request with boot.link_title_doctypes; the package has no boot list — a target meta that is already
  // loaded (permission checks above) decides, else the server does (it answers the name for other DocTypes, search.py:334)
  const notTitleLink = !!targetMeta && !targetMeta.show_title_field_in_link;
  React.useEffect(() => {
    if (!wantsTitle || notTitleLink || !value) return;
    let live = true;
    const key = titleKey;
    // Desk's fetch_link_title swallows a failure (utils.js:1599-1603): the name stays shown
    s.getLinkTitle!(target, value).then((t) => {
      if (!live || !t || t === value) return;
      titles.remember(target, value, t);
      setFetchedTitle({ key, title: t });
    }, () => {});
    return () => { live = false; };
  }, [wantsTitle, notTitleLink, target, value, titleKey, s, titles]);
  const href = value && target ? (s.builtin.linkHref ? (mayRead ? s.linkHref(target, value) : undefined) : s.linkHref(target, value)) : undefined;

  if (status === "None") return null;
  if (status === "Read") {
    return <ReadOnlyValue id={id} {...aria} value={title ?? value ?? ""} href={href} onLinkClick={s.onOpenLink && value ? (e) => s.onOpenLink!(target, value, e) : undefined} className={className} />;
  }
  const createWith = s.onCreateNew ?? (quickEntryOk ? s.quickEntry : undefined);
  const canCreate = wantsCreate && mayCreate && !!createWith;
  // rc.4 (R-Y7, Desk link_selector.js): "Advanced Search" — the link selector dialog with the field's get_query and the typed text
  // 0.11.0 (fail closed): only with read on the target (unknown roles → not offered, as create and the open link)
  const advanced = wantsAdvanced && (admin || mayRead);
  const actions = canCreate || advanced
    ? (typed: string): SuggestionAction[] => [
      ...(canCreate ? [{
        key: "create",
        icon: <Plus className="size-4" aria-hidden />,
        label: interpolate(t("formCreateNew"), { doctype: s.translate(undefined, target) }),
        onSelect: (txt: string) => createWith!({ doctype: target, typed: txt || typed, df: df ?? { fieldname: "", fieldtype: "Link", options: target }, doc, setValue: (name) => void commit(name) }),
      }] : []),
      ...(advanced ? [{
        key: "advanced-search",
        icon: <SearchIcon className="size-4" aria-hidden />,
        label: t("rlAdvancedSearch"),
        onSelect: (txt: string) => setAdvanced({ text: txt || typed }),
      }] : []),
    ]
    : undefined;

  return (
    <div className="min-w-0" onFocus={focused ? undefined : () => setFocused(true)}>
    <LinkInput
      id={id}
      {...aria}
      className={className}
      value={value ?? null}
      displayValue={title}
      onChange={(v, picked) => { if (picked?.label && v) titles.remember(target, v, picked.label); void commit(v); }}
      onCommitText={(text) => void commit(text)}
      search={search}
      debounceMs={500}
      actions={actions}
      href={href}
      onOpenHref={s.onOpenLink && value ? (e) => s.onOpenLink!(target, value, e) : undefined}
      busy={busy}
      invalid={invalid}
      placeholder={placeholder}
      maxLength={maxLength}
      onPaste={onPaste}
    />
    {advancedOpen ? (
      <FrappeLinkSearchDialog doctype={target} open onOpenChange={(o) => { if (!o) setAdvanced(null); }} initialText={advancedOpen.text}
        searchOptions={searchOptions()} onSelect={(v, row) => { if (row?.label) titles.remember(target, v, row.label); void commit(v); setAdvanced(null); }} />
    ) : null}
    </div>
  );
}

export interface FrappeDynamicLinkFieldProps extends Omit<FrappeLinkFieldProps, "options"> {
  df: FrappeDocField;
  /** Override the DocType (Desk `df.get_options`). Default: the sibling field named by `df.options`. */
  getOptions?: (doc: FrappeDoc | undefined) => string | undefined;
}

/**
 * Dynamic Link (docs `12` §6): `df.options` names the SIBLING field that holds the DocType (in a grid row, the row's
 * own field). While it is empty the field searches nothing and a typed value is cleared. Changing the type does not
 * clear the value (Desk does not either).
 */
export function FrappeDynamicLinkField({ getOptions, ...props }: FrappeDynamicLinkFieldProps) {
  const target = (getOptions ? getOptions(props.doc) : (props.doc?.[String(props.df.options ?? "")] as string | undefined)) || "";
  return <FrappeLinkField {...props} options={target} />;
}
