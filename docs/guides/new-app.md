# Build a new app on @solvfast/ui (Frappe backend, optional Sayr)

Status: 0.11.0-rc.4 (in progress). Every name in the code below is exported by the entry it is imported from. The
evidence behind the components is unit tests and the simulated backend. Nothing in rc.4 is deployed or verified on a
real site.

This guide gives the order of work. Each step links to the guide with the details.

## 1. Install and choose a CSS path
Follow [CONSUMING.md](../CONSUMING.md) "Install" and "1. Choose a CSS path". Its version pins are old, so pin the
version you are given.
- **Path A** (your app uses Tailwind 3): the preset `@solvfast/ui/tailwind-preset` in `tailwind.config.js`, then
  `@import "@solvfast/ui/theme.css"` after Tailwind's three imports. Load `@solvfast/ui/glass.css` as a **separate**
  import in `main.tsx`.
- **Path B** (no Tailwind): `import "@solvfast/ui/full.css"`.
- Peer dependencies (`package.json`): `react` / `react-dom` ^18.3.1; optional `@tanstack/react-query` ^5.59 (for
  `./frappe`), `sonner` ^1.7 or ^2 (for `./toast`), `tailwindcss` ^3.4 (path A).
- Entry points (`package.json` `exports`): `@solvfast/ui`, `./frappe`, `./frappe/testing`, `./sayr`, `./toast`,
  `./form`, `./chart`, `./lifecycle-diagram`.

## 2. Serve the page from Frappe with a boot payload
The app is a page served by the Frappe site, on the same origin as the API. In its `get_context`, render one JSON
block and assign it to `window.__sf_boot`. Also set `window.csrf_token`. `readFrappeBoot()` reads these keys; the
shape is in `src/frappe/services/boot.ts`:

| Key | Desk equivalent | Used for |
|---|---|---|
| `user`, `full_name`, `roles[]` | `frappe.session.user`, `frappe.user_roles` | Session and all rights checks |
| `lang` | `frappe.boot.lang` | UI language and direction |
| `csrf_token` | `frappe.csrf_token` | Writes |
| `sysdefaults`, `time_zone`, `currencies` | `frappe.boot.sysdefaults`, … | Date, number and currency format |
| `translations`, `translated_doctypes` | `frappe.boot.__messages`, `boot.translated_doctypes` | Server-side translations |
| `defaults`, `user_permissions` | `frappe.boot.user.defaults`, user permissions | New-document defaults |

Your app reads these extra keys itself, because the DS does not map them:
- `sitename` and `socketio_port` (realtime)
- `developer_mode` (traceback)
- `desk_theme` (theme)

A guest page gets `{ user: "Guest" }` only.

## 3. Wire the providers (skeleton)
```tsx
// main.tsx
import * as React from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Routes, Route, useLocation, useNavigate, useParams } from "react-router-dom"; // any router
import { ThemeProvider, useTheme, AppShell, type NavItem } from "@solvfast/ui";
import { Toaster, toast } from "@solvfast/ui/toast";
import {
  FrappeProvider, createFrappeClient, readFrappeBoot, tracebackRoleCheck, DEFAULT_TRACEBACK_ROLES,
  useFrappeSocketRealtime, createUserPrefs, bootThemePreference, createRefusalDialogs, htmlToText,
  useFrappeNotifications, FrappeListView, FrappeRecordPage,
} from "@solvfast/ui/frappe";
import "./index.css";
import "@solvfast/ui/glass.css";

const raw = ((window as unknown as { __sf_boot?: Record<string, unknown> }).__sf_boot ?? {}) as Record<string, unknown>;
const boot = readFrappeBoot(raw);
const refusals = createRefusalDialogs();                       // blocking refusals → dialog
const client = refusals.withRefusalDialogs(createFrappeClient({
  csrfToken: boot?.csrfToken,                                  // an explicit client does not take the boot's token
  session: boot ? { user: boot.session.user, fullName: boot.session.fullName } : undefined,
  searchParams: () => ({ _lang: document.documentElement.lang || "en" }),   // server answers in the screen language
}));
const prefs = createUserPrefs({
  call: client.call, user: boot?.session.user, language: boot?.lang,
  deskTheme: typeof raw.desk_theme === "string" ? raw.desk_theme : undefined,
});
let storedTheme: string | null = null;
try { storedTheme = localStorage.getItem("sf-theme"); } catch { /* storage blocked */ }

function BootTheme() {   // the User's desk_theme vs this browser's choice; defaultTheme alone loses to a stored one
  const { setThemePreference } = useTheme();
  React.useEffect(() => { const p = bootThemePreference(raw.desk_theme as string | undefined, storedTheme); if (p) setThemePreference(p); }, []);
  return null;
}

function Root() {
  const realtime = useFrappeSocketRealtime(typeof raw.sitename === "string"
    ? { sitename: raw.sitename, socketioPort: raw.socketio_port as number | undefined } : null);
  return (
    <ThemeProvider onLanguageChange={(l) => void prefs.saveLanguage(l)} onThemePreferenceChange={(t) => void prefs.saveTheme(t)}>
      <BootTheme />
      <FrappeProvider
        client={client} boot={boot} realtime={realtime} onSessionExpired="redirect"
        developerMode={raw.developer_mode === 1}
        canSeeTraceback={tracebackRoleCheck([...DEFAULT_TRACEBACK_ROLES /* , "My App Administrator" */])}
        onAlert={(m) => toast(htmlToText(m.message))}          // alerts ("Saved") → toast
      >
        <refusals.RefusalBridge />
        <Toaster />
        <BrowserRouter><Shell /></BrowserRouter>
      </FrappeProvider>
    </ThemeProvider>
  );
}

const items: NavItem[] = [{ id: "todo", href: "/my-app/todo", label: { en: "To Do", ar: "المهام" } }];

function Shell() {
  const location = useLocation(); const navigate = useNavigate();
  const bell = useFrappeNotifications();
  return (
    <AppShell brand={{ name: { en: "My App", ar: "تطبيقي" } }} items={items}
      currentPath={location.pathname} onNavigate={(href) => navigate(href)} notifications={bell.panel}>
      <Routes>
        <Route path="/my-app/todo" element={<TodoList />} />
        <Route path="/my-app/todo/:name" element={<TodoRecord />} />
      </Routes>
    </AppShell>
  );
}

function TodoList() {
  const navigate = useNavigate();
  return <FrappeListView doctype="ToDo" layout="auto"
    onRowClick={(row) => navigate(`/my-app/todo/${encodeURIComponent(String(row.name))}`)} />;
}

function TodoRecord() {
  const { name } = useParams(); const navigate = useNavigate();
  return <FrappeRecordPage doctype="ToDo" name={name === "new" ? undefined : name}
    onBack={() => navigate("/my-app/todo")} backLabel="To Do"
    onSaved={(doc) => navigate(`/my-app/todo/${encodeURIComponent(doc.name)}`)} />;
}

createRoot(document.getElementById("root")!).render(<Root />);
```
Order matters:
- `ThemeProvider` goes above `FrappeProvider`, because the provider applies `boot.lang` through `useLocale()`.
- `RefusalBridge` goes under `FrappeProvider`.

The details of each piece are in [frappe-provider.md](./frappe-provider.md) and
[errors-and-feedback.md](./errors-and-feedback.md).

## 4. Shell and routes
`AppShell` takes `items`, `currentPath` and `onNavigate`. The DS has no router. For the global search, the user menu,
the bell and mobile navigation, see [search-and-shell.md](./search-and-shell.md).

## 5. A list page
`FrappeListView` reads the DocType metadata: `in_list_view`, `in_standard_filter`, `title_field`, `search_fields`,
`sort_field` / `sort_order`, and so on. It also
handles filters, saved filters, bulk actions, export, import and Quick Entry. See [list-view.md](./list-view.md).

## 6. A record page: generic, plain Frappe or Sayr
Owner-approved (0.12.0). One record page frame, three bindings:

| Data | Record page | Status changes |
|---|---|---|
| Generic data (no Frappe) | `RecordPage` + `RecordRail` (`useRecordRailHidden`, `composeRecordSections`), `RecordHeaderCard variant="page"`, `RecordTabs`, `RecordEditSession` from `@solvfast/ui` | The host's own: `LifecycleRail` / `LifecycleActions` with the host's data |
| Plain Frappe app | `FrappeRecordPage` from `@solvfast/ui/frappe` (also `useFrappeRecordHeader`, `useFrappeRecordSections`, `FRAPPE_RECORD_SECTIONS`) | Frappe Submit / Cancel / Amend and Frappe Workflow (`FrappeWorkflowActions`) |
| Sayr app | `SayrRecordPage` / `SayrNewRecordPage` from `@solvfast/ui/sayr` (the same frame + Sayr sections) | Sayr Lifecycles, run by the Sayr backend. Do not model them with Frappe Workflow. |

`FrappeForm`, `FrappeFormView`, `FrappeFormSidebar` and `FormSidebar` are **not** the record page. They are the
specialised Desk-style form (Desk parity) and the form engine inside the Frappe and Sayr bindings. Use them alone only
when you want Desk's form on purpose.

All three bindings share one `RecordPage` frame (one Back, one Save, one ⋯, one header card), the canonical
`RecordRail` cards (glass), `RecordTabs`, a Details sheet for the rail on phones (below 768px; tablets 768–1023 keep the
rail stacked). Frappe and Sayr records fail closed (unknown rights → no change control); on generic data `RecordPage`
is presentational, so your app passes the rights and must do the same.

Showcase: Build an Application › Record Page (`#ref-record`, switch Generic | Frappe | Sayr). The Desk-style form is
Component Library › "Desk-style form (specialised)" (`#desk-form`).

See [record-page.md](./record-page.md), [sayr-record-page.md](./sayr-record-page.md), [form.md](./form.md) and
[family-and-type-config.md](./family-and-type-config.md).

## 7. Permissions: the server decides, the DS mirrors
- Components hide or disable what the session cannot do. They use `session.roles`, DocType permissions and
  `docinfo.permissions` (`src/frappe/services/permissions.ts`). Missing information denies.
- The server enforces every read and write. A hidden button is not security. Every refusal comes back as a
  `FrappeError` and is shown by kind ([errors-and-feedback.md](./errors-and-feedback.md)).
- Never add a client-only permission rule that the server does not have. Put the rule in the DocType or a server hook.

## 8. Arabic / English and RTL
- `ThemeProvider` holds the language (en or ar) and sets `dir` and `lang` on `<html>`. `boot.lang` is applied once per
  page load.
- RTL languages are `ar`, `he`, `fa` and `ps` (`RTL_LANGUAGES`).
- The DS ships its own chrome strings in en and ar.
- Your DocType labels and server messages come from Frappe translations (`boot.translations`). Show internal DocType
  names by their business name with `FrappeDoctypeNames`.
- Nav labels take `{ en, ar }`.

## 9. Mobile
- The shell switches to a bottom bar and a "More" sheet below 768px.
- Phones get stacked cards, not a sideways-scrolling table (owner decision, round 3). rc.4 makes this the default
  (RESPLIST's change, see the rc.4 CHANGELOG "default changes"); before rc.4 the default `layout` was `"table"`.
  Passing `layout="auto"` (as in the skeleton: one card per row below 768 px) is correct on every version; `"cards"`
  gives cards everywhere.

## 10. Testing without a site
`@solvfast/ui/frappe/testing` answers the client's methods from memory:
```tsx
import { createFixtureTransport } from "@solvfast/ui/frappe/testing";
import { FrappeProvider, FrappeListView, createFrappeClient } from "@solvfast/ui/frappe";

const transport = createFixtureTransport(
  { meta: { ToDo: [todoMeta] }, docs: { ToDo: [{ doctype: "ToDo", name: "T-1", description: "Call" }] } },
  { permissions: { user: "sara@example.com", roles: ["Desk User"] } },   // opt-in: rights then come from the meta's DocPerm rows
);
render(<FrappeProvider client={createFrappeClient({ transport })} session={transport.store.session!}>
  <FrappeListView doctype="ToDo" />
</FrappeProvider>);
```
This is a **simulated backend**. It is level-3 evidence: it shows that your screens send the right calls and handle
the response shapes. It is **not** proof that a real site behaves the same. Its own contract says "NEVER evidence of
Frappe parity" (`src/frappe/contract.ts`). Before release, test on a real staging site. See
[LIMITATIONS.md](../LIMITATIONS.md) "Validation status".

## 11. What does NOT go in the DS
- **Business rules** belong in the backend: validation, naming, who may do what, status logic, lifecycle transitions,
  SLA clocks, assignment rules and playbooks. In Sayr apps these are Sayr backend engines. The DS only displays server
  state and calls the server's methods ([sayr-record-page.md](./sayr-record-page.md)).
- **App DocType names, roles and labels** are your app's data. Pass them to the DS (`FrappeDoctypeNames`,
  `tracebackRoleCheck([...])`). The DS never names them.
- **New whitelisted endpoints for generic UI.** The DS uses stock Frappe methods. Each guide lists the ones it calls.
- **Navigation and routing** belong to your app.

## Links
- [README.md](./README.md), the guide index.
- [CONSUMING.md](../CONSUMING.md), [FRAPPE.md](../FRAPPE.md), [LIMITATIONS.md](../LIMITATIONS.md) and
  [CHANGELOG.md](../../CHANGELOG.md).
