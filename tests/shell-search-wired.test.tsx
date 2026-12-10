/**
 * 0.12.0 final: AppShell / Navbar never present a search box that does nothing. With no handler (prop omitted, or an
 * object with neither onChange nor onSubmit) the bar shows no search, on desktop and phone. Wired search (handlers,
 * a node, `{ slot }`) is unchanged.
 */
import * as React from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { Navbar, AppShell, ThemeProvider } from "../src";

const real = window.matchMedia;
const setWidth = (width: number) => {
  window.matchMedia = ((q: string) => {
    const m = /(not all and )?\(min-width: (\d+)px\)/.exec(q);
    const hit = m ? width >= Number(m[2]) : false;
    return { media: q, matches: m ? (m[1] ? !hit : hit) : false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false };
  }) as unknown as typeof window.matchMedia;
};
beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
});

afterEach(() => { cleanup(); window.matchMedia = real; });

describe("Navbar search — shown only when wired", () => {
  for (const [label, w] of [["desktop", 1280], ["phone", 390]] as const) {
    it(`${label}: no search prop → no search box and no search icon`, () => {
      setWidth(w);
      render(<ThemeProvider storageKeys={null}><Navbar title="T" /></ThemeProvider>);
      expect(screen.queryByRole("searchbox")).toBeNull();
      expect(document.querySelector("[data-phone-search-open]")).toBeNull();
    });
    it(`${label}: an object with no handler (placeholder only) → nothing`, () => {
      setWidth(w);
      render(<ThemeProvider storageKeys={null}><Navbar title="T" search={{ placeholder: "Find" }} /></ThemeProvider>);
      expect(screen.queryByRole("searchbox")).toBeNull();
      expect(screen.queryByRole("button", { name: "Find" })).toBeNull();
    });
  }

  it("desktop: onChange / onSubmit are wired as before", () => {
    setWidth(1280);
    const onChange = vi.fn(); const onSubmit = vi.fn();
    render(<ThemeProvider storageKeys={null}><Navbar title="T" search={{ placeholder: "Find", onChange, onSubmit }} /></ThemeProvider>);
    const box = screen.getByRole("searchbox", { name: "Find" });
    fireEvent.change(box, { target: { value: "acme" } });
    expect(onChange).toHaveBeenCalledWith("acme");
    fireEvent.keyDown(box, { key: "Enter" });
    expect(onSubmit).toHaveBeenCalledWith("acme");
  });

  it("phone: an onSubmit-only search keeps the icon that expands into a field", () => {
    setWidth(390);
    const onSubmit = vi.fn();
    render(<ThemeProvider storageKeys={null}><Navbar title="T" search={{ placeholder: "Find", onSubmit }} /></ThemeProvider>);
    fireEvent.click(screen.getByRole("button", { name: "Find" }));
    const box = screen.getByRole("searchbox", { name: "Find" });
    fireEvent.change(box, { target: { value: "x" } });
    fireEvent.keyDown(box, { key: "Enter" });
    expect(onSubmit).toHaveBeenCalledWith("x");
  });

  it("a node and a { slot } still render; false still hides", () => {
    setWidth(1280);
    const { rerender } = render(<ThemeProvider storageKeys={null}><Navbar title="T" search={<input aria-label="custom" />} /></ThemeProvider>);
    expect(screen.getByRole("textbox", { name: "custom" })).toBeTruthy();
    rerender(<ThemeProvider storageKeys={null}><Navbar title="T" search={{ slot: <button type="button">Palette</button> }} /></ThemeProvider>);
    expect(screen.getByRole("button", { name: "Palette" })).toBeTruthy();
    rerender(<ThemeProvider storageKeys={null}><Navbar title="T" search={false} /></ThemeProvider>);
    expect(screen.queryByRole("searchbox")).toBeNull();
  });

  it("AppShell: omitted search → no search box; wired search → the box", () => {
    setWidth(1280);
    const shell = (extra: Partial<React.ComponentProps<typeof AppShell>> = {}) => (
      <ThemeProvider storageKeys={null}>
        <AppShell brand={{ name: "Sayr", logoSrc: "/logo.svg" }} items={[{ id: "home", label: "Home", href: "/home" }]} currentPath="/home"
          onNavigate={() => {}} collapsedStorageKey={null} {...extra}><p>page</p></AppShell>
      </ThemeProvider>);
    const { rerender } = render(shell());
    const bar = () => document.body;
    expect(within(bar() as HTMLElement).queryByRole("searchbox")).toBeNull();
    rerender(shell({ search: { onSubmit: () => {} } }));
    expect(screen.getByRole("searchbox")).toBeTruthy();
  });
});
