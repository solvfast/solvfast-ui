/**
 * rc.4 DSGAPS milestone 1 (level 1 DS API + level 3 simulator/jsdom; nothing here ran against a real site):
 *  R4G.1 FrappeRecordMenu onError claims a refusal (nothing under the trigger) / unclaimed stays printed; "New {0}" translated
 *  R4G.2 translateDoctypeNames: text nodes only, links kept, whole words, longest first
 *  R4G.3 FrappeErrorState shows business DocType names (prop, FrappeDoctypeNames context, none = unchanged)
 *  R4G.4 traceback role contract: tracebackRoleCheck + provider; developer mode alone never shows it
 *  R4G.5 createRefusalDialogs: dialog by kind, once, Not permitted + _error_message, labels, withRefusalDialogs quiet copy
 *  R4G.6 connectFrappeRealtime: served script loaded once, namespace, hub on connect, withdrawn on reconnect_failed
 *  R4G.7 createUserPrefs: stock methods, no duplicate writes, guests write nothing, bootThemePreference
 *  R4G.8 quickEntryFields exported from the ./frappe entry
 */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import { createFrappeClient, FrappeError } from "../src/frappe/client";
import { FrappeProvider } from "../src/frappe/FrappeProvider";
import type { DocPerm, DocTypeMeta, FrappeDoc, MetaBundle } from "../src/frappe/contract";
import { createFixtureTransport, type FixtureTransport, type SimulatedPermissions } from "../src/frappe/testing";
import * as frappeEntry from "../src/frappe";
import {
  FrappeRecordMenu, FrappeErrorState, FrappeDoctypeNames, translateDoctypeNames, createRefusalDialogs, tracebackRoleCheck,
  DEFAULT_TRACEBACK_ROLES, connectFrappeRealtime, frappeRealtimeOrigin, resetFrappeRealtimeForTests, createUserPrefs,
  bootThemePreference, useFrappeApi,
} from "../src/frappe";

beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  const proto = Element.prototype as unknown as Record<string, unknown>;
  for (const m of ["scrollIntoView", "setPointerCapture", "releasePointerCapture"]) proto[m] ??= () => {};
  proto.hasPointerCapture ??= () => false;
});
afterEach(cleanup);

const ALL = { read: 1, write: 1, create: 1, delete: 1, select: 1, print: 1, email: 1, share: 1, report: 1, export: 1 } as const;
const SM: DocPerm = { role: "System Manager", permlevel: 0, ...ALL };
const NOTE: DocTypeMeta = {
  name: "SRF Note", autoname: "hash", title_field: "title",
  permissions: [SM, { role: "Sales User", permlevel: 0, read: 1, write: 1, create: 1, select: 1 }],
  fields: [{ fieldname: "title", fieldtype: "Data", label: "Title" }],
} as DocTypeMeta;
const bundle: MetaBundle = { doctype: "SRF Note", meta: NOTE, children: {} };
const T = "2026-11-02 09:00:00.000000";

function site(permissions: SimulatedPermissions) {
  return createFixtureTransport({
    meta: { "SRF Note": [NOTE] },
    docs: { "SRF Note": [{ doctype: "SRF Note", name: "N-1", title: "Call back", docstatus: 0, owner: "Administrator", modified: T, creation: T }] as FrappeDoc[] },
  }, { permissions });
}
function mount(t: FixtureTransport, ui: React.ReactElement, extra: Partial<React.ComponentProps<typeof FrappeProvider>> = {}) {
  const client = createFrappeClient({ transport: t, files: t.files });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const s = t.store.session ?? { user: "Administrator", roles: ["System Manager"] };
  return render(
    <QueryClientProvider client={qc}>
      <FrappeProvider client={client} queryClient={qc} session={s} serverMessages={false} {...extra}><ThemeProvider>{ui}</ThemeProvider></FrappeProvider>
    </QueryClientProvider>,
  );
}
async function openMenu() {
  fireEvent.keyDown(await screen.findByRole("button", { name: "Menu" }), { key: "Enter" });
  return screen.findByRole("menu");
}

describe("R4G.1 FrappeRecordMenu onError + translated New", () => {
  it("a claimed delete refusal prints nothing under the trigger; the host got the FrappeError", async () => {
    const t = site({ user: "lina@x.org", roles: ["Sales User"] });
    const onError = vi.fn(() => true);
    mount(t, <FrappeRecordMenu bundle={bundle} doc={t.store.docs.get("SRF Note")!.get("N-1")!} permissions={{ can: () => true }} onError={onError} />);
    fireEvent.click(within(await openMenu()).getByRole("menuitem", { name: /Delete/ }));
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(onError).toHaveBeenCalledTimes(1));
    const [err, item] = onError.mock.calls[0] as unknown as [unknown, { id: string }];
    expect(err).toBeInstanceOf(FrappeError);
    expect((err as FrappeError).kind).toBe("permission");
    expect(item.id).toBe("delete");
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByRole("alert")).toBeNull();
  });
  it("an unclaimed refusal (onError → false) is printed as before", async () => {
    const t = site({ user: "lina@x.org", roles: ["Sales User"] });
    const onError = vi.fn(() => false);
    mount(t, <FrappeRecordMenu bundle={bundle} doc={t.store.docs.get("SRF Note")!.get("N-1")!} permissions={{ can: () => true }} onError={onError} />);
    fireEvent.click(within(await openMenu()).getByRole("menuitem", { name: /Delete/ }));
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Delete" }));
    expect((await screen.findByRole("alert")).textContent).toMatch(/not allowed|permission/i);
    expect(onError).toHaveBeenCalledTimes(1);
  });
  it("'New {0}' names the DocType through the provider's translations", async () => {
    const t = site({ user: "sara@x.org", roles: ["System Manager"] });
    mount(t, <FrappeRecordMenu bundle={bundle} doc={t.store.docs.get("SRF Note")!.get("N-1")!} onNew={() => {}} />, { translations: { "SRF Note": "Note" } });
    const menu = await openMenu();
    expect(within(menu).getByRole("menuitem", { name: /^New Note/ })).toBeTruthy();
  });
});

describe("R4G.2 translateDoctypeNames", () => {
  const labels = { "SRF Lead": "Lead", "SRF Lead Type": "Lead Type", "SRF Contact": "Contact" };
  it("swaps text only; links and hrefs stay; longest name first; whole words only", () => {
    const html = 'Cannot delete SRF Lead Type X because it is linked with <a href="/app/srf-contact/SRF Contact-1">SRF Contact CONT-1</a>';
    const out = translateDoctypeNames(html, labels);
    expect(out).toContain("Cannot delete Lead Type X");
    expect(out).toContain('href="/app/srf-contact/SRF Contact-1"');
    expect(out).toContain(">Contact CONT-1</a>");
    expect(translateDoctypeNames("XSRF Lead and SRF Lead-2 stay", labels)).toBe("XSRF Lead and SRF Lead-2 stay");
    expect(translateDoctypeNames("No permission for SRF Lead", undefined)).toBe("No permission for SRF Lead");
  });
});

describe("R4G.3 FrappeErrorState business names", () => {
  const err = () => new FrappeError("No permission for SRF Note", 403, "PermissionError");
  const wrap = (ui: React.ReactElement, translations?: Record<string, string>) => render(
    <FrappeProvider serverMessages={false} translations={translations}><ThemeProvider>{ui}</ThemeProvider></FrappeProvider>,
  );
  it("explicit map, a list through the translations, the context; none = as sent", () => {
    const { unmount } = wrap(<FrappeErrorState error={err()} doctypeNames={{ "SRF Note": "Note" }} />);
    expect(screen.getByRole("alert").textContent).toContain("No permission for Note");
    unmount();
    const b = wrap(<FrappeErrorState error={err()} doctypeNames={["SRF Note"]} />, { "SRF Note": "ملاحظة" });
    expect(screen.getByRole("alert").textContent).toContain("No permission for ملاحظة");
    b.unmount();
    const c = wrap(<FrappeDoctypeNames labels={{ "SRF Note": "Note" }}><FrappeErrorState error={err()} /></FrappeDoctypeNames>);
    expect(screen.getByRole("alert").textContent).toContain("No permission for Note");
    c.unmount();
    wrap(<FrappeErrorState error={err()} />, { "SRF Note": "Note" });
    expect(screen.getByRole("alert").textContent).toContain("No permission for SRF Note");
  });
});

describe("R4G.4 traceback role contract", () => {
  const boom = () => new FrappeError("Boom", 500, "ZeroDivisionError", { traceback: "Traceback (most recent call last):\n  File x" });
  it("tracebackRoleCheck: Administrator user, the listed roles; nobody without a session; default = System Manager", () => {
    expect(DEFAULT_TRACEBACK_ROLES).toEqual(["System Manager"]);
    const sm = tracebackRoleCheck();
    expect(sm({ user: "Administrator", roles: [] })).toBe(true);
    expect(sm({ user: "a@x", roles: ["System Manager"] })).toBe(true);
    expect(sm({ user: "b@x", roles: ["Sales User"] })).toBe(false);
    expect(sm(undefined)).toBe(false);
    const sayr = tracebackRoleCheck(["System Manager", "Sayr Platform Administrator"]);
    expect(sayr({ user: "c@x", roles: ["Sayr Platform Administrator"] })).toBe(true);
    expect(sayr({ user: "d@x", roles: ["Sayr Builder"] })).toBe(false);
  });
  it("the provider offers 'Show traceback' only with developer mode AND an authorized role", () => {
    const cases: [boolean, string[], boolean][] = [[true, ["System Manager"], true], [true, ["Sales User"], false], [false, ["System Manager"], false]];
    for (const [dev, roles, shown] of cases) {
      const { unmount } = render(
        <FrappeProvider serverMessages={false} session={{ user: "u@x", roles }} developerMode={dev} canSeeTraceback={tracebackRoleCheck()}>
          <ThemeProvider><FrappeErrorState error={boom()} /></ThemeProvider>
        </FrappeProvider>,
      );
      expect(!!document.querySelector("[data-show-traceback]")).toBe(shown);
      unmount();
    }
  });
});

describe("R4G.5 createRefusalDialogs", () => {
  function Host({ r, children }: { r: ReturnType<typeof createRefusalDialogs>; children?: React.ReactNode }) {
    return <FrappeProvider><ThemeProvider><r.RefusalBridge />{children}</ThemeProvider></FrappeProvider>;
  }
  it("blocking kinds open the dialog once with business names; transient ones do not; no bridge → false", async () => {
    const r = createRefusalDialogs({ labels: { "SRF Contact": "Contact" } });
    const linked = new FrappeError("x", 417, "LinkExistsError", { messages: [{ message: "Cannot delete because SRF Contact C-1 is linked" }] });
    expect(r.refusalDialog(linked)).toBe(false); // nothing mounted yet
    render(<Host r={r} />);
    let shown = false;
    act(() => { shown = r.refusalDialog(linked); });
    expect(shown).toBe(true);
    expect((await screen.findByRole("dialog")).textContent).toContain("Cannot delete because Contact C-1 is linked");
    expect(r.refusalDialog(linked)).toBe(true);
    expect(r.shownInDialog(linked)).toBe(true);
    expect(r.isBlockingRefusal(new FrappeError("down", 0))).toBe(false);
    const fallback = vi.fn();
    r.notify(new FrappeError("down", 502), fallback);
    expect(fallback).toHaveBeenCalledTimes(1);
  });
  it("permission: 'Not permitted' with the remembered _error_message", () => {
    const r = createRefusalDialogs();
    const e = new FrappeError("plain", 403, "PermissionError");
    r.rememberBody(e, { _error_message: "<b>No permission</b> for Deal" });
    expect(r.refusalMessages(e, false)).toEqual([{ title: "Not permitted", indicator: "red", message: "<b>No permission</b> for Deal" }]);
  });
  it("withRefusalDialogs: a refused save opens the dialog and rejects with a quiet copy; Mandatory keeps the error; reads untouched", async () => {
    const r = createRefusalDialogs();
    render(<Host r={r} />);
    const dup = new FrappeError("Duplicate", 409, "DuplicateEntryError", { messages: [{ message: "Duplicate name" }] });
    const mand = new FrappeError("Missing", 417, "MandatoryError", { messages: [{ message: "Value missing" }] });
    const api = { saveDoc: vi.fn().mockRejectedValueOnce(dup).mockRejectedValueOnce(mand), getDoc: vi.fn(async () => ({ name: "x" })) };
    const w = r.withRefusalDialogs(api);
    let quiet: unknown;
    await act(async () => { quiet = await w.saveDoc({ doctype: "Deal" }).catch((e: unknown) => e); });
    expect(quiet).toBeInstanceOf(FrappeError);
    expect(quiet).not.toBe(dup);
    expect((quiet as FrappeError).message).toBe("");
    expect((quiet as FrappeError).kind).toBe("duplicate");
    let kept: unknown;
    await act(async () => { kept = await w.saveDoc({ doctype: "Deal" }).catch((e: unknown) => e); });
    expect(kept).toBe(mand);
    expect(await w.getDoc()).toEqual({ name: "x" });
  });
});

describe("R4G.6 connectFrappeRealtime", () => {
  afterEach(() => resetFrappeRealtimeForTests());
  it("origin rule (Desk get_host)", () => {
    const loc = { origin: "https://a.example", protocol: "https:", hostname: "a.example" };
    expect(frappeRealtimeOrigin({}, loc)).toBe("https://a.example");
    expect(frappeRealtimeOrigin({ devServer: true, socketioPort: 9001 }, loc)).toBe("https://a.example:9001");
    expect(frappeRealtimeOrigin({ origin: "https://rt.example" }, loc)).toBe("https://rt.example");
  });
  it("loads the served client once, connects to /<site> with credentials, hands the hub on connect, withdraws it on reconnect_failed; no site → nothing", async () => {
    const handlers: Record<string, (...a: unknown[]) => void> = {};
    const mgr: Record<string, (...a: unknown[]) => void> = {};
    const socket = { emit: vi.fn(), on: (e: string, l: (...a: unknown[]) => void) => { handlers[e] = l; }, off: vi.fn(), disconnect: vi.fn(), io: { on: (e: string, l: (...a: unknown[]) => void) => { mgr[e] = l; } } };
    let loaded = false;
    const io = vi.fn(() => socket);
    const loadScript = vi.fn(async () => { loaded = true; });
    const opts = { sitename: "site1", origin: "https://s.example", loadScript, getIo: () => (loaded ? io : undefined) };
    const onHub = vi.fn();
    const stop = connectFrappeRealtime(opts, onHub);
    await waitFor(() => expect(io).toHaveBeenCalled());
    expect(loadScript).toHaveBeenCalledWith("https://s.example/socket.io/socket.io.js");
    expect(io).toHaveBeenCalledWith("https://s.example/site1", { withCredentials: true, reconnectionAttempts: 3 });
    expect(onHub).not.toHaveBeenCalled();
    handlers.connect();
    expect(onHub).toHaveBeenCalledTimes(1);
    expect(onHub.mock.calls[0][0]).toBeTruthy();
    mgr.reconnect_failed();
    expect(onHub).toHaveBeenLastCalledWith(undefined);
    stop();
    expect(socket.disconnect).toHaveBeenCalled();
    const none = vi.fn();
    connectFrappeRealtime({ sitename: null, loadScript }, none)();
    expect(loadScript).toHaveBeenCalledTimes(1);
  });
});

describe("R4G.7 createUserPrefs", () => {
  it("writes language via set_value and theme via switch_theme, once per change; guests write nothing; failures roll back", async () => {
    const call = vi.fn(async () => ({}));
    const p = createUserPrefs({ call, user: "u@x", language: "en", deskTheme: "Light" });
    await p.saveLanguage("en");
    await p.saveTheme("light");
    expect(call).not.toHaveBeenCalled();
    await p.saveLanguage("ar");
    await p.saveTheme("auto");
    expect(call.mock.calls).toEqual([
      ["frappe.client.set_value", { doctype: "User", name: "u@x", fieldname: "language", value: "ar" }],
      ["frappe.core.doctype.user.user.switch_theme", { theme: "Automatic" }],
    ]);
    const guest = vi.fn(async () => ({}));
    await createUserPrefs({ call: guest, user: "Guest" }).saveLanguage("ar");
    expect(guest).not.toHaveBeenCalled();
    const bad = vi.fn(async () => { throw new Error("no"); });
    const onError = vi.fn();
    const q = createUserPrefs({ call: bad, user: "u@x", language: "en", onError });
    await q.saveLanguage("ar");
    await q.saveLanguage("ar");
    expect(bad).toHaveBeenCalledTimes(2);
    expect(onError).toHaveBeenCalledWith("language", expect.any(Error));
  });
  it("bootThemePreference: Dark / Automatic win; Light only without a browser choice", () => {
    expect(bootThemePreference("Dark", "light")).toBe("dark");
    expect(bootThemePreference("Automatic", "dark")).toBe("auto");
    expect(bootThemePreference("Light", null)).toBe("light");
    expect(bootThemePreference("Light", "dark")).toBeNull();
    expect(bootThemePreference(undefined, null)).toBeNull();
  });
});

describe("R4G.8 exports", () => {
  it("quickEntryFields is on the ./frappe entry", () => {
    expect(typeof (frappeEntry as Record<string, unknown>).quickEntryFields).toBe("function");
    expect(frappeEntry.quickEntryFields({ name: "X", quick_entry: 1, fields: [{ fieldname: "a", fieldtype: "Data", reqd: 1 }] } as DocTypeMeta).eligible).toBe(true);
    expect(typeof useFrappeApi).toBe("function");
  });
});
