// @vitest-environment node
/**
 * 0.12.0 final: StatusBadge's brand pill tint. `bg-primary/12` is not on Tailwind's opacity scale, so it generated no rule
 * and the brand pill rendered with no tint. The class it uses now must compile to a 12% --primary background.
 */
import { describe, expect, it } from "vitest";
import { PILL } from "../src/record/StatusBadge";
import { buildPackageCss } from "./helpers/browser-css";

describe("StatusBadge brand tint", () => {
  it("the brand pill's background class generates a 12% primary tint rule", async () => {
    const bg = PILL.brand.split(/\s+/).find((c) => c.startsWith("bg-"))!;
    expect(bg).toBeTruthy();
    const css = await buildPackageCss(`<span class="${PILL.brand}"></span>`);
    const sel = "." + bg.replace(/[/[\].]/g, (m) => `\\${m}`);
    const i = css.indexOf(sel + " {");
    expect(i, `no rule generated for ${bg}`).toBeGreaterThan(-1);
    const rule = css.slice(i, css.indexOf("}", i));
    expect(rule).toMatch(/background-color:\s*hsl\(var\(--primary\)\s*\/\s*0\.12\)/);
  }, 30000);

  it("the old `bg-primary/12` class indeed generates nothing (regression guard for the reason of the fix)", async () => {
    const css = await buildPackageCss(`<span class="bg-primary/12"></span>`);
    expect(css).not.toContain(".bg-primary\\/12");
  }, 30000);

  it("the timeline keeps its own 10% brand tint", async () => {
    const { readFileSync } = await import("node:fs");
    const src = readFileSync(require.resolve("../src/record/Timeline.tsx"), "utf8");
    expect(src).toContain('PILL.brand.replace("bg-primary/[0.12]", "bg-primary/10")');
    expect(PILL.brand).toContain("bg-primary/[0.12]");
  });
});
