/** R-DS-4 (ARCH → RESPLAYOUT): SayrRecordPage's SLA "At risk" prefers the server's working-time verdict (`at_risk`) or
 *  share used (`used_percent`) over the browser's wall-clock ratio, which stays the fallback. SIMULATED backend (L3). */
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { act, cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import type { RecordPageData } from "../src/sayr";
import { polyfills } from "./helpers/form-harness";
import { PAGE, mountPage } from "./sayr-parity.test";

beforeAll(polyfills);
afterEach(() => { cleanup(); window.localStorage.clear(); });

const NOW = Date.UTC(2026, 10, 11, 9, 30, 0); // first response: 50 % of 1 h used by the clock; resolution: ~6 %
function page(fr: Record<string, unknown>, res: Record<string, unknown> = {}): RecordPageData {
  const p = PAGE();
  const sla = p.sla as Extract<RecordPageData["sla"], { deployed: true }>;
  sla.clock = { ...sla.clock!, first_response: { ...sla.clock!.first_response, ...fr }, resolution: { ...sla.clock!.resolution, ...res } } as never;
  return p;
}
async function states(p: RecordPageData) {
  const { container } = mountPage({ page: p, tz: "UTC", props: { slaCountdown: { atRiskRatio: 0.4, now: () => NOW } } });
  await waitFor(() => expect(container.querySelectorAll("[data-sla-countdown]")).toHaveLength(2));
  return [...container.querySelectorAll("[data-sla-countdown]")].map((e) => e.getAttribute("data-sla-countdown"));
}

describe("R-DS-4 server-side At risk", () => {
  it("no server fields: the wall-clock ratio decides (unchanged)", async () => {
    expect(await states(page({}))).toEqual(["at-risk", "ok"]);
  });
  it("at_risk from the server wins both ways", async () => {
    expect(await states(page({ at_risk: 0 }, { at_risk: 1 }))).toEqual(["ok", "at-risk"]);
  });
  it("used_percent (working minutes) is compared with the host's ratio", async () => {
    expect(await states(page({ used_percent: 10 }, { used_percent: 85 }))).toEqual(["ok", "at-risk"]);
  });
});

describe("SayrRecordPage keeps an unsaved edit across the phone breakpoint", () => {
  it("type at 390, rotate to 844: the value and the Not Saved state stay", async () => {
    let w = 390;
    const ls = new Set<() => void>();
    const prev = window.matchMedia;
    window.matchMedia = ((q: string) => {
      const m = /(not all and )?\(min-width: (\d+)px\)/.exec(q);
      return { media: q, get matches() { const hit = m ? w >= Number(m[2]) : false; return m ? (m[1] ? !hit : hit) : false; },
        addEventListener: (_: string, l: () => void) => ls.add(l), removeEventListener: (_: string, l: () => void) => ls.delete(l), addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false };
    }) as unknown as typeof window.matchMedia;
    try {
      mountPage({ tz: "UTC", props: { viewFirst: false } }); // editable at once (read-first is the default since 0.12.0-record.3)
      const box = await screen.findByLabelText("Summary") as HTMLInputElement;
      fireEvent.change(box, { target: { value: "draft text" } });
      fireEvent.blur(box);
      await waitFor(() => expect(screen.getAllByText("Not Saved").length).toBeGreaterThan(0));
      act(() => { w = 844; for (const l of [...ls]) l(); });
      expect((screen.getByLabelText("Summary") as HTMLInputElement).value).toBe("draft text");
      expect(screen.getAllByText("Not Saved").length).toBeGreaterThan(0);
    } finally { window.matchMedia = prev; }
  });
});
