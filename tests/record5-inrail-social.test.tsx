/**
 * 0.12.0-record.5 — in-rail evidence for the sidebar-parity atoms of Tags (#35 36 38 39 41), Share (#42 44 45 46 47 48),
 * Likes (#50 51) and Comments (#52 53): FrappeRecordPage (and SayrRecordPage for the shared cards) mounted on the
 * SIMULATOR (createFixtureTransport + withSimulatedSidebar [+ sayrHandlers]) and each atom's OUTCOME asserted through the
 * rail card ([data-rail-card="tags" | "shared" | "likes" | "notes"]): the request sent (store.calls), the data shown, the
 * gate applied. Ported from the leaf / sidebar tests (form-sidebar-p36b, social-p36b) — here through the rail.
 * Simulated & tested — never verified against a Frappe site.
 */
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import * as React from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import { createFrappeClient, FrappeError } from "../src/frappe/client";
import { FrappeProvider } from "../src/frappe/FrappeProvider";
import { FrappeRecordPage } from "../src/frappe";
import { SayrRecordPage } from "../src/sayr";
import { likedByOf } from "../src/frappe/record";
import type { DocPerm, DocTypeMeta, FrappeDoc } from "../src/frappe/contract";
import { BUILTIN_FIXTURE_META, createFixtureTransport, sayrHandlers, type FixtureTransport, type SimulatedPermissions } from "../src/frappe/testing";
import { withSimulatedSidebar } from "../src/frappe/testing/handlers/sidebar";
import { polyfills } from "./helpers/form-harness";

beforeAll(() => { polyfills(); });
afterEach(() => { cleanup(); window.localStorage.clear(); });

const ALL = { read: 1, write: 1, create: 1, delete: 1, select: 1, report: 1, export: 1, import: 1, print: 1, email: 1, share: 1 } as const;
const DEAL: DocTypeMeta = {
  name: "Deal", autoname: "hash", title_field: "title", track_changes: 1,
  permissions: [
    { role: "System Manager", permlevel: 0, ...ALL },
    { role: "Sales User", permlevel: 0, read: 1, write: 1, create: 1, share: 1, email: 1, print: 1, report: 1, select: 1 },
    { role: "Viewer", permlevel: 0, read: 1, select: 1 },
  ] as DocPerm[],
  fields: [{ fieldname: "title", fieldtype: "Data", label: "Title" }, { fieldname: "workflow_state", fieldtype: "Data", label: "State", hidden: 1 }],
};
const SINGLE: DocTypeMeta = { name: "Deal Settings", issingle: 1, permissions: DEAL.permissions, fields: [{ fieldname: "x", fieldtype: "Data", label: "X" }] };
const USER_META: DocTypeMeta = { ...BUILTIN_FIXTURE_META.User[0], permissions: [{ role: "System Manager", permlevel: 0, ...ALL }, { role: "Desk User", permlevel: 0, select: 1, read: 1 }] as DocPerm[] };
const T = "2026-11-02 09:00:00.000000";
const PEOPLE: [string, string][] = [["me@x", "Mia Edwards"], ["bob@x", "Bob Ray"], ["cy@x", "Cy Young"], ["sm@x", "Sam Manager"], ["dee@x", "Dee Dale"], ["eve@x", "Eve East"], ["fay@x", "Fay Ford"], ["gus@x", "Gus Gray"], ["hal@x", "Hal Hart"], ["web@x", "Wes Portal"]];
const users = PEOPLE.map(([name, full_name]) => ({ doctype: "User", name, email: name, full_name, first_name: full_name, user_type: name === "web@x" ? "Website User" : "System User", enabled: 1 })) as unknown as FrappeDoc[];
const as = (user: string, roles: string[]): SimulatedPermissions => ({ user, roles });
const ME = as("me@x", ["Sales User"]);

function site(perm: SimulatedPermissions = ME, o: { doc?: Partial<FrappeDoc>; liked?: string[]; handlers?: Record<string, unknown>; sayr?: boolean } = {}): FixtureTransport {
  const liked = o.liked ?? ["bob@x"];
  const base = createFixtureTransport({
    meta: { Deal: [DEAL], "Deal Settings": [SINGLE], User: [USER_META] },
    docs: {
      User: users,
      Deal: [{ doctype: "Deal", name: "D-1", title: "Big deal", owner: "me@x", creation: T, modified: T, modified_by: "me@x", docstatus: 0, workflow_state: "New", _liked_by: JSON.stringify(liked), ...o.doc }] as FrappeDoc[],
      "Deal Settings": [{ doctype: "Deal Settings", name: "Deal Settings", modified: T, creation: T }] as FrappeDoc[],
    },
  }, {
    permissions: perm, now: () => new Date("2026-11-08T10:00:00Z"),
    handlers: {
      ...(o.sayr ? sayrHandlers({ doctypes: { Deal: { lifecycle: { states: [{ key: "new", en: "New", ar: "جديد", phase: "open" }], transitions: [] } } } }) : {}),
      ...(o.handlers as Record<string, never>),
    },
  });
  for (const u of liked) base.store.comments.set(`L-${u}`, { doctype: "Comment", name: `L-${u}`, comment_type: "Like", reference_doctype: "Deal", reference_name: "D-1", content: "Liked", owner: u, creation: T });
  return withSimulatedSidebar(base);
}
type PageKind = "frappe" | "sayr";
function mount(t: FixtureTransport, o: { page?: PageKind; doctype?: string; name?: string; sections?: React.ComponentProps<typeof FrappeRecordPage>["sections"] } = {}) {
  const client = createFrappeClient({ transport: t, files: t.files, session: t.store.session });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const props = { doctype: o.doctype ?? "Deal", name: o.name ?? "D-1", onBack: () => {} };
  render(
    <QueryClientProvider client={qc}>
      <FrappeProvider client={client} queryClient={qc} session={t.store.session} serverMessages={false}>
        <ThemeProvider defaultLanguage="en" storageKeys={null}>
          {o.page === "sayr" ? <SayrRecordPage {...props} /> : <FrappeRecordPage {...props} sections={o.sections} />}
        </ThemeProvider>
      </FrappeProvider>
    </QueryClientProvider>,
  );
  return qc;
}
const callsOf = (t: FixtureTransport, method: string) => t.store.calls.filter((c) => c.method === method).map((c) => c.args);
const card = (id: string) => document.querySelector<HTMLElement>(`[data-rail-card="${id}"]`);
const railCard = (id: string) => waitFor(() => { const c = card(id); if (!c) throw new Error(`no rail card ${id}`); return c; }, { timeout: 4000 });
const railReady = () => waitFor(() => { if (!document.querySelector("[data-record-rail] [data-rail-card]")) throw new Error("no rail"); }, { timeout: 4000 });
const tagsShown = (c: HTMLElement) => [...c.querySelectorAll("[data-tag]")].map((n) => n.getAttribute("data-tag"));
const shares = (t: FixtureTransport) => [...(t.store.docs.get("DocShare")?.values() ?? [])] as unknown as Record<string, unknown>[];
const seedShare = (t: FixtureTransport, row: Record<string, unknown>) => {
  let tb = t.store.docs.get("DocShare");
  if (!tb) { tb = new Map(); t.store.docs.set("DocShare", tb); }
  const r = { doctype: "DocShare", name: `SH-${tb.size + 1}`, owner: "me@x", creation: T, share_doctype: "Deal", share_name: "D-1", everyone: 0, read: 1, write: 0, submit: 0, share: 0, user: null, ...row };
  tb.set(String(r.name), r as unknown as FrappeDoc);
};
const seedComment = (t: FixtureTransport, name: string, owner: string, content: string, creation = T) =>
  t.store.comments.set(name, { doctype: "Comment", name, comment_type: "Comment", reference_doctype: "Deal", reference_name: "D-1", content, owner, creation, comment_email: owner, published: 0 });
const box = (name: string) => screen.getByRole("checkbox", { name }) as HTMLButtonElement;
const checked = (name: string) => box(name).getAttribute("aria-checked") === "true";
async function openShareFromRail() {
  const c = await railCard("shared");
  fireEvent.click(await within(c).findByRole("button", { name: "Share this document" }));
  return screen.findByTestId("sf-share-dialog");
}
const commentIn = (c: HTMLElement, name: string) => c.querySelector<HTMLElement>(`[id="comment-${name}"]`);

// ---- Tags -----------------------------------------------------------------------------------------------------------
describe("R5.inrail — Tags through the rail card", () => {
  for (const page of ["frappe", "sayr"] as const) {
    it(`R5.inrail.#35 Tags: docinfo.tags listed in Desk's order, blanks / duplicates dropped (${page} page)`, async () => {
      const t = site(ME, { doc: { _user_tags: ",urgent,north,,urgent,audit" }, sayr: page === "sayr" });
      mount(t, { page });
      const c = await railCard("tags");
      // the simulated get_tags answers docinfo.tags newest first ("audit,urgent,,north,urgent", load.py:387-395); Desk draws
      // the LAST first, the blank and the second "urgent" dropped (tags.js; docTags, P36B.sidebar.21's rule)
      await waitFor(() => expect(tagsShown(c)).toEqual(["north", "urgent", "audit"]));
      expect(callsOf(t, "frappe.desk.form.load.getdoc")).toHaveLength(1);
    });
  }
  it("R5.inrail.#36 Tags: add with suggestions (get_tags {doctype, txt}) and Enter → add_tag {tag, dt, dn}; the stored document and the card follow", async () => {
    const t = site(ME, { doc: { _user_tags: ",urgent,north" } });
    t.store.docs.set("Tag", new Map(["urgent", "north", "northwest"].map((n) => [n, { doctype: "Tag", name: n } as FrappeDoc])));
    mount(t);
    const c = await railCard("tags");
    await waitFor(() => expect(tagsShown(c)).toEqual(["urgent", "north"]));
    fireEvent.click(within(c).getByRole("button", { name: "Add a tag" }));
    const input = await within(c).findByRole("combobox", { name: "New tag" });
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: "NOR" } });
    await waitFor(() => expect(callsOf(t, "frappe.desk.doctype.tag.tag.get_tags").at(-1)).toEqual({ doctype: "Deal", txt: "nor" }), { timeout: 2000 });
    await screen.findByRole("option", { name: "northwest" }, { timeout: 2000 });
    expect(screen.queryByRole("option", { name: "north" })).toBeNull(); // already on the document
    fireEvent.change(input, { target: { value: "audit" } });
    await waitFor(() => expect(callsOf(t, "frappe.desk.doctype.tag.tag.get_tags").at(-1)?.txt).toBe("audit"), { timeout: 2000 });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => expect(callsOf(t, "frappe.desk.doctype.tag.tag.add_tag")).toEqual([{ tag: "audit", dt: "Deal", dn: "D-1" }]));
    await waitFor(() => expect(within(c).getByText("audit").closest("li")!.getAttribute("aria-busy")).toBeNull());
    expect(t.store.docs.get("Deal")!.get("D-1")!._user_tags).toBe(",urgent,north,audit");
  });
  it("R5.inrail.#38 Tags: remove → remove_tag {tag, dt, dn}; the tag leaves the card and the stored document", async () => {
    const t = site(ME, { doc: { _user_tags: ",urgent,north" } });
    mount(t);
    const c = await railCard("tags");
    await waitFor(() => expect(tagsShown(c)).toEqual(["urgent", "north"]));
    fireEvent.click(within(c).getByRole("button", { name: "Remove tag urgent" }));
    await waitFor(() => expect(callsOf(t, "frappe.desk.doctype.tag.tag.remove_tag")).toEqual([{ tag: "urgent", dt: "Deal", dn: "D-1" }]));
    await waitFor(() => expect(tagsShown(c)).toEqual(["north"]));
    expect(t.store.docs.get("Deal")!.get("D-1")!._user_tags).not.toContain("urgent");
  });
  it("R5.inrail.#39 Tags: a refused add is undone on screen with the server's message (no tag left behind)", async () => {
    const t = site(ME, { handlers: { "frappe.desk.doctype.tag.tag.add_tag": () => { throw new FrappeError("Tag refused by the server", 417); } } });
    mount(t);
    const c = await railCard("tags");
    fireEvent.click(await within(c).findByRole("button", { name: "Add a tag" }));
    const input = await within(c).findByRole("combobox", { name: "New tag" });
    fireEvent.change(input, { target: { value: "nope" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => expect(within(c).getByRole("alert").textContent).toContain("Tag refused"));
    expect(callsOf(t, "frappe.desk.doctype.tag.tag.add_tag")).toEqual([{ tag: "nope", dt: "Deal", dn: "D-1" }]);
    expect(within(c).queryByText("nope")).toBeNull();
    expect(t.store.docs.get("Deal")!.get("D-1")!._user_tags ?? "").not.toContain("nope");
  });
  it("R5.inrail.#41 Tags: no Tags card for a Single DocType, nor for an unsaved document (a saved record of the same site has one)", async () => {
    const t = site();
    mount(t, { doctype: "Deal Settings", name: "Deal Settings" });
    await railReady();
    expect(card("tags")).toBeNull();
    cleanup();
    mount(site(), { name: "new-deal-1" });
    await waitFor(() => expect(document.querySelector("[data-record-page]")).toBeTruthy());
    await new Promise((r) => setTimeout(r, 150));
    expect(card("tags")).toBeNull();
    cleanup();
    mount(site());
    expect(await railCard("tags")).toBeTruthy(); // control: the same site's saved record has it
  });
});

// ---- Share ----------------------------------------------------------------------------------------------------------
describe("R5.inrail — Share through the rail card", () => {
  for (const page of ["frappe", "sayr"] as const) {
    it(`R5.inrail.#42 Share: shared-with avatars (max 5, +n) and an 'Everyone' pill from docinfo.shared (${page} page)`, async () => {
      const t = site(ME, { sayr: page === "sayr" });
      for (const u of ["bob@x", "cy@x", "dee@x", "eve@x", "fay@x", "gus@x", "hal@x"]) seedShare(t, { user: u });
      seedShare(t, { everyone: 1, user: null });
      mount(t, { page });
      const c = await railCard("shared");
      const group = await within(c).findByRole("button", { name: /^Shared with everyone · Shared with / });
      expect(group.getAttribute("aria-label")).toContain("Bob Ray");
      expect(within(c).getByText("Everyone")).toBeTruthy();
      expect(within(c).getByText("+2")).toBeTruthy(); // 7 users, 5 drawn
    });
  }
  it("R5.inrail.#44 Share: the dialog opened from the rail reads its rows from the server (get_users {doctype, name}): Everyone first, then the users with their rights", async () => {
    const t = site();
    seedShare(t, { user: "bob@x", write: 1 });
    mount(t);
    const dialog = await openShareFromRail();
    await waitFor(() => expect(dialog.querySelectorAll("[data-share-row]").length).toBe(2));
    expect(callsOf(t, "frappe.share.get_users")).toEqual([{ doctype: "Deal", name: "D-1" }]);
    expect([...dialog.querySelectorAll("[data-share-row]")].map((r) => r.getAttribute("data-share-row"))).toEqual(["everyone", "bob@x"]);
    expect(checked("Bob Ray: Can Read")).toBe(true);
    expect(checked("Bob Ray: Can Write")).toBe(true);
    expect(checked("Everyone: Can Read")).toBe(false);
  });
  it("R5.inrail.#45 Share: add a user (System Users except self) → share.add with notify 1; the server forces read; the rail card shows the new avatar", async () => {
    const t = site();
    mount(t);
    const dialog = await openShareFromRail();
    await waitFor(() => expect(within(dialog).queryByRole("status")).toBeNull());
    fireEvent.click(within(dialog).getByRole("combobox", { name: "Share this document with" }));
    fireEvent.click(await screen.findByRole("option", { name: /Cy Young/ }, { timeout: 2000 }));
    const search = callsOf(t, "frappe.desk.search.search_link").at(-1)!;
    expect(search.doctype).toBe("User");
    expect(JSON.parse(String(search.filters))).toEqual({ user_type: "System User", name: ["!=", "me@x"] });
    expect(screen.queryByRole("option", { name: /Mia Edwards/ })).toBeNull();
    expect(screen.queryByRole("option", { name: /Wes Portal/ })).toBeNull();
    fireEvent.click(box("Share this document with: Can Write"));
    fireEvent.click(within(dialog).getByRole("button", { name: "Add" }));
    await waitFor(() => expect(dialog.querySelector('[data-share-row="cy@x"]')).toBeTruthy());
    expect(callsOf(t, "frappe.share.add")).toEqual([{ doctype: "Deal", name: "D-1", user: "cy@x", read: 0, write: 1, submit: 0, share: 0, notify: 1 }]);
    await waitFor(() => expect(checked("Cy Young: Can Read")).toBe(true));
    expect(shares(t)).toEqual([expect.objectContaining({ user: "cy@x", read: 1, write: 1 })]);
    fireEvent.keyDown(dialog, { key: "Escape" });
    await waitFor(() => expect(within(card("shared")!).getByRole("button", { name: "Shared with Cy Young" })).toBeTruthy());
  });
  it("R5.inrail.#46 Share: per-user flags — ticking Can Share sends set_permission; un-ticking Can Read removes the share (row deleted) after the server answered", async () => {
    const t = site();
    seedShare(t, { user: "bob@x" });
    mount(t);
    const dialog = await openShareFromRail();
    await waitFor(() => expect(dialog.querySelector('[data-share-row="bob@x"]')).toBeTruthy());
    await waitFor(() => expect(box("Bob Ray: Can Share").disabled).toBe(false));
    fireEvent.click(box("Bob Ray: Can Share"));
    await waitFor(() => expect(checked("Bob Ray: Can Share")).toBe(true));
    expect(callsOf(t, "frappe.share.set_permission")[0]).toEqual({ doctype: "Deal", name: "D-1", user: "bob@x", permission_to: "share", value: 1, everyone: 0 });
    fireEvent.click(box("Bob Ray: Can Read"));
    await waitFor(() => expect(dialog.querySelector('[data-share-row="bob@x"]')).toBeNull());
    expect(callsOf(t, "frappe.share.set_permission").at(-1)).toEqual({ doctype: "Deal", name: "D-1", user: "bob@x", permission_to: "read", value: 0, everyone: 0 });
    expect(shares(t)).toEqual([]);
    fireEvent.keyDown(dialog, { key: "Escape" });
    await waitFor(() => expect(within(card("shared")!).queryByRole("button", { name: /Shared with/ })).toBeNull());
  });
  it("R5.inrail.#47 Share: with Everyone → set_permission {everyone 1, user ''}; the cascade comes back (share ⇒ read); the rail card says 'Shared with everyone'", async () => {
    const t = site();
    mount(t);
    const dialog = await openShareFromRail();
    await waitFor(() => expect(dialog.querySelector('[data-share-row="everyone"]')).toBeTruthy());
    await waitFor(() => expect(box("Everyone: Can Share").disabled).toBe(false));
    fireEvent.click(box("Everyone: Can Share"));
    await waitFor(() => expect(checked("Everyone: Can Read")).toBe(true));
    expect(callsOf(t, "frappe.share.set_permission")).toEqual([{ doctype: "Deal", name: "D-1", user: "", permission_to: "share", value: 1, everyone: 1 }]);
    expect(shares(t)).toEqual([expect.objectContaining({ everyone: 1, user: null, read: 1, share: 1 })]);
    fireEvent.keyDown(dialog, { key: "Escape" });
    await waitFor(() => expect(within(card("shared")!).getByRole("button", { name: "Shared with everyone" })).toBeTruthy());
  });
  it("R5.inrail.#48 Share: read-only reasons — a read-only page / site sharing disabled offer no Share and the list says why; the Administrator is exempt", async () => {
    const reasons: [string, React.ComponentProps<typeof FrappeRecordPage>["sections"], string][] = [
      ["read-only page", { readOnly: true }, "Sharing cannot be changed on this page."],
      ["sharing disabled", { shareProps: { sharingDisabled: true } }, "Document sharing is disabled on this site."],
    ];
    for (const [, sections, hint] of reasons) {
      const t = site();
      seedShare(t, { user: "bob@x" });
      mount(t, { sections });
      const c = await railCard("shared");
      const avatars = await within(c).findByRole("button", { name: "Shared with Bob Ray" });
      expect(within(c).queryByRole("button", { name: "Share this document" })).toBeNull();
      fireEvent.click(avatars);
      const dialog = await screen.findByTestId("sf-share-dialog");
      await waitFor(() => expect(dialog.textContent).toContain(hint));
      expect(within(dialog).queryByRole("button", { name: "Add" })).toBeNull();
      expect(callsOf(t, "frappe.share.add")).toEqual([]);
      cleanup();
    }
    const admin = site({ user: "Administrator", roles: [] });
    mount(admin, { sections: { shareProps: { sharingDisabled: true } } });
    const dialog = await openShareFromRail();
    expect(await within(dialog).findByRole("button", { name: "Add" })).toBeTruthy();
  });
});

// ---- Likes ----------------------------------------------------------------------------------------------------------
describe("R5.inrail — Likes through the rail card", () => {
  it("R5.inrail.#50 Likes: the heart sends toggle_like {add: Yes / No}, is NOT optimistic (unchanged and disabled while pending); a read-only page cannot like", async () => {
    const t = site();
    mount(t);
    const c = await railCard("likes");
    const heart = await within(c).findByRole("button", { name: "Like" }) as HTMLButtonElement;
    expect(heart.getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(heart);
    expect(heart.getAttribute("aria-pressed")).toBe("false");
    expect(heart.disabled).toBe(true);
    await waitFor(() => expect(heart.getAttribute("aria-pressed")).toBe("true"));
    expect(callsOf(t, "frappe.desk.like.toggle_like")).toEqual([{ doctype: "Deal", name: "D-1", add: "Yes" }]);
    expect(likedByOf(t.store.docs.get("Deal")!.get("D-1"))).toEqual(["bob@x", "me@x"]);
    fireEvent.click(heart);
    await waitFor(() => expect(heart.getAttribute("aria-pressed")).toBe("false"));
    expect(callsOf(t, "frappe.desk.like.toggle_like").at(-1)).toEqual({ doctype: "Deal", name: "D-1", add: "No" });
    cleanup();
    const ro = site();
    mount(ro, { sections: { readOnly: true } });
    const roHeart = await within(await railCard("likes")).findByRole("button", { name: "Like" }) as HTMLButtonElement;
    expect(roHeart.disabled).toBe(true);
    fireEvent.click(roHeart);
    expect(callsOf(ro, "frappe.desk.like.toggle_like")).toEqual([]);
  });
  for (const page of ["frappe", "sayr"] as const) {
    it(`R5.inrail.#51 Likes: the count and the 'liked by' list (names from docinfo.user_info) (${page} page)`, async () => {
      const t = site(ME, { liked: ["bob@x", "cy@x"], sayr: page === "sayr" });
      mount(t, { page });
      const c = await railCard("likes");
      const count = await within(c).findByRole("button", { name: "Likes: 2 — show who liked this" });
      fireEvent.click(count);
      const list = await screen.findByRole("list", { name: "Liked by" });
      await waitFor(() => expect(within(list).getAllByRole("listitem").map((li) => li.textContent)).toEqual(["BRBob Ray", "CYCy Young"]));
    });
  }
});

// ---- Comments -------------------------------------------------------------------------------------------------------
describe("R5.inrail — Comments through the rail card", () => {
  it("R5.inrail.#52 Comments: the list and the composer with @mentions — add_comment with the mention span; the comment listed in the card from docinfo", async () => {
    const t = site();
    seedComment(t, "C-OLD", "bob@x", "earlier note", "2026-11-01 09:00:00.000000");
    mount(t);
    const c = await railCard("notes");
    await waitFor(() => expect(commentIn(c, "C-OLD")?.textContent).toContain("earlier note"));
    const ta = within(c).getByRole("textbox", { name: "Comment" });
    fireEvent.change(ta, { target: { value: "Ping @bo" } });
    fireEvent.mouseDown(await screen.findByRole("option", { name: /Bob Ray/ }, { timeout: 2000 }));
    fireEvent.change(ta, { target: { value: (ta as HTMLTextAreaElement).value + "please check" } });
    fireEvent.keyDown(ta, { key: "Enter", ctrlKey: true });
    await waitFor(() => expect(callsOf(t, "frappe.desk.form.utils.add_comment")).toHaveLength(1));
    expect(callsOf(t, "frappe.desk.form.utils.add_comment")[0]).toEqual({ reference_doctype: "Deal", reference_name: "D-1", content: 'Ping <span class="mention" data-id="bob@x">@Bob Ray</span> please check', comment_email: "me@x", comment_by: "Mia Edwards" });
    const logs = [...(t.store.docs.get("Notification Log")?.values() ?? [])] as unknown as Record<string, unknown>[];
    expect(logs).toEqual([expect.objectContaining({ type: "Mention", for_user: "bob@x", document_name: "D-1" })]);
    await waitFor(() => expect(c.querySelector('[data-kind="comment"] .mention')?.textContent).toBe("@Bob Ray"));
  });
  it("R5.inrail.#53 Comments: the author edits (update_comment) and publishes but cannot delete; a System Manager deletes another's (frappe.client.delete) and publishes, but cannot edit", async () => {
    const t = site();
    seedComment(t, "C-ME", "me@x", "first draft");
    seedComment(t, "C-BOB", "bob@x", "his", "2026-11-02 08:00:00.000000");
    mount(t);
    const c = await railCard("notes");
    await waitFor(() => expect(commentIn(c, "C-BOB")).toBeTruthy());
    const mine = within(commentIn(c, "C-ME")!);
    expect(mine.queryByRole("button", { name: "Delete" })).toBeNull();
    expect(mine.getByRole("button", { name: "Publish" })).toBeTruthy();
    const his = within(commentIn(c, "C-BOB")!);
    for (const a of ["Edit", "Delete", "Publish"]) expect(his.queryByRole("button", { name: a })).toBeNull();
    fireEvent.click(mine.getByRole("button", { name: "Edit" }));
    const ed = within(commentIn(c, "C-ME")!).getByRole("textbox");
    ed.innerHTML = "final text"; fireEvent.input(ed);
    fireEvent.click(within(commentIn(c, "C-ME")!).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(commentIn(c, "C-ME")!.textContent).toContain("final text"));
    expect(callsOf(t, "frappe.desk.form.utils.update_comment")).toEqual([{ name: "C-ME", content: "final text" }]);
    expect(t.store.comments.get("C-ME")!.content).toBe("final text");
    cleanup();

    const sm = site(as("sm@x", ["System Manager"]));
    seedComment(sm, "C-BOB", "bob@x", "his");
    mount(sm);
    const c2 = await railCard("notes");
    await waitFor(() => expect(commentIn(c2, "C-BOB")).toBeTruthy());
    const other = within(commentIn(c2, "C-BOB")!);
    expect(other.queryByRole("button", { name: "Edit" })).toBeNull();
    fireEvent.click(other.getByRole("button", { name: "Publish" }));
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Publish" }));
    await waitFor(() => expect(callsOf(sm, "frappe.desk.form.utils.update_comment_publicity")).toEqual([{ name: "C-BOB", publish: true }]));
    expect(sm.store.comments.get("C-BOB")!.published).toBe(1);
    fireEvent.click(other.getByRole("button", { name: "Delete" }));
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(commentIn(c2, "C-BOB")).toBeNull());
    expect(callsOf(sm, "frappe.client.delete")).toEqual([{ doctype: "Comment", name: "C-BOB" }]);
    expect(sm.store.comments.has("C-BOB")).toBe(false);
  });
});
