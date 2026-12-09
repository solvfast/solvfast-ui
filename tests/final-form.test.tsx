/**
 * 0.12.0 final consolidation — FORM stream. Characterization tests for the dedup groups of docs/record5/dedup-inventory.tsv
 * resolved in this round. Each test pins the former copy (the DOM the old code drew, frozen verbatim) and runs against the
 * one implementation that replaced it. Ledger: docs/final/ledger-form.tsv.
 */
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import * as React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider, useLocale } from "../src/theme/ThemeProvider";
import { FrappeProvider, createFrappeClient } from "../src/frappe";
import { FrappeFormView, type FrappeFormViewProps } from "../src/frappe/form";
import type { DocTypeMeta, FrappeDoc } from "../src/frappe/contract";
import { Badge } from "../src/primitives/badge";
import { statusColorStyles } from "../src/primitives/status-dot";

beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  const proto = Element.prototype as unknown as Record<string, unknown>;
  for (const m of ["scrollIntoView", "setPointerCapture", "releasePointerCapture"]) proto[m] ??= () => {};
  proto.hasPointerCapture ??= () => false;
});
afterEach(() => { cleanup(); });

const ALL = { read: true, write: true, create: true, submit: true, cancel: true, amend: true };
const rights = { levels: [ALL], can: (p: string) => !!(ALL as Record<string, boolean>)[p], known: true };
const META: DocTypeMeta = {
  name: "Memo", autoname: "hash", title_field: "title", permissions: [],
  fields: [
    { fieldname: "title", fieldtype: "Data", label: "Title" },
    { fieldname: "city", fieldtype: "Data", label: "City" },
  ],
};
const D1: FrappeDoc = { doctype: "Memo", name: "M1", docstatus: 0, modified: "2026-11-01 10:00:00", title: "Budget", city: "Cairo" };

function wrap(node: React.ReactNode, lang: "en" | "ar" = "en") {
  return (
    <ThemeProvider defaultLanguage={lang} storageKeys={null}>
      <QueryClientProvider client={new QueryClient()}>
        <FrappeProvider client={createFrappeClient({ transport: async () => ({ message: [] }) })}>{node}</FrappeProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}
function view(doc: FrappeDoc, props: Partial<FrappeFormViewProps> = {}, meta: DocTypeMeta = META, lang: "en" | "ar" = "en") {
  return wrap(
    <FrappeFormView guardUnload={false} permissions={rights} bundle={{ doctype: meta.name, meta, children: {} }} doc={doc}
      onSave={async (d) => ({ ...d, __unsaved: undefined })} {...props} />,
    lang,
  );
}
/** The outerHTML a frozen former copy draws (rendered by the same React DOM, so attribute / style serialisation match). */
function frozen(node: React.ReactNode, lang: "en" | "ar" = "en"): string {
  const r = render(<ThemeProvider defaultLanguage={lang} storageKeys={null}><div data-frozen="">{node}</div></ThemeProvider>);
  const out = (r.container.querySelector("[data-frozen]") as HTMLElement).innerHTML;
  r.unmount();
  return out;
}
const T = ({ k }: { k: "recNotSaved" | "formNotSaved" }) => { const { t } = useLocale(); return <>{t(k)}</>; };

describe("FINAL.form — Not saved badge x3", () => {
  it("FINAL.form.notsaved.1 the standalone form's toolbar Not Saved (desktop): the same chip as before — Badge warning painted with Desk's orange", () => {
    for (const lang of ["en", "ar"] as const) {
      render(view({ ...D1, __unsaved: 1 }, {}, META, lang));
      const chip = document.querySelector("[data-form-indicator]") as HTMLElement;
      // frozen: FrappeFormView.tsx:1274 @1c8364e (indicator Badge for the built-in notSaved: tone warning, colour orange)
      expect(chip.outerHTML).toBe(frozen(<Badge variant="warning" style={statusColorStyles("orange")!.pill} data-color="orange" data-form-indicator><T k="recNotSaved" /></Badge>, lang));
      cleanup();
    }
  });

  it("FINAL.form.notsaved.2 the section heading's Not Saved (sectionEdit): the same compact chip as before", () => {
    render(view(D1, { sectionEdit: true, editScope: "section" }));
    fireEvent.click(document.querySelector("[data-section-edit]") as HTMLElement);
    const city = screen.getByRole("textbox", { name: "City" });
    fireEvent.change(city, { target: { value: "Giza" } }); fireEvent.blur(city);
    const chip = document.querySelector("[data-section-not-saved]") as HTMLElement;
    const key = chip.getAttribute("data-section-not-saved")!;
    // frozen: FrappeFormView.tsx:1090 → FrappeNotSavedBadge size="sm" @1c8364e
    expect(chip.outerHTML).toBe(frozen(<Badge variant="warning" className="h-5 px-1.5 text-[10px]" data-section-not-saved={key}><T k="formNotSaved" /></Badge>));
  });

  it("FINAL.form.notsaved.3 the record header's Not Saved (FrappeRecordPage phone) and FrappeNewFamilyRecord's: the plain warning Badge, as before", async () => {
    const { FrappeNotSavedBadge } = await import("../src/frappe/record/FrappeStatusIndicator");
    for (const lang of ["en", "ar"] as const) {
      // FrappeRecordPage.tsx:430 @1c8364e
      expect(frozen(<FrappeNotSavedBadge data-form-indicator="" data-not-saved="" />, lang))
        .toBe(frozen(<Badge variant="warning" data-form-indicator="" data-not-saved=""><T k="formNotSaved" /></Badge>, lang));
      // FrappeNewFamilyRecord.tsx:265 → RecordHeaderCard status { label: formNotSaved, variant: "warning" } (RecordHeaderCard.tsx:141)
      expect(frozen(<FrappeNotSavedBadge />, lang)).toBe(frozen(<Badge variant="warning"><T k="formNotSaved" /></Badge>, lang));
    }
  });

  it("FINAL.form.notsaved.4 the core edit session's RecordNotSavedPill: the same StatusBadge pill as before", async () => {
    const { RecordEditSession, RecordNotSavedPill, useRecordEditSession } = await import("../src/record/RecordEditSession");
    const { StatusBadge } = await import("../src/record/StatusBadge");
    const Dirty = () => { const s = useRecordEditSession(); React.useEffect(() => { s?.setDirty(true); }, []); return null; }; // eslint-disable-line react-hooks/exhaustive-deps
    for (const label of [undefined, "Pending"]) {
      const r = render(<ThemeProvider defaultLanguage="en" storageKeys={null}><RecordEditSession><Dirty /><div data-pill=""><RecordNotSavedPill label={label} /></div></RecordEditSession></ThemeProvider>);
      const got = (r.container.querySelector("[data-pill]") as HTMLElement).innerHTML;
      r.unmount();
      // frozen: RecordEditSession.tsx:265 @1c8364e
      expect(got).toBe(frozen(<StatusBadge tone="warning" label={label ?? "Not saved"} />));
    }
  });
});

describe("FINAL.form — Status indicator in FrappeFormView", () => {
  const SUB: DocTypeMeta = { ...META, name: "Order", is_submittable: 1 };
  const cases: Array<[string, FrappeDoc, string, string]> = [
    // [case, doc, former words (Badge text), former Desk colour (data-color)]
    ["Draft", { ...D1, doctype: "Order", docstatus: 0 }, "Draft", "red"],
    ["Submitted", { ...D1, doctype: "Order", docstatus: 1 }, "Submitted", "blue"],
    ["Cancelled", { ...D1, doctype: "Order", docstatus: 2 }, "Cancelled", "red"],
  ];
  it("FINAL.form.status.1 the standalone form's state chip IS the record header's FrappeStatusIndicator (same words and Desk colour as the former Badge)", async () => {
    const { FrappeStatusIndicator } = await import("../src/frappe/record/FrappeStatusIndicator");
    for (const [, doc, words, colour] of cases) {
      render(view(doc, {}, SUB));
      const chip = document.querySelector("[data-form-indicator]") as HTMLElement;
      expect(chip.textContent).toBe(words);
      const header = render(wrap(<div data-h=""><FrappeStatusIndicator doc={doc} bundle={{ doctype: "Order", meta: SUB, children: {} }} workflow={null} data-form-indicator="true" /></div>));
      expect(chip.outerHTML).toBe((header.container.querySelector("[data-h]") as HTMLElement).innerHTML);
      // the former Badge's Desk colour → the same themed palette colour on the pill
      const { resolveStatusColor } = await import("../src/primitives/status-dot");
      expect(chip.getAttribute("data-color")).toBe(resolveStatusColor(colour));
      cleanup();
    }
  });
  it("FINAL.form.status.2 a new / edited document still says Not Saved with the badge chip painted orange (never the state pill)", () => {
    render(view({ ...D1, doctype: "Order", __unsaved: 1 }, {}, SUB));
    const chip = document.querySelector("[data-form-indicator]") as HTMLElement;
    expect(chip.textContent).toBe("Not Saved");
    expect(chip.getAttribute("data-color")).toBe("orange");
    expect(chip.hasAttribute("data-tone")).toBe(false);
  });
});

describe("FINAL.form — Tabs: record tab bar vs FrappeFormView tab bar", () => {
  const TABS: DocTypeMeta = {
    ...META, name: "Tabbed",
    fields: [{ fieldname: "title", fieldtype: "Data", label: "Title" }, { fieldname: "t2", fieldtype: "Tab Break", label: "More" }, { fieldname: "city", fieldtype: "Data", label: "City" }],
  };
  const norm = (h: string) => h.replace(/(id|aria-controls|aria-labelledby)="[^"]*"/g, '$1=""');
  it("FINAL.form.tabs.1 the standalone form's tab bar (tabBar default) is RecordTabs overflow=\"content\" with the former DOM", async () => {
    const { Tabs, TabsList, TabsTrigger } = await import("../src/primitives/tabs");
    const { RecordTabs } = await import("../src/record/RecordPage");
    render(view({ ...D1, doctype: "Tabbed" }, {}, TABS));
    const got = norm((document.querySelector("[role=tablist]") as HTMLElement).outerHTML);
    // frozen: FrappeFormView.tsx:1391-1396 @1c8364e
    const old = norm(frozen(<Tabs value="__details"><TabsList className="max-w-full overflow-x-auto" data-tab-bar="default"><TabsTrigger value="__details">Details</TabsTrigger><TabsTrigger value="t2">More</TabsTrigger></TabsList></Tabs>));
    expect(old).toContain(got.slice(0, 40));
    expect(got).toBe(norm((new DOMParser().parseFromString(old, "text/html").querySelector("[role=tablist]") as HTMLElement).outerHTML));
    // and RecordTabs content mode draws exactly that
    const rt = norm(frozen(<RecordTabs value="__details" onValueChange={() => {}} overflow="content" listProps={{ "data-tab-bar": "default" }} tabs={[{ value: "__details", label: "Details" }, { value: "t2", label: "More" }]} />));
    expect(rt).toBe(old);
  });
});

describe("FINAL.form — isNewName x5 (the last two inline copies)", () => {
  it("FINAL.form.isnew.1 FrappeTypeForm's and FrappeAttachField's inline new-… checks give the same answers as the one isNewName", async () => {
    const { isNewName } = await import("../src/frappe/record/data");
    for (const name of [undefined, "new-ticket-1", "new-", "Refund Request", "renew-1", "TKT-0001"]) {
      // frozen: FrappeTypeForm.tsx:87 @1c8364e
      expect(!isNewName(name) ? name : undefined).toBe(name && !name.startsWith("new-") ? name : undefined);
    }
    for (const docname of ["new-ticket-1", "TKT-0001", "renew-1"]) {
      // frozen: FrappeAttachField.tsx:111 @1c8364e (a target always has a docname)
      expect(!isNewName(docname)).toBe(!docname.startsWith("new-"));
    }
  });
});
