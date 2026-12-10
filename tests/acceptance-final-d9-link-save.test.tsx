/**
 * 0.12.0 final — acceptance D9 (rc-artifacts/acceptance-final/ACCEPTANCE-FINAL.md): after saving a Link that names a
 * record that does not exist, the form stayed "Not Saved" (Save still shown, the leave dialog on the way out) although the
 * backend had accepted the save. Cause: the Link's `validate_link` (started by the blur of the Save click) answered
 * `{name: null}` during / after the save; the clear it wrote was re-applied on top of the saved copy as a "late" edit.
 * Save now waits for the form's Link validations first (Desk's save waits for its pending requests). A save the backend
 * REFUSES (strict: LinkValidationError) still stays dirty and shows the server's error. SIMULATED backend.
 */
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import { createFrappeClient, type FrappeTransport } from "../src/frappe/client";
import { FrappeProvider } from "../src/frappe/FrappeProvider";
import { FrappeRecordPage } from "../src/frappe";
import type { DocPerm, DocTypeMeta, FrappeDoc } from "../src/frappe/contract";
import { createFixtureTransport } from "../src/frappe/testing";
import { polyfills } from "./helpers/form-harness";

beforeAll(polyfills);
afterEach(() => { cleanup(); });

const T = "2026-11-02 09:00:00.000000";
const SM: DocPerm = { role: "System Manager", permlevel: 0, read: 1, write: 1, create: 1, delete: 1, print: 1, email: 1, share: 1 };
const CUSTOMER: DocTypeMeta = { name: "Customer", autoname: "hash", permissions: [SM], fields: [{ fieldname: "customer_name", fieldtype: "Data", label: "Customer Name" }] };
const invoiceMeta = (ignoreLinkValidation = false): DocTypeMeta => ({ name: "Invoice", autoname: "hash", permissions: [SM],
  fields: [{ fieldname: "remarks", fieldtype: "Data", label: "Remarks" },
    { fieldname: "customer", fieldtype: "Link", label: "Customer", options: "Customer", ...(ignoreLinkValidation ? { ignore_link_validation: 1 } : {}) }] });
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const settle = (ms = 40) => act(async () => { await sleep(ms); });

function mount(opts: { strict?: boolean; ignoreLinkValidation?: boolean; validateDelay?: number } = {}) {
  const t = createFixtureTransport({
    latency: 20,
    meta: { Customer: [CUSTOMER], Invoice: [invoiceMeta(opts.ignoreLinkValidation)] },
    docs: {
      Customer: [{ doctype: "Customer", name: "CUST-1", customer_name: "Ali", modified: T, creation: T }] as FrappeDoc[],
      Invoice: [{ doctype: "Invoice", name: "INV-1", remarks: "r", customer: "CUST-1", docstatus: 0, owner: "sara@x.org", modified: T, creation: T }] as FrappeDoc[],
    },
  }, { strict: !!opts.strict, permissions: { user: "sara@x.org", roles: ["System Manager"] } });
  // validate_link alone may answer late (after the save's own round trip)
  const transport: FrappeTransport = async (method, args) => {
    if (opts.validateDelay && method === "frappe.client.validate_link") await sleep(opts.validateDelay);
    return t(method, args);
  };
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}>
      <QueryClientProvider client={qc}>
        <FrappeProvider client={createFrappeClient({ transport })} queryClient={qc} session={t.store.session} serverMessages={false}>
          <FrappeRecordPage doctype="Invoice" name="INV-1" viewFirst={false} connections={false} />
        </FrappeProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  );
  return t;
}
const stored = (t: ReturnType<typeof createFixtureTransport>) => (t.store as unknown as { docs: Map<string, Map<string, FrappeDoc>> }).docs.get("Invoice")!.get("INV-1")!;
/** The page still has unsaved changes: its beforeunload guard (registered only while dirty) cancels the unload. */
const unloadAsks = () => { const e = new Event("beforeunload", { cancelable: true }); window.dispatchEvent(e); return e.defaultPrevented; };
const indicator = () => document.querySelector("[data-form-indicator]")?.textContent ?? "";

/** Type a Link value and press Save straight away (the click's blur commits the Link and starts its validation). */
async function typeLinkAndSave(value: string) {
  const input = (await screen.findByLabelText("Customer")) as HTMLInputElement;
  act(() => input.focus());
  fireEvent.change(input, { target: { value } });
  fireEvent.blur(input);
  fireEvent.click(await screen.findByRole("button", { name: "Save" }));
  return input;
}

describe("acceptance D9 — saving a Link that names no record", () => {
  it("accepted save, validation answering DURING the save: the form ends clean on the saved copy (not Not Saved)", async () => {
    const t = mount();
    const input = await typeLinkAndSave("NOPE-9");
    await settle(300);
    await waitFor(() => expect(unloadAsks()).toBe(false));
    expect(indicator()).not.toBe("Not Saved");
    // the typed name was cleared by validate_link BEFORE the save (Desk), so what is shown is what was saved
    expect(stored(t).customer ?? null).toBeNull();
    expect(input.value).toBe("");
  });

  it("accepted save, validation answering AFTER the save's own round trip: still clean (Save waited for it)", async () => {
    const t = mount({ validateDelay: 150 });
    await typeLinkAndSave("NOPE-9");
    await settle(500);
    await waitFor(() => expect(unloadAsks()).toBe(false));
    expect(indicator()).not.toBe("Not Saved");
    expect(stored(t).customer ?? null).toBeNull();
  });

  it("a valid typed Link (another case) is saved under its canonical name, clean", async () => {
    const t = mount();
    await typeLinkAndSave("cust-1");
    await settle(300);
    await waitFor(() => expect(unloadAsks()).toBe(false));
    expect(indicator()).not.toBe("Not Saved");
    expect(stored(t).customer).toBe("CUST-1");
  });

  it("REFUSED save (strict backend: LinkValidationError) stays dirty and shows the server's error", async () => {
    const t = mount({ strict: true, ignoreLinkValidation: true });
    await typeLinkAndSave("NOPE-9");
    await settle(300);
    await waitFor(() => expect(document.body.textContent).toMatch(/Could not find/));
    expect(indicator()).toBe("Not Saved");
    expect(unloadAsks()).toBe(true);
    expect(stored(t).customer).toBe("CUST-1");
    expect(((await screen.findByLabelText("Customer")) as HTMLInputElement).value).toBe("NOPE-9");
  });
});
