/**
 * The anchor map of the canonical navigation (NAV, Phase 2): where every Showcase page whose group or title changed went,
 * and the aliases that keep old or descriptive addresses working. Every 28c240c section id is still a route id, so an old
 * `#<id>` deep link keeps opening its section; only the sidebar place and label moved. "Group › Title" are the English
 * sidebar labels (28c240c → now). Pages not listed kept both their group and their title.
 * Asserted by tests/canonical-nav.test.ts (every `now` matches the live navigation; every alias resolves to a page).
 */

/** Plain-hash aliases (`#<alias>` → the page id), applied by App.tsx `aliasOf` and the viewport switcher. */
export const PAGE_ALIASES: Record<string, string> = {
  "list-view-canonical": "ref-list",
  "form-view": "ref-form",
  "record-page": "ref-record",
  "build-app-shell": "app-shell",
  /** The dental-patient example was removed (owner request, 2026-12-05); its old address opens the Record Page. */
  "record-page-dental": "ref-record",
  /** 0.12.0 (P2): the canonical Record Page in one binding (App.tsx stores the binding first, RECORD_BINDING_ALIASES). */
  "record-page-generic": "ref-record",
  "record-page-frappe": "ref-record",
  "record-page-sayr": "ref-record",
  /** 0.12.0 (P2): the Desk-style form (specialised). */
  "desk-style-form": "desk-form",
};

/** 0.12.0 (P2): aliases that open the Record Page in a binding — the binding is stored under this key (the page's stored
 *  Binding choice, also read by the Tablet / Phone frames) before the page opens. */
export const RECORD_BINDING_STORAGE_KEY = "sfui-showcase-record-variant";
export const RECORD_BINDING_ALIASES: Record<string, "generic" | "frappe" | "sayr"> = {
  "record-page-generic": "generic", "record-page-frappe": "frappe", "record-page-sayr": "sayr",
};

export interface AnchorMove {
  /** The section id (unchanged; still the route id). */
  page: string;
  /** "Group › Title" at 28c240c, or "(new)". */
  old: string;
  /** "Group › Title" now. */
  now: string;
  note: string;
}

/** How the groups changed. No 28c240c group id was removed: four were retitled, three are new, the library ones kept id and title. */
export const GROUP_MOVES: { old: string; now: string; note: string }[] = [
  { old: "foundations › Foundations", now: "foundations › Getting started", note: "Same id, retitled; now after Build an Application." },
  { old: "build › Build an app", now: "build › Build an Application", note: "Same id, retitled; first in the sidebar; holds the six recommended pages only." },
  { old: "responsive › Responsive", now: "responsive › Advanced · Platform", note: "Same id, retitled; the platform pages (search, release-010, gallery, RTL / themes) joined the responsive fixtures." },
  { old: "frappe › Frappe layer", now: "frappe › Advanced · Form View", note: "Same id, retitled; its list, record and platform pages moved to adv-list, adv-record and responsive (tests updated)." },
  { old: "(new)", now: "guides › Guides & playgrounds", note: "New group: the playgrounds, the global UI, the coverage map and the Sayr pages." },
  { old: "(new)", now: "adv-list › Advanced · List View", note: "New group: the List View scenarios and the Core list building blocks (from data and frappe)." },
  { old: "(new)", now: "adv-record › Advanced · Record Page", note: "New group: the record scenarios (from patterns and frappe)." },
  { old: "(new)", now: "desk › Desk-style form (specialised)", note: "New group (0.12.0, P2) in the Component Library: the Desk-parity form (FrappeForm + FrappeFormSidebar + FrappeTimeline, moved from the Record Page) and the Form sidebar — specialised, not the recommended record page." },
  { old: "components / data / overlays / navigation / patterns", now: "same ids and titles under the sidebar heading Component Library", note: "List building blocks left data; app-shell left patterns for Build an Application; the record pages and type-config left patterns for Advanced · Record Page." },
];

export const ANCHOR_MAP: AnchorMove[] = [
  { page: "app-shell", old: "Patterns › App shell", now: "Build an Application › App Shell", note: "Primary: first page of Build an Application." },
  { page: "ref-list", old: "Build an app › List View (complete)", now: "Build an Application › List View", note: "Primary: the canonical List View." },
  { page: "ref-form", old: "Build an app › Form View (complete)", now: "Build an Application › Form View", note: "Primary: the canonical Form View." },
  { page: "ref-record", old: "Build an app › Record page (complete)", now: "Build an Application › Record Page", note: "Primary: the canonical Record Page. 0.12.0 (P2): one RecordPage frame with the Binding switch Generic | Frappe | Sayr (aliases #record-page-generic / -frappe / -sayr); its former Desk-style variant (FrappeForm + FrappeFormSidebar + FrappeTimeline) moved to #desk-form." },
  { page: "desk-form", old: "(new)", now: "Desk-style form (specialised) › Desk-style form (specialised)", note: "New page (0.12.0, P2): the Desk-parity form moved out of the Record Page, unchanged, plus phoneAside=\"sheet\". Alias #desk-style-form." },
  { page: "dashboard", old: "(new)", now: "Build an Application › Dashboard", note: "New page in Build an Application." },
  { page: "ref-feedback", old: "Build an app › Feedback & errors", now: "Build an Application › Feedback and Errors", note: "Primary: Feedback and Errors." },
  { page: "overview", old: "Foundations › Overview", now: "Getting started › Overview", note: "Moved." },
  { page: "theming", old: "Foundations › Theme & language", now: "Getting started › Theme & language", note: "Moved." },
  { page: "ref-permissions", old: "Build an app › Permissions Playground", now: "Guides & playgrounds › Permissions Playground", note: "Moved." },
  { page: "frappe-permissions", old: "Frappe layer › Permission scenarios (server evaluation)", now: "Guides & playgrounds › Permission scenarios (server evaluation)", note: "Moved." },
  { page: "ref-global", old: "Build an app › Global UI & formats", now: "Guides & playgrounds › Global UI & formats", note: "Moved." },
  { page: "ref-coverage", old: "Build an app › Coverage map (89 items)", now: "Guides & playgrounds › Coverage map (89 items)", note: "Moved." },
  { page: "ref-sayr", old: "Build an app › Sayr record page", now: "Guides & playgrounds › Sayr record page", note: "Moved." },
  { page: "ref-sayr-create", old: "Build an app › Sayr new record & Type Finder", now: "Guides & playgrounds › Sayr new record & Type Finder", note: "Moved." },
  { page: "ref-optional-fields", old: "Build an app › Code editor & map (optional)", now: "Guides & playgrounds › Code editor & map (optional)", note: "Moved." },
  { page: "frappe-list-view", old: "Frappe layer › Frappe list view", now: "Advanced · List View › FrappeListView scenarios", note: "Retitled: bar mode and the loading / empty / 403 scenarios. Link-only since 2026-12-05: not in the sidebar; opens from its #id and the canonical page's Advanced examples." },
  { page: "frappe-views", old: "Frappe layer › List views", now: "Advanced · List View › List views", note: "Moved. Link-only since 2026-12-05: not in the sidebar; opens from its #id and the canonical page's Advanced examples." },
  { page: "p35-list", old: "Frappe layer › Desk list features (SIMULATED)", now: "Advanced · List View › Desk list features (SIMULATED)", note: "Moved. Link-only since 2026-12-05: not in the sidebar; opens from its #id and the canonical page's Advanced examples." },
  { page: "p36b-bulk", old: "Frappe layer › Bulk Submit / Cancel (SIMULATED)", now: "Advanced · List View › Bulk Submit / Cancel (SIMULATED)", note: "Moved. Link-only since 2026-12-05: not in the sidebar; opens from its #id and the canonical page's Advanced examples." },
  { page: "p36c-views", old: "Frappe layer › Image view actions (SIMULATED)", now: "Advanced · List View › Image view actions (SIMULATED)", note: "Moved. Link-only since 2026-12-05: not in the sidebar; opens from its #id and the canonical page's Advanced examples." },
  { page: "frappe-import-export", old: "Frappe layer › Import & export", now: "Advanced · List View › Import & export", note: "Moved. Link-only since 2026-12-05: not in the sidebar; opens from its #id and the canonical page's Advanced examples." },
  { page: "responsive-list", old: "Responsive › Phone list: List → Record → Linked record → Back", now: "Advanced · Platform › Phone list: List → Record → Linked record → Back", note: "Moved. Link-only since 2026-12-05: not in the sidebar; opens from its #id and the canonical page's Advanced examples." },
  { page: "list-view", old: "Data display › List View", now: "Data display › Core ListView (plain data)", note: "Core (non-Frappe) ListView building block; retitled so it no longer competes with the canonical List View. Back in the Component Library (2026-12-05)." },
  { page: "list-features", old: "Data display › List View features", now: "Advanced · List View › Core ListView features", note: "Core ListView building block. Link-only since 2026-12-05: not in the sidebar; opens from its #id and the canonical page's Advanced examples." },
  { page: "list-states", old: "Data display › List View states", now: "Data display › Core ListView states", note: "Core ListView building block. Back in the Component Library (2026-12-05)." },
  { page: "filters", old: "Data display › Filters", now: "Data display › Filters", note: "List building block. Back in the Component Library (2026-12-05)." },
  { page: "export-import", old: "Data display › Export & Import", now: "Data display › Export & Import", note: "Core list IO building block. Back in the Component Library (2026-12-05)." },
  { page: "frappe-list", old: "Data display › Frappe List View", now: "Advanced · List View › FrappeListView basics", note: "Retitled: the old title duplicated frappe-list-view's in Arabic. Link-only since 2026-12-05: not in the sidebar; opens from its #id and the canonical page's Advanced examples." },
  { page: "frappe-forms", old: "Frappe layer › Frappe forms", now: "Advanced · Form View › Frappe forms", note: "Moved. Link-only since 2026-12-05: not in the sidebar; opens from its #id and the canonical page's Advanced examples." },
  { page: "frappe-form-p35", old: "Frappe layer › Form: shortcuts, Quick Entry, slots", now: "Advanced · Form View › Form: shortcuts, Quick Entry, slots", note: "Moved. Link-only since 2026-12-05: not in the sidebar; opens from its #id and the canonical page's Advanced examples." },
  { page: "p36b-attachimage", old: "Frappe layer › Attach Image (SIMULATED)", now: "Advanced · Form View › Attach Image (SIMULATED)", note: "Moved. Link-only since 2026-12-05: not in the sidebar; opens from its #id and the canonical page's Advanced examples." },
  { page: "frappe-ftypes-p36e", old: "Frappe layer › Signature, Icon, Barcode, Geolocation", now: "Advanced · Form View › Signature, Icon, Barcode, Geolocation", note: "Moved. Link-only since 2026-12-05: not in the sidebar; opens from its #id and the canonical page's Advanced examples." },
  { page: "frappe-record-actions", old: "Frappe layer › Record actions (P35)", now: "Advanced · Record Page › Record actions", note: "Release identifier removed from the title. Link-only since 2026-12-05: not in the sidebar; opens from its #id and the canonical page's Advanced examples." },
  { page: "frappe-form-sidebar", old: "Frappe layer › Form Sidebar (P36b)", now: "Desk-style form (specialised) › Form sidebar (FormSidebar)", note: "Release identifier removed from the title. 0.12.0 (P2): in the Component Library group Desk-style form (specialised), visible in the sidebar again (FormSidebar is the Desk-style sidebar; the canonical rail is RecordRail)." },
  { page: "p36b-social", old: "Frappe layer › Form sidebar: Share, Like, Comments (SIMULATED)", now: "Advanced · Record Page › Form sidebar: Share, Like, Comments (SIMULATED)", note: "Moved. Link-only since 2026-12-05: not in the sidebar; opens from its #id and the canonical page's Advanced examples." },
  { page: "frappe-assign", old: "Frappe layer › Assignment & comments", now: "Patterns › Assignment & comments", note: "Moved. Back in the Component Library (2026-12-05)." },
  { page: "frappe-assign-user-group", old: "Frappe layer › Assign To User Group (SIMULATED)", now: "Advanced · Record Page › Assign To User Group (SIMULATED)", note: "Moved. Link-only since 2026-12-05: not in the sidebar; opens from its #id and the canonical page's Advanced examples." },
  { page: "frappe-workflow", old: "Frappe layer › Lifecycle", now: "Advanced · Record Page › Lifecycle", note: "Moved. Link-only since 2026-12-05: not in the sidebar; opens from its #id and the canonical page's Advanced examples." },
  { page: "frappe-record", old: "Frappe layer › Record detail", now: "Advanced · Record Page › Record detail", note: "Moved. Link-only since 2026-12-05: not in the sidebar; opens from its #id and the canonical page's Advanced examples." },
  { page: "record-page-crm", old: "Patterns › Record page (CRM)", now: "Advanced · Record Page › Record page parts (generic)", note: "Moved. Link-only since 2026-12-05. 0.12.0 (P2): retitled — the generic binding's parts on their own; the canonical page is Record Page (Binding: Generic)." },
  { page: "type-config", old: "Patterns › Type configuration", now: "Patterns › Type configuration", note: "Moved. Back in the Component Library (2026-12-05)." },
  { page: "p36b-search", old: "Frappe layer › Global search (SIMULATED)", now: "Advanced · Platform › Global search (SIMULATED)", note: "Moved." },
  { page: "release-010", old: "Frappe layer › 0.10 — lifecycle diagram & record editing", now: "Advanced · Platform › Lifecycle diagram & record editing", note: "Release identifier removed from the title." },
  { page: "frappe-gallery", old: "Frappe layer › Component gallery", now: "Advanced · Platform › Frappe component gallery", note: "Retitled to say it indexes the Frappe components." },
  { page: "frappe-rtl", old: "Frappe layer › RTL and LTR", now: "Advanced · Platform › RTL and LTR", note: "Moved." },
  { page: "frappe-themes", old: "Frappe layer › Light and dark", now: "Advanced · Platform › Light and dark", note: "Moved." },
  { page: "responsive-headers", old: "Responsive › Phone headers", now: "Advanced · Platform › Phone headers", note: "Moved." },
  { page: "responsive-overlays", old: "Responsive › Phone overlays", now: "Advanced · Platform › Phone overlays", note: "Moved." },
  { page: "responsive-dashboard", old: "Responsive › Phone dashboard", now: "Advanced · Platform › Phone dashboard", note: "Moved." },
];
