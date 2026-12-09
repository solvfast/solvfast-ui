/**
 * 0.12.0-record.5 (visual) §7.7: the top bar's title on a page the user's menu does not list.
 * Root cause: AppShell titled the page with `deepestActive(visible menu)` and `pathMatches` lets a home / base item
 * (`/`, `/crm`) match EVERY path under it, so a billing user on /requests (not in a billing menu) saw "Home" (the first
 * nav item); with no such item it fell back to the brand, never the page's name. Fix: `titleItem` (src/shell/nav.ts)
 * ignores a mere "under the base" match, and an additive `routes` prop names the app's other known pages (same
 * visibility rule: hidden / unpermitted entries name nothing). integration(jsdom).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { cleanup, render } from "@testing-library/react";
import { AppShell, PageHeader, ThemeProvider, useShellCrumb, type NavItem } from "../src";
import { titleItem } from "../src/shell/nav";

const html = document.documentElement;
beforeEach(() => { localStorage.clear(); html.className = ""; ["data-theme", "lang", "dir"].forEach((a) => html.removeAttribute(a)); });
afterEach(cleanup);

/** a billing profile's menu: Home at the app's base, Invoices; Service Requests is not in it */
const BILLING: NavItem[] = [
  { id: "home", href: "/crm", label: "Home" },
  { id: "invoices", href: "/crm/invoices", label: "Invoices" },
];
const ROUTES: NavItem[] = [
  { id: "requests", href: "/crm/requests", label: { en: "Service Requests", ar: "طلبات الخدمة" } },
  { id: "finance", href: "/crm/finance", label: "Finance", permitted: false },
  { id: "secret", href: "/crm/secret", label: "Secret", hidden: true },
];

function Crumb({ title }: { title: string }) { useShellCrumb(title); return <p>record</p>; }

function mount(path: string, o: { items?: NavItem[]; routes?: NavItem[]; title?: string; page?: React.ReactNode; breadcrumbs?: boolean; language?: "en" | "ar" } = {}) {
  const view = render(
    <ThemeProvider defaultLanguage={o.language ?? "en"} storageKeys={null}>
      <AppShell brand={{ name: "Acme CRM" }} items={o.items ?? BILLING} routes={o.routes} currentPath={path} onNavigate={vi.fn()} title={o.title}
        breadcrumbs={o.breadcrumbs} assistant={false} documentTitle={false} collapsedStorageKey={null}>
        {o.page ?? <p>page</p>}
      </AppShell>
    </ThemeProvider>,
  );
  return {
    h1: () => view.container.querySelector("h1")?.textContent,
    steps: () => [...(view.container.querySelector("[data-shell-breadcrumbs]")?.querySelectorAll("li:not([role=presentation])") ?? [])].map((li) => li.textContent),
  };
}

describe("R5-VIS-2 AppShell title for a page outside the menu (§7.7)", () => {
  it("a billing user on /crm/requests (not in the menu): never the first nav item (Home); the brand without routes", () => {
    expect(mount("/crm/requests").h1()).toBe("Acme CRM");
    expect(mount("/crm/requests/SR-0001").h1()).toBe("Acme CRM");
  });

  it("with `routes`: the page's own name, in the user's language; a record under it keeps its list's title", () => {
    expect(mount("/crm/requests", { routes: ROUTES }).h1()).toBe("Service Requests");
    expect(mount("/crm/requests", { routes: ROUTES, language: "ar" }).h1()).toBe("طلبات الخدمة");
    expect(mount("/crm/requests/SR-0001", { routes: ROUTES }).h1()).toBe("Service Requests");
  });

  it("permission handling kept: an unpermitted or hidden route names nothing (brand), even on its direct URL", () => {
    for (const p of ["/crm/finance", "/crm/secret"]) {
      const s = mount(p, { routes: ROUTES });
      expect(s.h1()).toBe("Acme CRM");
    }
    expect(document.body.textContent).not.toMatch(/Finance|Secret/);
  });

  it("menu pages unchanged: Home on its own path, a menu page, a record under a menu list, a root `/` home", () => {
    expect(mount("/crm").h1()).toBe("Home");
    expect(mount("/crm/invoices").h1()).toBe("Invoices");
    expect(mount("/crm/invoices/INV-1").h1()).toBe("Invoices");
    const root: NavItem[] = [{ id: "h", href: "/", label: "Home" }, { id: "t", href: "/tickets", label: "Tickets" }];
    expect(mount("/", { items: root }).h1()).toBe("Home");
    expect(mount("/requests", { items: root }).h1()).toBe("Acme CRM");
    expect(mount("/requests", { items: root, routes: [{ id: "r", href: "/requests", label: "Requests" }] }).h1()).toBe("Requests");
    // a flat list whose sub-page is a sibling item: a record under the list still takes the list's title
    const flat: NavItem[] = [{ id: "r", href: "/requests", label: "Requests" }, { id: "n", href: "/requests/new", label: "New request" }, { id: "t", href: "/tasks", label: "Tasks" }];
    expect(mount("/requests/SR-1", { items: flat }).h1()).toBe("Requests");
    expect(mount("/requests/new", { items: flat }).h1()).toBe("New request");
  });

  it("the menu wins a tie with `routes`; the fixed title, a PageHeader and a published crumb still win over both", () => {
    expect(mount("/crm/invoices", { routes: [{ id: "x", href: "/crm/invoices", label: "Other" }] }).h1()).toBe("Invoices");
    expect(mount("/crm/requests", { routes: ROUTES, title: "Fixed" }).h1()).toBe("Fixed");
    expect(mount("/crm/requests", { routes: ROUTES, page: <PageHeader title="Requests board" /> }).h1()).toBe("Requests board");
    expect(mount("/crm/requests/SR-0001", { routes: ROUTES, breadcrumbs: true, page: <Crumb title="SR-0001" /> }).h1()).toBe("SR-0001");
  });

  it("breadcrumbs stay on the visible menu: a route page under a visible parent lists the parent as a step", () => {
    const items: NavItem[] = [{ id: "s", href: "/settings", label: "Settings", children: [{ id: "u", href: "/settings/users", label: "Users" }] }];
    const s = mount("/settings/billing", { items, routes: [{ id: "b", href: "/settings/billing", label: "Billing" }], breadcrumbs: true });
    expect(s.h1()).toBe("Billing");
    expect(s.steps()).toEqual(["Settings"]);
  });

  it("titleItem (pure): menu-only, routes, base exclusion", () => {
    expect(titleItem(BILLING, "/crm/requests")).toBeUndefined();
    expect(titleItem(BILLING, "/crm/requests", ROUTES)?.id).toBe("requests");
    expect(titleItem(BILLING, "/crm/finance", ROUTES)).toBeUndefined();
    expect(titleItem([{ id: "only", href: "/crm", label: "Only" }], "/crm/x")?.id).toBe("only"); // a lone item is no base
  });
});
