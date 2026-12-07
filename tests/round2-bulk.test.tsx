/** 0.11.0-rc.3 round 2 — bulk: the host's per-row guard (Sayr lifecycle restrictions), the opt-in docstatus rule for
 *  Submit / Cancel, and a host method for Add Tags (D-B1). SIMULATED (fake client). */
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import { defaultMessages } from "../src/theme/messages";
import { buildFrappeListMeta } from "../src/frappe/meta";
import { useFrappeBulkActions, type FrappeBulkOptions } from "../src/frappe";
import { createFrappeClient, type DocMeta, type FrappeClient } from "../src/frappe/client";
import type { ListActionKind } from "../src/frappe/list/bulk";

afterEach(cleanup);
const t = (k: keyof typeof defaultMessages.en) => defaultMessages.en[k];
const META = { name: "Invoice", is_submittable: 1, fields: [{ fieldname: "subject", fieldtype: "Data", label: "Subject" }] } as unknown as DocMeta;
const ROWS = [{ name: "I-1", docstatus: 0 }, { name: "I-2", docstatus: 1 }, { name: "I-3", docstatus: 0, locked: 1 }];
const ALL = { read: true, write: true, submit: true, cancel: true, delete: true, print: true, create: true };

function setup(options: FrappeBulkOptions, language: "en" | "ar" = "en") {
  const calls: { method: string; args: Record<string, unknown> }[] = [];
  const client: FrappeClient = createFrappeClient({ transport: async (method, args) => { calls.push({ method, args }); return { message: [] }; } });
  const messages: string[] = [];
  let trigger: (k: ListActionKind) => void = () => {};
  function H() {
    const r = useFrappeBulkActions({ client, meta: buildFrappeListMeta(META, t), doctype: "Invoice", keys: ROWS.map((r) => r.name), rows: ROWS, clear: () => {}, options: { permissions: ALL, ...options }, onMessage: (m) => messages.push(m) });
    trigger = r.trigger;
    return r.dialogs;
  }
  render(<ThemeProvider storageKeys={null} defaultLanguage={language}><QueryClientProvider client={new QueryClient()}><H /></QueryClientProvider></ThemeProvider>);
  return { calls, messages, trigger: (k: ListActionKind) => act(() => trigger(k)) };
}
const confirm = async () => { await act(async () => { fireEvent.click(await screen.findByRole("button", { name: t("confirm") })); }); };
const sentNames = (c: { args: Record<string, unknown> }) => JSON.parse(String(c.args.docnames ?? c.args.docs ?? c.args.names ?? "[]"));

describe("rc.3 bulk row guard / docstatus / tags method", () => {
  it("R3B.1 docstatusAware: false (Desk's behaviour, the default before record.3): every checked name is sent", async () => {
    const s = setup({ docstatusAware: false });
    s.trigger("submit");
    await confirm();
    expect(sentNames(s.calls[0]!)).toEqual(["I-1", "I-2", "I-3"]);
  });

  it("R3B.2 docstatusAware: Submit sends drafts only, Cancel submitted only; the rest are named as skipped; the confirm counts what is sent", async () => {
    const s = setup({ docstatusAware: true });
    s.trigger("submit");
    expect(screen.getByRole("alertdialog").textContent).toContain("2");
    await confirm();
    expect(sentNames(s.calls[0]!)).toEqual(["I-1", "I-3"]);
    expect(s.messages.at(-1)).toContain("Skipped 1: I-2 (not a draft)");
    s.trigger("cancel");
    await confirm();
    expect(sentNames(s.calls[1]!)).toEqual(["I-2"]);
    expect(s.messages.at(-1)).toContain("I-1 (not submitted)");
  });

  it("R3B.3 rowGuard vetoes per row with a reason (never sent); all vetoed → nothing sent, the line names them (AR)", async () => {
    const guard = vi.fn((kind: ListActionKind, row?: Record<string, unknown>) => (row?.locked ? "lifecycle" : kind === "delete" ? true : null));
    const s = setup({ rowGuard: guard }, "ar");
    s.trigger("assignment_rule");
    await act(async () => {});
    expect(sentNames(s.calls[0]!)).toEqual(["I-1", "I-2"]);
    expect(s.messages.at(-1)).toContain("I-3 (lifecycle)");
    expect(s.messages.at(-1)).toContain("تُرك 1");
    s.trigger("delete");
    await act(async () => { fireEvent.click(await screen.findByRole("button", { name: defaultMessages.ar.confirm })); });
    expect(s.calls).toHaveLength(1); // nothing sent
    expect(s.messages.at(-1)).toBe("تُرك 3: I-1, I-2, I-3 (lifecycle)");
    expect(guard).toHaveBeenCalledWith("delete", ROWS[0], "I-1");
  });

  it("R3B.4 tagsMethod: Add Tags calls the host's method with Frappe's arguments", async () => {
    const s = setup({ tagsMethod: "myapp.api.add_tags_checked", rowGuard: (_k, row) => (row?.locked ? "locked" : null) });
    s.trigger("add_tags");
    const input = (await screen.findAllByLabelText(t("listBulkTags"))).find((e) => e.tagName === "INPUT") as HTMLInputElement;
    fireEvent.change(input, { target: { value: "urgent" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: t("listBulkAdd") })); });
    const c = s.calls.find((x) => x.method === "myapp.api.add_tags_checked");
    expect(c).toBeTruthy();
    expect(JSON.parse(String(c!.args.docs))).toEqual(["I-1", "I-2"]);
    expect(JSON.parse(String(c!.args.tags))).toEqual(["urgent"]);
    expect(c!.args.dt).toBe("Invoice");
  });
});
