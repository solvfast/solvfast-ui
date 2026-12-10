/**
 * 0.12.0 final consolidation — feature-preservation stream (FP). Showcase capabilities that were preserved-unverified in
 * the record.5 ledger, rendered in jsdom and asserted by outcome (where a link goes, what a control changes):
 *   GL-050 the viewport switcher (#vp<width>-<section>): the frame's width / height / source follow the choice;
 *   GL-151 (= RP-130) the coverage map (89 parity items): counts, filter, every Showcase link resolves to a live page;
 *   GL-152 the Frappe component gallery: one card per component, each "Open section" link resolves;
 *   CL-r5-41 the Overview's "Which component for which experience" (one row per experience, links resolve) and the
 *            Permissions Playground's Sayr part without its own padding (Example p-0, sticky);
 *   CL-r4-21 the record demos let the phone toolbar stick (Example `sticky` → overflow-clip below md) and add no padding.
 */
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { ThemeProvider } from "../src";
import ViewportDemo, { VIEWPORT_WIDTHS } from "../showcase/src/demos/ViewportDemo";
import { RefCoveragePage } from "../showcase/src/pages/reference/coverage";
import coverage from "../showcase/src/pages/reference/coverage.json";
import { FrappeGalleryPage } from "../showcase/src/pages/frappe";
import { Overview } from "../showcase/src/pages/start";
import { Example } from "../showcase/src/doc/Doc";
import { RefPermissionsPage } from "../showcase/src/pages/reference/permissions";
import { resolveAddress } from "../showcase/src/App";
import { COMPAT } from "../showcase/src/doc/compat";
import { PAGES } from "../showcase/src/routes";
import fs from "node:fs";
import path from "node:path";

beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  const proto = Element.prototype as unknown as Record<string, unknown>;
  for (const m of ["scrollIntoView", "setPointerCapture", "releasePointerCapture"]) proto[m] ??= () => {};
  proto.hasPointerCapture ??= () => false;
  window.matchMedia ??= ((q: string) => ({ matches: false, media: q, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;
});
afterEach(() => { cleanup(); localStorage.clear(); sessionStorage.clear(); history.replaceState(null, "", "/"); });

const wrap = (node: React.ReactNode, lang: "en" | "ar" = "en") =>
  render(<ThemeProvider defaultTheme="light" defaultLanguage={lang} storageKeys={null}>{node}</ThemeProvider>);
const pageIds = new Set(PAGES.map((p) => p.id));
const resolves = (id: string) => pageIds.has(id) || id in COMPAT || !!resolveAddress(id);

describe("FP.GL-050 Showcase viewport switcher", () => {
  it("FP.GL-050 #vp414-ref-list opens ref-list in a 414 × 896 frame of this build; choosing 768 re-addresses (#vp768-…) and resizes; an unknown width falls back to 390", () => {
    history.replaceState(null, "", "/#vp414-ref-list");
    wrap(<ViewportDemo />);
    const frame = () => screen.getByTestId("viewport-frame") as HTMLIFrameElement;
    expect(frame().style.width).toBe("414px");
    expect(frame().style.height).toBe("896px");
    expect(frame().getAttribute("src")).toMatch(/#ref-list$/);
    expect((screen.getByTestId("viewport-section") as HTMLSelectElement).value).toBe("ref-list");
    expect([...VIEWPORT_WIDTHS]).toEqual([360, 375, 390, 414, 430, 768, 1280]);
    fireEvent.click(screen.getByRole("radio", { name: /768/ }));
    expect(location.hash).toBe("#vp768-ref-list");
    expect(frame().style.width).toBe("768px");
    expect(frame().style.height).toBe("1024px");
    fireEvent.change(screen.getByTestId("viewport-section"), { target: { value: "ref-record" } });
    expect(location.hash).toBe("#vp768-ref-record");
    expect(frame().getAttribute("src")).toMatch(/#ref-record$/);
    cleanup();
    history.replaceState(null, "", "/#vp999-ref-list");
    wrap(<ViewportDemo />);
    expect(frame().style.width).toBe("390px");
  });
});

describe("FP.GL-151 (RP-130 duplicate) Showcase coverage map (89 items)", () => {
  const rows = (coverage as { rows: { id: string; kind: string; demo: string[] }[] }).rows;
  it("FP.GL-151 89 parity items listed; the text filter narrows them; every DS item's Showcase link resolves to a live page (former addresses through compat)", () => {
    expect(rows).toHaveLength(89);
    wrap(<RefCoveragePage />);
    const list = screen.getByTestId("coverage-rows");
    expect(list.children).toHaveLength(89);
    const links = [...list.querySelectorAll<HTMLAnchorElement>("a[href^='#']")].map((a) => a.getAttribute("href")!.slice(1));
    expect(links.length).toBeGreaterThan(0);
    for (const id of links) expect(resolves(id), id).toBe(true);
    const ds = rows.filter((r) => r.kind.startsWith("ds"));
    const demonstrated = ds.filter((r) => r.demo.some(resolves));
    expect(demonstrated.length / ds.length).toBeGreaterThan(0.9);
    fireEvent.change(screen.getByRole("textbox", { name: "Filter the coverage map" }), { target: { value: rows[0].id } });
    expect(screen.getByTestId("coverage-rows").children.length).toBeGreaterThanOrEqual(1);
    expect(screen.getByTestId("coverage-rows").children.length).toBeLessThan(89);
    expect(screen.getByTestId("coverage-rows").textContent).toContain(rows[0].id);
  });
});

describe("FP.GL-152 Showcase component gallery (Frappe)", () => {
  it("FP.GL-152 one card per Frappe component with its matrix row and status; every Open section link resolves to a live Showcase address", () => {
    wrap(<FrappeGalleryPage />);
    const list = screen.getByRole("list", { name: "Frappe components" });
    const cards = within(list).getAllByRole("listitem");
    expect(cards.length).toBeGreaterThanOrEqual(10);
    for (const c of cards) {
      const a = within(c).getByRole("link", { name: /Open section/ });
      const id = a.getAttribute("href")!.slice(1);
      expect(resolves(id) || anchorExists(id), id).toBe(true);
      expect(c.textContent).toMatch(/row/);
    }
  });
});

/** A section id that a Showcase page declares (`id="…"` / `id: "…"` in showcase/src) — a page anchor, not a page. */
function anchorExists(id: string): boolean {
  const root = path.resolve(__dirname, "../showcase/src");
  const files: string[] = [];
  const walk = (d: string) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (/\.(tsx?|json)$/.test(e.name)) files.push(p); } };
  walk(root);
  return files.some((f) => { const s = fs.readFileSync(f, "utf8"); return s.includes(`id="${id}"`) || s.includes(`id: "${id}"`) || s.includes(`"${id}":`); });
}

describe("FP.CL-r5-41 Overview: which component for which experience; the Playground's Sayr part pads nothing itself", () => {
  it("FP.CL-r5-41.which one row per experience (experience · data · component · link); every link resolves; Arabic reads Arabic", () => {
    wrap(<Overview />);
    const table = screen.getByTestId("overview-which");
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows.length).toBeGreaterThanOrEqual(4);
    const uses = rows.map((r) => within(r).getAllByRole("cell")[2].textContent);
    for (const u of ["RecordPage", "FrappeRecordPage", "SayrRecordPage"]) expect(uses.some((x) => x?.includes(u)), u).toBe(true);
    for (const r of rows) {
      const id = within(r).getByRole("link").getAttribute("href")!.slice(1);
      expect(resolves(id), id).toBe(true);
    }
    cleanup();
    wrap(<Overview />, "ar");
    expect(document.body.textContent).toContain("أي مكوّن لأي تجربة");
  });
  it("FP.CL-r5-41.padding the Permissions Playground's Sayr section: SayrRecordPage sits in a sticky Example whose body adds no padding (p-0: the page pads itself)", async () => {
    wrap(<RefPermissionsPage />);
    const section = await waitFor(() => { const e = document.getElementById("ref-permissions-sayr"); if (!e) throw new Error("no Sayr section"); return e; });
    const frame = section.querySelector<HTMLElement>("[data-example-sticky]")!;
    expect(frame).toBeTruthy();
    const body = frame.lastElementChild as HTMLElement;
    expect(body.className.split(/\s+/)).toContain("p-0");
    expect(body.className).not.toMatch(/(^|\s)(p-[1-9]|sm:p-|p-6)/);
    await waitFor(() => expect(body.querySelector("[data-record-page]")).toBeTruthy(), { timeout: 4000 });
    const page = body.querySelector<HTMLElement>("[data-record-page]")!;
    // nothing between the Example body and the page but the toolbar-offset wrapper (no padded wrapper)
    for (let el = page.parentElement; el && el !== body; el = el.parentElement) expect(el.className, el.outerHTML.slice(0, 120)).not.toMatch(/(^|\s)(sm:)?p[xy]?-[1-9]/);
  });
});

describe("FP.CL-r4-21 record demos: the phone toolbar can stick (Example sticky), no padding around the record frame", () => {
  it("FP.CL-r4-21 Example sticky is not a scroll container below md (overflow-clip, md:overflow-hidden); without sticky it clips (overflow-hidden); the Record Page demo uses it with p-0", () => {
    wrap(<><Example sticky className="p-0"><div data-in="sticky" /></Example><Example><div data-in="plain" /></Example></>);
    const frame = (k: string) => document.querySelector(`[data-in="${k}"]`)!.closest(".rounded-2xl") as HTMLElement;
    expect(frame("sticky").hasAttribute("data-example-sticky")).toBe(true);
    expect(frame("sticky").className).toMatch(/\boverflow-clip\b/);
    expect(frame("sticky").className).toMatch(/md:overflow-hidden/);
    expect(frame("plain").hasAttribute("data-example-sticky")).toBe(false);
    expect(frame("plain").className).toMatch(/\boverflow-hidden\b/);
    const record = fs.readFileSync(path.resolve(__dirname, "../showcase/src/pages/reference/record.tsx"), "utf8");
    expect(record).toMatch(/<Example [^>]*className="p-0" sticky>/);
  });
});
