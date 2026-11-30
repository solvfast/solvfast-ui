/**
 * rc.4 DSGAPS milestone 2 (L1 + L3 jsdom / simulated backend; nothing ran against a real site):
 *  R4H.1 assignment descriptions render as text (SHOWCASE bug: raw "<p>" in the sidebar)
 *  R4H.2 FrappeSidebarFollowers / FrappeSidebarSeenBy: stock methods, self-hiding, Follow toggle
 *  R4H.3 SlaStateBadge / SlaCountdown prefer the server's at_risk; fallback threshold; PlaybookChecklist hands ticks back
 *  R4H.4 FrappeLinkSearchDialog: search_link with the field's filters + standard filters, More, pick
 */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import { createFrappeClient, type FrappeTransport } from "../src/frappe/client";
import { FrappeProvider } from "../src/frappe/FrappeProvider";
import type { DocTypeMeta, FrappeDoc } from "../src/frappe/contract";
import { createFixtureTransport } from "../src/frappe/testing";
import { FrappeAssignTo, FrappeSidebarFollowers, FrappeSidebarSeenBy, FrappeLinkSearchDialog, FOLLOW_USERS_METHOD, UPDATE_FOLLOW_METHOD } from "../src/frappe";
import { SlaStateBadge, SlaCountdown, PlaybookChecklist } from "../src/sayr";

beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  const proto = Element.prototype as unknown as Record<string, unknown>;
  for (const m of ["scrollIntoView", "setPointerCapture", "releasePointerCapture"]) proto[m] ??= () => {};
  proto.hasPointerCapture ??= () => false;
});
afterEach(cleanup);

function wrap(transport: FrappeTransport, ui: React.ReactElement, session = { user: "sara@x.org", roles: ["System Manager"] }) {
  const client = createFrappeClient({ transport });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}><FrappeProvider client={client} queryClient={qc} session={session} serverMessages={false}><ThemeProvider>{ui}</ThemeProvider></FrappeProvider></QueryClientProvider>);
}

const TASK: DocTypeMeta = {
  name: "Task Item", autoname: "hash", track_changes: 1, track_seen: 1, track_views: 1,
  permissions: [{ role: "System Manager", permlevel: 0, read: 1, write: 1, create: 1, delete: 1, select: 1 }],
  fields: [
    { fieldname: "subject", fieldtype: "Data", label: "Subject" },
    { fieldname: "status", fieldtype: "Select", label: "Status", options: "Open\nClosed", in_standard_filter: 1 },
    { fieldname: "city", fieldtype: "Data", label: "City", in_standard_filter: 1 },
  ],
} as DocTypeMeta;
const T0 = "2026-11-02 09:00:00.000000";
const doc: FrappeDoc = { doctype: "Task Item", name: "T-1", subject: "Call", docstatus: 0, owner: "sara@x.org", modified: T0, creation: T0, _seen: JSON.stringify(["sara@x.org", "omar@x.org"]) } as FrappeDoc;

describe("R4H.1 assignment description as text", () => {
  it("a Text Editor description shows its text, never the markup", async () => {
    const t = createFixtureTransport({ meta: { "Task Item": [TASK] }, docs: { "Task Item": [doc] } });
    const docinfo = { attachments: [], communications: [], comments: [], versions: [], assignments: [{ owner: "omar@x.org", description: "<p>Call <b>back</b> today</p>" }], assignment_logs: [], user_info: {} } as never;
    wrap(t, <FrappeAssignTo layout="sidebar" doc={doc} bundle={{ doctype: "Task Item", meta: TASK, children: {} }} docinfo={docinfo} user="sara@x.org" canAssign canWrite />);
    const el = await waitFor(() => { const d = document.querySelector("[data-assignee-description]"); expect(d).toBeTruthy(); return d!; });
    expect(el.textContent).toBe("Call back today");
    expect(document.body.innerHTML).not.toContain("&lt;p&gt;");
  });
});

describe("R4H.2 Followers / Seen by for any Frappe form", () => {
  it("lists followers, follows the viewer with update_follow, hides without track_changes", async () => {
    let followers = [{ user: "omar@x.org" }];
    const calls: [string, Record<string, unknown>][] = [];
    const transport: FrappeTransport = async (method, args) => {
      calls.push([method, args]);
      if (method === FOLLOW_USERS_METHOD) return { message: followers };
      if (method === UPDATE_FOLLOW_METHOD) { followers = [...followers, { user: "sara@x.org" }]; return { message: { name: "DF-1" } }; }
      return {};
    };
    const { unmount } = wrap(transport, <FrappeSidebarFollowers doctype="Task Item" name="T-1" meta={TASK} doc={doc} />);
    expect(await screen.findByText("omar@x.org")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Follow" }));
    await waitFor(() => expect(document.querySelector('[data-follow-toggle="unfollow"]')).toBeTruthy());
    expect(calls.find(([m]) => m === UPDATE_FOLLOW_METHOD)?.[1]).toEqual({ doctype: "Task Item", doc_name: "T-1", following: true });
    unmount();
    wrap(transport, <FrappeSidebarFollowers doctype="Task Item" name="T-1" meta={{ ...TASK, track_changes: 0 }} doc={doc} />);
    expect(document.querySelector("[data-sidebar-section=followers]")).toBeNull();
  });
  it("Seen by lists _seen users and the view count; nothing without track_seen / track_views", () => {
    const transport: FrappeTransport = async () => ({});
    const { unmount } = wrap(transport, <FrappeSidebarSeenBy doc={doc} meta={TASK} docinfo={{ views: [{}, {}, {}] } as never} />);
    expect(document.querySelectorAll("[data-seen-user]").length).toBe(2);
    expect(document.querySelector("[data-view-count]")?.getAttribute("data-view-count")).toBe("3");
    unmount();
    wrap(transport, <FrappeSidebarSeenBy doc={doc} meta={{ ...TASK, track_seen: 0, track_views: 0 }} />);
    expect(document.querySelector("[data-sidebar-section=seen-by]")).toBeNull();
  });
});

describe("R4H.3 SLA badge / countdown, playbook checklist (display only)", () => {
  const theme = (ui: React.ReactElement) => render(<ThemeProvider>{ui}</ThemeProvider>);
  it("SlaStateBadge: breached › at risk › status", () => {
    const { unmount } = theme(<><SlaStateBadge status="Running" breached /><SlaStateBadge status="Running" atRisk /><SlaStateBadge status="Paused" /><SlaStateBadge /></>);
    expect([...document.querySelectorAll("[data-sla-state]")].map((e) => e.getAttribute("data-sla-state"))).toEqual(["breached", "at-risk", "paused"]);
    unmount();
  });
  it("SlaCountdown: the server's at_risk wins over the host threshold; overdue; met → nothing", () => {
    const now = () => Date.parse("2026-11-30T10:00:00Z");
    const due = "2026-11-30 11:00:00";
    const { unmount } = theme(<SlaCountdown target={{ due, met_on: null, breached: false, at_risk: false }} systemTimeZone="UTC" atRiskRatio={0.1} totalSeconds={36000} now={now} />);
    expect(document.querySelector("[data-sla-countdown]")?.getAttribute("data-sla-countdown")).toBe("ok");
    unmount();
    const b = theme(<SlaCountdown target={{ due, met_on: null, breached: false }} systemTimeZone="UTC" atRiskRatio={0.5} totalSeconds={7200} now={now} />);
    expect(document.querySelector("[data-sla-countdown]")?.getAttribute("data-sla-countdown")).toBe("at-risk");
    b.unmount();
    const u = theme(<SlaCountdown target={{ due, met_on: null, breached: false, used_percent: 85 }} systemTimeZone="UTC" atRiskRatio={0.8} totalSeconds={360000} now={now} />);
    expect(document.querySelector("[data-sla-countdown]")?.getAttribute("data-sla-countdown")).toBe("at-risk"); // server used_percent ≥ ratio
    u.unmount();
    const c = theme(<SlaCountdown target={{ due: "2026-11-30 09:00:00", met_on: null, breached: false }} systemTimeZone="UTC" now={now} />);
    expect(document.querySelector("[data-sla-countdown]")?.getAttribute("data-sla-countdown")).toBe("overdue");
    c.unmount();
    theme(<SlaCountdown target={{ due, met_on: "2026-11-30 09:30:00", breached: false }} now={now} />);
    expect(document.querySelector("[data-sla-countdown]")).toBeNull();
  });
  it("PlaybookChecklist hands a tick back; no ticking without can_tick", () => {
    const onTick = vi.fn();
    const list = { name: "CL-1", playbook_title: "Onboarding", checks_done: 0, checks_total: 1, can_tick: true,
      steps: [{ name: "S-1", step_title: "Call the client", instruction: "<p>Within <b>1 day</b></p>", done_check: true, done: false, done_by: null }] };
    const { unmount } = theme(<PlaybookChecklist checklist={list} onTick={onTick} />);
    expect(screen.getByText("Within 1 day")).toBeTruthy();
    fireEvent.click(screen.getByRole("checkbox", { name: "Call the client" }));
    expect(onTick).toHaveBeenCalledWith("S-1", true);
    unmount();
    theme(<PlaybookChecklist checklist={{ ...list, can_tick: false }} onTick={onTick} />);
    expect((screen.getByRole("checkbox") as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("R4H.4 FrappeLinkSearchDialog", () => {
  it("searches with the field's filters and the standard filters, offers More, picks a row", async () => {
    const meta = createFixtureTransport({ meta: { "Task Item": [TASK] }, docs: {} });
    const searches: Record<string, unknown>[] = [];
    const transport: FrappeTransport = async (method, args) => {
      if (method === "frappe.desk.search.search_link") {
        searches.push(args);
        const n = Number(args.page_length);
        return { message: Array.from({ length: n === 20 ? 20 : 23 }, (_, i) => ({ value: `T-${i + 1}`, description: `row ${i + 1}` })) };
      }
      return meta(method, args);
    };
    const onSelect = vi.fn();
    const onOpenChange = vi.fn();
    wrap(transport, <FrappeLinkSearchDialog doctype="Task Item" open onOpenChange={onOpenChange} onSelect={onSelect} initialText="Ca" searchOptions={{ filters: [["status", "!=", "Cancelled"]], referenceDoctype: "Deal" }} />);
    const dlg = await screen.findByRole("dialog");
    await waitFor(() => expect(searches.length).toBe(1));
    expect(searches[0]).toMatchObject({ doctype: "Task Item", txt: "Ca", page_length: 20, reference_doctype: "Deal" });
    expect(JSON.parse(String(searches[0].filters))).toEqual([["status", "!=", "Cancelled"]]);
    fireEvent.change(await within(dlg).findByLabelText("City"), { target: { value: "Riy" } });
    fireEvent.click(within(dlg).getByRole("button", { name: "Search" }));
    await waitFor(() => expect(searches.length).toBe(2));
    expect(JSON.parse(String(searches[1].filters))).toEqual([["status", "!=", "Cancelled"], ["city", "like", "%Riy%"]]);
    fireEvent.click(await within(dlg).findByRole("button", { name: "More" }));
    await waitFor(() => expect(searches.length).toBe(3));
    expect(searches[2].page_length).toBe(40);
    fireEvent.click(await within(dlg).findByText("T-23"));
    expect(onSelect).toHaveBeenCalledWith("T-23", expect.objectContaining({ value: "T-23" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
  it("a reopened dialog searches with the new text and no leftover filters (kept mounted by its host)", async () => {
    const meta = createFixtureTransport({ meta: { "Task Item": [TASK] }, docs: {} });
    const searches: Record<string, unknown>[] = [];
    const transport: FrappeTransport = async (method, args) => {
      if (method === "frappe.desk.search.search_link") { searches.push(args); return { message: [{ value: "T-1" }] }; }
      return meta(method, args);
    };
    const client = createFrappeClient({ transport });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const ui = (open: boolean, initialText: string) => (
      <QueryClientProvider client={qc}><FrappeProvider client={client} queryClient={qc} serverMessages={false}><ThemeProvider>
        <FrappeLinkSearchDialog doctype="Task Item" open={open} onOpenChange={() => {}} onSelect={() => {}} initialText={initialText} />
      </ThemeProvider></FrappeProvider></QueryClientProvider>
    );
    const r = render(ui(true, "Ab"));
    await waitFor(() => expect(searches.length).toBe(1));
    fireEvent.change(await screen.findByLabelText("City"), { target: { value: "Jed" } });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    await waitFor(() => expect(searches.length).toBe(2));
    r.rerender(ui(false, "Ab"));
    r.rerender(ui(true, "Zed"));
    await waitFor(() => expect(searches.length).toBe(3));
    expect(searches[2]).toMatchObject({ txt: "Zed" });
    expect(JSON.parse(String(searches[2].filters))).toEqual([]);
  });
});
