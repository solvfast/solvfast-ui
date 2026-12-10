/**
 * 0.12.0 final consolidation — feature-preservation stream (FP). Behaviour tests, through the PUBLIC entries
 * (`../src` = @solvfast/ui, `../src/frappe` = @solvfast/ui/frappe), for inventory rows that were preserved-unverified
 * in the record.5 ledger (docs/final/feature-preservation-final.tsv):
 *   LV-120 Table · GL-061 ScrollArea · GL-080 Command · FV-185 SignatureInput · FV-186 IconInput ·
 *   FV-189 GeolocationInput · FV-201 FieldPreview · FV-207 FieldLivePreview · GL-102 DS date/time formatting ·
 *   GL-118 refusal classifier and content model · RP-105 shared record types.
 * Each test asserts an outcome (value emitted, state shown, request/decision made), not mere rendering.
 */
import * as React from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import {
  Command, CommandEmpty, CommandInput, CommandItem, CommandList, FieldLivePreview, FieldPreview, GeolocationInput, IconInput,
  RecordAsideButton, ScrollArea, SignatureInput, StatusBadge, Table, TableBody, TableCaption, TableCell, TableFooter, TableHead, TableHeader, TableRow,
  ThemeProvider, type Tone,
} from "../src";
import { createRefusalDialogs, DEFAULT_BLOCKING_KINDS, FrappeError, type FrappeMessage } from "../src/frappe";
import { formatDate, formatDateTime, formatTime, parseDateTimeValue, toDateTimeValue, toFrappeDatetime } from "../src/lib/datetime";
import type { RecordApiClient } from "../src/frappe/record/data";
import type { FrappeApi } from "../src/frappe/client";
import { polyfills } from "./helpers/form-harness";

beforeAll(() => { polyfills(); });
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const wrap = (node: React.ReactNode, lang: "en" | "ar" = "en") =>
  render(<ThemeProvider defaultTheme="light" defaultLanguage={lang} storageKeys={null}>{node}</ThemeProvider>);

describe("FP.LV-120 Table primitive (outside the list engine)", () => {
  it("FP.LV-120 header / body / footer / caption keep table semantics: column headers, cells by row, the footer total, the caption", () => {
    wrap(
      <Table>
        <TableCaption>Invoices</TableCaption>
        <TableHeader><TableRow><TableHead>Invoice</TableHead><TableHead>Amount</TableHead></TableRow></TableHeader>
        <TableBody>
          <TableRow data-state="selected"><TableCell>INV-1</TableCell><TableCell>10</TableCell></TableRow>
          <TableRow><TableCell>INV-2</TableCell><TableCell>15</TableCell></TableRow>
        </TableBody>
        <TableFooter><TableRow><TableCell>Total</TableCell><TableCell>25</TableCell></TableRow></TableFooter>
      </Table>,
    );
    const table = screen.getByRole("table", { name: "Invoices" });
    expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Invoice", "Amount"]);
    const rows = within(table).getAllByRole("row");
    expect(rows.map((r) => within(r).queryAllByRole("cell").map((c) => c.textContent).join("|"))).toEqual(["", "INV-1|10", "INV-2|15", "Total|25"]);
    expect(table.querySelector("tfoot")!.textContent).toBe("Total25");
    // the table scrolls inside its own wrapper (a wide table never widens the page)
    expect(table.parentElement!.className).toMatch(/overflow-auto/);
  });
});

describe("FP.GL-061 ScrollArea", () => {
  it("FP.GL-061 the content sits in the scroll viewport, which follows the document direction (RTL)", () => {
    wrap(<ScrollArea className="h-20" dir="rtl"><p data-content="">long content</p></ScrollArea>, "ar");
    const content = document.querySelector("[data-content]")!;
    const viewport = content.closest("[data-radix-scroll-area-viewport]") as HTMLElement;
    expect(viewport).toBeTruthy();
    expect(viewport.style.overflowY === "scroll" || viewport.style.overflowY === "hidden" || viewport.getAttribute("style")!.includes("overflow")).toBe(true);
    expect(viewport.closest("[dir]")!.getAttribute("dir")).toBe("rtl");
  });
});

describe("FP.GL-080 Command palette", () => {
  it("FP.GL-080 typing filters the items, an unmatched query shows the empty text, Enter / click runs the item's onSelect with its value", () => {
    const onSelect = vi.fn();
    wrap(
      <Command label="Go to">
        <CommandInput placeholder="Search" />
        <CommandList>
          <CommandEmpty>Nothing found</CommandEmpty>
          <CommandItem value="Customers" onSelect={onSelect}>Customers</CommandItem>
          <CommandItem value="Invoices" onSelect={onSelect}>Invoices</CommandItem>
        </CommandList>
      </Command>,
    );
    const input = screen.getByPlaceholderText("Search");
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["Customers", "Invoices"]);
    fireEvent.change(input, { target: { value: "inv" } });
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["Invoices"]);
    fireEvent.click(screen.getByRole("option", { name: "Invoices" }));
    expect(onSelect).toHaveBeenCalledWith("Invoices");
    fireEvent.change(input, { target: { value: "zzz" } });
    expect(screen.queryAllByRole("option")).toHaveLength(0);
    expect(screen.getByText("Nothing found")).toBeTruthy();
  });
});

describe("FP.FV-185 SignatureInput", () => {
  const PNG = "data:image/png;base64,iVBORw0KGgo=";
  function fakeCanvas() {
    const g = new Proxy({}, { get: () => () => {}, set: () => true }) as unknown as CanvasRenderingContext2D;
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => g as never);
    vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockImplementation(() => PNG);
  }
  it("FP.FV-185.draw a finished stroke stores the pad as a PNG data URL (onChange); Undo of the only stroke stores \"\"", () => {
    fakeCanvas();
    const onChange = vi.fn();
    wrap(<SignatureInput value="" onChange={onChange} />);
    const pad = screen.getByRole("img", { name: /signature/i });
    fireEvent.pointerDown(pad, { pointerId: 1, pointerType: "pen", clientX: 5, clientY: 5 });
    fireEvent.pointerMove(pad, { pointerId: 1, pointerType: "pen", clientX: 25, clientY: 15 });
    fireEvent.pointerUp(pad, { pointerId: 1, pointerType: "pen", clientX: 25, clientY: 15 });
    expect(onChange).toHaveBeenLastCalledWith(PNG);
    fireEvent.click(screen.getByRole("button", { name: /undo/i }));
    expect(onChange).toHaveBeenLastCalledWith("");
  });
  it("FP.FV-185.clear Clear on a stored signature stores \"\" (Frappe's reset); read-only shows the stored image, never a pad", () => {
    fakeCanvas();
    const onChange = vi.fn();
    wrap(<SignatureInput value={PNG} onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Clear signature" }));
    expect(onChange).toHaveBeenLastCalledWith("");
    cleanup();
    wrap(<SignatureInput value={PNG} readOnly />);
    expect(document.querySelector("[data-signature-pad]")).toBeNull();
    expect(screen.getByRole("img", { name: "Signature" }).getAttribute("src")).toBe(PNG);
    cleanup();
    wrap(<SignatureInput value="" readOnly />);
    expect(screen.getByText("No signature")).toBeTruthy();
  });
});

describe("FP.FV-186 IconInput", () => {
  it("FP.FV-186 the picker filters the icon set and choosing one stores its name; typing a name + Enter stores it; read-only shows the name only", () => {
    const onChange = vi.fn();
    wrap(<IconInput value="" onChange={onChange} icons={["home", "house-plus", "user"]} />);
    fireEvent.click(screen.getByRole("button", { name: "Open the icon picker" }));
    fireEvent.change(screen.getByRole("searchbox", { name: /Search for icons/ }), { target: { value: "hou" } });
    const options = Array.from(document.querySelectorAll("[data-icon-option]")).map((b) => b.getAttribute("data-icon-option"));
    expect(options).toEqual(["house-plus"]);
    fireEvent.change(screen.getByRole("searchbox", { name: /Search for icons/ }), { target: { value: "zzz" } });
    expect(screen.getByText("No icons match.")).toBeTruthy();
    fireEvent.change(screen.getByRole("searchbox", { name: /Search for icons/ }), { target: { value: "us" } });
    fireEvent.click(document.querySelector('[data-icon-option="user"]')!);
    expect(onChange).toHaveBeenLastCalledWith("user");
    const input = screen.getByRole("textbox");
    fireEvent.focus(input);
    fireEvent.change(input, { target: { value: " home " } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(onChange).toHaveBeenLastCalledWith("home");
    cleanup();
    wrap(<IconInput value="user" readOnly icons={["user"]} />);
    expect(document.querySelector("[data-icon-value]")!.getAttribute("data-icon-value")).toBe("user");
    expect(screen.queryByRole("textbox")).toBeNull();
  });
});

describe("FP.FV-189 GeolocationInput (feature summary)", () => {
  const FC = JSON.stringify({ type: "FeatureCollection", features: [
    { type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [46.7, 24.7] } },
    { type: "Feature", properties: { point_type: "circle", radius: 120.456 }, geometry: { type: "Point", coordinates: [39.1, 21.5] } },
    { type: "Feature", properties: {}, geometry: { type: "Polygon", coordinates: [[[0, 0], [1, 0], [1, 1], [0, 0]]] } },
  ] });
  it("FP.FV-189 a stored FeatureCollection lists each feature (kind, lat/lng, radius, vertex count); invalid JSON shows the raw value; empty says so; editable adds the no-map note", () => {
    wrap(<GeolocationInput value={FC} />);
    expect(screen.getByText("3 feature(s)")).toBeTruthy();
    const items = Array.from(document.querySelectorAll("[data-geo-feature]"));
    expect(items.map((i) => i.getAttribute("data-geo-feature"))).toEqual(["point", "circle", "polygon"]);
    expect(items[0].textContent).toContain("Lat ⁦24.7⁩, Lng ⁦46.7⁩");
    expect(items[1].textContent).toContain("radius 120.46 m");
    expect(items[2].textContent).toContain("4 point(s)");
    expect(document.querySelector("[data-geolocation-no-map]")).toBeTruthy();
    cleanup();
    wrap(<GeolocationInput value="{not json" readOnly />);
    expect(screen.getByRole("note").textContent).toBe("The stored location is not valid GeoJSON.");
    expect(document.querySelector("[data-geolocation-raw]")!.textContent).toBe("{not json");
    expect(document.querySelector("[data-geolocation-no-map]")).toBeNull();
    cleanup();
    wrap(<GeolocationInput value="" readOnly />, "ar");
    expect(screen.getByText("لا يوجد موقع")).toBeTruthy();
  });
});

describe("FP.FV-201 FieldPreview (decorative preview on designer cards)", () => {
  it("FP.FV-201 maps Frappe fieldtypes to the preview kind, uses the definition's choices (Arabic when set) and link target; it is decorative (aria-hidden, inert)", () => {
    wrap(<><FieldPreview type="Select" definition={{ type: "dropdown", choices: [{ en: "Open", ar: "مفتوح" }] } as never} />
      <FieldPreview type="Link" definition={{ type: "record_link", linkTarget: "Customer" } as never} /><FieldPreview type="Check" /><FieldPreview type="Signature" /></>, "ar");
    const kinds = Array.from(document.querySelectorAll("[data-field-preview]")).filter((k) => !k.parentElement!.closest("[data-field-preview]"));
    expect(kinds.map((k) => k.getAttribute("data-field-preview"))).toEqual(["dropdown", "record_link", "checkbox", "signature"]);
    expect(kinds[0].textContent).toContain("مفتوح");
    expect(kinds[1].textContent).toContain("Customer");
    for (const k of kinds) { expect(k.getAttribute("aria-hidden")).toBe("true"); expect(k.className).toMatch(/pointer-events-none/); }
  });
});

describe("FP.FV-207 FieldLivePreview", () => {
  it("FP.FV-207 the field is its real control: it starts from the default value, takes input, and a new default starts it over; no way to change the field itself", () => {
    const field = { id: "f1", type: "text", title: "Subject", required: true, defaultValue: "Hello" } as const;
    const { rerender } = wrap(<FieldLivePreview field={{ ...field }} />);
    const input = screen.getByRole("textbox") as HTMLInputElement;
    expect(input.value).toBe("Hello");
    fireEvent.change(input, { target: { value: "Typed" } });
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("Typed");
    rerender(<ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}><FieldLivePreview field={{ ...field, defaultValue: "Reset" }} /></ThemeProvider>);
    expect((screen.getByRole("textbox") as HTMLInputElement).value).toBe("Reset");
    cleanup();
    wrap(<FieldLivePreview field={{ id: "r", type: "rating", title: "Score", required: false } as never} />);
    const stars = screen.getAllByRole("radio");
    fireEvent.click(stars[2]);
    expect(stars[2].getAttribute("aria-checked")).toBe("true");
    expect(stars[0].getAttribute("aria-checked")).toBe("false");
  });
});

describe("FP.GL-102 DS canonical date/time formatting (internal: src/lib/datetime)", () => {
  it("FP.GL-102 month NAME localized, digits stay Latin in Arabic, ص/م meridiem; the wire strings round-trip", () => {
    const d = new Date(2026, 7, 18, 22, 5, 9);
    expect(formatDate(d, false)).toBe("18 Aug 2026");
    expect(formatDate(d, true)).toMatch(/^18 \S+ 2026$/);
    expect(formatDate(d, true)).not.toMatch(/[٠-٩]/);
    expect(formatDate(d, true)).not.toContain("Aug");
    expect(formatTime(d, false)).toBe("10:05 PM");
    expect(formatTime(d, true)).toBe("10:05 م");
    expect(formatTime(new Date(2026, 0, 1, 0, 7), true)).toBe("12:07 ص");
    expect(formatDateTime(d, true)).toContain("، 10:05 م");
    expect(toDateTimeValue(parseDateTimeValue("2026-08-18T22:05")!)).toBe("2026-08-18T22:05");
    expect(toFrappeDatetime(d)).toBe("2026-08-18 22:05:09");
  });
});

describe("FP.GL-118 refusal classifier and content model (DEFAULT_BLOCKING_KINDS, createRefusalDialogs)", () => {
  it("FP.GL-118 by KIND: validation / permission open the message dialog with the server's text (403 titled Not permitted); network / server do not; blockingKinds narrows it", () => {
    expect([...DEFAULT_BLOCKING_KINDS]).toEqual(["validation", "mandatory", "link", "duplicate", "timestamp", "permission", "not_found", "csrf"]);
    const shown: FrappeMessage[][] = [];
    const d = createRefusalDialogs({ show: (m) => shown.push(m), isRTL: () => false });
    const validation = new FrappeError("Invalid", 417, "ValidationError", { messages: [{ message: "Amount must be <b>positive</b>" }] });
    expect(d.refusalDialog(validation)).toBe(true);
    expect(shown[0]).toHaveLength(1);
    expect(shown[0][0].message).toContain("Amount must be");
    expect(shown[0][0].indicator).toBe("red");
    expect(d.refusalDialog(new FrappeError("No permission", 403, "PermissionError"))).toBe(true);
    expect(shown[1][0].title).toBe("Not permitted");
    expect(d.refusalDialog(new FrappeError("Failed to fetch", 0, undefined, { kind: "network" }))).toBe(false);
    expect(d.refusalDialog(new FrappeError("Boom", 500, "Exception", { kind: "server" }))).toBe(false);
    expect(d.refusalDialog(new Error("plain"))).toBe(false);
    expect(shown).toHaveLength(2);
    const narrow = createRefusalDialogs({ show: (m) => shown.push(m), blockingKinds: ["permission"], isRTL: () => true });
    expect(narrow.refusalDialog(new FrappeError("Invalid", 417, "ValidationError"))).toBe(false);
    expect(narrow.refusalDialog(new FrappeError("No permission", 403, "PermissionError"))).toBe(true);
    expect(shown[2][0].title).toBe("غير مسموح");
  });
});

describe("FP.RP-105 shared record types (Tone; RecordApiClient)", () => {
  it("FP.RP-105 every Tone value is accepted by the record components and draws its own tone; RecordApiClient is the Frappe API client's shape (type-checked by tsc over tests/)", () => {
    const tones: Tone[] = ["neutral", "success", "warning", "danger", "info", "brand"];
    wrap(<>{tones.map((t) => <StatusBadge key={t} tone={t} label={t} />)}</>);
    const badges = tones.map((t) => screen.getByText(t).closest("[data-tone]")!);
    expect(badges.map((b) => b.getAttribute("data-tone"))).toEqual(tones);
    const classes = badges.map((b) => b.className);
    expect(new Set(classes).size).toBe(tones.length);
    // compile-time: the record layer's client is exactly the Frappe API client (assignable both ways)
    const sameShape = (a: RecordApiClient): FrappeApi => a;
    const back = (a: FrappeApi): RecordApiClient => a;
    expect(typeof sameShape).toBe("function");
    expect(typeof back).toBe("function");
  });
});

describe("FP.CL-r4-18 the phone Details trigger shows a details-panel icon (mirrored in RTL)", () => {
  it("FP.CL-r4-18 English: PanelRightOpen; Arabic: PanelLeftOpen; never the old PanelBottomOpen; the click opens (onClick) and the name is Details", () => {
    const onClick = vi.fn();
    wrap(<RecordAsideButton onClick={onClick} />);
    const b = screen.getByRole("button", { name: "Details" });
    expect(b.querySelector("svg")!.getAttribute("class")).toMatch(/lucide-panel-right-open/);
    expect(b.querySelector("svg")!.getAttribute("class")).not.toMatch(/panel-bottom/);
    fireEvent.click(b);
    expect(onClick).toHaveBeenCalledTimes(1);
    cleanup();
    wrap(<RecordAsideButton onClick={onClick} />, "ar");
    const ar = document.querySelector("[data-record-aside-open]")!;
    expect(ar.querySelector("svg")!.getAttribute("class")).toMatch(/lucide-panel-left-open/);
  });
});
