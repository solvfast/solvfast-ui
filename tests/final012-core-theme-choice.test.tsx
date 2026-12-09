/**
 * 0.12.0 final consolidation — dedup "Theme choice in Navbar overflow vs ThemeChoiceItems".
 * The phone top bar's ⋯ menu (showThemeToggle="with-auto") offers the theme through the one ThemeChoiceItems (radio
 * items, aria-checked) — as the desktop theme menu and the App Switcher do — instead of three plain items whose label
 * carried a " ✓". The ⋯ menu keeps its order (app actions, language, theme) and its separator rule; the default
 * showThemeToggle (true: one "Toggle theme" item) is unchanged.
 */
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { Navbar, ThemeProvider, useTheme, type HeaderAction } from "../src";

function phone() {
  window.matchMedia = ((q: string) => {
    const m = /(not all and )?\(min-width: (\d+)px\)/.exec(q);
    const hit = m ? 390 >= Number(m[2]) : false;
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
const openMenu = (el: HTMLElement) => { fireEvent.pointerDown(el, { button: 0, ctrlKey: false, pointerType: "mouse" }); fireEvent.keyDown(el, { key: "Enter" }); };
function Pref() { const { themePreference } = useTheme(); return <span data-testid="pref">{themePreference}</span>; }

const share: HeaderAction[] = [{ id: "share", label: "Share", onSelect: () => {} }];

describe("FINAL.theme — one theme choice in every shell menu", () => {
  it("FINAL.theme.1 phone ⋯: Light · Dark · Automatic are radio items (checked = the preference), no ' ✓' text", async () => {
    phone();
    render(<ThemeProvider storageKeys={null} defaultTheme="dark"><Navbar title="T" showThemeToggle="with-auto" overflowActions={share} /><Pref /></ThemeProvider>);
    openMenu(screen.getByRole("button", { name: "More actions" }));
    const radios = await screen.findAllByRole("menuitemradio");
    expect(radios.map((r) => r.textContent)).toEqual(["Light", "Dark", "Automatic (system)"]);
    expect(radios.map((r) => r.getAttribute("aria-checked"))).toEqual(["false", "true", "false"]);
    expect(document.body.textContent).not.toContain("✓");
    // order kept: app action, language, then the theme choice
    const items = screen.getAllByRole("menuitem").map((i) => i.textContent);
    expect(items).toEqual(["Share", "Toggle language"]);
    fireEvent.click(radios[0]!);
    expect(screen.getByTestId("pref").textContent).toBe("light");
  });

  it("FINAL.theme.2 separator rule kept: a line before the theme only when app actions precede it and there is no language item", async () => {
    phone();
    const { unmount } = render(<ThemeProvider storageKeys={null}><Navbar title="T" showThemeToggle="with-auto" showLanguageToggle={false} overflowActions={share} /></ThemeProvider>);
    openMenu(screen.getByRole("button", { name: "More actions" }));
    await screen.findAllByRole("menuitemradio");
    expect(document.querySelectorAll('[role="menu"] [role="separator"]').length).toBe(1);
    unmount();
    render(<ThemeProvider storageKeys={null}><Navbar title="T" showThemeToggle="with-auto" showLanguageToggle={false} /></ThemeProvider>);
    openMenu(screen.getByRole("button", { name: "More actions" }));
    await screen.findAllByRole("menuitemradio");
    expect(document.querySelectorAll('[role="menu"] [role="separator"]').length).toBe(0);
  });

  it("FINAL.theme.3 default showThemeToggle (true) unchanged: one 'Toggle theme' item, no radios", async () => {
    phone();
    render(<ThemeProvider storageKeys={null}><Navbar title="T" /></ThemeProvider>);
    openMenu(screen.getByRole("button", { name: "More actions" }));
    expect(await screen.findByRole("menuitem", { name: "Toggle theme" })).toBeTruthy();
    expect(screen.queryAllByRole("menuitemradio")).toHaveLength(0);
  });

  it("FINAL.theme.4 one implementation: Navbar builds no theme items of its own (ThemeChoiceItems in the desktop menu, the phone ⋯ and the App Switcher)", () => {
    const nav = readFileSync(`${process.cwd()}/src/shell/Navbar.tsx`, "utf8");
    expect(nav).not.toMatch(/theme-light|themeLight|" ✓"/);
    expect(nav.match(/<ThemeChoiceItems \/>/g)?.length).toBe(2);
    expect(readFileSync(`${process.cwd()}/src/shell/AppSwitcher.tsx`, "utf8")).toContain("<ThemeChoiceItems />");
  });
});
