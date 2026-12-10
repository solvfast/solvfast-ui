/**
 * 0.12.0-rc.1 — acceptance defects D8 and A1 (rc-artifacts/acceptance-final/ACCEPTANCE.md), on the SIMULATED backend
 * (createFixtureTransport). Never a real Frappe site.
 */
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import { createFrappeClient } from "../src/frappe/client";
import { FrappeProvider } from "../src/frappe/FrappeProvider";
import { FrappeRecordPage } from "../src/frappe";
import type { DocPerm, DocTypeMeta, FrappeDoc } from "../src/frappe/contract";
import { createFixtureTransport } from "../src/frappe/testing";
import { polyfills } from "./helpers/form-harness";

beforeAll(polyfills);
afterEach(cleanup);

const T = "2026-11-02 09:00:00.000000";
const SM: DocPerm = { role: "System Manager", permlevel: 0, read: 1, write: 1, create: 1, delete: 1, print: 1, email: 1, share: 1 };
const READER: DocPerm = { role: "Reader", permlevel: 0, read: 1 };
const CUSTOMER: DocTypeMeta = { name: "Customer", autoname: "hash", title_field: "customer_name", permissions: [SM, READER],
  fields: [{ fieldname: "customer_name", fieldtype: "Data", label: "Customer Name" }, { fieldname: "mobile_no", fieldtype: "Data", label: "Mobile" }] };
function mount(roles = ["System Manager"]) {
  const t = createFixtureTransport({
    meta: { Customer: [CUSTOMER] },
    docs: { Customer: [{ doctype: "Customer", name: "CUST-1", customer_name: "Ali", mobile_no: "+966 50 000 0000", docstatus: 0, owner: "sara@x.org", modified: T, creation: T }] as FrappeDoc[] },
  }, { permissions: { user: "sara@x.org", roles } });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}>
      <QueryClientProvider client={qc}>
        <FrappeProvider client={createFrappeClient({ transport: t })} queryClient={qc} session={t.store.session} serverMessages={false}>
          <FrappeRecordPage doctype="Customer" name="CUST-1" onBack={() => {}} connections={false} />
        </FrappeProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  );
  return t;
}
/** The accessible description from aria-describedby (accname 1.2 §4.3.1: the referenced elements' text, space-joined). */
const describedBy = (el: Element) => (el.getAttribute("aria-describedby") ?? "").split(/\s+/).filter(Boolean)
  .map((id) => document.getElementById(id)?.textContent?.trim() ?? "").filter(Boolean).join(" ");
const ready = () => waitFor(() => expect(document.querySelector("[data-record-header]")?.textContent).toMatch(/Ali/));

describe("acceptance D8 — Remind Me confirms in a record page", () => {
  it("after Create the page says \"Reminder set at …\" (Desk show_alert, reminders.js:95)", async () => {
    const t = mount();
    await ready();
    fireEvent.keyDown(await screen.findByRole("button", { name: "Menu" }), { key: "Enter" });
    fireEvent.click(within(await screen.findByRole("menu")).getByRole("menuitem", { name: /Remind Me/ }));
    const dlg = await screen.findByRole("dialog");
    fireEvent.change(within(dlg).getByLabelText("Description"), { target: { value: "Call back" } });
    fireEvent.click(within(dlg).getByRole("button", { name: "Create" }));
    await waitFor(() => expect(t.store.docs.get("Reminder")?.size).toBe(1));
    const at = String([...t.store.docs.get("Reminder")!.values()][0]!.remind_at);
    await waitFor(() => expect(screen.getAllByRole("status").map((s) => s.textContent)).toContain(`Reminder set at ${at}`));
  });
});

describe("acceptance A1 — a disabled control's reason reaches assistive technology", () => {
  it("Denied: the reason is the disabled control's accessible description (visually hidden), the title stays; no reason → untouched", async () => {
    const { Denied } = await import("../src/primitives/denied");
    const { Button } = await import("../src/primitives/button");
    const r = render(<div>
      <Denied reason="You don't have permission to create"><Button aria-describedby="hint">Add</Button></Denied><span id="hint">Adds a customer</span>
      <Denied reason={false}><Button>Open</Button></Denied>
    </div>);
    const add = screen.getByRole("button", { name: "Add" });
    expect(add.hasAttribute("disabled")).toBe(true);
    expect(add.textContent).toBe("Add");
    expect(describedBy(add)).toBe("Adds a customer You don't have permission to create");
    const wrapper = add.parentElement!;
    expect(wrapper.getAttribute("title")).toBe("You don't have permission to create");
    expect(wrapper.querySelector("[data-denied-reason]")!.className).toBe("sr-only");
    const open = screen.getByRole("button", { name: "Open" });
    expect(open.hasAttribute("aria-describedby")).toBe(false);
    expect(open.parentElement!.hasAttribute("data-denied")).toBe(false);
    r.unmount();
  });
  it("a reader's section Edit in a record page is disabled and described by the reason", async () => {
    mount(["Reader"]);
    await ready();
    const edit = await screen.findByRole("button", { name: /^Edit · / });
    expect(edit.hasAttribute("disabled")).toBe(true);
    const reason = edit.closest("[data-denied]")!.getAttribute("data-denied")!;
    expect(reason.length).toBeGreaterThan(0);
    expect(describedBy(edit)).toBe(reason);
  });
});
