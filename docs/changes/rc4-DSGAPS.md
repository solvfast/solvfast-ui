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

## Changed
- `FrappeRecordMenu` "New {0}" names the DocType through the provider's translations (`translate(meta.name)`); without a
  translation the label is unchanged.
- `lifecycleHref` (SayrRecordPage / SayrNewRecordPage): still deprecated; its removal moved from 0.11.0 to **0.12.0**
  (no breaking change in 0.11.x; no consumer source uses it).

## Default changes
- None in this fragment.
