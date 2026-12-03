/**
 * 0.11.0 final acceptance — DEDUP M1: the canonical fail-closed permission helpers (`permitted`, `onlyPermitted`,
 * `hasPermittedActions`), `usePermissions().permitted` / `known` while the meta loads, and the Frappe query cache
 * dropped when the session user changes on the same query client (owner task §5.1, §5.2, §5.5).
 */
import { afterEach, describe, expect, it } from "vitest";
import * as React from "react";
import { cleanup, render, renderHook } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import { createFrappeClient } from "../src/frappe/client";
import { FrappeProvider } from "../src/frappe/FrappeProvider";
import { frappeKeys, type DocTypeMeta, type FrappeDoc, type MetaBundle } from "../src/frappe/contract";
import { usePermissions } from "../src/frappe/hooks";
import { hasPermittedActions, onlyPermitted, permitted } from "../src/frappe/services";
import * as frappeEntry from "../src/frappe";
import { visibleActions } from "../src/lib/actions";

afterEach(cleanup);

const META: DocTypeMeta = { name: "Deal", permissions: [{ role: "Sales User", permlevel: 0, read: 1, write: 1 }], fields: [{ fieldname: "amount", fieldtype: "Currency" }] };
const bundle: MetaBundle = { doctype: "Deal", meta: META, children: {} };

describe("permitted (fail closed)", () => {
  it("true only when known AND granted exactly", () => {
    expect(permitted({ write: true }, "write")).toBe(true);
    expect(permitted({ read: true }, "write")).toBe(false); // never infers write from read
    expect(permitted(undefined, "read")).toBe(false);
    expect(permitted(null, "read")).toBe(false);
    expect(permitted({}, "read")).toBe(false);
    expect(permitted({ write: "1" as unknown as boolean }, "write")).toBe(false);
  });
  it("rights per permlevel and lists", () => {
    expect(permitted([{ read: true }, { write: true }], "write", 1)).toBe(true);
    expect(permitted([{ read: true }], "write", 1)).toBe(false);
    expect(permitted({ write: true }, "write", 1)).toBe(false); // level-0 rights say nothing about level 1
    expect(permitted({ write: true, submit: true }, ["write", "submit"])).toBe(true);
    expect(permitted({ write: true }, ["write", "submit"])).toBe(false);
    expect(permitted({ write: true }, [])).toBe(false);
  });
  it("a usePermissions-shaped result: known false ⇒ nothing", () => {
    expect(permitted({ levels: [{ write: true }], known: true }, "write")).toBe(true);
    expect(permitted({ levels: [{ write: true }], known: false }, "write")).toBe(false);
    expect(permitted({ levels: undefined }, "read")).toBe(false);
  });
});

describe("onlyPermitted delegates to the one generic filter", () => {
  const items = [
    { id: "edit", perm: "write" as const },
    { id: "sep", type: "separator" },
    { id: "delete", perm: "delete" as const },
    { id: "print", perm: "print" as const, disabled: true },
    { id: "help" },
  ];
  it("resolves perm against rights, keeps disabled, trims separators", () => {
    expect(onlyPermitted(items, { write: true }).map((i) => i.id)).toEqual(["edit", "sep", "help"]);
    expect(onlyPermitted(items, { delete: true }).map((i) => i.id)).toEqual(["delete", "help"]); // no leading separator
    expect(onlyPermitted(items, { write: true, print: true }).map((i) => i.id)).toEqual(["edit", "sep", "print", "help"]);
  });
  it("no rights / unknown rights ⇒ every perm-gated item dropped", () => {
    expect(onlyPermitted(items).map((i) => i.id)).toEqual(["help"]);
    expect(onlyPermitted(items, null).map((i) => i.id)).toEqual(["help"]);
    expect(onlyPermitted(items, { levels: [{ write: true, delete: true }], known: false }).map((i) => i.id)).toEqual(["help"]);
  });
  it("an explicit permitted is AND-ed with perm; items without either follow visibleActions", () => {
    const r = onlyPermitted([{ id: "a", perm: "write" as const, permitted: false }, { id: "b", permitted: true }, { id: "c", permitted: null }], { write: true });
    expect(r.map((i) => i.id)).toEqual(["b"]);
    const plain = [{ id: "x", permitted: true }, { id: "y", hidden: true }];
    expect(onlyPermitted(plain)).toEqual(visibleActions(plain));
  });
  it("groups whose items are all unpermitted are dropped (and the trigger with them)", () => {
    const groups = [{ id: "g1", items: [{ id: "a", perm: "delete" as const }, { id: "b", perm: "cancel" as const }] }, { id: "g2", items: [{ id: "c", perm: "read" as const }] }];
    expect(onlyPermitted(groups, { read: true }).map((g) => g.id)).toEqual(["g2"]);
    expect(hasPermittedActions(groups, { write: true })).toBe(false);
    expect(hasPermittedActions(groups, { read: true })).toBe(true);
    expect(hasPermittedActions(groups)).toBe(false);
    expect(hasPermittedActions([])).toBe(false);
  });
  it("does not mutate its input", () => {
    const input = [{ id: "a", perm: "write" as const }];
    onlyPermitted(input, { write: true });
    expect(input[0]).toEqual({ id: "a", perm: "write" });
  });
  it("is public from @solvfast/ui/frappe", () => {
    expect(frappeEntry.permitted).toBe(permitted);
    expect(frappeEntry.onlyPermitted).toBe(onlyPermitted);
    expect(frappeEntry.hasPermittedActions).toBe(hasPermittedActions);
  });
});

function wrap(session: { user: string; roles?: string[] } | undefined) {
  const client = createFrappeClient({ transport: async () => ({}) });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return ({ children }: { children: React.ReactNode }) => (
    <ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}>
      <QueryClientProvider client={qc}><FrappeProvider client={client} session={session}>{children}</FrappeProvider></QueryClientProvider>
    </ThemeProvider>
  );
}

describe("usePermissions: unknown ⇒ no mutation", () => {
  const doc = { doctype: "Deal", name: "D-1", owner: "u@x", docstatus: 0 } as FrappeDoc;
  it("meta not loaded yet: known false, permitted false (even with roles)", () => {
    const { result } = renderHook(() => usePermissions(undefined, doc, undefined), { wrapper: wrap({ user: "u@x", roles: ["Sales User"] }) });
    expect(result.current.known).toBe(false);
    expect(result.current.permitted?.("read")).toBe(false);
    expect(permitted(result.current, "write")).toBe(false);
  });
  it("meta loaded with roles: known, permitted follows the rights", () => {
    const { result } = renderHook(() => usePermissions(bundle, doc, { permissions: { read: 1, write: 1 } } as never), { wrapper: wrap({ user: "u@x", roles: ["Sales User"] }) });
    expect(result.current.known).toBe(true);
    expect(result.current.permitted?.("write")).toBe(true);
    expect(result.current.permitted?.("delete")).toBe(false);
    expect(permitted(result.current, "write")).toBe(true);
  });
  it("no roles and no docinfo: rule-9 denial, permitted false", () => {
    const { result } = renderHook(() => usePermissions(bundle, doc, undefined), { wrapper: wrap({ user: "u@x" }) });
    expect(result.current.known).toBe(false);
    expect(result.current.permitted?.("read")).toBe(false);
  });
  it("another record's docinfo is never reused: rights follow the doc/docinfo passed", () => {
    const w = wrap({ user: "u@x" });
    const a = renderHook(({ d, i }) => usePermissions(bundle, d, i), { wrapper: w, initialProps: { d: doc, i: { permissions: { read: 1, write: 1 } } as never } });
    expect(a.result.current.permitted?.("write")).toBe(true);
    a.rerender({ d: { ...doc, name: "D-2" }, i: undefined as never });
    expect(a.result.current.permitted?.("write")).toBe(false);
  });
  it("the Administrator is known without meta (server grants everything) but has only read until the meta loads", () => {
    const { result } = renderHook(() => usePermissions(undefined, doc, undefined), { wrapper: wrap({ user: "Administrator" }) });
    expect(result.current.known).toBe(true);
    expect(result.current.permitted?.("write")).toBe(false);
  });
});

describe("FrappeProvider: the Frappe cache does not leak across users", () => {
  function App({ qc, user }: { qc: QueryClient; user: string }) {
    const client = React.useMemo(() => createFrappeClient({ transport: async () => ({}) }), []);
    return (
      <ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}>
        <QueryClientProvider client={qc}><FrappeProvider client={client} session={{ user, roles: ["All"] }}><span>x</span></FrappeProvider></QueryClientProvider>
      </ThemeProvider>
    );
  }
  it("drops sf-frappe entries when the session user changes; keeps them on a re-render and keeps the app's own keys", () => {
    const qc = new QueryClient();
    qc.setQueryData(frappeKeys.docinfo("Deal", "D-1"), { permissions: { write: 1 } });
    qc.setQueryData(["app", "own"], 1);
    const r = render(<App qc={qc} user="a@x" />);
    r.rerender(<App qc={qc} user="a@x" />);
    expect(qc.getQueryData(frappeKeys.docinfo("Deal", "D-1"))).toBeTruthy();
    r.rerender(<App qc={qc} user="b@x" />);
    expect(qc.getQueryData(frappeKeys.docinfo("Deal", "D-1"))).toBeUndefined();
    expect(qc.getQueryData(["app", "own"])).toBe(1);
  });
});

import { fieldDisplayStatus } from "../src/frappe/services";
describe("fieldDisplayStatus without rights (security compatibility change)", () => {
  it("unknown rights never make a field editable", () => {
    expect(fieldDisplayStatus({ fieldname: "amount", fieldtype: "Currency" }, undefined, undefined)).toBe("Read");
    expect(fieldDisplayStatus({ fieldname: "amount", fieldtype: "Currency", hidden: 1 }, undefined, undefined)).toBe("None");
    expect(fieldDisplayStatus({ fieldname: "amount", fieldtype: "Currency" }, undefined, [{ write: true, read: true }])).toBe("Write");
  });
});

import { act, waitFor } from "@testing-library/react";
import { useDocInfo } from "../src/frappe/hooks";
import { invalidateListAndCount } from "../src/frappe/services/cache";
describe("FrappeProvider: a MOUNTED docinfo query after a user change", () => {
  it("never shows the previous user's docinfo; refetches for the new user", async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    let user = "a@x";
    let calls = 0;
    const seen: (string | undefined)[] = [];
    function Probe() {
      const q = useDocInfo("Deal", "D-1");
      const owner = (q.data?.permissions as Record<string, unknown> | undefined)?.who as string | undefined;
      seen.push(owner);
      return <span data-testid="who">{owner ?? "-"}</span>;
    }
    function App({ u }: { u: string }) {
      const client = React.useMemo(() => createFrappeClient({ transport: async () => { calls++; return { docinfo: { permissions: { who: user, write: user === "a@x" ? 1 : 0 } } }; } }), []);
      return (
        <ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}>
          <QueryClientProvider client={qc}><FrappeProvider client={client} session={{ user: u, roles: ["All"] }}><Probe /></FrappeProvider></QueryClientProvider>
        </ThemeProvider>
      );
    }
    const r = render(<App u="a@x" />);
    await waitFor(() => expect(r.getByTestId("who").textContent).toBe("a@x"));
    const before = calls;
    user = "b@x";
    seen.length = 0;
    await act(async () => { r.rerender(<App u="b@x" />); });
    await waitFor(() => expect(r.getByTestId("who").textContent).toBe("b@x"));
    expect(calls).toBeGreaterThan(before);
    // after the effect ran, a@x's docinfo is never rendered again (at most the render that triggered the reset)
    const firstReset = seen.findIndex((s) => s !== "a@x");
    expect(seen.slice(firstReset).includes("a@x")).toBe(false);
  });
});

describe("invalidateListAndCount (the one list/count invalidation rule)", () => {
  it("with a doctype: that DocType's list and count only; without: every Frappe list and count", async () => {
    const qc = new QueryClient();
    const keys = [frappeKeys.list("A"), frappeKeys.count("A"), frappeKeys.list("B"), frappeKeys.count("B"), frappeKeys.doc("A", "1")];
    for (const k of keys) qc.setQueryData(k, 1);
    const stale = () => keys.map((k) => qc.getQueryState(k)?.isInvalidated);
    await invalidateListAndCount(qc, "A");
    expect(stale()).toEqual([true, true, false, false, false]);
    await invalidateListAndCount(qc);
    expect(stale()).toEqual([true, true, true, true, false]);
  });
});
