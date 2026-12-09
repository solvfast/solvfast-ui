// @vitest-environment node
/**
 * 0.12.0-record.5 (visual) item 4: the record.4 visual fixes stay — light mode's quieter glass shadows
 * (`--glass-reflex-dark` 0.5 in light, the engine's 1 in dark) and the AppShell breadcrumb trail that uses the top bar's
 * room (no 50 % / 16 rem caps: a trail and title that fit are not truncated). Chromium computed styles.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { AppShell } from "../src/shell/AppShell";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import type { NavItem } from "../src/shell/nav";
import { buildPackageCss, hasChrome, inChromium } from "./helpers/browser-css";

const ITEMS: NavItem[] = [{
  id: "ops", href: "/app/operations", label: "Field Service Operations and Maintenance",
  children: [{ id: "req", href: "/app/operations/requests", label: "Customer Service Requests Register" }],
}];
const html = (["light", "dark"] as const).map((theme) => renderToStaticMarkup(
  <div className={theme === "dark" ? "sf-theme dark" : "sf-theme"} data-theme={theme} data-case={theme} style={{ height: 300, overflow: "hidden" }}>
    <ThemeProvider defaultLanguage="en" defaultTheme={theme} storageKeys={null}>
      <AppShell brand={{ name: "Acme" }} items={ITEMS} currentPath="/app/operations/requests" onNavigate={() => {}} breadcrumbs
        assistant={false} documentTitle={false} collapsedStorageKey={null}><p>page</p></AppShell>
    </ThemeProvider>
  </div>,
)).join("");

type R = Record<string, { reflexDark: string; crumbCut: boolean; titleCut: boolean; crumbText: string; title: string }>;
function probe(): R {
  const out: R = {};
  for (const c of Array.from(document.querySelectorAll<HTMLElement>("[data-case]"))) {
    const trail = c.querySelector<HTMLElement>("[data-shell-breadcrumbs]")!;
    const h1 = c.querySelector<HTMLElement>("h1")!;
    const cut = (root: HTMLElement) => [root, ...Array.from(root.querySelectorAll<HTMLElement>("*"))].some((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== "visible");
    out[c.dataset.case!] = { reflexDark: getComputedStyle(c).getPropertyValue("--glass-reflex-dark").trim(), crumbCut: cut(trail), titleCut: cut(h1), crumbText: trail.textContent ?? "", title: h1.textContent ?? "" };
  }
  return out;
}

let res: R[] = [];
describe.skipIf(!hasChrome)("R5-VIS-4 record.4 visual fixes kept", () => {
  beforeAll(async () => { res = await inChromium(html, await buildPackageCss(html), [{ width: 1440, touch: false }], probe); }, 120_000);

  it("light mode: quieter glass shadows (--glass-reflex-dark 0.5); dark keeps the engine's scale", () => {
    expect(res[0].light.reflexDark).toBe("0.5");
    expect(res[0].dark.reflexDark).not.toBe("0.5");
  });

  it("breadcrumbs: a long trail and title that fit the 1440 px bar are shown whole (no 50 % / 16 rem cap)", () => {
    for (const k of ["light", "dark"]) {
      expect(res[0][k].crumbText).toContain("Field Service Operations and Maintenance");
      expect(res[0][k].title).toBe("Customer Service Requests Register");
      expect([res[0][k].crumbCut, res[0][k].titleCut]).toEqual([false, false]);
    }
  });
});
