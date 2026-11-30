// Round 3 (RESPLIST M1): NavigationAdapter, Back, URL list state (src/navigation, src/frappe/list/urlListState.ts).
// jsdom's History API (same-origin http://localhost:3000); traversal (back) is asynchronous there, as in browsers.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { act, cleanup, render, renderHook } from "@testing-library/react";
import {
  NAV_DEPTH_KEY, NavigationProvider, createBrowserNavigationAdapter, createRouterNavigationAdapter, listSignature, listStateToSearch,
  parseUrlListState, readNavDepth, resolveInAppHref, safeInAppHref, simpleUrlFilterCodec, useBackAction, useNavigation, useUrlListState,
  type NavigationAdapter,
} from "../src";
import { buildFrappeListMeta, frappeUrlFilterCodec, type DocMeta } from "../src/frappe";
import { defaultMessages } from "../src/theme/messages";

const ORIGIN = window.location.origin;
const settle = () => new Promise((r) => setTimeout(r, 30));
const reset = (path = "/") => { window.history.replaceState(null, "", path); };
beforeEach(() => { reset("/"); vi.spyOn(console, "warn").mockImplementation(() => {}); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe("readNavDepth / in-app href safety", () => {
  it("reads the package counter, else a router's index; anything else is depth 0", () => {
    expect(readNavDepth({ [NAV_DEPTH_KEY]: 3 })).toBe(3);
    expect(readNavDepth({ usr: null, key: "a", idx: 2 })).toBe(2); // React Router 6/7
    expect(readNavDepth({ __TSR_index: 1 })).toBe(1);
    for (const s of [null, undefined, "x", { idx: -1 }, { idx: "2" }, { [NAV_DEPTH_KEY]: NaN }]) expect(readNavDepth(s)).toBe(0);
  });
  it("only same-origin http(s) URLs inside basePath are in-app; the fallback never leaves the app", () => {
    const here = `${ORIGIN}/sear/tickets?status=Open`;
    expect(resolveInAppHref("/sear/tickets/T-1", here, "/sear")).toBe("/sear/tickets/T-1");
    expect(resolveInAppHref("T-2", `${ORIGIN}/sear/tickets/`, "/sear")).toBe("/sear/tickets/T-2");
    expect(resolveInAppHref("?status=Closed", here, "/sear")).toBe("/sear/tickets?status=Closed");
    for (const bad of ["https://evil.example/x", "//evil.example/sear", "javascript:alert(1)", "data:text/html,x", "/app/todo", "/searx", "mailto:a@b.c"]) {
      expect(resolveInAppHref(bad, here, "/sear")).toBeNull();
      expect(safeInAppHref(bad, here, "/sear")).toBe("/sear");
    }
    expect(safeInAppHref(undefined, here, "/sear/")).toBe("/sear");
    expect(safeInAppHref("https://evil.example", here)).toBe("/");
    expect(safeInAppHref("/sear", here, "/sear")).toBe("/sear");
  });
});

describe("createBrowserNavigationAdapter — in-app depth counter in history.state", () => {
  it("writes nothing until it navigates; push = depth + 1; replace keeps the depth and the router's keys; canGoBack follows", async () => {
    window.history.replaceState({ usr: { a: 1 }, key: "k0" }, "", "/sear/list");
    const nav = createBrowserNavigationAdapter({ basePath: "/sear" });
    expect(window.history.state).toEqual({ usr: { a: 1 }, key: "k0" }); // creating an adapter has no side effect
    expect(nav.canGoBack()).toBe(false);
    const seen = vi.fn();
    const off = nav.subscribe(seen);
    const len = window.history.length;
    nav.navigate("/sear/list/T-1");
    expect(window.history.length).toBe(len + 1);
    expect(nav.getLocation().pathname).toBe("/sear/list/T-1");
    expect(readNavDepth(window.history.state)).toBe(1);
    expect(nav.canGoBack()).toBe(true);
    nav.navigate("?tab=details", { replace: true });
    expect(window.history.state).toMatchObject({ [NAV_DEPTH_KEY]: 1, __sfNavFrom: "/sear/list" });
    expect(window.history.length).toBe(len + 1);
    expect(nav.getLocation()).toEqual({ pathname: "/sear/list/T-1", search: "?tab=details", hash: "" });
    expect(readNavDepth(window.history.state)).toBe(1);
    expect(seen).toHaveBeenCalledTimes(2);
    nav.back();
    await settle();
    expect(nav.getLocation().pathname).toBe("/sear/list");
    expect(nav.canGoBack()).toBe(false);
    expect(seen).toHaveBeenCalledTimes(3); // popstate
    off();
  });
  it("refuses other origins, script URLs and paths outside basePath (the URL does not change)", () => {
    window.history.replaceState(null, "", "/sear/list");
    const nav = createBrowserNavigationAdapter({ basePath: "/sear" });
    const len = window.history.length;
    for (const bad of ["https://evil.example/", "javascript:void(0)", "/desk/app", "//evil.example/sear"]) nav.navigate(bad);
    expect(window.history.length).toBe(len);
    expect(window.location.pathname).toBe("/sear/list");
  });
  it("an entry pushed from outside basePath (same origin) is not an in-app Back", () => {
    window.history.replaceState({ [NAV_DEPTH_KEY]: 1, __sfNavFrom: "/desk/app" }, "", "/sear/list");
    expect(createBrowserNavigationAdapter({ basePath: "/sear" }).canGoBack()).toBe(false);
    expect(createBrowserNavigationAdapter().canGoBack()).toBe(true); // no basePath: the whole origin is the app
  });
  it("the counter survives a reload (history.state is kept) — a fresh adapter on the same entry still can go back", () => {
    window.history.replaceState(null, "", "/a");
    createBrowserNavigationAdapter().navigate("/b");
    const after = createBrowserNavigationAdapter(); // what a refresh does: new JS, same history entry
    expect(after.canGoBack()).toBe(true);
  });
});

describe("createRouterNavigationAdapter", () => {
  it("navigates through the router (basename stripped), reads Back from the history", () => {
    window.history.replaceState(null, "", "/sear/list");
    const routed: [string, boolean][] = [];
    const nav = createRouterNavigationAdapter({ basePath: "/sear", navigate: (h, o) => { routed.push([h, o.replace]); } });
    nav.navigate("/sear/list/T-9");
    nav.navigate("?status=Open", { replace: true });
    nav.navigate("https://evil.example/");
    expect(routed).toEqual([["/list/T-9", false], ["/list?status=Open", true]]);
    expect(nav.canGoBack()).toBe(false);
  });
});

describe("NavigationProvider / useNavigation / useBackAction", () => {
  const wrap = (adapter: NavigationAdapter, basePath?: string) => ({ children }: { children: React.ReactNode }) => <NavigationProvider adapter={adapter} basePath={basePath}>{children}</NavigationProvider>;
  it("useNavigation is null without a provider (components keep their behaviour)", () => {
    expect(renderHook(() => useNavigation()).result.current).toBeNull();
  });
  it("at the app's first entry Back opens the fallback with replace (no loop); a bad fallback becomes the app root", () => {
    window.history.replaceState(null, "", "/sear/tickets/T-1");
    const nav = createBrowserNavigationAdapter({ basePath: "/sear" });
    const len = window.history.length;
    const { result, rerender } = renderHook(({ fb }) => useBackAction({ fallbackHref: fb }), { initialProps: { fb: "/sear/tickets?status=Open" }, wrapper: wrap(nav, "/sear") });
    expect(result.current.canGoBack).toBe(false);
    act(() => result.current.goBack());
    expect(window.location.pathname + window.location.search).toBe("/sear/tickets?status=Open");
    expect(window.history.length).toBe(len);
    rerender({ fb: "https://evil.example/phish" });
    act(() => result.current.goBack());
    expect(window.location.origin).toBe(ORIGIN);
    expect(window.location.pathname).toBe("/sear");
  });
  it("after an in-app navigation Back is one history step, and canGoBack re-renders", async () => {
    window.history.replaceState(null, "", "/sear/list");
    const nav = createBrowserNavigationAdapter({ basePath: "/sear" });
    const { result } = renderHook(() => useBackAction({ fallbackHref: "/sear" }), { wrapper: wrap(nav, "/sear") });
    act(() => nav.navigate("/sear/list/T-1"));
    expect(result.current.canGoBack).toBe(true);
    await act(async () => { result.current.goBack(); await settle(); });
    expect(window.location.pathname).toBe("/sear/list");
    expect(result.current.canGoBack).toBe(false);
  });
});

const en = (k: keyof typeof defaultMessages.en) => defaultMessages.en[k];
const TASK = {
  name: "Task", title_field: "subject", search_fields: "subject", sort_field: "modified", sort_order: "DESC",
  fields: [
    { fieldname: "subject", label: "Subject", fieldtype: "Data", in_list_view: 1 },
    { fieldname: "status", label: "Status", fieldtype: "Select", options: "Open\nWorking\nCompleted", in_list_view: 1 },
    { fieldname: "priority", label: "Priority", fieldtype: "Select", options: "Low\nMedium\nHigh" },
    { fieldname: "page", label: "Page", fieldtype: "Int" },
  ],
} as unknown as DocMeta;

describe("URL list state — format, bounds, history policy", () => {
  const meta = buildFrappeListMeta(TASK, en);
  const codec = frappeUrlFilterCodec(meta);
  it("Frappe codec: Desk's filter pairs + _q/_sort/_view/_page/_size; the app's own params are kept, in order", () => {
    const s = listStateToSearch({
      query: { conjunction: "and", conditions: [{ id: "a", field: "status", operator: "equals", value: "Open" }, { id: "b", field: "priority", operator: "not_equals", value: "Low" }] },
      search: "visa", sort: { key: "modified", dir: "asc" }, view: "report", page: 2, pageSize: 100,
    }, "?tab=mine&status=Closed", codec);
    const p = new URLSearchParams(s);
    expect([...p.keys()]).toEqual(["tab", "status", "priority", "_q", "_sort", "_view", "_page", "_size"]);
    expect(p.get("priority")).toBe('["!=","Low"]');
    expect(p.get("_page")).toBe("3");
    const back = parseUrlListState(s, codec, undefined, { views: ["list", "report"] });
    expect(back.query.conditions.map(({ field, operator, value }) => [field, operator, value])).toEqual([["status", "equals", "Open"], ["priority", "not_equals", "Low"]]);
    expect(back).toMatchObject({ search: "visa", sort: { key: "modified", dir: "asc" }, view: "report", page: 2, pageSize: 100 });
    expect(back.ignored).toEqual(["tab"]); // Desk's reading: a key that is not a field is reported (and never sent)
  });
  it("defaults are not written (a plain list keeps a plain URL); an omitted part keeps its current value", () => {
    expect(listStateToSearch({ query: { conjunction: "and", conditions: [] }, search: "", sort: { key: "modified", dir: "desc" }, view: "list", page: 0, pageSize: 20 }, "", codec, { defaults: { sort: { key: "modified", dir: "desc" }, pageSize: 20 } })).toBe("");
    expect(listStateToSearch({ page: 1 }, "?status=Open&_q=x", codec)).toBe("?status=Open&_q=x&_page=2");
  });
  it("a fieldname that collides with a list key (`page`) stays a filter; reserved keys are underscore-prefixed", () => {
    const st = parseUrlListState("?page=5&_page=2", codec);
    expect(st.query.conditions.map((c) => [c.field, c.value])).toEqual([["page", "5"]]);
    expect(st.page).toBe(1);
  });
  it("bounds: unknown filter keys, unknown sort fields, bad views / pages / sizes and huge searches are ignored", () => {
    const st = parseUrlListState(`?bogus=1&_sort=${encodeURIComponent("name) or 1=1 asc")}&_view=<script>&_page=0&_size=999999&_q=${"x".repeat(201)}`, codec, undefined, { views: ["list"] });
    expect(st).toMatchObject({ search: "", sort: null, view: null, page: 0, pageSize: null });
    expect(st.ignored).toEqual(["bogus", "_q", "_sort", "_view", "_page", "_size"]);
    expect(parseUrlListState("?_sort=secret_field%20asc", codec).sort).toBeNull(); // not a field of the DocType
    expect(parseUrlListState("?_view=kanban", codec, undefined, { views: ["list", "report"] }).view).toBeNull();
  });
  it("an OR query is not writable: its filter parameters are removed, the rest stays", () => {
    const s = listStateToSearch({ query: { conjunction: "or", conditions: [{ id: "a", field: "status", operator: "equals", value: "Open" }, { id: "b", field: "status", operator: "equals", value: "Working" }] } }, "?status=Closed&_q=x&tab=1", codec);
    expect(s).toBe("?tab=1&_q=x");
  });
  it("listSignature ignores order and the app's params", () => {
    expect(listSignature("?tab=1&status=Open&_q=a", codec)).toBe(listSignature("?_q=a&status=Open&tab=2", codec));
  });
  it("simpleUrlFilterCodec (client lists): known fields only", () => {
    const c = simpleUrlFilterCodec(["status", "owner"]);
    const st = parseUrlListState('?status=Open&owner=["like","sara"]&evil=1&status=[oops]', c);
    expect(st.query.conditions.map(({ field, operator, value }) => [field, operator, value])).toEqual([["status", "equals", "Open"], ["owner", "like", "sara"]]);
    expect(st.ignored).toEqual(["status"]);
  });
});

describe("useUrlListState — replace for refinements, push for new lists, generation on Back / Forward only", () => {
  const meta = buildFrappeListMeta(TASK, en);
  const codec = frappeUrlFilterCodec(meta);
  it("refinements replace (no history spam); push adds one entry; own writes do not bump the generation; Back does", async () => {
    window.history.replaceState(null, "", "/sear/tasks");
    const nav = createBrowserNavigationAdapter({ basePath: "/sear" });
    const wrapper = ({ children }: { children: React.ReactNode }) => <NavigationProvider adapter={nav} basePath="/sear">{children}</NavigationProvider>;
    const { result } = renderHook(() => useUrlListState({ codec, views: ["list", "report"] }), { wrapper });
    const len = window.history.length;
    act(() => result.current.write({ search: "v" }));
    act(() => result.current.write({ search: "vi" }));
    act(() => result.current.write({ query: { conjunction: "and", conditions: [{ id: "a", field: "status", operator: "equals", value: "Open" }] } }));
    act(() => result.current.write({ sort: { key: "subject", dir: "asc" }, page: 1 }));
    expect(window.history.length).toBe(len);
    expect(window.location.search).toBe("?status=Open&_q=vi&_sort=subject+asc&_page=2");
    expect(result.current.generation).toBe(0);
    expect(result.current.state).toMatchObject({ search: "vi", page: 1, sort: { key: "subject", dir: "asc" } });
    const depth = readNavDepth(window.history.state);
    act(() => result.current.write({ view: "report", page: 0 }, { push: true }));
    expect(readNavDepth(window.history.state)).toBe(depth + 1); // one new entry (length may not grow: forward entries are dropped)
    expect(result.current.generation).toBe(0);
    await act(async () => { window.history.back(); await settle(); });
    expect(window.location.search).toBe("?status=Open&_q=vi&_sort=subject+asc&_page=2");
    expect(result.current.generation).toBe(1);
    expect(result.current.state?.view).toBeNull();
    await act(async () => { window.history.forward(); await settle(); });
    expect(result.current.state?.view).toBe("report");
    expect(result.current.generation).toBe(2);
    expect(result.current.hrefFor({ page: 4 })).toBe("/sear/tasks?status=Open&_q=vi&_sort=subject+asc&_view=report&_page=5");
  });
  it("StrictMode: own writes never bump the generation; one Back bumps it exactly once", async () => {
    window.history.replaceState(null, "", "/s/t");
    const nav = createBrowserNavigationAdapter();
    const wrapper = ({ children }: { children: React.ReactNode }) => <React.StrictMode><NavigationProvider adapter={nav}>{children}</NavigationProvider></React.StrictMode>;
    const { result } = renderHook(() => useUrlListState({ codec }), { wrapper });
    act(() => result.current.write({ search: "a" }, { push: true }));
    act(() => result.current.write({ search: "ab" }));
    act(() => result.current.write({ page: 2 }));
    expect(result.current.generation).toBe(0);
    await act(async () => { window.history.back(); await settle(); });
    expect(window.location.search).toBe("");
    expect(result.current.generation).toBe(1);
    await act(async () => { window.history.forward(); await settle(); });
    expect(result.current.generation).toBe(2);
    expect(result.current.state).toMatchObject({ search: "ab", page: 2 });
  });
  it("without a codec (meta loading) nothing is read; disabled writes nothing and touches no history state", () => {
    window.history.replaceState(null, "", "/x?status=Open");
    const a = renderHook(() => useUrlListState({ codec: null }));
    expect(a.result.current.state).toBeUndefined();
    const b = renderHook(() => useUrlListState({ codec, enabled: false }));
    act(() => b.result.current.write({ search: "zzz" }));
    expect(window.location.search).toBe("?status=Open");
    expect(window.history.state).toBeNull();
  });
  it("renders under a component tree (smoke)", () => {
    const Probe = () => { const u = useUrlListState({ codec }); return <span data-testid="s">{u.state?.query.conditions.length ?? -1}</span>; };
    window.history.replaceState(null, "", "/x?status=Open&priority=High");
    const { getByTestId } = render(<Probe />);
    expect(getByTestId("s").textContent).toBe("2");
  });
});
