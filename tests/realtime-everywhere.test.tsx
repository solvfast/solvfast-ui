// Realtime row refresh in every list (0.11.0-dev.10): the FrappeProvider's `realtime` reaches FrappeListView,
// `useFrappeList` + the Core ListView, the views (Report) and an app's own list (`useDoctypeRealtime`).
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import * as React from "react";
import { act, cleanup, configure, render, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ListView, ThemeProvider } from "../src";
import {
  FrappeListView, FrappeProvider, FrappeReportView, createFrappeClient, useDoctypeRealtime, useFrappeList,
  type FrappeTransport, type RealtimeEvent, type RealtimePort,
} from "../src/frappe";
import { createMockFrappe, type MockFrappe } from "../playground/src/demo/mock-frappe";

beforeAll(() => {
  configure({ asyncUtilTimeout: 5000 });
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  const proto = Element.prototype as unknown as Record<string, unknown>;
  for (const m of ["scrollIntoView", "setPointerCapture", "releasePointerCapture"]) proto[m] ??= () => {};
  proto.hasPointerCapture ??= () => false;
});
beforeEach(() => { localStorage.clear(); });
afterEach(() => { cleanup(); });

function port() {
  const handlers = new Map<string, Set<(e: RealtimeEvent) => void>>();
  const p: RealtimePort = {
    subscribeDoc: () => () => {},
    subscribeDoctype: (doctype, h) => {
      const set = handlers.get(doctype) ?? new Set();
      set.add(h); handlers.set(doctype, set);
      return () => { set.delete(h); };
    },
  };
  return {
    p,
    emit: (e: RealtimeEvent) => handlers.get(e.doctype ?? "")?.forEach((h) => h(e)),
    count: (doctype: string) => handlers.get(doctype)?.size ?? 0,
  };
}
const rowCalls = (m: MockFrappe) => m.calls.filter((c) => c.method === "frappe.desk.reportview.get").length;
const wait = (ms: number) => act(() => new Promise((r) => setTimeout(r, ms)));
const bodyRows = () => [...document.querySelectorAll<HTMLElement>("tbody tr")].filter((tr) => !tr.hasAttribute("aria-hidden") && tr.querySelectorAll("td").length > 1);

function mount(transport: FrappeTransport, realtime: RealtimePort | undefined, children: React.ReactNode) {
  const client = createFrappeClient({ transport });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}>
      <QueryClientProvider client={qc}><FrappeProvider client={client} realtime={realtime}>{children}</FrappeProvider></QueryClientProvider>
    </ThemeProvider>,
  );
}

describe("the provider's realtime reaches every list", () => {
  it("FrappeListView refreshes without its own realtime prop; realtime={false} opts out", async () => {
    const mock = createMockFrappe(); const rt = port();
    mount(mock.transport, rt.p, <FrappeListView doctype="ToDo" storage={null} />);
    await waitFor(() => expect(bodyRows()).toHaveLength(20));
    expect(rt.count("ToDo")).toBe(1);
    const before = rowCalls(mock);
    rt.emit({ event: "list_update", doctype: "ToDo", name: "x" });
    await waitFor(() => expect(rowCalls(mock)).toBe(before + 1));
    cleanup();

    const off = port();
    mount(createMockFrappe().transport, off.p, <FrappeListView doctype="ToDo" storage={null} realtime={false} />);
    await waitFor(() => expect(bodyRows()).toHaveLength(20));
    expect(off.count("ToDo")).toBe(0);
  });

  it("an app's useFrappeList + Core ListView page refreshes, and stops listening when it unmounts", async () => {
    function Page() {
      const f = useFrappeList({ doctype: "ToDo" });
      return <ListView {...f.listProps} storage={null} />;
    }
    const mock = createMockFrappe(); const rt = port();
    const { unmount } = mount(mock.transport, rt.p, <Page />);
    await waitFor(() => expect(bodyRows()).toHaveLength(20));
    const before = rowCalls(mock);
    rt.emit({ event: "list_update", doctype: "ToDo" });
    await waitFor(() => expect(rowCalls(mock)).toBe(before + 1));
    unmount();
    expect(rt.count("ToDo")).toBe(0);
  });

  it("the Report view refreshes", async () => {
    const mock = createMockFrappe(); const rt = port();
    mount(mock.transport, rt.p, <FrappeReportView doctype="ToDo" storage={null} />);
    await waitFor(() => expect(rowCalls(mock)).toBeGreaterThan(0));
    await waitFor(() => expect(rt.count("ToDo")).toBe(1));
    const before = rowCalls(mock);
    rt.emit({ event: "list_update", doctype: "ToDo" });
    await waitFor(() => expect(rowCalls(mock)).toBe(before + 1));
  });

  it("without a provider realtime nothing subscribes and nothing breaks", async () => {
    const mock = createMockFrappe();
    mount(mock.transport, undefined, <FrappeListView doctype="ToDo" storage={null} />);
    await waitFor(() => expect(bodyRows()).toHaveLength(20));
  });
});

describe("useDoctypeRealtime (an app's own list)", () => {
  function Probe({ onChange, paused }: { onChange: () => void; paused?: React.RefObject<boolean> }) {
    useDoctypeRealtime({ doctypes: ["Team", "Team Member"], onChange, suppressed: paused, debounceMs: 80 });
    return null;
  }

  it("one call per quiet period for any of its DocTypes; other DocTypes and events are ignored", async () => {
    const rt = port(); let n = 0;
    mount(createMockFrappe().transport, rt.p, <Probe onChange={() => { n++; }} />);
    expect(rt.count("Team")).toBe(1);
    expect(rt.count("Team Member")).toBe(1);
    rt.emit({ event: "list_update", doctype: "Other" });
    rt.emit({ event: "doc_update", doctype: "Team" });
    await wait(200);
    expect(n).toBe(0);
    rt.emit({ event: "list_update", doctype: "Team" });
    rt.emit({ event: "list_update", doctype: "Team Member" });
    await wait(200);
    expect(n).toBe(1);
  });

  it("drops changes while suppressed", async () => {
    const rt = port(); let n = 0;
    const paused = { current: true };
    mount(createMockFrappe().transport, rt.p, <Probe onChange={() => { n++; }} paused={paused} />);
    rt.emit({ event: "list_update", doctype: "Team" });
    await wait(200);
    expect(n).toBe(0);
    paused.current = false;
    rt.emit({ event: "list_update", doctype: "Team" });
    await wait(200);
    expect(n).toBe(1);
  });
});
