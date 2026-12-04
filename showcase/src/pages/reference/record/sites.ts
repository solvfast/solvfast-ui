/**
 * Record Page (`#ref-record`): the simulated backends behind the two variants, built from the page's controls. Pure —
 * call inside `React.useMemo` with every input in the dependencies. Nothing here hides a control: the profile becomes
 * the simulated server's session and DocPerm rows (as the Permissions Playground does), the data state becomes
 * transport behaviour (latency, failing reads, emptied tables — the `frappe-list-view` scenario mechanism through the
 * canonical kit's `dataStateOptions`), and the scenarios (record, lifecycle state, SLA clock, Frappe Workflow) are data
 * on the simulated server.
 */
import { createFrappeClient, type FrappeDoc } from "@ui/frappe";
import { QueryClient } from "@tanstack/react-query";
import type { FixtureStore, FixtureTransport } from "../../../../../src/frappe/testing";
import { RECORD_PAGE_METHOD } from "../../../../../src/sayr";
import { createReferenceSite, SR, type RefSite } from "../../../../../playground/src/demo/reference-site";
import { createSayrSite, REPAIR, type SayrSite, type SlaScenario } from "../../../../../playground/src/demo/sayr-site";
import { PLAYGROUND_PERMS, PLAYGROUND_SR, PLAYGROUND_USERS, PLAYGROUND_WORKFLOW, PROFILES, type ProfileId } from "../../../../../playground/src/demo/permission-profiles";
import { dataStateOptions, type DataState } from "../../../demos/canonical";

export { SR, REPAIR };

export type RecordVariant = "frappe" | "sayr";
export const VARIANTS: RecordVariant[] = ["frappe", "sayr"];
/** The variant is stored, so the Tablet / Phone links (an iframe of this page) open the same variant. */
export const VARIANT_STORAGE_KEY = "sfui-showcase-record-variant";
export type { SlaScenario };

/** The Frappe variant's records: one per docstatus (the reference site's SR-0001 draft, SR-0002 submitted, SR-0003 cancelled). */
export type FrappeRecordName = "SR-0001" | "SR-0002" | "SR-0003";
/** The Sayr demo lifecycle's states (sayr-site.ts): Triage and In Progress carry a playbook; Resolved is closed. */
export type SayrStateKey = "New" | "Triage" | "In Progress" | "Waiting on Customer" | "Resolved";
export const SAYR_STATES: SayrStateKey[] = ["New", "Triage", "In Progress", "Waiting on Customer", "Resolved"];
/** The error the Error state answers: a server failure (500) or a refusal (403). */
export type ErrorKind = 403 | 500;

/** The related records a record page draws (timeline, sidebar, rail): what the Empty state removes. */
const ACTIVITY_DOCTYPES = ["Comment", "Communication", "File", "ToDo", "Version"] as const;
const ACTIVITY_FIELDS = ["_assign", "_user_tags", "_liked_by", "_comments", "_seen"] as const;

/**
 * "Empty" on a record page: the record exists but nothing is attached to it — no comments, e-mails, attachments,
 * assignments / tasks, versions, tags, likes or views. The simulated server's tables are cleared, so the real
 * components show their own empty states ("No activity yet", "No tasks" …). Returns the store.
 */
export function emptyRecordActivity(store: FixtureStore, doctype: string, name: string): FixtureStore {
  for (const dt of ACTIVITY_DOCTYPES) store.docs.get(dt)?.clear();
  store.comments.clear();
  store.todos.clear();
  const doc = store.docs.get(doctype)?.get(name);
  if (doc) for (const f of ACTIVITY_FIELDS) delete (doc as Record<string, unknown>)[f];
  return store;
}

export interface FrappeSiteInput {
  profile: ProfileId;
  state: DataState;
  errorKind?: ErrorKind;
  /** The optional Frappe Workflow (Service Request Approval, playground roles). */
  workflow?: boolean;
  record?: FrappeRecordName;
}

/** The Frappe variant's reference site: the profile's session and DocPerms, the data state's transport, the workflow. */
export function frappeRecordSite({ profile, state, errorKind = 500, workflow = false, record = "SR-0001" }: FrappeSiteInput): RefSite {
  const p = PROFILES[profile];
  const o = dataStateOptions(state, { scope: "doc", errorStatus: errorKind });
  const site = createReferenceSite({
    permissions: p.permissions, srMeta: PLAYGROUND_SR, extraUsers: PLAYGROUND_USERS, workflow, workflowInfo: PLAYGROUND_WORKFLOW,
    ...o, handlers: { ...o.handlers },
  });
  if (state === "empty") emptyRecordActivity(site.transport.store, SR, record);
  return site;
}

/**
 * The activity a fresh record shows (two comments, one with an @mention; an assignment; an edit → a Version row; a
 * like), sent to the simulated server AS the profile's user, one request at a time: a request the server refuses for
 * this user (e.g. the read-only profile's save) is skipped, the rest still land. Same content as the reference site's
 * `seedActivity`, which stops at the first refusal.
 */
export async function seedRecordActivity(site: RefSite, name: string): Promise<void> {
  const t = site.transport;
  const step = (p: () => Promise<unknown>) => p().catch(() => undefined);
  // a comment belongs to its author (comment_email), not to the viewer who opened the demo: the simulator stamps the
  // session user as owner, so the stored row's owner is set to its author — otherwise every profile would "own" (and may
  // edit / delete) the seeded comments
  const comment = (content: string, email: string, by: string) => step(async () => {
    const r = (await t("frappe.desk.form.utils.add_comment", { reference_doctype: SR, reference_name: name, content, comment_email: email, comment_by: by })) as { message?: { name?: string } };
    const row = r.message?.name ? t.store.comments.get(r.message.name) : undefined;
    if (row) row.owner = email;
  });
  await comment("<p>Customer confirmed access to the plant room from 09:00. — يرجى التأكيد قبل الخميس</p>", "sara@example.com", "Sara Q");
  await step(() => t("frappe.desk.form.assign_to.add", { doctype: SR, name, assign_to: JSON.stringify(["khaled@example.com"]), description: "Bring the spare compressor relay" }));
  await step(async () => {
    const cur = (await t("frappe.desk.form.load.getdoc", { doctype: SR, name })).docs![0] as FrappeDoc;
    if (Number(cur.docstatus ?? 0) !== 0) return;
    await t("frappe.desk.form.save.savedocs", { doc: JSON.stringify({ ...cur, status: "In Progress", estimated_hours: Number(cur.estimated_hours ?? 0) + 1 }), action: "Save" });
  });
  await comment("<p>Parts ordered; <span class=\"mention\" data-id=\"omar@example.com\" data-value=\"Omar Q\">@Omar Q</span> please collect them tomorrow.</p>", "Administrator", "Administrator");
  await step(() => t("frappe.desk.like.toggle_like", { doctype: SR, name, add: "Yes" }));
}

/**
 * The data state over a site that has no `latency` / `handlers` options (the Sayr site): the same transport behaviour
 * as `dataStateOptions` — every call waits the Loading latency, or the failing handlers answer the reads in the Error
 * state — then the call goes to the simulated server. `.store`, `.files` and `.permissions` are kept, so the request log,
 * the rights and the simulated sidebar keep working.
 */
export function withDataState(base: FixtureTransport, state: DataState, errorKind: ErrorKind = 500, extraFailing: string[] = []): FixtureTransport {
  const o = dataStateOptions(state, { scope: "doc", errorStatus: errorKind });
  if (!o.latency && !o.handlers) return base;
  const failing = o.handlers ? { ...o.handlers, ...Object.fromEntries(extraFailing.map((m) => [m, Object.values(o.handlers!)[0]])) } : {};
  const wrapped = (async (method: string, args: Record<string, unknown>) => {
    if (o.latency) {
      base.store.calls.push({ method, args });
      await new Promise((r) => setTimeout(r, o.latency));
    }
    const fail = failing[method];
    if (fail) {
      base.store.calls.push({ method, args });
      return fail(args, base.store);
    }
    return base(method, args);
  }) as FixtureTransport;
  return Object.assign(wrapped, { store: base.store, files: base.files, permissions: base.permissions });
}

export interface SayrSiteInput {
  profile: ProfileId;
  state: DataState;
  errorKind?: ErrorKind;
  sla: SlaScenario;
  lifecycle: SayrStateKey;
}

/** The Sayr variant's site: the FAKE Sayr engine with the profile's session, DocPerms, can_act and can_tick (as the
 *  Permissions Playground's Sayr part), RT-0001 in the chosen lifecycle state, the chosen SLA clock, and the data state. */
export function sayrRecordSite({ profile, state, errorKind = 500, sla, lifecycle }: SayrSiteInput): SayrSite {
  const p = PROFILES[profile];
  const site = createSayrSite({ sla, permissions: p.permissions, perms: PLAYGROUND_PERMS, canAct: p.sayr.canAct, canTick: p.sayr.canTick, extraUsers: PLAYGROUND_USERS });
  const doc = site.transport.store.docs.get(REPAIR)?.get("RT-0001");
  if (doc) doc.workflow_state = lifecycle;
  if (state === "empty") emptyRecordActivity(site.transport.store, REPAIR, "RT-0001");
  if (state === "normal" || state === "empty") return site;
  const transport = withDataState(site.transport, state, errorKind, [RECORD_PAGE_METHOD]);
  return { transport, client: createFrappeClient({ transport, files: transport.files }), qc: new QueryClient({ defaultOptions: { queries: { retry: false } } }) };
}
