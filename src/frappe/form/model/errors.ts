/**
 * Server save errors → the fields they are about (P35, Form audit A43 / gap 5). Frappe 15.110 sources:
 *  - MandatoryError (model/document.py:950-967): one msgprint per missing field, from base_document.py
 *    `_get_missing_mandatory_fields` (:738-776) — parent: "Error: Value missing for {doctype}: {label}" (:758);
 *    child row: "Error: <b>{child doctype}</b> Row #{idx}: Value missing for: {label}" (:747-756); table:
 *    "Error: Data missing in table: {label}" (:742-744). The exception text is "[{doctype}, {name}]: {fieldname, …}"
 *    (:963-966) — the field NAMES, used first when the response carries it (`exception`, sites with tracebacks).
 *  - LinkValidationError (document.py:970-982): "Could not find {items}" with items "{label}: {value}" for the parent
 *    and "Row #{idx}: {label}: {value}" for child rows (base_document.py:790-795), joined by ", ".
 * Labels arrive translated by the server; both the raw and the translated label are matched. A child-row error is put
 * on its Table field. Anything that cannot be attributed stays in the form's error box only.
 *
 * GAP-03 (0.11.0-rc.1): the English phrases above are tried first, then a language-neutral pass for what is still
 * unattributed, so a site answering in Arabic (`?_lang=ar`: "خطأ: قيمة مفقودة ل {doctype}: {label}",
 * "لا يمكن أن تجد {label}: {value}", "صف #{idx}") still maps. That pass never reads a phrase: the error CLASS
 * (`exc_type`) says what the message is about, and the shapes Frappe builds in every language are used — a mandatory
 * message ends with ": {label}" (base_document.py:741-758), a child row carries "#{idx}", a link error lists
 * "{label}: {value}" items joined by ", " (document.py:980-982). The `exception` line is sent only when the site allows
 * tracebacks (utils/response.py:37-47), so the message text is the usual source.
 */
import type { DocTypeMeta, FrappeDocField, MetaBundle } from "../../contract";
import { TABLE_TYPES } from "./fieldtypes";

/** What `fieldErrorsFromFrappeError` reads from a FrappeError (structural: no import of the client). */
export interface FieldErrorSource {
  excType?: string;
  message?: string;
  exception?: string;
  messages?: { message: string }[];
}

const plain = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** fieldname → message for the fields a MandatoryError / LinkValidationError names. Empty for any other error. */
export function fieldErrorsFromFrappeError(err: unknown, bundle: MetaBundle, translate: (label: string) => string = (l) => l): Record<string, string> {
  const e = (err ?? {}) as FieldErrorSource;
  const out: Record<string, string> = {};
  if (e.excType !== "MandatoryError" && e.excType !== "LinkValidationError") return out;
  const meta = bundle.meta;
  const labelsOf = (df: FrappeDocField) => [...new Set([df.label, df.label ? translate(df.label) : undefined, df.fieldname].filter((x): x is string => !!x))];
  const tableOf = (child: string) => (meta.fields ?? []).find((f) => TABLE_TYPES.has(f.fieldtype) && f.options === child);
  const childMetas = Object.values(bundle.children ?? {});
  const texts = (e.messages ?? []).map((m) => plain(m.message)).filter(Boolean);
  if (!texts.length && e.message) texts.push(plain(e.message));
  const put = (fieldname: string, msg: string) => { if (!out[fieldname]) out[fieldname] = msg.replace(/^Error:\s*/, ""); };

  if (e.excType === "MandatoryError") {
    // 1. field names from the exception text "[DocType, name]: a, b"
    const names = /\]:\s*(.+)$/.exec(e.exception ?? "")?.[1]?.split(",").map((x) => x.trim()).filter(Boolean) ?? [];
    for (const n of names) {
      const df = meta.fields?.find((f) => f.fieldname === n);
      if (df) { put(n, texts.find((t) => labelsOf(df).some((l) => t.endsWith(`: ${l}`))) ?? `Value missing for ${meta.name}: ${df.label ?? n}`); continue; }
      const child = childMetas.find((c) => c.fields?.some((f) => f.fieldname === n));
      const table = child && tableOf(child.name);
      if (table) put(table.fieldname, texts.find((t) => /Row #\d+/.test(t)) ?? `Value missing for: ${n}`);
    }
    // 2. the messages: parent "Value missing for {doctype}: {label}", table "Data missing in table: {label}", rows
    for (const t of texts) {
      const row = /^(?:Error:\s*)?(.+?)\s+Row #\d+:\s*Value missing for:\s*(.+)$/.exec(t);
      if (row) {
        const child = childMetas.find((c) => c.name === row[1] || translate(c.name) === row[1]);
        const table = child && tableOf(child.name);
        if (table) put(table.fieldname, t);
        continue;
      }
      const tbl = /Data missing in table:\s*(.+)$/.exec(t);
      if (tbl) { const df = findByLabel(meta, tbl[1], labelsOf, (f) => TABLE_TYPES.has(f.fieldtype)); if (df) put(df.fieldname, t); continue; }
      const parent = /Value missing for\s+(.+?):\s*(.+)$/.exec(t);
      if (parent) { const df = findByLabel(meta, parent[2], labelsOf); if (df) put(df.fieldname, t); }
    }
    // 3. language-neutral: a message whose field is still unknown, by its ": {label}" ending and "#{idx}"
    for (const t of texts) {
      if (Object.values(out).some((m) => t.endsWith(m) || m === t)) continue;
      const isRow = /#\s*\d+/.test(t);
      const ends = (df: FrappeDocField) => longest(labelsOf(df).filter((l) => new RegExp(`[:：]\\s*${esc(l)}\\s*$`).test(t)));
      if (isRow) {
        // the child DocType's (translated) name is in the message; prefer that child when two have the label
        const hits = childMetas.flatMap((c) => (c.fields ?? []).map((df) => ({ c, l: ends(df) })).filter((h) => h.l));
        const best = hits.find((h) => t.includes(translate(h.c.name)) || t.includes(h.c.name)) ?? hits[0];
        const table = best && tableOf(best.c.name);
        if (table) { put(table.fieldname, t); continue; }
      }
      const parent = (meta.fields ?? []).map((df) => ({ df, l: ends(df) })).filter((h) => h.l)
        .sort((a, b) => (b.l?.length ?? 0) - (a.l?.length ?? 0))[0];
      if (parent) put(parent.df.fieldname, t);
    }
    return out;
  }

  // LinkValidationError: "Could not find A: x, Row #2: B: y" — match every Link label of the parent and children
  for (const t of texts) {
    const body = /Could not find\s+(.+)$/.exec(t)?.[1];
    if (!body) continue;
    for (const df of meta.fields ?? []) {
      if (df.fieldtype !== "Link" && df.fieldtype !== "Dynamic Link") continue;
      const hit = labelsOf(df).map((l) => new RegExp(`(?:^|, )(${esc(l)}: [^,]+)`).exec(body)).find(Boolean);
      if (hit) put(df.fieldname, `Could not find ${hit[1]}`);
    }
    for (const c of childMetas) {
      const table = tableOf(c.name);
      if (!table) continue;
      for (const df of c.fields ?? []) {
        if (df.fieldtype !== "Link" && df.fieldtype !== "Dynamic Link") continue;
        const hit = labelsOf(df).map((l) => new RegExp(`(Row #\\d+: ${esc(l)}: [^,]+)`).exec(body)).find(Boolean);
        if (hit) put(table.fieldname, `Could not find ${hit[1]}`);
      }
    }
  }
  // language-neutral: "{label}: {value}" items in any language ("لا يمكن أن تجد العميل: ACME"), a child's "… #2: {label}: {value}"
  const SEP = "(?:^|[\\s,،])";
  for (const t of texts) {
    const hits: { field: string; at: number; item: string }[] = [];
    for (const df of meta.fields ?? []) {
      if (df.fieldtype !== "Link" && df.fieldtype !== "Dynamic Link") continue;
      for (const l of labelsOf(df)) {
        const m = new RegExp(`${SEP}(${esc(l)}: [^,،]+)`).exec(t);
        const at = m ? m.index + m[0].indexOf(m[1]) : -1;
        if (m && !/#\s*\d+:\s*$/.test(t.slice(0, at))) { hits.push({ field: df.fieldname, at, item: m[1] }); break; }
      }
    }
    for (const c of childMetas) {
      const table = tableOf(c.name);
      if (!table) continue;
      for (const df of c.fields ?? []) {
        if (df.fieldtype !== "Link" && df.fieldtype !== "Dynamic Link") continue;
        const m = labelsOf(df).map((l) => new RegExp(`${SEP}((?:[^\\s,،#]+\\s*)?#\\s*\\d+:\\s*${esc(l)}: [^,،]+)`).exec(t)).find(Boolean);
        if (m) { hits.push({ field: table.fieldname, at: m.index + m[0].indexOf(m[1]), item: m[1] }); break; }
      }
    }
    // a label inside a longer one ("Customer" in "Parent Customer: X") is not a hit of its own
    for (let i = hits.length - 1; i >= 0; i--) {
      const h = hits[i]!;
      if (hits.some((o) => o !== h && o.item.length > h.item.length && o.at <= h.at && o.at + o.item.length >= h.at + h.item.length)) hits.splice(i, 1);
    }
    if (!hits.length) continue;
    // the server's own words before the first item ("Could not find", "لا يمكن أن تجد") lead each field's message
    const lead = t.slice(0, Math.min(...hits.map((h) => h.at))).replace(/[\s,،]+$/, "");
    // fields the English pass already attributed keep their message (their hits only took part in the overlap check)
    for (const h of hits) if (!out[h.field]) put(h.field, `${lead} ${h.item}`.trim());
  }
  return out;
}

const longest = (xs: string[]): string | undefined => xs.sort((a, b) => b.length - a.length)[0];

function findByLabel(meta: DocTypeMeta, label: string, labelsOf: (df: FrappeDocField) => string[], pred: (f: FrappeDocField) => boolean = () => true): FrappeDocField | undefined {
  const l = label.trim();
  return (meta.fields ?? []).find((f) => pred(f) && labelsOf(f).includes(l));
}
