/**
 * R3 RESPLAYOUT M1 — lib/breakpoints.ts + theme/breakpoints.ts hooks, and the phone presentation of Dialog / AlertDialog /
 * Sheet (primitives/phone-sheet.ts). jsdom: no layout and no CSS media evaluation, so these tests cover the store, the
 * hooks, the markup contract (desktop DOM unchanged by default; opt-outs as attributes), the visualViewport → CSS custom
 * properties bridge and drag-to-dismiss through Escape. The geometry itself is checked by e2e/responsive-matrix.mjs.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { renderToString } from "react-dom/server";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import {
  BREAKPOINTS, MEDIA_QUERIES, PHONE_QUERY, BELOW_DESKTOP_QUERY, breakpointForWidth, currentBreakpoint, matchesMedia, subscribeMedia,
  useBreakpoint, useIsPhone, useMediaQuery, ThemeProvider,
  Dialog, DialogContent, DialogTitle, DialogDescription, AlertDialog, AlertDialogContent, AlertDialogTitle,
  AlertDialogDescription, AlertDialogCancel, Sheet, SheetContent, SheetTitle, SheetDescription, trackVisualViewport,
  useLocale as useLocaleHook,
} from "../src";
import { __mediaListenerCount } from "../src/lib/breakpoints";

/** A controllable matchMedia: the viewport width decides `(min-width: N)` and `not all and (min-width: N)`. */
function installMatchMedia(initialWidth: number) {
  let width = initialWidth;
  const lists = new Map<string, { listeners: Set<() => void>; adds: number; removes: number }>();
  const evaluate = (q: string) => {
    const m = /(not all and )?\(min-width: (\d+)px\)/.exec(q);
    if (!m) return false;
    const hit = width >= Number(m[2]);
    return m[1] ? !hit : hit;
  };
  const stats = (q: string) => { let s = lists.get(q); if (!s) { s = { listeners: new Set(), adds: 0, removes: 0 }; lists.set(q, s); } return s; };
  window.matchMedia = ((q: string) => ({
    media: q,
    get matches() { return evaluate(q); },
    addEventListener: (_: string, l: () => void) => { const s = stats(q); s.adds++; s.listeners.add(l); },
    removeEventListener: (_: string, l: () => void) => { const s = stats(q); s.removes++; s.listeners.delete(l); },
    onchange: null, addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
  return {
    stats,
    resize(w: number) { width = w; for (const s of lists.values()) for (const l of [...s.listeners]) l(); },
  };
}

const realMatchMedia = window.matchMedia;
afterEach(() => { cleanup(); window.matchMedia = realMatchMedia; });

describe("lib/breakpoints", () => {
  it("constants follow Tailwind md / lg", () => {
    expect(BREAKPOINTS).toEqual({ phone: 0, tablet: 768, desktop: 1024 });
    expect(MEDIA_QUERIES.tablet).toBe("(min-width: 768px)");
    expect(MEDIA_QUERIES.desktop).toBe("(min-width: 1024px)");
    expect(PHONE_QUERY).toBe("not all and (min-width: 768px)");
    expect([359, 767, 768, 1023, 1024].map(breakpointForWidth)).toEqual(["phone", "phone", "tablet", "tablet", "desktop"]);
  });

  it("without matchMedia: fallbacks (the server answer is desktop)", () => {
    // @ts-expect-error — jsdom may have none; make sure
    delete window.matchMedia;
    expect(matchesMedia(PHONE_QUERY)).toBe(false);
    expect(currentBreakpoint()).toBe("desktop");
    expect(subscribeMedia(PHONE_QUERY, () => {})).toBeTypeOf("function");
  });

  it("N subscribers share ONE listener per query; the last unsubscribe removes it", () => {
    const mm = installMatchMedia(390);
    const before = __mediaListenerCount();
    const fns = Array.from({ length: 5 }, () => vi.fn());
    const offs = fns.map((f) => subscribeMedia(MEDIA_QUERIES.tablet, f));
    expect(mm.stats(MEDIA_QUERIES.tablet).adds).toBe(1);
    expect(__mediaListenerCount()).toBe(before + 1);
    mm.resize(800);
    for (const f of fns) expect(f).toHaveBeenCalledTimes(1);
    offs.slice(0, 4).forEach((off) => off());
    expect(mm.stats(MEDIA_QUERIES.tablet).removes).toBe(0);
    offs[4]();
    expect(mm.stats(MEDIA_QUERIES.tablet).removes).toBe(1);
    expect(__mediaListenerCount()).toBe(before);
    offs[4](); // idempotent
    expect(mm.stats(MEDIA_QUERIES.tablet).removes).toBe(1);
  });
});

function Probe() {
  const bp = useBreakpoint();
  const phone = useIsPhone();
  const lg = useMediaQuery(MEDIA_QUERIES.desktop);
  return <span data-testid="p">{`${bp}|${phone}|${lg}`}</span>;
}

describe("hooks", () => {
  it("follow the viewport and re-render on change", () => {
    const mm = installMatchMedia(375);
    render(<Probe />);
    expect(screen.getByTestId("p").textContent).toBe("phone|true|false");
    act(() => mm.resize(900));
    expect(screen.getByTestId("p").textContent).toBe("tablet|false|false");
    act(() => mm.resize(1280));
    expect(screen.getByTestId("p").textContent).toBe("desktop|false|true");
  });

  it("many components → still one listener per query; unmount removes them", () => {
    const mm = installMatchMedia(375);
    const before = __mediaListenerCount();
    const { unmount } = render(<>{Array.from({ length: 10 }, (_, i) => <Probe key={i} />)}</>);
    expect(mm.stats(PHONE_QUERY).adds).toBe(1);
    expect(mm.stats(BELOW_DESKTOP_QUERY).adds).toBe(1);
    unmount();
    expect(__mediaListenerCount()).toBe(before);
  });

  it("a matchMedia stub that answers false to everything (common test boilerplate) reads as desktop", () => {
    window.matchMedia = ((q: string) => ({ media: q, matches: false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;
    render(<Probe />);
    expect(screen.getByTestId("p").textContent).toBe("desktop|false|false");
    expect(currentBreakpoint()).toBe("desktop");
  });

  it("server rendering uses the server snapshot (desktop, not a phone)", () => {
    installMatchMedia(375); // even with a phone-width matchMedia, the server answer is fixed
    expect(renderToString(<Probe />)).toContain("desktop|false|false");
  });
});

const wrap = (ui: React.ReactNode) => <ThemeProvider storageKeys={null} defaultLanguage="en">{ui}</ThemeProvider>;

describe("phone presentation — markup contract", () => {
  beforeEach(() => {
    const proto = Element.prototype as unknown as Record<string, unknown>;
    for (const m of ["scrollIntoView", "setPointerCapture", "releasePointerCapture"]) proto[m] ??= () => {};
  });

  it("default Dialog: no new attribute (desktop DOM unchanged); the × carries sf-dialog-close", () => {
    render(wrap(<Dialog open><DialogContent><DialogTitle>T</DialogTitle><DialogDescription>D</DialogDescription></DialogContent></Dialog>));
    const d = screen.getByRole("dialog");
    expect(d.hasAttribute("data-sf-phone")).toBe(false);
    expect(d.className).toContain("sf-glass-dialog");
    expect(d.className).toContain("max-w-lg");
    expect(d.querySelector(".sf-dialog-close")).not.toBeNull();
  });

  it("phone opt-outs are attributes: dialog / fullscreen", () => {
    const { unmount } = render(wrap(<Dialog open><DialogContent phone="dialog"><DialogTitle>T</DialogTitle><DialogDescription>D</DialogDescription></DialogContent></Dialog>));
    expect(screen.getByRole("dialog").getAttribute("data-sf-phone")).toBe("dialog");
    unmount();
    render(wrap(<AlertDialog open><AlertDialogContent phone="fullscreen"><AlertDialogTitle>T</AlertDialogTitle><AlertDialogDescription>D</AlertDialogDescription><AlertDialogCancel>No</AlertDialogCancel></AlertDialogContent></AlertDialog>));
    expect(screen.getByRole("alertdialog").getAttribute("data-sf-phone")).toBe("fullscreen");
  });

  it("Sheet side=bottom is a bottom sheet; phoneSide switches the side only on phones", () => {
    const mm = installMatchMedia(1280);
    render(wrap(<Sheet open><SheetContent side="right" phoneSide="bottom"><SheetTitle>T</SheetTitle><SheetDescription>D</SheetDescription></SheetContent></Sheet>));
    const s = screen.getByRole("dialog");
    expect(s.getAttribute("data-side")).toBe("right");
    expect(s.className).not.toContain("sf-bottom-sheet");
    act(() => mm.resize(390));
    expect(s.getAttribute("data-side")).toBe("bottom");
    expect(s.className).toContain("sf-bottom-sheet");
  });

  it("RTL: start/end sheets slide in from their own edge", () => {
    render(wrap(<Sheet open><SheetContent side="right"><SheetTitle>T</SheetTitle><SheetDescription>D</SheetDescription></SheetContent></Sheet>));
    const c = screen.getByRole("dialog").className;
    expect(c).toContain("end-0");
    expect(c).toContain("rtl:data-[state=open]:slide-in-from-left");
  });
});

describe("phone presentation — behaviour", () => {
  it("visualViewport → --sf-vvh / --sf-kb on <html>, refcounted, removed after the last user", () => {
    const listeners: Record<string, () => void> = {};
    const vv = { height: 500, offsetTop: 0, addEventListener: (t: string, l: () => void) => { listeners[t] = l; }, removeEventListener: (t: string) => { delete listeners[t]; } };
    Object.defineProperty(window, "visualViewport", { value: vv, configurable: true });
    Object.defineProperty(window, "innerHeight", { value: 844, configurable: true });
    const a = trackVisualViewport();
    const b = trackVisualViewport();
    const root = document.documentElement.style;
    expect(root.getPropertyValue("--sf-vvh")).toBe("500px");
    expect(root.getPropertyValue("--sf-kb")).toBe("344px");
    vv.height = 844; listeners.resize();
    expect(root.getPropertyValue("--sf-kb")).toBe("0px");
    a();
    expect(listeners.resize).toBeTypeOf("function");
    b();
    expect(listeners.resize).toBeUndefined();
    expect(root.getPropertyValue("--sf-vvh")).toBe("");
    // @ts-expect-error — remove the fake
    delete window.visualViewport;
    expect(trackVisualViewport()).toBeTypeOf("function"); // no visualViewport (jsdom): a no-op
  });

  function DragDialog({ dismissible = true }: { dismissible?: boolean }) {
    const [open, setOpen] = React.useState(true);
    return wrap(<Dialog open={open} onOpenChange={setOpen}><DialogContent dismissible={dismissible}><DialogTitle>T</DialogTitle><DialogDescription>D</DialogDescription></DialogContent></Dialog>);
  }
  // jsdom has no PointerEvent: a MouseEvent with pointerId keeps clientY
  if (typeof window.PointerEvent === "undefined") {
    class PE extends MouseEvent { pointerId: number; constructor(t: string, i: PointerEventInit = {}) { super(t, i); this.pointerId = i.pointerId ?? 0; } }
    (window as unknown as { PointerEvent: unknown }).PointerEvent = PE;
  }
  const drag = (el: HTMLElement, dy: number) => {
    el.getBoundingClientRect = () => ({ top: 400, left: 0, right: 390, bottom: 844, width: 390, height: 444, x: 0, y: 400, toJSON() {} });
    fireEvent.pointerDown(el, { clientY: 410, pointerId: 1, button: 0 });
    fireEvent.pointerMove(el, { clientY: 410 + dy, pointerId: 1 });
    fireEvent.pointerUp(el, { clientY: 410 + dy, pointerId: 1 });
  };

  it("drag down from the handle past 80 px closes a phone sheet (through Escape)", () => {
    installMatchMedia(390);
    render(<DragDialog />);
    drag(screen.getByRole("dialog"), 120);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("a short drag, a drag on desktop, and a non-dismissible dialog stay open", () => {
    installMatchMedia(390);
    const { unmount } = render(<DragDialog />);
    drag(screen.getByRole("dialog"), 20); // under the flick threshold (synthetic events have ~0 ms duration)
    expect(screen.getByRole("dialog")).toBeTruthy();
    unmount();
    const r2 = render(<DragDialog dismissible={false} />);
    drag(screen.getByRole("dialog"), 200);
    expect(screen.getByRole("dialog")).toBeTruthy();
    r2.unmount();
    installMatchMedia(1280);
    render(<DragDialog />);
    drag(screen.getByRole("dialog"), 200);
    expect(screen.getByRole("dialog")).toBeTruthy();
  });
});

describe("R-Y2 Arabic plurals and gender-neutral New", () => {
  function T({ k, n }: { k: Parameters<ReturnType<typeof import("../src").useLocale>["tn"]>[0]; n: number }) {
    const { tn } = useLocaleHook();
    return <span data-testid={`${k}-${n}`}>{tn(k, n)}</span>;
  }
  it("tn picks the CLDR form and fills {n}; formNewDoc is gender-neutral in ar", () => {
    render(<ThemeProvider storageKeys={null} defaultLanguage="ar">{[1, 2, 5, 11, 100].map((n) => <T key={n} k="listItemsSelected" n={n} />)}<NewDoc /></ThemeProvider>);
    expect([1, 2, 5, 11, 100].map((n) => screen.getByTestId(`listItemsSelected-${n}`).textContent)).toEqual(["عنصر واحد محدد", "عنصران محددان", "5 عناصر محددة", "11 عنصرًا محددًا", "100 عنصر محدد"]);
    expect(screen.getByTestId("new").textContent).toBe("إنشاء ملاحظة");
    cleanup();
    render(<ThemeProvider storageKeys={null} defaultLanguage="en"><T k="listItemsSelected" n={1} /><T k="listItemsSelected" n={3} /></ThemeProvider>);
    expect(screen.getByTestId("listItemsSelected-1").textContent).toBe("1 item selected");
    expect(screen.getByTestId("listItemsSelected-3").textContent).toBe("3 items selected");
  });
  function NewDoc() { const { t } = useLocaleHook(); return <span data-testid="new">{t("formNewDoc").replace("{doctype}", "ملاحظة")}</span>; }
});
