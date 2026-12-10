/**
 * 0.12 icon standard (P0): icon size tokens, the zero-specificity 16 px default inside Button / DropdownMenuItem /
 * SubTrigger, and the icon-only hook. jsdom has no cascade, so the glyph size is resolved here from the real CSS: the
 * Tailwind utilities generated for the rendered markup + the package's styles/theme.css, ordered by specificity then
 * source order (the browser's rule). The rendered-browser proof is e2e/icon-standard/.
 */
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import * as React from "react";
import fs from "node:fs";
import path from "node:path";
import postcss from "postcss";
import tailwindcss from "tailwindcss";
import sp from "postcss-selector-parser";
import { cleanup, render } from "@testing-library/react";
import { Trash2, X } from "lucide-react";
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSub, DropdownMenuSubTrigger, DropdownMenuTrigger, ICON_BUTTON_CLASS, ICON_CLASS, ICON_SIZE } from "../src";
import { polyfills } from "./helpers/form-harness";

beforeAll(polyfills);
afterEach(cleanup);

const THEME_CSS = fs.readFileSync(path.resolve(__dirname, "../styles/theme.css"), "utf8");

type Spec = [a: number, b: number, c: number];
function specificity(selector: string): Spec {
  const one = (sel: sp.Selector | sp.Pseudo | sp.Container): Spec => {
    const s: Spec = [0, 0, 0];
    sel.each((n) => {
      if (n.type === "id") s[0]++;
      else if (n.type === "class" || n.type === "attribute") s[1]++;
      else if (n.type === "tag") s[2]++;
      else if (n.type === "pseudo") {
        const name = n.value.toLowerCase();
        if (name === ":where") return;
        if (name === ":is" || name === ":not" || name === ":has") {
          const max = (n.nodes as sp.Selector[]).map(one).sort(cmp).pop() ?? [0, 0, 0];
          s[0] += max[0]; s[1] += max[1]; s[2] += max[2];
        } else if (name.startsWith("::")) s[2]++;
        else s[1]++;
      }
    });
    return s;
  };
  let out: Spec = [0, 0, 0];
  sp((root) => { out = one(root.first); }).processSync(selector);
  return out;
}
const cmp = (a: Spec, b: Spec) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2];

/** width of `el` from the given stylesheets (top-level rules only: no @media — a glyph never depends on the pointer) */
async function resolvedWidth(container: HTMLElement, el: Element): Promise<string | null> {
  // the class lists as written (outerHTML would escape `&` as `&amp;`, which Tailwind's extractor does not read back)
  const classes = [container, ...container.querySelectorAll("*")].map((e) => e.getAttribute("class") ?? "").join(" ");
  const tw = await postcss([tailwindcss({ content: [{ raw: classes, extension: "txt" }], corePlugins: { preflight: false } })])
    .process("@tailwind utilities;", { from: undefined });
  const rules: { sel: string; spec: Spec; order: number; width: string }[] = [];
  let order = 0;
  for (const css of [tw.css, THEME_CSS]) {
    postcss.parse(css).walkRules((r) => {
      if (r.parent?.type === "atrule") return;
      const w = r.nodes.find((d) => d.type === "decl" && d.prop === "width") as postcss.Declaration | undefined;
      order++;
      if (!w) return;
      for (const sel of r.selectors) rules.push({ sel, spec: specificity(sel), order, width: w.value });
    });
  }
  const hits = rules.filter((r) => { try { return el.matches(r.sel); } catch { return false; } });
  hits.sort((a, b) => cmp(a.spec, b.spec) || a.order - b.order);
  return hits.pop()?.width ?? null;
}

const inTheme = (ui: React.ReactNode) => render(<div className="sf-theme">{ui}</div>);

describe("0.12 icon standard — tokens", () => {
  it("ICON_SIZE is the 12 / 14 / 16 / 20 / 24 scale and ICON_CLASS names the stylesheet classes", () => {
    expect(ICON_SIZE).toEqual({ xs: 12, sm: 14, md: 16, lg: 20, xl: 24 });
    for (const [k, px] of Object.entries(ICON_SIZE)) {
      const cls = ICON_CLASS[k as keyof typeof ICON_CLASS];
      expect(cls).toBe(`sf-icon-${k}`);
      expect(THEME_CSS).toMatch(new RegExp(`--sf-icon-${k}: ${px / 16}rem`));
      expect(THEME_CSS).toContain(`\n.sf-icon-${k} { width: var(--sf-icon-${k}, ${px / 16}rem); height: var(--sf-icon-${k}, ${px / 16}rem); }`);
    }
  });
  it("no stylesheet rule sizes an svg inside a media query (glyph size never depends on pointer / viewport)", () => {
    const bad: string[] = [];
    postcss.parse(THEME_CSS).walkAtRules("media", (m) => m.walkRules((r) => {
      if (/svg|sf-icon-(xs|sm|md|lg|xl)\b/.test(r.selector) && r.nodes.some((d) => d.type === "decl" && /^(width|height)$/.test(d.prop))) bad.push(r.selector);
    }));
    expect(bad).toEqual([]);
  });
});

describe("0.12 icon standard — Button gives a 16 px default that never overrides the icon's own size", () => {
  it("Button no longer carries the (0,1,1) [&_svg]:size-4; the default is :where()-wrapped", () => {
    const { getByRole } = inTheme(<Button>Go</Button>);
    const cls = getByRole("button").className;
    expect(cls).toContain("[:where(&)_svg]:size-4");
    expect(cls).not.toContain("[&_svg]:size-4");
    expect(specificity(":where(.\\[\\:where\\(\\&\\)_svg\\]\\:size-4) svg")).toEqual([0, 0, 1]);
  });
  it("an icon with no size class is 16 px (plain <svg> and a lucide icon)", async () => {
    const { container, getAllByRole } = inTheme(<><Button aria-label="a"><svg data-k="plain" /></Button><Button aria-label="b"><Trash2 data-k="lucide" /></Button></>);
    expect(getAllByRole("button")).toHaveLength(2);
    expect(await resolvedWidth(container, container.querySelector("[data-k=plain]")!)).toBe("1rem");
    const lucide = container.querySelector("[data-k=lucide]")!;
    expect(lucide.getAttribute("class")).toMatch(/lucide-trash-2/); // lucide's own classes carry no size
    expect(await resolvedWidth(container, lucide)).toBe("1rem");
  });
  it("an explicit size-3.5 / h-3.5 w-3.5 / sf-icon-sm / sf-icon-lg on the icon is respected", async () => {
    const { container } = inTheme(<Button size="sm">
      <X data-k="size" className="size-3.5" /><X data-k="pair" className="h-3.5 w-3.5" /><X data-k="token" className={ICON_CLASS.sm} /><X data-k="lg" className="sf-icon-lg" />Go
    </Button>);
    expect(await resolvedWidth(container, container.querySelector("[data-k=size]")!)).toBe("0.875rem");
    expect(await resolvedWidth(container, container.querySelector("[data-k=pair]")!)).toBe("0.875rem");
    expect(await resolvedWidth(container, container.querySelector("[data-k=token]")!)).toBe("var(--sf-icon-sm, 0.875rem)");
    expect(await resolvedWidth(container, container.querySelector("[data-k=lg]")!)).toBe("var(--sf-icon-lg, 1.25rem)");
  });
});

describe("0.12 icon standard — DropdownMenuItem / SubTrigger defaults", () => {
  it("a menu item's direct icon is 16 px by default; an explicit class wins; the sub-trigger chevron is 16 px", async () => {
    const { baseElement } = inTheme(
      <DropdownMenu open>
        <DropdownMenuTrigger>Menu</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem><Trash2 data-k="item" />Delete</DropdownMenuItem>
          <DropdownMenuItem><X data-k="item-sm" className="sf-icon-sm" />Close</DropdownMenuItem>
          <DropdownMenuSub><DropdownMenuSubTrigger data-k="sub">More</DropdownMenuSubTrigger></DropdownMenuSub>
        </DropdownMenuContent>
      </DropdownMenu>,
    );
    const root = baseElement as HTMLElement;
    const item = root.querySelector("[data-k=item]")!;
    expect(item.closest("[role=menuitem]")!.className).toContain("[:where(&)>svg]:size-4");
    expect(await resolvedWidth(root, item)).toBe("1rem");
    expect(await resolvedWidth(root, root.querySelector("[data-k=item-sm]")!)).toBe("var(--sf-icon-sm, 0.875rem)");
    const chevron = root.querySelector("[data-k=sub] svg")!;
    expect(await resolvedWidth(root, chevron)).toBe("1rem");
  });
});

describe("0.12 icon standard — the icon-only hook", () => {
  it("Button size icon / icon-sm carry sf-icon-button (also through asChild); text sizes do not", () => {
    const { getByLabelText, getByText } = inTheme(<>
      <Button size="icon" aria-label="i"><X /></Button>
      <Button size="icon-sm" aria-label="s"><X /></Button>
      <Button size="icon" asChild><a href="#x" aria-label="link"><X /></a></Button>
      <Button size="sm">Text</Button>
      <Button size="icon-sm" className="h-7 w-7" aria-label="custom"><X /></Button>
    </>);
    expect(ICON_BUTTON_CLASS).toBe("sf-icon-button");
    for (const l of ["i", "s", "link", "custom"]) expect(getByLabelText(l).classList.contains(ICON_BUTTON_CLASS)).toBe(true);
    expect(getByText("Text").classList.contains(ICON_BUTTON_CLASS)).toBe(false);
    cleanup();
    // Calendar's day cell is `variant="text" size="icon"`: a date, not an icon button — no hook
    const day = inTheme(<Button variant="text" size="icon">14</Button>).getByText("14");
    expect(day.classList.contains(ICON_BUTTON_CLASS)).toBe(false);
  });
  it("on a coarse pointer the hook is exempt from the 44 px min-size rule and gets an invisible 44 px ::after hit area", () => {
    const coarse: postcss.Rule[] = [];
    postcss.parse(THEME_CSS).walkAtRules("media", (m) => { if (m.params === "(pointer: coarse)") m.walkRules((r) => { coarse.push(r); }); });
    const grow = coarse.find((r) => r.nodes.some((d) => d.type === "decl" && d.prop === "min-width" && /(^|, )2\.75rem\)?$/.test(d.value)))!;
    for (const sel of grow.selectors.filter((s) => /button|role="(button|tab|combobox)"|a\[aria-label\]|data-sf-touch/.test(s)))
      expect(sel, sel).toContain(":not(.sf-icon-button)");
    const hit = coarse.find((r) => r.selector.includes(".sf-icon-button::after"))!;
    expect(hit.toString()).toMatch(/width: max\(100%, 2\.75rem\); height: max\(100%, 2\.75rem\)/);
    expect(hit.toString()).not.toMatch(/background|border|box-shadow/);
  });
});
