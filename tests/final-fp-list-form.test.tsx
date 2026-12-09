/**
 * 0.12.0 final consolidation — feature-preservation stream (FP). Behaviour tests through the public entries for rows that
 * were preserved-unverified in the record.5 ledger:
 *   LV-128 totals row shown by default (totals.defaultShown) · FV-084 host-driven tabs (activeTab / hideTabBar /
 *   onTabsChange) · FV-085 tabBar="record" · CL-r3-03 a Select's read value reads through the translation ·
 *   RP-135 routing trees (SayrTypeFinder: Question / Outcome / other registry) on the SIMULATOR.
 */
import * as React from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ListView, ThemeProvider, type ColumnDef } from "../src";
import { createFrappeClient, FrappeField, FrappeFormView, FrappeProvider, type DocTypeMeta, type FrappeDoc, type FrappeDocField } from "../src/frappe";
import { createFixtureTransport } from "../src/frappe/testing";
import { SayrTypeFinder, WALK_TREE_METHOD, type TreeStep } from "../src/sayr";
import { allRights, bundleOf, harness, polyfills } from "./helpers/form-harness";

beforeAll(polyfills);
afterEach(() => { cleanup(); vi.restoreAllMocks(); window.localStorage.clear(); });

type Row = { id: string; item: string; qty: number };
const ROWS: Row[] = [{ id: "1", item: "Cable", qty: 2 }, { id: "2", item: "Plug", qty: 5 }];
const COLS: ColumnDef<Row>[] = [
  { key: "item", label: "Item", field: "item" },
  { key: "qty", label: "Qty", field: "qty", fieldtype: "Int", align: "end" } as ColumnDef<Row>,
];
const wrap = (node: React.ReactNode, lang: "en" | "ar" = "en") =>
  render(<ThemeProvider defaultTheme="light" defaultLanguage={lang} storageKeys={null}>{node}</ThemeProvider>);

describe("FP.LV-128 totals row shown by default (totals.defaultShown → totalsDefaultShown)", () => {
  it("FP.LV-128.default `totals` alone: the totals row is shown, summing every row", () => {
    wrap(<ListView<Row> rows={ROWS} columns={COLS} rowKey={(r) => r.id} storage={null} totals />);
    const foot = document.querySelector("tfoot[data-totals-row]")!;
    expect(foot).toBeTruthy();
    expect(foot.querySelector('[data-total-for="qty"]')!.textContent).toBe("7");
  });
  it("FP.LV-128.off `totals={{ defaultShown: false }}`: hidden at first, the column manager's 'Show totals row' switch (unchecked) brings it back", async () => {
    wrap(<ListView<Row> rows={ROWS} columns={COLS} rowKey={(r) => r.id} storage={null} totals={{ defaultShown: false, label: "Sum" }} />);
    expect(document.querySelector("tfoot")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Columns/ }));
    const sw = await screen.findByRole("checkbox", { name: "Show totals row" });
    expect(sw.getAttribute("aria-checked") ?? String((sw as HTMLInputElement).checked)).toBe("false");
    fireEvent.click(sw);
    const foot = document.querySelector("tfoot[data-totals-row]")!;
    expect(foot).toBeTruthy();
    expect(within(foot as HTMLElement).getByRole("rowheader").textContent).toBe("Sum");
  });
});

const TABBED: DocTypeMeta = {
  name: "Ticket", autoname: "hash",
  fields: [
    { fieldname: "subject", fieldtype: "Data", label: "Subject" },
    { fieldname: "tab_more", fieldtype: "Tab Break", label: "More" },
    { fieldname: "notes", fieldtype: "Data", label: "Notes" },
    { fieldname: "tab_last", fieldtype: "Tab Break", label: "Last" },
    { fieldname: "closing", fieldtype: "Data", label: "Closing note" },
  ],
  permissions: [{ role: "System Manager", permlevel: 0, read: 1, write: 1, create: 1 }],
};
const tdoc = (): FrappeDoc => ({ doctype: "Ticket", name: "T-1", subject: "S", notes: "N", closing: "C", docstatus: 0, modified: "2026-11-01 10:00:00" } as FrappeDoc);
const form = (p: Partial<React.ComponentProps<typeof FrappeFormView>> = {}) => (
  <FrappeFormView guardUnload={false} permissions={allRights} bundle={bundleOf(TABBED)} doc={tdoc()} onSave={async (d) => ({ doc: d } as never)} {...p} />
);
const fieldsShown = () => Array.from(document.querySelectorAll("[data-form-fields] label")).map((l) => l.textContent?.replace("*", "").trim());

describe("FP.FV-084 host-driven tabs (activeTab / hideTabBar / onTabsChange)", () => {
  it("FP.FV-084 onTabsChange lists the tabs (key + label); activeTab shows that tab's fields; hideTabBar removes the bar; the host can step through", async () => {
    const tabs = vi.fn();
    const h = harness(form({ onTabsChange: tabs, hideTabBar: true }), { meta: { Ticket: [TABBED] } });
    await waitFor(() => expect(tabs).toHaveBeenCalled());
    const listed = tabs.mock.calls.at(-1)![0] as { key: string; label: string }[];
    expect(listed.map((t) => t.label)).toEqual(["Details", "More", "Last"]);
    expect(screen.queryByRole("tablist")).toBeNull();
    expect(fieldsShown()).toContain("Subject");
    h.rerender(form({ onTabsChange: tabs, hideTabBar: true, activeTab: listed[2].key }));
    await waitFor(() => expect(fieldsShown()).toContain("Closing note"));
    expect(fieldsShown()).not.toContain("Subject");
    h.rerender(form({ onTabsChange: tabs, hideTabBar: true, activeTab: listed[1].key }));
    await waitFor(() => expect(fieldsShown()).toEqual(["Notes"]));
  });
});

describe("FP.FV-085 tabBar=\"record\" (equal-width tab bar)", () => {
  it("FP.FV-085 the record tab bar: one tablist marked record, tabs share the width (flex-1), a click shows that tab's fields; default bar stays the scrolling one", async () => {
    harness(form({ tabBar: "record" }), { meta: { Ticket: [TABBED] } });
    const bar = await waitFor(() => { const b = document.querySelector('[role=tablist][data-tab-bar="record"]'); if (!b) throw new Error("no record bar"); return b as HTMLElement; });
    const tabs = within(bar).getAllByRole("tab");
    expect(tabs.map((t) => t.textContent)).toEqual(["Details", "More", "Last"]);
    for (const t of tabs) expect(t.className).toMatch(/\bflex-1\b/);
    expect(bar.className).toMatch(/\bw-full\b/);
    fireEvent.mouseDown(tabs[1], { button: 0 });
    fireEvent.click(tabs[1]);
    await waitFor(() => expect(fieldsShown()).toEqual(["Notes"]));
    cleanup();
    harness(form(), { meta: { Ticket: [TABBED] } });
    const def = await waitFor(() => { const b = document.querySelector('[role=tablist][data-tab-bar="default"]'); if (!b) throw new Error("no default bar"); return b as HTMLElement; });
    expect(def.className).toMatch(/overflow-x-auto/);
  });
});

describe("FP.CL-r3-03 a Select's read value reads through the translation (__())", () => {
  it("FP.CL-r3-03 read: the stored 'Open' reads 'مفتوح' (the site's translation), as the dropdown's option does; the stored value is not changed", () => {
    const client = createFrappeClient({ transport: createFixtureTransport({ meta: {}, docs: {} }) });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const onChange = vi.fn();
    const df = { fieldname: "status", fieldtype: "Select", label: "Status", options: "Open\nClosed" } as FrappeDocField;
    const ui = (status: "Read" | "Write") => (
      <ThemeProvider defaultTheme="light" defaultLanguage="ar" storageKeys={null}>
        <QueryClientProvider client={qc}>
          <FrappeProvider client={client} session={{ user: "Administrator" }} translations={{ Open: "مفتوح", Status: "الحالة" }}>
            <FrappeField df={df} value="Open" onChange={onChange} status={status} />
          </FrappeProvider>
        </QueryClientProvider>
      </ThemeProvider>
    );
    const { rerender } = render(ui("Read"));
    expect(document.body.textContent).toContain("مفتوح");
    expect(document.body.textContent).not.toMatch(/\bOpen\b/);
    rerender(ui("Write"));
    const trigger = screen.getByRole("combobox");
    expect(trigger.textContent).toContain("مفتوح");
    expect(onChange).not.toHaveBeenCalled();
  });
});

describe("FP.RP-135 routing trees (SayrTypeFinder: Question / Outcome nodes) on the simulator", () => {
  const TYPES = [
    { name: "Repair", label: { en: "Repair", ar: "إصلاح" }, doctype: "Repair Case", wizard: false, row: {} },
    { name: "Refund", label: "Refund", doctype: "Refund Case", wizard: false, row: {} },
  ];
  function mount(walk: (answers: string[]) => TreeStep, onChoose = vi.fn()) {
    const sent: { tree: unknown; answers: string[] }[] = [];
    const t = createFixtureTransport({ meta: {}, docs: {} }, { handlers: { [WALK_TREE_METHOD]: (args) => {
      const answers = JSON.parse(String(args.answers)) as string[];
      sent.push({ tree: args.tree, answers });
      return { message: walk(answers) };
    } } });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}>
        <QueryClientProvider client={qc}>
          <FrappeProvider client={createFrappeClient({ transport: t })} session={{ user: "Administrator" }}>
            <SayrTypeFinder tree="Case Router" registry="Case Type" types={TYPES as never} onChoose={onChoose} />
          </FrappeProvider>
        </QueryClientProvider>
      </ThemeProvider>,
    );
    return { sent, onChoose };
  }
  const walk = (answers: string[]): TreeStep => {
    if (!answers.length) return { kind: "question", question_en: "Is the device broken?", options: [{ option_id: "yes", label_en: "Yes" }, { option_id: "no", label_en: "No" }] };
    if (answers[0] === "yes") return { kind: "outcome", registry_doctype: "Case Type", type: "Repair" };
    if (answers[0] === "no") return { kind: "question", question_en: "Do you want money back?", options: [{ option_id: "m", label_en: "Money" }, { option_id: "x", label_en: "Other" }] };
    return { kind: "error", code: "x", message: "No route" };
  };

  it("FP.RP-135.walk each answer re-walks the tree with the answers so far; an outcome offered here → Use this type picks it", async () => {
    const { sent, onChoose } = mount(walk);
    fireEvent.click(screen.getByRole("button", { name: /Not sure/ }));
    await screen.findByText("Is the device broken?");
    expect(sent.at(-1)).toEqual({ tree: "Case Router", answers: [] });
    fireEvent.click(screen.getByRole("button", { name: "No" }));
    await screen.findByText("Do you want money back?");
    expect(sent.at(-1)!.answers).toEqual(["no"]);
    // Back undoes the last answer (re-walks with fewer answers)
    fireEvent.click(screen.getByRole("button", { name: /Back/ }));
    await screen.findByText("Is the device broken?");
    expect(sent.at(-1)!.answers).toEqual([]);
    fireEvent.click(screen.getByRole("button", { name: "Yes" }));
    const use = await screen.findByRole("button", { name: /Use this type/ });
    expect(document.body.textContent).toContain("Repair");
    fireEvent.click(use);
    expect(onChoose).toHaveBeenCalledWith("Repair");
  });

  it("FP.RP-135.foreign an outcome in another registry (or a type not offered) only warns: nothing is chosen; a server stop is said (role=alert)", async () => {
    const { onChoose } = mount((a) => (a.length ? { kind: "outcome", registry_doctype: "Other Registry", type: "Repair" } : walk(a)));
    fireEvent.click(screen.getByRole("button", { name: /Not sure/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Yes" }));
    await waitFor(() => expect(document.querySelector("[data-type-finder-warning]")).toBeTruthy());
    expect(screen.queryByRole("button", { name: /Use this type/ })).toBeNull();
    expect(onChoose).not.toHaveBeenCalled();
    cleanup();
    mount(() => ({ kind: "error", code: "no_tree", message: "No active tree" }));
    fireEvent.click(screen.getByRole("button", { name: /Not sure/ }));
    await waitFor(() => expect(screen.getByRole("alert").textContent).toBe("No active tree"));
    await act(async () => {});
  });
});

describe("FP.FV-146 FrappeFormView custom header / toolbarStart / pageTabBar / pageTabPanel", () => {
  it("FP.FV-146 header (a function gets the doc) replaces the title; toolbarStart sits in the toolbar; pageTabBar shows above the form; pageTabPanel replaces the fields while set and the form keeps its edit", async () => {
    const header = vi.fn((ctx: { doc: FrappeDoc }) => <div data-custom-header="">Custom {String(ctx.doc.name)}</div>);
    const p = (panel?: React.ReactNode) => form({ header: header as never, toolbarStart: <button type="button" data-tb-start="">Back</button>, pageTabBar: <nav data-page-tabs="">About | History</nav>, pageTabPanel: panel });
    const h = harness(p(), { meta: { Ticket: [TABBED] } });
    await waitFor(() => expect(document.querySelector("[data-custom-header]")?.textContent).toBe("Custom T-1"));
    expect(document.querySelector("[data-tb-start]")).toBeTruthy();
    expect(document.querySelector("[data-page-tabs]")).toBeTruthy();
    const subject = await screen.findByRole("textbox", { name: "Subject" });
    fireEvent.focus(subject);
    fireEvent.change(subject, { target: { value: "Edited" } });
    fireEvent.blur(subject);
    h.rerender(p(<p data-history="">History panel</p>));
    await waitFor(() => expect(document.querySelector("[data-page-tab-panel] [data-history]")).toBeTruthy());
    expect(document.querySelector("[data-form-fields]")).toBeNull();
    h.rerender(p());
    await waitFor(() => expect((screen.getByRole("textbox", { name: "Subject" }) as HTMLInputElement).value).toBe("Edited"));
  });
});
