/** 0.11.0-rc.3 round 2 — Breadcrumbs (E-04), the real Currency record in formatting and in the Currency input (E-06,
 *  A-01 FT-20). jsdom; SIMULATED backend where a form is rendered. */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { Breadcrumbs, ThemeProvider } from "../src";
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
