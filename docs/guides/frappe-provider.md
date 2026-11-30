# FrappeProvider — session, boot, translations, realtime and user preferences

Status: 0.11.0-rc.4 (in progress). Evidence is unit tests and the in-package simulated backend. Nothing here has been
verified on a real Frappe site.

## Purpose
`FrappeProvider` is the root of every `@solvfast/ui/frappe` screen. It provides:
- the client (same-origin, session cookie and CSRF)
- a React Query client
- the session (user and roles)
- the translation dictionary and the date, number and currency settings (`formatContext`)
- the server-message host (msgprint dialog and alerts)
- the traceback rights
- the realtime port

Lists, forms and record pieces read all of these from the provider. Source: `src/frappe/FrappeProvider.tsx`.

New in rc.4, used next to the provider:
- `tracebackRoleCheck` and `DEFAULT_TRACEBACK_ROLES` (`src/frappe/services/permissions.ts`)
- `useFrappeSocketRealtime` and `connectFrappeRealtime` (`src/frappe/services/socket.ts`)
- `createUserPrefs` (`src/frappe/services/userPrefs.ts`)

## Import
```ts
import {
  FrappeProvider, readFrappeBoot, createFrappeClient, tracebackRoleCheck, DEFAULT_TRACEBACK_ROLES,
  useFrappeSocketRealtime, createUserPrefs, bootThemePreference, useFrappeClient, useFrappeSettings,
} from "@solvfast/ui/frappe";
import { ThemeProvider, useTheme } from "@solvfast/ui";
```
`@solvfast/ui/frappe` needs `@tanstack/react-query` ^5 as a peer dependency. See [CONSUMING.md](../CONSUMING.md) "Install".

## Minimal example
```tsx
const boot = readFrappeBoot();                   // reads window.__sf_boot; undefined on Vite's dev server
<ThemeProvider>                                  // must be ABOVE: the provider applies boot.lang through useLocale()
  <FrappeProvider boot={boot} canSeeTraceback={tracebackRoleCheck()} onSessionExpired="redirect">
    <App />
  </FrappeProvider>
</ThemeProvider>
```
Without `boot` and `session` the provider has no roles, so every rights check denies. The rule "missing information
denies" is documented on `session` in `src/frappe/FrappeProvider.tsx`.

### The boot payload
Your page's `get_context` renders a JSON block and assigns it to `window.__sf_boot`. It also sets `window.csrf_token`.
`readFrappeBoot()` maps this payload to a `FrappeBoot`. The shape is documented at the top of `src/frappe/services/boot.ts`.
Every key is optional except `user`:
```
{ user, full_name, roles[], lang, csrf_token, sysdefaults{date_format, number_format, currency, first_day_of_the_week, …},
  time_zone{system, user}, currencies{}, translations{}, translated_doctypes[], defaults{}, user_permissions{} }
```
`readFrappeBoot()` maps only those keys. Keys such as `sitename`, `socketio_port`, `developer_mode` and `desk_theme`
are not part of `FrappeBoot`. Your app must read them from the raw `window.__sf_boot` itself. The DS reads no boot key
for realtime or user preferences (`src/frappe/services/socket.ts`, `src/frappe/services/userPrefs.ts`).

## Props that matter
| Prop | Type | Default | Meaning |
|---|---|---|---|
| `boot` | `FrappeBoot` | none | Fills `session`, `translations`, `translatedDoctypes`, `formatContext` and `userDefaults`. Without `client`, the default client also gets the boot's CSRF token and comment identity. Explicit props win. |
| `client` | `FrappeClient` | same-origin client | Your own client. If you pass one, the boot's CSRF token is NOT applied to it. Pass `csrfToken` / `session` to `createFrappeClient` yourself. |
| `session` | `FrappeSession` | `boot.session` | The user and roles. |
| `translations` | `TranslationDictionary` | `boot.translations` | Source text to translation (Desk `__messages`). |
| `formatContext` | `FormatContext` | from boot `sysdefaults`, `time_zone`, `currencies` | Date, number, currency and time-zone formatting. |
| `applyBootLanguage` | `boolean` | `true` | Applies `boot.lang` to the `ThemeProvider` above, once per page load and language. |
| `serverMessages` | `"show" \| "host" \| false` | `"show"` | `"show"` shows `_server_messages` of successful calls and hosts `useFrappeMessages`. |
| `onAlert` | `(m: FrappeMessage) => void` | built-in alert region | Route `alert: 1` messages (for example "Saved") to a toast. |
| `onSessionExpired` | `"redirect" \| (e) => void` | nothing global | Fires once per burst on 401, or `session_expired`, or a 403 after the `user_id` cookie turned Guest. `"redirect"` goes to `/login?redirect-to=<path>` (`loginRedirectUrl`). |
| `developerMode` | `boolean` | outer provider's, else off | The site is in developer mode. Your app reads this from its own boot. |
| `canSeeTraceback` | `boolean \| "system-manager" \| (session) => boolean` | outer provider's, else no one | The viewer may see a traceback. It is required **in addition to** `developerMode`. |
| `linkTitleDoctypes` | `readonly string[]` | outer provider's | Desk `boot.link_title_doctypes`. Lists show the link title for these DocTypes. |
| `realtime` | `RealtimePort` | none | One realtime port for lists, forms, progress and the notification bell. |
| `userDefaults` | `Record<…> \| false` | `boot.userDefaults` | New-document defaults for every form below. `false` means none. |
| `queryClient` | `QueryClient` | the app's, else a new one | The new one comes from `createFrappeQueryClient()`. |

Hooks: `useFrappeClient()`, `useFrappeApi()`, `useFrappeSettings()`, `useFormatContext()`.

### Traceback role contract (rc.4)
`tracebackRoleCheck(roles = DEFAULT_TRACEBACK_ROLES)` returns `(session) => boolean`. It is true for the Administrator
user, or for a session that holds one of the given roles. `DEFAULT_TRACEBACK_ROLES` is `["System Manager"]`. With no
session, or no roles, it returns false. The DS never names an app's role, so your app adds its own:
```tsx
<FrappeProvider developerMode={raw.developer_mode === 1}
  canSeeTraceback={tracebackRoleCheck([...DEFAULT_TRACEBACK_ROLES, "My App Administrator"])} />
```
A traceback is shown only when all three hold:
- `developerMode` is on
- the viewer passes the check
- the server sent `exc` (System Settings control this)

If the server already decided (for example a boot flag), pass that boolean instead. Source:
`src/frappe/services/permissions.ts`.

### Realtime (rc.4: `useFrappeSocketRealtime`)
```tsx
const raw = (window as any).__sf_boot ?? {};
const hub = useFrappeSocketRealtime(raw.sitename ? { sitename: raw.sitename, socketioPort: raw.socketio_port, devServer: false } : null);
<FrappeProvider boot={boot} realtime={hub}>…</FrappeProvider>
```
- No npm dependency. It loads the client that the site's socket.io service serves at `/socket.io/socket.io.js`, and
  connects to the namespace `/<sitename>` with the session cookie.
- Fail-soft. The hub is handed over only after the socket connects. It is withdrawn (`undefined`) when reconnection
  gives up (`reconnectionAttempts`, default 3). Without `sitename`, nothing is tried.
- `devServer: true` connects to `:<socketioPort>` (default 9000) of the same host. Use this for `bench start` without
  nginx. `origin` overrides the rule.
- An alternative is `createSocketRealtime(socket)` over your own Socket.IO client, or `createManualRealtime()`
  (`src/frappe/services/realtime.ts`).

Source: `src/frappe/services/socket.ts`. The file's own note says it was never connected to a real site from the DS.

### User preferences (rc.4: `createUserPrefs`)
Language and theme are saved on the User, as Desk keeps them:
```tsx
const client = createFrappeClient({ csrfToken: boot?.csrfToken, session: boot ? { user: boot.session.user, fullName: boot.session.fullName } : undefined });
const prefs = createUserPrefs({ call: client.call, user: boot?.session.user, language: raw.lang, deskTheme: raw.desk_theme });
const stored = (() => { try { return localStorage.getItem("sf-theme"); } catch { return null; } })();  // before mount

function BootTheme() {            // inside ThemeProvider: `defaultTheme` alone would lose to a stored browser choice
  const { setThemePreference } = useTheme();
  React.useEffect(() => { const p = bootThemePreference(raw.desk_theme, stored); if (p) setThemePreference(p); }, []);
  return null;
}

<ThemeProvider onLanguageChange={(l) => void prefs.saveLanguage(l)} onThemePreferenceChange={(t) => void prefs.saveTheme(t)}>
  <BootTheme />
  <FrappeProvider client={client} boot={boot}>…</FrappeProvider>
</ThemeProvider>
```
- `ThemeProvider defaultTheme` applies only when the browser has nothing stored (`src/theme/ThemeProvider.tsx`). To let
  the User's "Dark" or "Automatic" win, apply `bootThemePreference` with `setThemePreference` after mount, as above.
  Writing back the same value is skipped.
- A value equal to the current one is not written again. A guest writes nothing. A failed write is rolled back and
  reported to `onError` (default `console.warn`).
- `bootThemePreference(deskTheme, stored)`:
  - "Dark" gives dark.
  - "Automatic" gives auto.
  - "Light" gives light only when the browser has no stored choice of its own.
- `uiLanguageOf("ar-SA")` returns `"ar"`.

## Required DocType metadata
None. The provider loads no metadata itself.

## Permissions
The provider only carries the session. Components below it mirror Frappe's rights from the session roles and from
`docinfo.permissions` to hide buttons. The server enforces every read and write. A hidden button is a convenience, not
a security boundary. See [foundation.md](../components/foundation.md).

## Callbacks / events
- `onSessionExpired` and `onAlert` (above).
- `createUserPrefs({ onError })`.
- `useFrappeSocketRealtime` re-connects when `sitename`, `devServer`, `socketioPort` or `origin` change.

## Backend endpoints / whitelisted methods expected
| Caller | Method |
|---|---|
| `saveUserLanguage` / `createUserPrefs` | `frappe.client.set_value` (User, `language`) |
| `saveUserTheme` / `createUserPrefs` | `frappe.core.doctype.user.user.switch_theme` |
| `useFrappeSocketRealtime` | `GET /socket.io/socket.io.js`, then socket.io namespace `/<sitename>` (not a whitelisted method) |

The provider itself calls nothing. Components below it call their own methods (see each guide).

## Arabic/RTL + mobile notes
- `boot.lang` reaches the `ThemeProvider` once. The direction comes from Frappe's RTL list `ar, he, fa, ps`
  (`RTL_LANGUAGES`, `src/theme/ThemeProvider.tsx`). A language the user switches to later is not reset.
- `createFrappeClient({ searchParams: () => ({ _lang: lang }) })` makes the server answer in the language on screen
  (`src/frappe/client.ts`).
- The provider has no layout, so it has no mobile behaviour of its own.

## Tests / evidence level
- `tests/r4-dsgaps.test.tsx` R4G.4 (traceback role contract), R4G.6 (`connectFrappeRealtime` with a fake `io`) and R4G.7
  (`createUserPrefs`).
- `tests/traceback-gap16.test.tsx`, `tests/realtime-gap04.test.tsx`, `tests/rc2.test.tsx`.

All of this is simulated or stub-transport evidence (level 3). None of it has been run against a real site. See
[LIMITATIONS.md](../LIMITATIONS.md) "Validation status".

## Links to deep docs
- [FRAPPE.md](../FRAPPE.md), the Frappe layer overview. Its version header is older, so trust the source.
- [foundation.md](../components/foundation.md), for hooks, services, permissions and formatting.
- [CHANGELOG.md](../../CHANGELOG.md) 0.11.0-rc.1 "Realtime" and "Traceback", rc.3 "Traceback for authorized viewers only".
- [CHANGELOG.md](../../CHANGELOG.md) (0.11.0-rc.4 section).
- [errors-and-feedback.md](./errors-and-feedback.md) and [new-app.md](./new-app.md).
