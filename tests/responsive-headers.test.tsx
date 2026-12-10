/** R3 RESPLAYOUT — phone headers (PageHeader, Navbar / AppShell, RecordPage) in jsdom with a stubbed matchMedia (L3). */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import {
  AppShell, NavigationProvider, PageHeader, RecordPage, ThemeProvider, createBrowserNavigationAdapter, type HeaderAction,
} from "../src";

function viewport(width: number) {
  window.matchMedia = ((q: string) => {
    const m = /(not all and )?\(min-width: (\d+)px\)/.exec(q);
    const hit = m ? width >= Number(m[2]) : false;
    return { media: q, matches: m ? (m[1] ? !hit : hit) : false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false };
  }) as unknown as typeof window.matchMedia;
}
const real = window.matchMedia;
beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  const proto = Element.prototype as unknown as Record<string, unknown>;
  for (const m of ["scrollIntoView", "setPointerCapture", "releasePointerCapture"]) proto[m] ??= () => {};
  proto.hasPointerCapture ??= () => false;
});
afterEach(() => { cleanup(); window.matchMedia = real; });
const wrap = (ui: React.ReactNode, lang: "en" | "ar" = "en") => <ThemeProvider storageKeys={null} defaultLanguage={lang}>{ui}</ThemeProvider>;
const openMenu = (el: HTMLElement) => { fireEvent.pointerDown(el, { button: 0, ctrlKey: false, pointerType: "mouse" }); fireEvent.keyDown(el, { key: "Enter" }); };

describe("PageHeader on a phone", () => {
  const onShare = vi.fn();
  const secondary: HeaderAction[] = [{ id: "share", label: "Share", onSelect: onShare }, { id: "delete", label: "Delete", destructive: true, onSelect: () => {} }];

  it("one line: no Back without a target, primary visible, the rest in ⋯; full title as tooltip", () => {
    viewport(390);
    render(wrap(<PageHeader title="A very long page title that cannot fit" primaryAction={{ label: "New", onSelect: () => {} }} secondaryActions={secondary} />));
    const row = document.querySelector("[data-sf-header=page]")!;
    expect(row.className).toContain("flex-nowrap");
    expect(row.querySelector("[data-header-back]")).toBeNull();
    expect(screen.getByRole("heading", { level: 1 }).getAttribute("title")).toBe("A very long page title that cannot fit");
    expect(screen.getByRole("button", { name: "New" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Share" })).toBeNull();
    openMenu(screen.getByRole("button", { name: "More actions" }));
    fireEvent.click(screen.getByRole("menuitem", { name: "Share" }));
    expect(onShare).toHaveBeenCalled();
  });

  it("Back: shown with a fallbackHref (no provider), and navigates there", () => {
    viewport(390);
    history.replaceState(null, "", "/app/deals/D-1");
    render(wrap(<PageHeader title="Deal" back={{ fallbackHref: "/app/deals" }} />));
    fireEvent.click(screen.getByRole("button", { name: "Back" }));
    expect(location.pathname).toBe("/app/deals");
  });

  it("Back under a NavigationProvider: hidden on the first entry, one history step after an in-app navigation", () => {
    viewport(390);
    history.replaceState(null, "", "/app/home");
    const adapter = createBrowserNavigationAdapter();
    render(wrap(<NavigationProvider adapter={adapter}><PageHeader title="Deal" back={{}} /></NavigationProvider>));
    expect(screen.queryByRole("button", { name: "Back" })).toBeNull();
    act(() => adapter.navigate("/app/deals/D-1"));
    expect(screen.getByRole("button", { name: "Back" })).toBeTruthy();
  });

  it("Arabic: the arrow points right; desktop keeps rc.3 markup with the secondary actions as buttons", () => {
    viewport(390);
    const { unmount } = render(wrap(<PageHeader title="صفقة" onBack={() => {}} />, "ar"));
    expect(screen.getByRole("button", { name: "رجوع" }).querySelector("svg.lucide-arrow-right")).not.toBeNull();
    unmount();
    viewport(1280);
    render(wrap(<PageHeader title="Deal" primaryAction={{ label: "New", onSelect: () => {} }} secondaryActions={secondary} />));
    expect(document.querySelector("[data-sf-header]")).toBeNull();
    expect(screen.getByRole("button", { name: "Share" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "More actions" })).toBeNull();
  });
});

describe("AppShell top bar on a phone", () => {
  const shell = (extra: Partial<React.ComponentProps<typeof AppShell>> = {}) => wrap(
    <AppShell brand={{ name: "Sayr", logoSrc: "/logo.svg" }} items={[{ id: "home", label: "Home", href: "/home" }]} currentPath="/home" onNavigate={() => {}} collapsedStorageKey={null} {...extra}>
      <p>page</p>
    </AppShell>);

  it("language and theme move into ⋯; the search is an icon that expands into a field; Escape closes it", () => {
    viewport(390);
    render(shell({ search: { placeholder: "Search records", onSubmit: () => {} } }));
    const bar = document.querySelector("[data-sf-header=shell]") as HTMLElement;
    expect(within(bar).queryByRole("button", { name: "Toggle language" })).toBeNull();
    fireEvent.click(within(bar).getByRole("button", { name: "Search records" }));
    const box = within(bar).getByRole("searchbox", { name: "Search records" });
    expect(document.activeElement).toBe(box);
    fireEvent.keyDown(box, { key: "Escape" });
    expect(within(bar).queryByRole("searchbox")).toBeNull();
    openMenu(within(bar).getByRole("button", { name: "More actions" }));
    expect(screen.getByRole("menuitem", { name: "Toggle language" })).toBeTruthy();
  });

  it("Back replaces the logo only with a target; never on desktop", () => {
    viewport(390);
    const { unmount } = render(shell());
    expect(screen.queryByRole("button", { name: "Back" })).toBeNull();
    unmount();
    const r2 = render(shell({ back: { fallbackHref: "/home" } }));
    expect(screen.getByRole("button", { name: "Back" })).toBeTruthy();
    r2.unmount();
    viewport(1280);
    render(shell({ back: { fallbackHref: "/home" } }));
    expect(screen.queryByRole("button", { name: "Back" })).toBeNull();
  });
});

describe("RecordPage on a phone", () => {
  it("the rail opens from Details in a bottom sheet; Back is an icon named by its label", () => {
    viewport(390);
    render(wrap(<RecordPage back={{ label: "Back to Deals", onClick: () => {} }} header={<h1>Deal</h1>} aside={<p>Lifecycle card</p>}>body</RecordPage>));
    expect(screen.queryByText("Lifecycle card")).toBeNull();
    expect(screen.getByRole("button", { name: "Back to Deals" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Details" }));
    const sheet = screen.getByRole("dialog");
    expect(within(sheet).getByText("Lifecycle card")).toBeTruthy();
    expect(sheet.className).toContain("sf-bottom-sheet");
  });
  it("phoneAside=stack keeps rc.3's stacking; desktop has the 3 + 1 grid", () => {
    viewport(390);
    const { unmount } = render(wrap(<RecordPage aside={<p>Rail</p>} phoneAside="stack">body</RecordPage>));
    expect(screen.getByText("Rail")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Details" })).toBeNull();
    unmount();
    viewport(1280);
    render(wrap(<RecordPage aside={<p>Rail</p>}>body</RecordPage>));
    expect(screen.getByText("Rail")).toBeTruthy();
    expect(document.querySelector(".lg\\:grid-cols-4")).not.toBeNull();
  });
});

describe("R-Y9 FormSidebar followers / seen-by slots", () => {
  // 0.12.0 final: FormSidebar draws the canonical rail — the slots are its cards, in the record rail's order
  it("drawn in the record rail's order only when given", async () => {
    const { FormSidebar } = await import("../src/record");
    render(wrap(<FormSidebar share={<p>S</p>} followers={<p>F</p>} seenBy={<p>V</p>} likes={<span>L</span>} />));
    const order = [...document.querySelectorAll("[data-record-rail] [data-rail-card]")].map((e) => e.getAttribute("data-rail-card"));
    expect(order).toEqual(["shared", "followers", "seen", "likes"]);
  });
});

describe("no remount across the breakpoint (a phone rotating to landscape)", () => {
  function liveViewport(width: number) {
    let w = width;
    const ls = new Set<() => void>();
    window.matchMedia = ((q: string) => {
      const m = /(not all and )?\(min-width: (\d+)px\)/.exec(q);
      return { media: q, get matches() { const hit = m ? w >= Number(m[2]) : false; return m ? (m[1] ? !hit : hit) : false; },
        addEventListener: (_: string, l: () => void) => ls.add(l), removeEventListener: (_: string, l: () => void) => ls.delete(l), addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false };
    }) as unknown as typeof window.matchMedia;
    return (nw: number) => act(() => { w = nw; for (const l of [...ls]) l(); });
  }
  function Draft() { const [v, setV] = React.useState(""); return <input aria-label="Draft" value={v} onChange={(e) => setV(e.target.value)} />; }
  function Counter() { const [n, setN] = React.useState(0); return <button type="button" onClick={() => setN(n + 1)}>clicked {n}</button>; }

  it("RecordPage keeps header / children / actions state from 390 to 844 and back", () => {
    const resize = liveViewport(390);
    render(wrap(<RecordPage back={{ label: "Back", onClick: () => {} }} actions={<Counter />} header={<Draft />} aside={<p>Rail</p>}>body</RecordPage>));
    fireEvent.change(screen.getByLabelText("Draft"), { target: { value: "half-typed" } });
    fireEvent.click(screen.getByRole("button", { name: "clicked 0" }));
    resize(844);
    expect((screen.getByLabelText("Draft") as HTMLInputElement).value).toBe("half-typed");
    expect(screen.getByRole("button", { name: "clicked 1" })).toBeTruthy();
    expect(screen.getByText("Rail")).toBeTruthy();
    resize(390);
    expect((screen.getByLabelText("Draft") as HTMLInputElement).value).toBe("half-typed");
    expect(screen.queryByText("Rail")).toBeNull();
  });
});
