/**
 * 0.12.0-record.4 list items: bulk Submit / Cancel (menu rule + simulator docstatus moves), semantic Select colours,
 * list print scope.
 */
import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { listActionsMenu } from "../src/frappe/list/bulk";
import { SelectCell, selectColour } from "../src/frappe/list/cells";
import { createFixtureTransport } from "../src/frappe/testing";
import type { FixtureBackend } from "../src/frappe/contract";

const PERM = (role: string, extra: Record<string, number> = {}) => ({ role, permlevel: 0, read: 1, write: 1, create: 1, delete: 1, print: 1, ...extra });

describe("record.4 — bulk Submit / Cancel follow Desk (list_view.js:2108-2120)", () => {
  const base = { hasWorkflow: false, allowEdit: false, hasEditableFields: true };
  const all = { read: true, write: true, delete: true, print: true, submit: true, cancel: true };
  it("a submittable DocType with submit / cancel rights offers both, in Desk's order", () => {
    const k = listActionsMenu({ ...base, isSubmittable: true, permissions: all });
    expect(k).toEqual(expect.arrayContaining(["submit", "cancel"]));
    expect(k.indexOf("print")).toBeLessThan(k.indexOf("submit"));
    expect(k.indexOf("cancel")).toBeLessThan(k.indexOf("delete"));
  });
  it("a non-submittable DocType offers neither (Frappe's own rule — the reported demo case)", () => {
    const k = listActionsMenu({ ...base, isSubmittable: false, permissions: all });
    expect(k).not.toContain("submit");
    expect(k).not.toContain("cancel");
  });
  it("each right gates its own action", () => {
    expect(listActionsMenu({ ...base, isSubmittable: true, permissions: { ...all, submit: false } })).toEqual(expect.not.arrayContaining(["submit"]));
    expect(listActionsMenu({ ...base, isSubmittable: true, permissions: { ...all, submit: false } })).toContain("cancel");
    expect(listActionsMenu({ ...base, isSubmittable: true, permissions: { ...all, cancel: false } })).toEqual(expect.not.arrayContaining(["cancel"]));
  });
  it("an active Frappe Workflow replaces them with the workflow's actions (Desk); a Sayr lifecycle is not a Workflow", () => {
    const k = listActionsMenu({ ...base, isSubmittable: true, hasWorkflow: true, permissions: all });
    expect(k).not.toContain("submit");
    expect(k).toContain("workflow");
  });
});

describe("record.4 — the simulator moves docstatus 0 → 1 → 2 with server-side checks", () => {
  const meta = {
    "Demo Order": [{
      name: "Demo Order", autoname: "hash", is_submittable: 1,
      fields: [{ fieldname: "title", fieldtype: "Data", label: "Title", in_list_view: 1 }],
      permissions: [PERM("Order Manager", { submit: 1, cancel: 1 }), PERM("Order User")],
    }],
  } as unknown as FixtureBackend["meta"];
  const docs = { "Demo Order": [
    { doctype: "Demo Order", name: "O-1", title: "One", docstatus: 0, modified: "2026-11-01 10:00:00.000000" },
    { doctype: "Demo Order", name: "O-2", title: "Two", docstatus: 0, modified: "2026-11-01 10:00:00.000000" },
    { doctype: "Demo Order", name: "O-3", title: "Three", docstatus: 1, modified: "2026-11-01 10:00:00.000000" },
  ] } as unknown as FixtureBackend["docs"];
  const BULK = "frappe.desk.doctype.bulk_update.bulk_update.submit_cancel_or_update_docs";
  const ds = async (t: ReturnType<typeof createFixtureTransport>, name: string) =>
    Number(((await t("frappe.client.get", { doctype: "Demo Order", name })).message as { docstatus: number }).docstatus);

  it("with the rights: drafts submit, submitted cancel; illegal moves are reported failed, never applied", async () => {
    const t = createFixtureTransport({ meta, docs }, { permissions: { user: "m@x", roles: ["Order Manager"] } });
    expect((await t(BULK, { doctype: "Demo Order", docnames: JSON.stringify(["O-1", "O-3"]), action: "submit" })).message).toEqual(["O-3"]);
    expect(await ds(t, "O-1")).toBe(1);
    expect((await t(BULK, { doctype: "Demo Order", docnames: JSON.stringify(["O-1", "O-2"]), action: "cancel" })).message).toEqual(["O-2"]);
    expect(await ds(t, "O-1")).toBe(2);
    expect(await ds(t, "O-2")).toBe(0);
    // a cancelled document cannot be submitted again
    expect((await t(BULK, { doctype: "Demo Order", docnames: JSON.stringify(["O-1"]), action: "submit" })).message).toEqual(["O-1"]);
    expect(await ds(t, "O-1")).toBe(2);
  });

  it("without the submit / cancel right the server refuses each document (nothing moves)", async () => {
    const t = createFixtureTransport({ meta, docs }, { permissions: { user: "u@x", roles: ["Order User"] } });
    expect((await t(BULK, { doctype: "Demo Order", docnames: JSON.stringify(["O-1"]), action: "submit" })).message).toEqual(["O-1"]);
    expect((await t(BULK, { doctype: "Demo Order", docnames: JSON.stringify(["O-3"]), action: "cancel" })).message).toEqual(["O-3"]);
    expect(await ds(t, "O-1")).toBe(0);
    expect(await ds(t, "O-3")).toBe(1);
  });
});

describe("record.4 — Select / status / priority cells keep Desk's semantic colour (list_view.js:866-872)", () => {
  it("guess_colour drives the pill; a DocType State row wins for `status`", () => {
    expect(selectColour("Open")).toBe("red");
    expect(selectColour("Medium")).toBe("orange");
    expect(selectColour("High")).toBe("red");
    expect(selectColour("Completed")).toBe("green");
    expect(selectColour("Low")).toBe("gray");
    expect(selectColour("Open", "status", [{ title: "Open", color: "Blue" }])).toBe("blue");
    expect(selectColour("Open", "kind", [{ title: "Open", color: "Blue" }])).toBe("red");
  });
  it("renders a coloured, one-line truncated pill with the translated label", () => {
    const { container } = render(<SelectCell value="Pending" label="معلّق" fieldname="status" />);
    const pill = container.querySelector("[data-select-tone]")!;
    expect(pill.getAttribute("data-select-tone")).toBe("warning");
    expect(pill.querySelector(".truncate")!.textContent).toBe("معلّق");
    expect(render(<SelectCell value="Low" />).container.querySelector("[data-select-tone]")!.getAttribute("data-select-tone")).toBe("muted");
    expect(render(<SelectCell value="" />).container.textContent).toBe("—");
  });
});
