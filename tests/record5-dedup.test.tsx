/**
 * 0.12.0-record.5 (dedup stream) — characterization tests for the consolidations in the "dedup" stream
 * (docs/record5/dedup-inventory.tsv, docs/record5/ledger-dedup.tsv). Each block pins what the OLD implementation did
 * (written and run green before the migration), then the same assertions run against the canonical implementation;
 * a capability the canonical adds for the other copy (the union) is a separately named assertion.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ThemeProvider, useTheme } from "../src/theme/ThemeProvider";
import { MobileNav } from "../src/shell/MobileNav";
import { Sidebar } from "../src/shell/Sidebar";
import type { NavItem } from "../src/shell/nav";
import { brandTokens, hexToHsl } from "../src/theme/brand";
import { colorBackground } from "../src/theme/workspaceBackground";
import { htmlToText } from "../src/frappe/feedback/ServerHtml";
import { describeError, safeErrorText } from "../src/frappe/feedback/FrappeErrorState";
import { refusalTextsOf } from "../src/frappe/feedback/refusalModel";
import { FrappeError } from "../src/frappe/client";
import { TONE_DOT } from "../src/frappe/feedback/tone";
import { isEditableTarget } from "../src/shell/search/parts";

type MqlStub = { matches: boolean; media: string; listeners: Set<(e: { matches: boolean }) => void> };
const mqls = new Map<string, MqlStub>();
let dark = false;
beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  const proto = Element.prototype as unknown as Record<string, unknown>;
  for (const m of ["scrollIntoView", "setPointerCapture", "releasePointerCapture"]) proto[m] ??= () => {};
  proto.hasPointerCapture ??= () => false;
  window.matchMedia = ((q: string) => {
    let m = mqls.get(q);
    if (!m) { m = { matches: false, media: q, listeners: new Set() }; mqls.set(q, m); }
    const stub = m;
    return {
      get matches() { return q.includes("prefers-color-scheme: dark") ? dark : /min-width/.test(q) && !q.startsWith("not") ? true : false; },
      media: q, onchange: null, dispatchEvent: () => false,
      addEventListener: (_: string, l: (e: { matches: boolean }) => void) => stub.listeners.add(l),
      removeEventListener: (_: string, l: (e: { matches: boolean }) => void) => stub.listeners.delete(l),
      addListener: (l: (e: { matches: boolean }) => void) => stub.listeners.add(l),
      removeListener: (l: (e: { matches: boolean }) => void) => stub.listeners.delete(l),
    };
  }) as unknown as typeof window.matchMedia;
});
afterEach(() => { cleanup(); vi.restoreAllMocks(); dark = false; });

const wrap = (node: React.ReactNode) => render(<ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}>{node}</ThemeProvider>);

// ---- D1 shell navigation: a group's href (Sidebar firstHref / MobileNav hrefOf → shell/nav navItemHref) ---------------

const Icon = () => null;
const TREE: NavItem[] = [
  { id: "home", label: "Home", href: "/home", icon: Icon },
  { id: "sales", label: "Sales", icon: Icon, children: [{ id: "deals", label: "Deals", href: "/deals" }, { id: "leads", label: "Leads", href: "/leads" }] },
  { id: "admin", label: "Admin", icon: Icon, children: [{ id: "people", label: "People", children: [{ id: "users", label: "Users", href: "/users" }] }] },
];

describe("DEDUP.nav a group navigates to its first reachable href (one rule for Sidebar and MobileNav)", () => {
  it("DEDUP.nav.1 Sidebar (collapsed rail): a group goes to its first child's href, a nested group to its grandchild's", () => {
    const nav = vi.fn();
    wrap(<Sidebar brand={{ name: "App" }} items={TREE} currentPath="/home" onNavigate={nav} collapsed onCollapsedChange={() => {}} />);
    fireEvent.click(screen.getByRole("link", { name: "Sales" }));
    expect(nav).toHaveBeenLastCalledWith("/deals", expect.objectContaining({ id: "sales" }));
    fireEvent.click(screen.getByRole("link", { name: "Admin" }));
    expect(nav).toHaveBeenLastCalledWith("/users", expect.objectContaining({ id: "admin" }));
  });

  it("DEDUP.nav.2 MobileNav bar (primary): a group goes to its first child's href", () => {
    const nav = vi.fn();
    wrap(<MobileNav items={TREE} primary={[TREE[0], TREE[1]]} currentPath="/home" onNavigate={nav} />);
    fireEvent.click(screen.getByRole("link", { name: /Sales/ }));
    expect(nav).toHaveBeenLastCalledWith("/deals", expect.objectContaining({ id: "sales" }));
  });

  it("DEDUP.nav.3 (union, was a MobileNav gap) MobileNav: a group whose only href is on a grandchild goes there, as on the Sidebar", () => {
    const nav = vi.fn();
    wrap(<MobileNav items={TREE} primary={[TREE[0], TREE[2]]} currentPath="/home" onNavigate={nav} />);
    fireEvent.click(screen.getByRole("link", { name: /Admin/ }));
    expect(nav).toHaveBeenLastCalledWith("/users", expect.objectContaining({ id: "admin" }));
  });
});

// ---- D2 hex colour parsing (theme/brand hexToHsl + textOn, theme/workspaceBackground hexToRgb → lib/color) ------------

describe("DEDUP.color one hex parser for the brand tokens and the workspace background", () => {
  it("DEDUP.color.1 6-digit colours: brand HSL tokens, text colour and background gradients unchanged", () => {
    expect(hexToHsl("#7C3AED")).toEqual([262, 83, 58]);
    expect(hexToHsl("#000000")).toEqual([0, 0, 0]);
    expect(hexToHsl("#FFFFFF")).toEqual([0, 0, 100]);
    expect(hexToHsl("0EA5E9")).toEqual([199, 89, 48]);
    expect(brandTokens({ primaryColor: "#0EA5E9", secondaryColor: "#F59E0B" } as never, false)).toMatchInlineSnapshot(`
      {
        "--brand-cyan": "38 92% 50%",
        "--brand-sky": "38 92% 50%",
        "--brand-violet": "199 89% 48%",
        "--btn-primary-bg": "hsl(199 89% 48%)",
        "--btn-primary-fg": "hsl(0 0% 100%)",
        "--primary": "199 89% 48%",
        "--primary-foreground": "0 0% 100%",
        "--ring": "199 89% 48%",
      }
    `);
    expect(brandTokens({ primaryColor: "#1E1B4B", secondaryColor: "#F59E0B" } as never, true)).toMatchInlineSnapshot(`
      {
        "--brand-cyan": "38 92% 50%",
        "--brand-sky": "38 92% 50%",
        "--brand-violet": "244 47% 60%",
        "--btn-primary-bg": "hsl(244 47% 60%)",
        "--btn-primary-fg": "hsl(240 19% 10%)",
        "--primary": "244 47% 60%",
        "--primary-foreground": "240 19% 10%",
        "--ring": "244 47% 60%",
      }
    `);
    expect(colorBackground({ mode: "color", style: "solid", colors: ["#123456"], intensity: 20 } as never, false)).toMatchInlineSnapshot(`"linear-gradient(180deg, rgba(18,52,86,0.25) 0%, rgba(18,52,86,0.2) 100%), #f0f1f6"`);
    expect(colorBackground({ mode: "color", style: "solid", colors: ["#abc"], intensity: 20 } as never, true)).toMatchInlineSnapshot(`"linear-gradient(180deg, rgba(170,187,204,0.25) 0%, rgba(170,187,204,0.2) 100%), #0e0e16"`);
  });

  it("DEDUP.color.2 (union, workspaceBackground already did it) a 3-digit colour is read as its 6-digit form in hexToHsl too", () => {
    expect(hexToHsl("#fff")).toEqual([0, 0, 100]);
    expect(hexToHsl("#f00")).toEqual(hexToHsl("#ff0000"));
  });
});

// ---- D3 frappe/feedback: one error-text rule (describeError / refusalTextsOf / safeErrorText) --------------------------

describe("DEDUP.error one 'server messages or the error's own text' rule", () => {
  const server = (status: number, messages: string[], message = "Raw message") =>
    new FrappeError(message, status, status === 403 ? "PermissionError" : "ValidationError", { messages: messages.map((m) => ({ message: m })) });

  it("DEDUP.error.1 describeError: visible messages, else (or on a 403) the error's message; plain Error / string / unknown", () => {
    expect(describeError(server(417, ["<b>Missing</b> value", "Second"]))).toEqual({ kind: "validation", bodies: ["<b>Missing</b> value", "Second"] });
    expect(describeError(server(403, ["Shown"], "Not allowed"))).toMatchObject({ bodies: ["Not allowed"] });
    expect(describeError(server(417, [], "Only own"))).toMatchObject({ bodies: ["Only own"] });
    expect(describeError(new Error("plain"))).toEqual({ kind: "server", bodies: ["plain"] });
    expect(describeError("text")).toEqual({ kind: "server", bodies: ["text"] });
    expect(describeError(42)).toEqual({ kind: "server", bodies: [] });
  });

  it("DEDUP.error.2 refusalTextsOf: the same rule, HTML stripped and whitespace squashed", () => {
    expect(refusalTextsOf(server(417, ["<b>Missing</b>   value", ""]))).toEqual(["Missing value"]);
    expect(refusalTextsOf(server(403, ["Shown"], "  Not   allowed "))).toEqual(["Not allowed"]);
    expect(refusalTextsOf(server(417, [], "Only own"))).toEqual(["Only own"]);
  });

  it("DEDUP.error.3 safeErrorText: an Error's / string's text, else the fallback", () => {
    expect(safeErrorText(new Error("boom"), "fb")).toBe("boom");
    expect(safeErrorText("said", "fb")).toBe("said");
    expect(safeErrorText(undefined, "fb")).toBe("fb");
  });
});

// ---- D4 ServerHtml.htmlToText (one-line server text) ---------------------------------------------------------------

describe("DEDUP.text ServerHtml htmlToText", () => {
  it("DEDUP.text.1 tags → spaces, <br> → newline, entities decoded, whitespace collapsed", () => {
    expect(htmlToText("<b>Missing</b> value<br>for <i>Customer</i>")).toBe("Missing value\nfor Customer");
    expect(htmlToText("a &amp; b &lt;c&gt; &quot;d&quot; &#39;e&#39;&nbsp;f")).toBe("a & b <c> \"d\" 'e' f");
    expect(htmlToText("  <p>x</p>  ")).toBe("x");
  });

  it("DEDUP.text.2 (fix) an escaped entity is decoded once: '&amp;lt;' reads '&lt;', not '<'", () => {
    expect(htmlToText("Use &amp;lt;b&amp;gt; for bold")).toBe("Use &lt;b&gt; for bold");
    expect(htmlToText("&amp;amp;")).toBe("&amp;");
  });
});

// ---- D5 dot tones (frappe/feedback TONE_DOT vs primitives/status-dot TONE) -------------------------------------------

describe("DEDUP.tone the message dots use the status-dot tone classes", () => {
  it("DEDUP.tone.1 TONE_DOT classes", () => {
    expect(TONE_DOT).toEqual({ info: "bg-info", success: "bg-success", warning: "bg-warning", destructive: "bg-destructive", default: "bg-muted-foreground" });
  });
});

// ---- D6 'typing in a field' (shell/search isEditableTarget) ----------------------------------------------------------

describe("DEDUP.typing the global shortcut skips editable targets", () => {
  it("DEDUP.typing.1 input / textarea / select / contenteditable element: editable; a button / null: not", () => {
    const host = document.createElement("div");
    host.innerHTML = '<input id="i"><textarea id="t"></textarea><select id="s"></select><button id="b"></button>';
    document.body.append(host);
    for (const id of ["i", "t", "s"]) expect(isEditableTarget(document.getElementById(id)), id).toBe(true);
    expect(isEditableTarget(document.getElementById("b"))).toBeFalsy();
    expect(isEditableTarget(null)).toBeFalsy();
    host.remove();
  });

  it("DEDUP.typing.2 (union, RecordMenu's rule) a node INSIDE a contenteditable editor counts as typing", () => {
    const host = document.createElement("div");
    host.innerHTML = '<div contenteditable="true"><p><b id="inner">x</b></p></div>';
    document.body.append(host);
    expect(isEditableTarget(document.getElementById("inner"))).toBe(true);
    host.remove();
  });
});

// ---- D7 ThemeProvider "auto" follows the OS (own matchMedia listener → the shared media store) -----------------------

function ThemeReadout() {
  const { theme, themePreference } = useTheme();
  return <output data-testid="theme">{`${themePreference}:${theme}`}</output>;
}

describe("DEDUP.media ThemeProvider auto theme", () => {
  it("DEDUP.media.1 'auto' reads the OS scheme and follows its change; a fixed choice ignores it", () => {
    dark = true;
    render(<ThemeProvider defaultTheme="auto" storageKeys={null}><ThemeReadout /></ThemeProvider>);
    expect(screen.getByTestId("theme").textContent).toBe("auto:dark");
    dark = false;
    act(() => { for (const l of mqls.get("(prefers-color-scheme: dark)")?.listeners ?? []) l({ matches: false }); });
    expect(screen.getByTestId("theme").textContent).toBe("auto:light");
    cleanup();
    dark = true;
    render(<ThemeProvider defaultTheme="light" storageKeys={null}><ThemeReadout /></ThemeProvider>);
    expect(screen.getByTestId("theme").textContent).toBe("light:light");
  });
});

// ---- D8 roundNumber: fields/lib/number (NumberInput's commit) vs frappe/services/format (Frappe's _round / flt) -------
import { roundNumber as fieldsRound } from "../src/fields/lib/number";
import { roundNumber as frappeRound } from "../src/frappe/services/format";

describe("DEDUP.round one rounding (Frappe's number_format.js _round / utils/data.py rounded)", () => {
  const METHODS = ["Banker's Rounding (legacy)", "Banker's Rounding", "Commercial Rounding"] as const;
  const VALUES = [2.345, 2.355, 1.005, 2.5, 3.5, -2.5, -2.345, 0.125, 0.135, 1.115, 10.075, 123.456, -0.5, 0, 1e-7, 2.675];

  it("DEDUP.round.1 fields' own guards: no precision → the value; not finite → the value; no -0; precision clamped", () => {
    expect(fieldsRound(1.2345, null)).toBe(1.2345);
    expect(fieldsRound(1.2345, undefined)).toBe(1.2345);
    expect(fieldsRound(Number.NaN, 2)).toBeNaN();
    expect(fieldsRound(Number.POSITIVE_INFINITY, 2)).toBe(Number.POSITIVE_INFINITY);
    expect(Object.is(fieldsRound(-0.001, 2), -0)).toBe(false);
    expect(fieldsRound(1.23456, 2.9)).toBe(1.23);
  });

  it("DEDUP.round.2 Banker's / Commercial and precision 0: the two copies already agree", () => {
    for (const m of METHODS) for (const p of [0, 1, 2, 3]) for (const v of VALUES) {
      if (m === "Banker's Rounding (legacy)" && p > 0) continue;
      expect(fieldsRound(v, p, m) + 0, `${m} p${p} ${v}`).toBe(frappeRound(v, p, m) + 0); // +0: fields never returns -0
    }
  });

  it("DEDUP.round.3 (fix, Desk parity) legacy method at precision > 0 rounds an exact half UP like Frappe (2.345 → 2.35), so NumberInput stores what the server's flt() keeps", () => {
    expect(frappeRound(2.345, 2)).toBe(2.35);
    expect(frappeRound(1.005, 2)).toBe(1.01);
    expect(frappeRound(0.125, 2)).toBe(0.13);
    expect(frappeRound(-2.345, 2)).toBe(-2.35);
    for (const p of [1, 2, 3]) for (const v of VALUES) expect(fieldsRound(v, p) + 0, `legacy p${p} ${v}`).toBe(frappeRound(v, p) + 0);
  });
});

// ---- D9 ToggleGroup type="single" = a proper radio group (the Showcase's ProfileSwitch / viewport radios re-implemented it)
import { ToggleGroup, ToggleGroupItem } from "../src/primitives/toggle-group";

describe("DEDUP.radio ToggleGroup single: radiogroup, roving tab stop on the checked radio, arrows move AND select (RTL mirrored)", () => {
  function Group({ onPick, start = "b", dir }: { onPick?: (v: string) => void; start?: string; dir?: "ltr" | "rtl" }) {
    const [v, setV] = React.useState(start);
    return (
      <ToggleGroup type="single" value={v} onValueChange={(n) => { if (n) { setV(n); onPick?.(n); } }} aria-label="Pick" dir={dir}>
        {["a", "b", "c"].map((x) => <ToggleGroupItem key={x} value={x} aria-label={x.toUpperCase()}>{x}</ToggleGroupItem>)}
        <ToggleGroupItem value="d" aria-label="D" disabled>d</ToggleGroupItem>
      </ToggleGroup>
    );
  }
  const radio = (n: string) => screen.getByRole("radio", { name: n });

  it("DEDUP.radio.1 roles, aria-checked and tabindex follow the value; classes unchanged (toggleVariants)", () => {
    wrap(<Group />);
    expect(screen.getByRole("radiogroup", { name: "Pick" })).toBeTruthy();
    expect(["A", "B", "C"].map((n) => radio(n).getAttribute("aria-checked"))).toEqual(["false", "true", "false"]);
    expect(["A", "B", "C"].map((n) => radio(n).getAttribute("tabindex"))).toEqual(["-1", "0", "-1"]);
    expect(radio("B").className).toContain("data-[state=on]:bg-accent");
  });

  it("DEDUP.radio.2 arrows select synchronously and wrap, skip disabled; Home / End; RTL mirrors Left / Right", () => {
    const picks: string[] = [];
    wrap(<Group onPick={(v) => picks.push(v)} />);
    fireEvent.keyDown(radio("B"), { key: "ArrowRight" });
    expect(picks).toEqual(["c"]);
    expect(document.activeElement).toBe(radio("C"));
    expect(radio("C").getAttribute("tabindex")).toBe("0");
    fireEvent.keyDown(radio("C"), { key: "ArrowDown" }); // D is disabled → wraps to A
    fireEvent.keyDown(radio("A"), { key: "ArrowLeft" });
    fireEvent.keyDown(radio("C"), { key: "Home" });
    fireEvent.keyDown(radio("A"), { key: "End" });
    expect(picks).toEqual(["c", "a", "c", "a", "c"]);
    document.documentElement.dir = "rtl";
    fireEvent.keyDown(radio("C"), { key: "ArrowLeft" }); // RTL: left is next
    document.documentElement.dir = "";
    expect(picks.at(-1)).toBe("a");
    cleanup();
    const p2: string[] = [];
    wrap(<Group onPick={(v) => p2.push(v)} dir="rtl" />);
    fireEvent.keyDown(radio("B"), { key: "ArrowLeft" });
    expect(p2).toEqual(["c"]);
  });

  it("DEDUP.radio.3 uncontrolled (defaultValue) too; type=multiple keeps Radix's toolbar behaviour", () => {
    wrap(<ToggleGroup type="single" defaultValue="x" aria-label="U"><ToggleGroupItem value="x" aria-label="X">x</ToggleGroupItem><ToggleGroupItem value="y" aria-label="Y">y</ToggleGroupItem></ToggleGroup>);
    fireEvent.keyDown(radio("X"), { key: "ArrowRight" });
    expect(radio("Y").getAttribute("aria-checked")).toBe("true");
    expect(radio("Y").getAttribute("tabindex")).toBe("0");
    cleanup();
    wrap(<ToggleGroup type="multiple" aria-label="M"><ToggleGroupItem value="p" aria-label="P">p</ToggleGroupItem></ToggleGroup>);
    expect(screen.getByRole("toolbar", { name: "M" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "P" }).getAttribute("aria-pressed")).toBe("false");
  });
});
