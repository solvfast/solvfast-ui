/**
 * 0.12.0-rc.1 — acceptance D2 (rc-artifacts/acceptance-final/ACCEPTANCE.md): a dirty record page lost its edits without
 * a question when the user left through an AppShell link or the browser's Back. Both are DS-owned navigation (the
 * shell's links; the DS History API adapter) and now ask the leave guards (the DS Unsaved changes dialog). SIMULATED
 * backend (createFixtureTransport); jsdom History API (traversal is asynchronous, as in browsers).
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import { AppShell, NavigationProvider, createBrowserNavigationAdapter, createRouterNavigationAdapter, useNavigationLocation, type NavigationAdapter } from "../src";
import { createFrappeClient } from "../src/frappe/client";
import { FrappeProvider } from "../src/frappe/FrappeProvider";
import { FrappeRecordPage } from "../src/frappe";
import type { DocPerm, DocTypeMeta, FrappeDoc } from "../src/frappe/contract";
import { createFixtureTransport } from "../src/frappe/testing";
import { addLeaveGuard } from "../src/navigation/leaveGuard";
import { polyfills } from "./helpers/form-harness";

beforeAll(polyfills);
beforeEach(() => { window.history.replaceState(null, "", "/"); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const settle = (ms = 40) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const T = "2026-11-02 09:00:00.000000";
const SM: DocPerm = { role: "System Manager", permlevel: 0, read: 1, write: 1, create: 1, delete: 1, print: 1, email: 1, share: 1 };
const CUSTOMER: DocTypeMeta = { name: "Customer", autoname: "hash", title_field: "customer_name", permissions: [SM],
  fields: [{ fieldname: "customer_name", fieldtype: "Data", label: "Customer Name" }, { fieldname: "mobile_no", fieldtype: "Data", label: "Mobile" }] };
const site = () => createFixtureTransport({
  meta: { Customer: [CUSTOMER] },
  docs: { Customer: [{ doctype: "Customer", name: "CUST-1", customer_name: "Ali", mobile_no: "+966 50 000 0000", docstatus: 0, owner: "sara@x.org", modified: T, creation: T }] as FrappeDoc[] },
}, { permissions: { user: "sara@x.org", roles: ["System Manager"] } });

/** The Appliance app's shape: AppShell over the DS History API adapter, a tiny path router, the record page keyed by name. */
function mountApp(nav: NavigationAdapter, onNavigate?: (href: string) => void) {
  const t = site();
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  function Routes() {
    const { pathname } = useNavigationLocation();
    const name = pathname.startsWith("/customers/") ? pathname.slice("/customers/".length) : null;
    return (
      <AppShell brand={{ name: "Service Desk", href: "/" }} currentPath={pathname} onNavigate={onNavigate ?? ((h) => nav.navigate(h))}
        items={[{ id: "customers", href: "/customers", label: "Customers" }, { id: "appliances", href: "/appliances", label: "Appliances" }]}>
        {name
          ? <FrappeRecordPage key={name} doctype="Customer" name={name} onBack={() => (nav.canGoBack() ? nav.back() : nav.navigate("/customers"))} viewFirst={false} connections={false} />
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
  return t;
}
const mobile = () => screen.findByLabelText("Mobile") as Promise<HTMLInputElement>;
const sidebarLink = (name: string) => screen.getAllByRole("link", { name }).find((a) => a.closest("aside"))!;

describe("acceptance D2 — leaving a dirty record through DS-owned navigation asks first", () => {
  it("an AppShell sidebar link opens the Unsaved changes dialog instead of navigating; Keep editing stays with the edit; Discard leaves", async () => {
    window.history.replaceState(null, "", "/customers/CUST-1");
    const nav = createBrowserNavigationAdapter();
    const onNavigate = vi.fn((h: string) => nav.navigate(h));
    mountApp(nav, onNavigate);
    const input = await mobile();
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "+966 50 777 7777" } });
    fireEvent.blur(input);
    await waitFor(() => expect(document.querySelector("[data-form-indicator]")?.textContent).toBe("Not Saved"));
    // a reload / tab close: the page keeps the browser's native prompt while dirty (beforeunload is handled and cancelled)
    const unload = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(unload);
    expect(unload.defaultPrevented).toBe(true);
    fireEvent.click(sidebarLink("Appliances"));
    const dlg = await screen.findByRole("alertdialog");
    expect(dlg.textContent).toMatch(/unsaved changes/i);
    expect(onNavigate).not.toHaveBeenCalled();
    expect(window.location.pathname).toBe("/customers/CUST-1");
    fireEvent.click(within(dlg).getByRole("button", { name: "Keep editing" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect((await mobile()).value).toBe("+966 50 777 7777");
    fireEvent.click(sidebarLink("Appliances"));
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Discard" }));
    await waitFor(() => expect(onNavigate).toHaveBeenCalledWith("/appliances", expect.anything()));
    expect(await screen.findByTestId("list-page")).toBeTruthy();
    expect(window.location.pathname).toBe("/appliances");
  });

  it("a clean record leaves through the sidebar at once (no dialog)", async () => {
    window.history.replaceState(null, "", "/customers/CUST-1");
    const nav = createBrowserNavigationAdapter();
    const onNavigate = vi.fn((h: string) => nav.navigate(h));
    mountApp(nav, onNavigate);
    await mobile();
    fireEvent.click(sidebarLink("Appliances"));
    expect(onNavigate).toHaveBeenCalledWith("/appliances", expect.anything());
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("the browser's Back on a dirty record (still typing in the field) is held: the record and its edit stay, the dialog asks; Discard goes back", async () => {
    window.history.replaceState(null, "", "/customers");
    const nav = createBrowserNavigationAdapter();
    mountApp(nav);
    expect(await screen.findByTestId("list-page")).toBeTruthy();
    act(() => nav.navigate("/customers/CUST-1"));
    const input = await mobile();
    act(() => input.focus());
    fireEvent.change(input, { target: { value: "+966 50 888 8888" } }); // no blur: focus is still in the field
    act(() => window.history.back());
    await settle(80);
    const dlg = await screen.findByRole("alertdialog");
    expect(dlg.textContent).toMatch(/unsaved changes/i);
    expect(window.location.pathname).toBe("/customers/CUST-1");
    expect(nav.getLocation().pathname).toBe("/customers/CUST-1");
    expect((await mobile()).value).toBe("+966 50 888 8888");
    fireEvent.click(within(dlg).getByRole("button", { name: "Discard" }));
    await settle(80);
    expect(await screen.findByTestId("list-page")).toBeTruthy();
    expect(window.location.pathname).toBe("/customers");
  });

  it("Keep editing after the browser's Back keeps the record page (URL back on the record); a second Back asks again", async () => {
    window.history.replaceState(null, "", "/customers");
    const nav = createBrowserNavigationAdapter();
    mountApp(nav);
    await screen.findByTestId("list-page");
    act(() => nav.navigate("/customers/CUST-1"));
    const input = await mobile();
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "+966 50 111 1111" } });
    fireEvent.blur(input);
    await waitFor(() => expect(document.querySelector("[data-form-indicator]")?.textContent).toBe("Not Saved"));
    act(() => window.history.back());
    await settle(80);
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Keep editing" }));
    await settle(80);
    expect(window.location.pathname).toBe("/customers/CUST-1");
    expect((await mobile()).value).toBe("+966 50 111 1111");
    act(() => window.history.back());
    await settle(80);
    expect(await screen.findByRole("alertdialog")).toBeTruthy();
    expect(window.location.pathname).toBe("/customers/CUST-1");
  });

  it("NEGATIVE: Back with nothing unsaved is not held; a router adapter (its own popstate and blocker) is never held", async () => {
    window.history.replaceState(null, "", "/a");
    const nav = createBrowserNavigationAdapter();
    const seen = vi.fn();
    const off = nav.subscribe(seen);
    nav.navigate("/b");
    act(() => window.history.back());
    await settle();
    expect(nav.getLocation().pathname).toBe("/a");
    expect(seen).toHaveBeenCalledTimes(2);
    off();
    // a registered guard that would ask: the router adapter still just follows popstate
    const asked = vi.fn(() => false);
    const un = addLeaveGuard(asked);
    window.history.replaceState(null, "", "/r1");
    const routed = createRouterNavigationAdapter({ navigate: (h) => window.history.pushState({ idx: 1 }, "", h) });
    const s2 = vi.fn();
    const off2 = routed.subscribe(s2);
    routed.navigate("/r2");
    act(() => window.history.back());
    await settle();
    expect(window.location.pathname).toBe("/r1");
    expect(asked).not.toHaveBeenCalled();
    off2(); un();
  });
});
