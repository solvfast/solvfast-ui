/**
 * 0.11.0 final acceptance — owner task §5.6: Lifecycle Actions permission regression (the reported bug: a user with no
 * permitted transition could open an "Actions" menu that said "No actions from this status").
 *
 * Scenarios, each on desktop and on a phone (stubbed matchMedia, < 768 px):
 *   A  read-only, zero permitted transitions — status / phase / history visible; NO trigger, NO empty menu, NO phone control
 *   B  limited transitions — only the permitted ones; no empty groups / separators
 *   C  full — every permitted transition; confirmation kept
 *   D  permissions change while viewing — the actions disappear once the new answer is observed; navigating to another
 *      record never shows the previous record's actions
 *   E  a stale action clicked → the server refuses (403 PermissionError / ValidationError) → the one refusal dialog
 *
 * SIMULATED: stub clients and the in-package fixture transport — never a real site. Backend enforcement of the same
 * rules is source-inspected (Frappe `apply_workflow` → `get_transitions` + has_permission; Sayr `execute_transition` →
 * `may_act` (write), `record_state` lists no action without write) — see final-acceptance/work/RECORD.md.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ActionBar, LifecycleActions, LifecycleRail, RecordMenu, ThemeProvider } from "../src";
import { FrappeProvider } from "../src/frappe";
import { FrappeError, createFrappeClient, type FrappeApi } from "../src/frappe/client";
import type { DocInfo, DocTypeMeta, FrappeDoc, MetaBundle, WorkflowTransition } from "../src/frappe/contract";
import { FrappeForm } from "../src/frappe/form/FrappeForm";
import { FrappeWorkflowActions } from "../src/frappe/record";
import { createFixtureTransport } from "../src/frappe/testing";
import { RECORD_PAGE_METHOD, SayrRecordPage, TRANSITION_METHOD, type RecordPageData } from "../src/sayr";

let phone = false;
beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  const proto = Element.prototype as unknown as Record<string, unknown>;
  for (const m of ["scrollIntoView", "setPointerCapture", "releasePointerCapture"]) proto[m] ??= () => {};
  proto.hasPointerCapture ??= () => false;
  window.matchMedia = ((q: string) => ({
    matches: /min-width:\s*(768|1024)px/.test(q) ? (q.startsWith("not") ? phone : !phone) : false, media: q,
    addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
});
beforeEach(() => { phone = false; });
afterEach(() => { cleanup(); window.localStorage.clear(); });

const VIEWPORTS = [["desktop", false], ["phone", true]] as const;
const theme = (ui: React.ReactNode, lang: "en" | "ar" = "en") => <ThemeProvider defaultTheme="light" defaultLanguage={lang} storageKeys={null}>{ui}</ThemeProvider>;
const noEmptyMenuText = () => {
  expect(screen.queryByText(/No actions/i)).toBeNull();
  expect(screen.queryByText("لا توجد إجراءات متاحة")).toBeNull();
};

// ---- 1. the generic components (core, Frappe-free) ---------------------------------------------------------------------

describe("generic LifecycleActions / ActionBar / LifecycleRail / RecordMenu", () => {
  for (const [vp, isPhone] of VIEWPORTS) {
    it(`A (${vp}): zero permitted actions → nothing rendered — no trigger, no empty menu, no blocked button`, () => {
      phone = isPhone;
      for (const actions of [[], [{ id: "go", label: "Go", permitted: false }], [{ id: "go", label: "Go", hidden: true }]]) {
        const a = render(theme(<LifecycleActions actions={actions} onAction={() => {}} />));
        expect(a.container.innerHTML).toBe("");
        a.unmount();
        const b = render(theme(<LifecycleActions actions={actions} onAction={() => {}} blockedReason="Save your changes first" />));
        expect(b.container.innerHTML).toBe("");
        b.unmount();
        for (const variant of ["menu", "buttons"] as const) {
          const c = render(theme(<ActionBar variant={variant} actions={actions} onAction={() => {}} />));
          expect(c.container.innerHTML).toBe("");
          c.unmount();
        }
      }
      noEmptyMenuText();
    });

    it(`A (${vp}): the rail still shows the path (status / history) with no way forward when nothing is permitted`, () => {
      phone = isPhone;
      const { container } = render(theme(
        <LifecycleRail path={[{ id: "n", label: "New", meta: "Omar · Nov 10" }, { id: "p", label: "In Progress" }]}
          next={[{ id: "r", label: "Resolve", permitted: false }]} onSelectNext={() => {}} />,
      ));
      expect(container.querySelector('[data-step="current"]')?.textContent).toContain("In Progress");
      expect(container.querySelector('[data-step="past"]')?.textContent).toContain("Omar · Nov 10");
      expect(container.querySelector("[data-next]")).toBeNull();
      expect(container.querySelector("[data-next-option]")).toBeNull();
    });

    it(`B (${vp}): limited — only the permitted actions are listed; a business-blocked one stays visible + disabled`, async () => {
      phone = isPhone;
      render(theme(<LifecycleActions onAction={() => {}} actions={[
        { id: "a", label: "Approve", permitted: true }, { id: "r", label: "Reject", permitted: false },
        { id: "h", label: "Hold", disabledReason: "Amount missing" },
      ]} />));
      fireEvent.keyDown(screen.getByRole("button", { name: "Actions" }), { key: "Enter" });
      const items = await screen.findAllByRole("menuitem");
      expect(items.map((i) => i.textContent)).toEqual(["Approve", "Hold — Amount missing"]);
      expect(items[1].getAttribute("aria-disabled") ?? items[1].getAttribute("data-disabled")).not.toBeNull();
      expect(document.querySelector('[role="separator"]')).toBeNull();
    });

    it(`B (${vp}): RecordMenu — an unpermitted group leaves no separator; an all-unpermitted menu renders no trigger`, async () => {
      phone = isPhone;
      const a = render(theme(<RecordMenu items={[
        { id: "dup", label: "Duplicate", group: "a", permitted: true },
        { id: "del", label: "Delete", group: "b", permitted: false },
        { id: "prn", label: "Print", group: "c", permitted: true },
      ]} />));
      fireEvent.keyDown(screen.getByRole("button"), { key: "Enter" });
      await screen.findAllByRole("menuitem");
      expect(screen.getAllByRole("menuitem").map((i) => i.textContent)).toEqual(["Duplicate", "Print"]);
      expect(document.querySelectorAll('[role="separator"]').length).toBe(1);
      a.unmount();
      const b = render(theme(<RecordMenu items={[{ id: "del", label: "Delete", permitted: false }, { id: "x", label: "X", permitted: null }]} bindShortcuts />));
      expect(b.container.innerHTML).toBe("");
    });

    it(`C (${vp}): full — every action, and a confirm action still asks first`, async () => {
      phone = isPhone;
      const onAction = vi.fn();
      render(theme(<LifecycleActions onAction={onAction} actions={[{ id: "a", label: "Approve" }, { id: "r", label: "Reject", confirm: true }]} />));
      fireEvent.keyDown(screen.getByRole("button", { name: "Actions" }), { key: "Enter" });
      fireEvent.click(await screen.findByRole("menuitem", { name: "Reject" }));
      expect(await screen.findByRole("alertdialog")).toBeTruthy();
      expect(onAction).not.toHaveBeenCalled();
    });
  }

  it("D: the actions disappear when a new (narrower) answer arrives — the trigger is removed, not emptied", async () => {
    const r = render(theme(<LifecycleActions onAction={() => {}} actions={[{ id: "a", label: "Approve" }]} />));
    expect(screen.getByRole("button", { name: "Actions" })).toBeTruthy();
    r.rerender(theme(<LifecycleActions onAction={() => {}} actions={[]} />));
    expect(screen.queryByRole("button", { name: "Actions" })).toBeNull();
    expect(r.container.innerHTML).toBe("");
  });

  it("A (Arabic, RTL): nothing rendered either — no Arabic 'no actions' text", () => {
    const r = render(theme(<LifecycleActions onAction={() => {}} actions={[]} />, "ar"));
    expect(r.container.innerHTML).toBe("");
    noEmptyMenuText();
  });
});

// ---- 2. FrappeWorkflowActions (a Frappe Workflow: the server's get_transitions answer) -----------------------------------

const wfDocs = [
  { doctype: "Workflow", name: "WF", document_type: "Deal", workflow_state_field: "workflow_state", override_status: 0,
    states: [{ state: "Draft", doc_status: "0", allow_edit: "Sales User" }, { state: "Approved", doc_status: "1", allow_edit: "Sales Manager" }, { state: "Rejected", doc_status: "0", allow_edit: "Sales Manager" }],
    transitions: [
      { state: "Draft", action: "Approve", next_state: "Approved", allowed: "Sales Manager", allow_self_approval: 1 },
      { state: "Draft", action: "Reject", next_state: "Rejected", allowed: "Sales Manager", allow_self_approval: 1 },
    ] },
  { doctype: "Workflow State", name: "Draft" }, { doctype: "Workflow State", name: "Approved", style: "Success" }, { doctype: "Workflow State", name: "Rejected", style: "Danger" },
];
const DEAL: DocTypeMeta = {
  name: "Deal", is_submittable: 1, title_field: "title", autoname: "hash",
  fields: [{ fieldname: "title", fieldtype: "Data", label: "Title" }, { fieldname: "workflow_state", fieldtype: "Link", options: "Workflow State", label: "State", hidden: 1 }],
  permissions: [{ role: "Sales User", permlevel: 0, read: 1 }, { role: "Sales Manager", permlevel: 0, read: 1, write: 1, submit: 1 }],
  __workflow_docs: wfDocs,
} as never;
const bundle: MetaBundle = { doctype: "Deal", meta: DEAL, children: {} } as never;
const info = (write: 0 | 1): DocInfo => ({
  attachments: [], communications: [], comments: [], versions: [], assignments: [], assignment_logs: [], shared: [], views: [],
  permissions: { read: 1, write, submit: write }, user_info: {},
} as never);
const deal = (name = "D1"): FrappeDoc => ({ doctype: "Deal", name, owner: "creator@x", workflow_state: "Draft", docstatus: 0, title: `Deal ${name}`, creation: "2026-11-01 10:00:00", modified: "2026-11-01 10:00:00", modified_by: "creator@x" });
const T = (action: string, next: string): WorkflowTransition => ({ state: "Draft", action, next_state: next, allowed: "Sales Manager", allow_self_approval: 1 } as WorkflowTransition);
const FULL = [T("Approve", "Approved"), T("Reject", "Rejected")];

function frappeStub(transitions: () => WorkflowTransition[], over: Partial<FrappeApi> = {}, write: 0 | 1 = 0) {
  return {
    call: vi.fn(async () => ({ message: [] })), subscribeMessages: () => () => {},
    getMetaBundle: vi.fn(async () => bundle),
    getDoc: vi.fn(async (_dt: string, name: string) => ({ doc: deal(name), docinfo: info(write) })),
    getDocInfo: vi.fn(async () => info(write)),
    getWorkflowTransitions: vi.fn(async () => transitions()),
    applyWorkflow: vi.fn(async (d: FrappeDoc) => ({ ...d, workflow_state: "Approved", docstatus: 1 })),
    addComment: vi.fn(async () => ({})), searchLink: vi.fn(async () => []),
    ...over,
  } as unknown as FrappeApi & Record<string, ReturnType<typeof vi.fn>>;
}
function mountFrappe(client: FrappeApi, ui: React.ReactElement, roles = ["Sales User"]) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrap = (n: React.ReactElement) => (
    <QueryClientProvider client={qc}><FrappeProvider client={client} queryClient={qc} session={{ user: "me@x", roles }}>{theme(n)}</FrappeProvider></QueryClientProvider>
  );
  const r = render(wrap(ui));
  return { ...r, qc, rerender: (n: React.ReactElement) => r.rerender(wrap(n)) };
}
const settle = () => act(async () => { await new Promise((r) => setTimeout(r, 30)); });

describe("FrappeWorkflowActions — every variant, desktop + phone", () => {
  for (const [vp, isPhone] of VIEWPORTS) {
    it(`A (${vp}): read-only user, zero transitions — actions: nothing; compact (state in header): nothing; compact: the state badge only; rail: path, no way forward`, async () => {
      phone = isPhone;
      const c = frappeStub(() => []);
      const a = mountFrappe(c, <FrappeWorkflowActions doc={deal()} user="me@x" roles={["Sales User"]} variant="actions" />);
      await waitFor(() => expect(c.getWorkflowTransitions).toHaveBeenCalled());
      await settle();
      expect(a.container.innerHTML).toBe("");
      a.unmount();

      const b = mountFrappe(c, <FrappeWorkflowActions doc={deal()} user="me@x" roles={["Sales User"]} hideCurrent />);
      await waitFor(() => expect(b.container.innerHTML).toBe(""));
      b.unmount();

      const d = mountFrappe(c, <FrappeWorkflowActions doc={deal()} user="me@x" roles={["Sales User"]} />);
      await waitFor(() => expect(screen.getByText("Draft")).toBeTruthy());
      expect(screen.queryByRole("button", { name: /Actions/ })).toBeNull();
      d.unmount();

      const e = mountFrappe(c, <FrappeWorkflowActions doc={deal()} user="me@x" roles={["Sales User"]} variant="rail" applyFromRail />);
      await waitFor(() => expect(e.container.querySelector('[data-step="current"]')?.textContent).toContain("Draft"));
      await settle();
      expect(e.container.querySelector("[data-next-option]")).toBeNull();
      expect(e.container.querySelector('[data-next="end"]')).toBeNull(); // not the end of the lifecycle — just nothing for this user
      noEmptyMenuText();
    });

    it(`A (${vp}): a dirty form of a user with zero transitions shows no blocked "save first" trigger`, async () => {
      phone = isPhone;
      const c = frappeStub(() => []);
      const r = mountFrappe(c, <FrappeWorkflowActions doc={deal()} user="me@x" roles={["Sales User"]} variant="actions" />);
      await waitFor(() => expect(c.getWorkflowTransitions).toHaveBeenCalled());
      r.rerender(<FrappeWorkflowActions doc={{ ...deal(), __unsaved: 1 }} user="me@x" roles={["Sales User"]} variant="actions" />);
      await settle();
      expect(r.container.innerHTML).toBe("");
    });

    it(`B (${vp}): limited — only the server's permitted transition; no separator`, async () => {
      phone = isPhone;
      const c = frappeStub(() => [T("Approve", "Approved")]);
      mountFrappe(c, <FrappeWorkflowActions doc={deal()} user="me@x" roles={["Sales Manager"]} variant="actions" />, ["Sales Manager"]);
      fireEvent.keyDown(await screen.findByRole("button", { name: "Actions" }), { key: "Enter" });
      expect((await screen.findAllByRole("menuitem")).map((i) => i.textContent)).toEqual(["Approve"]);
      expect(document.querySelector('[role="separator"]')).toBeNull();
    });

    it(`C (${vp}): full — both transitions; applying one calls apply_workflow`, async () => {
      phone = isPhone;
      const c = frappeStub(() => FULL);
      mountFrappe(c, <FrappeWorkflowActions doc={deal()} user="me@x" roles={["Sales Manager"]} variant="actions" />, ["Sales Manager"]);
      fireEvent.keyDown(await screen.findByRole("button", { name: "Actions" }), { key: "Enter" });
      expect((await screen.findAllByRole("menuitem")).map((i) => i.textContent)).toEqual(["Approve", "Reject"]);
      fireEvent.click(screen.getByRole("menuitem", { name: "Approve" }));
      await waitFor(() => expect(c.applyWorkflow).toHaveBeenCalled());
    });

    it(`D (${vp}): rights narrowed while viewing — after the transitions are read again the trigger is gone`, async () => {
      phone = isPhone;
      let allowed = FULL;
      const c = frappeStub(() => allowed);
      const r = mountFrappe(c, <FrappeWorkflowActions doc={deal()} user="me@x" roles={["Sales Manager"]} variant="actions" />, ["Sales Manager"]);
      expect(await screen.findByRole("button", { name: "Actions" })).toBeTruthy();
      allowed = [];
      await act(async () => { await r.qc.invalidateQueries({ queryKey: ["sf-frappe", "workflow-transitions"] }); });
      await waitFor(() => expect(screen.queryByRole("button", { name: "Actions" })).toBeNull());
      expect(r.container.innerHTML).toBe("");
    });

    it(`E (${vp}): a stale action is refused by the server (403) → the refusal dialog; the transitions are read again and the stale action is gone`, async () => {
      phone = isPhone;
      let allowed = FULL;
      const c = frappeStub(() => allowed, {
        applyWorkflow: vi.fn(async () => { allowed = []; throw new FrappeError("You are not permitted to Approve this Deal", 403, "PermissionError"); }) as never,
      });
      mountFrappe(c, <FrappeWorkflowActions doc={deal()} user="me@x" roles={["Sales Manager"]} variant="actions" />, ["Sales Manager"]);
      fireEvent.keyDown(await screen.findByRole("button", { name: "Actions" }), { key: "Enter" });
      fireEvent.click(await screen.findByRole("menuitem", { name: "Approve" }));
      const dlg = await screen.findByRole("dialog");
      expect(dlg.textContent).toContain("Not permitted");
      expect(dlg.textContent).toContain("You are not permitted to Approve this Deal");
      await waitFor(() => expect((c.getWorkflowTransitions as unknown as ReturnType<typeof vi.fn>).mock.calls.length).toBeGreaterThanOrEqual(2));
      await waitFor(() => expect(screen.queryByRole("button", { name: "Actions" })).toBeNull());
    });

    it(`E (${vp}): a ValidationError refusal also opens the dialog; a 500 stays the bar's own line (no dialog)`, async () => {
      phone = isPhone;
      const c = frappeStub(() => FULL, {
        applyWorkflow: vi.fn(async () => { throw new FrappeError("Not allowed from this state", 417, "ValidationError"); }) as never,
      });
      const r = mountFrappe(c, <FrappeWorkflowActions doc={deal()} user="me@x" roles={["Sales Manager"]} variant="actions" />, ["Sales Manager"]);
      fireEvent.keyDown(await screen.findByRole("button", { name: "Actions" }), { key: "Enter" });
      fireEvent.click(await screen.findByRole("menuitem", { name: "Approve" }));
      expect((await screen.findByRole("dialog")).textContent).toContain("Not allowed from this state");
      r.unmount();
      const c2 = frappeStub(() => FULL, { applyWorkflow: vi.fn(async () => { throw new FrappeError("Internal Server Error", 500, "Exception"); }) as never });
      mountFrappe(c2, <FrappeWorkflowActions doc={deal()} user="me@x" roles={["Sales Manager"]} variant="actions" />, ["Sales Manager"]);
      fireEvent.keyDown(await screen.findByRole("button", { name: "Actions" }), { key: "Enter" });
      fireEvent.click(await screen.findByRole("menuitem", { name: "Approve" }));
      expect(await screen.findByRole("alert")).toBeTruthy();
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  }
});

describe("FrappeForm toolbar — the workflow slot leaves no empty phone strip (A)", () => {
  for (const [vp, isPhone] of VIEWPORTS) {
    it(`A (${vp}): read-only user, state in header, zero transitions → no Actions trigger, no toolbar strip; C: the trigger is there`, async () => {
      phone = isPhone;
      const c = frappeStub(() => []);
      const a = mountFrappe(c, <FrappeForm doctype="Deal" name="D1" stateInHeader />);
      await waitFor(() => expect(a.container.querySelector("[data-doctype]")).not.toBeNull());
      await waitFor(() => expect(c.getWorkflowTransitions).toHaveBeenCalled());
      await settle();
      expect(screen.queryByRole("button", { name: "Actions" })).toBeNull();
      expect(a.container.querySelector("[data-sf-toolbar-strip]")).toBeNull();
      expect(a.container.querySelector("[data-workflow-actions]")).toBeNull();
      noEmptyMenuText();
      a.unmount();

      const full = frappeStub(() => FULL, {}, 1);
      const b = mountFrappe(full, <FrappeForm doctype="Deal" name="D1" stateInHeader />, ["Sales Manager"]);
      expect(await screen.findByRole("button", { name: "Actions" })).toBeTruthy();
      if (isPhone) expect(b.container.querySelector("[data-sf-toolbar-strip]")).not.toBeNull();
    });
  }
});

// ---- 3. SayrRecordPage (Sayr's record_page: actions empty without write — `may_act`) ------------------------------------

const TS = "2026-11-10 09:00:00.000000";
const BUG: DocTypeMeta = {
  name: "Ticket Bug", autoname: "hash", title_field: "title",
  permissions: [{ role: "Agent", permlevel: 0, read: 1, write: 1 }, { role: "Viewer", permlevel: 0, read: 1 }],
  fields: [{ fieldname: "title", fieldtype: "Data", label: "Title" }, { fieldname: "workflow_state", fieldtype: "Data", label: "State", hidden: 1 }],
};
const ticket = (name: string): FrappeDoc => ({ doctype: "Ticket Bug", name, owner: "omar@x.test", creation: TS, modified: TS, modified_by: "Administrator", docstatus: 0, title: `Ticket ${name}`, workflow_state: "New" });
const LC = (actions: NonNullable<RecordPageData["lifecycle"]>["actions"]): NonNullable<RecordPageData["lifecycle"]> => ({
  lifecycle: "LC-1", title: "Support", status: "new", phase: "open", status_label_en: "New", status_label_ar: "جديد", playbook: null,
  states: [
    { state_key: "new", name_en: "New", name_ar: "جديد", phase: "open", color: null, is_current: true },
    { state_key: "wip", name_en: "In Progress", name_ar: "قيد المعالجة", phase: "open", color: null, is_current: false },
    { state_key: "done", name_en: "Resolved", name_ar: "تم الحل", phase: "closed", color: null, is_current: false },
  ],
  actions, initial_state: "new",
  transitions: [
    { transition_key: "start", from_state: "new", to_state: "wip", action_en: "Start Work", action_ar: "بدء العمل" },
    { transition_key: "close", from_state: "new", to_state: "done", action_en: "Close", action_ar: "إغلاق" },
  ],
});
const START = { transition_key: "start", action_en: "Start Work", action_ar: "بدء العمل", to_state: "wip", to_phase: "open" };
const CLOSE = { transition_key: "close", action_en: "Close", action_ar: "إغلاق", to_state: "done", to_phase: "closed" };
const PAGE = (actions: NonNullable<RecordPageData["lifecycle"]>["actions"]): RecordPageData => ({
  header: { owner: "omar@x.test", owner_name: "Omar Ali", creation: TS, modified_by: "Administrator", modified_by_name: "Administrator", modified: TS },
  lifecycle_deployed: true, lifecycle: LC(actions), sla: { deployed: false }, assignment: { todo_description: null }, tasks: [],
});

function sayrSite(pageOf: (name: string) => RecordPageData, onTransition?: (args: Record<string, unknown>) => unknown, delay?: (name: string) => Promise<void>) {
  const t = createFixtureTransport(
    { meta: { "Ticket Bug": [BUG] }, docs: { "Ticket Bug": [ticket("T-1"), ticket("T-2")] } },
    { handlers: {
      [RECORD_PAGE_METHOD]: async (args) => { await delay?.(String(args.name)); return { message: pageOf(String(args.name)) }; },
      [TRANSITION_METHOD]: async (args) => { onTransition?.(args); return { message: {} }; },
    } },
  );
  return createFrappeClient({ transport: t });
}
function mountSayr(client: FrappeApi, name = "T-1", roles = ["Viewer"], lang: "en" | "ar" = "en") {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrap = (n: string) => (
    <QueryClientProvider client={qc}><FrappeProvider client={client} queryClient={qc} session={{ user: "viewer@x", fullName: "Viewer", roles }}>
      {theme(<SayrRecordPage doctype="Ticket Bug" name={n} onBack={() => {}} />, lang)}
    </FrappeProvider></QueryClientProvider>
  );
  const r = render(wrap(name));
  return { ...r, go: (n: string) => r.rerender(wrap(n)) };
}
/** The rail: on a phone it is in the Details sheet — open it first. */
async function rail(isPhone: boolean): Promise<HTMLElement> {
  if (isPhone) {
    fireEvent.click(await waitFor(() => { const b = document.querySelector<HTMLElement>("[data-record-aside-open]"); if (!b) throw new Error("no Details"); return b; }));
    return await waitFor(() => { const s = document.querySelector<HTMLElement>("[data-record-aside-sheet]"); if (!s) throw new Error("no sheet"); return s; });
  }
  return await waitFor(() => { const a = document.querySelector<HTMLElement>("aside"); if (!a) throw new Error("no aside"); return a; });
}
const lifecycleCard = (root: HTMLElement) => waitFor(() => {
  const c = root.querySelector<HTMLElement>('[data-rail-card="lifecycle"] [data-lifecycle-rail]');
  if (!c) throw new Error("no lifecycle rail yet");
  return c.closest<HTMLElement>('[data-rail-card="lifecycle"]')!;
});

describe("SayrRecordPage — Lifecycle card (desktop rail / phone Details sheet)", () => {
  for (const [vp, isPhone] of VIEWPORTS) {
    it(`A (${vp}): read-only viewer, zero actions — status, phase and path visible; no way forward, no "End of lifecycle", no transition control anywhere`, async () => {
      phone = isPhone;
      const r = mountSayr(sayrSite(() => PAGE([])));
      const header = await waitFor(() => { const h = r.container.querySelector<HTMLElement>("[data-record-header]"); if (!h || !within(h).queryByText("New")) throw new Error("no state yet"); return h; });
      expect(header.querySelector("[data-record-phase]")?.textContent).toBe("Open");
      const card = await lifecycleCard(await rail(isPhone));
      expect(card.querySelector('[data-step="current"]')?.textContent).toContain("New");
      expect(card.querySelector("[data-next]")).toBeNull();
      expect(card.querySelector("[data-next-option]")).toBeNull();
      expect(card.querySelector('[data-next="end"]')).toBeNull();
      expect(screen.queryByRole("button", { name: /^(Actions|Start Work)$/ })).toBeNull();
      expect(document.querySelector('[data-next-option="close"]')).toBeNull();
      noEmptyMenuText();
    });

    it(`B (${vp}): limited — only the action the server lists; C (${vp}): full — both, and choosing one runs execute_transition`, async () => {
      phone = isPhone;
      const a = mountSayr(sayrSite(() => PAGE([START])), "T-1", ["Agent"]);
      let card = await lifecycleCard(await rail(isPhone));
      expect([...card.querySelectorAll("[data-next-option]")].map((b) => b.textContent)).toEqual(["Start Work"]);
      a.unmount();
      const ran: unknown[] = [];
      mountSayr(sayrSite(() => PAGE([START, CLOSE]), (x) => ran.push(x.transition_key)), "T-1", ["Agent"]);
      card = await lifecycleCard(await rail(isPhone));
      await waitFor(() => expect([...card.querySelectorAll("[data-next-option]")].map((b) => b.textContent)).toEqual(["Start Work", "Close"]));
      fireEvent.click(card.querySelector<HTMLElement>('[data-next-option="close"]')!);
      await waitFor(() => expect(ran).toEqual(["close"]));
    });

    it(`D (${vp}): navigating from a record with actions to one without never shows the first record's actions`, async () => {
      phone = isPhone;
      let release: () => void = () => {};
      const slowT2 = (name: string) => (name === "T-2" ? new Promise<void>((r) => { release = r; }) : Promise.resolve());
      const r = mountSayr(sayrSite((n) => (n === "T-1" ? PAGE([START, CLOSE]) : PAGE([])), undefined, slowT2), "T-1", ["Agent"]);
      const root = await rail(isPhone);
      await waitFor(() => expect(root.querySelectorAll("[data-next-option]").length).toBe(2));
      r.go("T-2");
      // while T-2's answer is pending: none of T-1's actions
      await settle();
      expect(document.querySelectorAll("[data-next-option]").length).toBe(0);
      await act(async () => { release(); });
      await settle();
      expect(document.querySelectorAll("[data-next-option]").length).toBe(0);
    });

    it(`E (${vp}): a stale action refused by Sayr (403 / Transition Refused) → the refusal dialog, and the page is read again (the action is gone)`, async () => {
      phone = isPhone;
      let actions = [START];
      const client = sayrSite(() => PAGE(actions), () => {
        actions = [];
        throw new FrappeError("You are not permitted to move this record", 403, "PermissionError");
      });
      mountSayr(client, "T-1", ["Agent"]);
      const card = await lifecycleCard(await rail(isPhone));
      fireEvent.click(await waitFor(() => { const b = card.querySelector<HTMLElement>('[data-next-option="start"]'); if (!b) throw new Error("no option"); return b; }));
      const dlg = await screen.findByRole("dialog", { name: /Not permitted/ });
      expect(dlg.textContent).toContain("You are not permitted to move this record");
      await waitFor(() => expect(document.querySelector('[data-next-option="start"]')).toBeNull());
      expect(document.querySelector('[data-rail-card="lifecycle"] [role="alert"]')).toBeNull();
    });
  }

  it("A: a truly final status still says End of lifecycle (no transition leaves it for anyone) — derived from the graph, not from the user's actions", async () => {
    const final: RecordPageData = { ...PAGE([]), lifecycle: { ...LC([]), status: "done", phase: "closed",
      states: LC([]).states.map((s) => ({ ...s, is_current: s.state_key === "done" })) } };
    mountSayr(sayrSite(() => final));
    const card = await lifecycleCard(await rail(false));
    expect(card.querySelector('[data-next="end"]')).not.toBeNull();
    expect(card.querySelector("[data-next-option]")).toBeNull();
  });

  it("A (Arabic, RTL, phone): the Arabic state and phase show; no transition control", async () => {
    phone = true;
    mountSayr(sayrSite(() => PAGE([])), "T-1", ["Viewer"], "ar");
    const card = await lifecycleCard(await rail(true));
    expect(card.querySelector('[data-step="current"]')?.textContent).toContain("جديد");
    expect(card.querySelector("[data-next-option]")).toBeNull();
    noEmptyMenuText();
  });
});

describe("SayrRecordPage — Add to ToDo is the same rule on desktop and phone (canAssign ?? known read)", () => {
  for (const [vp, isPhone] of VIEWPORTS) {
    it(`reader (${vp}): Add to ToDo offered (assign_to.add checks read); no Attach, no tag add`, async () => {
      phone = isPhone;
      mountSayr(sayrSite(() => PAGE([])), "T-1", ["Viewer"]);
      const root = await rail(isPhone);
      const card = await waitFor(() => { const c = root.querySelector<HTMLElement>('[data-rail-card="assignment"]'); if (!c || !within(c).queryByRole("button", { name: "Add to ToDo" })) throw new Error("no add yet"); return c; });
      expect(within(card).getByRole("button", { name: "Add to ToDo" })).toBeTruthy();
      const att = root.querySelector<HTMLElement>('[data-rail-card="attachments"]')!;
      expect(within(att).queryByRole("button", { name: "Attach a file" })).toBeNull();
    });
  }
});
