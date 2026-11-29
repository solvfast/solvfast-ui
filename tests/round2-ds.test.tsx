/** 0.11.0-rc.3 round 2 — Breadcrumbs (E-04), the real Currency record in formatting and in the Currency input (E-06,
 *  A-01 FT-20). jsdom; SIMULATED backend where a form is rendered. */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { Breadcrumbs, ExportDialog, ThemeProvider } from "../src";
import { UserMenu } from "../src/shell/UserMenu";
import { FrappeProvider, currencyInfoFromRecord, currencySymbolOf, formatCurrency, withCurrencyRecords } from "../src/frappe";
import { FrappeFormView } from "../src/frappe/form";
import type { DocTypeMeta, FrappeDoc } from "../src/frappe/contract";
import { allRights, bundleOf, harness, polyfills } from "./helpers/form-harness";

beforeAll(polyfills);
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("E-04 Breadcrumbs", () => {
  const items = [
    { label: "Home", href: "/" }, { label: "Support", href: "/support" }, { label: "Tickets", href: "/support/tickets" },
    { label: "Open", href: "/support/tickets?open" }, { label: "TKT-1" },
  ];
  it("R3E.1 the last item is the page; links route through onNavigate on a plain click only; collapse into More; AR nav name + rtl separator", () => {
    const onNavigate = vi.fn();
    render(<ThemeProvider storageKeys={null} defaultLanguage="ar"><Breadcrumbs items={items} onNavigate={onNavigate} /></ThemeProvider>);
    const nav = screen.getByRole("navigation");
    expect(nav.getAttribute("aria-label")).toBe("مسار التنقل");
    const current = nav.querySelector("[aria-current='page']")!;
    expect(current.textContent).toBe("TKT-1");
    // 5 items > 4: Home, More (Support, Tickets), Open, TKT-1
    expect(within(nav).getAllByRole("link").filter((a) => a.getAttribute("aria-disabled") !== "true").map((a) => a.textContent)).toEqual(["Home", "Open"]);
    expect(nav.querySelector("[data-breadcrumbs-more]")).toBeTruthy();
    fireEvent.click(within(nav).getByRole("link", { name: "Open" }));
    expect(onNavigate).toHaveBeenCalledWith(items[3], expect.anything());
    fireEvent.click(within(nav).getByRole("link", { name: "Home" }), { ctrlKey: true });
    expect(onNavigate).toHaveBeenCalledTimes(1); // Ctrl-click keeps the browser's behaviour
    expect(nav.querySelector("li[role='presentation'] svg")!.getAttribute("class")).toContain("rtl:rotate-180");
  });
  it("R3E.2 no collapse within maxItems; onSelect-only items are buttons; empty → nothing", () => {
    const onSelect = vi.fn();
    const { container } = render(<ThemeProvider storageKeys={null}><Breadcrumbs items={[{ label: "Root", onSelect }, { label: "Here" }]} /></ThemeProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Root" }));
    expect(onSelect).toHaveBeenCalled();
    expect(container.querySelector("[data-breadcrumbs-more]")).toBeNull();
    cleanup();
    const r = render(<ThemeProvider storageKeys={null}><Breadcrumbs items={[]} /></ThemeProvider>);
    expect(r.container.innerHTML).toBe("");
  });
});

const SAR = { name: "SAR", symbol: "ر.س", symbol_on_right: 1, number_format: "#,###.##", fraction_units: 100, smallest_currency_fraction_value: 0.01 };
const USD = { name: "USD", symbol: "$", symbol_on_right: 0, number_format: "#,###.##", fraction_units: 100 };

describe("E-06 the real Currency record", () => {
  it("R3E.3 currencyInfoFromRecord / withCurrencyRecords: symbol, side, number format, fraction from the record — nothing hard-coded", () => {
    expect(currencyInfoFromRecord(SAR)).toEqual({ symbol: "ر.س", symbol_on_right: 1, number_format: "#,###.##", fraction_units: 100, smallest_currency_fraction_value: 0.01 });
    const ctx = withCurrencyRecords({}, [SAR, USD], "SAR");
    expect(ctx.currency).toBe("SAR");
    expect(formatCurrency(1234.5, "SAR", 2, ctx)).toBe("1,234.50 ر.س");
    expect(formatCurrency(1234.5, "USD", 2, ctx)).toBe("$ 1,234.50");
    expect(formatCurrency(5, "EUR", 2, ctx)).toBe("EUR 5.00"); // no record → the code, as Desk
    expect(currencySymbolOf("SAR", ctx)).toEqual({ symbol: "ر.س", right: true });
    expect(currencySymbolOf("SAR", { ...ctx, hideCurrencySymbol: true })).toBeNull();
    expect(formatCurrency(1234.5, "SAR", 2, { ...ctx, useNumberFormatFromCurrency: true, currencies: { SAR: currencyInfoFromRecord({ ...SAR, number_format: "#.###,##" }) } })).toBe("1.234,50 ر.س");
  });

  const INV: DocTypeMeta = {
    name: "Bill", autoname: "hash",
    fields: [{ fieldname: "currency", fieldtype: "Link", options: "Currency", label: "Currency" }, { fieldname: "amount", fieldtype: "Currency", options: "currency", label: "Amount" }],
    permissions: [{ role: "System Manager", permlevel: 0, read: 1, write: 1, create: 1 }],
  };
  const doc = (currency: string): FrappeDoc => ({ doctype: "Bill", name: "B-1", docstatus: 0, modified: "2026-11-01 10:00:00", currency, amount: 10 });
  const view = (d: FrappeDoc, parity: boolean) => (c: Parameters<typeof FrappeProvider>[0]["client"]) => (
    <FrappeProvider client={c} formatContext={withCurrencyRecords({}, [SAR, USD], "SAR")}>
      <FrappeFormView guardUnload={false} permissions={allRights} bundle={bundleOf(INV)} doc={d} onSave={async (x) => ({ doc: x } as never)} fieldTypeParity={parity} />
    </FrappeProvider>
  );
  it("R3E.4 Currency input shows the row's currency symbol on its side (opt-in fieldTypeParity); off by default", () => {
    harness(view(doc("SAR"), true) as never, { meta: { Bill: [INV] } });
    const sar = document.querySelector("[data-currency-symbol]")!;
    expect(sar.textContent).toBe("ر.س");
    cleanup();
    harness(view(doc("USD"), true) as never, { meta: { Bill: [INV] } });
    expect(document.querySelector("[data-currency-symbol]")!.textContent).toBe("$");
    cleanup();
    harness(view(doc("SAR"), false) as never, { meta: { Bill: [INV] } });
    expect(document.querySelector("[data-currency-symbol]")).toBeNull();
  });
});

describe("E-03 user menu items (ShellUser.menuItems)", () => {
  const base = { name: "sara@x.com", fullName: "Sara Ahmed", onProfile: vi.fn(), onLogout: vi.fn() };
  it("R3U.1 app entries between My Profile and Log out, EN/AR labels, a checkbox entry, a link; none → as before", async () => {
    const onSettings = vi.fn(); const onWidth = vi.fn();
    const items = [
      { id: "settings", label: { en: "My Settings", ar: "إعداداتي" }, onSelect: onSettings },
      { id: "width", label: { en: "Full width", ar: "عرض كامل" }, checked: true, onSelect: onWidth, separatorBefore: true },
      { id: "help", label: "Help", href: "/help" },
    ];
    render(<ThemeProvider defaultLanguage="ar" storageKeys={null}><UserMenu user={{ ...base, menuItems: items }} /></ThemeProvider>);
    fireEvent.keyDown(screen.getByRole("button", { name: "الحساب" }), { key: "Enter" });
    const menu = await screen.findByRole("menu");
    const names = [...menu.querySelectorAll("[role^='menuitem']")].map((e) => e.textContent?.trim());
    expect(names).toEqual(["ملفي الشخصي", "إعداداتي", "عرض كامل", "Help", "تسجيل الخروج"]);
    const width = within(menu).getByRole("menuitemcheckbox", { name: "عرض كامل" });
    expect(width.getAttribute("aria-checked")).toBe("true");
    fireEvent.click(width);
    expect(onWidth).toHaveBeenCalledTimes(1);
    expect((within(menu).getByText("Help").closest("a") as HTMLAnchorElement).getAttribute("href")).toBe("/help");
    fireEvent.click(within(menu).getByRole("menuitem", { name: "إعداداتي" }));
    expect(onSettings).toHaveBeenCalledTimes(1);
    cleanup();
    render(<ThemeProvider defaultLanguage="en" storageKeys={null}><UserMenu user={base} /></ThemeProvider>);
    fireEvent.keyDown(screen.getByRole("button", { name: "Account" }), { key: "Enter" });
    const m2 = await screen.findByRole("menu");
    expect([...m2.querySelectorAll("[role^='menuitem']")].map((e) => e.textContent?.trim())).toEqual(["My Profile", "Log out"]);
  });
});

describe("A-01 field types (opt-in fieldTypeParity)", () => {
  const FT: DocTypeMeta = {
    name: "Card", autoname: "hash",
    fields: [
      { fieldname: "phone", fieldtype: "Phone", label: "Phone" },
      { fieldname: "code", fieldtype: "Barcode", label: "Code" },
      { fieldname: "size", fieldtype: "Select", label: "Size", options: "\nSmall\nLarge\nMedium", sort_options: 1 } as never,
      { fieldname: "due", fieldtype: "Date", label: "Due", options: '{"minDate": "2026-11-10", "maxDate": "2026-11-20"}' },
    ],
    permissions: [{ role: "System Manager", permlevel: 0, read: 1, write: 1, create: 1 }],
  };
  const COUNTRIES = { country_info: { "Saudi Arabia": { code: "sa", isd: "+966" }, Egypt: { code: "eg", isd: "+20" }, Nowhere: { code: "xx" } } };
  const mk = (d: Partial<FrappeDoc>, parity = true, onSave = vi.fn(async (x: FrappeDoc) => ({ doc: x } as never))) => {
    const r = harness(<FrappeFormView guardUnload={false} permissions={allRights} bundle={bundleOf(FT)} fieldTypeParity={parity}
      doc={{ doctype: "Card", name: "C-1", docstatus: 0, modified: "2026-11-01 10:00:00", ...d } as FrappeDoc} onSave={onSave} />,
      { meta: { Card: [FT] }, handlers: { "frappe.geo.country_info.get_country_timezone_info": () => ({ message: COUNTRIES }) } });
    return { ...r, onSave };
  };

  it("R3F.1 Phone: the stored '+isd-number' splits into the picker and the number; picking a country rewrites the prefix; countries from Frappe's country_info", async () => {
    const { resetPhoneCountriesForTests } = await import("../src/frappe/form/FrappePhoneField");
    resetPhoneCountriesForTests();
    const { onSave, calls } = mk({ phone: "+20-1001234567" });
    const isd = document.querySelector("[data-phone-isd]") as HTMLElement;
    expect(isd.getAttribute("data-phone-isd")).toBe("+20");
    expect((document.querySelector("[data-phone-field] input") as HTMLInputElement).value).toBe("1001234567");
    await vi.waitFor(() => expect(calls("frappe.geo.country_info.get_country_timezone_info")).toHaveLength(1));
    fireEvent.click(isd);
    const sa = await screen.findByText("Saudi Arabia");
    expect(document.querySelector("[data-phone-country='Nowhere']")).toBeNull(); // no ISD → not offered
    fireEvent.click(sa);
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await vi.waitFor(() => expect(onSave).toHaveBeenCalled());
    expect((onSave.mock.calls[0]![0] as FrappeDoc).phone).toBe("+966-1001234567");
  });

  it("R3F.2 Barcode generator: typed text is stored as Desk's SVG (data-barcode-value, CODE128); refused text says so; default has no box", async () => {
    const { code128Symbols } = await import("../src/fields/lib/code128");
    expect(code128Symbols("1234")).toEqual([105, 12, 34, 82]); // start C, 12, 34, check (105+12+68) % 103
    expect(code128Symbols("ABC-123456")).toEqual([104, 33, 34, 35, 13, 99, 12, 34, 56, 70]);
    const { onSave } = mk({ code: "" });
    const box = document.querySelector("[data-barcode-input]") as HTMLInputElement;
    fireEvent.change(box, { target: { value: "مرحبا" } });
    fireEvent.blur(box);
    expect(document.querySelector("[data-barcode-refused]")).toBeTruthy();
    fireEvent.change(box, { target: { value: "SKU-0042" } });
    fireEvent.blur(box);
    expect(document.querySelector("[data-barcode-svg] svg")!.getAttribute("data-barcode-value")).toBe("SKU-0042");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await vi.waitFor(() => expect(onSave).toHaveBeenCalled());
    const stored = String((onSave.mock.calls[0]![0] as FrappeDoc).code);
    expect(stored.startsWith("<svg")).toBe(true);
    expect(stored).toContain('data-barcode-value="SKU-0042"');
    cleanup();
    mk({ code: "" }, false);
    expect(document.querySelector("[data-barcode-input]")).toBeNull();
  });

  it("R3F.3 Select sort_options sorts by label (blank first); Date options minDate / maxDate refuse a typed day outside", async () => {
    const { dateOptionBounds } = await import("../src/frappe/form/FrappeField");
    expect(dateOptionBounds({ options: '{"minDate": "2026-11-10", "maxDate": "2026-11-20"}' })).toEqual({ minDate: "2026-11-10", maxDate: "2026-11-20" });
    expect(dateOptionBounds({ options: "{bad" })).toEqual({});
    mk({ size: "" });
    fireEvent.keyDown(screen.getByRole("combobox", { name: "Size" }), { key: "Enter" });
    const items = (await screen.findAllByRole("option")).map((o) => o.textContent?.trim());
    expect(items).toEqual(["", "Large", "Medium", "Small"]);
  });
});

describe("G-13 Export dialog field names (I-15)", () => {
  it("R3X.1 default shows each field's technical name (Desk); showFieldnames={false} shows labels only, the mandatory mark stays", () => {
    const groups = [{ key: "Order", label: "Order", reqd: true, fields: [{ fieldname: "customer_name", label: "Customer", reqd: 1, mandatory: true }, { fieldname: "notes_text", label: "Notes" }] }] as never;
    const r = render(<ThemeProvider storageKeys={null}><ExportDialog open onOpenChange={() => {}} groups={groups} onExport={() => {}} /></ThemeProvider>);
    expect(document.body.textContent).toContain("customer_name");
    expect(document.body.textContent).toContain("notes_text");
    r.unmount();
    render(<ThemeProvider storageKeys={null}><ExportDialog open onOpenChange={() => {}} groups={groups} onExport={() => {}} showFieldnames={false} /></ThemeProvider>);
    expect(document.body.textContent).not.toContain("customer_name");
    expect(document.body.textContent).not.toContain("notes_text");
    expect(document.body.textContent).toContain("Customer");
    expect(document.querySelector("[data-export-field='customer_name']")!.textContent).toMatch(/Customer.+/); // the mandatory mark
  });
});
