/** 0.12.0-record.3: the SIMULATED doctype-agnostic Sayr engine (`sayrHandlers`) on createFixtureTransport. */
import { describe, expect, it } from "vitest";
import { createFixtureTransport, sayrHandlers } from "../src/frappe/testing";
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
