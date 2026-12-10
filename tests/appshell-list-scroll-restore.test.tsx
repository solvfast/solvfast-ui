/**
 * 0.12.0 final (acceptance D5): Back from a record restores the list's scroll in AppShell's <main> (the one scroller),
 * per URL (list state), once the list has rendered its rows. A fresh navigation never moves it; user input cancels it.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import * as React from "react";
import { act, cleanup, fireEvent, render, waitFor } from "@testing-library/react";
import { AppShell, ListView, ThemeProvider } from "../src";
import { __resetScrollPositions } from "../src/shell/scrollRestore";

beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
});
beforeEach(() => { __resetScrollPositions(); history.replaceState(null, "", "/app/requests?status=Open&page=2"); });
afterEach(() => cleanup());

type Row = { name: string };
const ROWS: Row[] = Array.from({ length: 40 }, (_, i) => ({ name: `SR-${i}` }));

/** A tiny app: the list page (async rows, remounts) or a record page, from location; push / popstate like a router. */
function App({ restore, cached }: { restore?: boolean; cached?: boolean }) {
  const [path, setPath] = React.useState(location.pathname + location.search);
  React.useEffect(() => {
    const on = () => setPath(location.pathname + location.search);
    addEventListener("popstate", on);
    return () => removeEventListener("popstate", on);
  }, []);
  return (
    <ThemeProvider storageKeys={null}>
      <AppShell brand={{ name: "App", logoSrc: "/l.svg" }} items={[{ id: "r", label: "Requests", href: "/app/requests" }]}
        currentPath={path} onNavigate={() => {}} collapsedStorageKey={null} restoreListScroll={restore}>
        {path.startsWith("/app/requests/") ? <p>record</p> : <ListPage cached={cached} />}
      </AppShell>
    </ThemeProvider>
  );
}
let release: (() => void) | null = null;
function ListPage({ cached }: { cached?: boolean }) {
  const [rows, setRows] = React.useState<Row[] | null>(cached ? ROWS : null);
  React.useEffect(() => { if (!cached) release = () => setRows(ROWS); }, [cached]);
  return <ListView<Row> rows={rows ?? []} loading={!rows} rowKey={(r) => r.name} columns={[{ key: "name", label: "Name" }]} />;
}

/** <main> with a settable scrollTop (jsdom has no layout) */
function mainEl() {
  const main = document.querySelector("main")!;
  if (!Object.getOwnPropertyDescriptor(main, "scrollTop")) {
    let top = 0;
    Object.defineProperty(main, "scrollTop", { configurable: true, get: () => top, set: (v: number) => { top = v; } });
  }
  return main;
}
const scrollTo = (main: HTMLElement, top: number) => { main.scrollTop = top; fireEvent.scroll(main); };
/** a router's push: pushState, then the app re-renders (here via a synthetic popstate, as some routers / harnesses do) */
const push = (url: string) => act(() => { history.pushState({}, "", url); dispatchEvent(new PopStateEvent("popstate")); });
const back = () => act(() => { history.back(); });

describe("AppShell: Back restores the list's scroll (D5)", () => {
  it("list → record → Back: the list remounts, loads, and the scroll comes back after its rows render; URL list state kept", async () => {
    render(<App />);
    act(() => release?.());
    const main = mainEl();
    scrollTo(main, 640);
    // fresh navigation to the record: no restore, nothing moved by the shell
    push("/app/requests/SR-12");
    expect(document.body.textContent).toContain("record");
    scrollTo(main, 0); // the record page is short / starts at the top
    back();
    await waitFor(() => expect(location.search).toBe("?status=Open&page=2"));
    await waitFor(() => expect(document.querySelector("[data-sf-list]")).not.toBeNull());
    // still loading: not restored onto the skeleton
    expect(document.querySelector("[data-sf-list-loading]")).not.toBeNull();
    await new Promise((r) => setTimeout(r, 30));
    expect(main.scrollTop).toBe(0);
    act(() => release?.());
    await waitFor(() => expect(main.scrollTop).toBe(640));
    expect(location.pathname + location.search).toBe("/app/requests?status=Open&page=2");
  });

  it("a list rendered from cache on Back is restored at once", async () => {
    render(<App cached />);
    const main = mainEl();
    scrollTo(main, 300);
    push("/app/requests/SR-12");
    scrollTo(main, 0);
    back();
    await waitFor(() => expect(main.scrollTop).toBe(300));
  });

  it("a fresh navigation to the list never jumps (only Back / Forward restore)", async () => {
    render(<App cached />);
    const main = mainEl();
    scrollTo(main, 500);
    push("/app/requests/SR-12");
    scrollTo(main, 0);
    // a NEW entry for the same list URL (e.g. clicking the menu item): the router's push + its synthetic popstate
    push("/app/requests?status=Open&page=2");
    await waitFor(() => expect(document.querySelector("[data-sf-list]")).not.toBeNull());
    await new Promise((r) => setTimeout(r, 30));
    expect(main.scrollTop).toBe(0);
  });

  it("the user's own scroll / input before the rows render wins (no fight)", async () => {
    render(<App />);
    act(() => release?.());
    const main = mainEl();
    scrollTo(main, 800);
    push("/app/requests/SR-12");
    scrollTo(main, 0);
    back();
    await waitFor(() => expect(document.querySelector("[data-sf-list-loading]")).not.toBeNull());
    fireEvent.wheel(main);
    scrollTo(main, 40);
    act(() => release?.());
    await new Promise((r) => setTimeout(r, 50));
    expect(main.scrollTop).toBe(40);
  });

  it("positions are per URL: another list state has its own (here none → untouched)", async () => {
    render(<App cached />);
    const main = mainEl();
    scrollTo(main, 450);
    push("/app/requests?status=Closed");
    scrollTo(main, 120);
    push("/app/requests/SR-1");
    scrollTo(main, 0);
    back(); // → status=Closed
    await waitFor(() => expect(location.search).toBe("?status=Closed"));
    await waitFor(() => expect(main.scrollTop).toBe(120));
    back(); // → status=Open&page=2 (same list element, no reload: left as is)
    await waitFor(() => expect(location.search).toBe("?status=Open&page=2"));
  });

  it("the URL list state changed with no scroll since (Next page): the position is saved on leaving and restored", async () => {
    render(<App cached />);
    const main = mainEl();
    scrollTo(main, 900); // at the bottom of page 2 …
    // … "Next page": the list writes its state into the URL (no scroll event follows)
    act(() => { history.replaceState(null, "", "/app/requests?status=Open&page=3"); });
    // a row click (the leave) records the position under page 3, then the router pushes the record
    fireEvent.click(document.querySelector("[data-sf-list]")!);
    push("/app/requests/SR-77");
    scrollTo(main, 0);
    back();
    await waitFor(() => expect(location.search).toBe("?status=Open&page=3"));
    await waitFor(() => expect(main.scrollTop).toBe(900));
  });

  it("a stale pending restore never lands on a later fresh navigation (input outside <main>, or another URL)", async () => {
    render(<App />);
    act(() => release?.());
    const main = mainEl();
    scrollTo(main, 700);
    push("/app/requests/SR-12");
    scrollTo(main, 0);
    back(); // pending: the list is loading
    await waitFor(() => expect(document.querySelector("[data-sf-list-loading]")).not.toBeNull());
    // the user clicks a sidebar link (outside <main>) to another list URL before the rows arrive
    fireEvent.pointerDown(document.body);
    push("/app/requests?status=Closed");
    act(() => release?.());
    await new Promise((r) => setTimeout(r, 50));
    expect(main.scrollTop).toBe(0);
  });

  it("a stale pending restore is dropped when the URL is no longer the Back target's (no input at all)", async () => {
    render(<App />);
    act(() => release?.());
    const main = mainEl();
    scrollTo(main, 700);
    push("/app/requests/SR-12");
    scrollTo(main, 0);
    back();
    await waitFor(() => expect(document.querySelector("[data-sf-list-loading]")).not.toBeNull());
    // a router's programmatic push that does not emit popstate (React Router style): only the URL changes
    act(() => { history.pushState({}, "", "/app/requests?status=Closed"); });
    act(() => release?.());
    await new Promise((r) => setTimeout(r, 50));
    expect(main.scrollTop).toBe(0);
  });

  it("restoreListScroll={false}: off", async () => {
    render(<App cached restore={false} />);
    const main = mainEl();
    scrollTo(main, 300);
    push("/app/requests/SR-12");
    scrollTo(main, 0);
    back();
    await waitFor(() => expect(document.querySelector("[data-sf-list]")).not.toBeNull());
    await new Promise((r) => setTimeout(r, 50));
    expect(main.scrollTop).toBe(0);
  });
});
