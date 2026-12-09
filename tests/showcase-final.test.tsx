/**
 * 0.12.0 final consolidation (§5) — the Showcase:
 *  - SHOWCASE.final.sidebar: no separate legacy Frappe sidebar entry; the former #frappe-form-sidebar page and its
 *    #p36b-social part are parts of #desk-form, still INTERACTIVE (the session switch changes what the simulated server
 *    lets the sidebar do; Like toggles on the simulator; the Core FormSidebar renders the host's tags);
 *  - SHOWCASE.final.helpers: the shared RequestLog (one implementation; methods / max / truncate / label) and LiveField.
 */
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { ThemeProvider } from "../src";
import { DeskFormPage } from "../showcase/src/pages/reference/desk-form";
import { RequestLog } from "../showcase/src/pages/reference/shared";
import { LiveField, Pane, COMPLETENESS_VARIANT } from "../showcase/src/pages/frappe/shared";
import { Out } from "../showcase/src/doc/Doc";
import { COMPAT } from "../showcase/src/doc/compat";
import { GROUPS, PAGES } from "../showcase/src/routes";
import { pin, resolveAddress } from "../showcase/src/App";

beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  const proto = Element.prototype as unknown as Record<string, unknown>;
  for (const m of ["scrollIntoView", "setPointerCapture", "releasePointerCapture"]) proto[m] ??= () => {};
  proto.hasPointerCapture ??= () => false;
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;
});
afterEach(() => { cleanup(); localStorage.clear(); });

const wrap = (node: React.ReactNode) => <ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}>{node}</ThemeProvider>;

describe("SHOWCASE.final.sidebar the Desk sidebar is a part of #desk-form (no separate legacy sidebar entry)", () => {
  it("SHOWCASE.final.sidebar.1 no route, no nav item; the old addresses open the parts inside #desk-form", () => {
    expect(PAGES.map((p) => p.id)).not.toContain("frappe-form-sidebar");
    expect(GROUPS.flatMap((g) => g.pages.map((p) => p.title.en)).some((t) => /sidebar/i.test(t))).toBe(false);
    expect(COMPAT["frappe-form-sidebar"]).toMatchObject({ page: "desk-form", inner: "frappe-form-sidebar" });
    expect(COMPAT["p36b-social"]).toMatchObject({ page: "desk-form", inner: "p36b-social" });
    expect(resolveAddress("frappe-form-sidebar")).toEqual(["desk-form", "frappe-form-sidebar"]);
    expect(resolveAddress("p36b-social")).toEqual(["desk-form", "p36b-social"]);
  });

  it("SHOWCASE.final.sidebar.2 the parts render on #desk-form and stay interactive (session switch, Like, Core FormSidebar)", async () => {
    const { container } = render(wrap(<DeskFormPage />));
    const sidebar = container.querySelector<HTMLElement>("#frappe-form-sidebar")!;
    const social = container.querySelector<HTMLElement>("#p36b-social")!;
    expect(sidebar).toBeTruthy();
    expect(social).toBeTruthy();
    // the simulated Travel Request sidebar: its stored attachment and tag
    expect(await within(sidebar).findByText("itinerary.pdf")).toBeTruthy();
    expect(await within(sidebar).findByText("offsite")).toBeTruthy();
    // the session switch reaches the simulated server: the Sales User only reads → no Attach
    await waitFor(() => expect(within(sidebar).queryAllByRole("button", { name: /^Attach/ }).length).toBeGreaterThan(0));
    fireEvent.click(within(sidebar).getByRole("radio", { name: "Sales User" }));
    await waitFor(() => expect(within(sidebar).queryAllByRole("button", { name: /^Attach/ })).toHaveLength(0));
    expect(await within(sidebar).findByText("itinerary.pdf")).toBeTruthy();
    // the Core FormSidebar (no Frappe): the host's tags
    const before = within(sidebar).queryAllByText("design").length;
    expect(before).toBeGreaterThan(0);
    // the social part: Like on the simulator flips the heart
    const like = await within(social).findByRole("button", { name: "Like" });
    expect(like.getAttribute("aria-pressed")).toBe("false");
    await act(async () => { fireEvent.click(like); });
    await waitFor(() => expect(within(social).getByRole("button", { name: "Like" }).getAttribute("aria-pressed")).toBe("true"));
    expect(within(social).getByRole("textbox", { name: "Comment" })).toBeTruthy();
  });
});

describe("SHOWCASE.final.helpers one copy of each Showcase helper", () => {
  const site = { transport: { store: { calls: [
    { method: "a.one", args: { x: "1".repeat(50) } }, { method: "frappe.desk.form.load.getdoctype", args: {} }, { method: "b.two", args: { y: 2 } },
  ] } } };
  it("SHOWCASE.final.helpers.1 RequestLog: newest first; filter / methods / max / truncate / label", () => {
    const { unmount } = render(wrap(<RequestLog site={site} filter={(m) => !m.includes("getdoctype")} />));
    const text = () => screen.getByTestId("request-log").textContent ?? "";
    expect(text()).toContain("SIMULATED server calls (newest first):");
    expect(text().indexOf("b.two")).toBeLessThan(text().indexOf("a.one"));
    expect(text()).not.toContain("getdoctype");
    unmount();
    render(wrap(<RequestLog site={site} methods={["a.one"]} max={6} truncate={20} label="SIMULATED requests (newest first):" />));
    expect(text()).toContain("SIMULATED requests (newest first):");
    expect(text()).toContain('a.one {"x":"11111111111111…');
    expect(text()).not.toContain("b.two");
  });

  it("SHOWCASE.final.helpers.2 LiveField: the stored value under the field; follow re-reads initial; Pane / Out / badge map", () => {
    const df = { fieldname: "n", fieldtype: "Data", label: "Name" } as never;
    const { rerender } = render(wrap(<LiveField df={df} initial="a" follow />));
    expect(screen.getByText('value: "a"')).toBeTruthy();
    rerender(wrap(<LiveField df={df} initial="b" follow />));
    expect(screen.getByText('value: "b"')).toBeTruthy();
    cleanup();
    const { container } = render(wrap(<><Pane theme="dark" language="ar" title="t">x</Pane><Out className="mt-4">out</Out></>));
    expect(container.querySelector('[data-ft-pane="ar-dark"]')).toBeTruthy();
    expect(screen.getByText("out").className).toContain("mt-4");
    expect(COMPLETENESS_VARIANT).toEqual({ COMPLETE: "success", PARTIAL: "warning", MISSING: "destructive", "n/a": "outline" });
  });
});

describe("SHOWCASE.final.pin an address keeps its section in place only until the reader acts", () => {
  it("SHOWCASE.final.pin.1 a resize re-scrolls to the anchor; after a click (pointerdown), a wheel or a key it no longer does", () => {
    const callbacks: Array<() => void> = [];
    const RO = globalThis.ResizeObserver;
    globalThis.ResizeObserver = class { live = true; constructor(cb: () => void) { callbacks.push(() => { if (this.live) cb(); }); } observe() {} unobserve() {} disconnect() { this.live = false; } } as unknown as typeof ResizeObserver;
    const el = document.createElement("div"); el.id = "pin-target"; document.body.appendChild(el);
    let scrolls = 0; el.scrollIntoView = () => { scrolls++; };
    try {
      for (const ev of ["pointerdown", "wheel", "keydown"]) {
        callbacks.length = 0; scrolls = 0;
        pin("pin-target");
        const ro = callbacks[0];
        ro(); expect(scrolls).toBe(1); // content loading above: kept in place
        window.dispatchEvent(new Event(ev));
        ro(); ro(); expect(scrolls).toBe(1); // the reader acted: no more re-scrolls
      }
    } finally { el.remove(); globalThis.ResizeObserver = RO; }
  });
});
