// R3 (RESPLIST): phone Kanban (one column, switcher, swipe, Move-to keeps the host's rules) and phone Calendar (agenda).
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { CalendarMonth, KanbanBoard, ThemeProvider } from "../src";

let phone = true;
beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  const proto = Element.prototype as unknown as Record<string, unknown>;
  for (const m of ["scrollIntoView", "setPointerCapture", "releasePointerCapture"]) proto[m] ??= () => {};
  proto.hasPointerCapture ??= () => false;
  window.matchMedia = ((q: string) => ({ matches: /min-width:\s*(768|1024)px/.test(q) ? (q.startsWith("not") ? phone : !phone) : false, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false })) as unknown as typeof window.matchMedia;
});
afterEach(() => { cleanup(); phone = true; });
const wrap = (ui: React.ReactNode, lang: "en" | "ar" = "en") => render(<ThemeProvider defaultTheme="light" defaultLanguage={lang} storageKeys={null}>{ui}</ThemeProvider>);
type Card = { id: string; title: string; col: string; locked?: boolean };
const CARDS: Card[] = [{ id: "1", title: "Draft brief", col: "todo" }, { id: "2", title: "Review copy", col: "todo", locked: true }, { id: "3", title: "Publish", col: "done" }];
const COLS = [{ key: "todo", label: "To do" }, { key: "doing", label: "Doing" }, { key: "done", label: "Done" }];

describe("phone Kanban", () => {
  it("one full-width column with a tab switcher (counts); swipe changes the column; no draggable cards; Move-to respects canMove", async () => {
    const onMove = vi.fn(() => Promise.resolve());
    wrap(<KanbanBoard<Card> columns={COLS} rows={CARDS} rowKey={(r) => r.id} columnOf={(r) => r.col} title={(r) => r.title} onMove={onMove} canMove={(r) => !r.locked} />);
    const board = screen.getByTestId("sf-kanban");
    expect(board.getAttribute("data-layout")).toBe("single-column");
    expect(board.querySelectorAll("section[data-column]")).toHaveLength(1);
    expect(screen.getByRole("tab", { name: /To do/ }).getAttribute("aria-selected")).toBe("true");
    expect(board.querySelector("[draggable=true]")).toBeNull();
    // the locked card offers no Move menu (lifecycle-controlled); the other one does
    expect(screen.queryByRole("button", { name: /Review copy/ })).toBeTruthy();
    expect(screen.queryAllByRole("button", { name: /Move/ })).toHaveLength(1);
    fireEvent.touchStart(board, { touches: [{ clientX: 300, clientY: 100 }] });
    fireEvent.touchEnd(board, { changedTouches: [{ clientX: 150, clientY: 110 }] });
    expect(screen.getByRole("tab", { name: /Doing/ }).getAttribute("aria-selected")).toBe("true");
    fireEvent.click(screen.getByRole("tab", { name: /Done/ }));
    expect(within(board).getByText("Publish")).toBeTruthy();
  });
  it("desktop keeps the columns side by side", () => {
    phone = false;
    wrap(<KanbanBoard<Card> columns={COLS} rows={CARDS} rowKey={(r) => r.id} columnOf={(r) => r.col} title={(r) => r.title} />);
    expect(screen.getByTestId("sf-kanban").querySelectorAll("section[data-column]")).toHaveLength(3);
    expect(screen.queryByRole("tablist")).toBeNull();
  });
});

describe("phone Calendar", () => {
  it("an agenda of the month's days with events (no 672 px grid); events open as before", () => {
    const open = vi.fn();
    wrap(<CalendarMonth month="2026-11-01" onMonthChange={() => {}} today="2026-11-04" onEventClick={open}
      events={[{ id: "a", title: "Workshop", start: "2026-11-03", end: "2026-11-05" }, { id: "b", title: "Launch", start: "2026-11-18 10:00:00" }]} />);
    expect(document.querySelector("table")).toBeNull();
    const days = document.querySelectorAll("[data-calendar-agenda] li[data-day]");
    expect([...days].map((d) => d.getAttribute("data-day"))).toEqual(["2026-11-03", "2026-11-04", "2026-11-05", "2026-11-18"]);
    act(() => { fireEvent.click(screen.getAllByRole("button", { name: "Launch" })[0]!); });
    expect(open).toHaveBeenCalledWith(expect.objectContaining({ id: "b" }));
  });
});
