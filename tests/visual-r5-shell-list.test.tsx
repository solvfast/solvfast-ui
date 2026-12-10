// @vitest-environment node
/**
 * 0.12.0-record.5 (visual) — record.3 CSS-only promises that had no test (ledger CL-r3-16, CL-r3-17, CL-r3-32), proven
 * with Chromium computed styles / geometry over the real components' markup and the package CSS as a consumer builds it:
 *   CL-r3-16 the phone record toolbar stays in view while the page (AppShell's <main>) scrolls; desktop: not sticky;
 *   CL-r3-17 AppShell sets --sf-app-top / --sf-shell-header-h (the top bar's height) and --sf-app-bottom (the phone
 *            bottom nav; 0 on desktop) on its root, and <main> pads its end by --sf-app-bottom on phones;
 *   CL-r3-32 the desktop / tablet list table draws each cell on one line (ellipsis, the full value as the tooltip), so
 *            every row has one height; `multiline` keeps wrapping.
 */
import { beforeAll, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { buildPackageCss, hasChrome, inChromium } from "./helpers/browser-css";

// the phone / desktop markup (useIsPhone reads matchMedia in a browser; the static render picks it here)
const bp = vi.hoisted(() => ({ phone: false }));
vi.mock("../src/theme/breakpoints", async (orig) => ({ ...(await orig<typeof import("../src/theme/breakpoints")>()), useIsPhone: () => bp.phone }));

const { AppShell } = await import("../src/shell/AppShell");
const { ThemeProvider } = await import("../src/theme/ThemeProvider");
const { RecordPage } = await import("../src/record/RecordPage");
const { ListTable } = await import("../src/list/parts/ListTable");
const { Button } = await import("../src/primitives/button");

const shellPage = (phone: boolean, lang: "en" | "ar") => {
  bp.phone = phone;
  try {
    return renderToStaticMarkup(
      <div className="sf-theme" data-case={`${phone ? "phone" : "desktop"}-${lang}`} style={{ height: 700, position: "relative", overflow: "hidden" }}>
        <ThemeProvider defaultLanguage={lang} defaultTheme="light" storageKeys={null}>
          <AppShell brand={{ name: "Acme" }} items={[{ id: "h", href: "/", label: "Home" }, { id: "c", href: "/c", label: "Cases" }]} currentPath="/c" onNavigate={() => {}}
            assistant={false} documentTitle={false} collapsedStorageKey={null}>
            <div data-probe-top="" style={{ height: "var(--sf-app-top)", width: 1 }} />
            <div data-probe-header="" style={{ height: "var(--sf-shell-header-h)", width: 1 }} />
            <div data-probe-bottom="" style={{ height: "var(--sf-app-bottom)", width: 1 }} />
            <RecordPage back={{ label: "Cases", onClick: () => {} }} actions={<Button size="sm">Save</Button>}
              header={<section className="rounded-2xl border p-4">SUP-0002 · Printer jams</section>}>
              <div style={{ height: 2400 }} data-long-body="">body</div>
            </RecordPage>
          </AppShell>
        </ThemeProvider>
      </div>,
    );
  } finally { bp.phone = false; }
};

interface ShellProbe {
  [c: string]: { top: number; header: number; bottom: number; barH: number; mainPb: number; toolbarPos: string; stuck: number | null; sticky: boolean };
}
function shellProbe(): ShellProbe {
  const out: ShellProbe = {};
  for (const c of Array.from(document.querySelectorAll<HTMLElement>("[data-case]"))) {
    const h = (sel: string) => c.querySelector<HTMLElement>(sel)!.getBoundingClientRect().height;
    const main = c.querySelector("main")!;
    const tb = c.querySelector<HTMLElement>("[data-record-toolbar]")!;
    const bar = main.parentElement!.firstElementChild as HTMLElement; // the overlaying top bar (phone and desktop navbars differ)
    // scroll the page far past the toolbar: a sticky row is still at the scroller's content top (under the bar)
    const before = tb.getBoundingClientRect().top - main.getBoundingClientRect().top;
    main.scrollTop = 1200;
    const after = tb.getBoundingClientRect().top - main.getBoundingClientRect().top;
    main.scrollTop = 0;
    out[c.dataset.case!] = {
      top: h("[data-probe-top]"), header: h("[data-probe-header]"), bottom: h("[data-probe-bottom]"), barH: bar.getBoundingClientRect().height,
      mainPb: parseFloat(getComputedStyle(main).paddingBottom), toolbarPos: getComputedStyle(tb).position,
      stuck: Math.round(after), sticky: tb.hasAttribute("data-record-toolbar-sticky") && Math.round(after) === Math.round(parseFloat(getComputedStyle(main).paddingTop)) && before >= 0,
    };
  }
  return out;
}

const LONG = "A very long subject that never fits in its column — the printer on the third floor jams on every second page";
type Row = { name: string; subject: string; status: string; customer: string; notes: string };
const ROWS: Row[] = [
  { name: "SUP-0002", subject: LONG, status: "Waiting for the customer to answer", customer: "Al Noor Trading, Contracting and General Maintenance Services Company W.L.L. (Riyadh branch)", notes: LONG },
  { name: "SUP-0003", subject: "Short", status: "Open", customer: "Acme", notes: "Short" },
];
const COLS = [
  { key: "name", label: "ID", field: "name" },
  { key: "subject", label: "Subject", field: "subject", href: () => "/c/SUP-0002" },
  { key: "status", label: "Status", field: "status", fieldtype: "Select" },
  { key: "customer", label: "Customer", field: "customer" },
];
const listHtml = (multiline: boolean) => renderToStaticMarkup(
  <div className="sf-theme" data-list={multiline ? "multi" : "single"} style={{ width: 760 }}>
    <ThemeProvider defaultLanguage="en" defaultTheme="light" storageKeys={null}>
      <ListTable<Row> columns={[...COLS, { key: "notes", label: "Notes", field: "notes", multiline: true }]} rows={ROWS} rowKey={(r) => r.name}
        sort={{ key: "name", dir: "asc" } as never} onSortToggle={() => {}} multiline={multiline} />
    </ThemeProvider>
  </div>,
);
interface ListProbe { [k: string]: { rowH: number[]; singleCells: { key: string; nowrap: boolean; ellipsis: boolean; cut: boolean; title: string | null }[]; notesWraps: boolean; subjectWraps: boolean } }
function listProbe(): ListProbe {
  const out: ListProbe = {};
  for (const l of Array.from(document.querySelectorAll<HTMLElement>("[data-list]"))) {
    const rows = Array.from(l.querySelectorAll<HTMLElement>("tbody tr"));
    const first = rows[0];
    const singleCells = Array.from(first.querySelectorAll<HTMLElement>('td[data-cell-line="single"]')).map((td) => {
      const text = td.querySelector<HTMLElement>("[data-cell-text]")!;
      const cs = getComputedStyle(text);
      return { key: (text.textContent ?? "").slice(0, 12), nowrap: getComputedStyle(td).whiteSpace === "nowrap", ellipsis: cs.textOverflow === "ellipsis",
        cut: text.scrollWidth > text.clientWidth + 1, title: td.getAttribute("title") };
    });
    const notes = Array.from(first.querySelectorAll<HTMLElement>("td")).find((td) => td.textContent?.startsWith("A very long") && !td.hasAttribute("data-cell-line"));
    out[l.dataset.list!] = { rowH: rows.map((r) => Math.round(r.getBoundingClientRect().height)), singleCells, notesWraps: !!notes && notes.getBoundingClientRect().height > 40,
      subjectWraps: Array.from(first.querySelectorAll<HTMLElement>("td")).filter((td) => td.textContent?.startsWith("A very long")).every((td) => getComputedStyle(td).whiteSpace !== "nowrap") };
  }
  return out;
}

describe.skipIf(!hasChrome)("R5-VIS-shell CL-r3-16 / CL-r3-17 — the phone record toolbar sticks; AppShell's geometry variables (Chromium)", () => {
  let phone: ShellProbe; let desktop: ShellProbe;
  beforeAll(async () => {
    const ph = shellPage(true, "en") + shellPage(true, "ar");
    const dt = shellPage(false, "en") + shellPage(false, "ar");
    const css = await buildPackageCss(ph + dt);
    [phone] = await inChromium(ph, css, [{ width: 390, height: 700, touch: true }], shellProbe);
    [desktop] = await inChromium(dt, css, [{ width: 1440, height: 700, touch: false }], shellProbe);
  }, 120_000);

  it("CL-r3-16 phone (390, en and ar): the record toolbar is position:sticky and, after scrolling <main> 1200 px, still sits at the scroller's content top (right under the bar)", () => {
    for (const k of ["phone-en", "phone-ar"]) {
      expect(phone[k].toolbarPos, k).toBe("sticky");
      expect(phone[k].sticky, `${k} stuck at ${phone[k].stuck}`).toBe(true);
    }
  });
  it("CL-r3-16 desktop (1440): no sticky marker, the toolbar scrolls away with the page", () => {
    for (const k of ["desktop-en", "desktop-ar"]) {
      expect(desktop[k].toolbarPos, k).not.toBe("sticky");
      expect(desktop[k].stuck!, k).toBeLessThan(0);
    }
  });
  it("CL-r3-17 --sf-app-top and --sf-shell-header-h equal the top bar's height (56 px) on phone and desktop; --sf-app-bottom is the bottom nav (64 px) on a phone, 0 on desktop; <main> pads its end by it", () => {
    for (const [k, v] of Object.entries({ ...phone, ...desktop })) {
      expect(v.top, k).toBe(56);
      expect(v.header, k).toBe(v.top);
      expect(v.barH, k).toBe(v.top);
    }
    for (const k of ["phone-en", "phone-ar"]) { expect(phone[k].bottom, k).toBe(64); expect(phone[k].mainPb, k).toBe(64); }
    for (const k of ["desktop-en", "desktop-ar"]) { expect(desktop[k].bottom, k).toBe(0); expect(desktop[k].mainPb, k).toBe(0); }
  });
});

describe.skipIf(!hasChrome)("R5-VIS-list CL-r3-32 — one-line list rows (Chromium)", () => {
  let res: ListProbe[] = [];
  beforeAll(async () => {
    const html = listHtml(false) + listHtml(true);
    res = await inChromium(html, await buildPackageCss(html), [{ width: 1440, touch: false }, { width: 800, touch: true }], listProbe);
  }, 120_000);

  it("every row has one height; long text / link / Select badge cells are one line, cut with an ellipsis, the full value as the tooltip", () => {
    for (const [i, r] of res.entries()) {
      const s = r.single;
      expect(new Set(s.rowH).size, `vp ${i} rows ${s.rowH}`).toBe(1);
      expect(s.singleCells.length).toBe(4);
      for (const c of s.singleCells) { expect(c.nowrap, c.key).toBe(true); expect(c.ellipsis, c.key).toBe(true); }
      const cut = s.singleCells.filter((c) => c.cut);
      expect(cut.length, `vp ${i}`).toBeGreaterThanOrEqual(2); // subject (a link) and customer at least
      expect(s.singleCells.find((c) => c.key.startsWith("A very long"))!.title).toBe(LONG);
    }
  });
  it("ColumnDef.multiline (Notes) keeps wrapping; the list's `multiline` wraps every cell (no single-line cell)", () => {
    for (const r of res) {
      expect(r.single.notesWraps).toBe(true);
      expect(r.single.subjectWraps).toBe(false);
      expect(r.multi.singleCells).toHaveLength(0);
      expect(r.multi.subjectWraps).toBe(true);
    }
  });
});
