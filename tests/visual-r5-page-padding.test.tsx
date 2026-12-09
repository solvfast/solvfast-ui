// @vitest-environment node
/**
 * 0.12.0-record.5 (visual) §7.6: page padding has one owner. AppShell's <main> never padded the page; each app wrapped
 * its pages itself (px-3 / px-6 / md:px-8 …) and RecordPage padded its own frame, so a state rendered as the page (an
 * error, 403, empty or loading state) touched the edges, and a RecordPage inside an app's padded wrapper was padded
 * twice. Now: gutter tokens (--sf-page-px / --sf-page-py) and AppShell `pagePadding` — the shell pads every page once and
 * a RecordPage inside drops its own. Chromium computed geometry over the real components' markup and the package CSS
 * (ThemeProvider puts `sf-theme` on <html> in a browser; the static markup carries it on each case's root instead).
 */
import { beforeAll, describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { AppShell } from "../src/shell/AppShell";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import { RecordPage } from "../src/record/RecordPage";
import { EmptyState } from "../src/primitives/empty-state";
import { Skeleton } from "../src/primitives/skeleton";
import { FrappeErrorState } from "../src/frappe/feedback/FrappeErrorState";
import { toFrappeError } from "../src/frappe/client";
import { buildPackageCss, hasChrome, inChromium, type Viewport } from "./helpers/browser-css";

const PAGES = {
  record: <RecordPage rootProps={{ "data-probe": "" }} header={<section className="rounded-2xl border p-4">Header</section>}><div>body</div></RecordPage>,
  error: <div data-probe=""><FrappeErrorState error={toFrappeError(500, { exc_type: "Exception" })} /></div>,
  denied: <div data-probe=""><FrappeErrorState error={toFrappeError(403, { exc_type: "PermissionError" })} /></div>,
  empty: <div data-probe=""><EmptyState title="No records yet" /></div>,
  loading: <div data-probe="" className="space-y-2"><Skeleton className="h-8 w-full" /><Skeleton className="h-32 w-full" /></div>,
};

const shell = (dir: "en" | "ar", page: keyof typeof PAGES, pagePadding: boolean) => renderToStaticMarkup(
  <div className="sf-theme" data-case={`${page}-${dir}-${pagePadding ? "shell" : "own"}`} style={{ height: 600, position: "relative", overflow: "hidden" }}>
    <ThemeProvider defaultLanguage={dir} defaultTheme="light" storageKeys={null}>
      <AppShell brand={{ name: "Acme" }} items={[{ id: "h", href: "/", label: "Home" }]} currentPath="/x" onNavigate={() => {}}
        assistant={false} documentTitle={false} collapsedStorageKey={null} pagePadding={pagePadding}>
        {PAGES[page]}
      </AppShell>
    </ThemeProvider>
  </div>,
);

const html = (["en", "ar"] as const).flatMap((d) => [
  ...(Object.keys(PAGES) as (keyof typeof PAGES)[]).map((p) => shell(d, p, true)),
  shell(d, "record", false),
]).join("");

type Gutters = Record<string, { start: number; end: number; top: number; rtl: boolean }>;
function probe(): Gutters {
  const out: Gutters = {};
  for (const c of Array.from(document.querySelectorAll<HTMLElement>("[data-case]"))) {
    const main = c.querySelector("main")!; const m = main.getBoundingClientRect();
    // the probe's CONTENT box (a RecordPage frame's own padding counts toward the gutter)
    const el = c.querySelector<HTMLElement>("[data-probe]")!; const b = el.getBoundingClientRect(); const s = getComputedStyle(el);
    const r = { left: b.left + parseFloat(s.paddingLeft), right: b.right - parseFloat(s.paddingRight), top: b.top + parseFloat(s.paddingTop) };
    const rtl = getComputedStyle(main).direction === "rtl";
    out[c.dataset.case!] = { start: Math.round(rtl ? m.right - r.right : r.left - m.left), end: Math.round(rtl ? r.left - m.left : m.right - r.right),
      top: Math.round(r.top - m.top - parseFloat(getComputedStyle(main).paddingTop)), rtl };
  }
  return out;
}

const VPS: Viewport[] = [{ width: 1440, touch: false }, { width: 768, touch: true }, { width: 390, touch: true }];
let res: Gutters[] = [];

describe.skipIf(!hasChrome)("R5-VIS-3 page padding: one owner (AppShell pagePadding), desktop / tablet / phone, LTR / RTL", () => {
  beforeAll(async () => { res = await inChromium(html, await buildPackageCss(html), VPS, probe); }, 120_000);

  it("pagePadding: every page — record, error, 403, empty, loading — sits exactly one gutter from the content edge (24 / 24 / 12 px), both directions", () => {
    VPS.forEach((vp, i) => {
      const g = vp.width >= 768 ? 24 : 12;
      for (const d of ["en", "ar"]) for (const p of Object.keys(PAGES)) {
        const r = res[i][`${p}-${d}-shell`];
        expect(r.rtl, `${p}-${d}`).toBe(d === "ar");
        expect([r.start, r.end, r.top], `${vp.width} ${p}-${d}`).toEqual([g, g, g]);
      }
    });
  });

  it("without pagePadding the RecordPage frame still pads itself (unchanged default): 24 px on desktop", () => {
    for (const d of ["en", "ar"]) {
      const r = res[0][`record-${d}-own`];
      expect([r.start, r.end, r.top]).toEqual([24, 24, 24]);
    }
  });
});
