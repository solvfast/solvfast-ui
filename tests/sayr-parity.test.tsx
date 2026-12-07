/** 0.11.0-rc.1 SayrRecordPage parity options (all opt-in): GAP-07 SLA countdown, GAP-08 rail extras. SIMULATED backend only. */
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import { createFrappeClient } from "../src/frappe/client";
import { FrappeProvider } from "../src/frappe/FrappeProvider";
import type { DocPerm, DocTypeMeta, FrappeDoc } from "../src/frappe/contract";
import { createFixtureTransport, type FixtureHandler } from "../src/frappe/testing";
import { FOLLOW_USERS_METHOD, RECORD_PAGE_METHOD, SayrRecordPage, UPDATE_FOLLOW_METHOD, type RecordPageData, type SayrRecordPageProps } from "../src/sayr";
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

export function mountPage(o: { page?: RecordPageData; props?: Partial<SayrRecordPageProps>; lang?: "en" | "ar"; handlers?: Record<string, FixtureHandler>; meta?: DocTypeMeta; docs?: FrappeDoc[]; tz?: string; roles?: string[]; user?: string } = {}) {
  const transport = createFixtureTransport(
    { meta: { "Ticket Bug": [o.meta ?? BUG] }, docs: { "Ticket Bug": o.docs ?? [doc] }, user: o.user },
    { handlers: { [RECORD_PAGE_METHOD]: () => ({ message: o.page ?? PAGE() }), ...o.handlers } },
  );
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const utils = render(
    <QueryClientProvider client={qc}>
      <FrappeProvider client={createFrappeClient({ transport })} queryClient={qc} session={{ user: o.user ?? "Administrator", fullName: o.user ?? "Administrator", roles: o.roles ?? ["System Manager"] }}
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
  it("SP.sla.1 slaCountdown={false}: due dates only, no countdown (the default up to 0.12.0-record.2)", async () => {
    const { container } = mountPage({ props: { slaCountdown: false } });
    await waitFor(() => expect(screen.getByText("Test Support SLA")).toBeTruthy());
    expect(container.querySelector("[data-sla-countdown]")).toBeNull();
  });

  it("SP.sla.1b default (0.12.0-record.3): the open targets count down", async () => {
    const { container } = mountPage();
    await waitFor(() => expect(screen.getByText("Test Support SLA")).toBeTruthy());
    await waitFor(() => expect(container.querySelectorAll("[data-sla-countdown]").length).toBeGreaterThan(0));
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

const RICH: DocTypeMeta = {
  ...BUG, track_changes: 1, track_seen: 1, track_views: 1, image_field: "photo", has_web_view: 1, is_published_field: "published",
  fields: [...BUG.fields, { fieldname: "photo", fieldtype: "Attach Image", label: "Photo" }, { fieldname: "published", fieldtype: "Check", label: "Published" }, { fieldname: "route", fieldtype: "Data", label: "Route" }],
};
const richDoc = { ...doc, _seen: JSON.stringify(["omar@x.test", "Administrator"]), published: 1, route: "tickets/tkt-00008", photo: "" } as FrappeDoc;
const ALL_EXTRAS = { tags: true, share: true, followers: true, seenBy: true, likes: true, website: true, headerImage: true } as const;

describe("GAP-08 rail extras (railExtras)", () => {
  it("SP.rx.1b default (0.12.0-record.3): every extra but See on Website, each where the DocType has the feature", async () => {
    const { container } = mountPage({ meta: RICH, docs: [richDoc] });
    await waitFor(() => expect(container.querySelector("[data-rail-card='tags']")).toBeTruthy());
    for (const id of ["shared", "likes"]) expect(container.querySelector(`[data-rail-card='${id}']`)).toBeTruthy();
    expect(container.querySelector("[data-web-link]")).toBeNull();
  });

  it("SP.rx.1 railExtras={false}: no extra card, no web link, no image menu, no follow request (the default up to record.2)", async () => {
    const { container, calls } = mountPage({ meta: RICH, docs: [richDoc], props: { railExtras: false } });
    await waitFor(() => expect(container.querySelector("[data-rail-card='attachments']")).toBeTruthy());
    for (const id of ["tags", "shared", "followers", "seen", "likes"]) expect(container.querySelector(`[data-rail-card='${id}']`)).toBeNull();
    expect(container.querySelector("[data-web-link]")).toBeNull();
    expect(container.querySelector("[data-header-image-menu]")).toBeNull();
    expect(calls(FOLLOW_USERS_METHOD)).toHaveLength(0);
  });

  it("SP.rx.2 all on, a DocType with every feature: cards after the built-in ones; seen-by, views, web link, image menu; Follow calls update_follow", async () => {
    let followers: Array<{ user: string }> = [];
    const follow: string[] = [];
    const { container } = mountPage({
      meta: RICH, docs: [richDoc], user: "omar@x.test", props: { railExtras: ALL_EXTRAS },
      handlers: {
        [FOLLOW_USERS_METHOD]: () => ({ message: followers }),
        [UPDATE_FOLLOW_METHOD]: (a) => { follow.push(String(a.following)); followers = a.following ? [{ user: "omar@x.test" }] : []; return { message: a.following ? { name: "DF-1" } : 1 }; },
      },
    });
    await waitFor(() => expect(container.querySelector("[data-rail-card='likes']")).toBeTruthy());
    const order = [...container.querySelectorAll("[data-rail-card]")].map((c) => c.getAttribute("data-rail-card"));
    expect(order.slice(-5)).toEqual(["tags", "shared", "followers", "seen", "likes"]);
    const seen = container.querySelector("[data-rail-card='seen']")!;
    expect([...seen.querySelectorAll("[data-seen-user]")].map((e) => e.getAttribute("data-seen-user"))).toEqual(["omar@x.test", "Administrator"]);
    expect(seen.querySelector("[data-view-count]")).toBeTruthy();
    expect(container.querySelector("[data-web-link]")!.getAttribute("href")).toBe("/tickets/tkt-00008");
    expect(container.querySelectorAll("[data-web-link]")).toHaveLength(1); // 0.12.0-record.2: the frame's own link is not drawn for Sayr (no duplicate)
    expect(container.querySelector("[data-header-image-menu]")).toBeTruthy();
    const card = container.querySelector("[data-rail-card='followers']") as HTMLElement;
    await waitFor(() => expect(within(card).getByText("No one follows this record")).toBeTruthy());
    fireEvent.click(within(card).getByRole("button", { name: "Follow" }));
    await waitFor(() => expect(card.querySelector("[data-follower='omar@x.test']")).toBeTruthy());
    expect(follow).toEqual(["true"]);
    fireEvent.click(within(card).getByRole("button", { name: "Unfollow" }));
    await waitFor(() => expect(card.querySelector("[data-follower]")).toBeNull());
  });

  it("SP.rx.5 rc.3 D-B1: the app's permission-checked tag and share methods are called instead of Frappe's", async () => {
    const hits: string[] = [];
    const { container } = mountPage({
      meta: RICH, docs: [richDoc], user: "omar@x.test",
      props: { railExtras: { tags: { addMethod: "myapp.api.add_tag" }, share: { methods: { getUsers: "myapp.api.share_users", add: "myapp.api.share_add" } } } },
      handlers: {
        "myapp.api.add_tag": (a) => { hits.push(`tag:${String(a.tag)}:${String(a.dt)}:${String(a.dn)}`); return { message: String(a.tag) }; },
        "myapp.api.share_users": () => { hits.push("share_users"); return { message: [] }; },
        "frappe.desk.doctype.tag.tag.add_tag": () => { hits.push("FRAPPE add_tag"); return { message: "x" }; },
        "frappe.share.get_users": () => { hits.push("FRAPPE get_users"); return { message: [] }; },
      },
    });
    await waitFor(() => expect(container.querySelector("[data-rail-card='shared'] [data-share-open]")).toBeTruthy());
    fireEvent.click(container.querySelector("[data-rail-card='shared'] [data-share-open]") as HTMLElement);
    await waitFor(() => expect(hits).toContain("share_users"));
    fireEvent.keyDown(document.activeElement ?? document.body, { key: "Escape" });
    const tags = container.querySelector("[data-rail-card='tags']") as HTMLElement;
    fireEvent.click(within(tags).getByRole("button", { name: /add|tag/i }));
    const input = await waitFor(() => { const i = tags.querySelector("input"); if (!i) throw new Error("no input"); return i as HTMLInputElement; });
    fireEvent.change(input, { target: { value: "vip" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => expect(hits).toContain("tag:vip:Ticket Bug:TKT-00008"));
    expect(hits.filter((h) => h.startsWith("FRAPPE"))).toEqual([]);
  });

  it("SP.cx.1 rc.3 D-A3: SayrRecordPage shows Connections from the DocType's dashboard with real counts; hideWhenEmpty leaves it out with no links", async () => {
    const DASH: DocTypeMeta = { ...RICH, __dashboard: { fieldname: "ticket", transactions: [{ label: "Related", items: ["ToDo"] }], non_standard_fieldnames: {}, internal_links: {} } } as DocTypeMeta;
    let count = 3;
    const handlers = { "frappe.desk.notifications.get_open_count": () => ({ message: { count: { external_links_found: [{ doctype: "ToDo", count, open_count: 0 }], internal_links_found: [] } } }) };
    const a = mountPage({ meta: DASH, docs: [richDoc], handlers, props: { connections: { hideWhenEmpty: true, canRead: () => true } } });
    expect(await screen.findByRole("tab", { name: /Connections/ })).toBeTruthy();
    expect(a.calls("frappe.desk.notifications.get_open_count")[0]!.args).toMatchObject({ doctype: "Ticket Bug", name: "TKT-00008" });
    a.unmount();
    count = 0;
    const b = mountPage({ meta: DASH, docs: [richDoc], handlers, props: { connections: { hideWhenEmpty: true, canRead: () => true } } });
    await waitFor(() => expect(b.calls("frappe.desk.notifications.get_open_count").length).toBe(1));
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByRole("tab", { name: /Connections/ })).toBeNull();
    b.unmount();
    const c = mountPage(); // no dashboard: no tab, no count request
    await waitFor(() => expect(screen.getByText("Test Support SLA")).toBeTruthy());
    expect(screen.queryByRole("tab", { name: /Connections/ })).toBeNull();
    expect(c.calls("frappe.desk.notifications.get_open_count")).toHaveLength(0);
  });

  it("SP.rx.3 a DocType without the features: no followers / seen cards, no web link, no image menu (ar labels for the rest)", async () => {
    const { container, calls } = mountPage({ props: { railExtras: ALL_EXTRAS }, lang: "ar" });
    await waitFor(() => expect(container.querySelector("[data-rail-card='likes']")).toBeTruthy());
    expect(container.querySelector("[data-rail-card='followers']")).toBeNull();
    expect(container.querySelector("[data-rail-card='seen']")).toBeNull();
    expect(container.querySelector("[data-web-link]")).toBeNull();
    expect(container.querySelector("[data-header-image-menu]")).toBeNull();
    expect(calls(FOLLOW_USERS_METHOD)).toHaveLength(0);
    expect(container.querySelector("[data-rail-card='tags']")!.textContent).toContain("الوسوم");
  });

  it("SP.rx.4 a reader without write: tags offer no add, no image menu; a follow that did not take says why", async () => {
    const READ: DocTypeMeta = { ...RICH, permissions: [{ role: "Viewer", permlevel: 0, read: 1 }] };
    const { container } = mountPage({
      meta: READ, docs: [richDoc], user: "viewer@x.test", roles: ["Viewer"], props: { railExtras: ALL_EXTRAS },
      handlers: { [FOLLOW_USERS_METHOD]: () => ({ message: [] }), [UPDATE_FOLLOW_METHOD]: () => ({ message: null }) },
    });
    await waitFor(() => expect(container.querySelector("[data-rail-card='tags']")).toBeTruthy());
    const tags = container.querySelector("[data-rail-card='tags']") as HTMLElement;
    expect(within(tags).queryByRole("button", { name: /add/i })).toBeNull();
    expect(container.querySelector("[data-header-image-menu]")).toBeNull();
    const card = container.querySelector("[data-rail-card='followers']") as HTMLElement;
    fireEvent.click(await within(card).findByRole("button", { name: "Follow" }));
    await waitFor(() => expect(within(card).getByRole("status").textContent).toContain("turn on e-mail updates"));
  });
});
