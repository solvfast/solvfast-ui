/**
 * 0.11.0 final acceptance — global UI permission audit (owner task §5.7 "Global UI", §6.10, §6.14). integration(jsdom),
 * SIMULATED boot data. Hiding a navigation item is UX only: the routes stay server-authorized (LIST.md).
 *
 * Contract: hidden / unpermitted navigation items and empty groups / sections are not drawn — Sidebar, MobileNav (bar +
 * More sheet), AppShell title / breadcrumb trail, App Switcher (no empty sections; no trigger with nothing); the
 * assistant launcher exists only when the boot announces one; the shell panels hold focus (Tab), close on Esc and give
 * focus back; awesome-bar rows come only from the boot's permission lists.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { act, cleanup, configure, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { ThemeProvider } from "../src";
import { AppShell } from "../src/shell/AppShell";
import { AppSwitcher } from "../src/shell/AppSwitcher";
import { MobileNav } from "../src/shell/MobileNav";
import { Sidebar } from "../src/shell/Sidebar";
import { NotificationPanel } from "../src/shell/NotificationPanel";
import { AssistantLauncher, readShellAssistant } from "../src/shell/AssistantLauncher";
import { visibleNavItems, type NavItem } from "../src/shell/nav";
import { awesomeBarItems } from "../src/frappe/search/awesomebar";

let phone = false;
beforeAll(() => {
  configure({ asyncUtilTimeout: 3000 });
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  const proto = Element.prototype as unknown as Record<string, unknown>;
  for (const m of ["scrollIntoView", "setPointerCapture", "releasePointerCapture"]) proto[m] ??= () => {};
  proto.hasPointerCapture ??= () => false;
  window.matchMedia = ((q: string) => ({ matches: /min-width:\s*(768|1024)px/.test(q) ? (q.startsWith("not") ? phone : !phone) : false, media: q,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;
  globalThis.requestAnimationFrame ??= ((cb: FrameRequestCallback) => setTimeout(() => cb(0), 0)) as never;
});
beforeEach(() => { phone = false; (globalThis as { __sf_boot?: unknown }).__sf_boot = undefined; });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const wrap = (node: React.ReactNode) => render(<ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}>{node}</ThemeProvider>);

/** A boot-shaped tree: Finance is not permitted, "Admin" holds only an unpermitted child, Reports is a section whose only
 *  child is hidden. */
const NAV: NavItem[] = [
  { id: "home", label: "Home", href: "/home" },
  { id: "tickets", label: "Tickets", href: "/tickets", permitted: true },
  { id: "finance", label: "Finance", href: "/finance", permitted: false },
  { id: "admin", label: "Admin", children: [{ id: "roles", label: "Roles", href: "/admin/roles", permitted: false }] },
  { id: "reports", label: "Reports", section: true, children: [{ id: "r1", label: "Secret report", href: "/reports/secret", hidden: true }] },
  { id: "ops", label: "Operations", children: [{ id: "q", label: "Queues", href: "/ops/queues" }, { id: "unk", label: "Unknown module", href: "/ops/unk", permitted: "unknown" }] },
];
const HIDDEN = ["Finance", "Admin", "Roles", "Reports", "Secret report", "Unknown module"];

describe("FINAL-SHELL navigation visibility (one rule: visibleNavItems)", () => {
  it("drops unpermitted / unknown / hidden items and empty groups or sections; keeps a group with an href", () => {
    const out = visibleNavItems(NAV);
    expect(out.map((i) => i.id)).toEqual(["home", "tickets", "ops"]);
    expect(out[2].children!.map((c) => c.id)).toEqual(["q"]);
    expect(visibleNavItems([{ id: "g", label: "G", href: "/g", children: [{ id: "x", label: "X", href: "/x", permitted: false }] }]).map((i) => i.id)).toEqual(["g"]);
    expect(visibleNavItems(undefined)).toEqual([]);
  });

  it("Sidebar (desktop): hidden modules, empty groups and empty section headings are absent", () => {
    wrap(<Sidebar brand={{ name: "App" }} items={NAV} currentPath="/home" onNavigate={() => {}} collapsed={false} onCollapsedChange={() => {}} />);
    for (const label of HIDDEN) expect(screen.queryByText(label)).toBeNull();
    expect(screen.getByText("Tickets")).toBeTruthy();
    expect(screen.getByText("Operations")).toBeTruthy();
  });

  it("MobileNav (phone): hidden items absent from the bar AND the More sheet", async () => {
    phone = true;
    wrap(<MobileNav items={NAV} currentPath="/home" onNavigate={() => {}} maxItems={1} />);
    for (const label of HIDDEN) expect(screen.queryByText(label)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /More/ }));
    const sheet = await screen.findByRole("dialog");
    for (const label of HIDDEN) expect(within(sheet).queryByText(label)).toBeNull();
    expect(within(sheet).getByText("Queues")).toBeTruthy();
  });

  it("MobileNav `primary` cannot bring an unpermitted item back into the bar", () => {
    phone = true;
    wrap(<MobileNav items={NAV} primary={[NAV[2], NAV[1]]} currentPath="/home" onNavigate={() => {}} />);
    expect(screen.queryByText("Finance")).toBeNull();
    expect(screen.getAllByText("Tickets").length).toBeGreaterThan(0);
  });

  it("AppShell: the page title / trail never names a hidden module, even on its route (direct URL)", () => {
    wrap(<AppShell brand={{ name: "App" }} items={NAV} currentPath="/finance" onNavigate={() => {}}><p>page</p></AppShell>);
    expect(screen.queryByText("Finance")).toBeNull();
  });
});

describe("FINAL-SHELL App Switcher", () => {
  const open = async () => { fireEvent.keyDown(screen.getByRole("button", { name: /menu/i }), { key: "Enter" }); return screen.findByRole("menu"); };
  it("unpermitted apps are not listed; a section or group left empty draws no heading", async () => {
    wrap(<AppSwitcher onNavigate={() => {}} showThemeToggle={false} sections={[
      { title: "Business", items: [{ id: "crm", name: "CRM", href: "/crm", permitted: true }, { id: "hr", name: "HR", href: "/hr", permitted: false }] },
      { title: "Admin apps", items: [{ id: "setup", name: "Setup", href: "/setup", permitted: false }] },
      { title: "Grouped", groups: [{ label: "Hidden group", items: [{ id: "x", name: "X", href: "/x", hidden: true }] }] },
    ]} />);
    const menu = await open();
    fireEvent.keyDown(within(menu).getByRole("menuitem", { name: /Workspace/ }), { key: "ArrowRight" });
    await waitFor(() => expect(screen.getByText("CRM")).toBeTruthy());
    for (const t of ["HR", "Setup", "Admin apps", "Grouped", "Hidden group", "X"]) expect(screen.queryByText(t)).toBeNull();
  });
  it("nothing to offer (no app, no home, no theme, no exit): no trigger at all", () => {
    wrap(<AppSwitcher onNavigate={() => {}} showThemeToggle={false} sections={[{ title: "S", items: [{ id: "a", name: "A", href: "/a", permitted: false }] }]} />);
    expect(screen.queryByRole("button", { name: /menu/i })).toBeNull();
  });
});

describe("FINAL-SHELL assistant launcher", () => {
  it("absent unless the boot announces an assistant; a malformed announcement grants nothing", () => {
    wrap(<AppShell brand={{ name: "App" }} items={NAV} currentPath="/home" onNavigate={() => {}}><p>page</p></AppShell>);
    expect(document.querySelector("[data-assistant-launcher]")).toBeNull();
    expect(readShellAssistant({ url: "https://evil.example/x" })).toBeUndefined();
    expect(readShellAssistant({ url: "//evil.example/x" })).toBeUndefined();
    expect(readShellAssistant(true)).toBeUndefined();
    cleanup();
    (globalThis as { __sf_boot?: unknown }).__sf_boot = { assistant: { url: "/ai/panel" } };
    wrap(<AppShell brand={{ name: "App" }} items={NAV} currentPath="/home" onNavigate={() => {}}><p>page</p></AppShell>);
    expect(document.querySelector("[data-assistant-launcher]")).toBeTruthy();
  });

  it("panel: focus moves to Close, Tab stays inside, Esc closes and focus returns to the launcher", async () => {
    wrap(<><button type="button">outside</button><AssistantLauncher assistant={{ url: "/ai/panel" }} /></>);
    fireEvent.click(document.querySelector<HTMLElement>("[data-assistant-launcher]")!);
    const close = await waitFor(() => { const el = document.querySelector<HTMLElement>("[data-assistant-close]"); expect(el).toBeTruthy(); return el!; });
    await waitFor(() => expect(document.activeElement).toBe(close));
    // Shift+Tab from Close wraps to the frame; tabbing out of the frame lands on the sentinel, which sends focus to Close
    fireEvent.keyDown(document, { key: "Tab", shiftKey: true });
    expect(document.activeElement?.tagName).toBe("IFRAME");
    act(() => document.querySelector<HTMLElement>("[data-focus-sentinel]")!.focus());
    expect(document.activeElement).toBe(close);
    // focus the user moves to the page on purpose is NOT stolen back (no fight with other focus managers)
    act(() => screen.getByRole("button", { name: "outside" }).focus());
    expect(document.activeElement?.textContent).toBe("outside");
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(document.querySelector("[data-assistant-launcher]")).toBeTruthy());
    await waitFor(() => expect(document.activeElement).toBe(document.querySelector("[data-assistant-launcher]")));
  });
});

describe("FINAL-SHELL notification panel (own notifications only — the host passes them)", () => {
  it("Tab wraps inside the open panel; Esc returns focus to the bell", async () => {
    wrap(<><button type="button">outside</button><NotificationPanel items={[{ id: "1", body: "Deal assigned to you", at: Date.now(), read: false }]} /></>);
    const bell = screen.getByRole("button", { name: /Notifications|unread/ });
    fireEvent.click(bell);
    const panel = await screen.findByRole("dialog", { name: "Notifications" });
    const buttons = within(panel).getAllByRole("button").filter((b) => !(b as HTMLButtonElement).disabled);
    act(() => buttons[buttons.length - 1].focus());
    fireEvent.keyDown(document, { key: "Tab" });
    expect(document.activeElement).toBe(within(panel).getAllByRole("button").filter((b) => !(b as HTMLButtonElement).disabled)[0]);
    fireEvent.keyDown(document, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Notifications" })).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(bell));
  });
});

describe("FINAL-SHELL awesome bar rows come only from the boot's permission lists", () => {
  it("New / List / Report rows only for can_create / can_read / can_get_report DocTypes", () => {
    const boot = { can_read: ["Ticket"], can_create: [] as string[], can_search: ["Ticket"], can_get_report: [] as string[] };
    const rows = awesomeBarItems("ticket", { boot } as never).map((r) => `${r.label ?? ""} ${String((r as { value?: unknown }).value ?? "")}`).join("\n");
    expect(rows).toMatch(/Ticket/);
    expect(awesomeBarItems("payroll", { boot } as never).some((r) => /Payroll/i.test(String(r.label)))).toBe(false);
    const created = awesomeBarItems("new ticket", { boot } as never).filter((r) => /new/i.test(String(r.label)) && /Ticket/.test(String(r.label)));
    expect(created).toHaveLength(0); // no can_create → no "New Ticket"
  });
});
