/** 0.11.0 final acceptance — CORE M1: generic action visibility (`visibleActions` / `hasVisibleActions`) and the header
 *  action primitives drawing nothing (no trigger, no empty row) when no action is visible. Owner task §5.2. */
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import * as React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import {
  HeaderOverflowMenu, HeaderPrimaryButton, HeaderSecondaryButtons, PageHeader, ThemeProvider, hasVisibleActions, visibleActions,
  type HeaderAction,
} from "../src";

const sep = { type: "separator" } as const;
const a = (id: string, extra: Record<string, unknown> = {}): Record<string, unknown> & { id: string } => ({ id, ...extra });

describe("visibleActions", () => {
  it("drops hidden, permitted:false and unknown-permission items; keeps ungated and permitted:true; keeps disabled", () => {
    const items = [a("ok"), a("hid", { hidden: true }), a("deny", { permitted: false }), a("unk", { permitted: undefined }),
      a("nul", { permitted: null }), a("str", { permitted: "unknown" }), a("yes", { permitted: true }), a("dis", { disabled: true, permitted: true })];
    expect(visibleActions(items).map((x) => x.id)).toEqual(["ok", "yes", "dis"]);
  });
  it("normalises separators: no leading, trailing or doubled separators", () => {
    const items = [sep, a("x", { permitted: false }), sep, a("a"), sep, sep, a("b", { hidden: true }), sep, a("c"), sep, { separator: true }];
    const out = visibleActions(items as Record<string, unknown>[]);
    expect(out.map((x) => (x.type === "separator" ? "|" : x.id))).toEqual(["a", "|", "c"]);
  });
  it("drops empty groups (items / children), recursively, and keeps non-empty ones filtered", () => {
    const items = [
      { id: "g1", items: [a("d", { permitted: false }), sep] },
      { id: "g2", children: [{ id: "g2a", items: [a("e", { hidden: true })] }] },
      { id: "g3", items: [a("f", { permitted: false }), a("g")] },
    ];
    const out = visibleActions(items);
    expect(out.map((x) => x.id)).toEqual(["g3"]);
    expect((out[0].items as { id: string }[]).map((x) => x.id)).toEqual(["g"]);
    expect(items[2].items).toHaveLength(2); // input untouched
  });
  it("clears separatorBefore on the first visible item only", () => {
    const out = visibleActions([a("x", { permitted: false }), a("y", { separatorBefore: true }), a("z", { separatorBefore: true })]);
    expect(out.map((x) => [x.id, x.separatorBefore])).toEqual([["y", false], ["z", true]]);
  });
  it("empty / nullish input", () => {
    expect(visibleActions(undefined)).toEqual([]);
    expect(visibleActions(null)).toEqual([]);
    expect(hasVisibleActions([])).toBe(false);
    expect(hasVisibleActions(undefined)).toBe(false);
  });
  it("hasVisibleActions agrees with visibleActions", () => {
    expect(hasVisibleActions([sep, a("x", { permitted: false }), { id: "g", items: [a("h", { hidden: true })] }])).toBe(false);
    expect(hasVisibleActions([sep, { id: "g", items: [a("h")] }])).toBe(true);
    expect(hasVisibleActions([a("d", { disabled: true })])).toBe(true);
  });
});

beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  const proto = Element.prototype as unknown as Record<string, unknown>;
  for (const m of ["scrollIntoView", "setPointerCapture", "releasePointerCapture"]) proto[m] ??= () => {};
  proto.hasPointerCapture ??= () => false;
});
const real = window.matchMedia;
function viewport(width: number) {
  window.matchMedia = ((q: string) => {
    const m = /(not all and )?\(min-width: (\d+)px\)/.exec(q);
    const hit = m ? width >= Number(m[2]) : false;
    return { media: q, matches: m ? (m[1] ? !hit : hit) : false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false };
  }) as unknown as typeof window.matchMedia;
}
afterEach(() => { cleanup(); window.matchMedia = real; });
const wrap = (ui: React.ReactNode) => <ThemeProvider storageKeys={null} defaultLanguage="en">{ui}</ThemeProvider>;
const openMenu = (el: HTMLElement) => { fireEvent.pointerDown(el, { button: 0, ctrlKey: false, pointerType: "mouse" }); fireEvent.keyDown(el, { key: "Enter" }); };
const noop = () => {};

describe("header action primitives with unauthorized actions", () => {
  const denied: HeaderAction[] = [{ id: "del", label: "Delete", onSelect: noop, permitted: false }, { id: "share", label: "Share", onSelect: noop, hidden: true }];

  it("HeaderOverflowMenu: no trigger when every action is unpermitted / hidden", () => {
    const { container } = render(wrap(<HeaderOverflowMenu actions={denied} />));
    expect(container.querySelector("[data-header-overflow]")).toBeNull();
  });
  it("HeaderOverflowMenu: only permitted items, no leading separator", () => {
    render(wrap(<HeaderOverflowMenu actions={[...denied, { id: "dup", label: "Duplicate", onSelect: noop, separatorBefore: true, permitted: true }]} />));
    openMenu(screen.getByRole("button", { name: "More actions" }));
    expect(screen.getAllByRole("menuitem").map((m) => m.textContent)).toEqual(["Duplicate"]);
    expect(document.querySelector("[role=separator]")).toBeNull();
  });
  it("HeaderPrimaryButton / HeaderSecondaryButtons draw nothing for unpermitted actions", () => {
    const { container } = render(wrap(<><HeaderPrimaryButton action={{ label: "Save", onSelect: noop, permitted: null }} /><HeaderSecondaryButtons actions={denied} /></>));
    expect(container.querySelector("button")).toBeNull();
  });
  it("PageHeader (phone): no ⋯ and no primary when nothing is permitted; the row stays one line", () => {
    viewport(390);
    render(wrap(<PageHeader title="Deal" primaryAction={{ label: "Save", onSelect: noop, permitted: false }} secondaryActions={denied} />));
    expect(document.querySelector("[data-header-overflow]")).toBeNull();
    expect(document.querySelector("[data-header-primary]")).toBeNull();
    expect(document.querySelector("[data-sf-header=page]")!.className).toContain("flex-nowrap");
  });
  it("PageHeader (desktop): no empty actions container when nothing is permitted", () => {
    viewport(1280);
    const { container } = render(wrap(<PageHeader title="Deal" subtitle="x" secondaryActions={denied} />));
    expect(container.querySelectorAll("button")).toHaveLength(0);
    expect(container.querySelector(".shrink-0.items-center.gap-2")).toBeNull();
  });
  it("PageHeader (phone): permitted actions still shown (authorized actions are not hidden indiscriminately)", () => {
    viewport(390);
    render(wrap(<PageHeader title="Deal" primaryAction={{ label: "Save", onSelect: noop, permitted: true }} secondaryActions={[...denied, { id: "p", label: "Print", onSelect: noop, disabled: true }]} />));
    expect(screen.getByRole("button", { name: "Save" })).toBeTruthy();
    openMenu(screen.getByRole("button", { name: "More actions" }));
    expect(screen.getAllByRole("menuitem").map((m) => m.textContent)).toEqual(["Print"]);
  });
});

describe("DataGrid row menu and toolbar: nothing drawn without an allowed, handled action", async () => {
  const { DataGrid, TagInput, Popover, PopoverContent, PopoverTrigger } = await import("../src");
  const rows = [{ id: "a", v: "One" }, { id: "b", v: "Two" }];
  const cols = [{ key: "v", label: "Value", renderCell: (r: { v: string }) => r.v }];
  const grid = (p: Record<string, unknown>) => render(wrap(<DataGrid rows={rows} getRowKey={(r) => r.id} columns={cols} label="Items" {...p} />));

  it("canAdd (default) with only onAddRow: no row ⋯ (it would be empty), the Add row button stays", () => {
    grid({ onAddRow: noop, canDelete: false });
    expect(screen.queryAllByRole("button", { name: /Row \d+ actions|actions/i }).filter((b) => b.getAttribute("aria-haspopup") === "menu")).toHaveLength(0);
    expect(screen.getByRole("button", { name: /Add row/i })).toBeTruthy();
  });
  it("canDelete without onDeleteRows and no other action: no row ⋯", () => {
    grid({ canAdd: false });
    expect(document.querySelector("[aria-haspopup=menu]")).toBeNull();
  });
  it("only Delete: the menu has Delete and no leading separator", () => {
    grid({ canAdd: false, onDeleteRows: noop });
    openMenu(document.querySelectorAll<HTMLElement>("[aria-haspopup=menu]")[0]);
    expect(screen.getAllByRole("menuitem").map((m) => m.textContent)).toEqual(["Delete"]);
    expect(document.querySelector("[role=menu] [role=separator]")).toBeNull();
  });
  it("canAdd without onAddRow and nothing else: no empty toolbar row", () => {
    const { container } = grid({ canDelete: false });
    expect(container.querySelector(".flex.flex-wrap.items-center.gap-2")).toBeNull();
  });
  it("read-only (editable false): no ⋯, no Add, no selection", () => {
    grid({ editable: false, onAddRow: noop, onDeleteRows: noop, onInsertRow: noop, onMoveRow: noop });
    expect(document.querySelector("[aria-haspopup=menu]")).toBeNull();
    expect(screen.queryByRole("button", { name: /Add row/i })).toBeNull();
    expect(screen.queryAllByRole("checkbox")).toHaveLength(0);
  });

  it("TagInput link chips: the link carries a 44 px hit area (data-sf-hit) and does not clip it (label truncates inside)", () => {
    render(wrap(<TagInput value={["khaled@example.com"]} onChange={noop} itemHref={(v) => `/app/user/${v}`} />));
    const a = screen.getByRole("link", { name: "khaled@example.com" });
    expect(a.hasAttribute("data-sf-hit")).toBe(true);
    expect(a.className).not.toContain("truncate");
    expect(a.querySelector(".truncate")).toBeTruthy();
  });
  it("PopoverContent is capped to the available height and scrolls (tablet-landscape date picker)", () => {
    render(wrap(<Popover open><PopoverTrigger>t</PopoverTrigger><PopoverContent>body</PopoverContent></Popover>));
    const c = screen.getByText("body");
    expect(c.className).toContain("max-h-[var(--radix-popover-content-available-height)]");
    expect(c.className).toContain("overflow-y-auto");
  });
});

describe("responsive fixes found by the stress page (e2e/final-stress)", async () => {
  const { AttachInput, Tabs, TabsList, TabsTrigger, DataGrid, Badge, Alert, AlertDescription, EmptyState } = await import("../src");
  const fs = await import("node:fs");
  it("AttachInput: a long file URL truncates inside the link, which carries a 44 px hit area", () => {
    render(wrap(<AttachInput value="https://example.com/a/very/long/file-name.pdf" onAttach={noop} />));
    const a = document.querySelector<HTMLElement>("[data-attached-file-link]")!;
    expect(a.hasAttribute("data-sf-hit")).toBe(true);
    expect(a.className).not.toContain("truncate");
    expect(a.querySelector(".truncate")?.textContent).toContain("file-name.pdf");
  });
  it("TabsList scrolls inside itself; Badge / Alert / EmptyState text breaks long words", () => {
    render(wrap(<>
      <Tabs defaultValue="a"><TabsList data-testid="tl"><TabsTrigger value="a">A</TabsTrigger></TabsList></Tabs>
      <Badge data-testid="bd">x</Badge>
      <Alert><AlertDescription data-testid="ad">x</AlertDescription></Alert>
      <EmptyState title="t" description="https://example.com/long" />
    </>));
    expect(screen.getByTestId("tl").className).toMatch(/max-w-full.*overflow-x-auto|overflow-x-auto.*max-w-full/);
    expect(screen.getByTestId("bd").className).toMatch(/shrink-0.*\[overflow-wrap:anywhere\]/);
    // final run (#frappe-rtl at 1280): inside a table cell a short status word never splits letter by letter
    expect(screen.getByTestId("bd").className).toContain("[td_&]:[overflow-wrap:break-word]"); // shrink-0: a status badge never splits mid-word beside a truncating title; max-w-full + anywhere: a long email wraps inside
    expect(screen.getByTestId("ad").className).toContain("[overflow-wrap:anywhere]");
    expect(screen.getByText("https://example.com/long").className).toContain("[overflow-wrap:anywhere]");
  });
  it("DataGrid's scroller is the containing block of its visually hidden header; theme.css pins .sr-only to the start", () => {
    const { container } = render(wrap(<DataGrid rows={[{ id: "1" }]} getRowKey={(r) => r.id} columns={[{ key: "id", label: "Id", renderCell: (r: { id: string }) => r.id }]} onDeleteRows={noop} />));
    expect(container.querySelector(".overflow-x-auto")!.className).toContain("relative");
    expect(fs.readFileSync("styles/theme.css", "utf8")).toContain(":where(.sf-theme) .sr-only { inset-inline-start: 0; }");
  });
});
