/**
 * 0.12.0-record.3 — a SIMULATED, doctype-agnostic Sayr engine for `createFixtureTransport`: the methods the Sayr record
 * page reads (`record_page`, `execute_transition`, `open_checklist`, `tick_step`, `type_preview`), answered from a
 * CONFIG the app gives per DocType — its lifecycle (states with a phase, transitions, a playbook per state) and its SLA
 * policy (targets; the clock computed from the record's creation and the transport's clock, paused on hold, fulfilled
 * when closed). Tasks are the record's ToDos (Frappe's own ToDo, the simulator's store).
 *
 *   const transport = createFixtureTransport(backend, { handlers: sayrHandlers({ doctypes: { "Support Case": {
 *     lifecycle: { states: [...], transitions: [...], playbooks: { triage: { title: "Triage", steps: ["Check the asset"] } } },
 *     sla: { policyName: "Gold", targets: { first_response: 2 * 3600, resolution: 8 * 3600 } },
 *   } } }) });
 *
 * SIMULATED: it is NOT Sayr's engine, its rules or its data model — only the response shapes the DS reads
 * (src/sayr/recordPage.ts). Rights: reads need `read` on the record, a transition / a tick `write` (with
 * `options.permissions`); `canAct` / `canTick` narrow them further (a demo of a server that lists fewer actions).
 */
import { toFrappeError, type FrappeResponse } from "../client";
import type { FrappeDoc } from "../contract";
import type { FixtureContext, FixtureHandler, FixtureStore } from "./fixtureTransport";
import {
  OPEN_CHECKLIST_METHOD, RECORD_PAGE_METHOD, TICK_STEP_METHOD, TRANSITION_METHOD, TYPE_PREVIEW_METHOD,
  type ChecklistData, type RecordPageData, type SlaTargetClock, type TypePreviewData,
} from "../record/lifecycleCards/recordPage";

export type SimSayrPhase = "open" | "on_hold" | "closed";

export interface SimSayrState { key: string; en: string; ar?: string | null; phase: SimSayrPhase; color?: string | null }
export interface SimSayrTransition {
  key: string; from: string; to: string; en: string; ar?: string | null;
  /** 0.12.0-record.5: the move asks first (`requires_confirmation`; a string / `{ en, ar }`: the question). */
  confirm?: boolean | string | { en?: string; ar?: string };
  /** 0.12.0-record.5: fields that must be set before the move (listed as `required_fields` while empty; the move is
   *  refused (417) while one is empty). A string is the fieldname (its label: the name humanised). */
  requiredFields?: (string | { field: string; label?: string })[];
  /** 0.12.0-record.5: the move's condition on the record: not met → left out of `record_page` (as Sayr), or listed as
   *  `blocked` with `listBlocked`; `execute_transition` refuses it (417). */
  condition?: (doc: FrappeDoc) => boolean;
  /** The condition's text (`condition`, shown as the reason a blocked action is disabled). */
  conditionText?: string;
}
export interface SimSayrPlaybook { title: string; steps: (string | { title: string; instruction?: string })[] }

export interface SimSayrLifecycle {
  /** The lifecycle's id and title (default `LC-<doctype>` / the DocType). */
  name?: string;
  title?: string;
  /** The document field that holds the state's English name (default `workflow_state`). */
  stateField?: string;
  states: SimSayrState[];
  /** The first state's key (default the first state). */
  initial?: string;
  transitions: SimSayrTransition[];
  /** A checklist per state key (the Playbook card). */
  playbooks?: Record<string, SimSayrPlaybook>;
}

export type SimSlaClock = NonNullable<Extract<RecordPageData["sla"], { deployed: true }>["clock"]>;

export interface SimSayrSla {
  policy?: string;
  policyName: string;
  /** The policy's level key — any key, not only Service / Customer / Corporate. */
  level?: string | null;
  /** 0.12.0-record.4: the level's display name, sent as `level_label` (a custom level's label; the page translates it
   *  through the site's translations). Without it the page shows the package's words for the built-in levels, else the
   *  key humanised. */
  levelLabel?: string | null;
  calendar?: string | null;
  /** The document field with the priority (default `priority`). */
  priorityField?: string;
  /** Target times in seconds. */
  targets: { first_response: number; resolution: number };
  /** The clock: computed by default (due = creation + target; on hold → Paused, closed → Fulfilled; at risk from 80 % of
   *  the target used); a function replaces it (a fixed demo scenario). */
  clock?: (doc: FrappeDoc, now: Date) => SimSlaClock | null;
}

export interface SimSayrDocType { lifecycle?: SimSayrLifecycle; sla?: SimSayrSla }

export interface SimSayrConfig {
  /** The DocTypes under Sayr, by name. A DocType not listed answers "no lifecycle deployed". */
  doctypes: Record<string, SimSayrDocType>;
  /** What the engine lets the session do: every valid transition (true, default), only the first ("limited"), none. */
  canAct?: boolean | "limited";
  /** The checklist's `can_tick` (default true); `tick_step` refuses (403) when false. */
  canTick?: boolean;
  /** The assignment card's note (record_page `assignment.todo_description`). */
  assignmentNote?: string | null;
  /** 0.12.0-record.5: list a transition whose condition is not met as `blocked` (Sayr's `available_actions`) instead of
   *  leaving it out (Sayr's `record_page`). */
  listBlocked?: boolean;
}

const refuse = (message: string) => toFrappeError(403, { exc_type: "PermissionError", _server_messages: JSON.stringify([JSON.stringify({ message, indicator: "red", title: "Not Permitted" })]) });
const invalid = (message: string) => toFrappeError(417, { exc_type: "ValidationError", _server_messages: JSON.stringify([JSON.stringify({ message })]) });
const p2 = (n: number) => String(n).padStart(2, "0");
/** A Frappe timestamp ("YYYY-MM-DD HH:mm:ss.000000") in the browser's zone (the simulator's system zone). */
const stampOf = (ms: number) => { const d = new Date(ms); return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${p2(d.getHours())}:${p2(d.getMinutes())}:${p2(d.getSeconds())}.000000`; };
const parseStamp = (v: unknown) => { const m = /^(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d):?(\d\d)?/.exec(String(v ?? "")); return m ? new Date(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +(m[6] ?? 0)).getTime() : NaN; };

/** The default SLA clock: from the record's creation and the transport's clock. */
export function computeSlaClock(doc: FrappeDoc, now: Date, sla: SimSayrSla, phase: SimSayrPhase | null): SimSlaClock | null {
  const created = parseStamp(doc.creation);
  if (Number.isNaN(created)) return null;
  const at = now.getTime();
  const target = (seconds: number): SlaTargetClock => {
    const due = created + seconds * 1000;
    const used = Math.round(((at - created) / (seconds * 1000)) * 100);
    const met = phase === "closed" ? stampOf(Math.min(at, due)) : null;
    return { due: stampOf(due), met_on: met, breached: !met && at > due, at_risk: !met && at <= due && used >= 80, used_percent: Math.max(0, used) };
  };
  const status = phase === "closed" ? "Fulfilled" : phase === "on_hold" ? "Paused" : "Running";
  return { status, first_response: target(sla.targets.first_response), resolution: target(sla.targets.resolution) };
}

const humanise = (f: string) => f.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
const emptyValue = (v: unknown) => v == null || v === "" || (Array.isArray(v) && !v.length);
function missingFields(t: SimSayrTransition, doc: FrappeDoc) {
  return (t.requiredFields ?? []).map((f) => (typeof f === "string" ? { field: f, label: humanise(f) } : { field: f.field, label: f.label ?? humanise(f.field) }))
    .filter((f) => emptyValue(doc[f.field]));
}

/** The SIMULATED Sayr methods for `createFixtureTransport(backend, { handlers })` (see the module comment). */
export function sayrHandlers(config: SimSayrConfig): Record<string, FixtureHandler> {
  const canAct = config.canAct ?? true;
  const canTick = config.canTick ?? true;
  const checklists = new Map<string, ChecklistData>();
  const lcOf = (doctype: unknown) => config.doctypes[String(doctype)]?.lifecycle;
  const docOf = (store: FixtureStore, dt: unknown, name: unknown) => store.docs.get(String(dt))?.get(String(name));
  const stateKey = (lc: SimSayrLifecycle, doc: FrappeDoc | undefined) => {
    const v = doc?.[lc.stateField ?? "workflow_state"];
    return lc.states.find((s) => s.en === v || s.key === v)?.key ?? lc.initial ?? lc.states[0]?.key ?? "";
  };
  const allowed = (lc: SimSayrLifecycle, cur: string) => {
    const all = lc.transitions.filter((t) => t.from === cur);
    return canAct === true ? all : canAct === "limited" ? all.slice(0, 1) : [];
  };
  const fullName = (store: FixtureStore, user: unknown) => {
    const u = store.docs.get("User")?.get(String(user ?? ""));
    return (u?.full_name as string | undefined) ?? null;
  };
  const graph = (lc: SimSayrLifecycle) => ({
    states: lc.states.map((s) => ({ state_key: s.key, name_en: s.en, name_ar: s.ar ?? null, phase: s.phase })),
    initial_state: lc.initial ?? lc.states[0]?.key ?? null,
    transitions: lc.transitions.map((t) => ({ transition_key: t.key, from_state: t.from, to_state: t.to, action_en: t.en, action_ar: t.ar ?? null })),
  });
  // 0.12.0-record.4: Sayr lists only what the session may do — a transition / a tick needs `write` on the record (what
  // execute_transition / tick_step check), so without it record_page lists no action and the checklist says can_tick 0
  const mayWrite = (ctx: FixtureContext | undefined, dt: unknown, doc: FrappeDoc) => !ctx?.permissions || ctx.permissions.hasPermission(String(dt), "write", doc);
  const read = (store: FixtureStore, ctx: FixtureContext | undefined, dt: unknown, name: unknown) => {
    const doc = docOf(store, dt, name);
    if (!doc) throw toFrappeError(404, { exc_type: "DoesNotExistError", _server_messages: JSON.stringify([JSON.stringify({ message: `${String(dt)} ${String(name)} not found` })]) });
    ctx?.assertDoc(doc, "read");
    return doc;
  };

  return {
    [RECORD_PAGE_METHOD]: (a, store, ctx): FrappeResponse => {
      const doc = read(store, ctx, a.doctype, a.name);
      const cfg = config.doctypes[String(a.doctype)];
      const lc = cfg?.lifecycle;
      const cur = lc ? stateKey(lc, doc) : "";
      const state = lc?.states.find((s) => s.key === cur);
      const now = ctx?.now() ?? new Date();
      const sla = cfg?.sla;
      const todos = [...(store.docs.get("ToDo")?.values() ?? [])].filter((t) => t.reference_type === a.doctype && t.reference_name === a.name && t.status !== "Cancelled");
      const data: RecordPageData = {
        header: {
          owner: String(doc.owner ?? ""), owner_name: fullName(store, doc.owner), creation: String(doc.creation ?? ""),
          modified_by: String(doc.modified_by ?? doc.owner ?? ""), modified_by_name: fullName(store, doc.modified_by ?? doc.owner), modified: String(doc.modified ?? ""),
        },
        lifecycle_deployed: !!lc,
        lifecycle: lc && state ? {
          lifecycle: lc.name ?? `LC-${String(a.doctype)}`, title: lc.title ?? String(a.doctype), status: state.key, phase: state.phase,
          status_label_en: state.en, status_label_ar: state.ar ?? null,
          playbook: lc.playbooks?.[cur] ? `PB-${cur}` : null,
          states: lc.states.map((s) => ({ state_key: s.key, name_en: s.en, name_ar: s.ar ?? null, phase: s.phase, color: s.color ?? null, is_current: s.key === cur })),
          actions: (mayWrite(ctx, a.doctype, doc) ? allowed(lc, cur) : []).filter((t) => config.listBlocked || !t.condition || t.condition(doc)).map((t) => ({
            transition_key: t.key, action_en: t.en, action_ar: t.ar ?? null, to_state: t.to, to_phase: lc.states.find((s) => s.key === t.to)?.phase ?? null,
            ...(t.condition ? { has_condition: true, condition: t.conditionText ?? null, blocked: !t.condition(doc) } : {}),
            ...(t.confirm ? { requires_confirmation: true, confirmation_en: typeof t.confirm === "string" ? t.confirm : typeof t.confirm === "object" ? t.confirm.en ?? null : null, confirmation_ar: typeof t.confirm === "object" ? t.confirm.ar ?? null : null } : {}),
            ...(t.requiredFields?.length ? { required_fields: missingFields(t, doc) } : {}),
          })),
          initial_state: graph(lc).initial_state, transitions: graph(lc).transitions,
        } : null,
        sla: sla ? {
          deployed: true, policy: sla.policy ?? `SLA-${String(a.doctype)}`, policy_name: sla.policyName, level: sla.level ?? null,
          ...(sla.levelLabel ? { level_label: sla.levelLabel } : {}), calendar_name: sla.calendar ?? null,
          priority: (doc[sla.priorityField ?? "priority"] as string | undefined) ?? null, targets: sla.targets,
          clock: sla.clock ? sla.clock(doc, now) : computeSlaClock(doc, now, sla, state?.phase ?? null),
        } : { deployed: false },
        assignment: { todo_description: config.assignmentNote ?? null },
        tasks: todos.map((t) => ({
          name: String(t.name), allocated_to: String(t.allocated_to ?? ""), allocated_to_name: fullName(store, t.allocated_to), status: String(t.status ?? "Open"),
          priority: (t.priority as string | undefined) ?? null, date: (t.date as string | undefined) ?? null, description: String(t.description ?? "").replace(/<[^>]+>/g, ""),
        })),
      };
      return { message: data };
    },
    [TRANSITION_METHOD]: (a, store, ctx) => {
      const doc = read(store, ctx, a.doctype, a.name);
      ctx?.assertDoc(doc, "write");
      const lc = lcOf(a.doctype);
      if (!lc) throw invalid("This record has no lifecycle.");
      const cur = stateKey(lc, doc);
      const t = lc.transitions.find((x) => x.key === a.transition_key && x.from === cur);
      if (!t) throw invalid("This action is not available from the current status.");
      if (!allowed(lc, cur).some((x) => x.key === t.key)) throw refuse("You are not permitted to perform this action.");
      // 0.12.0-record.5: the contract's server side — a condition not met, a required field empty: refused, nothing moves
      if (t.condition && !t.condition(doc)) throw invalid(`The record does not meet the condition of "${t.en}"${t.conditionText ? `: ${t.conditionText}` : ""}.`);
      const missing = missingFields(t, doc);
      if (missing.length) throw invalid(`${missing.map((f) => f.label).join(", ")} must be set first.`);
      const field = lc.stateField ?? "workflow_state";
      const prev = doc[field];
      const next = lc.states.find((s) => s.key === t.to)!;
      doc[field] = next.en;
      doc.modified = ctx?.stamp() ?? stampOf(Date.now());
      doc.modified_by = ctx?.user ?? doc.modified_by;
      const versions = store.docs.get("Version") ?? store.docs.set("Version", new Map()).get("Version")!;
      const vn = `V-SAYR-${versions.size + 1}`;
      versions.set(vn, { doctype: "Version", name: vn, ref_doctype: a.doctype, docname: a.name, owner: ctx?.user ?? "Administrator", creation: doc.modified, modified: doc.modified, data: JSON.stringify({ changed: [[field, prev, next.en]], added: [], removed: [], row_changed: [] }) } as FrappeDoc);
      return { message: { ok: true, state: next.en } };
    },
    [OPEN_CHECKLIST_METHOD]: (a, store, ctx) => {
      const doc = read(store, ctx, a.doctype, a.name);
      const lc = lcOf(a.doctype);
      if (!lc) return { message: null };
      const cur = stateKey(lc, doc);
      const pb = lc.playbooks?.[cur];
      if (!pb) return { message: null };
      const key = `${String(a.doctype)}:${String(a.name)}:${cur}`;
      if (!checklists.has(key)) {
        checklists.set(key, {
          name: `CL-${key}`, playbook_title: pb.title, checks_done: 0, checks_total: pb.steps.length, can_tick: canTick,
          steps: pb.steps.map((st, i) => ({ name: `${key}-${i}`, step_title: typeof st === "string" ? st : st.title, instruction: typeof st === "string" ? null : st.instruction ?? null, done_check: true, done: false, done_by: null })),
        });
      }
      return { message: { ...checklists.get(key)!, can_tick: canTick && mayWrite(ctx, a.doctype, doc) } };
    },
    [TICK_STEP_METHOD]: (a, store, ctx) => {
      const cl = [...checklists.entries()].find(([, c]) => c.name === a.checklist);
      if (!cl) throw invalid("Checklist not found.");
      const [key, list] = cl;
      const [dt, name] = key.split(":");
      const doc = docOf(store, dt, name);
      if (doc) ctx?.assertDoc(doc, "write");
      if (!canTick) throw refuse("You are not permitted to tick this playbook's steps.");
      const st = list.steps.find((s) => s.name === a.step);
      if (!st) throw invalid("Step not found.");
      st.done = !!Number(a.done);
      st.done_by = st.done ? (ctx?.user ?? "Administrator") : null;
      list.checks_done = list.steps.filter((s) => s.done).length;
      return { message: { ...list, can_tick: canTick && (!doc || mayWrite(ctx, dt, doc)) } };
    },
    [TYPE_PREVIEW_METHOD]: (a) => {
      const cfg = config.doctypes[String(a.doctype)];
      const lc = cfg?.lifecycle;
      const first = lc ? lc.states.find((s) => s.key === (lc.initial ?? lc.states[0]?.key)) : undefined;
      const data: TypePreviewData = {
        lifecycle: lc ? {
          lifecycle: lc.name ?? `LC-${String(a.doctype)}`, title: lc.title ?? String(a.doctype), states_count: lc.states.length,
          initial: first ? { state_key: first.key, name_en: first.en, name_ar: first.ar ?? null, phase: first.phase } : null, ...graph(lc),
        } : null,
        sla: cfg?.sla ? { deployed: true, policy: cfg.sla.policy ?? `SLA-${String(a.doctype)}`, policy_name: cfg.sla.policyName, level: cfg.sla.level ?? null, ...(cfg.sla.levelLabel ? { level_label: cfg.sla.levelLabel } : {}), calendar_name: cfg.sla.calendar ?? null,
          targets: (["urgent", "high", "medium", "low"] as const).map((p) => ({ priority: p, first_response: cfg.sla!.targets.first_response, resolution: cfg.sla!.targets.resolution })) } : { deployed: false },
        assignment: [],
      };
      return { message: data };
    },
  };
}
