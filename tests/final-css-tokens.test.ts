// 0.12.0 final consolidation (dedup "CSS tokens theme.css / glass.css"): a `.sf-theme` token with the SAME value in both
// sheets lives in theme.css only (scripts/extract-css.mjs dropTokensThemeAlreadyDeclares); the tokens whose values
// DIFFER stay in both as documented glass overrides. Both documented load orders (path A: theme via Tailwind, then
// glass.css; path B: full.css = compiled theme + glass appended) put glass last on the same selector, so the effective
// values below are what every documented consumer gets — unchanged by the dedup (Chromium-measured before/after).
import { describe, expect, it } from "vitest";
import * as fs from "node:fs";
import postcss from "postcss";

function sfThemeTokens(file: string): Map<string, string> {
  const m = new Map<string, string>();
  postcss.parse(fs.readFileSync(file, "utf8")).walkRules((r) => {
    if (r.selector === ".sf-theme") r.walkDecls(/^--/, (d) => { m.set(d.prop, d.value); });
  });
  return m;
}

const theme = sfThemeTokens("styles/theme.css");
const glass = sfThemeTokens("styles/glass.css");
const both = [...glass.keys()].filter((k) => theme.has(k)).sort();

describe("CSS tokens declared by theme.css and glass.css", () => {
  it("no token is declared twice with the same value (one source of truth: theme.css)", () => {
    expect(both.filter((k) => theme.get(k) === glass.get(k))).toEqual([]);
  });
  it("the only tokens in both sheets are the four intentional glass overrides, values pinned", () => {
    expect(Object.fromEntries(both.map((k) => [k, [theme.get(k), glass.get(k)]]))).toEqual({
      "--ease-out": ["ease-out", "cubic-bezier(0.5, 0, 0, 1)"],
      "--font-mono": ["'Geist Mono', 'SFMono-Regular', monospace", 'ui-monospace, "SF Mono", "Cascadia Code", Menlo, monospace'],
      "--z-base": ["0", "1"],
      "--z-overlay": ["550", "300"],
    });
  });
  it("effective values in the documented order (theme, then glass) are the pre-dedup ones", () => {
    const effective = (k: string) => glass.get(k) ?? theme.get(k);
    expect(Object.fromEntries(["--z-base", "--z-sticky", "--z-overlay", "--z-tooltip", "--ease-out", "--font-mono", "--z-dock", "--z-dropdown"].map((k) => [k, effective(k)]))).toEqual({
      "--z-base": "1", "--z-sticky": "100", "--z-overlay": "300", "--z-tooltip": "400",
      "--ease-out": "cubic-bezier(0.5, 0, 0, 1)", "--font-mono": 'ui-monospace, "SF Mono", "Cascadia Code", Menlo, monospace',
      "--z-dock": "200", "--z-dropdown": "200",
    });
  });
  it("theme.css keeps every DS token (theme-only and reversed loads see what they saw before)", () => {
    expect([theme.get("--z-base"), theme.get("--z-sticky"), theme.get("--z-overlay"), theme.get("--z-tooltip")]).toEqual(["0", "100", "550", "400"]);
  });
});
