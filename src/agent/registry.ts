/**
 * agent-core (SRS §3.1): the Context Registry, Tool Registry, Event Log and Snapshot Builder, with the built-in UI tools
 * (§5.3–5.5). Framework-free: React components register through hooks (./hooks), a non-React host (Frappe Desk) calls
 * `registerForm` / `registerList` directly. Nothing here re-renders the app: the registry is a plain object, and
 * adapters are read only when a snapshot is built or a tool runs.
 */
import type {
  AgentConfirmPolicy, AgentConfirmRequest, AgentDialogAdapter, AgentElementInfo, AgentErrorCode, AgentFormAdapter,
  AgentListAdapter, AgentTabsAdapter, AgentToolResult, AgentToolSpec, ContextSnapshotV1, JsonSchema, SiteMapEntry,
} from "./types";
import { validateSchema } from "./schema";
import { capSnapshot, diffSnapshot, formSection, listSection, TOKEN_CAP, estimateTokens } from "./snapshot";
import { displayValue, isSensitive, redactParams, REDACTED, trimText } from "./redact";
import { findPage } from "./sitemap";
import { elementText, findAgentElement, flashElement, scrollIntoViewSoft, waitForAgentElement } from "./dom";
import { errorText } from "../lib/errorText";

/** The on-screen parts the tools use (the AgentProvider's overlay; a host without React may give its own). */
export interface AgentUi {
  highlight(el: HTMLElement, message: string, placement?: "top" | "bottom" | "start" | "end"): void;
  clearHighlight(): void;
  tour(steps: { el: HTMLElement; message: string }[]): Promise<"finished" | "closed">;
  toast(message: string, type?: "info" | "success" | "warning" | "error"): void;
  confirm(request: AgentConfirmRequest): Promise<boolean>;
}

export interface AgentAuditEntry { at: string; app: string; tool: string; params: unknown; ok: boolean; error?: AgentErrorCode }

export interface AgentRegistryOptions {
  appId: string;
  /** The router's navigation (no page reload). */
  navigate?: (route: string) => void | Promise<void>;
  /** The current route (default: location path + search). */
  currentRoute?: () => string;
  siteMap?: readonly SiteMapEntry[];
  locale?: string;
  confirmPolicy?: AgentConfirmPolicy;
  /** Route of a record (default Desk's `/app/<entity-slug>/<id>`). */
  recordRoute?: (entity: string, id: string) => string;
  /** Route of a new record form (default `/app/<entity-slug>/new`). */
  newRecordRoute?: (entity: string) => string;
  /** Every tool run, params redacted (NFR-SEC-05): send it to the server's audit log. */
  onAudit?: (entry: AgentAuditEntry) => void;
  /** Development: warn in the console when a snapshot passes the token cap and is trimmed. */
  debug?: boolean;
}

/** Tools that always ask first; `delete` can never be turned off (FR-HITL-04). */
export const ALWAYS_CONFIRM = ["save", "submit", "cancel", "delete"] as const;
const EVENT_LIMIT = 20;
const AUDIT_LIMIT = 100;

const slug = (entity: string) => entity.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const fail = (code: AgentErrorCode, message: string): AgentToolResult => ({ ok: false, error: { code, message } });
const done = (data?: unknown): AgentToolResult => ({ ok: true, data });

type Builtin = Omit<AgentToolSpec<Record<string, unknown>>, "handler"> & {
  /** Offered only when this holds (FR-TOOL-02: the model sees what the screen allows). */
  when?: () => boolean;
  run: (p: Record<string, unknown>) => Promise<AgentToolResult> | AgentToolResult;
};

export interface AgentRegistry {
  readonly options: AgentRegistryOptions;
  configure(options: Partial<AgentRegistryOptions>): void;
  setUi(ui: AgentUi | null): void;
  registerForm(adapter: AgentFormAdapter & { guardsLeave?: boolean }): () => void;
  registerList(adapter: AgentListAdapter): () => void;
  registerTabs(adapter: AgentTabsAdapter): () => void;
  registerDialog(adapter: AgentDialogAdapter): () => void;
  registerElement(info: AgentElementInfo): () => void;
  /** A registered button / menu item (`agentAction`): the only things `click_action` may press. */
  registerAction(action: { id: string; label: string; confirm?: boolean; run: () => void }): () => void;
  registerTool(spec: AgentToolSpec<any>): () => void; // eslint-disable-line @typescript-eslint/no-explicit-any
  setContext(key: string, data: unknown): () => void;
  /** Event Log (FR-CTX-07): "route: /x", "changed: ticket.priority", "error: …", "clicked: …", "saved: …". */
  log(event: string): void;
  snapshot(): ContextSnapshotV1;
  /** The snapshot as a diff from the last one `markSent` recorded (FR-CTX-08); the full one the first time. */
  snapshotForMessage(): Record<string, unknown> | null;
  markSent(snapshot: ContextSnapshotV1): void;
  /** The tools offered now: name, description, params, confirm. */
  catalog(): { name: string; description: string; params?: JsonSchema; confirm: boolean }[];
  run(name: string, params?: Record<string, unknown>): Promise<AgentToolResult>;
  /** Stop: close the highlight / tour, refuse a confirmation that is waiting. */
  stop(): void;
  audit(): readonly AgentAuditEntry[];
  subscribe(listener: () => void): () => void;
}

export function createAgentRegistry(initial: AgentRegistryOptions): AgentRegistry {
  const options: AgentRegistryOptions = { ...initial };
  let ui: AgentUi | null = null;
  const forms: (AgentFormAdapter & { guardsLeave?: boolean })[] = [];
  const lists: AgentListAdapter[] = [];
  const tabs: AgentTabsAdapter[] = [];
  const dialogs: AgentDialogAdapter[] = [];
  const elements = new Map<string, AgentElementInfo>();
  const actions = new Map<string, { id: string; label: string; confirm?: boolean; run: () => void }>();
  const tools = new Map<string, AgentToolSpec<any>>(); // eslint-disable-line @typescript-eslint/no-explicit-any
  const contexts = new Map<string, unknown>();
  const events: string[] = [];
  const audits: AgentAuditEntry[] = [];
  const listeners = new Set<() => void>();
  let lastSent: ContextSnapshotV1 | null = null;
  let pendingDefaults: { entity: string; values: Record<string, unknown>; until: number } | null = null;
  let stopped = 0;

  const emit = () => listeners.forEach((l) => { try { l(); } catch { /* a listener's error is its own */ } });
  const add = <T,>(arr: T[], item: T) => { arr.push(item); emit(); return () => { const i = arr.lastIndexOf(item); if (i >= 0) arr.splice(i, 1); emit(); }; };
  const form = () => forms[forms.length - 1] ?? null;
  const route = () => options.currentRoute?.() ?? (typeof location !== "undefined" ? location.pathname + location.search : "/");
  const log = (e: string) => { events.push(trimText(e, 140)); if (events.length > EVENT_LIMIT) events.splice(0, events.length - EVENT_LIMIT); };

  const needsConfirm = (name: string, spec?: { confirm?: boolean }) =>
    !!spec?.confirm || (ALWAYS_CONFIRM as readonly string[]).includes(name) || !!options.confirmPolicy?.always?.includes(name);

  /** Resolve an agent id to a form field (`<formId>.<field>`), so its tab / section can be opened first. */
  const fieldOf = (agentId: string) => {
    for (let i = forms.length - 1; i >= 0; i--) {
      const f = forms[i]!;
      if (agentId.startsWith(`${f.id}.`)) return { form: f, field: agentId.slice(f.id.length + 1) };
    }
    // a bare field name or label of the form on screen (the model often drops the form id)
    const top = forms[forms.length - 1];
    if (top && !elements.has(agentId) && !agentId.includes(".") && fieldByKey(top, agentId)) return { form: top, field: agentId };
    return null;
  };
  const fieldByKey = (f: AgentFormAdapter, key: string) => {
    const st = f.getState();
    const k = key.trim().toLowerCase();
    return st.fields.find((x) => x.name.toLowerCase() === k) ?? st.fields.find((x) => (x.label || "").trim().toLowerCase() === k);
  };

  const locate = async (agentId: string): Promise<HTMLElement | AgentToolResult> => {
    const at = fieldOf(agentId);
    if (at) {
      const df = fieldByKey(at.form, at.field);
      if (!df) return fail("not_found", `No field "${at.field}" on this form.`);
      if (df.visible === false) return fail("not_visible", `"${df.label || df.name}" is hidden on this record now.`);
      at.form.reveal?.(df.name);
      agentId = `${at.form.id}.${df.name}`; // a label or a bare name finds the field's element too
    }
    const el = await waitForAgentElement(agentId, 5000);
    if (!el) return fail(at ? "timeout" : "not_found", `Element "${agentId}" did not appear within 5 seconds.`);
    return el;
  };

  const leaveOk = async (): Promise<boolean> => {
    const f = form();
    if (!f || f.guardsLeave || !f.getState().unsaved) return true;
    return ui ? ui.confirm({ tool: "navigate", title: "Leave without saving?", record: f.getState().record, summary: "This page has unsaved changes." }) : false;
  };
  const go = async (to: string) => {
    if (!options.navigate) return fail("not_supported", "This app gave the assistant no navigation.");
    if (!(await leaveOk())) return fail("user_rejected", "The person chose to stay on the page.");
    await options.navigate(to);
    log(`route: ${to}`);
    return done({ route: to });
  };

  const listFor = (id?: unknown) => (typeof id === "string" ? lists.find((l) => l.id === id) : lists[lists.length - 1]) ?? null;
  const formAction = (action: "save" | "submit" | "cancel" | "delete"): Builtin => ({
    name: action, description: `${action[0]!.toUpperCase()}${action.slice(1)} the open record (the person confirms first).`,
    confirm: true, when: () => !!form()?.runAction,
    run: async () => {
      const f = form();
      if (!f?.runAction) return fail("not_supported", "No record that can do this is open.");
      const r = await f.runAction(action);
      if (r.ok) log(`${action}d: ${f.getState().record ?? f.id}`);
      return r.ok ? done({ record: f.getState().record }) : fail("validation_failed", r.message || `${action} was refused.`);
    },
  });

  const builtins: Builtin[] = [
    { name: "get_page_context", description: "A fresh full snapshot of the page.", run: () => done(registry.snapshot()) },
    {
      name: "get_form_values", description: "Full values of the open form's fields (secrets stay ***).", when: () => !!form(),
      params: { type: "object", properties: { fields: { type: "array", items: { type: "string" } } } },
      run: ({ fields }) => {
        const f = form();
        if (!f) return fail("not_found", "No form is open.");
        const want = Array.isArray(fields) ? new Set((fields as string[]).map((x) => x.toLowerCase())) : null;
        const out: Record<string, unknown> = {};
        for (const x of f.getState().fields) {
          if (x.visible === false || (want && !want.has(x.name.toLowerCase()) && !want.has((x.label || "").toLowerCase()))) continue;
          if (x.rows !== undefined) { out[x.name] = `[${x.rows} rows]`; continue; }
          out[x.name] = isSensitive(x) ? (x.value ? REDACTED : null) : typeof x.value === "string" ? trimText(x.value, 4000) : x.value ?? null;
        }
        return done(out);
      },
    },
    {
      name: "get_field_info", description: "Type, options, description and rules of one field.",
      params: { type: "object", properties: { agentId: { type: "string" } }, required: ["agentId"] },
      run: ({ agentId }) => {
        const at = fieldOf(String(agentId));
        const el = elements.get(String(agentId));
        if (!at) return el ? done(el) : fail("not_found", `Nothing is registered as "${agentId}".`);
        const df = fieldByKey(at.form, at.field);
        if (!df) return fail("not_found", `No field "${at.field}".`);
        const { value, ...rest } = df;
        return done({ ...rest, agentId: `${at.form.id}.${df.name}`, value: displayValue(df) ?? (value == null ? null : undefined) });
      },
    },
    {
      name: "get_table_rows", description: "Rows of a child table (form) or of a list, paged.",
      params: { type: "object", properties: { table: { type: "string" }, from: { type: "integer", minimum: 0 }, to: { type: "integer", minimum: 0 }, fields: { type: "array", items: { type: "string" } } }, required: ["table"] },
      run: ({ table, from, to, fields }) => {
        const a = Number(from ?? 0), b = Math.min(Number(to ?? a + 20), a + 50);
        const name = String(table);
        const at = fieldOf(name) ?? (form() ? { form: form()!, field: name } : null);
        const list = lists.find((l) => l.id === name);
        const rows = list?.getRows?.(a, b, fields as string[] | undefined) ?? at?.form.getRows?.(at.field, a, b, fields as string[] | undefined);
        return rows ? done(redactParams(rows)) : fail("not_found", `No table or list "${name}".`);
      },
    },
    {
      name: "find_page", description: "Search this app's pages and settings by words.",
      when: () => !!options.siteMap?.length,
      params: { type: "object", properties: { query: { type: "string", minLength: 1 } }, required: ["query"] },
      run: ({ query }) => done(findPage(options.siteMap ?? [], String(query))),
    },
    {
      name: "get_element_text", description: "Short visible text of an element on a custom screen.",
      params: { type: "object", properties: { agentId: { type: "string" } }, required: ["agentId"] },
      run: ({ agentId }) => {
        const el = findAgentElement(String(agentId));
        if (!el) return fail("not_found", `No element "${agentId}".`);
        if (el.closest("[data-agent-ignore]")) return fail("permission_denied", "This part of the page is not shared with the assistant.");
        return done(elementText(el));
      },
    },
    {
      name: "navigate", description: "Go to a route of this app (no reload).", when: () => !!options.navigate,
      params: { type: "object", properties: { route: { type: "string", minLength: 1 } }, required: ["route"] },
      run: ({ route: to }) => {
        const r = String(to);
        if (!r.startsWith("/") || r.startsWith("//")) return fail("invalid_params", "route must be a path of this app, starting with /.");
        return go(r);
      },
    },
    {
      name: "open_record", description: "Open a record by its entity and id.", when: () => !!options.navigate,
      params: { type: "object", properties: { entity: { type: "string" }, id: { type: "string" } }, required: ["entity", "id"] },
      run: ({ entity, id }) => go((options.recordRoute ?? ((e, i) => `/app/${slug(e)}/${encodeURIComponent(i)}`))(String(entity), String(id))),
    },
    {
      name: "new_record", description: "Open a new form, with default values.", when: () => !!options.navigate,
      params: { type: "object", properties: { entity: { type: "string" }, defaults: { type: "object" } }, required: ["entity"] },
      run: async ({ entity, defaults }) => {
        const r = await go((options.newRecordRoute ?? ((e) => `/app/${slug(e)}/new`))(String(entity)));
        if (r.ok && defaults && typeof defaults === "object") pendingDefaults = { entity: String(entity), values: defaults as Record<string, unknown>, until: Date.now() + 8000 };
        return r;
      },
    },
    {
      name: "highlight", description: "Scroll to an element and outline it with a message.",
      params: { type: "object", properties: { agentId: { type: "string" }, message: { type: "string" }, placement: { type: "string", enum: ["top", "bottom", "start", "end"] } }, required: ["agentId", "message"] },
      run: async ({ agentId, message, placement }) => {
        const el = await locate(String(agentId));
        if (!(el instanceof HTMLElement)) return el;
        scrollIntoViewSoft(el);
        ui?.highlight(el, trimText(String(message), 300), placement as "top" | undefined);
        return done({ agentId });
      },
    },
    {
      name: "start_tour", description: "Guide the person through elements step by step.",
      params: { type: "object", properties: { steps: { type: "array", items: { type: "object", properties: { agentId: { type: "string" }, message: { type: "string" } }, required: ["agentId", "message"] } } }, required: ["steps"] },
      run: async ({ steps }) => {
        if (!ui) return fail("not_supported", "No guidance UI.");
        const list = (steps as { agentId: string; message: string }[]).slice(0, 12);
        const resolved: { el: HTMLElement; message: string }[] = [];
        for (const s of list) {
          const el = await locate(s.agentId);
          if (!(el instanceof HTMLElement)) return el;
          resolved.push({ el, message: trimText(s.message, 300) });
        }
        return done({ outcome: await ui.tour(resolved) });
      },
    },
    {
      name: "toast", description: "A short message outside the chat.",
      params: { type: "object", properties: { message: { type: "string" }, type: { type: "string", enum: ["info", "success", "warning", "error"] } }, required: ["message"] },
      run: ({ message, type }) => { ui?.toast(trimText(String(message), 200), type as "info" | undefined); return done(); },
    },
    {
      name: "set_values", description: "Fill fields of the open form ({field name or label: value}); the person saves.",
      when: () => !!form()?.setValues,
      params: { type: "object", properties: { values: { type: "object" } }, required: ["values"] },
      summarize: (p) => `Fill ${Object.keys((p.values as object) ?? {}).length} field(s)`,
      run: ({ values }) => {
        const f = form();
        if (!f?.setValues) return fail("not_supported", "No form that can be filled is open.");
        const byName: Record<string, unknown> = {};
        const refused: Record<string, string> = {};
        for (const [k, v] of Object.entries(values as Record<string, unknown>)) {
          const df = fieldByKey(f, k);
          if (!df) refused[k] = "no such field";
          else if (isSensitive(df)) refused[k] = "a secret field: the person types it";
          else if (df.readOnly) refused[k] = "read only";
          else byName[df.name] = v;
        }
        const r = Object.keys(byName).length ? f.setValues(byName) : { applied: [], refused: {} };
        for (const n of r.applied) {
          log(`agent set: ${f.id}.${n}`);
          const el = findAgentElement(`${f.id}.${n}`);
          if (el) flashElement(el);
        }
        const allRefused = { ...refused, ...r.refused };
        if (!r.applied.length && Object.keys(allRefused).length) return fail("validation_failed", `Nothing filled: ${Object.entries(allRefused).map(([k, v]) => `${k} (${v})`).join(", ")}`);
        return done({ applied: r.applied, refused: allRefused });
      },
    },
    {
      name: "add_row", description: "Add a row to a child table of the open form.", when: () => !!form()?.addRow,
      params: { type: "object", properties: { table: { type: "string" }, values: { type: "object" } }, required: ["table"] },
      run: ({ table, values }) => {
        const f = form();
        const df = f && fieldByKey(f, String(table).replace(`${f.id}.`, ""));
        if (!f?.addRow || !df) return fail("not_found", `No table "${table}".`);
        const r = f.addRow(df.name, values as Record<string, unknown> | undefined);
        log(`agent added row: ${f.id}.${df.name}`);
        return done(r ?? {});
      },
    },
    {
      name: "remove_row", description: "Remove a row (name or index) from a child table.", when: () => !!form()?.removeRow,
      params: { type: "object", properties: { table: { type: "string" }, row: {} }, required: ["table", "row"] },
      run: ({ table, row }) => {
        const f = form();
        const df = f && fieldByKey(f, String(table).replace(`${f.id}.`, ""));
        if (!f?.removeRow || !df) return fail("not_found", `No table "${table}".`);
        return f.removeRow(df.name, row as string | number) === false ? fail("not_found", `No row ${row}.`) : done();
      },
    },
    {
      name: "switch_tab", description: "Open a tab of the form or page by its label.",
      when: () => !!form()?.switchTab || tabs.length > 0,
      params: { type: "object", properties: { label: { type: "string" } }, required: ["label"] },
      run: ({ label }) => {
        const l = String(label);
        if (form()?.switchTab?.(l)) return done();
        for (let i = tabs.length - 1; i >= 0; i--) if (tabs[i]!.select(l)) return done();
        return fail("not_found", `No tab "${l}".`);
      },
    },
    {
      name: "scroll_to", description: "Scroll an element into view.",
      params: { type: "object", properties: { agentId: { type: "string" } }, required: ["agentId"] },
      run: async ({ agentId }) => {
        const el = await locate(String(agentId));
        if (!(el instanceof HTMLElement)) return el;
        scrollIntoViewSoft(el);
        return done();
      },
    },
    {
      name: "set_list_filters", description: "Replace a list's filters [{field, operator, value}].", when: () => lists.some((l) => l.setFilters),
      params: { type: "object", properties: { list: { type: "string" }, filters: { type: "array", items: { type: "object", properties: { field: { type: "string" }, operator: { type: "string" } }, required: ["field"] } } }, required: ["filters"] },
      run: ({ list, filters }) => {
        const l = listFor(list);
        if (!l?.setFilters) return fail("not_found", "No list that can be filtered.");
        const r = l.setFilters(filters as { field: string }[]);
        log(`agent filtered: ${l.id}`);
        return r.applied || !r.refused.length ? done(r) : fail("validation_failed", `Unknown fields: ${r.refused.join(", ")}`);
      },
    },
    {
      name: "select_rows", description: "Select rows of a list by id.", when: () => lists.some((l) => l.selectRows),
      params: { type: "object", properties: { list: { type: "string" }, ids: { type: "array", items: { type: "string" } } }, required: ["ids"] },
      run: ({ list, ids }) => {
        const l = listFor(list);
        if (!l?.selectRows) return fail("not_found", "No list with selectable rows.");
        return done({ selected: l.selectRows(ids as string[], true) });
      },
    },
    {
      name: "click_action", description: "Press a registered button or menu item by its id.", when: () => actions.size > 0,
      params: { type: "object", properties: { actionId: { type: "string" } }, required: ["actionId"] },
      run: ({ actionId }) => {
        const a = actions.get(String(actionId));
        if (!a) return fail("not_found", `No registered action "${actionId}". Known: ${[...actions.keys()].slice(0, 20).join(", ")}`);
        a.run();
        log(`agent clicked: ${a.id}`);
        return done();
      },
    },
    formAction("save"), formAction("submit"), formAction("cancel"), formAction("delete"),
  ];
  const builtinByName = new Map(builtins.map((b) => [b.name, b]));

  const registry: AgentRegistry = {
    options,
    configure(o) { Object.assign(options, o); emit(); },
    setUi(next) { ui = next; },
    registerForm(adapter) {
      const off = add(forms, adapter);
      log(`form: ${adapter.getState().entity ?? adapter.id}${adapter.getState().record ? ` ${adapter.getState().record}` : ""}`);
      const p = pendingDefaults;
      if (p && Date.now() < p.until && adapter.getState().isNew && adapter.getState().entity === p.entity && adapter.setValues) {
        pendingDefaults = null;
        queueMicrotask(() => adapter.setValues?.(p.values));
      }
      return off;
    },
    registerList: (a) => add(lists, a),
    registerTabs: (a) => add(tabs, a),
    registerDialog: (a) => add(dialogs, a),
    registerElement(info) { elements.set(info.id, info); emit(); return () => { if (elements.get(info.id) === info) elements.delete(info.id); emit(); }; },
    registerAction(a) { actions.set(a.id, a); return () => { if (actions.get(a.id) === a) actions.delete(a.id); }; },
    registerTool(spec) {
      if (builtinByName.has(spec.name)) throw new Error(`Agent tool "${spec.name}" is built in.`);
      tools.set(spec.name, spec);
      emit();
      return () => { if (tools.get(spec.name) === spec) tools.delete(spec.name); emit(); };
    },
    setContext(key, data) { contexts.set(key, data); return () => { if (contexts.get(key) === data) contexts.delete(key); }; },
    log,
    snapshot() {
      const f = form();
      const fs = f ? f.getState() : null;
      const d = dialogs[dialogs.length - 1]?.getState() ?? null;
      const extra: Record<string, unknown> = {};
      for (const [k, v] of contexts) extra[k] = redactParams(v);
      const title = fs?.title ?? (typeof document !== "undefined" ? document.title : "");
      const snap: ContextSnapshotV1 = {
        v: "context_v1", app: options.appId, route: route(), locale: options.locale,
        page: { kind: f ? "form" : lists.length ? "list" : "page", title: trimText(title || "", 80) },
        form: f && fs ? formSection(f.id, fs) : null,
        lists: lists.map((l) => listSection(l.id, l.getState())),
        dialog: d ? { title: trimText(d.title, 80), kind: d.kind } : null,
        ...(tabs.length ? { tabs: tabs.map((t) => ({ id: t.id, ...t.getState() })) } : {}),
        extra, events: [...events], tools: [...tools.keys()],
      };
      const capped = capSnapshot(snap, TOKEN_CAP);
      if (options.debug && capped.truncated) {
        console.warn(`[agent] snapshot over ${TOKEN_CAP} tokens (${estimateTokens(snap)}): trimmed`);
      }
      return capped;
    },
    snapshotForMessage() { const s = registry.snapshot(); const d = diffSnapshot(lastSent, s); lastSent = s; return d; },
    markSent(s) { lastSent = s; },
    catalog() {
      const out = builtins.filter((b) => !b.when || b.when()).map((b) => ({ name: b.name, description: b.description, params: b.params, confirm: needsConfirm(b.name, b) }));
      for (const t of tools.values()) out.push({ name: t.name, description: t.description, params: t.params, confirm: needsConfirm(t.name, t) });
      return out;
    },
    async run(name, params = {}) {
      const started = stopped;
      const b = builtinByName.get(name);
      const t = b ? null : tools.get(name);
      const spec = b ?? t;
      const finish = (r: AgentToolResult) => {
        const entry: AgentAuditEntry = { at: new Date().toISOString(), app: options.appId, tool: name, params: redactParams(params), ok: r.ok, ...(r.ok ? {} : { error: r.error.code }) };
        audits.push(entry);
        if (audits.length > AUDIT_LIMIT) audits.shift();
        try { options.onAudit?.(entry); } catch { /* the host's logger */ }
        return r;
      };
      if (!spec || (b?.when && !b.when())) return finish(fail("not_found", `Tool "${name}" is not available on this screen.`));
      const problems = validateSchema(spec.params, params);
      if (problems.length) return finish(fail("invalid_params", problems.join("; ")));
      if (needsConfirm(name, spec)) {
        if (!ui) return finish(fail("user_rejected", "No confirmation UI to ask the person."));
        const fsState = form()?.getState();
        const changes: Record<string, string> = {};
        if (name === "set_values") {
          for (const [k, v] of Object.entries((params.values as Record<string, unknown>) ?? {})) {
            const f = form(); const df = f && fieldByKey(f, k);
            changes[df?.label || k] = df ? displayValue({ ...df, value: v }) ?? "—" : String(v);
          }
        } else if (params && Object.keys(params).length) {
          for (const [k, v] of Object.entries(redactParams(params) as Record<string, unknown>)) changes[k] = trimText(typeof v === "string" ? v : JSON.stringify(v), 120);
        }
        const ok = await ui.confirm({
          tool: name, title: spec.summarize?.(params) ?? (t ? t.description : `${name[0]!.toUpperCase()}${name.slice(1)}`),
          record: fsState?.record ?? fsState?.title ?? null, changes: Object.keys(changes).length ? changes : undefined,
        });
        if (!ok || stopped !== started) return finish(fail("user_rejected", "The person did not confirm."));
      }
      try {
        if (b) return finish(await b.run(params));
        const data = await t!.handler(params);
        log(`agent ran: ${name}`);
        return finish(done(data));
      } catch (e) {
        const msg = errorText(e);
        return finish(fail(/permission|not permitted|403/i.test(msg) ? "permission_denied" : "failed", trimText(msg, 300)));
      }
    },
    stop() { stopped++; ui?.clearHighlight(); },
    audit: () => audits,
    subscribe(l) { listeners.add(l); return () => listeners.delete(l); },
  };
  return registry;
}

// ---- the page's active registry (the assistant launcher's bridge and non-React hosts find it here) ----
let active: AgentRegistry | null = null;
declare global { interface Window { __sf_agent?: AgentRegistry } }
export function setActiveAgent(r: AgentRegistry | null): void {
  active = r;
  if (typeof window !== "undefined") { if (r) window.__sf_agent = r; else delete window.__sf_agent; }
}
export function getActiveAgent(): AgentRegistry | null {
  return active ?? (typeof window !== "undefined" ? window.__sf_agent ?? null : null);
}
