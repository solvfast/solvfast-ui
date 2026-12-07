// AppSwitcher: a plain click on an app navigates (the regression: Radix skipped onSelect because the link's click
// handler had already prevented the default, so nothing happened); a modified click is left to the browser.
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";

afterEach(cleanup);
import { AppSwitcher, ThemeProvider } from "../src";

const sections = [{ title: { en: "Sada", ar: "صدى" }, items: [
  { id: "content", name: { en: "Content Management", ar: "إدارة المحتوى" }, href: "/apps/content" },
  { id: "publish", name: { en: "Publish Management", ar: "إدارة النشر" }, href: "/apps/publish" },
] }];

function openApps() {
  const trigger = screen.getByRole("button");
  fireEvent.pointerDown(trigger, { button: 0, pointerType: "mouse" });
  act(() => { fireEvent.keyDown(trigger, { key: "Enter" }); });
  const sub = screen.getByRole("menuitem", { name: /workspace/i });
  act(() => { fireEvent.keyDown(sub, { key: "ArrowRight" }); });
}

function setup(onNavigate = vi.fn()) {
  render(<ThemeProvider storageKeys={null}><AppSwitcher sections={sections} currentAppId="content" onNavigate={onNavigate} /></ThemeProvider>);
  openApps();
  return onNavigate;
}

describe("AppSwitcher app rows", () => {
  it("a plain click on another app calls onNavigate with its href and closes the menu", () => {
    const nav = setup();
    const link = screen.getByRole("menuitem", { name: "Publish Management" });
    expect(link.getAttribute("href")).toBe("/apps/publish");
    const ev = new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 });
    act(() => { link.dispatchEvent(ev); });
    expect(nav).toHaveBeenCalledTimes(1);
    expect(nav).toHaveBeenCalledWith("/apps/publish");
    expect(ev.defaultPrevented).toBe(true); // the app routes it (no full page load)
    expect(screen.queryByRole("menuitem", { name: "Publish Management" })).toBeNull(); // menu closed
  });

  it("Enter on an app row navigates too (keyboard)", () => {
    const nav = setup();
    const link = screen.getByRole("menuitem", { name: "Content Management" });
    act(() => { fireEvent.keyDown(link, { key: "Enter" }); });
    expect(nav).toHaveBeenCalledWith("/apps/content");
  });

  it("a Ctrl/⌘ click is the browser's: no app navigation, default not prevented", () => {
    const nav = setup();
    const link = screen.getByRole("menuitem", { name: "Publish Management" });
    const ev = new MouseEvent("click", { bubbles: true, cancelable: true, button: 0, ctrlKey: true });
    act(() => { link.dispatchEvent(ev); });
    expect(nav).not.toHaveBeenCalled();
    expect(ev.defaultPrevented).toBe(false);
  });
});
