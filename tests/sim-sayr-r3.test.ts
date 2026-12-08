/** 0.12.0-record.3: the SIMULATED doctype-agnostic Sayr engine (`sayrHandlers`) on createFixtureTransport. */
import { describe, expect, it } from "vitest";
import { createFixtureTransport, sayrHandlers } from "../src/frappe/testing";
import type { DocPerm } from "../src/frappe/contract";
import { OPEN_CHECKLIST_METHOD, RECORD_PAGE_METHOD, TICK_STEP_METHOD, TRANSITION_METHOD, type ChecklistData, type RecordPageData } from "../src/sayr/recordPage";

const now = new Date(2026, 10, 30, 10, 0, 0);
const site = () => createFixtureTransport({
  meta: { "Support Case": [{ name: "Support Case", autoname: "hash", fields: [{ fieldname: "subject", fieldtype: "Data", label: "Subject" }, { fieldname: "workflow_state", fieldtype: "Data", label: "State" }] }] },
  docs: { "Support Case": [{ doctype: "Support Case", name: "SC-1", subject: "x", workflow_state: "New", creation: "2026-11-30 08:30:00.000000", modified: "2026-11-30 08:30:00.000000", owner: "Administrator", docstatus: 0 }] },
}, { now: () => now, handlers: sayrHandlers({ doctypes: { "Support Case": {
  lifecycle: {
    states: [{ key: "new", en: "New", phase: "open" }, { key: "done", en: "Done", phase: "closed" }],
    transitions: [{ key: "close", from: "new", to: "done", en: "Close" }],
    playbooks: { new: { title: "Intake", steps: ["Call back", "Log it"] } },
  },
  sla: { policyName: "Gold", targets: { first_response: 3600, resolution: 4 * 3600 } },
} } }) });

describe("SIM.sayr", () => {
  it("record_page, SLA clock, playbook tick, transition, tasks = ToDos", async () => {
    const t = site();
    await t("frappe.client.insert", { doc: JSON.stringify({ doctype: "ToDo", description: "Follow up", reference_type: "Support Case", reference_name: "SC-1", status: "Open" }) });
    const page = (await t(RECORD_PAGE_METHOD, { doctype: "Support Case", name: "SC-1" })).message as RecordPageData;
    expect(page.lifecycle?.status).toBe("new");
    expect(page.lifecycle?.actions.map((a) => a.transition_key)).toEqual(["close"]);
    expect(page.sla.deployed && page.sla.clock?.status).toBe("Running");
    expect(page.sla.deployed && page.sla.clock?.first_response.breached).toBe(true);
    expect(page.tasks).toHaveLength(1);
    const cl = (await t(OPEN_CHECKLIST_METHOD, { doctype: "Support Case", name: "SC-1" })).message as ChecklistData;
    const ticked = (await t(TICK_STEP_METHOD, { checklist: cl.name, step: cl.steps[0].name, done: 1 })).message as ChecklistData;
    expect(ticked.checks_done).toBe(1);
    await t(TRANSITION_METHOD, { doctype: "Support Case", name: "SC-1", transition_key: "close" });
    const after = (await t(RECORD_PAGE_METHOD, { doctype: "Support Case", name: "SC-1" })).message as RecordPageData;
    expect(after.lifecycle?.status).toBe("done");
    expect(after.sla.deployed && after.sla.clock?.status).toBe("Fulfilled");
    // a task (no allocated user) is not an assignment
    expect(t.store.docs.get("Support Case")?.get("SC-1")?._assign ?? "[]").toBe("[]");
  });
});

describe("SIM.sayr.r4 — rights and custom SLA levels (0.12.0-record.4)", () => {
  const PERMS: DocPerm[] = [{ role: "Agent", permlevel: 0, read: 1, write: 1 }, { role: "Viewer", permlevel: 0, read: 1 }];
  const withUser = (roles: string[], sla: Record<string, unknown> = {}) => createFixtureTransport({
    meta: { "Support Case": [{ name: "Support Case", autoname: "hash", permissions: PERMS, fields: [{ fieldname: "subject", fieldtype: "Data", label: "Subject" }, { fieldname: "workflow_state", fieldtype: "Data", label: "State" }] }] },
    docs: { "Support Case": [{ doctype: "Support Case", name: "SC-1", subject: "x", workflow_state: "New", creation: "2026-11-30 08:30:00.000000", modified: "2026-11-30 08:30:00.000000", owner: "Administrator", docstatus: 0 }] },
  }, { now: () => now, permissions: { user: "u@x.test", roles }, handlers: sayrHandlers({ doctypes: { "Support Case": {
    lifecycle: { states: [{ key: "new", en: "New", phase: "open" }, { key: "done", en: "Done", phase: "closed" }], transitions: [{ key: "close", from: "new", to: "done", en: "Close" }], playbooks: { new: { title: "Intake", steps: ["Call back"] } } },
    sla: { policyName: "Gold", targets: { first_response: 3600, resolution: 4 * 3600 }, ...sla },
  } } }) });
  it("a reader (no write) is listed no action and told can_tick 0; a writer gets both", async () => {
    const reader = withUser(["Viewer"]);
    const page = (await reader(RECORD_PAGE_METHOD, { doctype: "Support Case", name: "SC-1" })).message as RecordPageData;
    expect(page.lifecycle?.actions).toEqual([]);
    expect(((await reader(OPEN_CHECKLIST_METHOD, { doctype: "Support Case", name: "SC-1" })).message as ChecklistData).can_tick).toBe(false);
    const writer = withUser(["Agent"]);
    expect(((await writer(RECORD_PAGE_METHOD, { doctype: "Support Case", name: "SC-1" })).message as RecordPageData).lifecycle?.actions.map((a) => a.transition_key)).toEqual(["close"]);
    expect(((await writer(OPEN_CHECKLIST_METHOD, { doctype: "Support Case", name: "SC-1" })).message as ChecklistData).can_tick).toBe(true);
  });
  it("a custom SLA level carries its label (level_label)", async () => {
    const t = withUser(["Agent"], { level: "Platinum", levelLabel: "Platinum Care" });
    const page = (await t(RECORD_PAGE_METHOD, { doctype: "Support Case", name: "SC-1" })).message as RecordPageData;
    expect(page.sla.deployed && page.sla.level_label).toBe("Platinum Care");
  });
  it("submit / cancel / amend on any submittable DocType follow docstatus and the submit / cancel rights", async () => {
    const SUB: DocPerm[] = [{ role: "Clerk", permlevel: 0, read: 1, write: 1, create: 1, submit: 1, cancel: 1, amend: 1 }, { role: "Writer", permlevel: 0, read: 1, write: 1, create: 1 }];
    const mk = (roles: string[]) => createFixtureTransport({
      meta: { Voucher: [{ name: "Voucher", autoname: "hash", is_submittable: 1, permissions: SUB, fields: [{ fieldname: "amended_from", fieldtype: "Link", options: "Voucher", label: "Amended From" }, { fieldname: "amount", fieldtype: "Int", label: "Amount" }] }] },
      docs: { Voucher: [{ doctype: "Voucher", name: "V-1", amount: 5, owner: "u@x.test", creation: "2026-11-30 08:30:00.000000", modified: "2026-11-30 08:30:00.000000", docstatus: 0 }] },
    }, { now: () => now, permissions: { user: "u@x.test", roles } });
    const writer = mk(["Writer"]);
    const d0 = writer.store.docs.get("Voucher")!.get("V-1")!;
    await expect(writer("frappe.desk.form.save.savedocs", { doc: JSON.stringify(d0), action: "Submit" })).rejects.toBeTruthy();
    const clerk = mk(["Clerk"]);
    const v = clerk.store.docs.get("Voucher")!.get("V-1")!;
    await clerk("frappe.desk.form.save.savedocs", { doc: JSON.stringify(v), action: "Submit" });
    expect(clerk.store.docs.get("Voucher")!.get("V-1")!.docstatus).toBe(1);
    await clerk("frappe.desk.form.save.cancel", { doctype: "Voucher", name: "V-1" });
    expect(clerk.store.docs.get("Voucher")!.get("V-1")!.docstatus).toBe(2);
    const r = await clerk("frappe.desk.form.save.savedocs", { doc: JSON.stringify({ doctype: "Voucher", __islocal: 1, amended_from: "V-1", amount: 6 }), action: "Save" }) as { docs?: { name: string }[] };
    expect(r.docs?.[0]?.name).toBe("V-1-1");
  });
});
