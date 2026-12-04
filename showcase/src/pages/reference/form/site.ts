/**
 * The canonical Form View's SIMULATED site (`#ref-form`): the reference site's Service Request with the Permissions
 * Playground's DocPerm rows (`PLAYGROUND_SR`), plus one more tab, "More types", that carries the field types the four
 * original tabs do not (Password, Read Only, Text, HTML Editor, Long Int, Button, Image, Page Break, Fold). Every page
 * control reaches the components through this site only:
 *  - profile → `permissions` (server-side session × DocPerm rows), `extraUsers`, the playground workflow;
 *  - data state → `siteForDataState(…, { scope: "doc" })`: a one-hour latency, a failing `getdoc` (403 / 500) or an
 *    emptied Service Request table;
 *  - save answer → a failing `savedocs` (417 TimestampMismatchError) merged with the data-state handlers;
 *  - record state → which document the store holds (the Amended copy SR-0003-1 is stored only when it is picked, so
 *    the Cancelled SR-0003 still offers Amend otherwise).
 * Showcase only. Nothing here is evidence of a real Frappe site.
 */
import type { DocPerm, DocTypeMeta, FrappeDoc, FrappeDocField } from "@ui/frappe";
import type { FixtureHandler } from "../../../../../src/frappe/testing";
import { createReferenceSite, SR, type RefSite } from "../../../../../playground/src/demo/reference-site";
import { fail } from "../../../../../playground/src/demo/sim-site";
import { PLAYGROUND_SR, PLAYGROUND_USERS, PLAYGROUND_WORKFLOW, type PlaygroundProfile, type ProfileId } from "../../../../../playground/src/demo/permission-profiles";
import { siteForDataState, type DataState } from "../../../demos/canonical";

/** The record states of the picker (radio values). */
export type RecordKey = "new" | "draft" | "submitted" | "cancelled" | "amended" | "workflow";
export const RECORDS: Record<RecordKey, { name?: string; workflow?: boolean }> = {
  new: {}, draft: { name: "SR-0001" }, submitted: { name: "SR-0002" }, cancelled: { name: "SR-0003" }, amended: { name: "SR-0003-1" }, workflow: { name: "SR-0004", workflow: true },
};

/** The field types `#ref-form` lacked at the baseline (ARCH-FV §6.1), on their own tab after the four original ones. */
export const MORE_TYPE_FIELDS: FrappeDocField[] = [
  { fieldname: "more_tab", fieldtype: "Tab Break", label: "More types" },
  { fieldname: "more_section", fieldtype: "Section Break", label: "Text, secrets and numbers", description: "Password, Text, Long Int, Read Only (fetch_from) and HTML Editor." },
  { fieldname: "access_code", fieldtype: "Password", label: "Gate access code", description: "Password: Show / Hide with fieldTypeParity." },
  { fieldname: "summary", fieldtype: "Text", label: "Summary for the customer" },
  { fieldname: "meter_reading", fieldtype: "Long Int", label: "Meter reading" },
  { fieldname: "column_break_more", fieldtype: "Column Break" },
  { fieldname: "customer_company", fieldtype: "Read Only", label: "Customer company", fetch_from: "customer.company_name", description: "Read Only + fetch_from customer.company_name" },
  { fieldname: "report_html", fieldtype: "HTML Editor", label: "Report template (HTML)", description: "HTML Editor: Edit / Preview and Copy with fieldTypeParity." },
  { fieldname: "display_section", fieldtype: "Section Break", label: "Display fields" },
  { fieldname: "run_diagnostics", fieldtype: "Button", label: "Run diagnostics", description: "Button: runs the form event of the same name (events)." },
  { fieldname: "column_break_disp", fieldtype: "Column Break" },
  { fieldname: "diagram", fieldtype: "Image", label: "Site diagram", options: "diagram_url" },
  { fieldname: "diagram_url", fieldtype: "Small Text", label: "Diagram URL", hidden: 1 },
  { fieldname: "print_page_2", fieldtype: "Page Break", label: "Print page 2", description: "Page Break: a new section on screen, a new page in print." },
  { fieldname: "handover_note", fieldtype: "Small Text", label: "Handover note" },
  { fieldname: "more_fold", fieldtype: "Fold", label: "More details", description: "Fold: shown as a section (Desk's “Show more details” fold is a known gap, FT-41)." },
  { fieldname: "archive_ref", fieldtype: "Data", label: "Archive reference" },
];

/** Service Request for the canonical Form View: the playground's DocPerm rows and permlevels + the "More types" tab. */
export const FORM_SR: DocTypeMeta = { ...PLAYGROUND_SR, fields: [...(PLAYGROUND_SR.fields ?? []), ...MORE_TYPE_FIELDS] };

/** A small inline SVG (no network) for the Image field. */
export const DIAGRAM_URL = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="120" viewBox="0 0 240 120"><rect width="240" height="120" rx="12" fill="#eef2ff"/><rect x="20" y="24" width="80" height="72" rx="6" fill="#c7d2fe"/><rect x="120" y="24" width="100" height="32" rx="6" fill="#a5b4fc"/><rect x="120" y="64" width="100" height="32" rx="6" fill="#818cf8"/><text x="60" y="66" font-family="sans-serif" font-size="12" text-anchor="middle" fill="#1e1b4b">Plant room</text></svg>',
)}`;

export const SAVE_CONFLICT = fail(417, "TimestampMismatchError", "Error: Document has been modified after you have opened it. Please refresh to get the latest document.");

export interface FormSiteOptions {
  profile: PlaygroundProfile;
  state: DataState;
  /** The error the "error" data state answers for the document read. */
  errorStatus: 403 | 500;
  /** savedocs answers 417 TimestampMismatchError. */
  saveConflict: boolean;
  record: RecordKey;
}

/** Values of the "More types" fields, stored on every request (as a server would return them). */
function seedMoreTypes(site: RefSite) {
  const table = site.transport.store.docs.get(SR);
  const contacts = site.transport.store.docs.get("Contact");
  if (!table) return;
  let i = 0;
  for (const raw of table.values()) {
    const d = raw as FrappeDoc;
    const contact = contacts?.get(String(d.customer)) as FrappeDoc | undefined;
    Object.assign(d, {
      access_code: "*****", summary: `Visit ${i + 1}: ${String(d.subject)}.\nThe engineer reports on site.`, meter_reading: 9_007_199_254 + i * 1_000,
      customer_company: contact?.company_name ?? null, report_html: "<h3>Service report</h3>\n<p>Dear {{ customer_name }}, …</p>",
      diagram_url: DIAGRAM_URL, handover_note: i === 0 ? "Keys returned to reception." : null, archive_ref: `ARC-${2026}-${String(i + 1).padStart(3, "0")}`,
    });
    i += 1;
  }
}

/** Every role of the Playground profiles. */
const PLAYGROUND_ROLES = ["Support Manager", "Support Viewer", "Support Agent", "Support Editor", "Support Lead", "Support Owner"];
/**
 * The link targets Contact (Customer, Reference) and User (Engineer, Watchers) readable by every Playground role. The
 * stock Contact meta lets "All" read and create only its OWN contacts (if_owner), the simulated User meta lets a
 * non-manager find only himself, and the reference site was only browsed as the Administrator before: under a profile
 * the Customer / Engineer / Watchers searches and Advanced Search would find nobody else. Creating stays the stock "All"
 * row (Quick Entry works for every user, as in Frappe). Applied to this site's own (cloned) meta only.
 */
function grantLinkTargets(site: RefSite) {
  for (const bundle of Object.values(site.transport.store.meta)) {
    for (const m of bundle) {
      if (m.name !== "Contact" && m.name !== "User") continue;
      m.permissions = [...(m.permissions ?? []), ...PLAYGROUND_ROLES.map((role): DocPerm => ({ role, permlevel: 0, read: 1, select: 1, report: 1 }))];
    }
  }
}

/** The Amended copy of the cancelled SR-0003 (amended_from), as Amend + Save would store it. */
function seedAmended(site: RefSite) {
  const table = site.transport.store.docs.get(SR);
  const src = table?.get("SR-0003") as FrappeDoc | undefined;
  if (!table || !src) return;
  const name = "SR-0003-1";
  const copy = JSON.parse(JSON.stringify(src)) as FrappeDoc;
  const rename = <T extends { name?: unknown; parent?: unknown }>(rows: unknown) => ((rows as T[] | undefined) ?? []).map((r, k) => ({ ...r, name: `${name}-r${k + 1}`, parent: name }));
  table.set(name, {
    ...copy, name, amended_from: "SR-0003", docstatus: 0, status: "Open", subject: `${String(src.subject)} (amended)`,
    items: rename(copy.items), watchers: rename(copy.watchers), modified: "2026-11-29 10:00:00.000000", creation: "2026-11-29 10:00:00.000000",
  } as FrappeDoc);
}

/** One fresh simulated site for the page's current controls (call inside `useMemo` with every option in the deps). */
export function createFormSite(o: FormSiteOptions): RefSite {
  const mine: Record<string, FixtureHandler> = o.saveConflict ? { "frappe.desk.form.save.savedocs": SAVE_CONFLICT } : {};
  return siteForDataState((ds) => {
    const site = createReferenceSite({
      permissions: o.profile.permissions, srMeta: FORM_SR, extraUsers: PLAYGROUND_USERS,
      workflow: !!RECORDS[o.record].workflow, workflowInfo: PLAYGROUND_WORKFLOW,
      latency: ds.latency, handlers: { ...mine, ...ds.handlers },
    });
    seedMoreTypes(site);
    grantLinkTargets(site);
    if (o.record === "amended") seedAmended(site);
    return site;
  }, o.state, { scope: "doc", errorStatus: o.errorStatus, doctypes: [SR] });
}

/** "Another user saved this record": a newer copy in the store + the realtime `doc_update` Desk's socket sends. */
export function simulateOtherUserSave(site: RefSite, name: string): string | undefined {
  const d = site.transport.store.docs.get(SR)?.get(name) as FrappeDoc | undefined;
  if (!d) return undefined;
  const modified = new Date().toISOString().replace("T", " ").replace("Z", "000");
  Object.assign(d, { modified, modified_by: "khaled@example.com", status: d.status === "On Hold" ? "In Progress" : "On Hold", hold_reason: "Changed by Khaled in another tab" });
  site.realtime.emit("doc_update", { doctype: SR, name, modified });
  return modified;
}

/**
 * The accessible names the FORM surface must show per profile (`PermissionScope present`): the Playground's present
 * names that a Service Request form renders on Draft SR-0001 (primary action, ⋯ menu, Parts table). The sidebar, list
 * and error-panel names (Attach a file, Add a tag, Share, Export, Import, User / Role Permissions, Show traceback) are
 * not on this surface. `data-perm-absent` stays the profile's full list.
 */
export const FORM_PRESENT: Record<ProfileId, readonly string[]> = {
  full: ["Submit", "اعتماد", "Delete", "حذف", "Duplicate", "Rename", "Add Row", "إضافة صف"],
  "read-only": [],
  "restricted-actions": ["Save", "حفظ"],
  "zero-transitions": ["Save", "حفظ"],
  "limited-fields": ["Submit", "اعتماد"],
  "mixed-records": [],
  admin: ["Submit", "اعتماد", "Customize"],
  developer: ["Submit", "اعتماد"],
};
