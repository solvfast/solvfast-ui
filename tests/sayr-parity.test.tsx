/** 0.11.0-rc.1 SayrRecordPage parity options (all opt-in): GAP-07 SLA countdown. SIMULATED backend only. */
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import * as React from "react";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import { createFrappeClient } from "../src/frappe/client";
import { FrappeProvider } from "../src/frappe/FrappeProvider";
import type { DocPerm, DocTypeMeta, FrappeDoc } from "../src/frappe/contract";
import { createFixtureTransport, type FixtureHandler } from "../src/frappe/testing";
import { RECORD_PAGE_METHOD, SayrRecordPage, type RecordPageData, type SayrRecordPageProps } from "../src/sayr";
import { systemTimeToEpoch } from "../src/frappe/services/format";
import { polyfills } from "./helpers/form-harness";

beforeAll(polyfills);
afterEach(() => { cleanup(); window.localStorage.clear(); });

const T = "2026-11-10 09:00:00.000000";
const ALL: DocPerm[] = [{ role: "System Manager", permlevel: 0, read: 1, write: 1, create: 1, delete: 1, share: 1 }];
export const BUG: DocTypeMeta = {
  name: "Ticket Bug", autoname: "hash", title_field: "title", permissions: ALL,
  fields: [{ fieldname: "title", fieldtype: "Data", label: "Title" }, { fieldname: "summary", fieldtype: "Data", label: "Summary" }],
};
export const doc = { doctype: "Ticket Bug", name: "TKT-00008", owner: "omar@x.test", creation: T, modified: T, modified_by: "Administrator", docstatus: 0, title: "Login does nothing" } as FrappeDoc;
export const PAGE = (over: Partial<RecordPageData> = {}): RecordPageData => ({
  header: { owner: "omar@x.test", owner_name: "Omar Ali", creation: T, modified_by: "Administrator", modified_by_name: "Administrator", modified: T },
  lifecycle_deployed: true,
  lifecycle: null,
  sla: {
    deployed: true, policy: "SEAR-SLA-00001", policy_name: "Test Support SLA", level: "Service", calendar_name: null, priority: "High",
    targets: { first_response: 3600, resolution: 28800 },
    clock: { status: "Running", first_response: { due: "2026-11-11 10:00:00", met_on: null, breached: false }, resolution: { due: "2026-11-11 17:00:00", met_on: null, breached: false } },
  },
  assignment: { todo_description: null },
  tasks: [],
  ...over,
});

export function mountPage(o: { page?: RecordPageData; props?: Partial<SayrRecordPageProps>; lang?: "en" | "ar"; handlers?: Record<string, FixtureHandler>; meta?: DocTypeMeta; docs?: FrappeDoc[]; tz?: string } = {}) {
  const transport = createFixtureTransport(
    { meta: { "Ticket Bug": [o.meta ?? BUG] }, docs: { "Ticket Bug": o.docs ?? [doc] } },
    { handlers: { [RECORD_PAGE_METHOD]: () => ({ message: o.page ?? PAGE() }), ...o.handlers } },
  );
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const utils = render(
    <QueryClientProvider client={qc}>
      <FrappeProvider client={createFrappeClient({ transport })} queryClient={qc} session={{ user: "Administrator", fullName: "Administrator", roles: ["System Manager"] }}
        formatContext={o.tz ? { timeZone: { system: o.tz, user: o.tz } } : undefined}>
        <ThemeProvider defaultLanguage={o.lang ?? "en"} storageKeys={null}>
          <SayrRecordPage doctype="Ticket Bug" name="TKT-00008" {...o.props} />
        </ThemeProvider>
      </FrappeProvider>
    </QueryClientProvider>,
  );
  const calls = (m?: string) => transport.store.calls.filter((c) => !m || c.method === m);
  return { ...utils, calls, transport };
}

describe("GAP-07 SLA countdown (slaCountdown)", () => {
  it("SP.sla.1 default: due dates only, no countdown", async () => {
    const { container } = mountPage();
    await waitFor(() => expect(screen.getByText("Test Support SLA")).toBeTruthy());
    expect(container.querySelector("[data-sla-countdown]")).toBeNull();
  });

  it("SP.sla.2 time left per open target, read in the system time zone; At risk past the host's ratio; it ticks", async () => {
    let now = Date.UTC(2026, 10, 11, 9, 30, 0); // 30 min before the first-response due (10:00 UTC)
    const { container } = mountPage({ tz: "UTC", props: { slaCountdown: { atRiskRatio: 0.4, tickMs: 20, now: () => now } } });
    await waitFor(() => expect(container.querySelectorAll("[data-sla-countdown]")).toHaveLength(2));
    const [fr, res] = [...container.querySelectorAll("[data-sla-countdown]")];
    expect(fr!.textContent).toContain("30 min left");
    expect(fr!.getAttribute("data-sla-countdown")).toBe("at-risk"); // 50 % of 1 h used ≥ 40 %
    expect(fr!.textContent).toContain("At risk");
    expect(res!.textContent).toContain("7 h 30 min left");
    expect(res!.getAttribute("data-sla-countdown")).toBe("ok");
    now += 31 * 60 * 1000;
    await waitFor(() => expect(container.querySelector("[data-sla-countdown]")!.textContent).toContain("Overdue by 1 min"));
    expect(container.querySelector("[data-sla-countdown]")!.getAttribute("data-sla-countdown")).toBe("overdue");
  });

  it("SP.sla.3 atRiskSeconds; a paused clock and a met target have no countdown (ar)", async () => {
    const now = Date.UTC(2026, 10, 11, 16, 0, 0);
    const page = PAGE();
    const sla = page.sla as Extract<RecordPageData["sla"], { deployed: true }>;
    sla.clock = { ...sla.clock!, first_response: { due: "2026-11-11 10:00:00", met_on: "2026-11-11 09:10:00", breached: false } };
    const { container, unmount } = mountPage({ page, tz: "UTC", lang: "ar", props: { slaCountdown: { atRiskSeconds: 2 * 3600, now: () => now } } });
    await waitFor(() => expect(container.querySelectorAll("[data-sla-countdown]")).toHaveLength(1));
    const res = container.querySelector("[data-sla-countdown]")!;
    expect(res.getAttribute("data-sla-countdown")).toBe("at-risk"); // 1 h left ≤ 2 h
    expect(res.textContent).toContain("متبقٍ 1 س");
    expect(res.textContent).toContain("معرّضة للخطر");
    unmount();
    const paused = PAGE();
    (paused.sla as Extract<RecordPageData["sla"], { deployed: true }>).clock!.status = "Paused";
    const p = mountPage({ page: paused, tz: "UTC", props: { slaCountdown: true } });
    await waitFor(() => expect(p.container.querySelector("[data-sla-status='Paused']")).toBeTruthy());
    expect(p.container.querySelector("[data-sla-countdown]")).toBeNull();
  });

  it("SP.sla.4 systemTimeToEpoch reads the wall time in the system zone", () => {
    expect(systemTimeToEpoch("2026-11-11 10:00:00", "UTC")).toBe(Date.UTC(2026, 10, 11, 10, 0, 0));
    expect(systemTimeToEpoch("2026-11-11 10:00:00.123456", "Asia/Riyadh")).toBe(Date.UTC(2026, 10, 11, 7, 0, 0));
    expect(systemTimeToEpoch("2026-07-01 12:00:00", "Europe/Berlin")).toBe(Date.UTC(2026, 6, 1, 10, 0, 0));
    expect(Number.isNaN(systemTimeToEpoch(null))).toBe(true);
  });
});
