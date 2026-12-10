# Using @solvfast/ui

Status: **0.3.0**, a private package on GitHub Packages. Theme, primitives, styles, the app shell, the List View and
the optional Frappe layer (`@solvfast/ui/frappe`: simulated-request tests passed; real-site validation deferred, not
done — docs/FRAPPE.md). Known limitations: docs/LIMITATIONS.md. Requirements: React 18.3, a bundler that understands package `exports` (Vite, etc.).

## Consumer guides (0.11.0)
One guide per major component — props, required DocType metadata, permissions, callbacks and the Frappe / Sayr methods
each one calls — plus a step-by-step "new app" guide. Start at [docs/guides/README.md](guides/README.md).

| Guide | Covers | Entry |
|---|---|---|
| [new-app.md](guides/new-app.md) | Building a new app on the DS + existing Sayr capabilities | all |
| [frappe-provider.md](guides/frappe-provider.md) | FrappeProvider, boot, translations, traceback role contract, realtime, prefs on the User | `@solvfast/ui/frappe` |
| [list-view.md](guides/list-view.md) | FrappeListView / ListView, bulk actions, saved filters, views, Quick Entry | `@solvfast/ui/frappe`, `@solvfast/ui` |
| [form.md](guides/form.md) | FrappeForm, FrappeField, FrappeQuickEntry, form services | `@solvfast/ui/frappe` |
| [record-page.md](guides/record-page.md) | Record page, rail, form sidebar, record menu, timeline, assign, attachments, print, e-mail | `@solvfast/ui`, `@solvfast/ui/frappe` |
| [errors-and-feedback.md](guides/errors-and-feedback.md) | Error kinds, FrappeErrorState, messages, refusal dialogs, traceback | `@solvfast/ui/frappe` |
| [sayr-record-page.md](guides/sayr-record-page.md) | SayrRecordPage and the Sayr data contract (display only; engines stay in Sayr) | `@solvfast/ui/sayr` |
| [family-and-type-config.md](guides/family-and-type-config.md) | Families, type forms, type configuration, field designer | `@solvfast/ui/frappe`, `@solvfast/ui` |
| [search-and-shell.md](guides/search-and-shell.md) | AppShell, navigation, global search, notifications, theme / language | `@solvfast/ui`, `@solvfast/ui/frappe` |
| [optional-fields.md](guides/optional-fields.md) | Code editor (CodeMirror 6) and Geolocation map (Leaflet) — optional entries | `@solvfast/ui/fields/code`, `@solvfast/ui/fields/map` |

## Install
`@solvfast/ui` is a **private** package on GitHub Packages (organisation `solvfast`), so installing it needs a token —
the same setup as `@solvfast/design-system`.

1. **Token (once per developer).** On GitHub: Settings → Developer settings → Personal access tokens → **Tokens
   (classic)** → Generate, with the **`read:packages`** scope (GitHub Packages' npm registry does not accept
   fine-grained tokens). If the organisation uses SSO, choose *Configure SSO → Authorize* for `solvfast`. Your account
   needs read access to the `solvfast/solvfast-ui` repository (or to the package).
2. **Keep it in an environment variable, never in a file you commit** — e.g. in `~/.bashrc` / `~/.zshrc`, or the CI
   secret store:
   ```sh
   export NODE_AUTH_TOKEN=<your token>
   ```
3. **`.npmrc` next to the app's `package.json`** (safe to commit — it holds no secret):
   ```ini
   @solvfast:registry=https://npm.pkg.github.com
   //npm.pkg.github.com/:_authToken=${NODE_AUTH_TOKEN}
   ```
4. **Install** (pin the version):
   ```sh
   npm install @solvfast/ui@0.3.0        # or: yarn add @solvfast/ui@0.3.0 · pnpm add @solvfast/ui@0.3.0
   ```
   Peer dependencies: `react` and `react-dom` 18.3; `tailwindcss` 3.4 for path A; `@tanstack/react-query` 5 for
   `@solvfast/ui/frappe`; `sonner` for `@solvfast/ui/toast`, `recharts` 2 for `@solvfast/ui/chart`, `react-hook-form` 7
   for `@solvfast/ui/form` (all optional: install only for the entries you import). A `401`/`403` means the token is missing (`NODE_AUTH_TOKEN` not exported in that shell), lacks
   `read:packages`, isn't SSO-authorised, or your account has no access to the package.

Without the registry (e.g. to try a local build): `npm pack` in this repository, then
`npm install <path>/solvfast-ui-0.3.0.tgz` in the app.

## 1. Choose a CSS path

### Path A — your app uses Tailwind 3 (Sear, PMO, …)
```js
// tailwind.config.js
import sfPreset from "@solvfast/ui/tailwind-preset";
export default {
  presets: [sfPreset],
  content: ["./index.html", "./src/**/*.{ts,tsx}", "./node_modules/@solvfast/ui/dist/**/*.js"],
};
```
```css
/* src/index.css */
@import "tailwindcss/base.css";
@import "tailwindcss/components.css";
@import "tailwindcss/utilities.css";
@import "@solvfast/ui/theme.css";
@import "@solvfast/ui/base.css"; /* optional: Sear's page rules — body surface, Zain headings, Arabic body size */
```
```ts
// main.tsx — glass is a SEPARATE stylesheet, loaded after the Tailwind one (never @import it into index.css:
// Tailwind appends its variant utilities to the end of that file and the cascade would change).
import "./index.css";
import "@solvfast/ui/glass.css";
```
Put package additions in `theme.extend`: a top-level `theme` key in your config replaces the preset's.

*Load order matters for four tokens.* `--z-base`, `--z-overlay`, `--ease-out` and `--font-mono` are declared on `.sf-theme`
by both theme.css (DS values `0`, `550`, `ease-out`, Geist Mono) and glass.css (`1`, `300`, `cubic-bezier(0.5, 0, 0, 1)`,
`ui-monospace…`). Loaded as documented (glass.css after the Tailwind stylesheet; or `full.css`) the glass values apply.
Loading glass.css first, or theme.css alone, gives the DS values. Every other token is declared in one sheet only.

**Existing apps (verified on a copy of Sear, 2026-10-17):**
- *Already using `tailwindcss-animate`?* Remove it from your own `plugins` — the preset includes it. Registered twice,
  Tailwind finds some utilities ambiguous and drops them (in Sear: the dialog's `slide-in-from-top-[48%]` and
  `slide-out-to-top-[48%]`); the build warns "is ambiguous and matches multiple utilities".
- *Stylesheet uses `@tailwind base; @tailwind components; @tailwind utilities;`?* Replace those three lines with the
  equivalent `@import "tailwindcss/base.css";` (and `components`, `utilities`) so `@import "@solvfast/ui/theme.css";`
  can follow them — an `@import` must come before every other rule. Tailwind produces the same CSS for both forms.

### Path B — your app does not use Tailwind
```ts
import "@solvfast/ui/full.css";
import "@solvfast/ui/full-base.css"; // optional, as base.css above
```
- `full.css` contains only the utilities the package's own components use. Style your own layout with your own CSS.
  A `className` you pass to a package component works only with utilities the package already uses.
- Do **not** load a second copy of Tailwind utilities after `full.css` (that reorders the cascade). If your app uses
  Tailwind, use path A.
- Tailwind's preflight is included but scoped to `.sf-theme` (see below).

## 2. Wrap the app in ThemeProvider
```tsx
import { ThemeProvider } from "@solvfast/ui";
<ThemeProvider defaultLanguage="ar">
  <div className="sf-app min-h-screen">{/* your app */}</div>
</ThemeProvider>
```
- Adds `sf-theme`, `dark` (dark theme), `data-theme`, `lang`, `dir` to `<html>` and sets Radix direction. **The
  package's tokens and resets apply only under `.sf-theme`**, so nothing is styled until you mount the provider.
- `sf-app` on your app root gives Sear's app surface (and the dark-mode aurora).
- `storageKeys`: localStorage keys, read in order, all written (default `sf-theme` / `sf-lang`; `null` disables). Sear
  keeps its users' choices with `{ theme: ["bina_theme", "theme", "app_theme"], language: ["bina_lang", "app_lang"] }`.
- Controlled use: `theme` + `onThemeChange`, `language` + `onLanguageChange`. Strings: `messages={{ ar: {...}, en: {...} }}`.
- `scope="element"`: classes go on a wrapper `<div>` instead of `<html>`; popups render inside it.
- Hooks (`useTheme`, `useLocale`) work outside the provider too (read-only fallback from `<html>`).

### An app that already owns theme and language
Drive `ThemeProvider` from your app's own state, so there is a single owner and nothing stored twice:
```tsx
function SfuiThemeBridge({ children }) {
  const { theme, language } = useApp(); // your app's context
  return <ThemeProvider theme={theme} language={language} storageKeys={null}>{children}</ThemeProvider>;
}
```
Verified in Sear: the package follows Sear's theme and language toggles, keeps them after a reload, stores nothing of
its own, and leaves Sear's existing pages visually unchanged — 31 of 50 screenshots pixel-identical, the other 19
differing only within the run-to-run noise of unmodified Sear (docs/validation/sear-rehearsal/). Cost on Sear's existing pages: about +4–5 kB gzip JS (3.8–4.7 measured) and +1.7 kB gzip CSS; list pages load
their code only when visited. `FrappeListView` uses the app's React Query client when there is one.

## 3. App shell
`AppShell` is Sear's shell: sidebar (brand, app switcher, navigation, collapsible rail), glass top bar (title, help,
search, notifications, language and theme), one scrolling content area, and a mobile bottom bar with a "More" sheet.
Everything app-specific is a prop; the package has **no router** — pass the current path and a navigate function.
```tsx
import { AppShell, type NavItem } from "@solvfast/ui";
const items: NavItem[] = [
  { id: "overview", href: "/studio/overview", icon: LayoutDashboard, label: { en: "Overview", ar: "نظرة عامة" } },
  { id: "calendars", href: "/studio/calendars", icon: Calendar, label: { en: "Calendars", ar: "التقاويم" },
    children: [{ id: "holidays", href: "/studio/calendars/holidays", label: { en: "Holidays", ar: "العطلات" } }] },
];
const location = useLocation(); const navigate = useNavigate();      // e.g. react-router — or any router
<AppShell
  brand={{ name: "Sayr Studio", logoSrc: logo, logoClassName: "w-14 h-14", nameClassName: "text-brand-violet", href: "/workspace" }}
  items={items} currentPath={location.pathname} onNavigate={(href) => navigate(href)}
  switcher={{ sections, currentAppId: "sear-studio", home: { href: "/workspace" }, exit: { href: "/workspace", iconSrc } }}
  notifications={{ items: notifications, onItemClick: (n) => { markRead(n.id); navigate(n.link) }, onMarkAllRead }}
  help={<MyHelpLink />}            // per page, next to the title
  search={{ value, onChange, onSubmit }}   // shown only when onChange/onSubmit is wired; omitted or false = no search box
  mobile={{ exit: { href: "/workspace" } }}
  collapsedStorageKey="studio_sidebar_collapsed"   // keep Sear users' rail state
>
  {page}
</AppShell>
```
- Active state: an item is active when the path equals its `href` or is nested under it, or a child is active; `exclude`
  lists sub-paths owned by a sibling. Override with `isActive(item, currentPath)`.
- The title defaults to the deepest active item's label (pass `title` to fix it).
- The parts are exported too — `Sidebar`, `Navbar`, `MobileNav`, `AppSwitcher`, `NotificationPanel` — for custom layouts.
- `NotificationItem`: `{ id, body, at (epoch ms), read, iconSrc?, source? }`; the panel groups by Today / Yesterday /
  Earlier and shows relative times. The app owns the data: mark items read in `onItemClick` / `onMarkAllRead`.
- **One page title (0.3.0).** On Sear's pages the glass top bar's title *is* the page title (the page's `<h1>`); pages
  have no heading of their own. A `PageHeader` inside `AppShell` follows that: its text title (`string` or `{ en, ar }`)
  replaces the top bar's title while the header is mounted (the previous title comes back when it unmounts), and the
  header renders only its back button, subtitle, `meta` and `actions` — nothing if none is set. A node title (e.g.
  `<EditableTitle>`) stays in the page. AppShell's `title` prop still wins over everything. A `subtitle` or `meta` is
  then its own strip under the top bar: pass one only when the page's design has that content (a record id, as below) —
  never a made-up description of the page.
  ```tsx
  <AppShell …>
    <PageHeader title={{ en: "Website redesign", ar: "إعادة تصميم الموقع" }} subtitle="PRJ-0042"
      onBack={() => navigate(-1)} actions={<Button size="sm">Share</Button>} />
    …
  </AppShell>
  ```
- **Breadcrumbs (0.11.0-dev.13).** `breadcrumbs` puts Desk's trail before the top bar's title: the menu path to the
  page (`Sales ›` on Leads), each step a link through `onNavigate`. A record page adds its own title as the last step
  with `useShellCrumb(title)`, so the page's list becomes a step (`Sales › Leads › Acme Corp`); `SayrRecordPage` does
  this itself. Desktop / tablet only — it renders the `Breadcrumbs` component (`trailing`); on phones the bar stays one
  line and the trail's last step is Back's target when no in-app history entry is behind the page (0.11.0 reconciliation);
  off by default, and `useShellCrumb` does nothing without it.
  An app with its own shell (0.11.0-dev.14) collects the same crumbs: `const [crumb, api] = useShellCrumbHost()`,
  then `<ShellCrumbContext.Provider value={api}>` around the pages; `crumb` is the last one published (`Localized`).
- **Brand, background, company logo and user menu (0.7.0-dev.7).** For apps that follow a customer's brand (Sayr:
  System Settings › Appearance). All optional; without them the shell is unchanged.
  ```tsx
  <BrandTheme brand={{ primaryColor: brand.primary_color, secondaryColor: brand.secondary_color }} />  {/* inside ThemeProvider */}
  <AppShell …
    companyLogo={{ src: brand.logo, darkSrc: isDefaultLogo ? defaultLogoDark : undefined }}   // before the title, desktop
    user={{ name: "sara@example.com", fullName: "Sara Ahmed", image: userImage,               // photo or initials
            onProfile: () => navigate("/my-profile"), onLogout: signOut }}                    // My Profile, Log out
    background={brand.background}                                                             // WorkspaceBackground
  >
  ```
  - `BrandTheme` / `applyBrandTheme` set the tokens inline on `<html>` (`--primary`, `--ring`, `--brand-violet`,
    `--primary-foreground`, `--btn-primary-*`, `--brand-sky`, `--brand-cyan`), so use the ThemeProvider's default
    `scope="document"`. At the default colours (`DEFAULT_BRAND_COLORS`, Sayr's `#512195` / `#25D0FE`) nothing is set.
  - `background` draws `WorkspaceBackdrop` behind the sidebar and pages. Page roots must not paint an opaque
    background of their own, or they hide it; cards, tables and forms keep theirs. `WorkspaceBackdrop` also works on
    its own: first child of a `relative` container, content after it `relative`.
  - The package fetches nothing: the app passes the brand, background and user (Sayr: from its page boot).
- **Mobile bar items (0.3.0).** By default the mobile bar shows the first top-level *leaves* and "More" holds the rest,
  as in Sear. If your navigation is mostly groups (PMO: Home + module groups), choose the bar's items:
  `mobile={{ primary: [home, projects, tasks, more], maxItems: 4 }}`. "More" then lists the whole navigation tree
  (every level, indented), so everything on the desktop sidebar is reachable on a phone. A group in `primary` opens its
  `href`, or its first child's.

## 4. List View
`ListView` is Sear's data grid (search, saved filters, advanced filter, column manager, glass table, pill pager) with
PMO's list features available as props. Defaults look and behave like Sear; the extra controls appear only when used.
```tsx
import { ListView, type ColumnDef } from "@solvfast/ui";
const columns: ColumnDef<Task>[] = [
  { key: "subject", label: { en: "Subject", ar: "الموضوع" }, type: "text" },
  { key: "status", label: { en: "Status", ar: "الحالة" }, type: "select", fieldtype: "Select", options },
  { key: "due", label: { en: "Due", ar: "الاستحقاق" }, type: "date", fieldtype: "Date" },
  { key: "owner", label: { en: "Owner", ar: "المسؤول" }, type: "link", hidden: true },   // offered in the column manager
];
<ListView
  rows={tasks} columns={columns} rowKey={(t) => t.name}
  viewKey="Task"                                   // persists columns, sort, group-by, quick filters, saved filters
  onRowClick={(t) => navigate(`/tasks/${t.name}`)}
  rowHref={(t) => `${BASENAME}/tasks/${t.name}`}  // the first column is a real link: new tab, copy link, Ctrl/⌘, middle click
  rowActions={[{ key: "delete", label: { en: "Delete", ar: "حذف" }, icon: Trash2, tone: "destructive",
                 confirm: { title: { en: "Delete this task?", ar: "حذف هذه المهمة؟" } }, onSelect: remove }]}
  primaryAction={<Button onClick={create}>New task</Button>}   // gives way to the Actions menu while rows are selected
  emptyMessage={<>No tasks yet <Button size="sm" onClick={create}>New task</Button></>}
  // PMO features — all optional:
  selectable bulkActions={[{ key: "close", label: "Close", run: (keys, rows) => close(keys) }]}
  groupByOptions={[{ key: "status", label: "Status", groupOf: (t) => ({ key: t.status || "__none__", label: t.status || "—" }) }]}
  quickFilterFields={["status", "owner"]}
  controls={{ sortMenu: true, quickFiltersCustomizable: true }}
  rowClassName={(t) => (t.overdue ? "bg-destructive/5" : undefined)}
  loadOptions={(field, text) => searchLinks(field.link_doctype, text)}   // link-field filter values
  onFilterSaved={() => toast.success("Saved")} onSavedFiltersError={() => toast.error("Couldn't save")}
/>
```
- **Columns.** `type` (`text`, `select`, `number`, `date`, `boolean`, `link`) drives the default cell, the filter input
  and the sort; `fieldtype` (Frappe names: `Currency`, `Int`, `Check`, …) refines the cell. `render` replaces the cell,
  `sortValue` the sort key. `alwaysVisible` locks a column; `hideable: false` keeps it out of the column manager.
- **Data modes.** `mode="client"` (default): pass every row; search, filters, sort, grouping and paging run locally and
  nothing touches the network. `mode="server"`: pass the current page (or loaded rows) and `total`, set `loading` /
  `error` / `onRetry`, and fetch in `onStateChange(state)` — it fires once per change, after a 300 ms typing pause.
  The Frappe entry (`@solvfast/ui/frappe`) wires this to Frappe's REST API.
- **Grouping.** One table: each group is a section with its own header row (collapse, count, select-all for the
  group), so columns line up across groups. Client mode groups every row and shows no pager while grouped. Server mode groups the loaded rows; if
  fewer than `total` are loaded, a banner says so and **Load more** calls `onLoadMore`.
- **Row actions** are a fixed last column (never sorted, filtered, hidden or moved). With `confirm`, the package shows
  the confirmation dialog — red confirm button when `tone: "destructive"` — and calls your `onSelect` only after the
  user confirms; the deletion itself (API call, optimistic update, toast) is yours.
- **Selection** is kept across pages and sorting, and pruned when the search or filters change. Since 0.7.0-dev.2 the
  default is Frappe Desk's header layout (`selectionMode="header"`): while rows are selected the header shows "{n} items
  selected" + Clear and `primaryAction` is replaced by an Actions menu holding `bulkActions`; Ctrl/⌘-click ticks a row.
  Put your "New" button in `primaryAction` (content in `toolbarActions` is never hidden). `selectionMode="bar"` keeps the
  older bulk bar (not Desk's layout).
- **Storage.** Default: `localStorage` under `sf:list:<viewKey>:…`. Per-user keys or a server: pass
  `storage={{ prefs, saved }}` (e.g. from `createLocalStorageAdapter({ userKey })`, or your own `SavedFiltersStorage`,
  whose methods may return promises); `storage={null}` keeps everything in memory.
- **What the user may do (0.11.0-dev.15).** A control the user is *known* not to be allowed to use stays visible,
  disabled, with the reason on hover and focus — it is never removed (owner decision 2026-12-06). Unknown rights
  (no `session.roles`) refuse nothing; the server decides.
  - `FrappeListView` does it itself from the DocType's rights: "Add {DocType}", Export (menu, Actions, bar) and Import.
  - `FrappeForm` / `SayrRecordPage`: Save, the record's Edit and each section's Edit.
  - The record menu (0.11.0-dev.16): Duplicate, Rename and Delete, with a lock; `FrappeNewFamilyRecord`'s Create.
  - `ListView` (an app's own data): `permissions={{ create: false, createDeniedReason? }}` disables `primaryAction` and
    the empty-state actions.
  - An app's own buttons: `const can = useCan("SRF Lead")` (`@solvfast/ui/frappe`) then
    `<Denied reason={can.denied("create", t("No right"))}><Button …>New</Button></Denied>` (`Denied` from `@solvfast/ui`).
    `useCan` needs `session.roles` on the `FrappeProvider` (or `boot`).
  - 0.11.0: `FrappeProvider deniedControls="hide"` makes the built-in controls above leave a known refusal out instead
    (the 0.11.0 final-acceptance look); default `"disable"`. Rights unknown are never offered in either mode.
- **Headless.** `useListState` is the same state without the UI, for other views (cards, kanban); the parts
  (`ListTable`, `FilterBuilder`, `ColumnManager`, `QuickFilters`, `SortMenu`, `GroupByMenu`, `ListPagination`,
  `BulkActionBar`) are exported for custom layouts.
- Keep the `ListView` root's last child the pager (the default): the pager's pill style depends on it. While `error`
  is set there is no pager or total.
- **Frappe DocTypes:** `<FrappeListView doctype="ToDo" />` from `@solvfast/ui/frappe` fills all of the above from the
  DocType (columns, filters, quick filters, search, sort, link search, server paging, chunked grouping). Needs
  `@tanstack/react-query` ^5 and a page served by the Frappe site. See docs/FRAPPE.md.
  Since 0.11.0-dev.17 it also draws Desk's "20 of 24" before the header heart and, on each row, the last modified
  ("1 w") and comment count before the heart; the count loads beside the rows (a placeholder until it answers).
  An app's own `ListView` can put its own content there with `activity={{ header, row }}`. Every `FrappeListView` has
  row checkboxes and Desk's Actions (as the user's rights allow) unless it passes `bulk={false}`; Customize in the ⋯
  menu is offered to the Administrator only. A list with its own Actions keeps only those.
  An app's own document list (client `ListView`, rows from its own endpoint) gets the same with
  `const parts = useFrappeClientList({ doctype, rows, rowKey, onChanged: refetch })` → `<ListView {...parts.listProps} …/>`
  and `{parts.dialogs}`; any client list can show the count alone with `count`.

## 5. Table, RadioGroup, Stepper and toasts
```tsx
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell, RadioGroup, RadioGroupItem, Stepper } from "@solvfast/ui";

<Table>…<TableRow><TableCell>INV-001</TableCell></TableRow>…</Table>   // a plain table; for searchable data use ListView
<RadioGroup value={plan} onValueChange={setPlan} aria-label="Billing">
  <RadioGroupItem value="monthly" id="monthly" /><Label htmlFor="monthly">Monthly</Label>
</RadioGroup>
<Stepper ariaLabel="Setup" onJump={setStep} steps={[
  { label: "Account", state: "done", clickable: true },        // done · current · error · upcoming
  { label: { en: "Channels", ar: "القنوات" }, state: "current" },
]} />
```

**Toasts** live in a separate entry, `@solvfast/ui/toast`, on [sonner](https://sonner.emilkowal.ski). `sonner` is an
optional peer dependency (`^1.7` or `^2`), so the app installs it and the package uses the same copy:
```sh
npm install sonner          # skip if the app already has sonner 1.7+ or 2.x
```
```tsx
import { Toaster, toast } from "@solvfast/ui/toast";
<ThemeProvider>{app}<Toaster /></ThemeProvider>   // once; bottom right, bottom left in Arabic; follows the theme
toast("Preset saved", { description: "11 fields in 3 sections." });   // or toast.success / .error / …
```
Because the app and the package share one sonner, existing `import { toast } from "sonner"` calls keep working: an
app that already uses sonner only swaps its own `<Toaster />` / `<Sonner />` for this one. Any sonner `Toaster` prop
(`position`, `richColors`, …) overrides the defaults. The shadcn `useToast()` API (`use-toast`) is not provided:
move those calls to `toast()`.

## 6. Fonts
Not bundled. Add to `index.html`:
```html
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Zain:wght@400;700&family=Geist:wght@400;500;600;700&family=Geist+Mono:wght@400;500&family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&display=swap" rel="stylesheet" />
```

## 7. Merged components (0.3.0)
Everything in PMO's `components/ui` is in the package now. Replace local copies with imports; the look is Sear's (the
package's glass, tokens and popper surfaces), not the local shadcn one.
```tsx
import {
  Alert, AlertTitle, AlertDescription, Progress, Toggle, ToggleGroup, ToggleGroupItem, StatusDot, Pill,
  Accordion, AccordionItem, AccordionTrigger, AccordionContent, Collapsible, CollapsibleTrigger, CollapsibleContent,
  Breadcrumb, BreadcrumbList, BreadcrumbItem, BreadcrumbLink, BreadcrumbPage, BreadcrumbSeparator,
  Pagination, PaginationContent, PaginationItem, PaginationLink, PaginationPrevious, PaginationNext,
  Slider, AspectRatio, HoverCard, HoverCardTrigger, HoverCardContent, ContextMenu, ContextMenuTrigger, ContextMenuContent,
  ContextMenuItem, Menubar, MenubarMenu, MenubarTrigger, MenubarContent, MenubarItem, NavigationMenu, NavigationMenuList,
  SearchCombobox, RichText, RichTextEditor, sanitizeHtml, htmlIsEmpty, PageHeader, EditableTitle,
} from "@solvfast/ui";
```
- **Popups** (hover card, context menu, menubar, combobox) render inside the theme scope and have the package's popper
  glass, like Popover and DropdownMenu. Arabic: pagination and breadcrumb strings are translated (override any with
  props or `ThemeProvider messages`), chevrons point the reading way, `Progress` fills from the right.
- **SearchCombobox** keeps PMO's props without React Query: `search(q)` runs when the popover opens and 200 ms after
  typing stops; late answers to older searches are ignored. `queryKey` is optional — when it changes, the loaded options
  are dropped and loaded again (there is no shared cache).
  ```tsx
  <Label htmlFor="customer">Customer</Label>
  <SearchCombobox id="customer" value={value} onSelect={setValue} queryKey={`link-${doctype}`}
    search={(q) => searchLink({ doctype, txt: q })} placeholder="Select…" searchPlaceholder="Search…" emptyText="No results" />
  ```
- **Rich text.** `RichTextEditor` emits sanitized HTML; `RichText` sanitizes whatever it renders. `sanitizeHtml` keeps
  text, `p br div span b strong i em u s strike ul ol li h3 blockquote code` and `a` with an absolute `http(s):` /
  `mailto:` link (opened in a new tab); everything else is unwrapped or removed (scripts, styles, iframes, objects,
  SVG, every attribute). Relative links are dropped. The styles are the `.sf-rich-text` rules in theme.css / full.css.
- **PageHeader** is router-free: pass `onBack={() => navigate(-1)}` (PMO's `backTo="/x"` → `onBack={() => navigate("/x")}`).
  The back label defaults to the `back` message ("Back" / "رجوع"); `backLabel` overrides it. Inside `AppShell`, see §3.
- **DateField / TimeField / DateTimeField** with an `id`: name them with `<Label htmlFor={id}>` (PMO's pattern); the
  label is now their accessible name (it was always "Date" / "Time").

**Charts** — a separate entry, `@solvfast/ui/chart`, on the app's recharts 2 (optional peer dependency `^2.15.0`):
```sh
npm install recharts@2      # skip if the app already has recharts 2.15+
```
```tsx
import { Bar, BarChart, CartesianGrid, XAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, ChartLegend, ChartLegendContent, type ChartConfig } from "@solvfast/ui/chart";

const config = {
  opened: { label: "Opened", color: "hsl(var(--primary))" },
  closed: { label: "Closed", theme: { light: "#0ea5e9", dark: "#38bdf8" } },   // per theme
} satisfies ChartConfig;

<ChartContainer config={config} className="h-64 w-full">
  <BarChart data={data}>
    <CartesianGrid vertical={false} />
    <XAxis dataKey="month" reversed={isRTL} />        {/* recharts draws left-to-right: reverse the axis in Arabic */}
    <ChartTooltip content={<ChartTooltipContent />} />
    <ChartLegend content={<ChartLegendContent />} />
    <Bar dataKey="opened" fill="var(--color-opened)" radius={4} />
  </BarChart>
</ChartContainer>
```
recharts 2's own type declarations import lodash types: an app that type-checks libraries (`skipLibCheck: false`) also
needs `@types/lodash` (Vite's templates, PMO and Sear use `skipLibCheck: true`).

**Forms** — a separate entry, `@solvfast/ui/form`, on the app's react-hook-form 7 (optional peer dependency `^7.50.0`):
```sh
npm install react-hook-form@7      # skip if the app already has react-hook-form 7.50+
```
```tsx
import { useForm } from "react-hook-form";
import { Form, FormField, FormItem, FormLabel, FormControl, FormDescription, FormMessage } from "@solvfast/ui/form";
import { Input } from "@solvfast/ui";

const form = useForm({ defaultValues: { name: "" } });
<Form {...form}>
  <form onSubmit={form.handleSubmit(save)}>
    <FormField control={form.control} name="name" rules={{ required: "Name is required" }} render={({ field }) => (
      <FormItem>
        <FormLabel>Name</FormLabel>
        <FormControl><Input {...field} /></FormControl>
        <FormDescription>Shown on invoices.</FormDescription>
        <FormMessage />
      </FormItem>
    )} />
  </form>
</Form>
```
With a zod resolver, keep `@hookform/resolvers` and `zod` in the app as before; the package doesn't need them.

**Sayr** — a separate entry, `@solvfast/ui/sayr`, the only one that calls Sayr's own methods (sear_product): today the
Field Library adapter behind a family type's Form section. Core and `@solvfast/ui/frappe` never import it, so an app
that is not built on Sayr never ships it. Needs a `FrappeProvider`. See `docs/components/family.md` §7–8.

```tsx
import { SayrFieldDesigner } from "@solvfast/ui/sayr";
<FrappeTypeForm family={TICKETS} name={name} designer={(doctype) => <SayrFieldDesigner doctype={doctype} />} />
```

### Components the package does not ship
**drawer** (vaul), **carousel** (embla-carousel), **input-otp** and **resizable** (react-resizable-panels — v2 in Sear
and the Design System, v4 in PMO and the starter; their APIs differ). Keep your local shadcn copies of these. With the
package's Tailwind preset (path A), their token utilities (`bg-background`, `text-primary`, `border-input`,
`rounded-md`, …) resolve to the package's CSS variables under `.sf-theme`, so they follow the theme and dark mode; they
don't get the package's glass surfaces (classes of your own, such as PMO's `glass-overlay`, keep coming from your CSS).
Their portals go to `<body>`: fine with the default document scope; with `scope="element"`, pass the container from
`usePortalContainer()` to them yourself.

## 8. New in 0.7.0-dev (P35)

No new entry points: everything is exported from `@solvfast/ui` (Core) or `@solvfast/ui/frappe`, and nothing was removed
or renamed. All new Core props are optional; without them a component renders its 0.6.0 markup. Behaviour changes for
existing consumers are listed in CHANGELOG.md (0.7.0-dev.1 → Changed) — check Ctrl/⌘+S, the page-size picker, the
System-Manager list menu entries and the permission-gated Link "Create a new X".

**Core (`@solvfast/ui`)** — record and list building blocks without a backend: `RecordMenu`, `RenameDialog`,
`ReminderDialog`, `ConnectionsPanel`, `EmailComposer`, `PrintPreviewFrame`; `GroupBySidebar` (`ListView aside`); views
`ViewSwitcher`, `ImageView`, `KanbanBoard`, `CalendarMonth`; fields `FileDropzone`, `MonthInput`; `EmptyState`; and new
props: `StatusBadge color`, `SearchCombobox options / multiple`, `Timeline onItemSelect`,
`IconStatCard trend`, `Stepper overflowCue`, `ListView pageSizes / selectAllMatching / layout="cards"`.

```tsx
import { Button, FileDropzone, MonthInput, EmptyState, StatusBadge } from "@solvfast/ui";

<FileDropzone accept="image/*,.pdf" multiple maxSize={5 * 1024 * 1024} onFilesAdded={(files) => upload(files)} />
<MonthInput value={month} onChange={setMonth} />            {/* "YYYY-MM" */}
<StatusBadge label="Qualified" color="#7c3aed" />           {/* any CSS colour or a palette token */}
<EmptyState title="No contacts yet" action={<Button onClick={create}>Add contact</Button>} />
```

**Frappe (`@solvfast/ui/frappe`)** — Quick Entry, the form ⋯ menu, print, Connections, e-mail, the group-by sidebar,
List Settings and the other list views:

```tsx
import { FrappeListView, FrappeQuickEntry, FrappeViews } from "@solvfast/ui/frappe";

// "Add ToDo" (shown only with the create right) opening Desk's Quick Entry; the list reloads after a save
<FrappeListView
  doctype="ToDo"
  sidebar                                   // Desk's group-by sidebar with server counts (opt-in: extra requests)
  create={{ render: (p) => <FrappeQuickEntry doctype="ToDo" {...p} onOpenFullForm={(doc) => openForm(doc)} /> }}
/>

// List / Report / Image / Kanban / Calendar, as the DocType allows
<FrappeViews doctype="Task" />
```

`FrappeForm` shows Desk's ⋯ menu and, when the DocType has a dashboard, a Connections tab by default; route the
documents it opens or changes with the menu callbacks, or turn them off:

```tsx
<FrappeForm
  doctype="Deal" name={name}
  menu={{ onRenamed: (n) => navigate(`/deals/${n}`), onDeleted: () => navigate("/deals") }}
  connections={{ onOpenList: (doctype, filters) => openList(doctype, filters) }}
/>
<FrappeForm doctype="Note" name={name} menu={false} connections={false} />
```

Duplicate / New open an unsaved document in the same form (`menu.onOpened(doc, "duplicate" | "new")` tells the app).
`FrappeProvider` applies `boot.userDefaults` to new documents (`userDefaults={false}` opts out). See
`docs/components/forms.md` §2.4 and `docs/components/record.md` §5.
Every server write these components make has been tested only against the simulator (docs/LIMITATIONS.md).

## 9. Changes in 0.7.0-dev.2 (P36)

Unreleased; the full list is in CHANGELOG.md (0.7.0-dev.2). What an app may have to change:

- **List selection** (`ListView`, `FrappeListView`): header actions are now the default (§4 "Selection"). Lists with
  `selectable` / `bulk` and no `selectionMode` lose the bulk bar; move a "New" button from `toolbarActions` to
  `primaryAction`, or pass `selectionMode="bar"` to keep the bar. In `FrappeListView`, Edit and workflow actions now keep
  the selection, and Submit / Cancel keep it when a document failed or the job was queued.
- **Report view** (`FrappeReportView`): inline editing follows Frappe 15.110 by default — more cells can be editable than
  in 0.7.0-dev.1 (fields with `read_only_depends_on` that evaluates false, permlevel fields, child-table cells). Pass
  `editable="strict"` for the stricter client checks. **BREAKING vs 0.7.0-dev.1:** `isCellEditable(df, row, levels)` is now
  `isCellEditable(df, row, { fields, levels, … })`.
- **DataGrid**: unchanged from 0.7.0-dev.1 — it keeps its `32rem` minimum width and scrolls horizontally on phones.

## 10. Changes in 0.7.0-dev.3 (P36 batch 2)

Unreleased; additive except the points below (full list: CHANGELOG.md 0.7.0-dev.3).

- **Bulk Submit / Cancel** (`FrappeListView`, and now `FrappeReportView bulk`): a failure line also says Desk's
  "Cannot submit {names}." / "Cannot cancel {names}.". Tests that match the whole line need updating.
- **Report view with `bulk`** sends a document shown on several rows once (Desk sends it once per checked row).
- **Simulator** (`@solvfast/ui/frappe/testing`), if your tests use it: bulk Submit of an already submitted document is
  now a failure, an unknown name fails the whole request (404), 20+ names answer with the "enqueued" alert and no
  `message`; `tag.add_tags` needs write when permissions are simulated; docinfo comments carry `published`. For the
  Form Sidebar, wrap the transport in `withSimulatedSidebar` (docinfo attachments / tags, uploads).
- **New, opt-in:** `LinkInput` picker mode (`openOnClickWhenFilled`, `selectedIndicator`, …), the Core
  `GlobalSearchBar` (with `useFrappeGlobalSearch` in a Frappe app; put it in the header with `Navbar search={{ slot }}`),
  `FrappeFormSidebar` (the host places it next to `FrappeForm`). All their server paths are simulator-only.

## 11. SchedulingCalendar (0.7.0-dev.25)

Additive. `SchedulingCalendar` (Core) shows several guests' events on one Day / Week / Month grid and lets the user pick
a new meeting's time on it (click, drag, move, resize, keyboard); the parent owns the slot through `proposal` /
`onProposalChange`. See `docs/components/scheduling-calendar.md`.

## Known limitations
The full list is in docs/LIMITATIONS.md. The ones most likely to matter:
- The Frappe layer has been tested against recorded real Frappe 15.110 responses (read paths) and the in-package
  simulator only. **No authenticated real-site validation has been done**, and no write has been verified on a site.
- React 19, Tailwind 4, Frappe other than 15, and browsers other than Chromium are untested.
- Intended differences from Sear: the fixed Actions column, the wrapping toolbar on phones, 180/120 ms buttons, and
  the shell fixes (docs/VALIDATION.md).
- Proprietary (LICENSE): use is limited to Solvfast and those it authorises.
