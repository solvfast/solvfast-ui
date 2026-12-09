/**
 * LIST — the canonical List View page (`#ref-list`, showcase/src/pages/reference/list.tsx) on the SIMULATED reference
 * site. Every control must change a real input: the profile → the simulated server's session and DocPerms, the data state
 * → the transport, each feature toggle → one FrappeViews / FrappeListView prop (proved by its DOM effect). Under the
 * read-only profile the mutating controls are absent; Empty and Error render the DS empty and error states.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { act, cleanup, configure, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { ThemeProvider } from "../src";
import type { RefSite } from "../playground/src/demo/reference-site";

/** Every reference site the page builds (newest last): the tests read its session and the calls it received. */
const sites: RefSite[] = [];
vi.mock("../playground/src/demo/reference-site", async (orig) => {
  const m = await orig<typeof import("../playground/src/demo/reference-site")>();
  return { ...m, createReferenceSite: (o: Parameters<typeof m.createReferenceSite>[0]) => { const s = m.createReferenceSite(o); sites.push(s); return s; } };
});
const { RefListPage } = await import("../showcase/src/pages/reference/list");
const { PROFILES, storeProfile } = await import("../playground/src/demo/permission-profiles");

vi.setConfig({ testTimeout: 30_000 });
beforeAll(() => {
  configure({ asyncUtilTimeout: 8000 });
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  const proto = Element.prototype as unknown as Record<string, unknown>;
  for (const m of ["scrollIntoView", "setPointerCapture", "releasePointerCapture"]) proto[m] ??= () => {};
  proto.hasPointerCapture ??= () => false;
});
afterEach(() => { cleanup(); localStorage.clear(); sites.length = 0; });

const site = () => sites[sites.length - 1];
const calls = (method: string) => site().transport.store.calls.filter((c) => c.method === method);
const list = () => screen.getByTestId("ref-list");
const rows = () => [...list().querySelectorAll("tbody tr")].filter((r) => !r.hasAttribute("aria-hidden"));
const openMenu = (el: HTMLElement) => { fireEvent.pointerDown(el, { button: 0, ctrlKey: false, pointerType: "mouse" }); fireEvent.keyDown(el, { key: "Enter" }); };
const toggle = (key: string, label: string) => {
  const group = document.querySelector<HTMLElement>(`[data-toggle="${key}"]`)!;
  fireEvent.click(within(group).getByRole("radio", { name: label }));
};
/** Opens the view switcher and counts the views offered (enabled items), then closes it. */
const enabledViews = async () => {
  openMenu(within(list()).getByRole("button", { name: /Switch view/ }));
  const items = await screen.findAllByRole("menuitem");
  const n = items.filter((i) => i.getAttribute("aria-disabled") !== "true" && !i.hasAttribute("data-disabled")).length;
  fireEvent.keyDown(items[0], { key: "Escape" });
  await waitFor(() => expect(screen.queryAllByRole("menuitem")).toHaveLength(0));
  return n;
};
const dataState = (label: string) => fireEvent.click(within(screen.getByTestId("canonical-data-state")).getByRole("radio", { name: label }));
const ready = async (n = 12) => {
  if (n === 12) await within(list()).findAllByText("Chiller not cooling on floor 3");
  await waitFor(() => expect(rows()).toHaveLength(n));
};

/** Mount under a profile (stored as the kit stores it; the Playground also keeps it in memory, so set it every time). */
function mount(profile: Parameters<typeof storeProfile>[0] = "full", lang: "en" | "ar" = "en") {
  storeProfile(profile);
  return render(<ThemeProvider defaultTheme="light" defaultLanguage={lang} storageKeys={null}><RefListPage /></ThemeProvider>);
}

describe("LIST.page canonical List View (SIMULATED)", () => {
  it("LIST.1 Normal: FrappeViews over the simulated site, the full profile's session, 12 rows, + Add, the PermissionScope wrapper, the kit bar, Recipe and advanced links", async () => {
    mount();
    await ready();
    expect(site().transport.store.session?.user).toBe(PROFILES.full.user);
    expect(document.querySelector("[data-perm-profile]")!.getAttribute("data-perm-profile")).toBe("full");
    expect(within(list()).getByRole("button", { name: /Add Service Request/ })).toBeTruthy();
    expect(screen.getByRole("region", { name: "Page controls" })).toBeTruthy();
    expect(document.querySelectorAll("[data-perm-profiles] [data-perm-profile-id]").length).toBe(8);
    for (const id of ["ref-list-complete", "ref-list-recipe", "ref-list-advanced", "ref-list-entry-points", "ref-list-what-you-get"]) expect(document.getElementById(id)).toBeTruthy();
    expect(screen.getByTestId("ref-list-honest").textContent).toMatch(/LV F1/);
    const adv = [...document.querySelectorAll("[data-advanced-id]")].map((a) => a.getAttribute("data-advanced-id"));
    for (const id of ["frappe-workflow", "ref-permissions", "frappe-permissions", "export-import", "list-view", "filters"]) expect(adv).toContain(id);
    // record.5: the list scenarios on other data are in-page (one at a time), under their former ids
    const scen = [...document.querySelectorAll("[data-scenario-id]")].map((a) => a.getAttribute("data-scenario-id"));
    for (const id of ["frappe-list-view", "frappe-import-export", "p36b-bulk", "p36c-views", "responsive-list", "p35-list", "frappe-views", "frappe-list"]) expect(scen).toContain(id);
    expect(document.querySelectorAll('[id$="-content"]').length).toBe(0);
  });

  it("LIST.2 the profile drives the simulated server: Read-only → Lina's session, no + Add, no mutating bulk action, no Export", async () => {
    mount();
    await ready();
    fireEvent.click(document.querySelector<HTMLElement>('[data-perm-profile-id="read-only"]')!);
    await waitFor(() => expect(site().transport.store.session?.user).toBe(PROFILES["read-only"].user));
    await ready();
    const scope = document.querySelector("[data-perm-profile]")!;
    expect(scope.getAttribute("data-perm-profile")).toBe("read-only");
    // the list's own present names (only Print for Read-only); the absent list stays the profile's full list
    expect(scope.getAttribute("data-perm-present")).toBe("Print|طباعة");
    expect(scope.getAttribute("data-perm-absent")).toBe(PROFILES["read-only"].absent.join("|"));
    expect(within(list()).queryByRole("button", { name: /Add Service Request/ })).toBeNull();
    fireEvent.click(within(rows()[0] as HTMLElement).getByRole("checkbox"));
    const actions = await within(list()).findByRole("button", { name: "Actions" });
    openMenu(actions);
    const items = (await screen.findAllByRole("menuitem")).map((m) => m.textContent?.trim());
    for (const banned of ["Edit", "Export", "Delete", "Submit", "Cancel", "Add Tags"]) expect(items).not.toContain(banned);
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
  });

  it("LIST.3 Administrator: the ⋯ menu adds List Settings, Customize and the permission entries; Export as report (menu.reportExport) runs export_query on the server", async () => {
    mount("admin");
    await ready();
    openMenu(within(list()).getByRole("button", { name: "More actions" }));
    const names = (await screen.findAllByRole("menuitem")).map((m) => m.textContent?.trim() ?? "");
    for (const n of ["Import", "Export", "Export as report", "User Permissions", "Role Permissions Manager", "Customize", "List Settings"]) expect(names.some((x) => x.includes(n))).toBe(true);
    fireEvent.click(screen.getByRole("menuitem", { name: /Export as report/ }));
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("button", { name: /Download|Export/ }));
    await waitFor(() => expect(calls("frappe.desk.reportview.export_query").length).toBeGreaterThan(0));
  });

  it("LIST.4 Report export toggle off → no Export as report (the default of the component)", async () => {
    mount("admin");
    await ready();
    toggle("reportExport", "Off");
    await ready();
    openMenu(within(list()).getByRole("button", { name: "More actions" }));
    await screen.findAllByRole("menuitem");
    expect(screen.queryByRole("menuitem", { name: /Export as report/ })).toBeNull();
    expect(screen.getByRole("menuitem", { name: /^\s*Export\s*$/ })).toBeTruthy();
  });

  it("LIST.5 data state = transport: Loading keeps the skeleton, Empty shows the DS empty state, Error 500 / 403 the DS error state", async () => {
    mount();
    await ready();
    dataState("Loading");
    await waitFor(() => expect(list().getAttribute("data-list-state")).toBe("loading"));
    await new Promise((r) => setTimeout(r, 400));
    // nothing answered (one-hour latency): the list's loading rows stay, no data row, no total yet
    expect(list().querySelectorAll("tbody tr[aria-hidden]").length).toBeGreaterThan(0);
    expect(rows()).toHaveLength(0);
    expect(within(list()).queryByText("Chiller not cooling on floor 3")).toBeNull();
    dataState("Empty");
    expect(await within(list()).findByText(/You haven't created a Service Request yet/)).toBeTruthy();
    expect(within(list()).getByRole("button", { name: /Create your first Service Request/ })).toBeTruthy();
    dataState("Error");
    expect(await within(list()).findByText(/Internal Server Error/)).toBeTruthy();
    expect(within(list()).getByRole("button", { name: /Retry|Try again/ })).toBeTruthy();
    toggle("errorStatus", "403");
    // the simulated server's 403 answer (the kit's failing handler for the list reads), shown by the DS error state
    expect(await within(list()).findByText(/You do not have permission to read this document type/)).toBeTruthy();
    expect(calls("frappe.desk.reportview.get").length).toBeGreaterThan(0);
  });

  it("LIST.6 toggles reach the component: page size, layout, sidebar, like, views allowlist", async () => {
    mount();
    await ready();
    expect(within(list()).getByRole("navigation", { name: "Sidebar" })).toBeTruthy();
    expect(within(list()).getByRole("button", { name: "Liked by me" })).toBeTruthy();
    expect(await enabledViews()).toBeGreaterThanOrEqual(5); // List, Report, Kanban, Calendar, Image
    toggle("pageSize", "5");
    await ready(5);
    expect(calls("frappe.desk.reportview.get").at(-1)!.args.page_length).toBe(5);
    toggle("pageSize", "20");
    toggle("layout", "Cards");
    await waitFor(() => expect(list().querySelectorAll("[data-card]").length).toBe(12));
    expect(list().querySelector("table")).toBeNull();
    toggle("layout", "Auto");
    await ready();
    toggle("sidebar", "Off");
    await ready();
    expect(within(list()).queryByRole("navigation", { name: "Sidebar" })).toBeNull();
    toggle("like", "Off");
    await ready();
    expect(within(list()).queryByRole("button", { name: "Liked by me" })).toBeNull();
    toggle("views", "List + Report");
    await ready();
    expect(await enabledViews()).toBe(2);
    toggle("views", "List only");
    await ready();
    expect(await enabledViews()).toBe(1);
  });

  it("LIST.7 selection bar mode, Quick Entry off → the host's full-form route, realtime on / off", async () => {
    mount();
    await ready();
    // realtime on: the server event reloads the list
    fireEvent.click(screen.getByRole("button", { name: /Simulate a server event/ }));
    await within(list()).findByText("Pushed by another user #1", undefined, { timeout: 8000 });
    // realtime off: it does not
    toggle("realtime", "Off");
    await ready(13);
    fireEvent.click(screen.getByRole("button", { name: /Simulate a server event/ }));
    await act(() => new Promise((r) => setTimeout(r, 1200)));
    expect(within(list()).queryByText("Pushed by another user #2")).toBeNull();
    // Quick Entry off
    toggle("quickEntry", "Off");
    await within(list()).findAllByText("Chiller not cooling on floor 3");
    await waitFor(() => expect(list().querySelector("[data-testid=sf-list-add]")).toBeTruthy());
    fireEvent.click(list().querySelector<HTMLElement>("[data-testid=sf-list-add]")!);
    await screen.findByText(/create\.onOpenFullForm/);
    expect(screen.queryByRole("dialog")).toBeNull();
    // bar mode: the actions are buttons in a bar, no Actions menu
    toggle("selectionMode", "Bar");
    await within(list()).findAllByText("Chiller not cooling on floor 3");
    fireEvent.click(within(rows()[0] as HTMLElement).getByRole("checkbox"));
    await waitFor(() => expect(within(list()).getByRole("button", { name: /^Delete/ })).toBeTruthy());
    expect(within(list()).queryByRole("button", { name: "Actions" })).toBeNull();
  });

  it("LIST.8 serverStorage: Server reads List Filter rows / user settings from the simulated server; This browser does not", async () => {
    mount();
    await ready();
    const serverReads = () => site().transport.store.calls.filter((c) => JSON.stringify(c.args).includes("List Filter") || c.method.includes("user_settings")).length;
    await waitFor(() => expect(serverReads()).toBeGreaterThan(0));
    const n = serverReads();
    toggle("serverStorage", "This browser");
    await ready();
    await act(() => new Promise((r) => setTimeout(r, 300)));
    expect(serverReads()).toBe(n);
  });

  it("LIST.9 the Recipe shows the props of the current toggles", async () => {
    mount();
    await ready();
    toggle("selectionMode", "Bar");
    toggle("views", "List + Report");
    toggle("reportExport", "Off");
    const recipe = document.getElementById("ref-list-recipe")!;
    fireEvent.click(within(recipe).getByRole("button", { name: "Show code" }));
    const text = recipe.textContent ?? "";
    expect(text).toContain('selectionMode: "bar"');
    expect(text).toContain('views={["list","report"]}');
    expect(text).toContain("reportExport: false");
    expect(text).toContain('import { FrappeProvider, FrappeViews, createFrappeClient } from "@solvfast/ui/frappe";');
  });

  it("LIST.10 Arabic: the page and the list render RTL with Arabic labels", async () => {
    mount("full", "ar");
    await within(list()).findAllByText("Chiller not cooling on floor 3");
    expect(document.documentElement.dir).toBe("rtl");
    expect(screen.getByRole("region", { name: "عناصر التحكم في الصفحة" })).toBeTruthy();
    expect(screen.getByText(/لم يُوحَّد بعد/)).toBeTruthy();
  });
});
