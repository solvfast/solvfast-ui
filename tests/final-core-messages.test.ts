/** 0.11.0 final acceptance (CORE): the package's EN / AR message catalogues — parity, Sayr terminology, no Frappe terms
 *  shown to users (owner task G-13, §5 / §6 text checks). `{doctype}` is a code placeholder filled with the type's label. */
import { describe, expect, it } from "vitest";
import { defaultMessages } from "../src/theme/messages";

const en = defaultMessages.en as Record<string, string>;
const ar = defaultMessages.ar as Record<string, string>;
const strip = (s: string) => s.replace(/\{\w+\}/g, "");

describe("message catalogues", () => {
  it("EN and AR have the same keys, none empty", () => {
    expect(Object.keys(en).filter((k) => !(k in ar))).toEqual([]);
    expect(Object.keys(ar).filter((k) => !(k in en))).toEqual([]);
    expect(Object.keys(ar).filter((k) => !String(ar[k]).trim() || !String(en[k]).trim())).toEqual([]);
  });
  it("Arabic strings are Arabic (Latin only for placeholders / acronyms)", () => {
    const allowed = new Set(["listChildTable", "r35Pdf"]);
    expect(Object.keys(ar).filter((k) => !allowed.has(k) && /[A-Za-z]{3}/.test(strip(ar[k])) && !/[؀-ۿ]/.test(ar[k]))).toEqual([]);
  });
  it("no Frappe terms in user-facing text (doctype, docfield, eval:, Fetch From, Workflow State) outside placeholders", () => {
    const frappe = /\b(doctype|docfield|DocType|DocField|Fetch From|Workflow State)\b|eval:/;
    const hit = (d: Record<string, string>) => Object.keys(d).filter((k) => frappe.test(strip(d[k])));
    expect(hit(en)).toEqual([]);
    expect(hit(ar)).toEqual([]);
  });
  it("Sayr terminology: Status = الحالة, Phase = المرحلة; no State / Stage labels", () => {
    expect(ar.listIndicator).toBe("الحالة");
    for (const k of Object.keys(en)) {
      if (en[k] === "Status") expect(ar[k]).toBe("الحالة");
      if (en[k] === "Phase") expect(ar[k]).toBe("المرحلة");
    }
    expect(Object.keys(en).filter((k) => /\b(State|Stage)\b/.test(en[k]))).toEqual([]);
    expect(en.recReadOnlyState).toBe("You cannot edit the document in this status");
  });
  it("«إنشاء {0}» for New / Create a new {0}", () => {
    expect(ar.r35New).toBe("إنشاء {0}");
    expect(ar.r35CreateNew).toBe("إنشاء {0}");
    expect(ar.formNewDoc).toBe("إنشاء {doctype}");
    expect(ar.formCreateNew).toBe("إنشاء {doctype}");
  });
  it("placeholders match between EN and AR (Arabic dual / zero / one plural forms may spell the number out)", () => {
    const ph = (s: string) => JSON.stringify((s.match(/\{\w+\}/g) || []).filter((x) => x !== "{n}").sort());
    expect(Object.keys(en).filter((k) => ph(en[k]) !== ph(ar[k]))).toEqual([]);
  });
});
