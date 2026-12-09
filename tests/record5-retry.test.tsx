/**
 * 0.12.0-record.5 (atom #6) — a failed read offers Retry, on the SIMULATOR (createFixtureTransport + sayrHandlers):
 *   - the PAGE: a first read that failed for a reason retrying can help (network / 5xx) is the page's state WITH Retry
 *     (the same refetch); a refusal / not-found offers none;
 *   - the RAIL: ONE line with ONE Retry for a failed docinfo re-read or a failed record_page read (Sayr page's own answer,
 *     or the Frappe page's Sayr cards), re-running the failed read;
 *   - the print preview offers Retry by default; `retry={false}` (the list print dialog, which never had one) removes it.
 */
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { act, cleanup, fireEvent, render, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import { createFrappeClient, FrappeError, type FrappeTransport } from "../src/frappe/client";
import { FrappeProvider } from "../src/frappe/FrappeProvider";
import { frappeKeys, type DocPerm, type DocTypeMeta, type FrappeDoc } from "../src/frappe/contract";
import { createFixtureTransport, sayrHandlers } from "../src/frappe/testing";
import { FrappePrintPreview, FrappeRecordPage } from "../src/frappe";
import { SayrRecordPage } from "../src/sayr";
import { RECORD_PAGE_METHOD } from "../src/frappe/record/lifecycleCards/recordPage";
import { polyfills } from "./helpers/form-harness";

beforeAll(() => { polyfills(); });
afterEach(() => { cleanup(); window.localStorage.clear(); });

const T = "2026-11-10 09:00:00.000000";
const PERMS: DocPerm[] = [{ role: "System Manager", permlevel: 0, read: 1, write: 1, create: 1, delete: 1, share: 1 }];
const META: DocTypeMeta = {
  name: "Support Case", autoname: "hash", title_field: "subject", permissions: PERMS,
  fields: [{ fieldname: "subject", fieldtype: "Data", label: "Subject" }, { fieldname: "workflow_state", fieldtype: "Data", label: "State", hidden: 1 }],
};
const DOC = { doctype: "Support Case", name: "SC-1", owner: "omar@x.test", creation: T, modified: T, modified_by: "Administrator", docstatus: 0, subject: "Printer jams", workflow_state: "New" } as FrappeDoc;
const GETDOC = "frappe.desk.form.load.getdoc";
const DOCINFO = "frappe.desk.form.load.get_docinfo";

/** The simulated site, with a switch that makes a method fail (5xx / 403 / network) until it is cleared. */
function site() {
  const t = createFixtureTransport({ meta: { "Support Case": [META] }, docs: { "Support Case": [DOC] } }, {
    permissions: { user: "Administrator", roles: ["System Manager"] },
    handlers: { ...sayrHandlers({ doctypes: { "Support Case": { lifecycle: {
      states: [{ key: "new", en: "New", ar: "جديد", phase: "open" }, { key: "done", en: "Resolved", ar: "تم الحل", phase: "closed" }],
      transitions: [{ key: "close", from: "new", to: "done", en: "Resolve" }],
    } } } }) },
  });
  const down = new Map<string, () => Error>();
  const sent: string[] = [];
  const transport = Object.assign(((method, args) => {
    sent.push(method);
    const fail = down.get(method);
    return fail ? Promise.reject(fail()) : t(method, args);
  }) as FrappeTransport, t);
  return { transport, down, sent, count: (m: string) => sent.filter((x) => x === m).length };
}
const server = () => new FrappeError("Internal Server Error", 500, "Exception", { kind: "server" });
const network = () => new FrappeError("Failed to fetch", 0, undefined, { kind: "network" });
const refused = () => new FrappeError("No permission", 403, "PermissionError", { kind: "permission" });

function mount(s: ReturnType<typeof site>, page: "frappe" | "sayr" = "frappe", name = "SC-1") {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}>
      <QueryClientProvider client={qc}>
        <FrappeProvider client={createFrappeClient({ transport: s.transport })} session={{ user: "Administrator", roles: ["System Manager"] }}>
          {page === "sayr" ? <SayrRecordPage doctype="Support Case" name={name} onBack={() => {}} /> : <FrappeRecordPage doctype="Support Case" name={name} onBack={() => {}} />}
        </FrappeProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  );
  return qc;
}
const q = (sel: string) => document.querySelector(sel) as HTMLElement | null;
const el = (sel: string) => waitFor(() => { const e = q(sel); if (!e) throw new Error(`no ${sel}`); return e; });
const pageState = () => waitFor(() => { const e = q("[data-record-page][data-record-state] [role=alert][data-kind]"); if (!e) throw new Error("no page state"); return e; });
const retryIn = (root: HTMLElement) => within(root).queryByRole("button", { name: /Retry/ });
const settle = () => act(() => new Promise((r) => setTimeout(r, 80)));

describe("R5.retry.page — a failed first read: the page state, with Retry when retrying can help", () => {
  for (const [label, make] of [["5xx", server], ["network", network]] as const) {
    it(`R5.retry.page.${label} FrappeRecordPage: getdoc fails (${label}) → the page state offers Retry; Retry re-sends getdoc and the record shows`, async () => {
      const s = site();
      s.down.set(GETDOC, make);
      mount(s);
      const state = await pageState();
      expect(q("[data-record-rail]")).toBeNull();
      const retry = retryIn(state)!;
      expect(retry).toBeTruthy();
      const before = s.count(GETDOC);
      s.down.delete(GETDOC);
      fireEvent.click(retry);
      await waitFor(() => expect(document.body.textContent).toMatch(/Printer jams/));
      expect(s.count(GETDOC)).toBe(before + 1);
      await waitFor(() => expect(q("[data-record-page][data-record-state] [role=alert][data-kind]")).toBeNull());
    });
  }
  it("R5.retry.page.sayr SayrRecordPage (the same frame): getdoc 5xx → Retry → the record", async () => {
    const s = site();
    s.down.set(GETDOC, server);
    mount(s, "sayr");
    const retry = retryIn(await pageState())!;
    expect(retry).toBeTruthy();
    s.down.delete(GETDOC);
    fireEvent.click(retry);
    await waitFor(() => expect(document.body.textContent).toMatch(/Printer jams/));
  });
  it("R5.retry.page.refused a 403 / a not-found is the page state WITHOUT Retry (retrying cannot succeed)", async () => {
    const s = site();
    s.down.set(GETDOC, refused);
    mount(s);
    const state = await pageState();
    expect(state.getAttribute("data-kind")).toBe("permission");
    expect(retryIn(state)).toBeNull();
    cleanup();
    mount(site(), "frappe", "SC-404");
    const missing = await pageState();
    expect(missing.getAttribute("data-kind")).toBe("not_found");
    expect(retryIn(missing)).toBeNull();
  });
});

describe("R5.retry.rail — ONE rail-level Retry for a failed docinfo / record_page read", () => {
  it("R5.retry.rail.docinfo a docinfo re-read fails (5xx) → one rail line with one Retry; Retry re-sends get_docinfo and the line goes", async () => {
    const s = site();
    const qc = mount(s);
    await el("[data-record-rail]");
    await waitFor(() => expect(document.body.textContent).toMatch(/Printer jams/));
    expect(q("[data-rail-load-error]")).toBeNull();
    s.down.set(DOCINFO, server);
    await act(async () => { await qc.invalidateQueries({ queryKey: frappeKeys.docinfo("Support Case", "SC-1") }); });
    const line = await el("[data-rail-load-error]");
    expect(document.querySelectorAll("[data-rail-load-error]")).toHaveLength(1);
    expect(line.querySelectorAll("[data-rail-retry]")).toHaveLength(1);
    expect(q("[data-record-page][data-record-state] [role=alert][data-kind]")).toBeNull(); // the page keeps the record
    const sent = s.count(DOCINFO);
    s.down.delete(DOCINFO);
    fireEvent.click(line.querySelector("[data-rail-retry]")!);
    await waitFor(() => expect(q("[data-rail-load-error]")).toBeNull());
    expect(s.count(DOCINFO)).toBe(sent + 1);
  });
  it("R5.retry.rail.docinfo-refused a docinfo refusal (403) shows no Retry line (nothing to retry)", async () => {
    const s = site();
    const qc = mount(s);
    await el("[data-record-rail]");
    s.down.set(DOCINFO, refused);
    await act(async () => { await qc.invalidateQueries({ queryKey: frappeKeys.docinfo("Support Case", "SC-1") }); });
    await settle();
    expect(q("[data-rail-retry]")).toBeNull();
  });
  it("R5.retry.rail.sayr SayrRecordPage: record_page 5xx → one rail line with Retry; Retry re-sends record_page and the lifecycle card shows", async () => {
    const s = site();
    s.down.set(RECORD_PAGE_METHOD, server);
    mount(s, "sayr");
    const line = await el("[data-rail-load-error]");
    expect(line.querySelectorAll("[data-rail-retry]")).toHaveLength(1);
    const sent = s.count(RECORD_PAGE_METHOD);
    s.down.delete(RECORD_PAGE_METHOD);
    fireEvent.click(line.querySelector("[data-rail-retry]")!);
    await waitFor(() => expect(q("[data-rail-card='lifecycle'] [data-lifecycle-rail]")).toBeTruthy());
    expect(s.count(RECORD_PAGE_METHOD)).toBeGreaterThan(sent);
    await waitFor(() => expect(q("[data-rail-load-error]")).toBeNull());
  });
  it("R5.retry.rail.frappe-sayr FrappeRecordPage on a Sayr site: its own record_page read fails (5xx) → the same rail line and Retry", async () => {
    const s = site();
    s.down.set(RECORD_PAGE_METHOD, server);
    mount(s);
    const line = await el("[data-rail-load-error]");
    const sent = s.count(RECORD_PAGE_METHOD);
    s.down.delete(RECORD_PAGE_METHOD);
    fireEvent.click(line.querySelector("[data-rail-retry]")!);
    await waitFor(() => expect(q("[data-rail-load-error]")).toBeNull());
    expect(s.count(RECORD_PAGE_METHOD)).toBe(sent + 1);
    await waitFor(() => expect(q("[data-rail-card='lifecycle']")).toBeTruthy());
  });
  it("R5.retry.rail.frappe-sayr-refused FrappeRecordPage: a record_page refusal (an unknown DocType's 417 / 403) still shows nothing (by design)", async () => {
    const s = site();
    s.down.set(RECORD_PAGE_METHOD, () => new FrappeError("Not a Sayr type", 417, "ValidationError", { kind: "validation" }));
    mount(s);
    await el("[data-record-rail]");
    await waitFor(() => expect(s.count(RECORD_PAGE_METHOD)).toBeGreaterThan(0));
    await settle();
    expect(q("[data-rail-load-error]")).toBeNull();
  });
});

describe("R5.retry.print — the print preview's Retry", () => {
  it("R5.retry.print.default a failed preview offers Retry by default (re-asks); retry={false} offers none", async () => {
    let fail = true;
    let calls = 0;
    const api = { call: async () => { calls++; if (fail) throw server(); return { message: { html: "<p>Printed SC-1</p>", style: "" } }; } } as never;
    const ui = (retry?: boolean) => render(<ThemeProvider defaultLanguage="en" storageKeys={null}><FrappePrintPreview api={api} doctype="Support Case" name="SC-1" format="Standard" letterhead="" retry={retry} /></ThemeProvider>);
    const r = ui();
    const btn = await waitFor(() => r.getByRole("button", { name: /Retry/ }));
    fail = false;
    fireEvent.click(btn);
    await waitFor(() => expect(calls).toBe(2));
    await waitFor(() => expect(r.queryByRole("button", { name: /Retry/ })).toBeNull());
    cleanup();
    fail = true;
    const r2 = ui(false);
    await waitFor(() => expect(r2.container.querySelector("[role=alert]")).toBeTruthy());
    expect(r2.queryByRole("button", { name: /Retry/ })).toBeNull();
  });
});
