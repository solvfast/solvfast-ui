/**
 * NAV — the canonical Showcase navigation (showcase/src/routes.ts). Guards the reorganisation against feature loss:
 * every 28c240c section id is still a route, "Build an Application" comes first with the six recommended pages, the e2e
 * text parsers (copied verbatim) still read the same pages and groups as the runtime table, the aliases resolve, and the
 * anchor map describes the live navigation.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { GROUPS, PAGES } from "../showcase/src/routes";
import { ANCHOR_MAP, PAGE_ALIASES } from "../showcase/src/doc/anchor-map";
import { aliasOf, resolveAddress } from "../showcase/src/App";
import { COMPAT } from "../showcase/src/doc/compat";
import { ADVANCED as LIST_ADVANCED } from "../showcase/src/pages/reference/list/advanced";
import { FORM_ADVANCED } from "../showcase/src/pages/reference/form/advanced";
import { ADVANCED as RECORD_ADVANCED } from "../showcase/src/pages/reference/record/recipe";

const ROUTES = fs.readFileSync(path.resolve(__dirname, "../showcase/src/routes.ts"), "utf8");

/** ARCH-GL F.1: all 105 page ids at 28c240c. */
const BASELINE_IDS = [
  "overview", "theming",
  "ref-coverage", "ref-form", "ref-record", "ref-list", "ref-feedback", "ref-global", "ref-sayr", "ref-sayr-create", "ref-permissions", "ref-optional-fields",
  "responsive-headers", "responsive-overlays", "responsive-list", "responsive-dashboard",
  "button", "badge", "card", "fields", "choices", "radio-group", "select", "tabs", "avatar", "feedback", "scroll-area", "calendar", "date-time-fields", "search-combobox", "rich-text", "form", "toggle", "slider", "accordion", "aspect-ratio", "core-fields", "file-dropzone", "combobox-p35", "p36b-linkinput", "print-p36e",
  "stat-cards", "status-pill", "progress", "chart", "table", "list-view", "list-features", "list-states", "filters", "export-import", "frappe-list", "empty-trend",
  "tooltip", "alert", "toast", "dialog", "alert-dialog", "sheet", "popover", "dropdown-menu", "command", "hover-card", "context-menu", "menubar",
  "breadcrumb", "pagination", "navigation-menu",
  "page-header", "stepper", "app-shell", "shell-parts", "record-p35", "editor-stepper-p35", "record-extras", "record-page-crm", "record-page-dental", "type-config",
  "frappe-gallery", "frappe-list-view", "frappe-forms", "frappe-record", "frappe-workflow", "frappe-assign", "frappe-permissions", "frappe-import-export", "frappe-rtl", "frappe-themes", "frappe-record-actions", "frappe-views", "frappe-form-p35", "p35-list", "p36b-bulk", "p36b-social", "frappe-form-sidebar", "p36b-search", "p36b-attachimage", "p36c-views", "frappe-assign-user-group", "frappe-ftypes-p36e", "release-010",
  "fieldtypes-inventory", "fieldtypes-inspector", "fieldtypes-links", "fieldtypes-layout",
];
const ids = PAGES.map((p) => p.id);
const groupOf = (id: string) => PAGES.find((p) => p.id === id)?.group;

describe("NAV.routes canonical navigation", () => {
  it("NAV.routes.1 every 28c240c page id still opens (a route, or a redirect to a live page), every id is unique; only consolidated pages are new (record.5)", () => {
    expect(BASELINE_IDS).toHaveLength(105);
    for (const id of BASELINE_IDS) {
      if (ids.includes(id)) continue;
      // record.5: a merged page opens its page now (doc/compat.json), or the dental alias the Record Page
      const to = resolveAddress(id);
      expect(to, `${id} opens a live page`).not.toBeNull();
      expect(ids, id).toContain(to![0]);
    }
    expect(new Set(ids).size).toBe(ids.length);
    // new pages: the dashboard, the Desk-style form (0.12.0 P2), and record.5's component docs split out of merged pages
    expect(ids.filter((id) => !BASELINE_IDS.includes(id))).toEqual(["dashboard", "record-parts", "sayr-parts", "desk-form"]);
    for (const g of GROUPS) expect(ids, g.id).not.toContain(g.id);
    // a removed page id is never also a route (one address, one place)
    for (const old of Object.keys(COMPAT)) expect(ids, old).not.toContain(old);
  });

  it("NAV.routes.2 \"Build an Application\" is the first group, with exactly the six recommended pages in order", () => {
    expect(GROUPS[0].id).toBe("build");
    expect(GROUPS[0].title).toEqual({ en: "Build an Application", ar: "بناء تطبيق" });
    expect(GROUPS[0].pages.map((p) => [p.id, p.title.en])).toEqual([
      ["app-shell", "App Shell"], ["ref-list", "List View"], ["ref-form", "Form View"], ["ref-record", "Record Page"], ["dashboard", "Dashboard"], ["ref-feedback", "Feedback and Errors"],
    ]);
  });

  it("NAV.routes.3 the secondary groups: getting started, guides, the Component Library, the field types and the platform (record.5)", () => {
    expect(GROUPS.map((g) => g.id)).toEqual(["build", "foundations", "guides", "components", "data", "overlays", "navigation", "patterns", "desk", "frappe-field-types", "responsive"]);
    expect(groupOf("overview")?.id).toBe("foundations");
    expect(groupOf("theming")?.id).toBe("foundations");
    for (const id of ["ref-permissions", "frappe-permissions", "ref-global", "ref-coverage", "ref-optional-fields"]) expect(groupOf(id)?.id, id).toBe("guides");
    for (const id of ["list-view", "filters", "export-import"]) expect(groupOf(id)?.id, id).toBe("data");
    for (const id of ["frappe-assign", "type-config", "record-parts", "sayr-parts", "frappe-workflow", "record-p35"]) expect(groupOf(id)?.id, id).toBe("patterns");
    for (const id of ["responsive-headers", "responsive-overlays", "release-010", "p36b-search", "frappe-gallery", "frappe-rtl", "frappe-themes"]) expect(groupOf(id)?.id, id).toBe("responsive");
    expect(GROUPS.find((g) => g.id === "frappe-field-types")!.pages.map((p) => p.id)).toEqual(["fieldtypes-inventory", "fieldtypes-inspector", "fieldtypes-links", "fieldtypes-layout"]);
    for (const g of GROUPS.filter((x) => ["components", "data", "overlays", "navigation", "patterns", "desk"].includes(x.id))) expect(g.section?.en, g.id).toBe("Component Library");
    expect(GROUPS.find((g) => g.id === "desk")!.title.en).toBe("Desk-style form (specialised)");
    // 0.12.0 final (§5): no separate legacy Frappe sidebar entry — #frappe-form-sidebar is a part of #desk-form (doc/compat.json)
    expect(GROUPS.find((g) => g.id === "desk")!.pages.map((p) => p.id)).toEqual(["desk-form", "frappe-record-actions", "frappe-record"]);
    expect(resolveAddress("frappe-form-sidebar")).toEqual(["desk-form", "frappe-form-sidebar"]);
    for (const g of GROUPS.filter((x) => ["frappe-field-types", "responsive"].includes(x.id))) expect(g.section?.en, g.id).toBe("Advanced");
    expect(PAGES.map((p) => p.id)).toEqual(GROUPS.flatMap((g) => g.pages.map((p) => p.id)));
  });

  it("NAV.routes.4 no release identifier in a page title (P35, P36b, P36e, rc.*, 0.10, \"complete\")", () => {
    for (const p of PAGES) for (const t of [p.title.en, p.title.ar]) expect(t, p.id).not.toMatch(/\bP3\d|\brc\.\d|\b0\.1\d\b|\(complete\)|\(كامل/i);
  });

  it("NAV.routes.5 the e2e text parsers of routes.ts (copied verbatim) see the runtime pages and groups", () => {
    // e2e/showcase-smoke.mjs
    const smoke = [...ROUTES.matchAll(/\bid: "([a-z0-9-]+)",(?:(?!\bid: ")[\s\S])*?Component: from\(/g)].map((m) => m[1]);
    const responsiveFiles = fs.readdirSync(path.resolve(__dirname, "../showcase/src/pages")).map((f) => /^(responsive-[a-z0-9-]+)\.tsx$/.exec(f)?.[1]).filter((id): id is string => !!id && id !== "responsive-layout" && id !== "responsive-list" && !smoke.includes(id));
    expect([...smoke, ...responsiveFiles].sort()).toEqual([...ids].sort());
    // e2e/responsive-matrix.mjs
    const matrix: string[] = [];
    for (const line of ROUTES.split("\n")) for (const m of line.matchAll(/\bid: "([a-z0-9-]+)"/g)) {
      if (/\bicon:/.test(line.slice(m.index)) && /pages: \[/.test(line)) continue;
      if (!matrix.includes(m[1])) matrix.push(m[1]);
    }
    expect([...matrix].sort()).toEqual([...ids].sort());
    // e2e/final-badge-wrap.mjs
    const all = [...new Set([...ROUTES.matchAll(/\bid: "([a-z0-9-]+)"/g)].map((m) => m[1]))];
    const groups = new Set(ROUTES.split("\n").filter((l) => /icon:/.test(l) && /pages: \[/.test(l)).flatMap((l) => [...l.matchAll(/\bid: "([a-z0-9-]+)"/g)].slice(0, 1).map((m) => m[1])));
    expect([...groups].sort()).toEqual(GROUPS.map((g) => g.id).sort());
    expect(all.filter((id) => !groups.has(id)).sort()).toEqual([...ids].sort());
  });

  it("NAV.routes.6 the aliases open the canonical pages (before the prefix match of inner ids), old ids stay themselves", () => {
    expect(PAGE_ALIASES).toEqual({
      "list-view-canonical": "ref-list", "form-view": "ref-form", "record-page": "ref-record", "build-app-shell": "app-shell", "record-page-dental": "ref-record",
      "record-page-generic": "ref-record", "record-page-frappe": "ref-record", "record-page-sayr": "ref-record", "desk-style-form": "desk-form",
    });
    // the binding aliases store the binding the Record Page opens with
    localStorage.removeItem("sfui-showcase-record-variant");
    expect(aliasOf("record-page-sayr")).toBe("ref-record");
    expect(localStorage.getItem("sfui-showcase-record-variant")).toBe("sayr");
    expect(aliasOf("record-page-generic")).toBe("ref-record");
    expect(localStorage.getItem("sfui-showcase-record-variant")).toBe("generic");
    localStorage.removeItem("sfui-showcase-record-variant");
    for (const [alias, page] of Object.entries(PAGE_ALIASES)) {
      expect(ids, alias).not.toContain(alias);
      expect(aliasOf(alias)).toBe(page);
      expect(ids).toContain(page);
    }
    for (const id of BASELINE_IDS.filter((x) => ids.includes(x))) expect(aliasOf(id)).toBe(id);
    expect(aliasOf("vp390-ref-list")).toBe("viewport/ref-list?w=390");
    expect(aliasOf("ref-feedback-toast")).toBe("ref-feedback-toast");
  });

  it("NAV.routes.7 the anchor map lists every moved / retitled page with where it is now", () => {
    const live = new Map(PAGES.map((p) => [p.id, `${p.group.title.en} › ${p.title.en}`]));
    for (const e of ANCHOR_MAP) expect(live.get(e.page), e.page).toBe(e.now);
    expect(new Set(ANCHOR_MAP.map((e) => e.page)).size).toBe(ANCHOR_MAP.length);
    // pages not in the map kept their 28c240c group and title: only the unchanged library / field-type groups hold them
    const UNCHANGED_GROUPS: Record<string, string> = { components: "Components", data: "Data display", overlays: "Feedback & overlays", navigation: "Navigation", patterns: "Patterns", "frappe-field-types": "Frappe Field Types" };
    const mapped = new Set(ANCHOR_MAP.map((e) => e.page));
    for (const p of PAGES.filter((x) => !mapped.has(x.id))) {
      expect(Object.keys(UNCHANGED_GROUPS), p.id).toContain(p.group.id);
      expect(p.group.title.en).toBe(UNCHANGED_GROUPS[p.group.id]);
    }
  });

  it("NAV.routes.8 record.5: no link-only page is left — one entry per experience; one List, one Form, one Record page in the sidebar", () => {
    expect(GROUPS.filter((g) => g.navHidden).map((g) => g.id)).toEqual([]);
    expect(PAGES.filter((p) => p.navHidden).map((p) => p.id)).toEqual([]);
    const visible = GROUPS.filter((g) => !g.navHidden).flatMap((g) => g.pages.filter((p) => !p.navHidden).map((p) => p.id));
    expect(visible).toEqual(ids);
    for (const id of ["ref-list", "ref-form", "ref-record", "list-view", "filters", "type-config", "desk-form"]) expect(visible, id).toContain(id);
    // no second page of the record or list experience under another name
    for (const id of ["ref-sayr", "ref-sayr-create", "record-page-crm", "frappe-list-view", "frappe-list", "p35-list", "responsive-list"]) expect(visible, id).not.toContain(id);
    // the advanced links of the canonical pages all open something
    for (const a of [...LIST_ADVANCED, ...FORM_ADVANCED, ...RECORD_ADVANCED]) expect(resolveAddress(a.id), a.id).not.toBeNull();
  });
});
