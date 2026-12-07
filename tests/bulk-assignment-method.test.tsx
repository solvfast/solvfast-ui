import { afterEach, describe, expect, it } from "vitest";
import { act, cleanup, render } from "@testing-library/react";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import { defaultMessages } from "../src/theme/messages";
import { buildFrappeListMeta } from "../src/frappe/meta";
import { FrappeProvider, useFrappeBulkActions, type FrappeBulkOptions } from "../src/frappe";
import { createFrappeClient, type DocMeta, type FrappeClient } from "../src/frappe/client";
import type { ListActionKind } from "../src/frappe/list/bulk";
import { SAYR_ASSIGNMENT_METHOD, SAYR_BULK_DEFAULTS } from "../src/sayr";

afterEach(cleanup);
const t = (k: keyof typeof defaultMessages.en) => defaultMessages.en[k];
const META = { name: "Lead", fields: [{ fieldname: "subject", fieldtype: "Data", label: "Subject" }] } as unknown as DocMeta;
const ROWS = [{ name: "L-1" }, { name: "L-2" }];

function setup({ defaults, options = {}, permissions = { read: true, write: true }, answer = { message: [] } as unknown }: {
  defaults?: FrappeBulkOptions; options?: FrappeBulkOptions; permissions?: Record<string, boolean>; answer?: unknown;
}) {
  const calls: { method: string; args: Record<string, unknown> }[] = [];
  const client: FrappeClient = createFrappeClient({ transport: async (method, args) => { calls.push({ method, args }); return answer as never; } });
  const messages: string[] = [];
  const out: { trigger: (k: ListActionKind) => void; labels: Record<string, string> } = { trigger: () => {}, labels: {} };
  function H() {
    const r = useFrappeBulkActions({ client, meta: buildFrappeListMeta(META, t), doctype: "Lead", keys: ROWS.map((r) => r.name), rows: ROWS, clear: () => {}, options: { permissions, ...options }, onMessage: (m) => messages.push(m) });
    out.trigger = r.trigger;
    out.labels = Object.fromEntries(r.actions.map((a) => [a.key, String(a.label)]));
    return r.dialogs;
  }
  render(
    <ThemeProvider storageKeys={null} defaultLanguage="en">
      <FrappeProvider client={client} serverMessages={false} bulkDefaults={defaults}><H /></FrappeProvider>
    </ThemeProvider>,
  );
  return { calls, messages, out };
}

describe("0.12.0-dev.3 Apply Assignment Rule on the host's method (provider bulkDefaults)", () => {
  it("BA.1 without defaults: Frappe's bulk_apply, Desk's label (unchanged)", async () => {
    const s = setup({});
    expect(s.out.labels.assignment_rule).toBe(t("listBulkAssignmentRule"));
    await act(async () => { s.out.trigger("assignment_rule"); });
    expect(s.calls.map((c) => c.method)).toContain("frappe.automation.doctype.assignment_rule.assignment_rule.bulk_apply");
  });

  it("BA.2 SAYR_BULK_DEFAULTS: Sayr's method with Frappe's arguments, and its label", async () => {
    const s = setup({ defaults: SAYR_BULK_DEFAULTS, answer: { message: { assigned: ["L-1"], failed: [], skipped: ["L-2"], queued: false } } });
    expect(s.out.labels.assignment_rule).toBe("Apply Assignment Profile");
    await act(async () => { s.out.trigger("assignment_rule"); });
    const c = s.calls.find((x) => x.method === SAYR_ASSIGNMENT_METHOD);
    expect(c).toBeTruthy();
    expect(c!.args.doctype).toBe("Lead");
    expect(JSON.parse(String(c!.args.docnames))).toEqual(["L-1", "L-2"]);
    expect(s.calls.some((x) => x.method.endsWith("assignment_rule.bulk_apply"))).toBe(false);
  });

  it("BA.3 the failed names reach onDone; the line never claims success for records the method left alone", async () => {
    const done: { failed: string[]; silent?: boolean }[] = [];
    const s = setup({ defaults: SAYR_BULK_DEFAULTS, options: { onDone: (_k, o) => done.push(o) },
      answer: { message: { assigned: [], skipped: ["L-1"], failed: ["L-2"], queued: false } } });
    await act(async () => { s.out.trigger("assignment_rule"); });
    expect(done[0].failed).toEqual(["L-2"]);
    expect(s.messages.join(" ")).toContain("2 requested");
    expect(s.messages.join(" ")).not.toMatch(/succeeded/);
  });

  it("BA.3b every record skipped (no profile on their type): still only 'requested'", async () => {
    const s = setup({ defaults: SAYR_BULK_DEFAULTS, answer: { message: { assigned: [], skipped: ["L-1", "L-2"], failed: [], queued: false } } });
    await act(async () => { s.out.trigger("assignment_rule"); });
    expect(s.messages.join(" ")).toContain("2 requested");
    expect(s.messages.join(" ")).not.toMatch(/succeeded/);
  });

  it("BA.3c the method's queued answer says it runs in the background", async () => {
    const s = setup({ defaults: SAYR_BULK_DEFAULTS, answer: { message: { failed: [], queued: true } } });
    await act(async () => { s.out.trigger("assignment_rule"); });
    expect(s.messages.join(" ")).toContain(t("listBulkQueued"));
  });

  it("BA.4 a reader is not offered it (the preset's write right; Desk's group already needs write)", () => {
    const s = setup({ defaults: SAYR_BULK_DEFAULTS, permissions: { read: true } });
    expect(s.out.labels.assignment_rule).toBeUndefined();
  });

  it("BA.5 the list's own bulk wins key by key, labels entry by entry", () => {
    const s = setup({ defaults: SAYR_BULK_DEFAULTS, options: { labels: { add_tags: "Tag" } } });
    expect(s.out.labels.assignment_rule).toBe("Apply Assignment Profile");
    expect(s.out.labels.add_tags).toBe("Tag");
    cleanup();
    const own = setup({ defaults: SAYR_BULK_DEFAULTS, options: { labels: { assignment_rule: "Distribute" } } });
    expect(own.out.labels.assignment_rule).toBe("Distribute");
  });
});
