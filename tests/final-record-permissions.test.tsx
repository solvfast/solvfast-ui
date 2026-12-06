/**
 * 0.11.0 final acceptance — RECORD permission / feedback fixes beyond the lifecycle (owner task §5.2–§5.5, §5 feedback).
 * Unit + jsdom; SIMULATED data only.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { Phone } from "lucide-react";
import { RecordQuickActionMenu, ThemeProvider } from "../src";
import { FrappeProvider } from "../src/frappe";
import { FrappeError, toFrappeError } from "../src/frappe/client";
import type { DocTypeMeta, FrappeDoc } from "../src/frappe/contract";
import { FrappeErrorState, isRawServerFailure, safeErrorText } from "../src/frappe/feedback";
import { checkMandatory, isRequiredNow } from "../src/frappe/form/model";
import { formMenuItems } from "../src/frappe/record/formMenu";

beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  const proto = Element.prototype as unknown as Record<string, unknown>;
  for (const m of ["scrollIntoView", "setPointerCapture", "releasePointerCapture"]) proto[m] ??= () => {};
  proto.hasPointerCapture ??= () => false;
});
afterEach(cleanup);
const theme = (ui: React.ReactNode) => <ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}>{ui}</ThemeProvider>;

describe("RecordQuickActionMenu — no pill without a permitted item", () => {
  it("zero / unpermitted / hidden items → nothing; a permitted item → the pill and only that item", async () => {
    for (const items of [[], [{ label: "Log", onSelect: () => {}, permitted: false }], [{ label: "Log", onSelect: () => {}, hidden: true }]]) {
      const r = render(theme(<RecordQuickActionMenu label="Meeting" icon={Phone} items={items} />));
      expect(r.container.innerHTML).toBe("");
      r.unmount();
    }
    render(theme(<RecordQuickActionMenu label="More" variant="more" items={[{ label: "Schedule", onSelect: () => {}, permitted: true }, { label: "Delete", onSelect: () => {}, permitted: false }]} />));
    fireEvent.keyDown(screen.getByRole("button", { name: /More/ }), { key: "Enter" });
    expect((await screen.findAllByRole("menuitem")).map((i) => i.textContent)).toEqual(["Schedule"]);
  });
});

describe("formMenuItems — Undo / Redo need the right to change the form", () => {
  const meta = { name: "Deal", fields: [] } as unknown as DocTypeMeta;
  const doc = { doctype: "Deal", name: "D1", docstatus: 0 } as FrappeDoc;
  const ids = (can: (p: string) => boolean) => formMenuItems({ meta, doc, can: can as never, undo: { canUndo: false, canRedo: false } }).map((e) => e.id);
  it("read-only: no history group; writer: Undo / Redo (disabled until there is something to undo)", () => {
    expect(ids((p) => p === "read")).not.toContain("undo");
    expect(ids((p) => p === "read")).not.toContain("redo");
    expect(ids((p) => p === "read" || p === "write")).toEqual(expect.arrayContaining(["undo", "redo"]));
  });
  it("Customize: the canonical System Manager check; unknown roles → none", () => {
    const withRoles = (roles?: string[]) => formMenuItems({ meta, doc, can: () => true, roles }).map((e) => e.id);
    expect(withRoles(["System Manager"])).toContain("customize");
    expect(withRoles(["Sales User"])).not.toContain("customize");
    expect(withRoles(undefined)).not.toContain("customize");
  });
});

describe("FrappeErrorState / safeErrorText — raw server exception text only for an authorised developer", () => {
  const raw = toFrappeError(500, { exc_type: "OperationalError", exception: "pymysql.err.OperationalError: (1054, \"Unknown column 'secret_col' in 'field list'\")" });
  it("classifies a 500 without server messages as a raw failure; a validation message is not", () => {
    expect(isRawServerFailure(raw)).toBe(true);
    expect(isRawServerFailure(new FrappeError("Amount is required", 417, "ValidationError"))).toBe(false);
    expect(safeErrorText(raw, "Server error")).toBe("Server error");
    expect(safeErrorText(raw, "Server error", true)).toContain("secret_col");
  });
  it("a plain viewer sees the title only; developerMode && canSeeTraceback sees the text", () => {
    const a = render(theme(<FrappeErrorState error={raw} />));
    expect(a.container.textContent).not.toContain("secret_col");
    expect(a.container.textContent).not.toContain("1054");
    a.unmount();
    const b = render(theme(<FrappeErrorState error={raw} developerMode />));
    expect(b.container.textContent).not.toContain("secret_col"); // developer mode alone is not enough
    b.unmount();
    const c = render(theme(<FrappeErrorState error={raw} developerMode canSeeTraceback />));
    expect(c.container.textContent).toContain("secret_col");
  });
});

describe("mandatory_depends_on fn: — the check matches what the form shows (DEDUP R4)", () => {
  const df = { fieldname: "reason", fieldtype: "Data", label: "Reason", mandatory_depends_on: "fn:needs_reason" };
  const doc = { doctype: "Memo", name: "M-1", reason: "" } as FrappeDoc;
  it("with the script's handler: required when it says so, and the save check refuses the empty value", () => {
    const fnHandlers = { needs_reason: () => true };
    expect(isRequiredNow(df as never, doc, doc, { fnHandlers } as never)).toBe(true);
    const bundle = { doctype: "Memo", meta: { name: "Memo", fields: [df] }, children: {} } as never;
    expect(checkMandatory(bundle, doc, { fnHandlers } as never).ok).toBe(false);
    expect(isRequiredNow(df as never, doc, doc, { fnHandlers: { needs_reason: () => false } } as never)).toBe(false);
  });
  it("without a handler: the same answer as the display (resolveFields → evaluateDepends treats an unregistered fn: as true)", () => {
    expect(isRequiredNow(df as never, doc, doc)).toBe(true);
  });
});

void vi; void FrappeProvider;

describe("visitedLifecyclePath (DEDUP R11) — the record's own path, shared by FrappeWorkflowActions and SayrRecordPage", () => {
  it("oldest first, current last and once", async () => {
    const { visitedLifecyclePath } = await import("../src");
    const h = new Map([["B", { at: 2 }], ["A", { at: 1 }], ["C", { at: 3 }]]);
    expect(visitedLifecyclePath(h, "C")).toEqual(["A", "B", "C"]);
    expect(visitedLifecyclePath(h, "D")).toEqual(["A", "B", "C", "D"]);
    expect(visitedLifecyclePath(new Map(), undefined)).toEqual([]);
  });
});

describe("PlaybookChecklist — touch rows (§6.11) and read-only", () => {
  it("a tickable step's box sits in a data-sf-touch cell (44 × 44 on a coarse pointer); without can_tick the boxes are disabled, the steps visible", async () => {
    const { PlaybookChecklist } = await import("../src/sayr");
    const c = { name: "CL-1", playbook_title: "Repair", checks_done: 0, checks_total: 2, can_tick: false,
      steps: [{ name: "s1", step_title: "Replace the faulty part", instruction: null, done_check: true, done: false, done_by: null },
        { name: "s2", step_title: "Read the notes", instruction: null, done_check: false, done: false, done_by: null }] };
    const r = render(theme(<PlaybookChecklist checklist={c} onTick={() => {}} />));
    const rows = r.container.querySelectorAll("li");
    expect(rows[0].querySelector('[data-sf-touch] [role="checkbox"]')).not.toBeNull();
    expect(rows[1].querySelector("[data-sf-touch]")).toBeNull();
    expect((r.getByRole("checkbox") as HTMLButtonElement).disabled).toBe(true);
    expect(r.getByText("Replace the faulty part")).toBeTruthy();
  });
});

describe("FrappeField Check — 44 px cell on a coarse pointer (§6.11)", () => {
  it("the checkbox is wrapped in a data-sf-touch cell (its hit area stays inside its own row)", async () => {
    const { FrappeField } = await import("../src/frappe/form");
    const r = render(theme(<FrappeField df={{ fieldname: "ok", fieldtype: "Check", label: "OK" } as never} value={0} onChange={() => {}} status="Write" />));
    expect(r.container.querySelector('[data-sf-check-cell][data-sf-touch] [role="checkbox"]')).not.toBeNull();
  });
});
