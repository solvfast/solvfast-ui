# App shell, search, notifications, theme and language

Status: 0.11.0-rc.4 (in progress). The shell is the core (Frappe-free) part of the DS. Evidence is unit tests, plus
pixel parity with Sear for the 0.1 to 0.3 shell. The Frappe adapters (search, notifications) have simulated evidence
only. Nothing here has been verified on a real Frappe site.

## Purpose
- `AppShell` (`src/shell/AppShell.tsx`) is the page frame. It has a sidebar with brand, app switcher and navigation, a
  collapsible rail, a glass top bar (title, help, search, notifications, language and theme toggles, user menu), one
  scrolling content area, and a mobile bottom bar with a "More" sheet. The parts are exported for custom layouts:
  `Sidebar`, `Navbar`, `MobileNav`, `AppSwitcher`, `NotificationPanel`, `UserMenu` and `Breadcrumbs`.
- `GlobalSearchBar` (`src/shell/search/GlobalSearchBar.tsx`) is Desk's awesome bar plus the Global Search dialog. It
  is Frappe-free and reads a `GlobalSearchSource`.
- `useFrappeGlobalSearch` (`src/frappe/search/useFrappeGlobalSearch.ts`) builds that source over Frappe.
- `useFrappeNotifications` (`src/frappe/realtime/index.tsx`) feeds the bell from Notification Log.
- `ThemeProvider` (`src/theme/ThemeProvider.tsx`) owns the theme (light, dark or auto) and the language (en or ar). It
  sets `dir` and `lang` on `<html>`.

The package has **no router**. You pass `currentPath` and `onNavigate`.

## Import
```ts
import { ThemeProvider, AppShell, GlobalSearchBar, PageHeader, type NavItem } from "@solvfast/ui";
import { useFrappeGlobalSearch, deskSearchBootFrom, useFrappeNotifications, notificationHref } from "@solvfast/ui/frappe";
```

## Minimal example
```tsx
const items: NavItem[] = [
  { id: "leads", href: "/my-app/leads", icon: Users, label: { en: "Leads", ar: "العملاء المحتملون" } },
  { id: "settings", href: "/my-app/settings", icon: Settings, label: { en: "Settings", ar: "الإعدادات" } },
];

function HeaderSearch() {
  const navigate = useNavigate();
  return <GlobalSearchBar {...useFrappeGlobalSearch({ boot: deskSearchBootFrom(window.frappe?.boot), onNavigate: (url) => navigate(url) })} />;
}

function Shell({ children }: { children: React.ReactNode }) {
  const location = useLocation(); const navigate = useNavigate();          // any router
  const bell = useFrappeNotifications({ onOpen: (log) => { const href = notificationHref(log); if (href) navigate(href); } });
  return (
    <AppShell
      brand={{ name: { en: "My App", ar: "تطبيقي" }, href: "/my-app" }}
      items={items} currentPath={location.pathname} onNavigate={(href) => navigate(href)}
      search={{ slot: <HeaderSearch /> }}
      notifications={bell.panel}
      showThemeToggle="with-auto"
      user={{ name: boot.session.user, fullName: boot.session.fullName ?? boot.session.user,
              onProfile: () => navigate("/my-app/me"), onLogout: signOut }}   // signOut: your app's own logout
    >
      {children}
    </AppShell>
  );
}
```
`useFrappeGlobalSearch` and `useFrappeNotifications` need a `FrappeProvider` above them.

`deskSearchBootFrom` reads Desk's boot lists, such as `user.can_read`, `can_create` and `all_reports`. A page that is
not Desk has no `window.frappe.boot` unless your page puts one there. Without it, the awesome bar has fewer
suggestions (`src/frappe/search/awesomebar.ts`).

`signOut` is your app's own function. The DS makes no logout call.

## Props that matter
`AppShell` (`AppShellProps`):

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `brand` | `ShellBrand` | (required) | `name`, `logoSrc`, `icon`, `href`, … |
| `items` | `NavItem[]` | (required) | `{ id, label, icon?, href?, children?, exclude?, section? }`. `label` is a string or `{ en, ar }`. |
| `currentPath` / `onNavigate` | `string` / `(href, item?) => void` | (required) | Your router. |
| `title` | `Localized` | `PageHeader` title, else the deepest active item | A fixed page title. |
| `search` | `NavbarSearch \| { slot } \| node \| false` | nothing (0.12.0 final: no search box is shown unless `onChange` or `onSubmit` is wired) | Use `{ slot: <GlobalSearchBar/> }` to render at every width. |
| `notifications` | `NotificationPanelProps \| node \| false` | `false` (no bell) | `useFrappeNotifications().panel` fits here. |
| `user` | `ShellUser` | none | `name`, `fullName`, `image?`, `onProfile`, `onLogout`, `menuItems?` (rc.3). |
| `showThemeToggle` | `boolean \| "with-auto"` | `true` | `"with-auto"` adds Light, Dark and Automatic. |
| `showLanguageToggle` | `boolean` | `true` | The en/ar toggle. |
| `switcher` | `SidebarProps["switcher"]` | none | The app switcher. |
| `mobile` | `{ primary?, maxItems?, exit? }` | first 4 top-level leaves | Bottom bar items. `primary` makes "More" list the full tree. |
| `collapsedStorageKey` | `string \| null` | `"sf-sidebar-collapsed"` | Where the rail state is kept. |
| `documentTitle` | `boolean \| fn` | `"{page} · {brand}"` | The browser tab title. |
| `background` | `WorkspaceBackground` | none | Branded workspace background. |

`GlobalSearchBar`:

| Prop | Default | Meaning |
|---|---|---|
| `source`, `onSelect` | (required) | From `useFrappeGlobalSearch(...)`, or your own source. |
| `shortcut` | `true` | Ctrl/Cmd+G focuses the bar. |
| `minChars` | `2` | Characters typed before suggestions appear. |
| `debounceMs` | `100` | Delay before a search runs. |
| `maxItems` | `99` | Maximum rows shown. |

`useFrappeGlobalSearch` options: `onNavigate(url, { newTab, … })` (required), `boot`, `translate` (default: the
provider's translations), `resolveUrl` (map a Desk route to your app's URL), `routeTitles`, `currentList`, `limit`
(default 100).

`useFrappeNotifications` options: `limit` (default 20), `pollMs`, `onOpen(log)`, `port`, `enabled`. It returns
`logs`, `items`, `unread`, `loading`, `error`, `refresh`, `markRead`, `markAllRead` and `panel`.

`ThemeProvider`:
- `defaultTheme` (`"light" | "dark" | "auto"`)
- `defaultLanguage` (default `"en"`)
- `theme`, `language` (controlled)
- `onThemePreferenceChange`, `onLanguageChange`
- `storageKeys` (default `sf-theme` / `sf-lang`, `null` disables)
- `locale` (Frappe language code, which sets the direction)
- `scope` (`"document"` | `"element"`)

## Required DocType metadata
None for the shell. The search reads Desk's boot lists, not DocType metadata. The bell reads the stock Notification
Log.

## Permissions
- The shell shows only the `items` you pass. Filter them by the session roles yourself, and remember the server still
  enforces every read.
- The awesome bar offers what the boot lists allow: `can_read` with `can_search` for lists, `can_create` for New,
  and `can_get_report` for reports. Global search results are filtered by the **server**, by DocType only. A user who
  can read a DocType sees the snippet of every indexed row in it; opening the record is still permission-checked. The
  adapter adds no filtering of its own. See [search.md](../components/search.md) "Permissions".
- The bell shows whatever `get_notification_logs` returns. The server decides which rows those are
  (`src/frappe/realtime/index.tsx`).

## Callbacks / events
- `onNavigate(href, item)`.
- `onCollapsedChange`.
- `ShellUser.onProfile` and `ShellUser.onLogout`.
- `GlobalSearchBar onSelect(item, { newTab })`.
- `useFrappeNotifications({ onOpen })`. A row is marked read before `onOpen` runs.
- The bell re-reads on the realtime event `notification` when the provider has a realtime port
  (see [frappe-provider.md](./frappe-provider.md)).

## Backend endpoints / whitelisted methods expected
| Caller | Method |
|---|---|
| `useFrappeGlobalSearch` | `frappe.utils.global_search.search` (`GLOBAL_SEARCH_METHOD`) |
| `useFrappeNotifications` | `frappe.desk.doctype.notification_log.notification_log.get_notification_logs` |
| mark one read | `frappe.desk.doctype.notification_log.notification_log.mark_as_read` |
| mark all read | `frappe.desk.doctype.notification_log.notification_log.mark_all_as_read` |
| `createUserPrefs` (language / theme toggles) | `frappe.client.set_value`, `frappe.core.doctype.user.user.switch_theme` |

The core shell calls nothing.

## Arabic/RTL + mobile notes
- `ThemeProvider` sets `dir="rtl"` for Arabic. `locale` (or `FrappeProvider`'s boot language) also covers `he`, `fa`
  and `ps` (`RTL_LANGUAGES`). The sidebar uses logical borders (`border-e`) and flips its chevrons and tooltips in
  RTL (`src/shell/Sidebar.tsx`).
- Nav labels take `{ en, ar }`.
- The tokens apply only under `.sf-theme`, so nothing is styled until the provider is mounted
  ([CONSUMING.md](../CONSUMING.md) §2).
- Below `md` (768px):
  - `MobileNav` shows a fixed bottom bar (`md:hidden`, safe-area padding) with up to `maxItems` (4) entries and "More".
  - The sidebar is hidden (`hidden md:flex`, `src/shell/Sidebar.tsx`).
  - The search becomes an icon button that opens a full-screen dialog. Ctrl/Cmd+G still works.
- Language and theme are saved per browser (`storageKeys`). To save them on the User, use `createUserPrefs`
  ([frappe-provider.md](./frappe-provider.md)).

## Tests / evidence level
- `tests/shell.test.tsx`.
- `tests/global-search-p36b.test.tsx`.
- `tests/realtime-gap04.test.tsx` "D-11 Notification Log bell".

The shell's 0.1 to 0.3 look was checked by pixel parity with Sear's real components (the "Validation status"
table in [LIMITATIONS.md](../LIMITATIONS.md)). The Frappe
adapters are simulated evidence (level 3) only. See [LIMITATIONS.md](../LIMITATIONS.md).

## Links to deep docs
- [CONSUMING.md](../CONSUMING.md) §2 (ThemeProvider) and §3 (App shell: brand, user menu, mobile bar, PageHeader).
  Its version pins are old.
- [search.md](../components/search.md): awesome bar behaviour, differences from Desk, permissions.
- [CHANGELOG.md](../../CHANGELOG.md) 0.11.0-rc.1 "Theme (GAP-15)" and "Realtime (GAP-04 / GAP-17)", and rc.3
  "Breadcrumbs" and "User menu".
