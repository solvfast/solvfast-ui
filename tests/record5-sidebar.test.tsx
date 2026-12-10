/**
 * 0.12.0-record.5 (record stream, B) — the Desk sidebar is an ADAPTER of the record rail's sections, and the rail gained
 * the sidebar's missing parts (the parity ledger rc-artifacts/record5-ledger/sidebar-parity.tsv). On the SIMULATOR
 * (createFixtureTransport): never a real site.
 */
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import * as React from "react";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import todoEn from "./fixtures/real-15.110/todo.en.json";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import { createFrappeClient } from "../src/frappe/client";
import { FrappeProvider } from "../src/frappe/FrappeProvider";
import type { DocPerm, DocTypeMeta, FrappeDoc } from "../src/frappe/contract";
import { createFixtureTransport } from "../src/frappe/testing";
import { FrappeRecordPage } from "../src/frappe";
import { FrappeFormSidebar, FrappeTimeline, FrappeEmailComposer, useFrappeRecordSections } from "../src/frappe/record";
import { useMetaBundle, useDoc } from "../src/frappe/hooks";
import { polyfills } from "./helpers/form-harness";

beforeAll(() => { polyfills(); });
afterEach(() => { cleanup(); window.localStorage.clear(); });

const T = "2026-11-10 09:00:00.000000";
const NOW = new Date(2026, 10, 11, 9, 0, 0).getTime();
const PERMS: DocPerm[] = [{ role: "System Manager", permlevel: 0, read: 1, write: 1, create: 1, delete: 1, share: 1, email: 1 }];
const META: DocTypeMeta = {
  name: "Support Case", autoname: "hash", title_field: "subject", permissions: PERMS, track_changes: 1,
  fields: [{ fieldname: "subject", fieldtype: "Data", label: "Subject" }],
};
const DOC = { doctype: "Support Case", name: "SC-1", owner: "omar@x.test", creation: T, modified: T, modified_by: "Administrator", docstatus: 0, subject: "Printer jams" } as FrappeDoc;
const todoMeta = (todoEn as unknown as { docs: DocTypeMeta[] }).docs;

function mount(ui: React.ReactElement, session: { user: string; roles?: string[] } = { user: "Administrator", roles: ["System Manager"] }, seed?: (t: ReturnType<typeof createFixtureTransport>) => void) {
  // unknown rights: no roles in the session AND no simulated permissions (the server says nothing about them)
  const t = createFixtureTransport({ meta: { "Support Case": [META], ToDo: todoMeta }, docs: { "Support Case": [DOC], ToDo: [] } },
    session.roles ? { permissions: { user: session.user, roles: session.roles } } : {});
  seed?.(t);
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <ThemeProvider defaultLanguage="en" storageKeys={null}>
      <QueryClientProvider client={qc}>
        <FrappeProvider client={createFrappeClient({ transport: t })} queryClient={qc} session={session}>{ui}</FrappeProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  );
  return t;
}
const el = (selector: string) => waitFor(() => { const e = document.querySelector(selector) as HTMLElement | null; if (!e) throw new Error(`no ${selector}`); return e; });
const card = (id: string) => document.querySelector(`[data-rail-card="${id}"]`) as HTMLElement | null;

/** The rail's sections, drawn bare (the hook alone — what FrappeRecordPage and FrappeFormSidebar both use). */
function Rail(props: Partial<Parameters<typeof useFrappeRecordSections>[0]>) {
  const doc = useDoc("Support Case", "SC-1");
  const bundle = useMetaBundle("Support Case");
  const r = useFrappeRecordSections({ doctype: "Support Case", name: "SC-1", doc: doc.data?.doc, docinfo: doc.data?.docinfo, bundle: bundle.data, now: NOW, ...props });
  return <div>{r.sections.map((s) => <React.Fragment key={s.id}>{s.render()}</React.Fragment>)}{r.footer}</div>;
}

describe("R5.side — the rail carries the sidebar's parts; the sidebar is an adapter of the rail's sections", () => {
  it("R5.side.lock the fail-closed lock wins over the host's leaf props (commentsProps / attachmentsProps readOnly:false)", async () => {
    mount(<Rail commentsProps={{ readOnly: false }} attachmentsProps={{ readOnly: false }} />, { user: "someone@x.test" });
    await el("[data-rail-card='attachments']");
    await el("[data-rail-card='notes']");
    expect(within(card("attachments")!).queryByRole("button", { name: "Attach a file" })).toBeNull();
    expect(card("notes")!.querySelector("[data-sf-comment-box]")).toBeNull();
  });

  it("R5.side.actions userActions: a rail section 'actions' of their own; the click runs the host's handler", async () => {
    let ran = 0;
    mount(<Rail userActions={[{ label: "Print label", onClick: () => { ran++; } }]} />);
    const c = await el("[data-rail-card='actions']");
    fireEvent.click(within(c).getByRole("button", { name: "Print label" }));
    expect(ran).toBe(1);
  });

  it("R5.side.count the notes card's comment count is a button: the host's onCommentsClick, else the comment box", async () => {
    let clicked = 0;
    const t = mount(<Rail onCommentsClick={() => { clicked++; }} />);
    t.store.docs.get("Support Case"); // the docinfo comment comes from the simulator's add_comment
    const notes = await el("[data-rail-card='notes']");
    const box = await waitFor(() => { const b = notes.querySelector("[data-sf-comment-box]"); if (!b) throw new Error("no box"); return b as HTMLElement; });
    void box;
    expect(notes.querySelector("[data-rail-comment-count]")).toBeNull(); // no comments → no count
    cleanup();
    let clicked2 = 0;
    const DOCINFO_COMMENTS = [{ name: "C-1", content: "first", owner: "Administrator", creation: T, comment_type: "Comment" }];
    function WithCount({ host = true }: { host?: boolean }) {
      const doc = useDoc("Support Case", "SC-1");
      const bundle = useMetaBundle("Support Case");
      const info = doc.data?.docinfo ? { ...doc.data.docinfo, comments: DOCINFO_COMMENTS } : undefined;
      const r = useFrappeRecordSections({ doctype: "Support Case", name: "SC-1", doc: doc.data?.doc, docinfo: info as never, bundle: bundle.data, onCommentsClick: host ? () => { clicked2++; } : undefined });
      return <div>{r.sections.map((s) => <React.Fragment key={s.id}>{s.render()}</React.Fragment>)}</div>;
    }
    mount(<WithCount />);
    const btn = await el("[data-rail-card='notes'] [data-rail-comment-count]");
    expect(btn.getAttribute("aria-label")).toBe("Comments: 1");
    fireEvent.click(btn);
    expect(clicked2).toBe(1);
    expect(clicked).toBe(0);
    cleanup();
    // default: the click takes the viewer to the comment box (focus inside it), not to the card's container
    mount(<WithCount host={false} />);
    const btn2 = await el("[data-rail-card='notes'] [data-rail-comment-count]");
    await el("[data-rail-card='notes'] [data-sf-comment-box]");
    fireEvent.click(btn2);
    expect(document.activeElement?.closest("[data-sf-comment-box]")).toBeTruthy();
  });

  it("R5.side.footer ONE footer in Desk's wording: modified first, a <time dateTime>, relative to the given clock", async () => {
    mount(<Rail />);
    const f = await el("[data-rail-footer]");
    const kinds = [...f.querySelectorAll("[data-stamp]")].map((n) => n.getAttribute("data-stamp"));
    expect(kinds).toEqual(["modified", "created"]);
    expect(f.querySelector("[data-stamp='modified']")!.textContent).toMatch(/^You last edited this · /);
    expect(f.querySelector("[data-stamp='created']")!.textContent).toMatch(/^omar@x\.test created this · /);
    expect(f.querySelector("time")!.getAttribute("dateTime")).toMatch(/^2026-11-10T/);
  });

  // 0.12.0 final: the adapter draws the canonical rail itself (not the bodies in Desk's layout) — re-pointed: a slot node
  // is the card's body, null leaves the card out, the footer stamps, the comment box, Followed By where tracked
  it("R5.side.adapter FrappeFormSidebar draws the record page's rail (same cards, same markup); a slot node is the card's body, null leaves it out", async () => {
    mount(<FrappeFormSidebar doctype="Support Case" name="SC-1" now={NOW} share={null} likes={<span data-testid="likes-slot">2</span>} />);
    await el("[data-sidebar-section='assign']");
    expect(document.querySelector("[data-rail-card='shared']")).toBeNull();
    expect(within(document.querySelector<HTMLElement>("[data-rail-card='likes']")!).getByTestId("likes-slot")).toBeTruthy();
    expect(document.querySelector("[data-rail-footer] [data-record-stamps] time[datetime]")).toBeTruthy();
    expect(document.querySelector("[data-rail-card='notes'] [data-rail-comments] [data-sf-comment-box]")).toBeTruthy();
    // the rail's default (ledger): "Followed by" where the DocType tracks changes — standalone (no docinfo given)
    await el("[data-rail-card='followers']");
    expect(document.querySelector("[data-rail-card='seen']")).toBeNull(); // no track_seen / track_views
    expect(document.querySelector("[data-form-sidebar], [data-sidebar-slot]")).toBeNull();
    cleanup();
    // the same cards as FrappeRecordPage's rail, card for card (the record page adds Tasks; the sidebar reads nothing more)
    const strip = (h: string) => h.replace(/ (id|aria-controls|aria-labelledby|for|aria-describedby)="[^"]*"/g, "");
    mount(<FrappeFormSidebar doctype="Support Case" name="SC-1" now={NOW} />);
    await el("[data-rail-card='followers']");
    await el("[data-rail-card='attachments'] [data-sidebar-section='attachments']");
    const side = Object.fromEntries([...document.querySelectorAll("[data-rail-card]")].map((c) => [c.getAttribute("data-rail-card"), strip(c.outerHTML)]));
    cleanup();
    mount(<FrappeRecordPage doctype="Support Case" name="SC-1" onBack={() => {}} />);
    await el("[data-rail-card='followers']");
    await el("[data-rail-card='attachments'] [data-sidebar-section='attachments']");
    const page = Object.fromEntries([...document.querySelectorAll("[data-record-rail] [data-rail-card]")].map((c) => [c.getAttribute("data-rail-card"), strip(c.outerHTML)]));
    expect(Object.keys(side)).toEqual(Object.keys(page).filter((id) => id !== "tasks"));
    for (const id of ["attachments", "tags", "shared", "likes", "followers"]) expect(side[id], id).toBe(page[id]);
    cleanup();
    // standalone (no docinfo given): the Comments card's count comes from getdoc's docinfo (Desk's stats-row count kept)
    mount(<FrappeFormSidebar doctype="Support Case" name="SC-1" now={NOW} />, undefined, (t) => { t.store.comments.set("C-1", { doctype: "Comment", name: "C-1", comment_type: "Comment", reference_doctype: "Support Case", reference_name: "SC-1", content: "first", owner: "Administrator", creation: T } as never); });
    const count = await el("[data-rail-card='notes'] [data-rail-comment-count]");
    expect(count.getAttribute("aria-label")).toBe("Comments: 1");
    expect(card("notes")!.textContent).toContain("Comments (1)");
  });

  it("R5.side.unknown the sidebar fails closed under unknown rights (requireKnownRoles, default true); false restores the old behaviour", async () => {
    mount(<FrappeFormSidebar doctype="Support Case" name="SC-1" />, { user: "someone@x.test" });
    const att = await el("[data-sidebar-section='attachments']");
    await waitFor(() => expect(att.textContent).not.toBe(""));
    expect(within(att).queryByRole("button", { name: "Attach a file" })).toBeNull();
    expect(document.querySelector("[data-sidebar-section='comments'] [data-sf-comment-box]")).toBeNull();
    cleanup();
    mount(<FrappeFormSidebar doctype="Support Case" name="SC-1" requireKnownRoles={false} />, { user: "someone@x.test" });
    const att2 = await el("[data-sidebar-section='attachments']");
    await waitFor(() => expect(within(att2).getByRole("button", { name: "Attach a file" })).toBeTruthy());
  });

  it("R5.side.loading the record page's rail is a busy skeleton while getdoc is read, then the sections", async () => {
    mount(<FrappeRecordPage doctype="Support Case" name="SC-1" onBack={() => {}} />);
    const sk = await el("[data-rail-loading]");
    expect(sk.getAttribute("aria-busy")).toBe("true");
    await el("[data-rail-card='attachments']");
    expect(document.querySelector("[data-rail-loading]")).toBeNull();
  });

  it("R5.side.tasks Tasks on the Frappe record page: Add a ToDo for this record, Done, Reopen — each sent and shown", async () => {
    const t = mount(<FrappeRecordPage doctype="Support Case" name="SC-1" onBack={() => {}} />);
    const tasks = await el("[data-rail-card='tasks'] [data-record-tasks]");
    const input = within(tasks).getByRole("textbox", { name: /task/i });
    fireEvent.change(input, { target: { value: "Call the customer" } });
    fireEvent.submit(tasks.querySelector("[data-task-add]")!);
    const row = await el("[data-rail-card='tasks'] [data-task]");
    await waitFor(() => expect(row.textContent).toContain("Call the customer"));
    const inserted = t.store.calls.filter((c) => c.method === "frappe.client.insert");
    expect(inserted).toHaveLength(1);
    expect(JSON.stringify(inserted[0].args)).toContain("Support Case");
    fireEvent.click(within(document.querySelector<HTMLElement>("[data-rail-card='tasks'] [data-task]")!).getByRole("checkbox", { name: "Mark as done" }));
    await waitFor(() => expect(document.querySelector("[data-rail-card='tasks'] [data-task]")!.getAttribute("data-task-status")).toBe("Closed"));
    fireEvent.click(within(document.querySelector<HTMLElement>("[data-rail-card='tasks'] [data-task]")!).getByRole("checkbox", { name: "Reopen" }));
    await waitFor(() => expect(document.querySelector("[data-rail-card='tasks'] [data-task]")!.getAttribute("data-task-status")).toBe("Open"));
    void screen;
  }, 20_000);
});

describe("R5.sec — SECURITY: rights the host did not pass fail closed (dedup inventory rows 1 / 15)", () => {
  it("R5.sec.timeline FrappeTimeline without canComment: no comment box under unknown rights; the box with read known", async () => {
    mount(<FrappeTimeline doc={DOC} user="someone@x.test" />, { user: "someone@x.test" });
    await new Promise((r) => setTimeout(r, 80));
    expect(document.querySelector("[data-sf-comment-box]")).toBeNull();
    cleanup();
    mount(<FrappeTimeline doc={DOC} user="Administrator" />);
    await el("[data-sf-comment-box]");
  });
  it("R5.sec.email FrappeEmailComposer without canEmail: Send disabled with Desk's reason under unknown rights; enabled with email known", async () => {
    const t = mount(<FrappeEmailComposer doc={DOC} open onOpenChange={() => {}} templates={[]} />, { user: "someone@x.test" });
    const send = await waitFor(() => screen.getByRole("button", { name: "Send" }));
    await new Promise((r) => setTimeout(r, 80));
    expect(send.hasAttribute("disabled")).toBe(true);
    expect(screen.getByText("You are not allowed to send emails related to this document")).toBeTruthy();
    expect(t.store.calls.filter((c) => c.method.includes("email.make"))).toHaveLength(0);
    cleanup();
    const META_EMAIL = { user: "Administrator", roles: ["System Manager"] };
    mount(<FrappeEmailComposer doc={DOC} open onOpenChange={() => {}} templates={[]} />, META_EMAIL);
    void PERMS;
    await waitFor(() => expect(screen.getByRole("button", { name: "Send" }).hasAttribute("disabled")).toBe(false));
  });
});
