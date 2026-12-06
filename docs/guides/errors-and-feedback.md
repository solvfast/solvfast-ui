# Errors and feedback — FrappeError, FrappeErrorState, messages, traceback, refusal dialogs

Status: 0.11.0-rc.4 (in progress). Evidence is unit tests and the in-package simulated backend. Nothing here has been
verified on a real Frappe site.

## Purpose
These pieces show what the server said, in the user's language, with the right weight:
- `FrappeError` is the one error type every call rejects with. Its `kind` is classified from Frappe's `exc_type`, with
  the HTTP status as fallback (`src/frappe/client.ts`, `src/frappe/contract.ts`).
- `FrappeErrorState` renders a failed load or action inline: title, server sentence, and Retry / Reload / Log in
  (`src/frappe/feedback/FrappeErrorState.tsx`).
- `FrappeMessagesProvider` and `useFrappeMessages` give Desk's msgprint semantics: one message dialog, plus transient
  alerts (`src/frappe/feedback/messages.tsx`). `FrappeProvider` mounts it for you.
- `FrappeTracebackDialog` shows a server traceback as plain text, for authorized developers only
  (`src/frappe/feedback/FrappeTracebackDialog.tsx`).
- New in rc.4:
  - `FrappeDoctypeNames`, which shows business names instead of internal DocType names
    (`src/frappe/feedback/doctypeNames.tsx`).
  - `createRefusalDialogs`, which shows Desk's refusal dialog chosen by error kind
    (`src/frappe/feedback/refusal.tsx`).

### Dialog or toast? (owner rule)
The owner's rule is in the header of `src/frappe/feedback/refusal.tsx`: "dialogs for blocking errors, toasts for
success; structured error classification instead of toast-text matching".

| What happened | Show it as |
|---|---|
| Blocking refusal: kinds `validation`, `mandatory`, `link`, `duplicate`, `timestamp`, `permission`, `not_found`, `csrf` (`DEFAULT_BLOCKING_KINDS`) | Dialog (`refusalDialog` / `notify`) |
| Transient failure: `network`, `server`, `rate_limited`, `unavailable` | Toast, or `FrappeErrorState` with Retry |
| Success ("Saved", "Deleted") | Toast through `@solvfast/ui/toast` (`FrappeProvider onAlert`). Alerts carry an `indicator` (green, orange, red …); use plain `toast()` or map it, not always `toast.success`. |
| `session_expired` | Not a blocking kind. `FrappeErrorState` offers Log in; `FrappeProvider onSessionExpired` handles it app-wide |
| `too_large` | Not in the default blocking kinds: your fallback (toast) or `FrappeErrorState` |
| A screen could not load | `FrappeErrorState` in place of the content |

Decide by `error.kind`, never by the message text.

## Import
```ts
import {
  FrappeProvider, createFrappeClient, FrappeError, FrappeErrorState, FrappeDoctypeNames, FrappeTracebackDialog,
  useFrappeMessages, useFrappeApi, useDoc, createRefusalDialogs, DEFAULT_BLOCKING_KINDS, htmlToText,
} from "@solvfast/ui/frappe";
import { Toaster, toast } from "@solvfast/ui/toast";   // needs the optional peer `sonner`
```

## Minimal example
```tsx
const refusals = createRefusalDialogs();     // module scope, one per app; labels from the FrappeDoctypeNames above the bridge
const client = refusals.withRefusalDialogs(createFrappeClient());            // app-wide fallback for save / cancel / delete

<FrappeProvider client={client} boot={boot} onAlert={(m) => toast(htmlToText(m.message))}>
  <Toaster />
  <FrappeDoctypeNames doctypes={["SRF Lead", "SRF Contact"]}>
    <refusals.RefusalBridge />            {/* once, under the provider; inside FrappeDoctypeNames to use its labels */}
    <Routes />
  </FrappeDoctypeNames>
</FrappeProvider>

// a screen
const { data, error, refetch } = useDoc("SRF Lead", name);
if (error) return <FrappeErrorState error={error} onRetry={() => refetch()} />;

// your own action (api = useFrappeApi(); "my_app.api.close_lead" is YOUR method, not the DS's)
try { await api.call("my_app.api.close_lead", { name }); toast.success("Closed"); }
catch (e) { refusals.notify(e, () => toast.error(e instanceof Error ? e.message : String(e))); }
```
If you pass your own `client`, also pass `csrfToken` to `createFrappeClient`. See
[frappe-provider.md](./frappe-provider.md).

## Props that matter
`FrappeErrorState`:

| Prop | Type | Default | Meaning |
|---|---|---|---|
| `error` | `unknown` | (required) | Any thrown value. A plain `Error` renders as kind `server`. |
| `onRetry` | `() => void` | none | Retry is shown only for the kinds `network`, `server`, `rate_limited` and `unavailable`. |
| `onReload` | `() => void` | `onRetry` | Reload after a `timestamp` conflict. |
| `loginUrl` | `string` | `/login?redirect-to=<path>` | Used for `session_expired`. A `csrf` error offers "Reload page". |
| `compact` | `boolean` | false | Inline, smaller. |
| `developerMode` / `canSeeTraceback` | `boolean` | the provider's | Both are needed for "Show traceback". |
| `doctypeNames` | `string[] \| Record<string,string>` | nearest `FrappeDoctypeNames` | rc.4. A list is translated through the provider's translations. A map is used as given. |

`createRefusalDialogs(options)`:

| Option | Default | Meaning |
|---|---|---|
| `blockingKinds` | `DEFAULT_BLOCKING_KINDS` | Kinds that open the dialog. |
| `labels` | the bridge's `FrappeDoctypeNames` | Internal name to business name, or `(rtl) => map`. |
| `ownScreenDoctypes` | `["Data Import"]` | `withRefusalDialogs` leaves saves of these alone. |
| `keepError` | `keepsFormDetail` | A refused save or cancel rejects with the error itself (timestamp, Mandatory, Link: the form shows field marks or Reload) or with a "quiet copy" that has no text. |
| `isRTL` | `document.documentElement.dir === "rtl"` | Direction for the labels function. |

It returns `RefusalBridge`, `rememberBody`, `isBlockingRefusal`, `refusalMessages`, `refusalDialog`, `shownInDialog`,
`reportInline`, `notify` and `withRefusalDialogs`. The same error object is shown only once. Without a mounted
bridge, every call returns false and your fallback runs.

`FrappeDoctypeNames`: `doctypes` (translated through the provider) or `labels` (explicit; these win). Only text nodes
change, so links and `href`s keep working. Longer names are matched first, and only as whole words.

`FrappeTracebackDialog`: `open`, `onOpenChange`, `traceback` (plain text), `copyText`. `FrappeErrorState` already
opens it for you.

### Refusal dialogs without the bridge, page titles, 403 (rc.4)
- **Your own message host:** `createRefusalDialogs({ show: (m) => messages.show(m, { replace: true }) })` (or
  `refusals.setShow(fn)` once the host exists) — no `RefusalBridge` needed. A mounted bridge still wins while mounted.
- **The page's heading as the title:** `refusals.notify(e, (e) => toast.error(title, …), { title })`,
  `refusals.refusalDialog(e, { title })`. It is used only when the server gave no title and it is not the error's own
  text again (`refusals.refusalTexts(e)` lists what the person reads).
- **403:** any HTTP 403 (not only PermissionError) is titled "Not permitted"; without a server sentence the body is
  "You are not permitted to do this." — override with `notPermittedTitle` / `notPermittedMessage` (string or `(rtl) => string`).
- Studio's `surfacing` hand-off (a page that formats an error and toasts it without passing it) is an app shim and is not
  in the DS: pass the error to `notify` instead.

### Error kinds
`FrappeErrorKind` is one of `permission`, `not_found`, `duplicate`, `timestamp`, `mandatory`, `link`, `validation`,
`csrf`, `session_expired`, `too_large`, `rate_limited`, `unavailable`, `network`, `server`.

The class map is `KIND_BY_EXC` in `src/frappe/client.ts`. Some examples:
- `PermissionError` → `permission`
- `DoesNotExistError` → `not_found`
- `TimestampMismatchError` → `timestamp`
- `LinkValidationError` → `link`
- `CSRFTokenError` → `csrf`
- `InReadOnlyMode` → `unavailable`

When the class is not in the map, the status decides:
- 0 → `network`
- 401 → `session_expired`
- 403 → `permission`
- 404 or 410 → `not_found`
- 409 or 417 → `validation`
- 413 → `too_large`
- 429 → `rate_limited`
- 503 → `unavailable`
- anything else → `server`

`FrappeError` also carries `status`, `excType`, `messages` (parsed `_server_messages`, which may hold HTML), `exception`
and `traceback`.

## Required DocType metadata
None.

## Permissions
- The server decides every refusal. These components only present the server's answer.
- A permission refusal is titled "Not permitted". If you called `rememberBody(error, body)`, it shows Frappe's
  `_error_message`.
- Tracebacks are shown only when `developerMode`, an authorized viewer (`canSeeTraceback`, see
  `tracebackRoleCheck` in [frappe-provider.md](./frappe-provider.md)) and a server `exc` are all present. Normal users
  never see one.

## Callbacks / events
- `FrappeErrorState`: `onRetry`, `onReload`.
- `FrappeProvider onAlert`: server alerts such as "Saved".
- `useFrappeMessages().show(messages, { replace })`: open the shared message dialog from code.
- Prefer the hooks each component has. One example is `FrappeRecordMenu onError(error, { id }) => boolean`: return
  `true` to claim the error (see [record-page.md](./record-page.md)). `withRefusalDialogs` is the app-wide fallback.

## Backend endpoints / whitelisted methods expected
None of their own. They read the error envelope every Frappe method returns: `exc_type`, `_server_messages`, `exc`,
`_error_message` and `session_expired`.

## Arabic/RTL + mobile notes
- Titles and hints come from the package's messages (en, ar).
- The server's sentences arrive in the language the server used. Use the client's `searchParams` `_lang` to match the
  screen (see [frappe-provider.md](./frappe-provider.md)).
- The refusal dialog's "Not permitted" title follows the UI language (`feErrPermission`).
- `Toaster` follows the `ThemeProvider` direction and theme (`src/toast/Toaster.tsx`). `cardColors` is opt-in.

## Tests / evidence level
`tests/r4-dsgaps.test.tsx`:
- R4G.2 `translateDoctypeNames`
- R4G.3 `FrappeErrorState` business names
- R4G.4 traceback roles
- R4G.5 `createRefusalDialogs`

Also `tests/gap03-errors.test.ts` and `tests/traceback-gap16.test.tsx`. This is simulated and stub evidence (level 3),
not real-site proof. See [LIMITATIONS.md](../LIMITATIONS.md).

## Links to deep docs
- [foundation.md](../components/foundation.md), for feedback and the error contract.
- [CHANGELOG.md](../../CHANGELOG.md) 0.11.0-rc.1 "Errors (GAP-03)" and "Traceback (GAP-16)".
- [CHANGELOG.md](../../CHANGELOG.md) (0.11.0-rc.4 section).
