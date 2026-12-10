/**
 * FrappeField — one DocField as a control, by fieldtype (Desk `make_control`, docs `12` §1–§10), built on the generic
 * controls in src/fields. Value in / value out in Frappe's stored formats.
 *
 * Status (docs `11` §2.5): pass the form's `status` (foundation `usePermissions().displayStatus` + fetch lock); without
 * one the dialog rules apply (hidden → none; read_only / virtual / Read Only → read; else write) plus the control rules
 * (fetch_from lock, empty read fields hidden). "None" renders nothing; "Read" renders the formatted value
 * (`formatValue`, docs `12` §9) — never an input.
 * Writing (docs `12` §1.4): Data-like text writes 500 ms after typing stops and on blur (in a grid: on blur only);
 * numbers, dates, times, selects, links and checks write on change / blur. Data options Email / Phone / Name / URL are
 * checked softly with Desk's own patterns (the field is flagged; the server rejects on save, as in Desk); the input stays
 * type="text" whatever the option (P36d, data.js:4-5). Data / Link inputs carry Desk's maxlength and "Data Clipped"
 * paste warning; numeric inputs select their text on focus (int.js:7-12); placeholders are translated (P36d).
 * Stored formats (docs `12` §7): Date `YYYY-MM-DD`, Datetime `YYYY-MM-DD HH:mm:ss` (edited in the browser's zone —
 * UNVERIFIED for sites whose system and user zones differ; read-only display converts through formatValue), Time
 * `HH:mm:ss`, Duration seconds, Rating a 0…1 fraction, Check 0/1. Text Editor stores plain sanitized HTML (Desk wraps it
 * in a `ql-editor` div — a convention, not a contract). Attach / Attach Image upload through `upload_file`
 * (FrappeAttachField). Autocomplete (P35): a suggestion box over `df.options` (lines or a JSON list of strings /
 * `{label, value}`, autocomplete.js parse_options :147-166); a typed value not in the list is cleared unless
 * `ignore_validation` (autocomplete.js validate :132-145); an empty list accepts anything.
 * Fieldtypes without a control (not in `SUPPORTED_FIELDTYPES` — an app's custom types) render their raw value READ-ONLY
 * in every status (P35; before 0.7 they were an editable text box) and the form lists them in its issues banner.
 * P36e ftypes: Signature (SignatureInput: canvas → PNG data URL, signature.js), Icon (FrappeIconField: a name from
 * Frappe's sprite, icon.js), and the PARTIAL Barcode (BarcodeInput: the stored JsBarcode SVG, sanitized, plus Clear;
 * no generator, barcode.js) and Geolocation (GeolocationInput: the GeoJSON features as a list; no map, geolocation.js).
 * Not implemented: Code editor (a monospace textarea). Phone country picker: 0.11.0-rc.3 with `fieldTypeParity` (FrappePhoneField).
 */
import * as React from "react";
import { useLocale } from "../../theme/ThemeProvider";
import { cn } from "../../lib/cn";
import { Checkbox } from "../../primitives/checkbox";
import { Textarea } from "../../primitives/textarea";
import { Button } from "../../primitives/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "../../primitives/select";
import { DateField, DateTimeField } from "../../primitives/date-time-field";
import { currencySymbolOf, datetimeFromUserInput, datetimeToUserInput, fieldCurrency, parseUserDate } from "../services/format";
import { RichTextEditor, RichText, sanitizeHtml } from "../../primitives/rich-text-editor";
import { FieldShell, FIELD_INPUT, FIELD_INVALID, interpolate } from "../../fields/FieldShell";
import { NumberInput } from "../../fields/NumberInput";
import { TimeInput } from "../../fields/TimeInput";
import { DurationInput } from "../../fields/DurationInput";
import { FrappeAttachField } from "./FrappeAttachField";
import { LinkInput } from "../../fields/LinkInput";
import type { Suggestion } from "../../fields/autocomplete";
import { SUPPORTED_FIELDTYPES } from "./model/fieldtypes";
import { ReadOnlyValue } from "../../fields/ReadOnlyValue";
import { Rating } from "../../fields/Rating";
import { ColorInput } from "../../fields/ColorInput";
import { SignatureInput } from "../../fields/SignatureInput";
import { BarcodeInput } from "../../fields/BarcodeInput";
import { GeolocationInput } from "../../fields/GeolocationInput";
import { FrappePhoneField } from "./FrappePhoneField";
import { FrappeIconField } from "./FrappeIconField";
import { numberFormatInfo } from "../../fields/lib/number";
import type { FieldDisplayStatus, FrappeDoc, FrappeDocField, MetaBundle, ValidateLinkResult } from "../contract";
import { controlStatus, ladderStatus } from "./model/status";
import { isEmptyValue, type EffectiveField } from "./model/depends";
import { useFormServices } from "./services";
import { FrappeDynamicLinkField, FrappeLinkField } from "./FrappeLinkField";
import { FrappeChildTable, type TableController } from "./FrappeChildTable";
import { FrappeTableMultiSelect } from "./FrappeTableMultiSelect";
import type { LinkQuery } from "./events";
import { useFrappeMessages } from "../feedback/messages";
import { CODE_LIKE, CodeLikeExtras, PasswordExtras, isValidJson } from "./fieldExtras";

export interface FrappeFieldProps {
  /** 0.13.0: the AI Copilot layer's id (`<formId>.<fieldname>`), set by FrappeFormView. */
  agentId?: string;
  df: EffectiveField;
  value: unknown;
  onChange: (value: unknown) => void;
  /** The document (or child row) the field belongs to; the form's document for a row. */
  doc?: FrappeDoc;
  parent?: FrappeDoc;
  /** The form's bundle (labels, child metas, reference DocType). */
  bundle?: MetaBundle;
  status?: FieldDisplayStatus;
  /** Only the control (grid cells): no label, description or error line. */
  onlyInput?: boolean;
  /** 0.12.0-record.3 (I): where a read value sits. "start": numbers and currency start-aligned under their label (tabular
   *  figures kept) — a record page's read card (FrappeFormView passes it in its read rows). Default: numbers end-aligned
   *  (Desk's form). */
  readAlign?: "start" | "end";
  /** Flag a required field whose value is empty (Desk's red mandatory marker). Default true. */
  markMissing?: boolean;
  error?: React.ReactNode;
  /** Link: the field's query (`setQuery`), fetch columns and the validation result (for fetch_from). */
  query?: LinkQuery;
  fetchFields?: string[];
  onLinkValidated?: (result: ValidateLinkResult | null) => void;
  formFields?: Map<string, FrappeDocField>;
  /** Table: the rows controller from the form (else the table edits `value` through `onChange`). */
  table?: TableController;
  onButtonClick?: (fieldname: string) => void;
  id?: string;
  className?: string;
}

const TEXTAREA_TYPES = new Set(["Small Text", "Text", "Long Text", "Code", "JSON", "HTML Editor", "Markdown Editor"]);
const MONO_TYPES = new Set(["Code", "JSON", "HTML Editor", "Markdown Editor"]);
const MAXLEN_TYPES = new Set(["Data", "Link", "Dynamic Link", "Password", "Read Only"]);
/** rc.3 (A-01 FT-24): a Date field's `options` JSON (Desk passes it to the datepicker, date.js:91, 180-195) — the
 *  `minDate` / `maxDate` keys as "YYYY-MM-DD"; Desk's DocField `min_date` / `max_date` too (date.js:67-68). Bad JSON → none. */
export function dateOptionBounds(df: { options?: unknown; min_date?: unknown; max_date?: unknown }): { minDate?: string; maxDate?: string } {
  let o: Record<string, unknown> = {};
  if (typeof df.options === "string" && df.options.trim().startsWith("{")) { try { o = JSON.parse(df.options) as Record<string, unknown>; } catch { o = {}; } }
  const day = (v: unknown) => (typeof v === "string" && /^\d{4}-\d{2}-\d{2}/.test(v) ? v.slice(0, 10) : undefined);
  const minDate = day(o.minDate) ?? day(df.min_date);
  const maxDate = day(o.maxDate) ?? day(df.max_date);
  return { ...(minDate ? { minDate } : {}), ...(maxDate ? { maxDate } : {}) };
}

const NUMBER_KIND: Record<string, "int" | "float" | "currency" | "percent"> = { Int: "int", "Long Int": "int", Float: "float", Currency: "currency", Percent: "percent" };

// Desk's client patterns, verbatim (frappe.utils.validate_type, utils.js:450-480). JS `\w` is ASCII-only, as in Desk.
const PHONE_RE = /^([0-9 +_\-,.*#()]){1,20}$/;
const NAME_RE = /^[\w][\w'-]*([ \w][\w'-]+)*$/;
const EMAIL_RE =
  /^(([^<>()[\]\\.,;:\s@"]+(\.[^<>()[\]\\.,;:\s@"]+)*)|(".+"))@((\[[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}\.[0-9]{1,3}])|(([a-zA-Z\-0-9]+\.)+[a-zA-Z]{2,}))$/;
// eslint-disable-next-line no-useless-escape
const URL_RE = /^((([A-Za-z0-9.+-]+:(?:\/\/)?)(?:[-;:&=\+\,\w]@)?[A-Za-z0-9.-]+(:[0-9]+)?|(?:www.|[-;:&=\+\$,\w]+@)[A-Za-z0-9.-]+)((?:\/[\+~%\/.\w-_]*)?\??(?:[-\+=&;%@.\w_]*)#?(?:[\w]*))?)$/i;

/** `frappe.utils.split_emails` (utils.js:839-853): comma / newline separated, a separator inside "quotes" kept. */
/** FormatContext.firstDayOfWeek as a picker's `weekStartsOn` (unset or out of range: the picker's default). */
const weekStartsOn = (day: number | undefined) =>
  day !== undefined && Number.isInteger(day) && day >= 0 && day <= 6 ? (day as 0 | 1 | 2 | 3 | 4 | 5 | 6) : undefined;

export function splitEmails(txt: string): string[] {
  if (!txt) return [];
  return txt.split(/[,\n](?=(?:[^"]|"[^"]*")*$)/g).map((e) => e.trim()).filter(Boolean);
}

/**
 * Desk's soft Data validators — ControlData.validate (data.js:280-313) over frappe.utils.validate_type (utils.js:450-480):
 * options Phone / Name / URL test the raw text, Email tests every address of `split_emails`. The field is only FLAGGED
 * (`df.invalid` → `has-error`, base_input.js:217-226); the value is kept and the server is the real gate on save
 * (base_document.py `_validate_data_fields`:922-955). An empty value is never flagged.
 */
export function dataOptionInvalid(options: string | undefined, value: unknown): boolean {
  const v = typeof value === "string" ? value : value == null ? "" : String(value);
  if (!v) return false;
  if (options === "Email") return splitEmails(v).some((e) => !EMAIL_RE.test(e));
  if (options === "Phone") return !PHONE_RE.test(v);
  if (options === "Name") return !NAME_RE.test(v);
  if (options === "URL") return !URL_RE.test(v);
  return false;
}

/** Text that writes 500 ms after typing stops and on blur (Desk `trigger_change_on_input_event`), or only on blur. */
function DebouncedText({ value, onChange, debounce, multiline, className, ...rest }: {
  value: string; onChange: (v: string) => void; debounce: boolean; multiline?: boolean; className?: string;
} & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange">) {
  const [draft, setDraft] = React.useState<string | null>(null);
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const flush = (v: string) => { if (timer.current) { clearTimeout(timer.current); timer.current = null; } if (v !== value) onChange(v); };
  React.useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const common = {
    value: draft ?? value,
    onFocus: () => setDraft(value),
    onBlur: () => { if (draft != null) flush(draft); setDraft(null); },
  };
  const change = (v: string) => {
    setDraft(v);
    if (!debounce) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => { timer.current = null; if (v !== value) onChange(v); }, 500);
  };
  if (multiline) {
    return <Textarea {...(rest as React.TextareaHTMLAttributes<HTMLTextAreaElement>)} {...common} className={className} onChange={(e) => change(e.target.value)} />;
  }
  return <input {...rest} {...common} className={cn(FIELD_INPUT, className)} onChange={(e) => change(e.target.value)} />;
}

const str = (v: unknown) => (v == null ? "" : String(v));

/** autocomplete.js parse_options (:147-166): newline text or a JSON list of strings / {label, value}. */
export function autocompleteOptions(options: unknown, translate: (s: string) => string = (x) => x): Suggestion[] {
  let list: unknown = options;
  if (typeof list === "string" && list.trim().startsWith("[")) { try { list = JSON.parse(list); } catch { list = []; } }
  if (typeof list === "string") list = list.split("\n");
  if (!Array.isArray(list)) return [];
  const out: Suggestion[] = [];
  for (const o of list as unknown[]) {
    if (typeof o === "string") { if (o) out.push({ value: o, label: translate(o) }); continue; }
    if (!o || typeof o !== "object") continue;
    const r = o as { value?: unknown; label?: unknown };
    const value = str(r.value);
    if (value) out.push({ value, label: translate(str(r.label ?? r.value)) });
  }
  return out;
}

function AutocompleteControl({ df, value, onChange, translate, invalid, placeholder, ...rest }: {
  df: FrappeDocField; value: string; onChange: (v: string) => void; translate: (s: string) => string; invalid?: boolean; placeholder?: string;
  id?: string; "aria-label"?: string; "aria-describedby"?: string;
}) {
  const options = React.useMemo(() => autocompleteOptions(df.options, translate), [df.options, translate]);
  const search = React.useCallback(async (txt: string) => {
    const q = txt.trim().toLowerCase();
    return q ? options.filter((o) => o.value.toLowerCase().includes(q) || (o.label ?? "").toLowerCase().includes(q)) : options;
  }, [options]);
  const accept = (v: string | null) => {
    const text = v ?? "";
    if (!text || df.ignore_validation || !options.length || options.some((o) => o.value === text)) onChange(text);
    else onChange(""); // validate (:132-145): a value outside the list is dropped
  };
  return (
    <LinkInput {...rest} value={value || null} displayValue={options.find((o) => o.value === value)?.label ?? null}
      onChange={(v) => accept(v)} onCommitText={(t) => accept(t)} search={search} debounceMs={0} invalid={invalid}
      placeholder={placeholder} />
  );
}
const num = (v: unknown): number | null => { if (v == null || v === "") return null; const n = Number(v); return Number.isFinite(n) ? n : null; };

export function FrappeField(props: FrappeFieldProps) {
  const { df, value, onChange, doc, parent, bundle, onlyInput, markMissing = true, error, className, agentId } = props;
  const { t } = useLocale();
  const s = useFormServices();
  const messages = useFrappeMessages();
  const autoId = React.useId();
  const id = props.id ?? `sf-ff-${df.fieldname}-${autoId}`;
  const rowDoc: FrappeDoc = doc ?? ({ doctype: bundle?.doctype ?? "", name: "", [df.fieldname]: value } as FrappeDoc);
  const status: FieldDisplayStatus = props.status ?? controlStatus(ladderStatus(df, rowDoc), df, { ...rowDoc, [df.fieldname]: value });
  if (status === "None") return null;

  const label = s.translate(bundle, df.label || df.fieldname);
  const description = df.description ? s.translate(bundle, df.description) : undefined;
  const read = status === "Read";
  const required = !!df.reqd && !read;
  const softInvalid = df.fieldtype === "Data" && dataOptionInvalid(df.options, value);
  const missing = markMissing && required && !onlyInput && isEmptyValue(value) && !["Table", "Table MultiSelect"].includes(df.fieldtype);
  const invalid = softInvalid || missing || !!error;
  const errId = `${id}-msg`;
  const aria = onlyInput ? { "aria-label": label } : {};
  const ft = df.fieldtype;
  const fc = s.formatContext;
  // P36D.fields: the placeholder goes through __() (data.js:244, select.js:31)
  const placeholder = df.placeholder ? s.translate(bundle, str(df.placeholder)) : undefined;
  // P36D.fields: Desk's maxlength (data.js:229-238: Data / Link / Dynamic Link / Password / Read Only, `df.length || 140`;
  // none on a Single) and its "Data Clipped" msgprint when a longer text is pasted (data.js:19-62; the browser clips it)
  const maxLength = MAXLEN_TYPES.has(ft) && !bundle?.meta?.issingle ? Number(df.length) || 140 : undefined;
  const onPaste = maxLength ? (e: React.ClipboardEvent<HTMLInputElement>) => {
    const pasted = e.clipboardData?.getData("text") ?? "";
    if (pasted.length > maxLength) {
      messages.show([{ title: t("fieldsDataClippedTitle"), indicator: "orange", message: interpolate(t("fieldsDataClipped"), { length: pasted.length, max: maxLength }) }]);
    }
  } : undefined;
  const shell = (control: React.ReactNode, opts: { inline?: boolean; noLabelFor?: boolean } = {}) =>
    onlyInput ? <div className={className} data-agent-id={agentId}>{control}</div> : (
      <FieldShell agentId={agentId} label={label} htmlFor={opts.noLabelFor ? undefined : id} labelId={`${id}-label`} required={required} bold={!!df.bold}
        description={description} error={error} describedById={errId} inline={opts.inline} className={className}>
        {control}
      </FieldShell>
    );

  // ---- 0.11.0-rc.4 (R-Y3): a control the app registered for this fieldtype (FormServices.fieldControls) wins ----
  const Registered = s.fieldControls?.[ft];
  if (Registered) {
    const raw = value == null || value === "" ? null : typeof value === "string" ? value : JSON.stringify(value);
    return shell(
      <Registered id={id} value={raw} onChange={(v) => onChange(v ?? "")} readOnly={read} invalid={invalid} placeholder={placeholder}
        df={{ fieldtype: ft, options: df.options == null ? null : str(df.options), label, fieldname: df.fieldname }}
        {...(onlyInput ? aria : { "aria-labelledby": `${id}-label` })} {...(error || description ? { "aria-describedby": errId } : {})} />,
      { noLabelFor: true },
    );
  }

  // ---- no control for this fieldtype: the stored value, read-only (reported by the form) ----
  if (!SUPPORTED_FIELDTYPES.has(ft)) {
    const raw = value == null ? "" : typeof value === "string" ? value : JSON.stringify(value);
    return shell(<ReadOnlyValue id={id} value={raw} multiline data-unsupported-fieldtype={ft} {...(onlyInput ? aria : { "aria-labelledby": `${id}-label` })} />, { noLabelFor: true });
  }

  // ---- display-only fieldtypes ----
  if (ft === "HTML") return <div className={cn("text-sm", className)} dangerouslySetInnerHTML={{ __html: sanitizeHtml(str(df.options)) }} />;
  if (ft === "Heading") return <h4 className={cn("text-sm font-semibold", className)}>{label}</h4>;
  if (ft === "Button") return <div className={className}><Button type="button" variant={df.primary ? "default" : "outline"} size="sm" onClick={() => props.onButtonClick?.(df.fieldname)}>{label}</Button></div>;
  if (ft === "Image") { const src = str(rowDoc[str(df.options)]); return src ? <img src={src} alt={label} className={cn("max-h-48 rounded-md", className)} /> : null; }

  // ---- tables ----
  if (ft === "Table") {
    return shell(
      <FrappeChildTable df={df} bundle={bundle} parent={parent ?? rowDoc} rows={Array.isArray(value) ? (value as FrappeDoc[]) : []}
        onRowsChange={(rows) => onChange(rows)} controller={props.table} status={status} label={label} invalid={missing || !!error} />,
      { noLabelFor: true },
    );
  }
  if (ft === "Table MultiSelect") {
    return shell(
      <FrappeTableMultiSelect id={id} df={df} bundle={bundle} parent={parent ?? rowDoc} rows={Array.isArray(value) ? (value as FrappeDoc[]) : []}
        onRowsChange={(rows) => onChange(rows)} controller={props.table} status={status} query={props.query} invalid={invalid} aria-describedby={error ? errId : undefined} {...aria} />,
    );
  }

  // ---- P36e ftypes: Signature, Icon, Barcode (partial), Geolocation (partial) — Read and Write ----
  if (ft === "Signature" || ft === "Icon" || ft === "Barcode" || ft === "Geolocation") {
    const named = onlyInput ? aria : { "aria-labelledby": `${id}-label` };
    const described = error || description ? { "aria-describedby": errId } : {}; // Run 1 C-08: the description too
    if (ft === "Signature") {
      // signature.js:125-135: each stroke stores the PNG data URL, Reset stores ""
      return shell(<SignatureInput id={id} value={str(value) || null} onChange={(v) => onChange(v)} readOnly={read} invalid={invalid} {...named} {...described} />, { noLabelFor: true });
    }
    if (ft === "Icon") {
      // icon.js: a Data input + picker; read = icon and name (formatters.js:398-405)
      return shell(<FrappeIconField id={id} value={str(value)} onChange={(v) => onChange(v)} readOnly={read} invalid={invalid}
        placeholder={placeholder} {...(onlyInput || read ? aria : {})} {...(read && !onlyInput ? named : {})} {...described} />, { noLabelFor: read });
    }
    if (ft === "Barcode") {
      return shell(<BarcodeInput id={id} value={str(value)} onChange={(v) => onChange(v)} readOnly={read} invalid={invalid} generate={!!s.fieldTypeParity} {...named} {...described} />, { noLabelFor: true });
    }
    return shell(<GeolocationInput id={id} value={value} readOnly={read} {...named} {...described} />, { noLabelFor: true });
  }

  // ---- read-only display ----
  if (read && ft !== "Link" && ft !== "Dynamic Link") {
    if (ft === "Check") return shell(<CheckTouch><Checkbox id={id} checked={!!Number(value)} disabled aria-readonly {...aria} /></CheckTouch>, { inline: true });
    if (ft === "Text Editor") return shell(<RichText value={str(value)} profile="desk" />, { noLabelFor: true });
    if (ft === "Rating") { const max = Number(df.options) || 5; return shell(<Rating id={id} value={(num(value) ?? 0) * max} max={max} onChange={() => {}} readOnly {...aria} aria-labelledby={onlyInput ? undefined : `${id}-label`} />, { noLabelFor: true }); }
    // 0.12.0-record.3 (F): a Select's value reads through the translation (`__()`), as its dropdown's options do; the
    // stored value is unchanged
    const formatted = s.formatValue(value, df, rowDoc);
    const text = ft === "Select" && typeof formatted === "string" && formatted ? s.translate(bundle, formatted) : formatted;
    const isNum = NUMBER_KIND[ft] != null;
    const href = (ft === "Attach" || ft === "Attach Image") && value ? str(value) : undefined;
    return shell(<ReadOnlyValue id={id} value={text} align={isNum && props.readAlign !== "start" ? "end" : "start"} className={isNum ? "tabular-nums" : undefined} multiline={TEXTAREA_TYPES.has(ft)} href={href} bold={!!df.bold} {...(onlyInput ? aria : { "aria-labelledby": `${id}-label` })} />, { noLabelFor: true });
  }

  // Run 1 C-08: required is announced (the * is aria-hidden) and the description is the control's description
  const common = { id, "aria-invalid": invalid || undefined, "aria-required": required || undefined, "aria-describedby": error || description ? errId : undefined, ...aria };

  // ---- links ----
  if (ft === "Link" || ft === "Dynamic Link") {
    const linkProps = {
      df, value: (value as string | null | undefined) ?? null, onChange: (v: string | null) => onChange(v), doc: rowDoc, parent: parent ?? rowDoc,
      referenceDoctype: bundle?.doctype, query: props.query, fetchFields: props.fetchFields, onValidated: props.onLinkValidated,
      formFields: props.formFields, status, invalid, placeholder, maxLength, onPaste, ...common,
      ...(onlyInput || read ? {} : { "aria-labelledby": undefined }),
    };
    return shell(ft === "Link" ? <FrappeLinkField {...linkProps} /> : <FrappeDynamicLinkField {...linkProps} />, { noLabelFor: read });
  }

  // ---- numbers ----
  const kind = NUMBER_KIND[ft];
  if (kind) {
    const dfPrecision = df.precision != null && df.precision !== "" ? Number(df.precision) : null;
    const precision = kind === "int" ? 0
      : kind === "currency" ? dfPrecision ?? fc.currencyPrecision ?? numberFormatInfo(fc.numberFormat).precision
      : dfPrecision ?? fc.floatPrecision ?? null;
    // rc.3 (A-01 FT-20, opt-in fieldTypeParity): the field's currency symbol in the box, on its side (Currency record from
    // the host's formatContext.currencies; the code when none; nothing with hide_currency_symbol)
    const sym = kind === "currency" && s.fieldTypeParity ? currencySymbolOf(fieldCurrency(df, rowDoc, fc), fc) : null;
    const adorn = sym ? <span className="text-xs text-muted-foreground" data-currency-symbol={sym.symbol}>{sym.symbol}</span> : undefined;
    return shell(
      <NumberInput {...common} kind={kind} value={num(value)} onChange={(v) => onChange(v)} precision={precision}
        numberFormat={fc.numberFormat} rounding={fc.roundingMethod} onUnparsable="clear" invalid={invalid}
        selectOnFocus placeholder={placeholder} {...(sym ? (sym.right ? { suffix: adorn } : { prefix: adorn }) : {})} />,
    );
  }

  if (ft === "Attach" || ft === "Attach Image") {
    // Desk attaches to the form's document (in a grid: the parent), attach.js:80-87
    const target = parent ?? rowDoc;
    return shell(
      <FrappeAttachField id={id} df={df} value={str(value) || null} onChange={(v) => onChange(v)} doctype={str(target.doctype) || bundle?.doctype}
        docname={str(target.name)} bundle={bundle} invalid={invalid} aria-describedby={error ? errId : undefined} {...aria} />,
      { noLabelFor: true },
    );
  }
  switch (ft) {
    case "Check":
      return shell(<CheckTouch><Checkbox {...common} checked={!!Number(value)} onCheckedChange={(c) => onChange(c === true ? 1 : 0)} /></CheckTouch>, { inline: true });
    case "Select": {
      const raw = str(df.options).split("\n");
      // rc.3 (A-01 FT-12, opt-in fieldTypeParity): Desk's `sort_options` sorts by the shown label (select.js:118-120)
      const opts = s.fieldTypeParity && Number(df.sort_options ?? 0)
        ? [...raw].sort((a, b) => (a === "" ? -1 : b === "" ? 1 : s.translate(bundle, a).localeCompare(s.translate(bundle, b))))
        : raw;
      const EMPTY = "\u0000";
      const cur = str(value);
      return shell(
        <Select value={cur === "" ? EMPTY : cur} onValueChange={(v) => onChange(v === EMPTY ? "" : v)}>
          <SelectTrigger {...common} className={cn(invalid && FIELD_INVALID)}><SelectValue placeholder={placeholder} /></SelectTrigger>
          <SelectContent>
            {[...new Set(opts)].map((o) => <SelectItem key={o || EMPTY} value={o === "" ? EMPTY : o}>{o === "" ? " " : s.translate(bundle, o)}</SelectItem>)}
            {cur && !opts.includes(cur) && <SelectItem value={cur}>{cur}</SelectItem>}
          </SelectContent>
        </Select>,
      );
    }
    case "Date":
      // the editable field shows the site's date format, like its read-only display (Desk: both through the user's
      // date_format); the value stays "YYYY-MM-DD" (no Date/timezone conversion on the way in or out)
      // Run 1 C-24: Desk's date control can be cleared, typed in the user's format and set to Today (date.js:138-179)
      return shell(<DateField {...common} value={str(value).slice(0, 10)} onChange={(v) => onChange(v || null)} error={undefined} invalid={invalid}
        clearable showToday parseDisplay={(text) => parseUserDate(text, fc)} parseHint={(fc.dateFormat || "yyyy-mm-dd")}
        formatDisplay={(v) => s.formatValue(v, df, rowDoc)} weekStartsOn={weekStartsOn(fc.firstDayOfWeek)} {...(s.fieldTypeParity ? dateOptionBounds(df) : {})} />);
    case "Datetime":
      // Run 1 C-25: every minute, seconds kept, Clear / Now; edited in the user's time zone, stored in the system's
      // (datetime.js:1-102) — the conversion is simulator-tested only (real site: pending)
      return shell(<DateTimeField {...common} value={datetimeToUserInput(value, fc)} onChange={(v) => onChange(datetimeFromUserInput(v, fc))}
        interval={1} withSeconds clearable showNow invalid={invalid} weekStartsOn={weekStartsOn(fc.firstDayOfWeek)} />);
    case "Time":
      return shell(<TimeInput {...common} value={str(value) || null} onChange={(v) => onChange(v)} onUnparsable="clear" hour12={/a/i.test(str(fc.timeFormat))} invalid={invalid} />);
    case "Duration":
      return shell(<DurationInput {...common} value={num(value)} onChange={(v) => onChange(v)} hideDays={!!df.hide_days} hideSeconds={!!df.hide_seconds} invalid={invalid}
        {...(onlyInput ? {} : { "aria-labelledby": `${id}-label` })} />, { noLabelFor: true });
    case "Rating": {
      const max = Number(df.options) || 5;
      return shell(<Rating id={id} value={(num(value) ?? 0) * max} max={max} required={!!df.reqd} onChange={(v) => onChange(v == null ? 0 : v / max)}
        aria-invalid={invalid || undefined} aria-required={required || undefined} aria-describedby={common["aria-describedby"]}
        {...(onlyInput ? aria : { "aria-labelledby": `${id}-label` })} />, { noLabelFor: true });
    }
    case "Color":
      return shell(<ColorInput {...common} value={str(value) || null} onChange={(v) => onChange(v ?? "")} onUnparsable="clear" invalid={invalid} />);
    case "Text Editor":
      return shell(<RichTextEditor id={id} ariaLabel={label} value={str(value)} onChange={(html) => onChange(html)} profile="desk"
        invalid={invalid} required={required} describedBy={common["aria-describedby"]} />, { noLabelFor: true });
    case "Autocomplete":
      return shell(<AutocompleteControl {...common} df={df} value={str(value)} onChange={(v) => onChange(v)} translate={(x) => s.translate(bundle, x)} invalid={invalid} placeholder={placeholder} />);
    default:
      break;
  }

  if (TEXTAREA_TYPES.has(ft)) {
    // A-01 (opt-in): JSON that does not parse is flagged like Desk's soft checks (the value is kept)
    const jsonBad = !!s.fieldTypeParity && ft === "JSON" && !isValidJson(str(value));
    const area = (
      <DebouncedText {...common} multiline debounce={!onlyInput} value={str(value)} onChange={(v) => onChange(v)} placeholder={placeholder}
        className={cn(MONO_TYPES.has(ft) && "font-mono", (invalid || jsonBad) && FIELD_INVALID)} {...(MONO_TYPES.has(ft) ? { dir: "ltr" } : {})}
        {...(jsonBad ? { "aria-invalid": true } : {})} />
    );
    return shell(s.fieldTypeParity && !onlyInput && CODE_LIKE.has(ft) ? <CodeLikeExtras fieldtype={ft} value={str(value)}>{area}</CodeLikeExtras> : area);
  }
  // Data and the string types without their own control. P36D.fields: Desk's Data control is ALWAYS `<input type="text"
  // autocomplete="off">` (data.js:4-5, :15) — options Email / Phone / URL / Name only change the validation, not the
  // input type (a type="email" input would strip newlines from an address list and change the mobile keyboard).
  // Password (password.js) and the Phone fieldtype (not a Data option) keep their own types.
  // rc.3 (A-01 FT-27, opt-in fieldTypeParity): Desk's Phone control — country picker + number, stored "+isd-number"
  if (ft === "Phone" && s.fieldTypeParity && !read) {
    return shell(<FrappePhoneField {...common} value={str(value)} onChange={(v) => onChange(v)} invalid={invalid} placeholder={placeholder} />);
  }
  const type = ft === "Password" ? "password" : ft === "Phone" ? "tel" : "text";
  const ltr = ft === "Phone" || (ft === "Data" && ["Email", "Phone", "URL"].includes(str(df.options)));
  const input = (inputType: string) => (
    <DebouncedText {...common} type={inputType} autoComplete="off" maxLength={maxLength} onPaste={onPaste} debounce={!onlyInput} value={str(value)} onChange={(v) => onChange(v)}
      className={cn(invalid && FIELD_INVALID, ft === "Password" && s.fieldTypeParity && "pe-10")} {...(ltr ? { dir: "ltr" } : {})} placeholder={placeholder} />
  );
  return shell(
    <>
      {ft === "Password" && s.fieldTypeParity ? <PasswordExtras render={input} /> : input(type)}
      {softInvalid && !onlyInput && <span className="sr-only" role="status">{interpolate(t("formInvalidFormat"), { type: str(df.options) })}</span>}
    </>,
  );
}

/** 0.11.0 (§6.11): a Check field's box sits in a 44 px cell on a coarse pointer (`data-sf-touch`), so its 44 px hit area
 *  stays inside its own row and never covers the controls above / below (a child table's "Add row", a row card's
 *  "Edit row N"). Mouse geometry unchanged (the attribute only acts under `pointer: coarse`). */
function CheckTouch({ children }: { children: React.ReactNode }) {
  return <span data-sf-touch="" data-sf-check-cell="" className="inline-flex shrink-0 items-center justify-center">{children}</span>;
}
