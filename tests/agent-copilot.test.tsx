/**
 * 0.13.0 AI Copilot layer (SRS "AI Copilot Layer in the SolvFast Design System" v0.1): agent-core (snapshot,
 * redaction, token cap, diff, schema, tools, confirmation), the React bindings, the DS components' registration
 * (FrappeFormView, ListView, Tabs, Dialog, Button agentAction) and the AssistantLauncher bridge.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import {
  AgentIgnore, AgentProvider, Button, Dialog, DialogContent, DialogTitle, Tabs, TabsContent, TabsList, TabsTrigger,
  buildAgentBridge, capSnapshot, createAgentRegistry, diffSnapshot, estimateTokens, findPage, getActiveAgent,
  useAgentAction, useAgentContext, useAgentElement, validateSchema, type AgentFormAdapter, type AgentRegistry,
  type AgentUi, type ContextSnapshotV1,
} from "../src";
import { FrappeFormView } from "../src/frappe/form";
import type { DocTypeMeta, FrappeDoc } from "../src/frappe/contract";

beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  const proto = Element.prototype as unknown as Record<string, unknown>;
  for (const m of ["scrollIntoView", "setPointerCapture", "releasePointerCapture"]) proto[m] ??= () => {};
  proto.hasPointerCapture ??= () => false;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const fakeUi = (confirmAnswer: boolean): AgentUi & { asked: unknown[] } => {
  const asked: unknown[] = [];
  return {
    asked,
    highlight: vi.fn(), clearHighlight: vi.fn(), toast: vi.fn(), tour: vi.fn(async () => "finished" as const),
    confirm: vi.fn(async (r) => { asked.push(r); return confirmAnswer; }),
  };
};

function formAdapter(over: Partial<AgentFormAdapter> = {}): AgentFormAdapter & { values: Record<string, unknown> } {
  const values: Record<string, unknown> = { customer: "Al Nour Co.", priority: "High", api_key: "sk-live-123", password: "hunter2", category: "", notes: "x".repeat(500) };
  return {
    id: "ticket", values,
    getState: () => ({
      title: "Ticket TCK-1024", entity: "Ticket", record: "TCK-1024", isNew: false, unsaved: true, status: "Open",
      fields: [
        { name: "customer", label: "Customer", type: "Link", value: values.customer },
        { name: "priority", label: "Priority", type: "Select", value: values.priority },
        { name: "api_key", label: "API Key", type: "Data", value: values.api_key },
        { name: "password", label: "Password", type: "Password", value: values.password },
        { name: "token_field", label: "Token", type: "Data", value: "tok", sensitive: true },
        { name: "category", label: "Category", type: "Link", value: values.category, required: true },
        { name: "hidden_req", label: "Hidden", type: "Data", value: "", required: true, visible: false },
        { name: "notes", label: "Notes", type: "Text Editor", value: values.notes },
        { name: "items", label: "Items", type: "Table", value: undefined, rows: 3 },
      ],
    }),
    setValues: (v) => { Object.assign(values, v); return { applied: Object.keys(v), refused: {} }; },
    ...over,
  };
}

describe("agent-core snapshot (context_v1)", () => {
  it("redacts secrets (AC-05), lists missing visible required fields, describes rich text and tables", () => {
    const r = createAgentRegistry({ appId: "servefast", currentRoute: () => "/tickets/TCK-1024" });
    r.registerForm(formAdapter());
    const s = r.snapshot();
    const json = JSON.stringify(s);
    expect(json).not.toContain("sk-live-123");
    expect(json).not.toContain("hunter2");
    expect(json).not.toContain("\"tok\"");
    expect(s.form?.filled["API Key"]).toBe("***");
    expect(s.form?.filled.Password).toBe("***");
    expect(s.form?.missing_required).toEqual(["Category"]); // the hidden required field is not counted (FR-CTX-06)
    expect(s.form?.filled.Notes).toBe("[rich text, 500 chars]");
    expect(s.form?.tables).toEqual([{ id: "ticket.items", label: "Items", rows: 3 }]);
    expect(s.v).toBe("context_v1");
    expect(s.app).toBe("servefast");
    expect(s.route).toBe("/tickets/TCK-1024");
  });

  it("get_form_values can never read a secret field", async () => {
    const r = createAgentRegistry({ appId: "t" });
    r.registerForm(formAdapter());
    const res = await r.run("get_form_values", {});
    expect(res.ok).toBe(true);
    const data = (res as { data: Record<string, unknown> }).data;
    expect(data.api_key).toBe("***");
    expect(data.password).toBe("***");
    expect(JSON.stringify(data)).not.toContain("sk-live-123");
  });

  it("stays under 1,000 tokens on a 300-field screen and builds fast (AC-04, NFR-PERF-01)", () => {
    const r = createAgentRegistry({ appId: "t" });
    const fields = Array.from({ length: 300 }, (_, i) => ({ name: `f${i}`, label: `حقل رقم ${i}`, type: "Data", value: `قيمة طويلة للحقل ${i} `.repeat(8) }));
    r.registerForm({ id: "big", getState: () => ({ entity: "Big", fields }) });
    for (let i = 0; i < 40; i++) r.log(`changed: big.f${i}`);
    const t0 = performance.now();
    const s = r.snapshot();
    const ms = performance.now() - t0;
    expect(estimateTokens(s)).toBeLessThanOrEqual(1000);
    expect(s.truncated).toBe(true);
    expect(s.events.length).toBeLessThanOrEqual(20);
    expect(ms).toBeLessThan(1000); // 20 ms on a real device; jsdom and loaded CI machines are far slower
  });

  it("cuts long values at 120 characters with …", () => {
    const r = createAgentRegistry({ appId: "t" });
    r.registerForm({ id: "f", getState: () => ({ fields: [{ name: "d", label: "D", type: "Data", value: "a".repeat(400) }] }) });
    const v = r.snapshot().form!.filled.D!;
    expect(v.length).toBe(120);
    expect(v.endsWith("…")).toBe(true);
  });

  it("sends only what changed after the first message (FR-CTX-08)", () => {
    const r = createAgentRegistry({ appId: "t", currentRoute: () => "/x" });
    const a = formAdapter();
    r.registerForm(a);
    const first = r.snapshotForMessage() as Record<string, unknown>;
    expect(first.diff).toBe(false);
    expect(r.snapshotForMessage()).toBeNull();
    a.values.priority = "Low";
    const d = r.snapshotForMessage() as { diff: boolean; form: { filled: Record<string, string> } };
    expect(d.diff).toBe(true);
    expect(d.form.filled).toEqual({ Priority: "Low" });
    expect(estimateTokens(d)).toBeLessThan(200);
  });

  it("capSnapshot drops filled values first, then events", () => {
    const s: ContextSnapshotV1 = {
      v: "context_v1", app: "a", route: "/", page: { kind: "form", title: "t" },
      form: { id: "f", is_new: false, unsaved: false, filled: Object.fromEntries(Array.from({ length: 400 }, (_, i) => [`k${i}`, "v".repeat(30)])), missing_required: [], errors: [], tables: [] },
      lists: [], dialog: null, extra: {}, events: ["route: /"], tools: [],
    };
    const c = capSnapshot(s, 1000);
    expect(c.truncated).toBe(true);
    expect(Object.keys(c.form!.filled).length).toBeLessThan(400);
    expect(c.events).toEqual(["route: /"]);
    expect(diffSnapshot(null, c)).toMatchObject({ diff: false });
  });
});

describe("agent-core tools", () => {
  it("validates params with JSON Schema before running (FR-TOOL-03)", async () => {
    expect(validateSchema({ type: "object", properties: { n: { type: "integer", minimum: 1 } }, required: ["n"] }, { n: 0 })).toEqual(["params.n must be ≥ 1"]);
    const r = createAgentRegistry({ appId: "t", navigate: vi.fn() });
    const res = await r.run("navigate", {});
    expect(res).toMatchObject({ ok: false, error: { code: "invalid_params" } });
  });

  it("save / submit / cancel / delete never run without the person's confirmation (AC-06)", async () => {
    const runAction = vi.fn(async () => ({ ok: true }));
    for (const answer of [false, true]) {
      const r = createAgentRegistry({ appId: "t", confirmPolicy: { always: [] } });
      const ui = fakeUi(answer);
      r.setUi(ui);
      r.registerForm(formAdapter({ runAction }));
      for (const action of ["save", "submit", "cancel", "delete"]) {
        const res = await r.run(action, {});
        expect(res.ok).toBe(answer);
        if (!answer) expect(res).toMatchObject({ error: { code: "user_rejected" } });
      }
      expect(ui.asked).toHaveLength(4);
    }
    expect(runAction).toHaveBeenCalledTimes(4);
    // no confirmation UI at all: refused
    const bare = createAgentRegistry({ appId: "t" });
    bare.registerForm(formAdapter({ runAction }));
    expect(await bare.run("delete", {})).toMatchObject({ ok: false, error: { code: "user_rejected" } });
  });

  it("set_values fills by name or label, refuses secret and unknown fields, and logs it", async () => {
    const r = createAgentRegistry({ appId: "t" });
    const a = formAdapter();
    r.registerForm(a);
    const res = await r.run("set_values", { values: { Category: "Billing", password: "x", nope: 1 } });
    expect(res.ok).toBe(true);
    expect(a.values.category).toBe("Billing");
    expect(a.values.password).toBe("hunter2");
    expect((res as { data: { refused: Record<string, string> } }).data.refused).toMatchObject({ password: expect.stringContaining("secret"), nope: "no such field" });
    expect(r.snapshot().events).toContain("agent set: ticket.category");
  });

  it("highlight finds a field by its label or bare name, and get_field_info answers the real id", async () => {
    const r = createAgentRegistry({ appId: "t" });
    const ui = fakeUi(true);
    r.setUi(ui);
    r.registerForm(formAdapter());
    const el = document.createElement("div");
    el.setAttribute("data-agent-id", "ticket.category");
    el.getBoundingClientRect = () => ({ width: 100, height: 20, top: 0, left: 0, right: 100, bottom: 20, x: 0, y: 0, toJSON: () => ({}) }) as DOMRect;
    document.body.appendChild(el);
    try {
      expect(await r.run("highlight", { agentId: "ticket.Category", message: "here" })).toMatchObject({ ok: true });
      expect(await r.run("highlight", { agentId: "Category", message: "here" })).toMatchObject({ ok: true });
      expect(ui.highlight).toHaveBeenCalledTimes(2);
      expect(await r.run("get_field_info", { agentId: "ticket.Category" })).toMatchObject({ ok: true, data: { agentId: "ticket.category" } });
    } finally { el.remove(); }
  });

  it("a screen tool with confirm shows the card with its values; the catalog lists only this screen's tools", async () => {
    const r = createAgentRegistry({ appId: "t" });
    const ui = fakeUi(true);
    r.setUi(ui);
    const handler = vi.fn(async ({ user }: { user: string }) => ({ assigned: user }));
    const off = r.registerTool({ name: "assign_ticket", description: "Assign the ticket", confirm: true, params: { type: "object", properties: { user: { type: "string" } }, required: ["user"] }, handler });
    expect(r.catalog().map((t) => t.name)).toContain("assign_ticket");
    expect(r.catalog().map((t) => t.name)).not.toContain("set_values"); // no form open
    const res = await r.run("assign_ticket", { user: "sara@x.com", api_token: "secret!" });
    expect(res).toEqual({ ok: true, data: { assigned: "sara@x.com" } });
    expect(JSON.stringify(ui.asked)).not.toContain("secret!");
    expect(r.audit().at(-1)).toMatchObject({ tool: "assign_ticket", ok: true, params: { api_token: "***" } });
    off();
    expect((await r.run("assign_ticket", { user: "a" })).ok).toBe(false);
  });

  it("find_page matches Arabic and English words (FR-NAV-04)", () => {
    const map = [
      { route: "/settings/integrations", title: "Integration Settings", keywords: ["api key", "مفتاح", "تكامل"] },
      { route: "/tickets", title: "Tickets", keywords: ["تذاكر"] },
    ];
    expect(findPage(map, "where do I put the API key")[0]?.route).toBe("/settings/integrations");
    expect(findPage(map, "وين أحط المفتاح")[0]?.route).toBe("/settings/integrations");
    expect(findPage(map, "التذاكر")[0]?.route).toBe("/tickets");
  });

  it("navigate asks before leaving unsaved changes (FR-NAV-05) unless the form guards it itself", async () => {
    const navigate = vi.fn();
    const r = createAgentRegistry({ appId: "t", navigate });
    const ui = fakeUi(false);
    r.setUi(ui);
    const off = r.registerForm(formAdapter());
    expect(await r.run("navigate", { route: "/x" })).toMatchObject({ ok: false, error: { code: "user_rejected" } });
    expect(navigate).not.toHaveBeenCalled();
    off();
    r.registerForm({ ...formAdapter(), guardsLeave: true });
    expect((await r.run("open_record", { entity: "Sales Invoice", id: "SINV-1" })).ok).toBe(true);
    expect(navigate).toHaveBeenCalledWith("/app/sales-invoice/SINV-1");
  });
});

describe("AgentProvider and DS components", () => {
  const META: DocTypeMeta = {
    name: "Support Ticket", autoname: "hash", title_field: "subject",
    fields: [
      { fieldname: "subject", fieldtype: "Data", label: "Subject", reqd: 1 },
      { fieldname: "priority", fieldtype: "Select", label: "Priority", options: "Low\nHigh" },
      { fieldname: "kind", fieldtype: "Select", label: "Kind", options: "A\nB" },
      { fieldname: "note", fieldtype: "Data", label: "Note", mandatory_depends_on: "eval:doc.kind == 'B'" },
      { fieldname: "api_secret", fieldtype: "Password", label: "API Secret" },
    ],
  } as DocTypeMeta;
  const DOC: FrappeDoc = { doctype: "Support Ticket", name: "ST-1", subject: "Printer", priority: "Low", kind: "A", api_secret: "zzz-secret", docstatus: 0, modified: "2026-12-01 10:00:00.000000" };

  function renderForm(onSave = vi.fn(async (d: FrappeDoc) => d)) {
    render(
      <ThemeProvider>
        <AgentProvider appId="servefast" navigate={() => undefined}>
          <FrappeFormView bundle={{ doctype: META.name, meta: META, children: {} }} doc={DOC} onSave={onSave} onCancelDoc={async (d) => d}
            permissions={{ levels: [{ read: true, write: true }], can: (p: string) => p === "read" || p === "write", known: true } as never} />
        </AgentProvider>
      </ThemeProvider>,
    );
    return () => getActiveAgent()!;
  }

  it("FrappeFormView registers itself: snapshot, data-agent-id, redaction (AC-01)", async () => {
    const agent = renderForm();
    await screen.findByDisplayValue("Printer");
    const s = agent().snapshot();
    expect(s.page.kind).toBe("form");
    expect(s.form).toMatchObject({ id: "support_ticket", entity: "Support Ticket", record: "ST-1", is_new: false, unsaved: false });
    expect(s.form!.filled).toMatchObject({ Subject: "Printer", Priority: "Low" });
    expect(JSON.stringify(s)).not.toContain("zzz-secret");
    expect(document.querySelector('[data-agent-id="support_ticket.subject"]')).toBeTruthy();
  });

  it("set_values goes through the form's state: dependencies and dirty state follow, like typing (AC-08)", async () => {
    const agent = renderForm();
    await screen.findByDisplayValue("Printer");
    expect(agent().snapshot().form!.missing_required).toEqual([]);
    let res: unknown;
    await act(async () => { res = await agent().run("set_values", { values: { kind: "B", Priority: "High" } }); });
    expect(res).toMatchObject({ ok: true, data: { applied: ["kind", "priority"] } });
    await waitFor(() => expect(agent().snapshot().form!.filled.Priority).toBe("High"));
    const s = agent().snapshot();
    expect(s.form!.unsaved).toBe(true);
    expect(s.form!.missing_required).toEqual(["Note"]); // mandatory_depends_on re-evaluated
    expect(s.events).toContain("agent set: support_ticket.kind");
  });

  it("the agent's save asks in the confirmation card first, then saves through the form", async () => {
    const onSave = vi.fn(async (d: FrappeDoc): Promise<FrappeDoc> => ({ ...d, __unsaved: 0 as const }));
    const agent = renderForm(onSave);
    await screen.findByDisplayValue("Printer");
    await act(async () => { await agent().run("set_values", { values: { subject: "Printer jam" } }); });
    let done: Promise<unknown> = Promise.resolve();
    act(() => { done = agent().run("save", {}); });
    const ok = await waitFor(() => { const b = document.querySelector("[data-agent-confirm-ok]"); expect(b).toBeTruthy(); return b as HTMLElement; });
    expect(document.body.textContent).toContain("Save this record");
    await act(async () => { fireEvent.click(ok); await done; });
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave.mock.calls[0]![0]).toMatchObject({ subject: "Printer jam" });
  });

  it("hooks, Tabs, Dialog, Button agentAction, AgentIgnore", async () => {
    const pressed = vi.fn();
    let agent: AgentRegistry | null = null;
    function Screen() {
      useAgentContext("ticket", { sla_due: "2026-12-10T14:00", token: "abc" });
      useAgentAction({ name: "escalate", description: "Escalate", handler: () => "up" });
      const el = useAgentElement({ id: "map.picker", label: "Location picker", kind: "custom" });
      return (
        <div>
          <div {...el}>Riyadh</div>
          <Tabs defaultValue="a">
            <TabsList><TabsTrigger value="a">Details</TabsTrigger><TabsTrigger value="b">Items</TabsTrigger></TabsList>
            <TabsContent value="a">A</TabsContent><TabsContent value="b">B content</TabsContent>
          </Tabs>
          <Button agentAction="ticket.assign" onClick={pressed}>Assign</Button>
          <Dialog open><DialogContent><DialogTitle>Merge tickets</DialogTitle></DialogContent></Dialog>
          <AgentIgnore><Button agentAction="hidden.one" onClick={pressed}>Hidden</Button></AgentIgnore>
        </div>
      );
    }
    render(<ThemeProvider><AgentProvider appId="t"><Screen /></AgentProvider></ThemeProvider>);
    await waitFor(() => expect((agent = getActiveAgent())).toBeTruthy());
    const s = agent!.snapshot();
    expect(s.extra.ticket).toEqual({ sla_due: "2026-12-10T14:00", token: "***" });
    expect(s.tools).toContain("escalate");
    expect(s.dialog).toEqual({ title: "Merge tickets", kind: "dialog" });
    expect(s.tabs?.[0]).toMatchObject({ tabs: ["Details", "Items"], active: "Details" });
    let r = await agent!.run("switch_tab", { label: "Items" });
    expect(r.ok).toBe(true);
    await screen.findByText("B content");
    r = await agent!.run("click_action", { actionId: "ticket.assign" });
    expect(r.ok).toBe(true);
    expect(pressed).toHaveBeenCalledTimes(1);
    expect((await agent!.run("click_action", { actionId: "hidden.one" })).ok).toBe(false); // inside AgentIgnore: not registered
    expect((await agent!.run("click_action", { actionId: "#anything" })).ok).toBe(false); // ids only, no selectors
    expect(await agent!.run("get_element_text", { agentId: "map.picker" })).toEqual({ ok: true, data: "Riyadh" });
    expect(await agent!.run("escalate", {})).toEqual({ ok: true, data: "up" });
  });

  it("enabled={false}: nothing registers and no active agent", () => {
    render(<ThemeProvider><AgentProvider appId="t" enabled={false}><Button agentAction="x">X</Button></AgentProvider></ThemeProvider>);
    expect(getActiveAgent()).toBeNull();
  });
});

describe("AssistantLauncher bridge (protocol v3)", () => {
  it("answers snapshot and tool calls from the panel, and not_supported without a provider", async () => {
    const posted: Record<string, unknown>[] = [];
    const handle = buildAgentBridge((m) => posted.push(m));
    expect(handle({ action: "context" })).toBe(false);
    handle({ action: "agent_snapshot", id: 1 });
    expect(posted.at(-1)).toEqual({ action: "agent_snapshot", id: 1, snapshot: null, tools: [] });

    render(<ThemeProvider><AgentProvider appId="sayr"><span /></AgentProvider></ThemeProvider>);
    handle({ action: "agent_snapshot", id: 2, full: true });
    const snap = posted.at(-1) as { snapshot: ContextSnapshotV1; tools: { name: string }[] };
    expect(snap.snapshot.app).toBe("sayr");
    expect(snap.tools.map((t) => t.name)).toContain("get_page_context");
    handle({ action: "agent_call", id: 3, tool: "get_page_context", params: {} });
    await waitFor(() => expect(posted.at(-1)).toMatchObject({ action: "agent_result", id: 3, result: { ok: true } }));
    handle({ action: "agent_call", id: 4, tool: "no_such_tool", params: {} });
    await waitFor(() => expect(posted.at(-1)).toMatchObject({ id: 4, result: { ok: false, error: { code: "not_found" } } }));
  });
});
