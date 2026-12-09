# API compatibility: @solvfast/ui 0.12.0-record.5 (fad97b2)

The comparison runs against three baselines: the published 0.11.0 (`api/0.11.0.json`), the 0.11.0 source (tag `v0.11.0`) and record.4 (`11ae735`).

**Result: nothing was removed or narrowed on the public surface of the 17 record-related components.** There are 0 removed exports, 0 removed props, 0 optional props that became required, 0 new required inputs and 0 narrowed prop types. Every prop type that changed was widened.

Outside those 17 components, one input type was narrowed. It is in `@solvfast/ui/frappe/testing`; see §4.

## 1. Export and prop-name level (`node scripts/api-report.mjs`)

| fad97b2 vs | exports (baseline → fad97b2) | removed exports | kind changes | removed prop names | added exports |
|---|---|---|---|---|---|
| `api/0.11.0.json` (published) | 2165 → 2262 | 0 | 0 | 0 | 97 |
| 11ae735 (record.4, `api-report --root` over a `git archive`) | 2248 → 2262 | 0 | 0 | 0 | 14 |

This confirms the lead's finding of 0 removals, at both the export and the prop-name level, for all 10 package entries.

The tag `v0.11.0` is not byte-identical to `api/0.11.0.json`. The tag also exports `Denied`, `CanResult`, `DeniedControls`, `useCan` and `useDeniedControls`, and has more props on `ListView`, `FrappeProvider`, `FrappeListView`, `FrappeReportView` and `FrappeBulkActions` (the dev.15/16 merge). For names, the published JSON is the baseline. For the type comparison below, the tag is the source.

## 2. Prop-type level, the 17 record-related components

**Method.** A TypeScript checker script was run against fad97b2, `v0.11.0` and `11ae735`. For each component it reads the props parameter and the `<Name>Props` type, plus the 266 exported types those props reference (the closure). For every member it compares the full type string (module paths normalised) and whether the member is optional. It also compares each symbol's own signature string.

The 17 components are `RecordPage`, `RecordRail`, `FrappeRecordPage`, `SayrRecordPage`, `SayrNewRecordPage`, `FrappeFormSidebar`, `FormSidebar`, `FrappeForm`, `FrappeFormView`, `FrappeTimeline`, `FrappeComments`, `FrappeAssignTo`, `FrappePrintPreview`, `FrappeViews`, `FrappeListView`, `AppShell` and `ToggleGroup`.

| check | vs 0.11.0 (`v0.11.0`) | vs record.4 (11ae735) |
|---|---|---|
| removed props / members | 0 | 0 |
| optional → required | 0 | 0 |
| new required input props | 0 | 0 |
| narrowed prop types | 0 | 0 |
| widened prop types | 9: 8 on the 17 components + `RecordMenu.bindShortcuts` (a closure type) | 8: 4 on the 17 components (`FrappeListView.selectColours`, `FrappeViews.selectColours`, `FrappePrintPreview.doc`, `FrappeRecordPage.extraSections`) + 4 closure types (`FrappeKanbanView.selectColours`, `FrappeReportView.selectColours`, `FrappeRecordSectionsOptions.extra`, `RecordMenu.bindShortcuts`) |
| moved, members identical | 3 (`SayrRecordPage.extraCards`, `SayrNewRecordPage.extraCards`, `SayrRecordPage.slaCountdown`) | 0 |
| identical after normalisation | 3 (`FormatContext.roundingMethod`, `MenuDestination.valueOf`, `MenuTarget.valueOf`) | 1 (`FormatContext.roundingMethod`) |

Counts are distinct props: an `X.prop` / `XProps.prop` pair counts once. vs 0.11.0 the 9 widened are `FrappeForm.stateInHeader`, `FrappeFormView.stateInHeader`, `FrappeListView.bulk`, `FrappeListView.menu`, `FrappeViews.bulk`, `FrappePrintPreview.doc`, `SayrRecordPage.pageTabs`, `SayrRecordPage.railExtras`, `RecordMenu.bindShortcuts`. Source: the checker's raw output (15 distinct changed members vs 0.11.0, 9 vs record.4).

Every type change, with each component's `X` / `XProps` pair counted once:

- `FrappeForm.stateInHeader`, `FrappeFormView.stateInHeader`: `boolean` → `boolean | "all"` (widened; vs 0.11.0).
- `FrappeListView.bulk`, `FrappeViews.bulk`: `FrappeBulkOptions` → `false | FrappeBulkOptions` (widened; vs 0.11.0).
- `FrappeListView.menu`: the object gains optional `new`, `reload` and `print` (widened; vs 0.11.0).
- `FrappeListView`, `FrappeViews` (and Kanban / Report) `.selectColours`: `boolean` → `SelectColoursOption` = `boolean | Readonly<Record<string, Readonly<Record<string,string>>>>` (widened; vs record.4).
- `FrappePrintPreview.doc`: `FrappeDoc` → `FrappeDoc | undefined`. The prop became optional because of the new by-name mode (widened; vs both).
- `FrappeRecordPage.extraSections` and `FrappeRecordSectionsOptions.extra`: `after?: string` → `after?: string | readonly string[]` (widened; vs record.4).
- `SayrRecordPage.pageTabs`: `RecordPageTab[]` → `false | RecordPageTab[]`. `SayrRecordPage.railExtras`: `SayrRailExtras` → `false | SayrRailExtras` (widened; vs 0.11.0).
- `SayrRecordPage.extraCards`, `SayrNewRecordPage.extraCards` and `SayrRecordPage.slaCountdown`: the types were moved, not changed. `RecordRailExtraCard` moved from `src/sayr/rail` to `src/frappe/record/lifecycleCards/rail`, and `SlaCountdownOptions` moved into `lifecycleCards/railCards`. Both are still exported from `@solvfast/ui/sayr` with the same members (6 and 4, 0 member diffs).
- `RecordMenu.bindShortcuts`: `boolean` → `boolean | readonly string[]` (widened; vs both).
- `FormatContext.roundingMethod`: the same literal union `"Banker's Rounding (legacy)" | "Banker's Rounding" | "Commercial Rounding"`, now declared in `lib/rounding` (identical).
- `MenuDestination.valueOf` / `MenuTarget.valueOf`: only the union order of the `String` / `Boolean` built-ins differs (identical).

**Signature-level diffs.** These are the components' own function types. Each one only adds destructured props, or renames a local default; none removes anything:

- `AppShell` +`routes`, +`pagePadding`
- `RecordPage` +`state`, +`padding`, +`rail`, +`customizeOpen`/`onCustomizeOpenChange` (record.4 baseline: +`padding`, `rail`, `customizeOpen`, `onCustomizeOpenChange`, `state`)
- `RecordRail` +`order`/`onOrderChange`, +`look` (and vs 0.11.0: +`hidden`/`onHiddenChange`, +`before`, +`ariaLabel`)
- `SayrRecordPage` +`sections`
- `FrappeFormSidebar` +`requireKnownRoles`
- `FrappeTimeline` `canComment` is now a renamed local (`canCommentProp`)
- `FrappePrintPreview` destructuring changed to `props`
- `ToggleGroup` is now typed `ForwardRefExoticComponent<ToggleGroupProps & RefAttributes>`, where `ToggleGroupProps` = `ComponentPropsWithoutRef<Root> & VariantProps`. That is the same type as before; it is now named. Its members show 0 differences.

Three types referenced from these props are not exported. Each was checked by hand:

- `IndicatorTone`: unchanged.
- `SayrTransitionAction`: new in record.5. Against the record.4 inline action type it only adds optional fields.
- `SayrRecordPageSource`: new, behind an optional option.

## 3. Behavioural default changes on these components

These are not type changes; they come from CHANGELOG record.5:

- `FrappeTimeline` without `canComment` and `FrappeEmailComposer` without `canEmail` no longer default to allowed. They derive the right and fail closed.
- `FrappeComments` fails closed: no box, Edit, Delete or Publish unless `read` is known.
- `FrappeFormSidebar` defaults to `requireKnownRoles` = true: unknown rights fail closed. `requireKnownRoles={false}` restores the old behaviour.
- `FrappeFormSidebar` is now an adapter of the rail's section bodies. It keeps its DOM ids and section ids.
- `ToggleGroup type="single"`: the arrow keys now select (radio group).
- `FrappeFormSidebar` `readOnly` now also hides the assignment's Done / Remove; the fail-closed lock wins over the host's `commentsProps` / `attachmentsProps`; "Followed by" / "Seen by" appear where the DocType tracks them.
- The rail footer's wording changed to Desk's wording ("You last edited this · 2h" / "{name} created this · 3d"), modified first.
- History / Activity split: Activity shows e-mails / communications only; the comment box is in History.
- A 403 / not-found answer wins over a cached copy (the page shows only the refusal).
- `FrappePrintDialog`'s preview is `FrappePrintPreview` by name, with no Retry.

## 4. Whole public API outside the 17 (fad97b2 vs 11ae735, for the owner)

**Input-side narrowing.** `FixtureTransport` (`@solvfast/ui/frappe/testing`) gained the required members `realtime: RealtimeHub` and `fileAt(url)`. `withSubmitRules(base: FixtureTransport)` and `withSimulatedSidebar(base)` take it as input. A transport built by hand, not by `createFixtureTransport`, no longer type-checks.

**Required keys added to `Messages`.** These are `rrMoveUp`, `rrMoveDown`, `rrReorderHint`, `rrResetOrder`, `rpMove*` (8), `rpNoActivity`, `rpUserActions`, `rpCreateUnknown`, `rpCreateDenied`, `listNotPermittedView` and `listNotPermittedSelectOnly`. Only code that declares a complete `Messages` object is affected; `ThemeProvider messages` is `Partial`, so it is not.

**Widened.**
- `canDeleteAttachment(perms)`: `DocPermissions` → `RightsInput` (a superset).
- `BackButton.label`: `string` → `ReactNode`.
- `selectColour(…, colours?)` gained an optional parameter.
- `printAllowedForStatus(…, opts?)` gained an optional parameter.
- `useSayrLifecycle` gained the optional args `doc`, `bundle` and `confirm`.

**Output types gained members** (not breaking): `FrappeRecordSections.before` / `.bodies`, `SayrLifecycleController.dialog` / `.prompting`.

**Not checked:** runtime behaviour beyond the tests in `feature-preservation.tsv`, and CSS class removals. The CHANGELOG states that no CSS class was removed; this was not verified here.
