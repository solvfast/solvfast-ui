/** 0.12.0-rc.1 (lead, app-acceptance finding): the bulk Submit / Cancel outcome is also a Desk alert (show_alert), not only the
 *  list's status line under the rows (off-screen on a long list — the Appliance app had added its own toast for it). */
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import { defaultMessages } from "../src/theme/messages";
import { createFrappeClient } from "../src/frappe/client";
import { FrappeProvider } from "../src/frappe/FrappeProvider";
import { FrappeListView } from "../src/frappe/FrappeListView";
import { createFixtureTransport } from "../src/frappe/testing";
import type { FixtureBackend, FrappeMessage } from "../src/frappe/contract";

afterEach(cleanup);
const en = (k: keyof typeof defaultMessages.en) => defaultMessages.en[k];
const P = (role: string, extra: Record<string, number> = {}) => ({ role, permlevel: 0, read: 1, write: 1, create: 1, delete: 1, print: 1, report: 1, ...extra });
const meta = {
  "Bulk Order": [{ name: "Bulk Order", autoname: "hash", is_submittable: 1, fields: [{ fieldname: "title", fieldtype: "Data", label: "Title", in_list_view: 1 }],
    permissions: [P("Order Manager", { submit: 1, cancel: 1 }), P("Order Clerk"), { role: "Order Clerk", permlevel: 0, if_owner: 1, read: 1, submit: 1 }] }],
} as unknown as FixtureBackend["meta"];
const docs = () => ({ "Bulk Order": [
  { doctype: "Bulk Order", name: "B-1", title: "Alpha", docstatus: 0, owner: "clerk@x", modified: "2026-11-05 10:00:00.000000" },
  { doctype: "Bulk Order", name: "B-2", title: "Bravo", docstatus: 0, owner: "someone@x", modified: "2026-11-04 10:00:00.000000" },
] } as unknown as FixtureBackend["docs"]);
function mount(user: string, roles: string[], onAlert?: (m: FrappeMessage) => void) {
  const t = createFixtureTransport({ meta, docs: docs() }, { permissions: { user, roles, clientRoles: "known" } });
  const client = createFrappeClient({ transport: t, files: t.files });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}><QueryClientProvider client={qc}>
    <FrappeProvider client={client} session={{ user, roles }} realtime={t.realtime} onAlert={onAlert}>
      <FrappeListView doctype="Bulk Order" storage={null} like={false} columnLimit={false} />
    </FrappeProvider></QueryClientProvider></ThemeProvider>);
  return t;
}
const rowOf = (name: string) => [...document.querySelectorAll("tbody tr")].find((r) => r.textContent?.includes(name)) as HTMLElement;
const check = (name: string) => fireEvent.click(within(rowOf(name)).getByRole("checkbox"));
async function bulkSubmit() {
  fireEvent.keyDown(await screen.findByTestId("sf-list-actions"), { key: "Enter" });
  fireEvent.click(await screen.findByRole("menuitem", { name: en("listBulkSubmit") }));
  const d = await screen.findByRole("alertdialog");
  fireEvent.click(within(d).getByRole("button", { name: en("confirm") }));
}

describe("FINAL.bulk.alert — the bulk outcome is announced as an alert", () => {
  it("FINAL.bulk.alert.1 all through: one alert with the result line, green; the status line stays", async () => {
    const onAlert = vi.fn();
    mount("m@x", ["Order Manager"], onAlert);
    await waitFor(() => expect(rowOf("Alpha")).toBeTruthy());
    check("Alpha"); check("Bravo");
    await bulkSubmit();
    const line = en("listBulkResult").replace("{ok}", "2").replace("{failed}", "0");
    await waitFor(() => expect(onAlert).toHaveBeenCalledTimes(1));
    expect(onAlert.mock.calls[0][0]).toMatchObject({ message: line, indicator: "green" });
    expect(screen.getAllByRole("status").map((e) => e.textContent).join("|")).toContain(line);
  });
  it("FINAL.bulk.alert.2 a server refusal: the alert says 1 failed (orange) — never a plain success", async () => {
    const onAlert = vi.fn();
    mount("clerk@x", ["Order Clerk"], onAlert);
    await waitFor(() => expect(rowOf("Alpha")).toBeTruthy());
    check("Alpha"); check("Bravo");
    await bulkSubmit();
    await waitFor(() => expect(onAlert).toHaveBeenCalled());
    const m = onAlert.mock.calls.at(-1)![0] as FrappeMessage;
    expect(String(m.message)).toContain(en("listBulkResult").replace("{ok}", "1").replace("{failed}", "1"));
    expect(m.indicator).toBe("orange");
  });
  it("FINAL.bulk.alert.3 without onAlert the built-in alert region (fixed, aria-live) shows it", async () => {
    mount("m@x", ["Order Manager"]);
    await waitFor(() => expect(rowOf("Alpha")).toBeTruthy());
    check("Alpha");
    await bulkSubmit();
    const line = en("listBulkResult").replace("{ok}", "1").replace("{failed}", "0");
    await waitFor(() => expect(document.querySelector("[aria-live=polite] [role=status]")?.textContent).toContain(line));
  });
});
