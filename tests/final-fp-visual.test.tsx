// @vitest-environment node
/**
 * 0.12.0 final consolidation — feature-preservation stream (FP). record.3 / record.4 CSS-only promises that had no test in
 * the record.5 ledger, proven in a real Chromium (computed styles / geometry over the real components' markup and the
 * package CSS as a consumer builds it; skipped — never passed — without the pinned Chromium):
 *   CL-r3-19 the fullest phone toolbar row — Back · Details · Actions · Save · ⋯ — fits 360 px in en and ar (no sideways
 *            scroll, every control inside the row);
 *   CL-r3-21 the phone Details sheet's cards get the record page's glass (blur, tint) while a glass record page is
 *            mounted, and none for a plain page;
 *   CL-r3-23 the form builder on touch: a drag handle keeps 6 px more room after it; the "Add section here" strip is the
 *            44 px hit row (fine pointer: unchanged);
 *   CL-r4-17 phone density: read rows' icon tile is 28 px (32 on desktop) with tighter rows; the page's blocks and the
 *            rail's cards are spaced by --sf-m-gap (12 px) on phones (16 px on desktop).
 */
import { beforeAll, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { buildPackageCss, hasChrome, inChromium } from "./helpers/browser-css";

const bp = vi.hoisted(() => ({ phone: false }));
vi.mock("../src/theme/breakpoints", async (orig) => ({ ...(await orig<typeof import("../src/theme/breakpoints")>()), useIsPhone: () => bp.phone }));

const { ThemeProvider, RecordPage, RecordRailCard, Button, FormBuilder } = await import("../src");
const { Paperclip, UserRound } = await import("lucide-react");
const { ReadRow } = await import("../src/frappe/form/ReadRow");

const theme = (lang: "en" | "ar", node: React.ReactNode, attrs: Record<string, string> = {}) => (
  <div className="sf-theme" {...attrs}><ThemeProvider defaultLanguage={lang} defaultTheme="light" storageKeys={null}>{node}</ThemeProvider></div>
);
const RAIL = [
  { id: "a", label: "Assignment", render: () => <p>Assigned to Omar</p> },
  { id: "b", label: "Attachments", render: () => <p>No attachments</p> },
];

/* CL-r3-19 — the phone toolbar at 360 px */
const toolbarHtml = (lang: "en" | "ar") => {
  bp.phone = true;
  try {
    return renderToStaticMarkup(theme(lang, (
      <RecordPage back={{ label: lang === "ar" ? "الحالات" : "Cases", onClick: () => {} }}
        actions={<><Button size="sm" variant="outline">{lang === "ar" ? "إجراءات" : "Actions"}</Button><Button size="sm">{lang === "ar" ? "حفظ" : "Save"}</Button>
          <Button size="icon-sm" variant="ghost" aria-label="More">⋯</Button></>}
        header={<section className="rounded-2xl border p-4">SUP-0002</section>} rail={{ sections: RAIL }}>
        <div>body</div>
      </RecordPage>
    ), { "data-case": lang }));
  } finally { bp.phone = false; }
};
function toolbarProbe() {
  const out: Record<string, { rowW: number; scrollW: number; vw: number; controls: { text: string; left: number; right: number }[] }> = {};
  for (const c of Array.from(document.querySelectorAll<HTMLElement>("[data-case]"))) {
    const tb = c.querySelector<HTMLElement>("[data-record-toolbar]")!;
    const controls = Array.from(tb.querySelectorAll<HTMLElement>("button, a")).filter((b) => b.getBoundingClientRect().width > 0)
      .map((b) => { const r = b.getBoundingClientRect(); return { text: (b.getAttribute("aria-label") ?? b.textContent ?? "").trim(), left: r.left, right: r.right }; });
    out[c.dataset.case!] = { rowW: tb.clientWidth, scrollW: tb.scrollWidth, vw: document.documentElement.clientWidth, controls };
  }
  return out;
}

/* CL-r3-21 — sheet glass twin */
const sheetHtml = (withGlassPage: boolean) => renderToStaticMarkup(theme("en", (
  <>
    <RecordPage surface={withGlassPage ? "glass" : "plain"} back={{ label: "Cases", onClick: () => {} }} header={<section className="rounded-2xl border p-4">SUP-0002</section>}
      rail={{ sections: [{ id: "a", label: "Assignment", render: () => <RecordRailCard title="Assignment" icon={UserRound} cardId="page"><p>Omar</p></RecordRailCard> }] }}>
      <div>body</div>
    </RecordPage>
    {/* the sheet's container as RecordAsideSheet renders it (Radix portals do not render server-side): the same attributes */}
    <div data-record-aside-sheet="" className="sf-glass-pane fixed inset-x-0 bottom-0 space-y-4 px-4">
      <RecordRailCard title="Assignment" icon={UserRound} cardId="sheet"><p>Omar</p></RecordRailCard>
    </div>
  </>
), { "data-sheet": withGlassPage ? "glass" : "plain" }));
function sheetProbe() {
  const out: Record<string, { sheetBlur: string; pageBlur: string | null; sheetBg: string; pageBg: string | null }> = {};
  for (const c of Array.from(document.querySelectorAll<HTMLElement>("[data-sheet]"))) {
    const s = getComputedStyle(c.querySelector('[data-rail-card="sheet"]')!);
    const pEl = c.querySelector('[data-rail-card="page"]');
    const p = pEl ? getComputedStyle(pEl) : null;
    out[c.dataset.sheet!] = { sheetBlur: s.backdropFilter, pageBlur: p?.backdropFilter ?? null, sheetBg: s.backgroundColor, pageBg: p?.backgroundColor ?? null };
  }
  return out;
}

/* CL-r3-23 — form builder touch rules (the real FormBuilder markup hooks: the drag handle span and the section strip) */
const fld = (id: string, title: string) => ({ id, type: "text" as const, title, required: false, column: 1 as const });
const builderHtml = renderToStaticMarkup(theme("en", (
  <div data-builder="">
    <FormBuilder value={{ wizard: false, steps: [{ id: "main", title: "", sections: [
      { id: "a", title: "A", columns: 1 as const, rowId: "r_a", fields: [fld("n", "Name"), fld("x", "X")] },
      { id: "b", title: "B", columns: 1 as const, rowId: "r_b", fields: [fld("z", "Z")] },
    ] }] } as never} onChange={() => {}} />
  </div>
)));
function builderProbe() {
  // the real FormBuilder's field drag handle and the "Add section here" strip above a section
  const h = document.querySelector<HTMLElement>("[data-fb-section] span[draggable='true'][role='button'][aria-label^='Reorder'], [data-fb-section] span[draggable='true'][role='button']")!;
  const strip = document.querySelector<HTMLElement>("[data-fb-section] > div:first-child")!;
  if (!h || !strip || strip.children.length !== 1 || strip.firstElementChild!.tagName !== "BUTTON") throw new Error("the FormBuilder markup no longer carries the CSS hooks");
  return { handleMe: parseFloat(getComputedStyle(h).marginInlineEnd), stripH: Math.round(strip.getBoundingClientRect().height) };
}

/* CL-r4-17 — phone density */
const densityHtml = renderToStaticMarkup(theme("en", (
  <div data-density="">
    <dl className="grid">
      <ReadRow df={{ fieldname: "subject", fieldtype: "Data", label: "Subject" } as never} label="Subject" empty={false} notProvided="—">Printer jams</ReadRow>
      <ReadRow df={{ fieldname: "due", fieldtype: "Date", label: "Due" } as never} label="Due" empty={false} notProvided="—">2026-12-01</ReadRow>
    </dl>
    <RecordPage back={{ label: "Cases", onClick: () => {} }} header={<section className="rounded-2xl border p-4">SUP-0002</section>}
      rail={{ sections: [
        { id: "a", label: "Assignment", render: () => <RecordRailCard title="Assignment" icon={UserRound}><p>Assigned to Omar</p></RecordRailCard> },
        { id: "b", label: "Attachments", render: () => <RecordRailCard title="Attachments" icon={Paperclip}><p>None</p></RecordRailCard> },
      ] }}>
      <div>body</div>
    </RecordPage>
  </div>
)));
function densityProbe() {
  const tile = document.querySelector<HTMLElement>("[data-read-tone]")!.getBoundingClientRect();
  const row = getComputedStyle(document.querySelector<HTMLElement>("[data-read-row]")!);
  const cards = Array.from(document.querySelectorAll<HTMLElement>("[data-record-rail] [data-record-rail-card]"));
  // the second visible card's distance from the first (the rail's stack gap, whatever wrappers sit between)
  const second = cards.length > 1 ? cards[1].getBoundingClientRect().top - cards[0].getBoundingClientRect().bottom : null;
  const grid = document.querySelector<HTMLElement>("[data-record-page] > .grid");
  return { tileW: Math.round(tile.width), tileH: Math.round(tile.height), rowPy: parseFloat(row.paddingTop), rowPs: parseFloat(row.paddingInlineStart),
    cards: cards.length, railGap: second == null ? null : Math.round(second), gridGap: grid ? getComputedStyle(grid).rowGap : null };
}

describe.skipIf(!hasChrome)("FP.CL-r3-19 the phone toolbar row fits 360 px (Chromium)", () => {
  let res: ReturnType<typeof toolbarProbe>;
  beforeAll(async () => {
    const html = toolbarHtml("en") + toolbarHtml("ar");
    [res] = await inChromium(html, await buildPackageCss(html), [{ width: 360, height: 780, touch: true }], toolbarProbe);
  }, 120_000);
  it("FP.CL-r3-19 en and ar: Back · Details · Actions · Save · ⋯ all present, no sideways scroll, every control inside the 360 px viewport", () => {
    for (const k of ["en", "ar"]) {
      const r = res[k];
      expect(r.controls.length, `${k} ${JSON.stringify(r.controls)}`).toBeGreaterThanOrEqual(5);
      expect(r.scrollW, k).toBeLessThanOrEqual(r.rowW);
      for (const c of r.controls) { expect(c.left, `${k} ${c.text}`).toBeGreaterThanOrEqual(0); expect(c.right, `${k} ${c.text}`).toBeLessThanOrEqual(r.vw); }
    }
  });
});

describe.skipIf(!hasChrome)("FP.CL-r3-21 the phone Details sheet's glass (Chromium)", () => {
  let res: ReturnType<typeof sheetProbe>;
  beforeAll(async () => {
    const glass = sheetHtml(true); const plain = sheetHtml(false);
    const css = await buildPackageCss(glass + plain);
    const [a] = await inChromium(glass, css, [{ width: 390, height: 780, touch: true }], sheetProbe);
    const [b] = await inChromium(plain, css, [{ width: 390, height: 780, touch: true }], sheetProbe);
    res = { ...a, ...b };
  }, 120_000);
  it("FP.CL-r3-21 with a glass RecordPage mounted the sheet's RecordRailCard is glass (backdrop blur, the page card's look); beside a plain page it is not", () => {
    expect(res.glass.sheetBlur).toMatch(/blur\(/);
    expect(res.glass.sheetBlur).toBe(res.glass.pageBlur);
    expect(res.glass.sheetBg).toBe(res.glass.pageBg);
    expect(res.plain.sheetBlur === "none" || !/blur\(/.test(res.plain.sheetBlur)).toBe(true);
  });
});

describe.skipIf(!hasChrome)("FP.CL-r3-23 type configuration / form builder on touch (Chromium)", () => {
  let touch: ReturnType<typeof builderProbe>; let fine: ReturnType<typeof builderProbe>;
  beforeAll(async () => {
    const css = await buildPackageCss(builderHtml);
    [touch] = await inChromium(builderHtml, css, [{ width: 390, touch: true }], builderProbe);
    [fine] = await inChromium(builderHtml, css, [{ width: 1280, touch: false }], builderProbe);
  }, 120_000);
  it("FP.CL-r3-23 touch: the drag handle keeps 6 px after it and the Add-section strip is 44 px tall; a fine pointer keeps the layout", () => {
    expect(touch.handleMe).toBe(6);
    expect(touch.stripH).toBe(44);
    expect(fine.handleMe).toBe(0);
    expect(fine.stripH).toBe(8);
  });
});

describe.skipIf(!hasChrome)("FP.CL-r4-17 phone density: read rows, rail and page rhythm (Chromium)", () => {
  let phone: ReturnType<typeof densityProbe>; let desktop: ReturnType<typeof densityProbe>;
  beforeAll(async () => {
    const css = await buildPackageCss(densityHtml);
    [phone] = await inChromium(densityHtml, css, [{ width: 390, touch: true }], densityProbe);
    [desktop] = await inChromium(densityHtml, css, [{ width: 1280, touch: false }], densityProbe);
  }, 120_000);
  it("FP.CL-r4-17 the read row's icon tile is 28 px on a phone (32 on desktop), its row 8 px tall padding (10 on desktop); rail cards are 12 px apart on a phone (16 on desktop)", () => {
    expect([phone.tileW, phone.tileH]).toEqual([28, 28]);
    expect([desktop.tileW, desktop.tileH]).toEqual([32, 32]);
    expect(phone.rowPy).toBe(8);
    expect(desktop.rowPy).toBe(10);
    expect(phone.rowPs).toBe(38);
    expect(desktop.rowPs).toBe(44);
    expect(phone.cards).toBeGreaterThanOrEqual(2);
    expect(phone.railGap).toBe(12);
    expect(desktop.railGap).toBe(16);
    expect(phone.gridGap).toBe("12px");
    expect(desktop.gridGap).not.toBe("12px");
  });
});
