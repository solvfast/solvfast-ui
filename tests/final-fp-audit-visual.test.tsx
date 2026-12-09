// @vitest-environment node
/**
 * 0.12.0 final consolidation — feature-preservation stream (FP), follow-up audit, the CSS side (real Chromium, computed
 * styles over the real components' static markup and the package CSS as a consumer builds it; skipped — never passed —
 * without the pinned Chromium):
 *   FV-166 a FrappeFormView in the light and the dark theme: labels and values read light-on-dark in dark, dark-on-light
 *          in light, each with ≥ 4.5:1 contrast against the page;
 *   CL-r3-18 one Back on phones: while a record page draws its own Back the shell's top-bar Back is hidden (CSS :has),
 *          and a record without `back` keeps the shell's.
 */
import { beforeAll, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { buildPackageCss, hasChrome, inChromium } from "./helpers/browser-css";

const bp = vi.hoisted(() => ({ phone: false }));
vi.mock("../src/theme/breakpoints", async (orig) => ({ ...(await orig<typeof import("../src/theme/breakpoints")>()), useIsPhone: () => bp.phone }));

const { ThemeProvider, RecordPage, AppShell } = await import("../src");
const { FrappeFormView, FrappeProvider, createFrappeClient } = await import("../src/frappe");
const { createFixtureTransport } = await import("../src/frappe/testing");

/* FV-166 — the form in light and dark */
const MEMO = {
  name: "Memo", autoname: "hash", permissions: [{ role: "System Manager", permlevel: 0, read: 1, write: 1 }],
  fields: [
    { fieldname: "title", fieldtype: "Data", label: "Title" },
    { fieldname: "sec", fieldtype: "Section Break", label: "Contact", description: "How to reach the customer" },
    { fieldname: "phone_no", fieldtype: "Data", label: "Phone" },
  ],
};
const DOC = { doctype: "Memo", name: "M-1", title: "Printer jams", phone_no: "+966 5" };
const formHtml = (dark: boolean) => {
  const client = createFrappeClient({ transport: createFixtureTransport({ meta: { Memo: [MEMO as never] }, docs: { Memo: [DOC as never] } }) });
  const qc = new QueryClient();
  return renderToStaticMarkup(
    <div className={dark ? "sf-theme dark bg-background text-foreground" : "sf-theme bg-background text-foreground"} data-theme={dark ? "dark" : "light"} data-frame={dark ? "dark" : "light"}>
      <ThemeProvider defaultTheme={dark ? "dark" : "light"} defaultLanguage="en" storageKeys={null}>
        <QueryClientProvider client={qc}>
          <FrappeProvider client={client} session={{ user: "Administrator", roles: ["System Manager"] }}>
            <FrappeFormView bundle={{ doctype: "Memo", meta: MEMO as never, children: {} }} doc={DOC as never} onSave={async (d) => d} guardUnload={false}
              permissions={{ levels: [{ read: true, write: true }], can: (p: string) => p === "read" || p === "write", known: true } as never} />
          </FrappeProvider>
        </QueryClientProvider>
      </ThemeProvider>
    </div>,
  );
};
function formProbe() {
  const rgb = (c: string) => (c.match(/[\d.]+/g) ?? []).slice(0, 4).map(Number);
  const lum = (c: string) => {
    const [r, g, b] = rgb(c).map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  const out: Record<string, { bg: string; label: string; value: string; inputBg: string; labelL: number; valueL: number; bgL: number; labelC: number; valueC: number; found: boolean }> = {};
  for (const f of Array.from(document.querySelectorAll<HTMLElement>("[data-frame]"))) {
    const bg = getComputedStyle(f).backgroundColor;
    const labelEl = Array.from(f.querySelectorAll<HTMLElement>("label")).find((l) => l.textContent?.trim() === "Phone");
    const input = f.querySelector<HTMLInputElement>("input[value='+966 5'], input");
    const label = labelEl ? getComputedStyle(labelEl).color : "";
    const value = input ? getComputedStyle(input).color : "";
    const ib = input ? getComputedStyle(input).backgroundColor : "";
    // the input's own background when painted, else the page's
    const inputBg = ib && rgb(ib)[3] !== 0 && !/rgba\(0, 0, 0, 0\)/.test(ib) ? ib : bg;
    out[f.dataset.frame!] = { bg, label, value, inputBg, labelL: lum(label), valueL: lum(value), bgL: lum(bg), labelC: contrast(label, bg), valueC: contrast(value, inputBg), found: !!labelEl && !!input };
  }
  return out;
}

/* CL-r3-18 — the shell's phone Back yields to the record page's */
const shellHtml = (recordBack: boolean) => {
  bp.phone = true;
  try {
    return renderToStaticMarkup(
      <div data-shell-case={recordBack ? "record-back" : "no-record-back"}>
        <ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}>
          <AppShell brand={{ name: "Cases" }} items={[{ id: "cases", href: "/cases", label: "Cases" }]} currentPath="/cases/SUP-1" onNavigate={() => {}} search={false} assistant={false}
            back={{ fallbackHref: "/cases" }}>
            <RecordPage back={recordBack ? { label: "Cases", onClick: () => {} } : undefined} header={<section>SUP-0002</section>}><div>body</div></RecordPage>
          </AppShell>
        </ThemeProvider>
      </div>,
    );
  } finally { bp.phone = false; }
};
function shellProbe() {
  const out: Record<string, { shellBack: boolean; shellBackDisplay: string | null; recordBackVisible: number }> = {};
  for (const c of Array.from(document.querySelectorAll<HTMLElement>("[data-shell-case]"))) {
    const sb = c.querySelector<HTMLElement>('[data-sf-header="shell"] > [data-header-back]');
    const rb = Array.from(c.querySelectorAll<HTMLElement>("[data-record-page] [data-header-back]")).filter((b) => getComputedStyle(b).display !== "none" && b.getBoundingClientRect().width > 0);
    out[c.dataset.shellCase!] = { shellBack: !!sb, shellBackDisplay: sb ? getComputedStyle(sb).display : null, recordBackVisible: rb.length };
  }
  return out;
}

describe.skipIf(!hasChrome)("FP.FV-166 the Frappe form in the light and the dark theme (Chromium)", () => {
  let res: ReturnType<typeof formProbe>;
  beforeAll(async () => {
    const html = formHtml(false) + formHtml(true);
    [res] = await inChromium(html, await buildPackageCss(html), [{ width: 1280, touch: false }], formProbe);
  }, 120_000);
  it("FP.FV-166 dark: a dark page with light labels and values; light: the reverse; labels and values ≥ 4.5:1 against the page in both", () => {
    for (const k of ["light", "dark"]) expect(res[k].found, k).toBe(true);
    expect(res.light.bgL).toBeGreaterThan(0.7);
    expect(res.dark.bgL).toBeLessThan(0.1);
    expect(res.dark.labelL, JSON.stringify(res.dark)).toBeGreaterThan(res.dark.bgL);
    expect(res.light.labelL, JSON.stringify(res.light)).toBeLessThan(res.light.bgL);
    expect(res.dark.valueL).toBeGreaterThan(0.5);
    expect(res.light.valueL).toBeLessThan(0.1);
    for (const k of ["light", "dark"]) {
      expect(res[k].labelC, `${k} label ${JSON.stringify(res[k])}`).toBeGreaterThanOrEqual(4.5);
      expect(res[k].valueC, `${k} value ${JSON.stringify(res[k])}`).toBeGreaterThanOrEqual(4.5);
    }
  });
});

describe.skipIf(!hasChrome)("FP.CL-r3-18 one Back on phones: the shell's top-bar Back yields to the record page's (Chromium)", () => {
  let res: ReturnType<typeof shellProbe>;
  beforeAll(async () => {
    const html = shellHtml(true) + shellHtml(false);
    const css = await buildPackageCss(html);
    const [a] = await inChromium(shellHtml(true), css, [{ width: 390, height: 780, touch: true }], shellProbe);
    const [b] = await inChromium(shellHtml(false), css, [{ width: 390, height: 780, touch: true }], shellProbe);
    res = { ...a, ...b };
  }, 120_000);
  it("FP.CL-r3-18 390 px: with the record's Back the shell's Back is display:none and exactly one Back shows; a record without `back` keeps the shell's Back", () => {
    expect(res["record-back"].shellBack).toBe(true);
    expect(res["record-back"].shellBackDisplay).toBe("none");
    expect(res["record-back"].recordBackVisible).toBe(1);
    expect(res["no-record-back"].shellBack).toBe(true);
    expect(res["no-record-back"].shellBackDisplay).not.toBe("none");
    expect(res["no-record-back"].recordBackVisible).toBe(0);
  });
});
