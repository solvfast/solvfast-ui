/** 0.11.0-rc.2 — consumer-found defects (ADOPTION.md §6): bulk Edit field filter, Arabic plural agreement, per-language
 *  bulk labels, saved-filter fallback + late user, opt-in export right, print task timeout, Arabic package errors,
 *  toast card colours (D-09), Guest-403 → session expired (D-13). SIMULATED (fake client / fixture). */
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import { defaultMessages } from "../src/theme/messages";
import { buildFrappeListMeta } from "../src/frappe/meta";
import { FrappeError, FrappeErrorState, FrappePrintDialog, FrappeProvider, useFrappeBulkActions, type FrappeBulkOptions } from "../src/frappe";
import { createFrappeClient, type DocMeta, type FrappeClient } from "../src/frappe/client";
import { createFrappeSavedFilters } from "../src/frappe/list/storage";
import { pluralCategory, pluralMessage } from "../src/lib/plural";
import { Toaster, toast } from "../src/toast";
import type { ListActionKind } from "../src/frappe/list/bulk";

afterEach(() => { cleanup(); localStorage.clear(); vi.useRealTimers(); document.cookie = "user_id=; expires=Thu, 01 Jan 1970 00:00:00 GMT"; });
const en = defaultMessages.en as Record<string, string>;
const ar = defaultMessages.ar as Record<string, string>;
const t = (k: keyof typeof defaultMessages.en) => defaultMessages.en[k];
const META = { name: "Ticket", fields: [
  { fieldname: "subject", fieldtype: "Data", label: "Subject" },
  { fieldname: "due", fieldtype: "Datetime", label: "Due" },
  { fieldname: "body", fieldtype: "Text Editor", label: "Body" },
] } as unknown as DocMeta;

type Hook = ReturnType<typeof useFrappeBulkActions<Record<string, unknown>>>;
function Probe({ options, out }: { options: FrappeBulkOptions; out: (r: Hook) => void }) {
  const r = useFrappeBulkActions({ client: createFrappeClient({ transport: async () => ({}) }), meta: buildFrappeListMeta(META, t), doctype: "Ticket", keys: ["T-1"], clear: () => {}, options, onExport: () => {} });
  out(r);
  return null;
}
const hook = (options: FrappeBulkOptions, lang: "en" | "ar" = "en") => {
  let r!: Hook;
  render(<ThemeProvider storageKeys={null} defaultLanguage={lang}><QueryClientProvider client={new QueryClient()}><Probe options={options} out={(x) => { r = x; }} /></QueryClientProvider></ThemeProvider>);
  cleanup();
  return r;
};
const W = { read: true, write: true, export: true };

describe("rc.2 bulk", () => {
  it("R2.1 editableFieldtypes / editFieldFilter narrow bulk Edit; none left → no Edit; default unchanged", () => {
    expect(hook({ permissions: W }).kinds).toContain("edit");
    expect(hook({ permissions: W, editableFieldtypes: ["Datetime", "Text Editor"] }).kinds).toContain("edit");
    expect(hook({ permissions: W, editableFieldtypes: ["Check"] }).kinds).not.toContain("edit");
    expect(hook({ permissions: W, editFieldFilter: (f) => f.fieldtype !== "Data" && f.fieldtype !== "Datetime" && f.fieldtype !== "Text Editor" }).kinds).not.toContain("edit");
  });

  it("R2.2 Arabic plural agreement for the delete confirmation (1 / 2 / 3–10 / 11–99 / 100); English unchanged", () => {
    expect(["one", "two", "few", "many", "other"].map((c) => pluralCategory({ one: 1, two: 2, few: 5, many: 11, other: 100 }[c]!, "ar"))).toEqual(["one", "two", "few", "many", "other"]);
    expect([1, 2, 5, 11, 100].map((n) => pluralMessage(ar, "listBulkDeleteConfirm", n, "ar"))).toEqual([
      "حذف عنصر واحد نهائيًا؟", "حذف عنصرين نهائيًا؟", "حذف 5 عناصر نهائيًا؟", "حذف 11 عنصرًا نهائيًا؟", "حذف 100 عنصر نهائيًا؟",
    ]);
    expect(pluralMessage(en, "listBulkDeleteConfirm", 3, "en")).toBe("Delete 3 items permanently?");
  });

  it("R2.3 labels: a string, { en, ar } or a function of the language", () => {
    const labels = { clear_assignment: { en: "Unassign", ar: "إلغاء الإسناد" }, assign: (l: "en" | "ar") => (l === "ar" ? "إسناد" : "Assign…"), print: "Print it" };
    const e = hook({ permissions: { read: true, print: true }, labels });
    expect((["clear_assignment", "assign", "print"] as ListActionKind[]).map(e.labelOf)).toEqual(["Unassign", "Assign…", "Print it"]);
    const a = hook({ permissions: { read: true, print: true }, labels }, "ar");
    expect(a.labelOf("clear_assignment")).toBe("إلغاء الإسناد");
  });

  it("R2.5 exportNeedsRight: Export only with the export right, none without rights; 0.11.0 final: that is the DEFAULT, `false` restores Desk's unconditional entry", () => {
    expect(hook({ permissions: { read: true } }).kinds).not.toContain("export");
    expect(hook({ permissions: { read: true }, exportNeedsRight: false }).kinds).toContain("export");
    expect(hook({ permissions: { read: true }, exportNeedsRight: true }).kinds).not.toContain("export");
    expect(hook({ permissions: { read: true, export: true }, exportNeedsRight: true }).kinds).toContain("export");
    expect(hook({ exportNeedsRight: true }).kinds).toEqual([]);
  });
});

describe("rc.2 saved filters fallback (fallback: 'local')", () => {
  const meta = buildFrappeListMeta(META, t);
  const Q = { conjunction: "and" as const, conditions: [] };
  const client = (o: { list?: "fail"; insert?: "403" | "500" }) => ({
    getList: vi.fn(async () => { if (o.list === "fail") throw new FrappeError("down", 502); return []; }),
    call: vi.fn(async () => { if (o.insert === "403") throw new FrappeError("No permission", 403, "PermissionError"); if (o.insert === "500") throw new FrappeError("boom", 500); return {}; }),
  }) as unknown as FrappeClient;

  it("R2.4a a refused save (403) is kept in this browser, marked, and listed; another error still fails", async () => {
    const why = vi.fn();
    const s = createFrappeSavedFilters(client({ insert: "403" }), { user: "u@x", meta, doctype: "Ticket", fallback: "local", localLabel: "(this browser)", onFallback: why });
    const listed = await s.save("Ticket", "Mine", Q);
    expect(listed.map((f) => f.label)).toEqual(["Mine (this browser)"]);
    expect(why).toHaveBeenCalledWith("refused", expect.any(FrappeError));
    await expect(createFrappeSavedFilters(client({ insert: "500" }), { user: "u@x", meta, fallback: "local" }).save("Ticket", "X", Q)).rejects.toThrow("boom");
    // without fallback the 403 is thrown as before
    await expect(createFrappeSavedFilters(client({ insert: "403" }), { user: "u@x", meta }).save("Ticket", "Y", Q)).rejects.toThrow("No permission");
  });

  it("R2.4b an unreadable server lists the browser's filters; a late user is read at each call", async () => {
    localStorage.setItem("sf:list:Ticket:saved", JSON.stringify([{ id: "f1", label: "Old", query: Q }]));
    const down = createFrappeSavedFilters(client({ list: "fail" }), { user: "u@x", meta, fallback: "local" });
    expect((await down.list("Ticket")).map((f) => f.label)).toEqual(["Old"]);
    let user: string | undefined;
    const c = client({});
    const late = createFrappeSavedFilters(c, { user: () => user, meta, fallback: "local" });
    expect((await late.list("Ticket")).map((f) => f.label)).toEqual(["Old"]);
    expect(c.getList).not.toHaveBeenCalled();
    user = "u@x";
    await late.list("Ticket");
    expect(c.getList).toHaveBeenCalledWith("List Filter", expect.objectContaining({ or_filters: [["for_user", "=", "u@x"], ["for_user", "=", ""]] }));
  });
});

describe("rc.2 print, errors, toast, session", () => {
  it("R2.6 a queued print whose task_complete never comes stops waiting and says so (timeout)", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const off = vi.fn();
    const api = { download: vi.fn(), call: (async () => ({ message: { task_id: "task-7" } })) as never, getList: (async () => []) as never };
    render(<ThemeProvider defaultLanguage="ar" storageKeys={null}><FrappePrintDialog api={api as never} doctype="ToDo" names={["a"]} open onOpenChange={() => {}} subscribeTask={() => off} taskTimeoutMs={1000} /></ThemeProvider>);
    const dialog = await screen.findByRole("dialog");
    fireEvent.click(within(dialog).getByRole("checkbox", { name: ar.listPrintBackground }));
    fireEvent.click(within(dialog).getByRole("button", { name: ar.listBulkPrint }));
    expect(await within(dialog).findByText(ar.listPrintQueued)).toBeTruthy();
    await act(async () => { vi.advanceTimersByTime(1100); });
    expect(await within(dialog).findByText(ar.listPrintTimeout)).toBeTruthy();
    expect(off).toHaveBeenCalledTimes(1);
  });

  it("R2.7 the package's own errors read in Arabic (No metadata …); English keeps its text", async () => {
    const c = createFrappeClient({ transport: async () => ({ docs: [] }) });
    const err = (await c.getMeta("Sear SLA Policy").catch((e) => e)) as FrappeError;
    expect(err.messageKey).toBe("feNoMetadata");
    render(<ThemeProvider defaultLanguage="ar" storageKeys={null}><FrappeErrorState error={err} /></ThemeProvider>);
    expect(screen.getByRole("alert").textContent).toContain('لا توجد بيانات تعريف لـ "Sear SLA Policy"');
    cleanup();
    render(<ThemeProvider defaultLanguage="en" storageKeys={null}><FrappeErrorState error={err} /></ThemeProvider>);
    expect(screen.getByRole("alert").textContent).toContain('No metadata for "Sear SLA Policy"');
  });

  it("R2.8 Toaster cardColors (opt-in) sets sonner's colour variables to the card tokens; default none", async () => {
    const { unmount } = render(<ThemeProvider defaultTheme="dark" storageKeys={null}><Toaster cardColors /></ThemeProvider>);
    act(() => { toast("Saved"); });
    await waitFor(() => expect(document.querySelector("[data-sonner-toaster]")).toBeTruthy());
    expect((document.querySelector("[data-sonner-toaster]") as HTMLElement).style.getPropertyValue("--normal-bg")).toBe("hsl(var(--card))");
    unmount();
    render(<ThemeProvider storageKeys={null}><Toaster /></ThemeProvider>);
    act(() => { toast("Saved again"); });
    await waitFor(() => expect(document.querySelector("[data-sonner-toaster]")).toBeTruthy());
    expect((document.querySelector("[data-sonner-toaster]") as HTMLElement).style.getPropertyValue("--normal-bg")).toBe("");
  });

  it("R2.9 D-13: with onSessionExpired, a 403 after the user_id cookie turned Guest counts as an expired session", async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const expired = vi.fn();
    render(<FrappeProvider client={createFrappeClient({ transport: async () => ({}) })} queryClient={qc} session={{ user: "u@x", roles: ["System Manager"] }} onSessionExpired={expired}><span /></FrappeProvider>);
    await qc.fetchQuery({ queryKey: ["a"], queryFn: async () => { throw new FrappeError("No permission", 403, "PermissionError"); } }).catch(() => {});
    expect(expired).not.toHaveBeenCalled(); // still signed in: a real permission error
    document.cookie = "user_id=Guest";
    await qc.fetchQuery({ queryKey: ["b"], queryFn: async () => { throw new FrappeError("No permission", 403, "PermissionError"); } }).catch(() => {});
    await waitFor(() => expect(expired).toHaveBeenCalledTimes(1));
  });
});
