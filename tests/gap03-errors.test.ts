/** GAP-03 (D-01 … D-07, D-13): field errors map from Arabic server text (by `exc_type` and Frappe's message shapes, not
 *  English phrases), and a host with its own fetch gets the package's FrappeError semantics (`frappeResponseError`) or
 *  keeps the package transport with its own query parameters (`searchParams`, e.g. `_lang`).
 *  The Arabic strings are Frappe 15.110's own translations (frappe/locale/ar.po): "Error: Value missing for {0}: {1}"
 *  → "خطأ: قيمة مفقودة ل {0}: {1}", "Value missing for" → "قيمة مفقودة لـ", "Row" → "صف", "Could not find {0}" →
 *  "لا يمكن أن تجد {0}", "Error" → "خطأ", "Data missing in table" → "البيانات الناقصة في الجدول". */
import { describe, expect, it } from "vitest";
import { createFrappeClient, FrappeError, frappeResponseError, frappeRetry } from "../src/frappe";
import { fieldErrorsFromFrappeError } from "../src/frappe/form";
import type { MetaBundle } from "../src/frappe/contract";

const bundle = {
  meta: { name: "Order", fields: [
    { fieldname: "customer", fieldtype: "Link", label: "Customer", options: "Customer" },
    { fieldname: "items", fieldtype: "Table", label: "Items", options: "Order Item" },
    { fieldname: "note", fieldtype: "Data", label: "Note", reqd: 1 },
  ] },
  children: { "Order Item": { name: "Order Item", istable: 1, fields: [
    { fieldname: "item", fieldtype: "Link", label: "Item", options: "Item" },
    { fieldname: "qty", fieldtype: "Int", label: "Qty", reqd: 1 },
  ] } },
} as unknown as MetaBundle;
const AR: Record<string, string> = { Note: "ملاحظة", Qty: "الكمية", Customer: "العميل", Item: "الصنف", Items: "البنود", Order: "الطلب", "Order Item": "بند الطلب" };
const ar = (l: string) => AR[l] ?? l;

describe("GAP-03 field errors without English", () => {
  it("E03.1 MandatoryError in Arabic: parent field, child row → its table, table missing → the table", () => {
    const err = { excType: "MandatoryError", messages: [
      { message: "خطأ: قيمة مفقودة ل الطلب: ملاحظة" },
      { message: "خطأ: <strong>بند الطلب</strong> صف #1: قيمة مفقودة لـ: الكمية" },
    ] };
    expect(fieldErrorsFromFrappeError(err, bundle, ar)).toEqual({
      note: "خطأ: قيمة مفقودة ل الطلب: ملاحظة",
      items: "خطأ: بند الطلب صف #1: قيمة مفقودة لـ: الكمية",
    });
    const table = { excType: "MandatoryError", messages: [{ message: "خطأ: البيانات الناقصة في الجدول: البنود" }] };
    expect(fieldErrorsFromFrappeError(table, bundle, ar)).toEqual({ items: "خطأ: البيانات الناقصة في الجدول: البنود" });
  });

  it("E03.2 LinkValidationError in Arabic: each item on its field, led by the server's own words", () => {
    const err = { excType: "LinkValidationError", messages: [{ message: "لا يمكن أن تجد العميل: ACME, صف #2: الصنف: <b>X-1</b>" }] };
    expect(fieldErrorsFromFrappeError(err, bundle, ar)).toEqual({
      customer: "لا يمكن أن تجد العميل: ACME",
      items: "لا يمكن أن تجد صف #2: الصنف: X-1",
    });
  });

  it("E03.3 English keeps its 0.10.0 messages; another class (even with the same text) maps nothing", () => {
    const link = { excType: "LinkValidationError", messages: [{ message: "Could not find Customer: ACME, Row #2: Item: <b>X-1</b>" }] };
    expect(fieldErrorsFromFrappeError(link, bundle)).toEqual({ customer: "Could not find Customer: ACME", items: "Could not find Row #2: Item: X-1" });
    expect(fieldErrorsFromFrappeError({ excType: "ValidationError", messages: [{ message: "خطأ: قيمة مفقودة ل الطلب: ملاحظة" }] }, bundle, ar)).toEqual({});
  });

  it("E03.3b a label inside a longer label is not matched on its own (EN and AR)", () => {
    const two = { ...bundle, meta: { ...bundle.meta, fields: [...bundle.meta.fields, { fieldname: "parent_customer", fieldtype: "Link", label: "Parent Customer", options: "Customer" }] } } as MetaBundle;
    const arTwo = (l: string) => (l === "Parent Customer" ? "العميل الأم" : l === "Customer" ? "العميل" : ar(l));
    expect(fieldErrorsFromFrappeError({ excType: "LinkValidationError", messages: [{ message: "Could not find Parent Customer: X" }] }, two)).toEqual({ parent_customer: "Could not find Parent Customer: X" });
    expect(fieldErrorsFromFrappeError({ excType: "LinkValidationError", messages: [{ message: "لا يمكن أن تجد العميل الأم: X" }] }, two, arTwo)).toEqual({ parent_customer: "لا يمكن أن تجد العميل الأم: X" });
    expect(fieldErrorsFromFrappeError({ excType: "LinkValidationError", messages: [{ message: "Could not find Customer: A, Parent Customer: B" }] }, two)).toEqual({ customer: "Could not find Customer: A", parent_customer: "Could not find Parent Customer: B" });
  });
});

describe("GAP-03 the package's error semantics for any transport", () => {
  it("E03.4 frappeResponseError: 2xx → null; exc_type on a 200 → error; 417 keeps the server HTML (links) in messages", () => {
    expect(frappeResponseError(200, { message: "ok" })).toBeNull();
    expect(frappeResponseError(200, { exc_type: "ValidationError" })?.excType).toBe("ValidationError"); // as the default transport (kind by class, else by status)
    const sm = JSON.stringify([JSON.stringify({ message: 'Cannot delete because <a href="/app/sla/SLA-1">SLA-1</a> is linked', indicator: "red", raise_exception: 1 })]);
    const e = frappeResponseError(417, { exc_type: "LinkExistsError", _server_messages: sm })!;
    expect(e).toBeInstanceOf(FrappeError);
    expect(e.kind).toBe("link");
    expect(e.messages[0]!.message).toContain('<a href="/app/sla/SLA-1">');
    expect(e.message).toBe("Cannot delete because SLA-1 is linked");
  });

  it("E03.5 403 reads _error_message; session_expired → 401; 409 duplicate; none of the 4xx is retried", () => {
    const p = frappeResponseError(403, { exc_type: "PermissionError", _error_message: "No permission for <b>Ticket</b>", _server_messages: JSON.stringify([JSON.stringify({ message: "Not permitted" })]) })!;
    expect([p.kind, p.message]).toEqual(["permission", "No permission for Ticket"]);
    const s = frappeResponseError(403, { session_expired: 1 })!;
    expect([s.status, s.kind]).toEqual([401, "session_expired"]);
    const d = frappeResponseError(409, { exc_type: "DuplicateEntryError" })!;
    expect(d.kind).toBe("duplicate");
    for (const err of [p, s, d, frappeResponseError(417, { exc_type: "MandatoryError" })!]) expect(frappeRetry(0, err)).toBe(false);
    expect(frappeRetry(0, frappeResponseError(502, {})!)).toBe(true);
  });

  it("E03.6 searchParams go in the URL of calls and downloads (never the body), read per request", async () => {
    const urls: string[] = []; const bodies: string[] = [];
    let lang = "ar";
    const fetch = (async (url: string, init: RequestInit) => {
      urls.push(url); bodies.push(String(init.body));
      if (url.includes("download_pdf")) return new Response(new Blob(["%PDF"]), { status: 200, headers: { "content-type": "application/pdf" } });
      return new Response(JSON.stringify({ message: [] }), { status: 200, headers: { "content-type": "application/json" } });
    }) as unknown as typeof globalThis.fetch;
    const c = createFrappeClient({ fetch, csrfToken: "t", searchParams: () => ({ _lang: lang }) });
    await c.getList("ToDo", { fields: ["name"] });
    lang = "en";
    await c.download("frappe.utils.print_format.download_pdf", { doctype: "ToDo", name: "1" });
    expect(urls).toEqual(["/api/method/frappe.client.get_list?_lang=ar", "/api/method/frappe.utils.print_format.download_pdf?_lang=en"]);
    expect(bodies.some((b) => b.includes("_lang"))).toBe(false);
    // without searchParams the URL is unchanged (0.10.0)
    urls.length = 0;
    await createFrappeClient({ fetch, csrfToken: "t" }).getCount("ToDo", {});
    expect(urls).toEqual(["/api/method/frappe.desk.reportview.get_count"]);
  });

  it("E03.7 the default transport throws the same error frappeResponseError gives (a 417 with Arabic text)", async () => {
    const body = { exc_type: "MandatoryError", _server_messages: JSON.stringify([JSON.stringify({ message: "خطأ: قيمة مفقودة ل الطلب: ملاحظة", raise_exception: 1 })]) };
    const fetch = (async () => new Response(JSON.stringify(body), { status: 417 })) as unknown as typeof globalThis.fetch;
    const err = await createFrappeClient({ fetch, csrfToken: "t" }).call("frappe.client.save", {}).catch((e) => e as FrappeError);
    expect(err).toBeInstanceOf(FrappeError);
    expect([err.kind, err.message]).toEqual(["mandatory", "خطأ: قيمة مفقودة ل الطلب: ملاحظة"]);
    expect(fieldErrorsFromFrappeError(err, bundle, ar)).toEqual({ note: "خطأ: قيمة مفقودة ل الطلب: ملاحظة" });
  });
});
