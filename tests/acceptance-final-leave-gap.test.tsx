/**
 * 0.12.0 final — acceptance "leave guard registers late" (rc-artifacts/acceptance-final/ACCEPTANCE-FINAL.md): an edit
 * made less than ~200 ms before leaving was not yet seen as unsaved. The record page's guard is registered while it is
 * mounted (rc.1, live `isDirty`), but a field's edit reaches the document only when the field commits — a text field
 * 500 ms after typing stops or on blur, a Link on blur. A navigation that does not move focus first (a programmatic
 * `navigate`, a link that does not take focus — Safari —, a keyboard shortcut) found the document still clean and left,
 * losing the edit. The guards now commit the field being typed in before they decide (as the browser Back path already
 * did). Fake timers: no debounce elapses between the edit and the navigation (0 ms).
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import { AppShell, NavigationProvider, createBrowserNavigationAdapter, useNavigation, useNavigationLocation, type NavigationAdapter } from "../src";
import { createFrappeClient } from "../src/frappe/client";
import { FrappeProvider } from "../src/frappe/FrappeProvider";
import { FrappeRecordPage } from "../src/frappe";
import type { DocPerm, DocTypeMeta, FrappeDoc } from "../src/frappe/contract";
import { createFixtureTransport } from "../src/frappe/testing";
import { polyfills } from "./helpers/form-harness";

beforeAll(polyfills);
beforeEach(() => { window.history.replaceState(null, "", "/customers/CUST-1"); });
afterEach(() => { vi.useRealTimers(); cleanup(); vi.restoreAllMocks(); });

const T = "2026-11-02 09:00:00.000000";
const SM: DocPerm = { role: "System Manager", permlevel: 0, read: 1, write: 1, create: 1, delete: 1, print: 1, email: 1, share: 1 };
const CUSTOMER: DocTypeMeta = { name: "Customer", autoname: "hash", title_field: "customer_name", permissions: [SM],
  fields: [{ fieldname: "customer_name", fieldtype: "Data", label: "Customer Name" }, { fieldname: "mobile_no", fieldtype: "Data", label: "Mobile" },
    { fieldname: "territory", fieldtype: "Link", label: "Territory", options: "Customer" }] };
const site = () => createFixtureTransport({
  meta: { Customer: [CUSTOMER] },
  docs: { Customer: [{ doctype: "Customer", name: "CUST-1", customer_name: "Ali", mobile_no: "+966 50 000 0000", docstatus: 0, owner: "sara@x.org", modified: T, creation: T }] as FrappeDoc[] },
}, { permissions: { user: "sara@x.org", roles: ["System Manager"] } });

let go: ((href: string) => void) | null = null;
function mountApp(nav: NavigationAdapter, onNavigate: (href: string) => void) {
  const t = site();
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  function Routes() {
    const { pathname } = useNavigationLocation();
    const navigation = useNavigation();
    go = (h) => navigation?.navigate(h);
    const name = pathname.startsWith("/customers/") ? pathname.slice("/customers/".length) : null;
    return (
      <AppShell brand={{ name: "Service Desk", href: "/" }} currentPath={pathname} onNavigate={onNavigate}
        items={[{ id: "customers", href: "/customers", label: "Customers" }, { id: "appliances", href: "/appliances", label: "Appliances" }]}>
        {name
          ? <FrappeRecordPage key={name} doctype="Customer" name={name} onBack={() => nav.navigate("/customers")} viewFirst={false} connections={false} />
          : <div data-testid="list-page">{pathname}</div>}
      </AppShell>
    );
  }
  render(
    <ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}>
      <QueryClientProvider client={qc}>
        <FrappeProvider client={createFrappeClient({ transport: t })} queryClient={qc} session={t.store.session} serverMessages={false}>
          <NavigationProvider adapter={nav}><Routes /></NavigationProvider>
        </FrappeProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  );
}
const sidebarLink = (name: string) => screen.getAllByRole("link", { name }).find((a) => a.closest("aside"))!;

/** Load the page (real timers), then freeze time and type without leaving the field. */
async function typeAndFreeze(label: string, value: string) {
  const input = (await screen.findByLabelText(label)) as HTMLInputElement;
  vi.useFakeTimers();
  act(() => input.focus());
  fireEvent.change(input, { target: { value } });
  expect(document.activeElement).toBe(input);
  return input;
}

describe("leave guard — an edit is guarded from its first keystroke (no ~200 ms / debounce gap)", () => {
  it("a sidebar link clicked 0 ms after typing (focus still in the field) asks; Keep editing keeps the edit", async () => {
    const nav = createBrowserNavigationAdapter();
    const onNavigate = vi.fn((h: string) => nav.navigate(h));
    mountApp(nav, onNavigate);
    await typeAndFreeze("Mobile", "+966 50 777 7777");
    fireEvent.click(sidebarLink("Appliances"));
    const dlg = screen.getByRole("alertdialog");
    expect(dlg.textContent).toMatch(/unsaved changes/i);
    expect(screen.getAllByRole("alertdialog")).toHaveLength(1);
    expect(onNavigate).not.toHaveBeenCalled();
    expect(window.location.pathname).toBe("/customers/CUST-1");
    fireEvent.click(within(dlg).getByRole("button", { name: "Keep editing" }));
    expect((screen.getByLabelText("Mobile") as HTMLInputElement).value).toBe("+966 50 777 7777");
    expect(window.location.pathname).toBe("/customers/CUST-1");
  });

  it("a programmatic navigate (useNavigation) 0 ms after typing in a Link asks", async () => {
    const nav = createBrowserNavigationAdapter();
    mountApp(nav, (h) => nav.navigate(h));
    await typeAndFreeze("Territory", "CUST-1");
    act(() => go!("/appliances"));
    expect(screen.getByRole("alertdialog").textContent).toMatch(/unsaved changes/i);
    expect(window.location.pathname).toBe("/customers/CUST-1");
  });

  it("the record's own Back 0 ms after typing asks (requestLeave)", async () => {
    const nav = createBrowserNavigationAdapter();
    mountApp(nav, (h) => nav.navigate(h));
    await typeAndFreeze("Mobile", "+966 50 999 9999");
    fireEvent.click(within(screen.getByRole("main")).getAllByRole("button", { name: /back/i })[0]!);
    expect(screen.getAllByRole("alertdialog")).toHaveLength(1);
    expect(window.location.pathname).toBe("/customers/CUST-1");
  });

  it("NEGATIVE: focus in a field with nothing typed leaves at once (no dialog)", async () => {
    const nav = createBrowserNavigationAdapter();
    const onNavigate = vi.fn((h: string) => nav.navigate(h));
    mountApp(nav, onNavigate);
    const input = (await screen.findByLabelText("Mobile")) as HTMLInputElement;
    vi.useFakeTimers();
    act(() => input.focus());
    fireEvent.click(sidebarLink("Appliances"));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(onNavigate).toHaveBeenCalledWith("/appliances", expect.anything());
  });
});
