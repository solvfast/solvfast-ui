/** GAP-15 / E-07 (0.11.0-rc.1): an "Automatic (system)" theme choice, opt-in. `theme` stays the resolved light / dark. */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Navbar, ThemeProvider, useTheme } from "../src";

const html = document.documentElement;
let dark = false;
let listeners: Array<(e: { matches: boolean }) => void> = [];
function installMatchMedia() {
  window.matchMedia = vi.fn().mockImplementation((q: string) => ({
    // rc.4: width queries answer as a desktop viewport (lib/breakpoints.ts asks `(min-width: …)`), so the Navbar is the desktop one
    get matches() { return q.includes("dark") ? dark : /min-width/.test(q) ? !q.startsWith("not") : false; },
    media: q,
    addEventListener: (_: string, l: (e: { matches: boolean }) => void) => listeners.push(l),
    removeEventListener: (_: string, l: (e: { matches: boolean }) => void) => { listeners = listeners.filter((x) => x !== l); },
  })) as unknown as typeof window.matchMedia;
}
const osTurns = (d: boolean) => act(() => { dark = d; for (const l of [...listeners]) l({ matches: d }); });

function Probe() {
  const { theme, themePreference, setThemePreference, toggleTheme } = useTheme();
  return (
    <div>
      <span data-testid="s">{`${theme}|${themePreference}`}</span>
      <button onClick={() => setThemePreference("auto")}>auto</button>
      <button onClick={toggleTheme}>toggle</button>
    </div>
  );
}
const state = () => screen.getByTestId("s").textContent;

beforeEach(() => { localStorage.clear(); html.className = ""; dark = false; listeners = []; installMatchMedia(); });
afterEach(cleanup);

describe("Theme: Automatic (system)", () => {
  it("TA.1 default unchanged: no stored choice → OS theme read once, not followed; preference is the theme", () => {
    dark = true;
    render(<ThemeProvider><Probe /></ThemeProvider>);
    expect(state()).toBe("dark|dark");
    osTurns(false);
    expect(state()).toBe("dark|dark");
    expect(listeners).toHaveLength(0);
  });

  it("TA.2 choosing auto follows the OS, now and later; stored as 'auto'; onThemeChange gets the resolved theme", () => {
    const onTheme = vi.fn(); const onPref = vi.fn();
    render(<ThemeProvider defaultTheme="light" onThemeChange={onTheme} onThemePreferenceChange={onPref}><Probe /></ThemeProvider>);
    dark = true;
    act(() => screen.getByText("auto").click());
    expect(state()).toBe("dark|auto");
    expect(html.classList.contains("dark")).toBe(true);
    expect(localStorage.getItem("sf-theme")).toBe("auto");
    expect(onTheme).toHaveBeenLastCalledWith("dark");
    expect(onPref).toHaveBeenLastCalledWith("auto");
    osTurns(false);
    expect(state()).toBe("light|auto");
    expect(html.classList.contains("dark")).toBe(false);
    // toggling leaves auto for a fixed choice and stops following
    act(() => screen.getByText("toggle").click());
    expect(state()).toBe("dark|dark");
    osTurns(false);
    expect(state()).toBe("dark|dark");
  });

  it("TA.3 a stored 'auto' and defaultTheme='auto' both follow the OS; controlled theme='auto' too", () => {
    localStorage.setItem("sf-theme", "auto");
    dark = true;
    const { unmount } = render(<ThemeProvider><Probe /></ThemeProvider>);
    expect(state()).toBe("dark|auto");
    unmount(); localStorage.clear(); dark = false;
    const r2 = render(<ThemeProvider defaultTheme="auto"><Probe /></ThemeProvider>);
    osTurns(true);
    expect(state()).toBe("dark|auto");
    r2.unmount();
    render(<ThemeProvider theme="auto"><Probe /></ThemeProvider>);
    osTurns(false);
    expect(state()).toBe("light|auto");
  });

  it("TA.4 Navbar: the default button toggles (no menu); showThemeToggle='with-auto' offers Light · Dark · Automatic (en, ar)", async () => {
    const { unmount } = render(<ThemeProvider defaultTheme="light"><Navbar title="T" /><Probe /></ThemeProvider>);
    expect(document.querySelector("[data-theme-menu]")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Toggle theme" }));
    expect(state()).toBe("dark|dark");
    unmount();
    render(<ThemeProvider defaultTheme="light" defaultLanguage="ar"><Navbar title="T" showThemeToggle="with-auto" /><Probe /></ThemeProvider>);
    const trigger = screen.getByRole("button", { name: "تبديل المظهر" });
    fireEvent.keyDown(trigger, { key: "Enter" });
    const items = await screen.findAllByRole("menuitemradio");
    expect(items.map((i) => i.textContent)).toEqual(["فاتح", "داكن", "تلقائي (حسب النظام)"]);
    dark = true;
    fireEvent.click(items[2]!);
    expect(state()).toBe("dark|auto");
  });
});
