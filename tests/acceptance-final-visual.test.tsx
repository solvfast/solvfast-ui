/**
 * 0.12.0-rc.1 — acceptance R3 (rc-artifacts/acceptance-final/ACCEPTANCE.md) reported a Frappe section's "Edit · <section>"
 * as 64 × 43 px on phones. Evidence, not a fix: the touch target is the 44 px ::after (sf-mobile.css §3), and in the app it
 * covers y 372–416 (44 px; only the sample at exactly 372.0, the card's own top edge, resolves to the card) — the
 * acceptance's whole-pixel scan from the centre counted 43 samples. This guard keeps the real markup (a FrappeRecordPage
 * on the SIMULATED backend, rendered in jsdom) at 44 px in Chromium with the package CSS (tests/helpers/browser-css),
 * scanned at quarter-pixel steps; desktop keeps its layout.
 */
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { cleanup, render, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import { createFrappeClient } from "../src/frappe/client";
import { FrappeProvider } from "../src/frappe/FrappeProvider";
import { FrappeRecordPage } from "../src/frappe";
import type { DocPerm, DocTypeMeta, FrappeDoc } from "../src/frappe/contract";
import { createFixtureTransport } from "../src/frappe/testing";
import { polyfills } from "./helpers/form-harness";
import { buildPackageCss, hasChrome, inChromium } from "./helpers/browser-css";

beforeAll(polyfills);
afterEach(cleanup);

const T = "2026-11-02 09:00:00.000000";
const SM: DocPerm = { role: "System Manager", permlevel: 0, read: 1, write: 1, create: 1 };
const CUSTOMER: DocTypeMeta = { name: "Customer", autoname: "hash", title_field: "customer_name", permissions: [SM],
  fields: [{ fieldname: "details", fieldtype: "Section Break", label: "Details" }, { fieldname: "customer_name", fieldtype: "Data", label: "Customer Name" }, { fieldname: "mobile_no", fieldtype: "Data", label: "Mobile" }] };

async function sectionMarkup(): Promise<string> {
  const t = createFixtureTransport({
    meta: { Customer: [CUSTOMER] },
    docs: { Customer: [{ doctype: "Customer", name: "CUST-1", customer_name: "Ali", mobile_no: "+966 50 000 0000", docstatus: 0, owner: "sara@x.org", modified: T, creation: T }] as FrappeDoc[] },
  }, { permissions: { user: "sara@x.org", roles: ["System Manager"] } });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}><QueryClientProvider client={qc}>
    <FrappeProvider client={createFrappeClient({ transport: t })} queryClient={qc} session={t.store.session} serverMessages={false}>
      <FrappeRecordPage doctype="Customer" name="CUST-1" onBack={() => {}} connections={false} />
    </FrappeProvider></QueryClientProvider></ThemeProvider>);
  await waitFor(() => expect(document.querySelector("[data-section-edit]")).toBeTruthy());
  const section = document.querySelector("[data-section-edit]")!.closest("section[data-section]")!;
  // the section card as the page draws it, at the top of a padded page (the acceptance measured the first card)
  return `<div class="sf-theme" data-theme="light" style="padding:24px 16px">${section.outerHTML}</div>`;
}

type R = { hit: number; btnTop: number; headerTop: number; headerH: number; toolsDisplay: string };
function probe(): R {
  const e = document.querySelector<HTMLElement>("[data-section-edit]")!;
  const r = e.getBoundingClientRect();
  // the acceptance's scan from the centre, at quarter-pixel steps (a 0.5 px clip is not lost to rounding)
  const cx = r.left + r.width / 2; const cy = r.top + r.height / 2;
  const ok = (x: number, y: number) => { const t = document.elementFromPoint(x, y); return !!t && (t === e || e.contains(t)); };
  let u = 0; let d = 0;
  while (u < 40 && ok(cx, cy - u - 0.25)) u += 0.25;
  while (d < 40 && ok(cx, cy + d + 0.25)) d += 0.25;
  const header = e.closest("header")!;
  const hr = header.getBoundingClientRect();
  return { hit: u + d + 0.25, btnTop: r.top, headerTop: hr.top, headerH: hr.height, toolsDisplay: getComputedStyle(e.closest("header > span")!).display };
}

describe.skipIf(!hasChrome)("acceptance R3 (evidence) — the section Edit's touch target is 44 px tall", () => {
  it("phones (touch, 360 / 390): ≥ 44 px vertically, inside the 44 px header row; desktop: the tools box is unchanged (block)", async () => {
    const html = await sectionMarkup();
    const css = await buildPackageCss(html);
    const [p360, p390, desk] = await inChromium(html, css, [{ width: 360, touch: true }, { width: 390, touch: true }, { width: 1440, touch: false }], probe);
    for (const p of [p360!, p390!]) {
      expect(p.hit).toBeGreaterThanOrEqual(43.75); // 44 px at the scan's resolution
      expect(p.headerH).toBeGreaterThanOrEqual(44);
    }
    expect(desk!.toolsDisplay).toBe("block");
  }, 120_000);
});
