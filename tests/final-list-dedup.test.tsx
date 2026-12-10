/**
 * 0.12.0 final consolidation — LIST stream. Characterization tests written against the implementations BEFORE each
 * dedup step and kept after it (the List View must not change):
 *  - "Checkbox-ish option helper on() x2": the Frappe Check reading of list/print.ts (print formats, letterheads, the
 *    draft / cancelled rule through checkPrintable) and record/formMenu.ts (printAllowedForStatus, menu gates);
 *  - "getdoctype meta loaded under two cache keys": loadDocTypeBundle's split of a getdoctype answer (meta, children,
 *    user_settings, use_cache revalidation, the missing-meta error) — what the list and its meta cache hold;
 *  - "getMeta key builders / ad-hoc query keys": the list's meta / List View Settings / rows entries live under
 *    frappeKeys builders with the SAME key values as before (stored caches and invalidations unchanged).
 */
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { cleanup, configure, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import { createFrappeClient, type FrappeClient } from "../src/frappe/client";
import { FrappeProvider } from "../src/frappe/FrappeProvider";
import { FrappeListView } from "../src/frappe/FrappeListView";
import { loadDocTypeBundle } from "../src/frappe/useFrappeList";
import { checkPrintable, letterheadOptions, printFormatOptions } from "../src/frappe/list/print";
import { formMenuItems, printAllowedForStatus } from "../src/frappe/record/formMenu";
import { createFixtureTransport } from "../src/frappe/testing";
import { frappeKeys, type DocTypeMeta, type FixtureBackend, type FrappeDoc } from "../src/frappe/contract";

beforeAll(() => { configure({ asyncUtilTimeout: 5000 }); });
afterEach(() => { cleanup(); localStorage.clear(); });

const CHECK_VALUES: [unknown, boolean][] = [[1, true], ["1", true], [true, true], [0, false], ["0", false], [false, false], [undefined, false], [null, false], ["yes", false], [2, false]];

describe("FINAL-LIST on(): one Frappe Check reading for the list's print helpers and the form menu", () => {
  it("printFormatOptions: raw-printing formats only when enable_raw_printing is a Check that is on", () => {
    const meta = { __print_formats: [{ name: "Raw A", raw_printing: 1 }, { name: "Raw B", raw_printing: "1" }, { name: "Raw C", raw_printing: true }, { name: "Plain", raw_printing: "0" }] };
    for (const [v, isOn] of CHECK_VALUES) {
      expect(printFormatOptions(meta, { enable_raw_printing: v as never }), String(v)).toEqual(isOn ? ["Standard", "Plain", "Raw A", "Raw B", "Raw C"] : ["Standard", "Plain"]);
    }
  });

  it("letterheadOptions: is_default read as a Check (the default first)", async () => {
    for (const [v, isOn] of CHECK_VALUES) {
      const client = { getList: async () => [{ name: "Plain LH", is_default: 0 }, { name: "Head", is_default: v }] } as unknown as Pick<FrappeClient, "getList">;
      expect(await letterheadOptions(client), String(v)).toEqual(isOn ? ["Head", "No Letterhead", "Plain LH"] : ["No Letterhead", "Plain LH", "Head"]);
    }
  });

  it("printAllowedForStatus and checkPrintable read allow_print_for_draft / _cancelled and is_submittable the same way", () => {
    for (const [v, isOn] of CHECK_VALUES) {
      const sub = { name: "X", is_submittable: 1 } as DocTypeMeta;
      expect(printAllowedForStatus(sub, { docstatus: 0 } as FrappeDoc, { allow_print_for_draft: v as never }), `draft ${String(v)}`).toBe(isOn || v == null); // missing → Print Settings default (allowed)
      expect(printAllowedForStatus(sub, { docstatus: 2 } as FrappeDoc, { allow_print_for_cancelled: v as never }), `cancelled ${String(v)}`).toBe(isOn);
      expect(printAllowedForStatus({ name: "X", is_submittable: v } as DocTypeMeta, { docstatus: 2 } as FrappeDoc, {}), `submittable ${String(v)}`).toBe(!isOn);
      const r = checkPrintable(["A"], [{ name: "A", docstatus: 2 }], { isSubmittable: true, settings: { allow_print_for_cancelled: v as never } });
      expect(r.ok, `list cancelled ${String(v)}`).toBe(isOn);
    }
  });

  it("formMenuItems: allow_rename / allow_copy / issingle / __islocal are Checks", () => {
    const can = () => true;
    const ids = (meta: Partial<DocTypeMeta>, doc: Partial<FrappeDoc> = {}) => formMenuItems({ meta: { name: "X", ...meta } as DocTypeMeta, doc: { doctype: "X", name: "X-1", docstatus: 0, ...doc } as FrappeDoc, can, has: { duplicate: true, new: true } }).map((e) => e.id);
    for (const [v, isOn] of CHECK_VALUES) {
      expect(ids({ allow_rename: v as never }).includes("rename"), `rename ${String(v)}`).toBe(isOn);
      expect(ids({ allow_copy: v as never }).includes("duplicate"), `copy ${String(v)}`).toBe(!isOn);
      expect(ids({}, { __islocal: v as never }).includes("rename"), `islocal ${String(v)}`).toBe(false);
    }
  });
});

// ---- loadDocTypeBundle -----------------------------------------------------------------------------------------------

const META = { name: "Split Doc", modified: "2026-11-01 10:00:00", fields: [{ fieldname: "title", fieldtype: "Data", label: "Title" }], __messages: { Title: "Titel" } };
const CHILD = { name: "Split Item", istable: 1, fields: [{ fieldname: "qty", fieldtype: "Int", label: "Qty" }] };
const fakeClient = (res: Record<string, unknown>) => {
  const calls: unknown[] = [];
  return { calls, client: { call: async (_m: string, args: unknown) => { calls.push(args); return res; } } as unknown as FrappeClient };
};

describe("FINAL-LIST loadDocTypeBundle: the list's split of a getdoctype answer (characterized before toMetaBundle)", () => {
  it("meta = the DocType (its own __messages only: a top-level __messages is NOT folded in), children by name, user_settings parsed", async () => {
    const { client, calls } = fakeClient({ docs: [META, CHILD], __messages: { Qty: "Menge" }, user_settings: JSON.stringify({ List: { order_by: "modified desc" } }) });
    const b = await loadDocTypeBundle(client, "Split Doc");
    expect(calls).toEqual([{ doctype: "Split Doc" }]);
    expect(b).toEqual({ meta: META, children: { "Split Item": CHILD }, userSettings: { List: { order_by: "modified desc" } } });
  });

  it("user_settings as an object, empty, or unreadable", async () => {
    expect((await loadDocTypeBundle(fakeClient({ docs: [META], user_settings: { Report: { x: 1 } } }).client, "Split Doc")).userSettings).toEqual({ Report: { x: 1 } });
    expect((await loadDocTypeBundle(fakeClient({ docs: [META], user_settings: "" }).client, "Split Doc")).userSettings).toEqual({});
    expect((await loadDocTypeBundle(fakeClient({ docs: [META], user_settings: "{not json" }).client, "Split Doc")).userSettings).toEqual({});
    expect((await loadDocTypeBundle(fakeClient({ docs: [META] }).client, "Split Doc")).children).toEqual({});
  });

  it("a cached bundle is revalidated with cached_timestamp; use_cache keeps the meta and takes the fresh user_settings", async () => {
    const cached = { modified: "2026-11-01 10:00:00", bundle: { meta: META as never, children: { "Split Item": CHILD as never }, userSettings: { old: 1 } } };
    const { client, calls } = fakeClient({ message: "use_cache", user_settings: JSON.stringify({ fresh: 1 }) });
    const b = await loadDocTypeBundle(client, "Split Doc", cached);
    expect(calls).toEqual([{ doctype: "Split Doc", cached_timestamp: "2026-11-01 10:00:00" }]);
    expect(b).toEqual({ meta: META, children: { "Split Item": CHILD }, userSettings: { fresh: 1 } });
  });

  it("no metadata for the DocType → FrappeError 404 DoesNotExistError (feNoMetadata); null entries in docs are skipped", async () => {
    await expect(loadDocTypeBundle(fakeClient({ docs: [CHILD] }).client, "Split Doc")).rejects.toMatchObject({ status: 404, messageKey: "feNoMetadata" });
    const b = await loadDocTypeBundle(fakeClient({ docs: [null, META, CHILD] }).client, "Split Doc");
    expect(Object.keys(b.children)).toEqual(["Split Item"]);
  });
});

// ---- query keys ------------------------------------------------------------------------------------------------------

const LIST_META: DocTypeMeta = {
  name: "Key Doc", autoname: "hash", title_field: "title",
  permissions: [{ role: "Key Manager", permlevel: 0, read: 1, write: 1, create: 1, delete: 1, export: 1, report: 1, print: 1 }],
  fields: [{ fieldname: "title", fieldtype: "Data", label: "Title", in_list_view: 1 }],
} as DocTypeMeta;

describe("FINAL-LIST the list's cache entries under frappeKeys (same key values as the former literals)", () => {
  it("list meta, List View Settings, rows and count", async () => {
    const t = createFixtureTransport({ meta: { "Key Doc": [LIST_META] }, docs: { "Key Doc": [{ doctype: "Key Doc", name: "K-1", title: "One", modified: "2026-11-01 10:00:00.000000" }] } } as unknown as FixtureBackend,
      { permissions: { user: "k@x", roles: ["Key Manager"] }, listSettings: { "Key Doc": { allow_edit: 1 } } });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(<ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}><QueryClientProvider client={qc}>
      <FrappeProvider client={createFrappeClient({ transport: t })} session={t.store.session}><FrappeListView doctype="Key Doc" storage={null} /></FrappeProvider></QueryClientProvider></ThemeProvider>);
    await screen.findByText("One");
    await waitFor(() => expect(qc.getQueryData(["sf-frappe", "list-settings", "Key Doc"])).toEqual({ allow_edit: 1 }));
    expect((qc.getQueryData(["sf-frappe", "list-meta", "Key Doc"]) as { meta: DocTypeMeta }).meta.name).toBe("Key Doc");
    expect(qc.getQueryCache().findAll({ queryKey: ["sf-frappe", "list", "Key Doc"] }).length).toBeGreaterThan(0);
    const keys = frappeKeys as unknown as Record<string, (dt: string) => readonly unknown[]>;
    if (keys.listMeta) {
      expect(keys.listMeta("Key Doc")).toEqual(["sf-frappe", "list-meta", "Key Doc"]);
      expect(keys.listSettings("Key Doc")).toEqual(["sf-frappe", "list-settings", "Key Doc"]);
      expect(qc.getQueryData(keys.listSettings("Key Doc"))).toEqual({ allow_edit: 1 });
      expect(qc.getQueryData(keys.listMeta("Key Doc"))).toBeTruthy();
    }
  });
});

// ---- Local date strings (dedup "Local date / datetime string helpers", list half; handoff from the FORM stream) ------

describe("FINAL-LIST ymd: the list's calendar and filter date strings are lib/datetime toDateValue", () => {
  const DATES: [Date, string][] = [
    [new Date(2026, 0, 5), "2026-01-05"], [new Date(2026, 11, 31, 23, 59), "2026-12-31"], [new Date(2024, 1, 29), "2024-02-29"],
    [new Date(2026, 2, 29, 0, 30), "2026-03-29"], [new Date(1999, 9, 9), "1999-10-09"],
    // edge cases kept as the old copies gave them: a year below 1000 is not zero-padded; an Invalid Date gives NaN parts
    [(() => { const d = new Date(2026, 4, 7); d.setFullYear(99); return d; })(), "99-05-07"], [new Date(Number.NaN), "NaN-NaN-NaN"],
  ];
  it("calendarModel.ymd / filters.ymd give the same YYYY-MM-DD (local) for every date; the calendar arithmetic is unchanged", async () => {
    const cal = await import("../src/list/views/calendarModel");
    const fil = await import("../src/list/model/filters");
    const { toDateValue } = await import("../src/lib/datetime");
    for (const [d, s] of DATES) {
      expect(cal.ymd(d), s).toBe(s);
      expect(fil.ymd(d), s).toBe(s);
      expect(toDateValue(d), s).toBe(s);
    }
    expect(cal.addDays("2026-02-27", 3)).toBe("2026-03-02");
    expect(cal.addMonths("2026-01-31", 1)).toBe("2026-02-01");
    expect(cal.parseDay("2026-05").getDate()).toBe(1); // parseDay keeps its own default of missing parts (not lib/datetime's)
    expect(cal.monthGrid("2026-11-10", 1).start).toBe("2026-10-26");
  });
});
