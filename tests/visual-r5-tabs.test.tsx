// @vitest-environment node
/**
 * 0.12.0-record.5 (visual) item 1: a tab bar keeps the approved desktop glass at every size.
 * Root cause (record.3/record.4, styles/src/sf-mobile.css): §4 replaced the TabsList glass on a coarse pointer with a
 * painted muted bar (no backdrop blur, no bevel / lift, square), §12 put a solid card pill under the active tab on phones
 * and masked the whole bar with an edge fade, and §1 lightened its bevel / lift. Computed styles in Chromium, over the
 * real RecordTabs / TabsList markup and the package CSS as a consumer builds it.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { Users, History, Activity, FileText, MapPin, Receipt } from "lucide-react";
import { RecordTabs } from "../src/record/RecordPage";
import { Tabs, TabsList, TabsTrigger } from "../src/primitives/tabs";
import { buildPackageCss, hasChrome, inChromium, type Viewport } from "./helpers/browser-css";

const TABS = [
  { value: "about", label: "About", icon: Users }, { value: "pricing", label: "Pricing", icon: Receipt },
  { value: "notes", label: "Notes", icon: FileText }, { value: "site", label: "Site", icon: MapPin },
  { value: "history", label: <span className="truncate">سجل التغييرات</span>, icon: History }, { value: "activity", label: "Activity", icon: Activity },
];
const FRAMES = [
  { id: "light-ltr", dark: false, dir: "ltr" }, { id: "dark-ltr", dark: true, dir: "ltr" },
  { id: "light-rtl", dark: false, dir: "rtl" }, { id: "dark-rtl", dark: true, dir: "rtl" },
] as const;

const html = FRAMES.map((f) => renderToStaticMarkup(
  <div className={f.dark ? "sf-theme dark" : "sf-theme"} data-theme={f.dark ? "dark" : "light"} dir={f.dir} data-frame={f.id}>
    <div className="sf-record-page p-3 mx-auto max-w-[1600px]" data-record-page="">
      <RecordTabs value="about" onValueChange={() => {}} tabs={TABS} overflow="scroll" ariaLabel="Record" />
    </div>
    <div className="sf-record-page p-3 mx-auto max-w-[1600px]" data-record-page="" data-fill="">
      <RecordTabs value="about" onValueChange={() => {}} tabs={TABS} ariaLabel="Record (fill)" />
    </div>
    <div className="p-3" data-plain="">
      <Tabs value="a"><TabsList><TabsTrigger value="a">Overview</TabsTrigger><TabsTrigger value="b">Settings</TabsTrigger></TabsList></Tabs>
    </div>
  </div>,
)).join("");

interface Bar { bg: string; backdrop: string; shadow: string; radius: string; mask: string; height: number; activeColor: string; activeBg: string; activeBefore: string; activeWeight: string }
interface Frame { record: Bar; plain: Bar; scrolls: boolean; truncated: string[]; hits: { tab: string; w: number; topHit: boolean; bottomHit: boolean; span: number }[] }
interface Probe { coarse: boolean; overflow: number; frames: Record<string, Frame> }

function probe(): Probe {
  const bar = (tl: HTMLElement) => {
    const c = getComputedStyle(tl);
    const act = tl.querySelector<HTMLElement>('[role="tab"][data-state="active"]')!;
    const a = getComputedStyle(act); const b = getComputedStyle(act, "::before");
    return { bg: c.backgroundColor, backdrop: c.backdropFilter, shadow: c.boxShadow, radius: c.borderRadius, mask: c.maskImage || "none",
      height: tl.getBoundingClientRect().height, activeColor: a.color, activeBg: a.backgroundColor, activeBefore: `${b.content}|${b.backgroundColor}`, activeWeight: a.fontWeight };
  };
  const frames: Record<string, Frame> = {};
  for (const f of Array.from(document.querySelectorAll<HTMLElement>("[data-frame]"))) {
    const tl = f.querySelector<HTMLElement>('[data-record-page] [role="tablist"]')!;
    // a label cut with an ellipsis (either mode): its text is wider than its box
    const truncated = Array.from(f.querySelectorAll<HTMLElement>('[data-record-page] [role="tab"], [data-record-page] [role="tab"] .truncate'))
      .filter((e) => e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent ?? "");
    const r = tl.getBoundingClientRect();
    const hits = Array.from(tl.querySelectorAll<HTMLElement>('[role="tab"]')).map((t) => {
      const tr = t.getBoundingClientRect();
      const x = Math.min(Math.max(tr.left + tr.width / 2, r.left + 1), r.right - 1);
      const inTab = (y: number) => { const e = document.elementFromPoint(x, y); return !!e && (e === t || t.contains(e)); };
      // the visible bar is the hit row: a tab answers at the bar's top and bottom edge (its 44 px on touch)
      return { tab: t.textContent ?? "", w: tr.width, topHit: inTab(r.top + 1), bottomHit: inTab(r.bottom - 1), span: r.height };
    }).slice(0, 2); // the first tabs are on screen in both directions
    frames[f.dataset.frame!] = { record: bar(tl), plain: bar(f.querySelector<HTMLElement>('[data-plain] [role="tablist"]')!), scrolls: tl.scrollWidth > tl.clientWidth, truncated, hits };
  }
  return { coarse: matchMedia("(pointer: coarse)").matches, overflow: document.documentElement.scrollWidth - window.innerWidth, frames };
}

const VPS: Viewport[] = [{ width: 1440, touch: false }, { width: 768, touch: true }, { width: 390, touch: true }, { width: 390, touch: false }];
let res: Probe[] = [];

describe.skipIf(!hasChrome)("R5-VIS-1 tab bars keep the desktop glass at every size (Chromium computed styles)", () => {
  beforeAll(async () => { res = await inChromium(html, await buildPackageCss(html), VPS, probe); }, 120_000);
  afterAll(() => { res = []; });

  it("desktop (1440, fine pointer) is the approved glass bar, unchanged from record.4", () => {
    const [d] = res;
    expect(d.coarse).toBe(false);
    for (const f of FRAMES) {
      const b = d.frames[f.id].record;
      expect(b.height).toBe(36);
      expect(b.radius).toBe("9999px");
      expect(b.backdrop).toBe("blur(6px) saturate(1.5)");
      expect(b.bg).toMatch(/\/ 0\.12\)$/); // the glass tint: translucent
      expect(b.shadow.split("inset").length - 1).toBe(8); // the md bevel …
      expect(b.shadow).toMatch(/0px 6px 16px 0px$/); // … and lift 2
      expect(b.mask).toBe("none");
      expect(b.activeBg).toBe("rgba(0, 0, 0, 0)"); // the active tab: primary text, no fill
      expect(b.activeBefore).toBe("none|rgba(0, 0, 0, 0)");
      expect(b.activeWeight).toBe("500");
    }
  });

  it("tablet (768 touch) and phone (390 touch / fine): the same glass, bevel, lift, radius and active tab as desktop, light / dark, LTR / RTL, record tabs and every TabsList", () => {
    const [d, ...rest] = res;
    for (const r of rest) for (const f of FRAMES) for (const which of ["record", "plain"] as const) {
      const got = r.frames[f.id][which], want = d.frames[f.id][which];
      const { height: _h, ...g } = got; const { height: _w, ...w } = want;
      expect(g, `${f.id} ${which}`).toEqual(w);
    }
  });

  it("touch: every tab answers over the whole 44 px bar (its 44 x 44 touch area); the bar scrolls inside itself, never the page", () => {
    for (const r of res.slice(1, 3)) {
      expect(r.coarse).toBe(true);
      expect(r.overflow).toBeLessThanOrEqual(0);
      for (const f of FRAMES) {
        const fr = r.frames[f.id];
        expect(fr.record.height).toBe(44);
        for (const h of fr.hits) {
          expect(h.span).toBeGreaterThanOrEqual(44);
          expect(h.w).toBeGreaterThanOrEqual(44);
          expect(h.topHit && h.bottomHit, `${f.id} ${h.tab}`).toBe(true);
        }
      }
    }
    expect(res[2].frames["light-ltr"].scrolls).toBe(true); // 6 tabs at 390: a sideways scroller
  });

  it("phone and tablet: no tab label is cut (fill and scroll mode; the long Arabic History label at 768)", () => {
    for (const r of res.slice(1)) for (const f of FRAMES) expect(r.frames[f.id].truncated, f.id).toEqual([]);
  });

  it("phone with a fine pointer (narrow desktop window) keeps the compact 36 px bar", () => {
    for (const f of FRAMES) expect(res[3].frames[f.id].record.height).toBe(36);
    expect(res[3].overflow).toBeLessThanOrEqual(0);
  });
});
