/**
 * 0.12.0-record.5 (record stream) — the dedup inventory's record-owned rows that changed a shared helper: one rule, one
 * path (docs/record5/dedup-inventory.tsv; the record ledger names each row's evidence).
 */
import { describe, expect, it } from "vitest";
import type { DocTypeMeta, FrappeDoc } from "../src/frappe/contract";
import { printAllowedForStatus } from "../src/frappe/record";
import { canDeleteAttachment } from "../src/frappe/record/attachments";
import { commentRights } from "../src/frappe/record/comments";

const SUB = { name: "X", is_submittable: 1, fields: [], permissions: [] } as unknown as DocTypeMeta;
const d = (docstatus: number) => ({ doctype: "X", name: "X-1", docstatus } as FrappeDoc);

describe("R5.dedup — one rule per decision", () => {
  it("R5.dedup.print printAllowedForStatus is the one draft / cancelled print rule; `administrator` is the list's bypass", () => {
    expect(printAllowedForStatus(SUB, d(1))).toBe(true);
    expect(printAllowedForStatus(SUB, d(0))).toBe(true); // allow_print_for_draft defaults on
    expect(printAllowedForStatus(SUB, d(0), { allow_print_for_draft: 0 })).toBe(false);
    expect(printAllowedForStatus(SUB, d(2))).toBe(false);
    expect(printAllowedForStatus(SUB, d(2), { allow_print_for_cancelled: 1 })).toBe(true);
    expect(printAllowedForStatus(SUB, d(2), undefined, { administrator: true })).toBe(true);
  });
  it("R5.dedup.attach canDeleteAttachment decides through permitted(): a usePermissions() result with known:false grants nothing", () => {
    const levels = [{ read: true, write: true, delete: true }];
    expect(canDeleteAttachment({ perms: levels })).toBe(true);
    expect(canDeleteAttachment({ perms: { levels, known: true } })).toBe(true);
    expect(canDeleteAttachment({ perms: { levels, known: false } })).toBe(false);
    expect(canDeleteAttachment({ perms: null })).toBe(false);
  });
  it("R5.dedup.comments commentRights recognises a System Manager through actsAsSystemManagerFor (the Administrator user, the role)", () => {
    expect(commentRights({ user: "Administrator" }).isSystemManager).toBe(true);
    expect(commentRights({ user: "a@x", roles: ["System Manager"] }).isSystemManager).toBe(true);
    expect(commentRights({ user: "a@x", roles: ["Administrator"] }).isSystemManager).toBe(true);
    expect(commentRights({ user: "a@x" }).isSystemManager).toBe(false);
  });
});
