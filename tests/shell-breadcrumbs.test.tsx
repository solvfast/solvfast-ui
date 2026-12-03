// AppShell `breadcrumbs` (0.11.0-dev.13): the menu path before the top bar's title, and a record page's own last step.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { cleanup, fireEvent, render, waitFor, within } from "@testing-library/react";
import { AppShell, ShellCrumbContext, ThemeProvider, useShellCrumb, useShellCrumbHost, type NavItem } from "../src";

const html = document.documentElement;
beforeEach(() => { localStorage.clear(); html.className = ""; ["data-theme", "lang", "dir"].forEach((a) => html.removeAttribute(a)); });
afterEach(cleanup);

const ITEMS: NavItem[] = [
  { id: "home", href: "/app/home", label: "Home" },
  {
    id: "sales", href: "/app/sales", label: { en: "Sales", ar: "المبيعات" },
    children: [{ id: "leads", href: "/app/sales/leads", label: { en: "Leads", ar: "العملاء المحتملون" } }],
  },
];

function Record({ title }: { title: string }) {
  useShellCrumb(title);
  return <p>record</p>;
}

function mount(path: string, opts: { breadcrumbs?: boolean; language?: "en" | "ar"; page?: React.ReactNode } = {}) {
  const nav = vi.fn();
  const view = render(
    <ThemeProvider defaultLanguage={opts.language ?? "en"} storageKeys={null}>
      <AppShell brand={{ name: "Acme" }} items={ITEMS} currentPath={path} onNavigate={nav} breadcrumbs={opts.breadcrumbs}
        assistant={false} documentTitle={false} collapsedStorageKey={null}>
        {opts.page ?? <p>page</p>}
      </AppShell>
    </ThemeProvider>,
  );
  const trail = () => view.container.querySelector<HTMLElement>("[data-shell-breadcrumbs]");
  const steps = () => [...(trail()?.querySelectorAll("li:not([role=presentation])") ?? [])].map((li) => li.textContent);
  const h1 = () => view.container.querySelector("h1")?.textContent;
  return { nav, trail, steps, h1 };
}

describe("AppShell breadcrumbs", () => {
  it("is off by default: no trail, and a record's crumb does not change the title", () => {
    const s = mount("/app/sales/leads/L-1", { page: <Record title="Acme Corp" /> });
    expect(s.trail()).toBeNull();
    expect(s.h1()).toBe("Leads");
  });

  it("a list page: the menu path before its title, each step a link", () => {
    const s = mount("/app/sales/leads", { breadcrumbs: true });
    expect(s.steps()).toEqual(["Sales"]);
    expect(s.h1()).toBe("Leads");
    fireEvent.click(within(s.trail()!).getByRole("button", { name: "Sales" }));
    expect(s.nav).toHaveBeenCalledWith("/app/sales", ITEMS[1]);
  });

  it("a top-level page has no trail", () => {
    expect(mount("/app/home", { breadcrumbs: true }).trail()).toBeNull();
  });

  it("a record page: its list becomes a step and the record's title is last", async () => {
    const s = mount("/app/sales/leads/L-1", { breadcrumbs: true, page: <Record title="Acme Corp" /> });
    await waitFor(() => expect(s.h1()).toBe("Acme Corp"));
    expect(s.steps()).toEqual(["Sales", "Leads"]);
    fireEvent.click(within(s.trail()!).getByRole("button", { name: "Leads" }));
    expect(s.nav).toHaveBeenCalledWith("/app/sales/leads", ITEMS[1].children![0]);
  });

  it("Arabic labels", () => {
    const s = mount("/app/sales/leads", { breadcrumbs: true, language: "ar" });
    expect(s.steps()).toEqual(["المبيعات"]);
    expect(s.trail()!.getAttribute("aria-label")).toBe("مسار التنقل");
  });
});

describe("an app's own shell", () => {
  it("collects the crumb a page publishes through the exported host", async () => {
    function Shell({ children }: { children: React.ReactNode }) {
      const [crumb, api] = useShellCrumbHost();
      return (
        <>
          <h1>{typeof crumb === "string" ? crumb : crumb?.en ?? "none"}</h1>
          <ShellCrumbContext.Provider value={api}>{children}</ShellCrumbContext.Provider>
        </>
      );
    }
    const view = render(<Shell><Record title="Acme Corp" /></Shell>);
    await waitFor(() => expect(view.container.querySelector("h1")?.textContent).toBe("Acme Corp"));
    view.rerender(<Shell>{null}</Shell>);
    await waitFor(() => expect(view.container.querySelector("h1")?.textContent).toBe("none"));
  });
});
