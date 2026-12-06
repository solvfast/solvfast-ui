/**
 * 0.11.0-dev.19 — `rowHref`: the row's primary column is a real link (browser menu: new tab / new window / copy link;
 * Ctrl/⌘ and middle click), a plain click still opens the row in the app. Table, phone cards, FrappeListView with
 * curated columns. jsdom.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { cleanup, configure, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ListView, ThemeProvider, type ColumnDef } from "../src";
import { FrappeListView, FrappeProvider, createFrappeClient, type FrappeTransport } from "../src/frappe";
import { TODO_META, createMockFrappe } from "../playground/src/demo/mock-frappe";

beforeAll(() => {
  configure({ asyncUtilTimeout: 5000 });
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  const proto = Element.prototype as unknown as Record<string, unknown>;
  for (const m of ["scrollIntoView", "setPointerCapture", "releasePointerCapture"]) proto[m] ??= () => {};
  proto.hasPointerCapture ??= () => false;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

type Row = { id: string; title: string; status: string };
const ROWS: Row[] = Array.from({ length: 3 }, (_, i) => ({ id: `R${i}`, title: `Row ${i}`, status: "Open" }));
const COLS: ColumnDef<Row>[] = [{ key: "title", label: "Title", render: (r) => <div><b>{r.title}</b><small>desc</small></div> }, { key: "status", label: "Status" }];
const wrap = (ui: React.ReactNode) => render(<ThemeProvider defaultLanguage="en" storageKeys={null}>{ui}</ThemeProvider>);
const bodyRows = () => [...document.querySelectorAll<HTMLElement>("tbody tr")].filter((tr) => tr.querySelectorAll("td").length > 1);

describe("rowHref", () => {
  it("links the primary column only; plain click opens the row in the app, Ctrl-click is the browser's", () => {
    const open = vi.fn();
    wrap(<ListView<Row> rows={ROWS} columns={COLS} rowKey={(r) => r.id} storage={null} onRowClick={open} rowHref={(r) => `/x/thing/${r.id}`} />);
    const row = bodyRows()[1]!;
    const links = within(row).getAllByRole("link");
    expect(links).toHaveLength(1);
    expect(links[0]!.getAttribute("href")).toBe("/x/thing/R1");
    expect(links[0]!.textContent).toBe("Row 1desc");
    expect(links[0]!.getAttribute("tabindex")).toBe("-1");
    const plain = new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 });
    links[0]!.querySelector("small")!.dispatchEvent(plain);
    expect(plain.defaultPrevented).toBe(true);
    expect(open).toHaveBeenCalledWith(ROWS[1]);
    open.mockClear();
    const ctrl = new MouseEvent("click", { bubbles: true, cancelable: true, button: 0, ctrlKey: true });
    links[0]!.dispatchEvent(ctrl);
    expect(ctrl.defaultPrevented).toBe(false);
    expect(open).not.toHaveBeenCalled();
  });

  it("a column's own href wins; no rowHref keeps the old markup; an empty URL draws no link", () => {
    const own: ColumnDef<Row>[] = [{ ...COLS[0]!, href: (r) => `/own/${r.id}` }, COLS[1]!];
    const { unmount } = wrap(<ListView<Row> rows={ROWS} columns={own} rowKey={(r) => r.id} storage={null} rowHref={(r) => `/x/${r.id}`} />);
    expect(within(bodyRows()[0]!).getByRole("link").getAttribute("href")).toBe("/own/R0");
    unmount();
    const r2 = wrap(<ListView<Row> rows={ROWS} columns={COLS} rowKey={(r) => r.id} storage={null} onRowClick={() => {}} />);
    expect(within(bodyRows()[0]!).queryByRole("link")).toBeNull();
    r2.unmount();
    wrap(<ListView<Row> rows={ROWS} columns={COLS} rowKey={(r) => r.id} storage={null} rowHref={(r) => (r.id === "R0" ? undefined : `/x/${r.id}`)} />);
    expect(within(bodyRows()[0]!).queryByRole("link")).toBeNull();
    expect(within(bodyRows()[1]!).getByRole("link").getAttribute("href")).toBe("/x/R1");
  });

  it("phone cards: the card title is the link", () => {
    wrap(<ListView<Row> rows={ROWS} columns={COLS} rowKey={(r) => r.id} storage={null} layout="cards" rowHref={(r) => `/x/${r.id}`} />);
    const cards = [...document.querySelectorAll<HTMLElement>("[data-card]")];
    expect(cards).toHaveLength(3);
    expect(within(cards[2]!).getByRole("link").getAttribute("href")).toBe("/x/R2");
  });

  it("FrappeListView with curated columns: the first column links to the app's URL, not Desk's /app/…", async () => {
    const mock = createMockFrappe();
    const transport: FrappeTransport = async (m, a) =>
      m === "frappe.desk.form.load.getdoctype" ? ({ docs: [TODO_META], user_settings: "{}" } as never) : mock.transport(m, a);
    const client = createFrappeClient({ transport });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <ThemeProvider defaultLanguage="en" storageKeys={null}>
        <QueryClientProvider client={qc}><FrappeProvider client={client}>
          <FrappeListView<Record<string, unknown>> doctype="ToDo" storage={null} columns={[{ key: "description", label: "Description" }]}
            onRowClick={() => {}} rowHref={(r) => `/app-x/todo/${String(r.name)}`} />
        </FrappeProvider></QueryClientProvider>
      </ThemeProvider>,
    );
    const link = await waitFor(() => within(bodyRows()[0]!).getAllByRole("link")[0]!);
    expect(link.getAttribute("href")).toMatch(/^\/app-x\/todo\//);
    expect(screen.queryAllByRole("link").filter((l) => l.getAttribute("href")?.startsWith("/app/todo/"))).toHaveLength(0);
  });
});
