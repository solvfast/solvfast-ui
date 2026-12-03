import { afterEach, describe, expect, it } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Home } from "lucide-react";
import { AppShell, AssistantLauncher, ThemeProvider, readShellAssistant, type NavItem } from "../src";

afterEach(() => { cleanup(); delete (globalThis as { __sf_boot?: unknown }).__sf_boot; });

const ITEMS: NavItem[] = [{ id: "home", href: "/home", icon: Home, label: "Home" }];
const shell = (props: Partial<Parameters<typeof AppShell>[0]> = {}) => render(
  <ThemeProvider>
    <AppShell brand={{ name: "App" }} items={ITEMS} currentPath="/home" onNavigate={() => {}} {...props}>page</AppShell>
  </ThemeProvider>,
);
const launcher = () => document.querySelector("[data-assistant-launcher]") as HTMLButtonElement | null;
const panel = () => document.querySelector("[data-assistant-panel]") as HTMLElement | null;
// The `hidden` attribute alone loses to a display utility in the browser: the display class must follow it.
const shown = () => { const el = panel()!; expect(el.classList.contains("hidden")).toBe(el.hidden); expect(el.classList.contains("flex")).toBe(!el.hidden); return !el.hidden; };

describe("readShellAssistant", () => {
  it("keeps a same-origin url, label and icon; refuses anything else", () => {
    expect(readShellAssistant({ url: "/ai-copilot/panel", label: { en: "Senaiy", ar: "سناي" }, icon: "/assets/x.svg" }))
      .toEqual({ url: "/ai-copilot/panel", label: { en: "Senaiy", ar: "سناي" }, icon: "/assets/x.svg" });
    expect(readShellAssistant({ url: "https://evil.example/x" })).toBeUndefined();
    expect(readShellAssistant({ url: "//evil.example/x" })).toBeUndefined();
    expect(readShellAssistant({ url: "/p", icon: "javascript:alert(1)" })).toEqual({ url: "/p" });
    expect(readShellAssistant(null)).toBeUndefined();
    expect(readShellAssistant([])).toBeUndefined();
  });
});

describe("AppShell assistant", () => {
  it("shows no launcher when the page boot announces no assistant", () => {
    shell();
    expect(launcher()).toBeNull();
  });

  it("shows the launcher from window.__sf_boot.assistant; false hides it", () => {
    (globalThis as { __sf_boot?: unknown }).__sf_boot = { user: "a@b.c", assistant: { url: "/ai-copilot/panel", label: "Senaiy" } };
    shell();
    expect(launcher()?.getAttribute("aria-label")).toBe("Senaiy");
    cleanup();
    shell({ assistant: false });
    expect(launcher()).toBeNull();
  });
});

describe("AssistantLauncher", () => {
  const mount = () => render(<ThemeProvider><AssistantLauncher assistant={{ url: "/ai-copilot/panel" }} /></ThemeProvider>);

  it("loads the frame only on the first open, keeps it loaded when closed", () => {
    mount();
    expect(panel()).toBeNull();
    fireEvent.click(launcher()!);
    expect(shown()).toBe(true);
    expect(panel()?.querySelector("iframe")?.getAttribute("src")).toBe("/ai-copilot/panel");
    expect(launcher()).toBeNull();
    // glass.css sets `position: relative` on the glass classes after Tailwind: only `!fixed` keeps them floating.
    expect(panel()!.classList.contains("!fixed")).toBe(true);
    fireEvent.keyDown(window, { code: "KeyJ", ctrlKey: true });
    expect(shown()).toBe(false);
    expect(launcher()!.classList.contains("!fixed")).toBe(true);
    expect(launcher()).not.toBeNull();
  });

  it("Ctrl+J toggles; messages from the frame close it, other origins are ignored", () => {
    mount();
    fireEvent.keyDown(window, { code: "KeyJ", ctrlKey: true });
    expect(shown()).toBe(true);
    const frame = panel()!.querySelector("iframe")!;
    act(() => { window.dispatchEvent(new MessageEvent("message", { data: { source: "sf-assistant", action: "close" }, origin: "https://evil.example", source: frame.contentWindow })); });
    expect(shown()).toBe(true);
    act(() => { window.dispatchEvent(new MessageEvent("message", { data: { source: "sf-assistant", action: "close" }, origin: window.location.origin, source: frame.contentWindow })); });
    expect(shown()).toBe(false);
  });

  it("names the button in Arabic", () => {
    localStorage.setItem("language", "ar");
    render(<ThemeProvider defaultLanguage="ar"><AssistantLauncher assistant={{ url: "/p" }} /></ThemeProvider>);
    expect(screen.getByRole("button").getAttribute("aria-label")).toBe("افتح المساعد");
    localStorage.clear();
  });
});
