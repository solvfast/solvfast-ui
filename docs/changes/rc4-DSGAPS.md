# rc.4 — DSGAPS (Agent 3) changelog fragment

All additive; no export removed, no prop removed. Defaults unchanged unless listed under "Default changes".

## Added
- `FrappeRecordMenu onError(error, { id }) => boolean | void` — return `true` to claim an entry that fails while running from the
  menu (Delete refused, Copy failed, a throwing host callback): nothing is printed under the trigger (the Rename dialog keeps
  showing its own refusal inside the dialog). Also used by the Shift+Ctrl/⌘+D delete shortcut. (GAP-29, app request)
- `FrappeErrorState doctypeNames` (list → translated through the provider's translations, or an explicit map) and the
  `FrappeDoctypeNames` context (`doctypes` / `labels`), `useDoctypeLabels`, `useDoctypeNameSwap`, `translateDoctypeNames`,
  `createDoctypeNameSwap`: server sentences name DocTypes by their business name; text nodes only, links keep working.
  (GAP-24 / G-13)
- `createRefusalDialogs({ blockingKinds?, labels?, ownScreenDoctypes?, keepError?, isRTL? })` →
  `{ RefusalBridge, rememberBody, isBlockingRefusal, refusalMessages, refusalDialog, shownInDialog, reportInline, notify,
  withRefusalDialogs }`, plus `DEFAULT_BLOCKING_KINDS`, `keepsFormDetail` — Desk's refusal dialog by error kind, lifted from
  ServeFast's `lib/refusal.ts` (same design as Studio's `serverRefusal.ts`). (R-DS-2)
- Traceback role contract: `DEFAULT_TRACEBACK_ROLES` (`["System Manager"]`) and `tracebackRoleCheck(roles?)` for
  `FrappeProvider canSeeTraceback`. A traceback still needs developer mode AND an authorized viewer AND a server
  traceback. (GAP-16 / D-08)
- `connectFrappeRealtime(opts, onHub)`, `useFrappeSocketRealtime(opts)`, `frappeRealtimeOrigin`, `resetFrappeRealtimeForTests`
  — connect to the site's socket.io service through the client it serves (no npm dependency), fail-soft. (R-DS-1)
- `createUserPrefs({ call, user, language?, deskTheme?, onError? })`, `saveUserLanguage`, `saveUserTheme`,
  `bootThemePreference`, `deskThemeOf`, `uiLanguageOf` — language / theme saved on the User with stock methods
  (`frappe.client.set_value`, `switch_theme`). (R-DS-3)
- `quickEntryFields` (+ types `QuickEntryFields`, `QuickEntryReason`) exported from `@solvfast/ui/frappe`. (GAP-29)
- `@solvfast/ui/sayr` `SlaTargetClock.at_risk?` and `used_percent?` (server values; optional). (R-DS-4)

- `FrappeSidebarFollowers`, `FrappeSidebarSeenBy` (+ bodies `FrappeFollowersBody`, `FrappeSeenByBody`, helpers `canFollow`,
  `canSeeViews`, `websiteRoute`, `seenUsers`, `FOLLOW_USERS_METHOD`, `UPDATE_FOLLOW_METHOD`) in `@solvfast/ui/frappe` — Frappe's
  own Followed by / Seen by for any form; `@solvfast/ui/sayr` railExtras now use them (same output). (B-05, B-10, A-19)
- `@solvfast/ui/sayr`: display-only `SlaStateBadge`, `SlaCountdown` (prefers the server's `at_risk`), `PlaybookChecklist`
  (ticks handed back via `onTick`), `slaRemainingText`; `SlaTargetClock` type exported. (G-06, G-07, R-DS-4)
- `FrappeLinkSearchDialog` — Desk's link selector ("Advanced Search"): search text + the target's standard filters over
  `frappe.desk.search.search_link` (the field's `get_query` options apply), More, pick. Inline en/ar labels, `labels`
  override. Wiring into the Link field dropdown is a form-layer follow-up. (A-01)
- Docs: consumer guides `docs/guides/*.md` (one per major component + "build a new app"), indexed in `docs/CONSUMING.md`.

- **New optional entries** (optional peer dependencies, lazy `import()`, never reached from `@solvfast/ui` or
  `@solvfast/ui/frappe`):
  - `@solvfast/ui/fields/code` — `CodeEditor` (CodeMirror 6, MIT), `codeLanguageOf`, `loadCodeLanguage`: Frappe's Code /
    JSON / HTML Editor / Markdown Editor languages; editor core ≈ 105 KB gzip on first mount + 2–71 KB per language pack.
  - `@solvfast/ui/fields/map` — `GeolocationMap` (Leaflet 1.9.4 BSD-2-Clause + leaflet-draw 1.0.4 MIT, ≈ 57 KB gzip),
    `parseGeolocation`, `serializeGeolocation`, `pointFeature`: Desk's stored GeoJSON (circles as `point_type` +
    `radius`); tile URL + attribution are required host props (nothing hard-coded); leaflet-draw's area readout off
    (it throws under strict-mode bundling); fallback point editing if leaflet-draw cannot load.
  - "Optional" is per entry: an app that imports `./fields/code` must let its bundler resolve all seven language packs
    (install or alias), and `./fields/map` needs both `leaflet` and `leaflet-draw`.
  - `FieldControlProps` (core) — the value-in / value-out contract of pluggable field controls.
  - package.json: the CodeMirror packages, `leaflet` and `leaflet-draw` as optional peerDependencies; exports
    `./fields/code`, `./fields/map`; `docs/guides` shipped. check-boundaries: only `src/fields/code|map/**` may import
    them; the core and ./frappe dist never reach those entries.

- `FrappeLinkSearchDialog`: each opening starts from `initialText` with no filters (a host keeping it mounted).
- `GeolocationMap`: a value that arrives while Leaflet loads is the one drawn.

- `createRefusalDialogs` (COMPAT / Studio parity, additive): `show` option + `setShow()` to use the host's own message host
  instead of `RefusalBridge` (a mounted bridge still wins while mounted); per-call `{ title, rtl }` on `refusalDialog`,
  `notify(e, fallback, opts)` and `refusalMessages(e, opts)` (the page's heading becomes the title when the server gave
  none and it does not repeat the error's text); any HTTP 403 is "Not permitted", with `notPermittedTitle` /
  `notPermittedMessage` options and a fallback body when the server sent no sentence; `refusalTexts(e)`; kinds checked
  duck-typed (any object with a blocking `kind`). Type `RefusalCallOptions`.

## Fixed
- The form sidebar's "Assigned to" showed a ToDo's Text Editor description as raw HTML (`<p>…`); it is plain text now.
  (SHOWCASE #ref-record)
- Docs: family.md names Sayr's `record_page` method (was `record_state`); forms.md §12 no longer lists the menu,
  Connections tab and realtime notice as missing.

## Changed
- `FrappeRecordMenu` "New {0}" names the DocType through the provider's translations (`translate(meta.name)`); without a
  translation the label is unchanged.
- `lifecycleHref` (SayrRecordPage / SayrNewRecordPage): still deprecated; its removal moved from 0.11.0 to **0.12.0** (later: still accepted in 0.12.0-record.1, which removes nothing)
  (no breaking change in 0.11.x; no consumer source uses it).

## Default changes
- None in this fragment.
