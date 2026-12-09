/**
 * 0.12.0 final consolidation — dedup "initials helpers x8" / "Initials in shell".
 * Characterization: the eight helpers as they were at freeze/record5-1c8364e (copied verbatim below) against the one
 * canonical `initials` (src/lib/initials.ts) with the options each call site now passes. Every name of the corpus gives
 * the same letters, except the two documented fixes (bidi isolates, astral code points) checked separately.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { initials, type InitialsOptions } from "../src/lib/initials";
import { initials as recordInitials } from "../src/record/format";
import { initialsOf } from "../src/list/views/ImageGrid";
import { userInitials } from "../src/shell/UserMenu";

// ---- frozen copies (1c8364e) ------------------------------------------------------------------------------------------
const OLD = {
  /** src/record/format.ts:5 — UserAvatar (Share/Assign/AssigneeGroup), LikedBy, FrappeRecordPage header tile */
  recordFormat: (name: string): string => {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return "?";
    return (parts.length === 1 ? parts[0].slice(0, 2) : parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  },
  /** src/record/RecordRail.tsx:397 — rail footer "Seen by" */
  recordRail: (name: string) => name.split(/\s+/).map((w) => w[0]).filter(Boolean).slice(0, 2).join("").toUpperCase(),
  /** src/record/Timeline.tsx:147 — timeline author avatar */
  timeline: (name?: string) => (name ?? "").replace(/[⁨⁩]/g, "").trim().split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?",
  /** src/frappe/form/FrappeFormView.tsx:320 — form image placeholder */
  formView: (text: string) => text.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("") || "?",
  /** src/frappe/list/cells.tsx:18 — list assignee avatars */
  listCells: (s: string) => s.split(/[\s@.]+/).filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("") || "?",
  /** src/list/views/ImageGrid.tsx:20 — public initialsOf */
  imageGrid: (title: string, max = 2): string => {
    const words = title.replace(/[^\p{L}\p{N}\s]/gu, " ").trim().split(/\s+/).filter(Boolean);
    if (!words.length) return "?";
    return words.slice(0, max).map((w) => [...w][0]!.toUpperCase()).join("");
  },
  /** src/shell/UserMenu.tsx:50 — public userInitials */
  userMenu: (fullName: string) => fullName.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase(),
  /** src/shell/search/parts.tsx:41 — global search row avatar */
  search: (label: string) => label.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? "").join(""),
};

/** The options each call site passes now (must match the source; asserted per site below). */
const SITE: Record<keyof typeof OLD, InitialsOptions> = {
  recordFormat: { pick: "first-last" },
  recordRail: { fallback: "" },
  timeline: {},
  formView: {},
  listCells: { separator: /[\s@.]+/ },
  imageGrid: { stripSymbols: true },
  userMenu: { fallback: "" },
  search: { fallback: "" },
};

const CORPUS = [
  "", " ", "   ", "Ali", "ali", "Ali Hassan", "  Ali   Hassan  ", "Ali Bin Hassan", "sara ahmed ali", "administrator",
  "a@b.com", "ali.hassan@example.com", "john.doe", "Ali (Sales)", "(Sales) Team", "O'Brien Kelly", "-", "--- ---", "#1 Customer",
  "محمد علي", "محمد", "علي بن حسن", "Ünal Özdemir", "élodie dupont", "x", "X Y Z", "123 456", "Δημήτρης Παπαδόπουλος", "\tTab\tName",
  "Mary-Jane Watson", "ß straße",
];

describe("FINAL.initials — one canonical initials()", () => {
  for (const site of Object.keys(OLD) as (keyof typeof OLD)[]) {
    it(`FINAL.initials.${site}: every corpus name keeps its letters`, () => {
      const old = OLD[site] as (s: string) => string;
      for (const name of CORPUS) expect([name, initials(name, SITE[site])]).toEqual([name, old(name)]);
    });
  }

  it("FINAL.initials.max: ImageGrid's max keeps working (initialsOf(title, 3))", () => {
    for (const name of CORPUS) expect(initialsOf(name, 3)).toBe(OLD.imageGrid(name, 3));
  });

  it("FINAL.initials.public: the public / shared wrappers delegate with their site's options", () => {
    for (const name of CORPUS) {
      expect(recordInitials(name)).toBe(OLD.recordFormat(name));
      expect(initialsOf(name)).toBe(OLD.imageGrid(name));
      expect(userInitials(name)).toBe(OLD.userMenu(name));
    }
  });

  it("FINAL.initials.fix-isolates: a name wrapped in bidi isolates gives its letters (was an invisible mark on all sites but Timeline/ImageGrid)", () => {
    const wrapped = "⁨Ali Hassan⁩";
    expect(OLD.userMenu(wrapped)).toBe("⁨H"); // before: the isolate itself as the first "letter"
    expect(userInitials(wrapped)).toBe("AH");
    expect(recordInitials(wrapped)).toBe("AH");
    expect(initials(wrapped, SITE.listCells)).toBe("AH");
  });

  it("FINAL.initials.fix-astral: an astral first character is taken whole (was half a surrogate pair)", () => {
    const name = "𝒜li 𝔅ob";
    expect(OLD.userMenu(name)).toHaveLength(2); // two lone surrogates
    expect(userInitials(name)).toBe("𝒜𝔅");
  });

  it("FINAL.initials.sites: each call site calls the canonical function with its options (no local copy left)", () => {
    const src = (f: string) => readFileSync(`${process.cwd()}/src/${f}`, "utf8");
    expect(src("record/format.ts")).toContain('initialsOf(name, { pick: "first-last" })');
    expect(src("record/RecordRail.tsx")).toContain('initials(name, { fallback: "" })');
    expect(src("record/Timeline.tsx")).toContain("{initials(item.actor)}");
    expect(src("frappe/form/FrappeFormView.tsx")).toContain("initials={initials(frappeDocTitle(doc, meta))}");
    expect(src("frappe/list/cells.tsx")).toContain("initials(s, { separator: /[\\s@.]+/ })");
    expect(src("list/views/ImageGrid.tsx")).toContain("initials(title, { max, stripSymbols: true })");
    expect(src("shell/UserMenu.tsx")).toContain('initials(fullName, { fallback: "" })');
    expect(src("shell/search/parts.tsx")).toContain('initials(item.label, { fallback: "" })');
    for (const f of ["record/RecordRail.tsx", "record/Timeline.tsx", "frappe/form/FrappeFormView.tsx", "frappe/list/cells.tsx", "list/views/ImageGrid.tsx", "shell/UserMenu.tsx", "shell/search/parts.tsx"])
      expect(src(f)).not.toMatch(/\.split\(\/[^/]*\/\)[^;\n]*\[0\][^;\n]*toUpperCase/);
  });
});
