/**
 * 0.12.0 final consolidation — the record remainders of record.5's DONE shared helpers:
 * "Hex colour parsing" (record/lifecycle.ts), "Typing-target check for shortcuts" (RecordMenu typingIn),
 * "Error text rule" (inline `e instanceof Error ? e.message : String(e)` → errorText(e, { stringify: true })),
 * "Dot tone classes" (StatusBadge DOT → STATUS_DOT_TONE). Each: frozen copy (1c8364e) vs the canonical helper.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { render } from "@testing-library/react";
import { lifecycleTone } from "../src/record/lifecycle";
import { isTypingTarget } from "../src/lib/typingTarget";
import { errorText } from "../src/lib/errorText";
import { errorText as recordErrorText } from "../src/record/format";
import { StatusBadge } from "../src/record/StatusBadge";

// ---- frozen copies (1c8364e) ------------------------------------------------------------------------------------------
const oldHexHueSat = (hex?: string): { h: number; s: number } | undefined => {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex ?? "");
  if (!m) return undefined;
  const v = m[1].length === 3 ? m[1].split("").map((c) => c + c).join("") : m[1];
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
  if (d === 0) return { h: 0, s: 0 };
  const s = d / (1 - Math.abs(2 * l - 1));
  const h = max === r ? 60 * (((g - b) / d) % 6) : max === g ? 60 * ((b - r) / d + 2) : 60 * ((r - g) / d + 4);
  return { h: (h + 360) % 360, s };
};
function oldTone(color?: string) {
  const c = oldHexHueSat(color);
  if (c && c.s < 0.15) return "neutral";
  if (c && c.s >= 0.5 && (c.h <= 20 || c.h >= 340)) return "danger";
  return "success";
}
const oldTypingIn = (el: EventTarget | null): boolean => {
  const n = el as HTMLElement | null;
  if (!n || typeof n.closest !== "function") return false;
  if (n.tagName === "INPUT" || n.tagName === "TEXTAREA" || n.tagName === "SELECT" || n.isContentEditable) return true;
  return !!n.closest('[contenteditable=""],[contenteditable="true"],[contenteditable="plaintext-only"]');
};
const oldInlineError = (e: unknown) => (e instanceof Error ? e.message : String(e));
const OLD_DOT: Record<string, string> = { neutral: "bg-muted-foreground", success: "bg-success", warning: "bg-warning", danger: "bg-destructive", info: "bg-info", brand: "bg-primary" };

const src = (f: string) => readFileSync(`${process.cwd()}/src/${f}`, "utf8");

describe("FINAL.remainders", () => {
  it("FINAL.hex.1 lifecycleTone: every #RGB colour, 6-digit samples and bad input give the old tone", () => {
    const hex = "0123456789abcdef";
    const colours: (string | undefined)[] = [undefined, "", "red", "#12", "#12345", "#1234567", "#ggg", " #fff", "rgb(0,0,0)"];
    for (const r of hex) for (const g of hex) for (const b of hex) colours.push(`#${r}${g}${b}`);
    for (let i = 0; i < 4000; i++) colours.push("#" + ((i * 2654435761) >>> 0).toString(16).padStart(8, "0").slice(0, 6));
    colours.push("ABCDEF", "abc", "#E24C4C", "#ff0000", "#ff2a00", "#ff0055", "#808080", "#7f8c8d");
    const onThreshold = (c?: string) => {
      const v = oldHexHueSat(c);
      return !!v && [v.h - 20, v.h - 340, v.s - 0.5, v.s - 0.15].some((d) => Math.abs(d) < 1e-9);
    };
    let boundary = 0;
    for (const c of colours) {
      const tone = lifecycleTone({ phase: "closed", color: c } as never);
      if (!onThreshold(c)) expect([c, tone]).toEqual([c, oldTone(c)]);
      else {
        boundary++; // documented inclusive rule (exact arithmetic): s ≥ 0.5 and (h ≤ 20 or h ≥ 340) → danger; s < 0.15 → neutral
        const v = oldHexHueSat(c)!;
        const s = Math.round(v.s * 1e9) / 1e9, h = Math.round(v.h * 1e9) / 1e9;
        expect([c, tone]).toEqual([c, s < 0.15 ? "neutral" : s >= 0.5 && (h <= 20 || h >= 340) ? "danger" : "success"]);
      }
    }
    expect(boundary).toBeGreaterThan(0);
    // the colours the Frappe workflow adapter gives closed states (workflow.ts) — what the Appliance app shows — are unchanged
    expect(lifecycleTone({ phase: "closed", color: "#dc2626" } as never)).toBe(oldTone("#dc2626"));
    expect(lifecycleTone({ phase: "closed", color: "#6b7280" } as never)).toBe(oldTone("#6b7280"));
    expect(src("record/lifecycle.ts")).toContain("rgbToHsl(hexToRgb(hex))");
  });

  it("FINAL.typing.1 RecordMenu shortcuts use lib isTypingTarget — same answer as the old typingIn", () => {
    document.body.innerHTML = `<input id="i"><textarea id="t"></textarea><select id="s"></select><button id="b"></button>
      <div contenteditable="true" id="ce"><b id="inner">x</b></div><div contenteditable="false"><span id="no">y</span></div><svg id="svg"></svg>`;
    const targets: (EventTarget | null)[] = [null, window, document, document.body, ...["i", "t", "s", "b", "ce", "inner", "no", "svg"].map((id) => document.getElementById(id))];
    for (const t of targets) expect(isTypingTarget(t)).toBe(oldTypingIn(t));
    expect(src("record/RecordMenu.tsx")).not.toContain("typingIn");
    expect(src("record/RecordMenu.tsx")).toContain("isTypingTarget(e.target)");
  });

  it("FINAL.error.1 errorText(e, { stringify: true }) is the old inline expression; the default rule is unchanged", () => {
    const values: unknown[] = [new Error("boom"), new TypeError("t"), "plain", "", undefined, null, 0, 42, false, { a: 1 }, ["x"], Symbol.for("s")];
    for (const v of values) {
      expect(errorText(v, { stringify: true })).toBe(oldInlineError(v));
      expect(recordErrorText(v)).toBe(v instanceof Error ? v.message : typeof v === "string" ? v : "");
    }
    for (const f of ["primitives/editable-title.tsx", "record/useAsyncOptions.ts", "record/FieldDesigner.tsx", "frappe/search/FrappeLinkSearchDialog.tsx", "frappe/feedback/refusal.tsx"])
      expect([f, src(f).includes("instanceof Error ? e.message")]).toEqual([f, false]);
  });

  it("FINAL.dot.1 StatusBadge dots keep their classes, now from STATUS_DOT_TONE", () => {
    for (const tone of Object.keys(OLD_DOT)) {
      const { container, unmount } = render(<StatusBadge label="x" tone={tone as never} />);
      const dot = container.querySelector("span[aria-hidden]")!;
      expect([tone, dot.className.includes(OLD_DOT[tone])]).toEqual([tone, true]);
      unmount();
    }
    expect(src("record/StatusBadge.tsx")).toContain("STATUS_DOT_TONE.destructive");
  });
});
