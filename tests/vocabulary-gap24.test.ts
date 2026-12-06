/** GAP-24 (G-05 / G-13): end users never read Frappe's word "DocType" (or its Arabic "نوع المستند") in the package's
 *  chrome or in an error the package raises itself. Scans every string literal and template text in `src` (the
 *  simulator under `src/frappe/testing` excepted: it imitates Frappe's own server text). Allowed: a doctype NAME
 *  ("DocType", "DocType Link", "DocType Action") and a `{DocType}` placeholder filled with the record type's label. */
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { defaultMessages } from "../src/theme/messages";

const SRC = path.resolve(__dirname, "../src");
const ALLOWED = new Set(["DocType", "DocType Link", "DocType Action"]);

function files(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) return p.endsWith(path.join("frappe", "testing")) ? [] : files(p);
    return /\.(ts|tsx)$/.test(e.name) ? [p] : [];
  });
}

function literals(file: string): string[] {
  const sf = ts.createSourceFile(file, fs.readFileSync(file, "utf8"), ts.ScriptTarget.Latest, true, file.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const out: string[] = [];
  const visit = (n: ts.Node) => {
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) out.push(n.text);
    else if (ts.isTemplateExpression(n)) { out.push(n.head.text); for (const s of n.templateSpans) out.push(s.literal.text); }
    else if (ts.isJsxText(n)) out.push(n.text);
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return out;
}

describe("GAP-24 vocabulary", () => {
  it("V24.1 no string literal in src (simulator excepted) says DocType / نوع المستند, except doctype names and {DocType}", () => {
    const hits: string[] = [];
    for (const f of files(SRC)) {
      for (const s of literals(f)) {
        const t = s.trim();
        if (ALLOWED.has(t)) continue;
        const cleaned = t.replace(/\{DocType\}/g, "");
        if (/DocType/.test(cleaned) || /نوع المستند/.test(cleaned)) hits.push(`${path.relative(SRC, f)}: ${t.slice(0, 90)}`);
      }
    }
    expect(hits).toEqual([]);
  });

  it("V24.2 the chrome messages (en, ar) use the record-type wording for the view reasons and the type form", () => {
    const en = defaultMessages.en as Record<string, string>;
    const ar = defaultMessages.ar as Record<string, string>;
    expect(en.viewReasonNoImageField).toBe("This record type has no image field");
    expect(ar.viewReasonNoImageField).toContain("نوع السجل");
    expect(en.famTypeNotReady).toBe("The type {0} is not ready yet. Save it again in a moment.");
    expect(ar.famTypeNotReady).toContain("{0}");
    for (const [k, v] of Object.entries(en)) expect(`${k}: ${v.replace(/\{DocType\}/g, "")}`).not.toMatch(/DocType/);
    for (const [k, v] of Object.entries(ar)) expect(`${k}: ${v}`).not.toMatch(/نوع المستند/);
  });

  it("V24.3 rc.3 G-13: no message (en, ar) shows Frappe's internal terms — DocField, eval:, Fetch From, Property Setter, Custom Field, Child Table, Table MultiSelect, permlevel, fieldname, whitelist, docstatus, a bare doctype", () => {
    // Allowed: the {doctype} placeholder (filled with the record type's label), and Frappe's verbatim docstatus errors of
    // the plain-Frappe submit flow (owner decision 1: Frappe features stay in the DS; the server sends the same text).
    const VERBATIM_FRAPPE = new Set(["subCannotDraftToCancelled", "subCannotSubmittedToDraft"]);
    const TERMS = /DocField|eval:|Fetch From|fetch_from|Property Setter|Custom Field|Child Table|Table MultiSelect|permlevel|fieldname|whitelist|docstatus|\bdoctype\b/i;
    const hits: string[] = [];
    for (const lang of ["en", "ar"] as const) {
      for (const [k, v] of Object.entries(defaultMessages[lang] as Record<string, string>)) {
        if (VERBATIM_FRAPPE.has(k)) continue;
        if (TERMS.test(v.replace(/\{doctype\}/gi, ""))) hits.push(`${lang}.${k}: ${v}`);
      }
    }
    expect(hits).toEqual([]);
  });

  it("V24.4 rc.3 G-13: no string literal in src (simulator excepted) carries DocField / Fetch From / Property Setter / Custom Field / Child Table / eval: / Table MultiSelect / permlevel, except the exact code literals (fieldtype names, the depends_on prefix, the permission key)", () => {
    const CODE_LITERALS = new Set(["Table MultiSelect", "eval:", "permlevel"]);
    const TERMS = /DocField|Fetch From|Property Setter|Custom Field|Child Table|eval:|Table MultiSelect|permlevel/;
    const hits: string[] = [];
    for (const f of files(SRC)) {
      for (const lit of literals(f)) {
        const t = lit.trim();
        if (!t || CODE_LITERALS.has(t)) continue;
        if (TERMS.test(t)) hits.push(`${path.relative(SRC, f)}: ${t.slice(0, 90)}`);
      }
    }
    expect(hits).toEqual([]);
  });
});
