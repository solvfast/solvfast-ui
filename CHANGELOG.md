# Changelog — @solvfast/ui

Versioning: SemVer 0.x — patch = no API or visual change; minor = additive or intentional visual change;
breaking changes bump the minor while in 0.x and are labelled **BREAKING**. Tags are created only on a clean tree,
with the owner's approval. Releases are published by the owner (GitHub Packages, `@solvfast` org).

## 0.13.0 — AI Copilot layer (2026-12-10)

Minor (additive): no existing prop, export or default changed meaning. Guide: [docs/guides/ai-copilot.md](docs/guides/ai-copilot.md).

### Added
- **`AgentProvider`** and **agent-core** (SRS "AI Copilot Layer" v0.1): a registry outside React state (no re-renders),
  the `context_v1` snapshot (redaction of passwords / api keys / tokens / secrets and `agentSensitive` fields, 120-character
  trimming, rich-text and attachment descriptions, table row counts, a hard 1,000-token cap, diffs after the first
  message), a 20-event log, a tool registry with JSON Schema validation, an audit hook (`onAudit`, params redacted).
- **Built-in UI tools**: `get_page_context`, `get_form_values`, `get_field_info`, `get_table_rows`, `find_page`,
  `get_element_text`, `navigate`, `open_record`, `new_record`, `highlight`, `start_tour`, `toast`, `set_values`, `add_row`,
  `remove_row`, `switch_tab`, `scroll_to`, `set_list_filters`, `select_rows`, `click_action`, `save`, `submit`, `cancel`,
  `delete`. Save / submit / cancel / delete always ask in a confirmation card (delete cannot be turned off).
- **Hooks**: `useAgentContext`, `useAgentAction`, `useAgentElement`, `useAgent`; `<AgentIgnore>`; `getActiveAgent()` /
  `createAgentRegistry()` for non-React hosts (Frappe Desk).
- **Registration by DS components**: `FrappeFormView` / `FrappeForm` (fields, values, required-now, errors, tabs, status,
  focus; `set_values` through the form's own state; save / submit / cancel / delete; props `agentId`, `agentDescription`,
  `agentDelete`), `ListView` / `FrappeListView` (filters, sort, counts, selection; `agentId`, `agentEntity`), `Tabs`
  (`agentId`), `Dialog` / `AlertDialog` / `Sheet` content, `Button agentAction`, `FieldShell agentId`. Every field of a
  Frappe form carries `data-agent-id="<formId>.<fieldname>"`.
- **On-page parts** (lazy-loaded): Sky Blue highlight with its message, step tour (Next / Back / Finish), Flame Orange
  confirmation card, toast; RTL, dark mode, keyboard (Esc), and a polite live region. en + ar messages.
- **AssistantLauncher v2 + bridge v3**: the panel reads the snapshot and runs tools (`agent_snapshot`, `agent_call`,
  `agent_stop`); the panel is told the page, record, theme and language (`context`), and whether it shows; `prompt`,
  `unread`, resizable 360–720 px, full screen on phones, hidden on `assistant.exclude` paths. `AppShell assistantContext`,
  `setAssistantRecord`, `announceShellAssistant`, `useShellAssistant`. `FrappeProvider discoverAssistant` asks the server's
  `sf_assistant` once per page when the boot names no assistant (Frappe's `override_whitelisted_methods` lets any app answer).

### Migration (Sayr, ServeFast, new apps)
1. `npm install @solvfast/ui@0.13.0`.
2. Wrap the app: `<AgentProvider appId="…" navigate={…} siteMap={…}>` around AppShell. Forms, lists, tabs and dialogs need
   no change.
3. Give buttons the assistant may press an `agentAction` id; mark secret fields `Password` (or name them so);
   add `confirm: true` to every `useAgentAction` that changes data.
4. Sayr: the assistant is found through `sf_assistant` (or `boot.assistant`); Sayr's own `engines/assistant.py` can go once
   Sayr is on 0.13.0.

### Not in 0.13.0
- react-hook-form `Form` fields do not register values; Undo of agent actions, `screenshot`, Site Map generation and
  metrics come later (guide §9).

## 0.12.0 — release (2026-12-10)

0.12.0 is 0.12.0-rc.1 (verified `d48eb5c`) plus the final fast fix pass below. Verification is local and simulated:
a real Frappe/Sayr site, real Arabic PDF output and physical devices remain unverified (docs/LIMITATIONS.md).

### Final fast fix pass
- **List scroll is restored on Back (acceptance D5).** AppShell's `<main>` is the scroller and the list remounts, so the
  browser never restored it. AppShell now saves `<main>`'s scroll per history entry (path + query + hash, so each
  filter/sort/page state has its own) and restores it only on a real Back/Forward, once a ListView has finished loading;
  any user input, a later URL change or an 8 s deadline cancels it. Additive opt-out: `AppShell restoreListScroll={false}`.
  ListView writes `data-sf-list` / `data-sf-list-loading` (no style change).
- **A refused Kanban move shows the server's reason.** FrappeKanbanView reads the refusal (`_server_messages` /
  `_error_message`, as the form's refusal dialog does) and shows it as one Desk alert and in the board's live region;
  a network or server error shows the generic "Could not move {title}". Core `KanbanBoard` announces an `onMove`
  rejection's text, with the generic text as the fallback.
- **Saving with a Link to a nonexistent record (acceptance D9).** Save now waits for the form's Link validations still in
  flight (as Desk's save waits for its requests). A typed Link naming no record is cleared before posting, as in Desk, and
  a value typed in the wrong case is saved canonically; the form ends clean. A save the backend refuses still keeps the
  form dirty with the server's message — a failed save is never shown as saved.
- **No leave-guard gap.** The unsaved-changes check commits the field being typed in before it decides, so a navigation
  right after typing (programmatic `navigate`, a link that takes no focus, the record's Back) asks first. Clean pages
  still leave at once, with one dialog at most.
- **StatusBadge brand tint renders.** `bg-primary/12` generated no CSS; now `bg-primary/[0.12]`.
- **No inert AppShell search.** Navbar/AppShell show the built-in search field only when `search.onChange` or
  `search.onSubmit` is given; a node, `{ slot }`, handlers and `false` behave as before. An app that passed no `search`
  (or only a placeholder) no longer gets a box that did nothing. Types unchanged.
- **Map markers no longer 404.** GeolocationMap gives its markers Leaflet 1.9.4's default marker inlined (byte-identical
  images, same 25×41 geometry) instead of `L.Icon.Default`'s image-path detection, which fails once a bundler inlines or
  hashes leaflet.css's image (every marker requested `./marker-icon.png`). Apps with a CSP need `data:` in `img-src`.
- **Lifecycle Actions after closing ⋯ (O-3): not a DS defect.** For the 150 ms close animation Radix's modal menu keeps
  `aria-hidden` on the header row; a role query taken 200 ms after Escape can miss it. Never stuck (docs/final/O3-RCA.md).
- **Dedup (owner-decision groups):** one `htmlText(html, { mode: "block" | "server" | "cell" })` behind the three
  htmlToText copies (exports unchanged, outputs proven identical); `browserLocale()` names the sites that deliberately
  follow the browser locale; glass.css no longer repeats theme.css's `--z-sticky` / `--z-tooltip` (same values). The four
  tokens whose values differ (`--z-base`, `--z-overlay`, `--ease-out`, `--font-mono`) stay as intentional glass overrides.
  Computed values are unchanged in every documented load order; only glass.css loaded WITHOUT theme.css (undocumented;
  no known consumer) loses those two z tokens.
- Showcase: the attach-image fixture is a real image; the Avatar fallback example fails to decode instead of requesting a
  missing file. Showcase smoke and all 199 deep links pass with no resource errors.

## 0.12.0-rc.1 — final consolidation (release candidate of 0.12.0; included in 0.12.0)

### Defects found by the independent Appliance acceptance (present in record.5 too; docs/final/defects-acceptance.tsv)
- **D2 — leaving a dirty record asks first, also through AppShell links and the browser's Back.** AppShell called the app's
  `onNavigate` directly, so its sidebar / bottom-nav / App Switcher / brand / breadcrumb links never reached the leave guards
  (the leave-guard contract names them); `createBrowserNavigationAdapter` followed `popstate` without asking. Now AppShell runs
  every link through `runGuarded`, and the browser adapter holds a Back / Forward while a guard is registered: it keeps
  answering the previous location, steps back, lets the DS Unsaved changes dialog ask (Keep editing / Discard / Save and leave)
  and repeats the step when the user leaves. The record page's guard also reads the form's live `isDirty`, so a field committed
  by the leaving click / Back itself counts. `useUnsavedChangesDialog` gains the optional `isDirty` (additive). Clean pages
  leave at once; `createRouterNavigationAdapter` is unchanged (its router has its own popstate and blocker). A FrappeRecordPage now
  keeps its guard registered while mounted (it asks only with unsaved changes), so `hasLeaveGuards()` is true on a clean record
  page too. Sayr / generic edit sessions register no guard (unchanged). Tests:
  `tests/acceptance-final-leave.test.tsx` (fails on the old code).
- **D3 — ⋯ Duplicate / New keep the copy when the host remounts the record page on its route.** A router keyed by the record
  name (the Appliance app: `<RecordRoute key={doctype:name}>`) mounted a fresh `FrappeForm` on the copy's route, which started
  from the defaults (an empty Customer / Service Invoice / Service Request). The opened copy is now kept per provider client
  under its name (Desk's `locals`) until it is saved. Test: FV.K6k (fails on the old code).
- **A1 — a denied control's reason reaches assistive technology.** `Denied` put the reason only in a `title` on its wrapper;
  it is now also a visually hidden text that the disabled control names with `aria-describedby`. Nothing visible changes.
  Tests: `tests/acceptance-final-defects.test.tsx` (A1, fails on the old code).
- **R1 — a phone record tab bar brings the selected tab into view.** At 360 / 390 px a tab chosen while cut off at the bar's
  end (Activity) stayed half hidden; `RecordTabs` now scrolls only its bar by the hidden part (never the page; a bar that fits
  is untouched). There was no edge fade — the clipped tab read as one. Test: `tests/acceptance-final-defects.test.tsx` (R1).
- Not changed, with evidence in the TSV: D1 Save is sticky on phones only (record.3 design), D4 comment Delete needs
  `can_delete("Comment")` as in Desk, D6 Print on cancelled needs the host's `printSettings` (app wiring), R2 light sheets are
  solid by the glass engine's design, R3 the Edit target is 44 px (scan artifact), D5 list scroll restore is a gap left for
  after 0.12.0 (new capability), D7 / D8 not reproduced (the refusal and "Reminder set at …" are shown), O1 / O2 follow Frappe.

### Fixes found by the Skill evaluation (lead)
- **⋯ Duplicate with a routing host no longer shows an empty form.** `FrappeForm` dropped the copy the menu opened whenever
  the route changed — including the route to that copy's own name, which `menu.onOpened` documents. The copy is now kept
  when the route lands on its name (like a just-saved document). Pre-existing since P35. Test: FV.K6r (fails on the old code).
- **Every shortcut hint in the record ⋯ menu is bound.** New (Ctrl/⌘+B) and Remind Me (Shift+R) showed hints that did
  nothing; they now run like the others (topmost menu, not while typing or in a dialog, only when offered and enabled).
  Test: frappe-form-integration "Shift+R opens Remind Me and Ctrl+B …" (fails on the old code).

### Fix found by the blind Skill evaluation (lead)
- **Your own Save no longer says "The document was modified after you opened it".** With a transport that answers
  inside the click (the 0 ms simulator `createFixtureTransport` in a real browser, or any in-memory or cached client),
  `FrappeForm`'s `setSaved` rendered the saved copy while the view's store was still dirty. The form then compared the save's
  own `modified` with the opened copy's and raised the Reload banner, which stayed. After its save the view now drops a banner whose
  copy is not newer than the save. A copy genuinely newer than the save still warns. Present since 0.10 (record.5 too); not seen
  against a real network transport, where the response always arrives after the click. Root cause:
  rc-artifacts/acceptance-final/BANNER-RCA.md. Tests: RE.dirty.8b (fails on the old code), RE.dirty.8c.

### Fix found by the consumer-compatibility check (lead)
- **FrappeFormSidebar / FormSidebar keep the comment count without the comments part.** A host passing `sections` with
  "stats" and without "comments" (the 0.11 acceptance apps) lost the count in the adapter (record.5's Desk stats row showed it).
  The Comments card now stays at the stats position with only its count (no composer, no list). `formSidebarRailPlan` gains
  `countOnly`; the rail's `slotBodies` accept `false` (card without a body). Tests: `tests/final-sidebar-count.test.tsx`.

### Fix found by the Appliance acceptance (lead)
- **Bulk Submit / Cancel outcome is now visible.** The list's outcome line ("2 succeeded, 0 failed", the server's refused names,
  "queued") is drawn under the rows (`role="status"`), off-screen on a long list (measured: y=1091 on a 900 px viewport), so the
  Appliance app had added its own toast. The Submit / Cancel outcome is now ALSO raised as a Desk alert (`useFrappeMessages().alert`,
  i.e. the host's `onAlert` toast or the built-in alert region), orange when a document was refused, never a plain success.
  The status line stays. Other bulk actions are unchanged. Tests: `tests/final-bulk-alert.test.tsx` (FINAL.bulk.alert.1-3); LV.F9
  now tells the status line from the alert.

### Feature preservation (stream "fp"; tests and evidence only, no src change)
- `docs/final/feature-preservation-final.tsv`: the record.5 inventory (801 rows) plus 4 capabilities added after it, each with a final category (preserved-verified 746, moved-verified 26, previously-incomplete 14, existing-backlog 3, blocked-external 16, existing-unverified 0, missing-or-regressed 0), the named evidence tests and their result. `node scripts/final-fp-check.mjs` re-runs exactly those tests and prints the totals per category (exit 1 when a verified row does not pass).
- New behaviour tests `tests/final-fp-*.test.tsx` for the 32 formerly unverified rows, the moved Sayr rows whose cited test did not assert them (Playbook tick, Pinned Notes), the record.5 simulator-compatibility change and the 0.11.0 runtime exports (none removed).
- Audit of the 45 carried-over preserved-verified rows whose cited test did not name the row's symbol: 12 confirmed as cited, 33 re-pointed or strengthened (`tests/final-fp-audit.test.tsx`, Chromium `tests/final-fp-audit-visual.test.tsx`); none left without evidence. Each changed row's `note` starts with `audit:`.

### Form stream (dedup inventory groups; ledger docs/final/ledger-form.tsv)
- **Not saved badge x3**: one "Not saved" chip, `src/record/NotSavedChip.tsx` (internal). `RecordNotSavedPill` (pill look), `FrappeNotSavedBadge` (badge look: record header, section headings) and FrappeFormView's toolbar Not Saved all draw it; byte-identical to the former copies. `FrappeNotSavedBadge` gains an optional `colour` prop.
- **Status indicator in FrappeFormView**: the standalone form's state chip is the record header's `FrappeStatusIndicator` (StatusBadge pill: rounded-full, dot) instead of its own Badge. Visible only in a standalone FrappeForm / a record frame with `stateInHeader` off; the Appliance-style record frame already drew this chip. `StatusBadge` / `FrappeStatusIndicator` accept `data-*` attributes.
- **Tabs**: FrappeFormView's default (standalone) tab bar is `RecordTabs overflow="content"` (new mode with the former DOM); the record bar was already RecordTabs.
- **RenameDialog two entry points**: one Rename controller, `FrappeRenameDialog` (new export on `/frappe`), with the title-update policy `titleUpdate: "never" | "when-editable"`, also reachable from the ⋯ Rename through the new `FrappeRecordMenu` / FrappeForm `menu` option `rename`. Without `onRenameTitle`, "when-editable" shows an error rather than a fabricated success. The ⋯ Rename (default "never": New Name + Merge → `frappe.rename_doc`) and the form title (`"when-editable"`: title + name + merge → `onRenameTitle`) keep their dialogs and requests.
- **isNewName x5**: the last inline `new-…` checks (FrappeTypeForm, FrappeAttachField) use `isNewName`.
- **Designer wizard rows and inspectors**: `designer-parts` adds `DesignerSwitchRow` and `DesignerField tone="panel"`. WizardToggle (new optional `id`), FieldDesigner's wizard switch, FormBuilder's switch rows, title, description and condition controls, and FieldDesigner's section, tab and field-set rows use them. Markup is unchanged.
- **TypeConfig shells vs FrappeTypeForm**: FrappeTypeForm reuses the TypeConfig shell parts: the new shared `TypeConfigStack` (TypeConfigPage's section stack, 32 px between sections instead of 24) and `TypeAppearanceSection` for its icon field, which adds an "Appearance" heading over the same IconColorPicker. It does not take the `sf-type-config` glass root, which would restyle the host's own designer slot. Props and behaviour are unchanged. The component is not used in the Appliance app; before/after screenshots are in docs/final/evidence/form/typeform-*.

### Core stream (lib / format / theme / shell / i18n dedup)
- Last handed-off sites (lead, 421bb39): about 20 inline `e instanceof Error ? e.message : String(e)` copies (assign, share, communications, form model, link field, bulk actions, print) now call `lib/errorText` `errorText(e, { stringify: true })`, and the rail's lifecycle cards format dates through `intlLocale(language, { numerals: "latn", english: "en" })` like the timeline. Both are byte-identical. `frappe/record/share.ts` reads Checks with `formMenu`'s `on()`. Guards: `tests/final-dedup-guards.test.ts`.
- One avatar-initials function, `src/lib/initials.ts` `initials(name, { max, pick, separator, stripSymbols, fallback })`, replaces eight copies (record/format, RecordRail Seen-by, Timeline, FrappeFormView image, Frappe list assignee cells, ImageGrid `initialsOf`, UserMenu `userInitials`, global-search rows). Each site passes the options that keep its letters (`initialsOf`, `userInitials` and record `initials` stay public and unchanged). Fix on every site: bidi isolates are dropped and letters are taken by code point (an isolate-wrapped or emoji-led name no longer shows an invisible mark / half a surrogate pair). The record dialogs' `UserAvatar` was already one component (src/record/UserAvatar.tsx, record.5).
- One UI-language → `Intl` locale helper, `intlLocale(language, { numerals: "arab" | "latn", english })` (src/lib/intlLocale.ts, exported from the root), replaces the `language === "ar" ? "ar-EG" : …` ternary at 18 sites (stat cards, file sizes, month picker, list counts / footer / group-by counts / dates / print, calendars, report view, timeline). Both numeral systems stay where they were: Arabic-Indic (`ar-EG`, default) for counts and list dates, Latin (`ar-u-nu-latn`) for the timeline's absolute time and the scheduling calendar. No digit changes.
- One table of Frappe's ten number formats, `src/lib/numberFormat.ts` (`NUMBER_FORMAT_SEPARATORS`, `numberPatternInfo(format, { unknownPrecision: "pattern" | "default" })`), replaces the number inputs' `KNOWN` and `formatValue`'s `SEPARATORS`. Characterization table of all ten formats plus eleven unknown patterns: docs/final/evidence/core/number-format-characterization.tsv. Unknown patterns keep their two behaviours (inputs: precision 2; display: Desk's digits after the "."). No output change; `formatNumber(v, null)` now reads the default format instead of throwing.
- One duration splitter and formatter, `src/lib/duration.ts` (`durationParts` / `durationText` with `mode: "editor" | "display"`, `hideDays`, `hideSeconds`, `units`), behind both public pairs: fields `secondsToDuration` / `formatDuration` (mode "editor": clamped at 0, hideSeconds drops the seconds) and frappe/services `secondsToDuration` / `formatDuration` (mode "display", Desk: negative parts, hideSeconds folds into minutes). Every text unchanged (characterization over 35 values × 4 option sets × 2 unit sets).
- One theme choice: with `showThemeToggle="with-auto"` the phone top bar's ⋯ menu now shows the shell's `ThemeChoiceItems` (radio items with a checked dot and `aria-checked`) — the same as the desktop theme menu and the App Switcher — instead of three plain items whose label ended in " ✓". `HeaderOverflowMenu` takes optional `children` (additive). Order and separator rule unchanged. The default `showThemeToggle` (one "Toggle theme" item, the Appliance app) is unchanged. (Visible on phones with "with-auto" only: evidence in docs/final/evidence/core/.)
- Record remainders of record.5's shared helpers: lifecycle colour → tone parses with the one `lib/color.ts` `hexToRgb` (strict guard and its own hue arithmetic kept: every tone unchanged); RecordMenu shortcuts use `lib/typingTarget.ts`; `errorText` moved to `src/lib/errorText.ts` (record/format re-exports it) with `{ stringify: true }` = the old inline `e instanceof Error ? e.message : String(e)`, used by EditableTitle, useAsyncOptions, FieldDesigner, FrappeLinkSearchDialog and the refusal dialog; StatusBadge dots come from `STATUS_DOT_TONE`.
- Found by the verdict review of the 55 non-duplicate groups (docs/final/dedup-verdict-review.tsv), core domain: one positional `{0}` filler `src/lib/positional.ts` (record `fmt`, docstatus `fillArgs`, import-labels `fmt`; missing-argument rule kept per site), `toTimeString(p, false)` reuses `lib/datetime` `toTimeValue`, the global search bar and dialog use `handleListKey`, NotificationPanel and AssistantLauncher share `useEscapeToClose`.
- Evidence: Chromium before (record.5 Showcase) / after (this build), Arabic and English, light and dark — the only visible change is the phone ⋯ theme choice (docs/final/evidence/core/theme-menu-phone-*.png); page text identical on 12 Showcase pages × 2 languages × 2 themes (docs/final/evidence/core/visible-text-diff-before-after.tsv).

### Sidebar (record rail)

- **Visual:** `FormSidebar` and `FrappeFormSidebar` are now thin adapters that render the canonical `RecordRail`, so the Desk sidebar look is gone. The `#/desk-form` aside and `#/frappe-form-sidebar` show the rail's cards, footer, Customize button and skeleton.
  - Every prop is kept.
  - Layout-only props are `@deprecated`, listed in `docs/final/sidebar-adapter-props.md`.
  - Additive props: `storageKey`, `customize` and `surface`.
  - The sidebar's aria-label is the rail's "Visible sections".
  - Parity: `docs/final/sidebar-removal-parity.tsv` covers 68 atoms: 63 pass and 5 never existed in either. The 11 atoms that live outside the rail have functional tests in `tests/final-sidebar-outside-rail.test.tsx`.
- **Visual:** there is now one rail look, crm (Appliance).
  - `railStyle="sayr"` (on `SayrRecordPage` and `SayrNewRecordPage`), `RecordRail look`, `RecordPage rail.look` and `FrappeRecordPage railLook` are still accepted but `@deprecated` and ignored.
  - `sf-sayr-record-glass` gets the record-page glass twins in `styles/glass.css`, and its 0.10 pane rules (`styles/src/sf-sayr-record-page.css`) are KEPT unchanged for consumer compatibility (sear_product puts the class on its own record page; SayrRecordPage legacy `surface="glass"`): those pages look exactly as in record.5.
  - Apps that set that class keep the 0.10 Sayr pane look (header gradient, borderless panes, light-mode solid cards): the pane rules are kept (lead, consumer compatibility).
- **Visual:** `FrappeComments` lists through `FrappeTimeline` with the new additive `kinds={["comment"]}`. A load error is now the canonical `FrappeErrorState` (safe sentence + Retry).
- **Visual:** delivery-status pills in the timeline use `StatusBadge`'s tone map (the D-64 contrast of 4.5:1 or more; tint 10% → 15%) and keep their compact size. The brand pill keeps its tint.
- **Visual:** the heading row of a standalone `FrappeSidebarShare` is the canonical `SidebarSection` (h3 + labelled section, text-xs). The rail card is unchanged.
- **Internal:** `AssignDialog` and `AssignPicker` (including the List View bulk popover) render one `AssignDetailFields`. The markup is unchanged and pinned by DOM snapshots.
- **Internal:** `useRecordPermissions`, the fail-closed record rights, is shared by the rail, the sidebar adapters and the comment right.
- Ledger: `docs/final/ledger-sidebar.tsv`. Evidence: `docs/final/evidence/sidebar/`.

### List (internal dedup; the approved List View is unchanged)

- **One Frappe Check reading** for the list's print helpers and the form menu: `list/print.ts` uses `formMenu.ts`'s
  `on()` (dedup "Checkbox-ish option helper on() x2"). Characterized in `tests/final-list-dedup.test.tsx`.
- **`frappeKeys.listMeta(doctype)` / `frappeKeys.listSettings(doctype)`** (additive): the list's getdoctype bundle and
  List View Settings entries, with the SAME key values as before (`["sf-frappe","list-meta",dt]`,
  `["sf-frappe","list-settings",dt]`); `useFrappeList`, `FrappeListSettingsDialog` and `like.ts` stop building keys by
  hand (dedup "getMeta key builders / ad-hoc query keys").
- **`loadDocTypeBundle` splits a getdoctype answer with `toMetaBundle`** (dedup "getdoctype meta loaded under two cache
  keys"); the list keeps its user_settings, `cached_timestamp` revalidation and the DocType's own `__messages`, so its
  labels and meta-cache payload are unchanged. Seeding the record's meta-bundle entry from a list load is NOT done (it
  would change the frozen Record Page's request count and first paint).
- **The list's YYYY-MM-DD strings are `lib/datetime` `toDateValue`** (calendar model, filter timespans; dedup "Local
  date / datetime string helpers", list half; same output).
- Verified already done in record.5 (no change): the print dialog's preview (FrappePrintPreview by name), the letterhead
  loader, the draft / cancelled print rule, the like toggle, the Image / Report selection wiring, the List View Settings
  query and the browser saved filters (docs/final/ledger-list.tsv).

### Showcase

- **No separate legacy Frappe sidebar entry.** The former `#frappe-form-sidebar` page (the Desk sidebar on its own) and
  its `#p36b-social` part are interactive parts of the Desk-style form (`#desk-form`); the old addresses redirect there
  (doc/compat.json). The canonical rail is the Record Page's (`#ref-record`).
- **One copy of each Showcase helper**: RequestLog (5 → 1), Pane (2 → 1), LiveField (2 → 1), Out (3 → 1), the field-type
  completeness badge map (2 → 1); the bulk and Image-view scenarios share one Demo Invoice site.
- **docs/final/showcase-map.tsv**: every former address (record.5's 191 rows + 8 record.5 addresses) → where it lands,
  whether it is interactive, and the test. `e2e/deeplinks.mjs` now also fails an address that logs a page error or a
  console error.
- **Showcase timeout, root cause fixed.** A fresh `#address` keeps its section in view while the content above loads
  (up to 3.5 s); it used to stop only on wheel / touch / key, so a click inside that window (tick rows, open Actions)
  was followed by a re-scroll to the anchor and an open menu was scrolled away from under the pointer — the smoke's
  dark-ar "mixed records — bulk Delete" 30 s click timeout under load (2 of 3 runs). A pointerdown now ends it too
  (`SHOWCASE.final.pin.1`). No timeout raised for it.
- **Tests: Testing Library's async wait is 5 s** (`tests/setup/async-timeout.ts`). The 1 s default was below what the
  FrappeViews demos measure to first rows under a loaded machine (0.74–1.0 s of CPU, no simulated latency; 29 files
  already set 3–8 s by hand); no assertion changed.

## 0.12.0-record.5 — consolidation: one record page and rail, Frappe sidebar folded into the rail, dedup, Showcase consolidation, record.4 defects (local RC, not published)

### Visual (styles, shell)

- **Tab bars keep the desktop glass on tablet and phone.** Root cause: `sf-mobile.css` §4 (record.3) replaced every
  TabsList's glass on a coarse pointer with a painted muted bar (no backdrop blur, no bevel, no lift shadow, square), and
  §12 (record.4) put a solid card pill under the active phone tab and an edge-fade mask over the whole bar (fading the
  glass's own ends, bevel and shadow). Now one appearance at every size — the canonical TabsList glass (tint, blur,
  bevel, lift, round ends; active tab = primary text, no fill), light / dark, LTR / RTL; responsive rules change only
  size, spacing and scrolling. On a coarse pointer the glass bar is the 44 px touch row (36 px triggers + a square hit
  area over the bar's padding); a fine pointer keeps 36 px. Desktop computed styles unchanged. The phone edge fade is
  gone (the cut-off next tab shows there is more). Record tabs no longer truncate on tablets (< 1024 px: the scroller
  rule; the compact type stays phone-only).
- **AppShell title for a page outside the menu (§7.7).** Root cause: the title was the deepest *visible* menu match and a
  home / base item (`/`, `/crm`) matches every path under it, so a page the user's menu does not list (a billing user on
  /requests) was titled "Home" (the first item), else the brand. Now a mere "under the base" match does not count, and
  the new additive `routes?: NavItem[]` (the app's other known pages, drawn nowhere) names such a page; hidden /
  unpermitted routes still name nothing. Menu pages, records under a list, PageHeader / crumb / `title` unchanged.
- **Page padding: one owner (§7.6).** Gutter tokens `--sf-page-px` / `--sf-page-py` (12 px on phones, 24 px from 768 px,
  the RecordPage frame's values) and AppShell `pagePadding` (additive, default `false`): the shell pads every page once —
  a list, or a loading / error / 403 / empty state rendered as the page — and a RecordPage inside drops its own. Without
  it nothing changes (each page pads itself). The Permissions app demo uses it.
- Tests: Chromium computed-style / geometry tests over the real components and the package CSS as a consumer builds it
  (`tests/helpers/browser-css.ts`; skipped without the pinned Chromium): `visual-r5-tabs`, `visual-r5-page-padding`,
  `visual-r5-record4-guards` (record.4 light-mode shadows and breadcrumbs kept); `shell-title-r5` (jsdom).

### Record stream

- **One record page.** `SayrRecordPage` is now a thin configuration over `FrappeRecordFrame` + `RecordPage`; the Sayr rail cards, footer, `record_page` read and transition controller come from the one section provider (`useFrappeRecordSections`, new `sayrPage` option). `RecordPage` hosts the rail, the Customize dialog and the padding (`rail`, `padding`, `customizeOpen` — additive). Matrix: `docs/record5/record-page-equivalence.tsv`; ledger: `docs/record5/ledger-record.tsv`.
- **Desk sidebar = adapter of the rail.** `FrappeFormSidebar` draws the rail's section bodies (`useFrappeRecordSections().bodies`) in Desk's layout; DOM ids and section ids kept. Behaviour changes: unknown rights fail closed (`requireKnownRoles`, default true); `readOnly` also hides the assignment's Done / Remove; "Followed by" / "Seen by" appear where the DocType tracks them. The rail gained user actions, a clickable comment count (`onCommentsClick`), a busy skeleton while loading, and ONE footer in Desk's wording (modified first, `<time dateTime>`, `now`) — the rail footer's "Created by / Last edited by" lines now read "You last edited this · 2h" / "{name} created this · 3d". The fail-closed lock now wins over the host's `commentsProps` / `attachmentsProps`.
- **Customize sections: order (7.1).** Drag-and-drop plus Move up / Move down beside show / hide, in the ⋯ menu's dialog on every width; the order is kept beside the unchanged hidden list (`<key>:order`). New: `useRecordRailOrder`, `useRecordRailPreferences`, `applyRecordRailOrder`, `moveRecordRailId`, `recordRailOrderStorageName`.
- **History vs Activity (7.2).** History = comments (with the box), changes, filters; Activity = e-mails / communications only. Arabic History reads «السجل».
- **Sayr lifecycle contract (7.3).** One `useSayrLifecycle`: confirmations, required fields (asked with DS fields, saved with `set_value`, then the move), blocked transitions disabled with their reason, failures said and never shown as success. The simulator models conditions, confirmations and required fields.
- **Fail closed.** A new record with unknown rights shows a note instead of a form; known denied create says so. **SECURITY:** `FrappeTimeline` without `canComment` and `FrappeEmailComposer` without `canEmail` no longer default to allowed — they derive the right through `permitted()` (unknown → not allowed). A 403 / not-found answer wins over a cached copy: the page shows only the state (no rail).
- **Submit / Cancel / Amend** executed in tests (desktop and phone, restricted role, non-submittable, unknown rights). The header of a saved amendment shows its own status, not the cancelled original's.
- **Internal deduplication** (inventory rows in the ledger): `FrappeRecordMenu` uses `RecordMenu`'s shortcut binding (`bindShortcuts` accepts an id list) and item confirm; one leave prompt (`UnsavedChangesDialog` and `RecordEditSession` share a core alert dialog — role `alertdialog`, Keep editing / Discard / Save) and one `beforeunload` hook; `FrappeFormView`'s record tab bar is `RecordTabs`; permission checks go through `permitted()` / `actsAsSystemManagerFor`; one `escapeHtml`, `isNewName`, `commaAnd`; `FrappeFormPrint` uses `useLetterheads`; one draft / cancelled print rule (`printAllowedForStatus`, new `administrator` option, used by the list's `checkPrintable`); one print preview (`FrappePrintPreview` gains `doctype` + `name`, `api`, `title`, `retry` — `FrappePrintDialog` uses it).

- **The page follows the document it shows.** After an amendment (or a new record) is saved under another name, the rail, History, Activity and connections bind to that name at once (a comment after Amend + Save lands on `EC-1-1`, not on the cancelled `EC-1`).
- **`RecordPage` `state`** (additive): a page-level state (403, not found, a failed load) replaces the record — only Back, the header and the state; no rail, aside, tabs or actions. `FrappeRecordFrame` (Frappe and Sayr bindings) passes its refusal there.
- **`SayrRecordPage` `sections`** (additive, RP-086): the same standard opt-out as `FrappeRecordPage` (`{ id: false }`, `exclude`, `order`, `extra`) over the Sayr defaults; `railExtras` / `extraCards` kept.
- **One alert per save.** Save / Submit / Cancel showed two "Saved" / "Submitted" / "Cancelled" alerts (the server's own `_server_messages` alert, save.py:47 / :60, and the form's). The form's alert is now only the fallback when the response brought none (`useFrappeMessages().alertCount`, additive).
- **Retry after a failed read.** A record page whose first read failed for a reason retrying can help (network, 5xx, rate limit, unavailable) shows the page error state with Retry (the same refetch); a 403 / not-found offers none, as before. The rail shows ONE line with ONE Retry when its docinfo re-read or its `record_page` read fails (FrappeRecordPage and SayrRecordPage; a refusal or an unknown Sayr DocType still shows nothing). `FrappePrintPreview` keeps Retry by default; the list print dialog passes `retry={false}` (it never had one).
- **Simulator compatibility.** `FixtureTransport.realtime` and `fileAt` are optional again (a hand-written FixtureTransport keeps compiling); `createFixtureTransport` returns `SimulatedFixtureTransport` (both present), and `withSubmitRules` / `withSimulatedSidebar` keep their input's type and copy them only when present.
- **SECURITY: `FrappeComments` fails closed.** It uses `FrappeTimeline`'s comment rule (one `useCommentRight`): no comment box, Edit, Delete or Publish unless `read` is known (roles known too); an explicit `readOnly` still wins.
- **New family record, nothing creatable.** `SayrNewRecordPage` / `FrappeNewFamilyRecord` with no creatable type (rights unknown, or `create` refused on every type) show the DS create-blocked note (`data-record-create-blocked="unknown" | "denied"`, the same component and messages as `FrappeRecordPage`) instead of an empty type picker; no Create, no "Not Saved", no type rail.
- **Deduplication, second pass** (ledger rows): one `UserAvatar`; one Workflow parser (the client's `workflowFromMeta` keeps every former key); date / time strings from `lib/datetime` (`toFrappeTime`, `toFrappeDatetime` added); one `MissingFieldsDialog`; one See on Website rule and link; one Frappe "Not Saved" chip and one status rule / words for `FrappeFormView`'s header (Enabled / Disabled now use the package's words); one record-title rule (`frappeDocTitle`); the sidebar leaves' load errors never print a raw server failure (`safeErrorText`); the record toolbar's phone Back is `BackButton` (gains optional `icon`; a non-string `label` is screen-reader text); one upload / Library path for the sidebar and the Attach field (each keeps its folder); one @mention picker for both comment editors; the field designers share their section / toggle / field / panel parts; one assignment priority select. Left for the owner (exact deltas in the ledger): Timeline status pill colours, Share heading row, the ⋯ Rename showing the title, the list's assign picker opening the dialog, one field inspector, the Frappe chips moving to `StatusBadge`.

### List stream
- **Bulk PDF works on the simulator (§7.4).** The problem was in the simulator, not in `FrappePrintDialog`. `download_multi_pdf` (sync) and `download_multi_pdf_async` (background) now answer with a real, spec-valid PDF built in JS. Each printable document gets one page with a "SIMULATED" banner, the format, letterhead and page size, and the printable field labels. Document values are not reproduced (same rule as the simulated preview), and documents the server would refuse are still left out. The sync call returns `<DocType>.pdf`. The background call records a private File, then publishes `task_complete:<task_id>` with `{ file_url }` (`File.unique_url`, or an object URL in a browser) through the new `transport.realtime`. To wire it, pass `FrappeProvider realtime={transport.realtime}` and `createFrappeClient({ transport, files: transport.files })`. `transport.fileAt(url)` returns the stored file.
- **Status Links are drawn as coloured pills (§7.5).** These Link fields get the same semantic pill as Select fields: a Link named `status` or `priority`, a Link to a DocType whose name ends in "Status", or a field the app mapped. The colour comes from the stored value (DocType State, else guess_colour). The label is the backend's (the linked record's title when titles are shown). Other Links (Customer, User, …) are never coloured. `selectColours` also accepts a map `{ fieldname: { value: colour } }`; `true` and `false` behave as before. The rule is one function, `semanticPill`, used by the list, report and kanban views.
- **Select-only users see "Not permitted".** When rights are known and the user can select but not read (Frappe returns only record names), `FrappeListView` and `FrappeViews` show Desk's "Not permitted to view {doctype}" EmptyState in English and Arabic. Unknown rights behave as before.
- **The simulated bulk PDF prints the documents' values** (follow-up). Each page now shows the document's title and name, then `Label: value` for each printable field in field order, with child tables as one line per row (first columns). `print_hide`, hidden fields and permlevels the user can't read are left out, and long documents continue on extra pages. The "SIMULATED PDF" banner stays on every page. **Limitation:** no font is embedded, so the base-14 Helvetica font prints Latin-1 only. Arabic text is replaced by "[Arabic text: preview only]" and other non-Latin text by "[non-Latin text: preview only]"; the simulated HTML preview still shows them. Wiring is documented in the `createFixtureTransport` JSDoc: `createFrappeClient({ transport, files: transport.files })` and `<FrappeProvider realtime={transport.realtime}>`.
- Internal deduplication, no behaviour change: the letterhead loader is now a single `useLetterheads` hook in `print.ts`, used by FrappePrintDialog; list rows' Like goes through the `like.ts` helpers. `withSubmitRules` and `withSimulatedSidebar` now pass `realtime` and `fileAt` through.
- Internal deduplication, second pass (no visible List View change; characterization tests in `tests/list-record5-dedup.test.tsx`): the List View Settings query is one `useListViewSettings` hook (list, Report, Image); the Report and Image views share `useFrappeViewSelection`; list/count query keys are built with `frappeKeys.list` / `frappeKeys.count` (same values); the Frappe saved-filters store's browser copy is the core local store (`createLocalSavedFilters`, same key, ids and duplicate error); `pluralText` is gone — `useLocale().tn(key, n, shown?)` gains an optional `shown` (additive) for a formatted `{n}`.
- FrappePrintDialog's preview is now `FrappePrintPreview` (by DocType + name, the dialog's own client, no Retry — the record stream added those modes); the request and the frame are unchanged (characterization in `tests/list-record5-dedup.test.tsx`).
- Tests: bulk Submit / Cancel execution in the list (drafts, cancel, mixed selection, if_owner refusal, non-submittable DocType, unknown rights). The permissions-matrix now follows the record.3 rule that assignment needs read (Frappe `list_view.js:2095-2101`, `assign_to.py:67-68`).

### Deduplication (dedup stream; inventory `docs/record5/dedup-inventory.tsv`, ledger `docs/record5/ledger-dedup.tsv`)
- One rule for where a navigation group goes (`shell/nav.ts` `navItemHref`): Sidebar and MobileNav. Fix: on a phone a group whose only link is on a grandchild now navigates (it did nothing).
- One hex colour parser (`lib/color.ts`) for the brand tokens and the workspace background. Fix: `hexToHsl("#fff")` reads white (3-digit colours were misread).
- One "server messages, else the error's own text" rule in frappe/feedback (`describeError`, refusal texts) and one Error→text helper (`record/format` `errorText`); the message dots use the status-dot tone classes.
- `htmlToText` (/frappe, ServerHtml) decodes an entity once: `&amp;lt;` reads `&lt;` (it read `<`).
- One "is the user typing" check (`lib/typingTarget.ts`) for the global-search shortcut; it now also skips nodes inside a rich-text editor.
- ThemeProvider's "auto" theme uses the shared media-query store (one `matchMedia` listener per query) instead of its own listener.
- **Value change (own commit, can be dropped):** one rounding, Frappe's `_round` (`lib/rounding.ts`), behind both `roundNumber` exports. With the default legacy method above precision 0 an exact half now rounds up as on the server (2.345 → 2.35); `NumberInput` stored 2.34 while the read view showed 2.35.
- Simulator: without Global Search Settings, `global_search.search` groups in the app's declared DocType order again (record.3's built-in ToDo meta came first; P36B.search.10/.11). `tests/import-ui` waits for the realtime unsubscribe (passive-effect cleanup) instead of reading it in the same tick.
- `ToggleGroup type="single"` is a proper radio group: the arrow keys move AND select (wrapping, skipping disabled items, Home / End, Left = next in RTL) and the checked radio is the tab stop; roles / aria-checked as before, no class change. The Showcase's ProfileSwitch and viewport radios now use it instead of their own radios (NAV.kit.1 compares the accessible contract instead of the bytes).
- No export, prop, import path or CSS class removed.

### Showcase (stream "showcase")
- One entry per experience: the Record Page (`#ref-record`) is the only record-page demonstration — a configuration switcher of the
  same experience on the public APIs (RecordPage / FrappeRecordPage / SayrRecordPage + `@solvfast/ui/frappe/testing`): Binding,
  the 8 profiles, Rights known / unknown / **denied** (a real 403 from the simulator), **Lifecycle on / off**, SLA clock and
  **Playbook** availability, **submittable vs not**, Desktop / Tablet / Phone, ar / en, light / dark. The configuration is one
  stored object (`sfui-showcase-record-config`), so deep links and the Tablet / Phone frames open the same one. A panel says which
  component to use and which capabilities are available (and why not) for the configuration.
- Merged into it: the Sayr record page (`#ref-sayr`), the Sayr new record (`#ref-sayr-create`) and the generic parts page
  (`#record-page-crm`, whose quick-action menus, info tiles, interactions, articles and plain surface are now in the Generic
  binding). The Sayr SLA / playbook pieces are `#sayr-parts`; the hand-composed record parts `#record-parts`.
- List View and Form View: their former link-only scenario pages (12) are "Scenarios on other data" inside `#ref-list` /
  `#ref-form` (one mounted at a time, under the old id). The Core ListView (3 entries) and the assignment docs (3 entries) are one
  entry each. The link-only groups Advanced · List View / Form View / Record Page are gone; the Frappe field types are listed.
- Every 11ae735 address keeps working: `showcase/src/doc/compat.json` (old address → page, anchor, preset), used by App.tsx, the
  viewport switcher, `e2e/deeplinks.mjs` (new `redirect` kind and a TSV coverage mode) and the tests. Map: `docs/record5/showcase-map.tsv`.
- Overview: "Which component for which experience". Permissions Playground: the Sayr part no longer adds its own padding around
  SayrRecordPage (which pads itself).
- A scenario or merged part keeps its old `<id>-content` root, and the chosen scenario is kept per tab (sessionStorage). The
  unrouted page modules (RefSayrPage, RefSayrCreatePage, RecordPageDemoPage) are deleted. The coverage map still links merged
  addresses. `e2e/showcase-smoke.mjs`, `responsive-matrix.mjs`, `final-perm-responsive.mjs`, `responsive-audit.mjs` and
  `record-foundation-shots.mjs` are re-pointed at the canonical pages.
- Dedup inventory (showcase groups): the generic LifecycleRail / LifecycleActions / ActionBar demo moved from the Frappe
  Workflow page to `#record-p35`; Share, likes & comments (`#p36b-social`) is a part of `#frappe-form-sidebar` (one sidebar
  entry; the old address opens the part); the saved-document-by-scenario form moved from the Frappe forms scenario to
  `#frappe-permissions` (`#frappe-permissions-form`); the responsive list's Back is the DS `BackButton`. Kept, with reasons in
  the ledger: the two forced-save helpers (different layers), the radiogroup switchers (the DS ToggleGroup has no radiogroup /
  select-on-arrow) and the per-page demo scaffolding.

## 0.12.0-record.4 — standard tabs, lifecycle Actions, fail-closed unknown rights, page spacing, list print scope (local RC, not published)

### Record behaviour (FrappeRecordPage / SayrRecordPage / RecordRail)

- **Lifecycle Actions in the toolbar.** A record with a Sayr lifecycle (SayrRecordPage, and FrappeRecordPage with the
  declared `sayr` capability) shows the DS `LifecycleActions` menu in the record toolbar whenever `record_page` lists
  transitions for the user. One controller (`useSayrLifecycle`, exported from `@solvfast/ui/sayr`) feeds the rail's
  Lifecycle card and the toolbar from the same answer and runs the same `execute_transition`; a move from either reloads
  the record and `record_page` once, so both follow. The form's mandatory check runs before a move; unsaved edits block
  it ("Save your changes first"; on phones the blocked menu steps aside so Back · Details · Save · ⋯ fit); a refusal
  opens the refusal dialog. A workflow state's edit lock does not hide transitions (Sayr's list decides, as its server
  does). With a Sayr lifecycle the Frappe Workflow's own Actions are not drawn (one Actions button; they also wait while
  `record_page` loads).
  Regression check: `git log -S` over 130a124..HEAD finds no removal — the Sayr transitions were only ever in the rail
  card in that range; this adds the toolbar entry.
- `FrappeForm` (additive): `workflowActions` (default true; `false` leaves the Frappe Workflow's Actions out) and
  `requireKnownRoles` (default false for FrappeForm).
- **Default change — unknown rights fail closed.** FrappeRecordPage and SayrRecordPage count the rights as known only
  once the session's roles are (`useCan(doctype).known`), even when getdoc sent `docinfo.permissions`: until then the
  page reads and offers no section Edit, Save / Submit, ⋯ write, assign / attach / tag / share / follow / like / comment
  / tick / transition. `requireKnownRoles={false}` restores record.3. New `failClosedPermissions(perms)` (hooks).
- Comments: the History / Activity comment box follows the rights as before (add needs read); comment Edit / Delete
  follow Frappe (edit: the author; delete: author or System Manager with delete on Comment) and are not offered while
  rights are unknown or refused (`FrappeTimeline commentActions`, additive). Assignment still needs read (record.3).
- Playbook: ticks follow the record's write right on top of the server's `can_tick` — known refused: disabled with the
  reason; unknown: no boxes (`PlaybookChecklist canTick` / `tickDeniedReason`, `PlaybookBody canTick`, additive).
- **Default change — standard tabs.** The record page has About · History · Activity by default (Activity: the
  conversation — comments and e-mails — of the same `FrappeTimeline`, `activity="communications"`, with the same
  rights-gated box). The DocType's tabs and Connections stay merged in the one bar (record.3). `activityTab={false}`
  removes Activity; `activityProps` configures it. SayrRecordPage now shows the standard tabs too (before: no tab bar
  without `pageTabs`); `pageTabs={false}` restores that.
- **Default change — Customize sections in the ⋯ menu.** The standalone button above the rail cards is gone by default;
  the record ⋯ menu (every width) has "Customize sections", opening the same checklist (`RecordRailCustomizeDialog`, new;
  `RecordRailCustomizeList`, new) over the same storage (`sf-record-rail:<doctype>`). `customizeButton` (FrappeRecordPage,
  SayrRecordPage) brings the button back (it also stays when `menu={false}` or the app's own menu node leaves no room
  for the entry); `customize={false}` offers neither. Core `RecordRail` keeps its default.
- SLA levels: a level outside Service / Customer / Corporate shows the server's `level_label` / `level_title` (through
  the site's translations), else the package's words, else the key humanised — never a message key (`slaLevelLabel`).
- Simulator (`@solvfast/ui/frappe/testing`, `sayrHandlers`): `record_page` lists no action and `can_tick` is false
  without write on the record (with `options.permissions`); `sla.levelLabel` defines a custom level's label. Submit /
  Cancel / Amend for any submittable DocType were already simulated (docstatus rules, submit / cancel rights) and are
  now pinned by a test; no docstatus change in the simulator.
- Unchanged and re-checked: Undo / Redo covers field edits only — no rail operation has a reversal wired to an undo API,
  so none is offered; the ⋯ Print flow (format, preview, settings).

### List layer

- **Bulk Submit / Cancel** — verified against Desk (`list_view.js:2108-2120`) and unchanged in rule: offered whenever the
  DocType is submittable, the user has the right, there is no active Frappe Workflow and the selection holds an eligible
  document. A list without them (the reported demo; cause inferred, the app was not available) has a non-submittable
  (simulated) meta or a role without the right. New tests prove the
  menu rule and the simulator's draft → submitted → cancelled moves with permission refusals.
- **⋯ menu** — Remind / Undo / Redo confirmed record-only (never in a DS list menu; Desk has them only on the form
  toolbar). No list entry was dropped.
- **Default change:** Select cells (and `status` / `priority` Data fields) use Desk's semantic pill colour
  (`guess_colour`; a DocType State row for `status`) in the List, Report and Kanban card fields, one line with the colour
  kept. Before: one neutral badge. Old look: `selectColours={false}` on `FrappeViews` / `FrappeListView` /
  `FrappeReportView` / `FrappeKanbanView`, `useFrappeViewList({ selectColours: false })`. A curated Select column with
  `ColumnDef.status` now keeps its colouring, with the translated value (it was
  replaced by the neutral badge).
- **⋯ Print scope:** `ListPrintDialog` offers Current page / Selected records / All matching records; the last two are
  read through the backend with the list's fields, filters and sort (`reportview.get`), capped at 500
  (`LIST_PRINT_CAP`) and the cap is stated in the dialog and on the printout. Additive: `ListPrintDialog scope`,
  `ListPrintSource`, `ListPrintScope`, `LIST_PRINT_CAP`; `SelectCell`, `selectColour` (frappe list cells).


### Visual layer (record.4-visual)

- **Default change, record page spacing:** `SayrRecordPage` keeps the record frame's own page padding inside AppShell
  (12 px on phones, 16 px, 24 px from 768 px; at most 1600 px, centred), so the toolbar, header card, tabs, sections and
  rail sit on one grid clear of the app sidebar and the viewport edge (1440: content at x 280 with a 256 px sidebar,
  rail gap 20, as the CRM and FrappeRecordPage already did). New `pagePadding?: boolean` (default `true`;
  `railStyle="sayr"` defaults to `false`); `pagePadding={false}` keeps the record.3 flush frame for a host that pads.
  AppShell's `<main>` still does not pad (the page owns its padding: no double padding).
- Phone record tabs (every tab bar in a record page): compact (13 px text, 14 px icons, 12 px side padding), one row
  that scrolls inside itself (content-width tabs share spare width, never truncated or wrapped, no visible scrollbar,
  a scroll-driven fade at the edge with more tabs), a light raised pill for the active tab; 44 px touch boxes kept.
- Phone density: section bodies, rail cards (page and Details sheet), read rows (28 px icon tile) and the gaps between
  page blocks use the `--sf-m-*` tokens; the lifecycle card's next-step rows are 44 px on touch (their hit areas
  overlapped); a section header's Cancel / Save while editing and the header image menu's "Change" keep their compact
  visual size on touch with a 44 px ::after hit area; the phone top bar pads 12 px (as documented).
- The phone Details trigger shows a details-panel icon (`PanelRightOpen`, `PanelLeftOpen` in RTL) instead of
  `PanelBottomOpen`.
- Light mode: quieter shadows — the glass engine's dark-reflex scale (`--glass-reflex-dark`) is 0.5 in light, so
  bevels, lifts and card casts are half as dark. Dark mode unchanged.
- Breadcrumbs: the AppShell trail no longer has a 50 % cap (of a content-sized row) and items no longer a 16 rem cap; the
  trail and the title truncate only when they don't fit (the trail first).
- Showcase: the record demos let the phone toolbar stick while the page scrolls (`Example sticky`) and no longer pad
  around the record frame.

### Record: assignment and Remind Me under unknown rights (post-merge fix)

- `FrappeAssignTo readOnly` (new, additive): the list only — no Add, no Done, no Remove (E10). FrappeRecordPage sets it
  while the rights are unknown (`requireKnownRoles`) or with `sections.readOnly`; SayrRecordPage while the rights are
  unknown. Known rights keep Frappe's rules (assign needs read; Done / Remove on your own assignment, Remove also with
  write).
- The record ⋯ leaves out Remind Me while the rights are unknown (`FrappeRecordMenu rightsUnknown`, new; FrappeForm sets
  it with `requireKnownRoles`): Frappe allows it with read, which is not known either.

## 0.12.0-record.3 — complete experience by default (local RC, not published)

### Record layer (FrappeRecordPage / SayrRecordPage / RecordRail)

- **Default change (C):** `SayrRecordPage` reads first with per-section Edit, like `FrappeRecordPage`
  (`viewFirst` defaults to `true`). `viewFirst={false}` keeps every field editable (the record.2 default).
- Read cards (I): numbers and currency sit start-aligned under their label (tabular figures kept); Desk forms keep
  end-aligned numbers. `FrappeField readAlign="start"` (new, additive) is what the read rows pass.
- Read cards (F): a Select's value reads through the translation (`__()`), as its dropdown does; stored values unchanged.
- Record IDs (G): `#name` in `RecordHeaderCard` and `RecordRailRow`'s `recordId` are isolated left-to-right
  (`<bdi dir="ltr">`, `data-record-id` / `data-record-rail-id`), so RTL shows `#CON-0016`.
- **Default change (B), page-level Save:** in a record frame (FrappeRecordPage / SayrRecordPage) the toolbar shows one
  Save (`data-page-save`) while any section is open or the record is not saved — the same save as a section's Save
  (FrappeForm's one pipeline; Ctrl/⌘+S unchanged); the open section keeps Cancel only. `toolbarSave={false}`
  (FrappeForm / FrappeFormView, new) keeps the section's own Save (record.2). On phones the record toolbar row is sticky
  (`data-record-toolbar-sticky`; offset, z-index and surface come from the CSS), so Save stays reachable in a long section.
- **Default change (J), one tab bar:** FrappeRecordPage merges the DocType's own tabs (Tab Breaks) and the form's extra
  tabs (Connections) into the page tab bar — About (the form's first tab) · the other DocType tabs · Connections · History ·
  the app's tabs (`data-tabs-layout="merged"`); no second bar. `tabsLayout="nested"` (new) keeps record.2's page bar with
  the form's own bar under About. New additive FrappeFormView callbacks: `onExtraTabsChange`, `onActiveTabChange`
  (the form's own tab switches — a field's error, ⋯ Links — reach a host that controls `activeTab`).
- **Default change (D), unsaved-changes dialog:** leaving a dirty record — the toolbar's Back, and any navigation through
  the NavigationAdapter (`useNavigation()`, `useBackAction()`, the shell) — asks with the DS `UnsavedChangesDialog`
  (Keep editing / Discard / Save and leave; Save and leave is the form's own `frm.save()` and leaves only on success)
  instead of nothing / the native confirm. The native prompt stays only for reload / tab close (`beforeunload`).
  `leaveGuard={false}` (FrappeRecordPage, new) turns it off. New: `useUnsavedChangesDialog` (async API next to the
  synchronous `useUnsavedChangesBlocker`, which a router's `useBlocker` still uses), `UnsavedChangesDialog canSave`,
  and the leave-guard registry `addLeaveGuard` / `runGuarded` / `hasLeaveGuards` (`@solvfast/ui` navigation). Not
  covered: the browser's own Back / Forward buttons (popstate) — an app's router blocker covers those.
- **(L) one Back on phones:** decision — the record toolbar's Back is kept (it guards unsaved edits and knows the list);
  the shell yields. `RecordPage` claims `ShellOwnBackContext` (new: `useShellOwnBack` / `useShellOwnBackHost`) while it
  has a Back and marks its root `data-record-back`; the shell side (AppShell hiding its phone Back while claimed) is the
  shell's.
- **Default change (A), complete rail:** `FrappeRecordPage` offers every built-in section by default
  (`DEFAULT_FRAPPE_RECORD_SECTIONS` = all: Lifecycle, Assignment, **Tasks** (new), Comments, Attachments, Tags, Shared With,
  Followed By, Seen By, Likes; each still needs its DocType feature / readable data). Opt out per section with
  `sections={{ likes: false }}` (new boolean keys) or `exclude`; `LEGACY_FRAPPE_RECORD_SECTIONS` is the record.2 set.
  `SayrRecordPage`: `railExtras` defaults to `DEFAULT_SAYR_RAIL_EXTRAS` (tags, share, followers, seenBy, likes,
  headerImage; See on Website stays opt-in) — `railExtras={false}` is record.2; SLA / Playbook cards are absent where Sayr
  deployed none instead of placeholder cards (`railPlaceholders` keeps them); `slaCountdown` defaults on (the timers
  tick; `slaCountdown={false}` = record.2).
- Tasks (new `FrappeRecordTasks`, `useRecordTasks`): the record's ToDos with Add (a ToDo with no allocated user — a
  task, not an assignment) and Done / Reopen, with the record's `write` right (fail closed); used by both bindings.
- Simulator: `sayrHandlers(config)` (`@solvfast/ui/frappe/testing`) — a doctype-agnostic SIMULATED Sayr engine
  (record_page, execute_transition, open_checklist, tick_step, type_preview) from a per-DocType config (lifecycle states /
  transitions / playbooks, SLA policy with a computed clock). The simulator now ships a ToDo meta; `_assign` counts only
  ToDos with an allocated user. The Showcase Sayr site runs on it.
- (E, FV-145) FrappeRecordPage's header has the image's Change / Remove (`FrappeHeaderImageMenu`, moved from
  sayr/railExtras where `HeaderImageMenu` stays as an alias): `image_field` + `write` known, disabled while dirty, saved
  through the existing attach / upload flow, then the record is read again. `headerImage={false}` (new) leaves it out.
- (A) **`sayr` capability:** `FrappeCapabilities` (`createFrappeClient({ capabilities })`, `FrappeProvider capabilities`,
  `useFrappeCapabilities`; `{ sayr: true | { recordPageMethod } }`). Declared, never probed. With it FrappeRecordPage adds
  Sayr's Lifecycle (it supersedes a Frappe Workflow's card), SLA and Playbook cards by default for a DocType Sayr's
  `record_page` knows — the same card bodies as SayrRecordPage (moved to `sayr/railCards`, unchanged). Opt out:
  `sections={{ sla: false, playbook: false }}`. No capability → no request, no card; an error or an unknown DocType → no
  card, no message. The simulator advertises it when its handlers answer `record_page` (e.g. `sayrHandlers(...)`).
- (H) Undo / Redo stays field edits only: rail actions are saved on the server at once and are not on the undo stack
  (documented in docs/components/record.md §11; no fake undo). (K) ⋯ Print opens the DS print flow (pinned by a test on
  the simulator).

### Mobile density, shell and sheet (visual / shell layer)
- **Compact phone density standard** (`--sf-m-*` tokens in `styles/src/sf-components.css`; rules in the new
  `styles/src/sf-mobile.css`, appended last to `glass.css`). Phones (< 768 px) and coarse pointers only; a fine-pointer
  desktop is pixel-identical (1440 record page and app shell: 0 changed pixels). The visible control is compact and the
  44 × 44 touch target is an invisible `::after` hit area (the P0 `sf-icon-button` mechanism, extended to compact text
  controls): section **Edit** and the generic cards' Edit, **Customize sections** and the header quick actions 28 px
  (text-xs); the record toolbar's text buttons (Save / Submit / Actions) 36 px; tab bars (About / History, form tabs,
  every `TabsList`) a 36 px visible bar with 44 px tab hit areas; the record header's icon / avatar tile 44 px (68 / 56),
  title 18 px, card header strips and header padding tighter; glass buttons a lighter bevel and lift; focus a thin
  outline with an offset (no ring glow; no ring on a sheet's × focused after a tap); the sheet / dialog × 32 px visible.
  Mechanism: the 0.11 coarse-pointer min-size rule now reads `min-height: var(--sf-touch-min-h, 2.75rem)` /
  `min-width: var(--sf-touch-min-w, 2.75rem)`; a compact control sets them to 0 on itself.
- **Sticky phone record toolbar**: `[data-record-toolbar-sticky]` (and `[data-sf-header="record-toolbar"]`) is sticky on
  phones with a translucent page-colour band and a hairline bottom edge, z 30 (under the top bar, the bottom nav and the Details sheet). Offset
  `--sf-record-toolbar-top` (default 0: inside AppShell `<main>` already pads under the bar).
- **AppShell**: sets `--sf-app-top` and `--sf-shell-header-h` (top bar height) and `--sf-app-bottom` (phone bottom nav + safe-area inset) on its root
  (`data-sf-app-shell`); `<main>`'s phone end padding now includes the safe-area inset (was `pb-16`, which the nav
  covered on notched phones).
- **One Back on phones**: while a record page draws its own Back (`[data-record-page][data-record-back]`, or a Back in
  its toolbar), the shell's top-bar Back is hidden (CSS `:has`, no merge-order dependency on `ShellOwnBackContext`); a
  record without `back` keeps the shell's.
- **Toolbar row fits 360 px**: Back · Details · Actions · Save · ⋯ fit without sideways scrolling in en and ar
  (toolbar text buttons 8 px inline padding, 4 px label-icon gap, 2 px gaps between controls; checked with the record
  branch's page Save merged in).
- **Top bar slot**: the phone Navbar wraps app `actions` in `[data-sf-header-slot]` (32 px compact, 44 px hit area);
  new export **`HeaderIconButton`** (ghost 32 px icon button with the icon-button hook) for app top-bar controls. The
  user avatar button is an `sf-icon-button` (32 visible, 44 hit area; its `ms-1` applies from `md`).
- **Phone Details sheet glass**: the rail cards inside `RecordAsideSheet` now use the same record-page glass as the
  desktop rail (identical computed background, blur, rim, shadow, radius, padding in light and dark): `extract-css.mjs`
  gives every `.sf-record-page …` rule a twin scoped `.sf-theme:has(.sf-record-page) [data-record-aside-sheet] …`
  (`surface="plain"` pages unaffected). The sheet is a little more opaque in dark (pane tint 22 %).
- **List**: beside the search box the phone **Filters** button is a 32 px `sf-icon-button` (44 px hit area), the active
  count a corner badge; without a search box it keeps its label and 44 px height.
- **Type configuration / form builder on touch**: drag handles keep 6 px more room (their 44 px area overlapped the
  field preview's check box) and the "Add section here" strip is 44 px tall (its button covered the section header's
  column buttons). `touch-sweep` type-config at 390 / 768, en / ar: 0 failures (was 18 per run).
- **Fix — AppSwitcher**: a plain click on an app row navigates again (`onNavigate`); Radix skipped the item's `onSelect`
  because the link's `onClick` had already prevented the default. Modified / middle clicks stay the browser's.


### List (default changes — read these before upgrading)

- **⋯ menu: the complete standard menu by default.** `FrappeListView` adds **New {DocType}** (the list's create path;
  create right; nothing without a create path), **Reload** and **Print** (the list printout) to Import / Export / the
  setup entries. Opt out per entry: `menu={{ new: false, reload: false, print: false }}`. A read-only user now sees the
  ⋯ menu with Reload.
- **List Print** goes through the DS print flow: the new Core `ListPrintDialog` (`PrintDocumentsDialog` + a
  `PrintPreviewFrame` preview of the exact document, then `printHtmlDocument` — the browser's dialog only as the last
  step). Gated by the level-0 `print` right (known-refused: disabled with the reason). It prints the rows loaded in the
  list (server mode: the current page) with the visible columns.
- **Bulk Print shows a preview**: `FrappePrintDialog` (still Desk's dialog and the server's PDF) now previews the first
  selected document in the chosen print format and letter head (`frappe.www.printview.get_html_and_style`, sandboxed
  frame). `preview={false}` restores the dialog without it.
- **Bulk: Desk's Actions are always on.** An app's `bulkActions` / `renderBulkActions` / `renderActionsMenu` are added
  next to them instead of replacing them (reverses the 0.11.0-dev.18 / 2026-12-06 rule). `bulk={false}` restores "only
  the app's"; `bulk={{ exclude }}` drops single actions. `FrappeViews` now passes Desk's Actions to the Report and Image
  views by default as well (`bulk={false}` turns them off everywhere).
- **Bulk Assign To / Clear Assignment need READ, not WRITE** — Frappe's own rule, as the record rail already follows
  (docs/FRAPPE.md). Verified on Frappe v15.110: `assign_to.add_multiple` → `add` → `check_permission()` (read)
  (`assign_to.py:67-68, 142-151`); `remove_multiple` → `set_status` → read check (`:181-192, 206-207`), skipped with
  Desk's `ignore_permissions`. Read-only users therefore get row checkboxes and those two actions. Apply Assignment Rule
  and Add Tags keep the WRITE gate (Frappe checks nothing there). Stricter: `bulk.rights = { assign: "write",
  clear_assignment: "write" }`.
- **`bulk.docstatusAware` defaults on**: Submit sends only drafts, Cancel only submitted documents, and neither is
  offered when no checked document is eligible. `docstatusAware: false` restores Desk's send-all.
- **Sort by on by default**: `ListView controls.sortMenu` defaults to `true` (every list wrapper); `FrappeListView`
  fills it with Desk's sort options. `controls={{ sortMenu: false }}` hides it.
- **One-line rows**: the desktop / tablet table draws each cell on one line — long text, links, ids (e.g. SUP-0002),
  badges and tags end in an ellipsis with the full value as the cell's tooltip — so rows have one height. `multiline`
  (ListView / FrappeListView) or `ColumnDef.multiline` keeps wrapping. Phone cards are unchanged.

### List (added, additive)

- `FrappeListView menuExtra` (Core `RecordMenuItem` shape: the app's entries after the standard ones), `menu.new`,
  `menu.reload`, `menu.print`.
- `FrappePrintDialog preview`. Core `ListPrintDialog`, `listCellText`; `ListView multiline`; `ColumnDef.multiline`; `useListState
  onVisibleColumnsChange`; `FrappeViews bulk` accepts `false`.

## 0.12.0-record.2 — record experience RC: honest touch hit areas, rights-gated comment boxes, read-first Frappe record (local RC, not published)

Builds on 0.12.0-record.1 (below) and **includes 0.12.0-dev.3** (29b3006: the bulk Apply Assignment Rule method,
`FrappeProvider bulkDefaults`, Sayr's `SAYR_BULK_DEFAULTS`), merged unchanged.

### Default changes (read these before upgrading)

- **`FrappeRecordPage` reads first by default** (`viewFirst` now defaults to `true`; it was `false` in record.1):
  each section card shows its values and opens with its own Edit, as the CRM record page (D5). A new record is still
  editable at once. `viewFirst={false}` keeps every field editable (the Desk-like body). `SayrRecordPage` keeps its own
  default (always editable; `viewFirst` opt-in).
- **The record page's comment boxes follow the user's rights** (D9). Frappe's `add_comment` needs `read`, so on
  `FrappeRecordPage` / `SayrRecordPage`: the History tab's box is enabled when `read` is known to be granted, shown
  disabled with "You don't have permission to comment on this record" when it is known to be refused
  (`FrappeProvider deniedControls="hide"`: not drawn), and not drawn while the rights are unknown (fail closed). The
  rail's Comments card (`useFrappeRecordSections`) and the Sayr Notes card draw no box unless `read` is permitted. A
  saved record whose getdoc answer has no `docinfo.permissions` counts as known-refused (see LIMITATIONS).
- **Touch only (coarse pointers):** the record page's phone actions row is at least 44 px tall (`min-h-11`, the
  toolbar row's own height: nothing moves), and DataGrid's row-action column is 3.5rem wide, so the 44 × 44 hit areas
  of icon-only controls are not clipped. Desktop / fine pointers are unchanged.

### Added (additive)

- `FrappeTimeline commentDisabledReason` — the box drawn disabled with a reason.
- `FrappeRecordPage historyProps` — the History timeline's options (`showFilters`, `hiddenKinds`, `activity`,
  `allowPublish`, `copyLinks`, …; the comment box stays rights-gated).
- `FrappeRecordPage` draws Desk's **See on Website** in the header on desktop for a published web-view record (the
  form's title block is not drawn in a record frame; phones keep it in the ⋯ menu). `SayrRecordPage` is unchanged: its
  web link stays the opt-in `railExtras` one.

### Fixed

- **One `getdoctype` on a fresh form mount** (`FrappeForm`, `FrappeRecordPage`, `SayrRecordPage`): the workflow
  definition of the stock client now comes from the cached meta bundle instead of a second meta read (a host's own
  `getWorkflow` is still called). Sayr's record page makes 4 requests on mount (was 5).
- **DS-1:** the phone toolbar's Details / ⋯ hit areas were clipped to ~32 px when the actions row held only icon
  buttons (read-only / unknown rights).

### Proofs (browser-simulated; never real-device or real-backend evidence)

- `e2e/record-experience/canonical-bindings.mjs`: the touch check is an `elementFromPoint` lattice (7 × 7 over the
  44 × 44 hit box) and runs at 360 and 390 px, in English and Arabic, on the read-only toolbar and the crowded rows
  after an edit; new checks V1 (read first by default), E2 (read-first editing on phones), H1 (History comment box by
  rights), P2 (RTL hit areas).
- D8: `docs/features/canonical-mapping-0.12.tsv` maps the frozen inventory's 137 RP + 210 FV rows to their canonical
  entry (generated by `e2e/record-experience/canonical-mapping.py`).
- List View at 1440 vs 0.12.0-dev.3: no component renders differently
  (`e2e/icon-standard/results/list-view-1440-vs-29b3006.txt`).
- Desktop 1440 (fine pointer) vs record.1+dev.3 (7ca038c): 61 / 66 images identical; the 5 others are the read-first
  body (2), the one-line-shorter request log (2) and a known 2 px flake
  (`e2e/icon-standard/results/desktop-1440-vs-7ca038c.txt`).

### No removals

Nothing is removed or renamed (API report: 0 removals against 0.11.0, 0.12.0-dev.2 and 0.12.0-dev.3).

## 0.12.0-record.1 — the record experience: one record page on generic data, Frappe and Sayr (local RC, not published)

One `RecordPage` frame for a record, with three bindings: generic data (Core parts), `FrappeRecordPage`
(`@solvfast/ui/frappe`) and `SayrRecordPage` / `SayrNewRecordPage` (`@solvfast/ui/sayr`). `FrappeForm` /
`FrappeFormView` + `FrappeFormSidebar` stay as the specialised Desk-style form. The guides:
[record-page.md](docs/guides/record-page.md), [new-app.md §6](docs/guides/new-app.md),
[sayr-record-page.md](docs/guides/sayr-record-page.md).

### Default changes (read these before upgrading)

- **`SayrRecordPage` surface is glass by default** (`surface="plain"` restores the flat page).
- **Sayr cards by default**: `SayrRecordPage` draws its rail as the canonical `RecordRail` cards (`railStyle="crm"`)
  and its form sections as cards (`sectionStyle="card"`); `railStyle="sayr"` keeps the previous Sayr rail, plain
  sections and plain surface.
- **`SayrNewRecordPage` uses the canonical (CRM-style) rail cards by default** (`railStyle="crm"`; `"sayr"` kept).
- **New-record rail in a Details sheet on phones**: below 768 px the new-record page (Sayr and
  `FrappeNewFamilyRecord layout="record"`) puts the rail behind the toolbar's Details button, as saved records do.
- **Customize order of rail extras**: `composeRecordSections` keeps several extras placed after one id in the order
  given (previously they came out in reverse order).
- **An icon's size inside `Button` / menu items is now respected** (zero-specificity 16 px default; see P0 below).

### No removals

Nothing is removed or renamed in this release: every 0.12.0-dev export and prop is still there, and deprecated props
(e.g. `lifecycleHref`) are still accepted. The new-record pages keep their plain surface by default.

### Record page (P1)

- **`FrappeRecordPage`** + `useFrappeRecordHeader`, `useFrappeRecordSections`, `FRAPPE_RECORD_SECTIONS`: a Frappe
  document on the frame — header card with the docstatus / workflow state drawn once (`stateInHeader="all"`), rail
  sections (assignment, attachments, tags, share, workflow, connections …) with Customize (`sections`, `customize`,
  `railStorageKey`), Submit / Cancel / Amend and Frappe Workflow actions; a read-only workflow rail without
  `get_transitions`. Fails closed: unknown rights → no change control.
- **`SayrRecordPage`** re-hosted on the same frame (one toolbar, canonical rail); the rail's write / share controls
  need rights known to allow them (fail closed).
- **`FrappeFormView`** (additive): `toolbarContainer`, `sectionStyle="card"`, `phoneAside="sheet"`, header ctx `doc`
  and `notSaved`.
- **Record core**: `RecordRail` hidden set (unknown ids kept, late sections visible, key re-read),
  `composeRecordSections`, `RecordPage` keeps the rail mounted across the phone breakpoint, controlled Details sheet.
- **`FrappeNewFamilyRecord layout="record"`** is hosted on `RecordPage` (`surface` prop, plain by default).
- **One ⋯ on phones**: the record menu lists the toolbar's overflow actions (`menuTakesOverflow`).

### Showcase and documentation (P2)

- One canonical **Record Page** demo (`#ref-record`) with a Binding switch Generic | Frappe | Sayr on the same frame,
  and controls for profile, rights (known / unknown), record state, lifecycle / workflow / SLA states, rail sections +
  Customize, data states, viewport, language and theme. `#record-page-generic`, `#record-page-frappe` and
  `#record-page-sayr` open it with that binding.
- The Desk-style examples moved to Component Library › **Desk-style form (specialised)** (`#desk-form`, alias
  `#desk-style-form`), including `FrappeFormView phoneAside="sheet"`; the form sidebar page (`#frappe-form-sidebar`)
  moved with them. Every earlier Showcase address still opens.
- Docs: the canonical path in the README, ARCHITECTURE, FRAPPE, the component and guide pages; an "Icon sizes and touch
  targets" section.
- **Fixes**:
  - `FrappeRecordPage` on phones: while a workflow record has unsaved edits, the workflow Actions (which cannot run
    until it is saved) leave the toolbar row, so Back · Details · Save · ⋯ fit 360 / 390 px in en and ar.
  - `RecordRailCard` shows the hover drag grip only when it has a `dragHandle`; rails that cannot be reordered no
    longer offer "Drag to reorder".

### Icon sizing and touch-target standard (P0)

- **Icon scale**: `--sf-icon-xs/sm/md/lg/xl` (12 / 14 / 16 / 20 / 24 px) with the classes `sf-icon-xs` … `sf-icon-xl`.
  `ICON_SIZE`, `ICON_CLASS` and `ICON_BUTTON_CLASS` are exported. Which size to use where:
  - xs: inline meta, sort carets;
  - sm: rail / section headings, field status adornments, header facts;
  - md: the default — buttons, menus, toolbars, nav, dialog close;
  - lg: phone bottom nav, inline empty state;
  - xl: record header icon / avatar glyph.

  A glyph's size never depends on the pointer or the viewport.
- **Button, DropdownMenuItem, DropdownMenuSubTrigger**: the 16 px icon default is now zero-specificity
  (`[:where(&)_svg]:size-4`), so a size class on the icon always wins.
  - **App-facing**: an icon with a size class other than 16 px inside these controls rendered at 16 px until now. From
    this release it renders at **its own size**.
  - Where a host keeps the old look, change the icon's class to `size-4` (or `sf-icon-md`):
    - `<Button><X className="h-3.5 w-3.5" /></Button>` → `<X className="size-4" />`;
    - also the `icon` you pass to `RecordMenu` items, header actions and `RecordQuickAction`-like pills.
  - Lucide's `size={14}` prop still renders 16 px inside these controls, as before: an attribute loses to CSS.
  - Every package call site was converted (render-identical), including the record files.
- **Touch (coarse pointer)**: icon-only controls carry the `sf-icon-button` hook. Button `size="icon"` / `"icon-sm"` set
  it; so do LikeToggle, the LinkInput open / clear adornments and the AttachmentList remove.
  - A hooked control no longer grows to 44 px. It keeps its visible size (40 / 32 / 28 px) and gets an invisible
    44 × 44 `::after` hit area.
  - In flow, the hook reserves `(44 − width) / 2` of inline margin, so neighbouring hit areas never overlap. The block
    direction is reserved too in table cells.
  - Text buttons, menu rows, tabs and inputs still grow to 44 px.
  - Hosts can add `sf-icon-button` (with a positioned element) to their own icon-only controls.
- `npm run check:icons` flags a new `h-N w-N` icon size spelling. Write `size-N` or `sf-icon-*`; the legacy count per
  file may only go down.

## 0.12.0-dev.3 — Apply Assignment Rule on the host's method; Sayr's "Apply Assignment Profile"

- `FrappeBulkOptions.assignmentRuleMethod`: the whitelisted method the selection's Apply Assignment Rule calls instead of
  Frappe's `assignment_rule.bulk_apply`, with the same `{ doctype, docnames }`. The outcome line stays "N requested" (a
  record the method left alone is neither a success nor a failure; the method says what it did in its own message);
  `failed` (names) in its answer reach `onDone`, and `queued: true` says it runs in the background.
  `bulkApplyAssignmentRule(client, doctype, names, method?)` takes the method too. Default unchanged (Frappe's).
- `FrappeProvider bulkDefaults`: options every list's selection Actions below start from (`FrappeListView`,
  `FrappeReportView`, `FrappeBulkActions`); the list's own `bulk` wins key by key, `labels` and `rights` entry by entry.
  It never turns the Actions on for a list that has them off. Inherited from an outer provider.
- `@solvfast/ui/sayr`: `SAYR_BULK_DEFAULTS` (pass as `bulkDefaults` on a Sayr site) — Apply Assignment Rule becomes
  "Apply Assignment Profile" / «تطبيق ملف الإسناد» on `SAYR_ASSIGNMENT_METHOD`
  (`sear_product.apis.assignment_profile.assignment_profile.apply_assignment_profiles`), offered with `write`. Sayr runs
  each record through the assignment profile deployed on its own type, oldest first, and leaves a type without one alone;
  Frappe's own rules never run.

## 0.12.0-dev.2 — print dropdowns readable over the preview

- `PrintView`, `PrintViewDialog` and `PrintDocumentsDialog`: their dropdowns (Print Format, Letter Head, Page Size,
  Language) open on a solid popover surface (`sf-popper-solid`, `hsl(var(--popover) / 0.96)`). The popper glass let the
  white print preview show through, so dark-mode option text sat on a near-white blur. Every other popper keeps the glass.

## 0.12.0-dev.1 — 0.11.0 stable and the dev.17 … dev.19 line in one main

GitHub `main` (0.11.0, final acceptance pass) merged with the local dev.17 / dev.18 / dev.19 commits; both histories
kept. Where both changed the same code:
- `FrappeListView` ⋯ menu: 0.11.0's host `menuTargets` (an entry needs a destination) **and** dev.17's Customize for the
  `Administrator` only.
- `FrappeListView` Actions: dev.17 / dev.18's default (`bulk` = `{}`, except when the list brings its own Actions) feeds
  0.11.0's rules — checkboxes only when a selection can lead to an action (`selectable={false}` wins), and the
  selection's Export with `bulk.exportNeedsRight: false`.
- `ListView` / `ListTable`: 0.11.0's phone cards (`layout="auto"` default, `cardFields`, `phoneControls`,
  `toolbarLeading`) with dev.17's `activity` / `count` / `totalPending` and dev.19's `rowHref`; the card's title and the
  cell `rowHref` links are the same column (0.11.0's rule: `mobile: "primary"`, else the first column that is not
  the actions or the status).

## 0.11.0-dev.19 — row links: open a record in a new tab

- `ListView` / `ListTable rowHref?: (row) => string | undefined`: the row's primary column (`mobile: "primary"`, else the
  first column) is a real link to that URL, filling the cell — the browser's menu (open in a new tab / window, copy
  link), Ctrl/⌘-click and the middle button work like any link; a plain click still opens the row with `onRowClick`
  (no browser navigation). Phone cards link their title the same way. A column's own `href` wins; an empty URL draws
  no link; without `rowHref` the markup is unchanged.
- `FrappeListView`: an app's `rowHref` is also the generated Subject's link (before: Desk's `/app/<doctype>/<name>`),
  and it now links lists with curated `columns`, which had no link at all.

## 0.11.0-dev.18 — the same row furniture on an app's own document lists

- New `useFrappeClientList({ doctype, rows, rowKey, nameOf?, onChanged?, bulk? })` (`@solvfast/ui/frappe`): for a
  client-mode `ListView` whose rows are documents of one DocType, the heart, each row's last modified and comment count,
  the header count and the row checkboxes with Desk's Actions — one `frappe.desk.reportview.get` for the names on the
  list, beside the app's own rows. `onChanged` runs after a bulk action. Spread `listProps`, render `dialogs`.
- `ListView count`: Desk's "20 of 24" in the header's last cell for a client list (rows on the page of the rows that
  match the search and filters).
- `FrappeListView`: Desk's Actions are the default only when the list brings no Actions of its own (`bulkActions`,
  `renderBulkActions`, `renderActionsMenu`); with its own it keeps only those (owner decision 2026-12-06).

## 0.11.0-dev.17 — Desk's header count, row activity and row checkboxes on every Frappe list

Owner decisions 2026-12-06:
- `FrappeListView`: row checkboxes and Desk's Actions on every list by default — `bulk` defaults to `{}` (the actions the
  user's own rights allow). `bulk={false}` = none (no checkboxes unless `selectable`). **Visual change** for lists that
  passed no `bulk`.
- `FrappeListView` ⋯ menu: **Customize** (Desk's Customize Form) is offered to the `Administrator` user only, no longer to
  every System Manager. User Permissions, Role Permissions Manager and List Settings: unchanged.

- `FrappeListView`: Desk's "20 of 24" before the header heart, and each row's last modified (Desk's short form, "1 w")
  and comment count ("💬 0 ·") before its heart (list_view.js:658-684, 946-998). Read in the site's system time zone;
  comment counts follow `disable_comment_count`, the count `disable_count`; a capped "1,000+" counts exactly on click.
- The rows never wait for the count: while it is counted (first load, a filter change, an exact count) the header shows
  a placeholder and the footer "Total: Counting…", and Next stays enabled. A count that fails no longer replaces the
  rows with an error; the list stays, without a total.
- `ListTable` / `ListView`: the last cell (heart) is also drawn for `activity` alone, wider (no fixed `w-10`) when it
  carries activity; its header cell has `data-list-end`. Without `like` and `activity`: unchanged.
- Additive: `FrappeListView bulk={false}`, `ListView totalPending` (no "Select all matching" while the total is counted), `ListView activity` / `ListTableProps.activity` (`ListActivity`: `header`, `row`), `datetimeEpoch` in the
  Frappe format service, messages `listCountOf`, `listCounting`, `listAgo*`.

## 0.11.0 — 2026-12-03 (final acceptance pass, pre-publication)

The 0.11.0 code below plus the final acceptance pass: permissions fail closed across the package, no empty or placeholder
action menus, touch-target and overflow fixes, duplicate logic consolidated, the Showcase Permissions Playground. API vs
0.10.0: **210 exports + 269 props added, 0 removed**; nothing removed against rc.5 (4a99cea), dev.14 (2464d86) or the first
0.11.0 cut (19cd16e; +15 exports, +2 props).

### Unified with dev.15 and dev.16 (2026-12-06)
The colleague's dev.15 / dev.16 commits on `main` are merged in (both histories kept). One rule for the controls they
cover — `FrappeListView` "Add {DocType}", Import and Export (⋯ menu, Actions menu, selection bar); `FrappeForm` /
`SayrRecordPage` Save, the record's Edit and each section's Edit; `FrappeRecordMenu` Duplicate, Rename and Delete;
`FrappeNewFamilyRecord` Create; `ListView permissions.create`:
- **Rights unknown** (no `session.roles`, meta or the saved document's docinfo still loading or failed): not offered —
  0.11.0's fail-closed rule. This is stricter than dev.15/16, which still offered Export when rights were unknown.
- **Rights known and refused:** shown **disabled**, with a lock or `title` and the reason (dev.15/16, owner decision
  2026-12-06). A disabled control runs nothing; the server's checks are unchanged.
- **Rights known and allowed:** offered.
- **One switch for both behaviours:** `FrappeProvider deniedControls` — `"disable"` (default, dev.15/16) or `"hide"`
  (0.11.0 final acceptance: a known refusal is not rendered either). Nested providers inherit it; `useDeniedControls()`
  reads it (`@solvfast/ui/frappe`, with the `DeniedControls` type). The Showcase reference pages use `"hide"`.
  Apps on dev.15/16 need no change. Per-control opt-outs stay: `create={false}`, `menu={{ import: false, export: false }}`,
  `FrappeRecordMenu exclude` / `permissions` without `known: true`. `create.canCreate: false` (rc.4) counts as a known
  refusal; `bulk.exportNeedsRight: false` keeps Desk's unconditional selection Export.
- A Reader whose only selection action would be a refused Export gets no checkboxes (nothing could be done); Export
  and Import stay, disabled, in the ⋯ menu. `FrappeNewFamilyRecord` still offers only the types the user may create
  (0.11.0 final); a type the host's `canCreate` offers but whose DocType refuses create gets Create disabled (dev.16).
- Every other action keeps 0.11.0's rule: an unauthorized action is not rendered.

### Permissions (fail closed)
- **An unauthorized action is not rendered** (except the known-refused controls listed above, shown disabled) — no button, menu item, separator, group, trigger, bar, row/card action or keyboard
  shortcut — on desktop, phone sheets and overflow menus. No "No actions available" placeholders for a permission reason.
  New: `visibleActions`, `hasVisibleActions`, `isActionAllowed`, `isActionSeparator` (`@solvfast/ui`); `permitted`,
  `onlyPermitted`, `hasPermittedActions`, `usePermissions().permitted` (`@solvfast/ui/frappe`); optional `permitted` / `hidden`
  on `HeaderAction`, `NavItem`, `BulkAction`, `RowAction`, `LifecycleActionItem`, `LifecycleRailNext`, `RecordMenuItem`.
- **Lifecycle / workflow:** `LifecycleActions`, `ActionBar`, `FrappeWorkflowActions` render nothing when no transition is
  permitted; "End of lifecycle" only for a truly final status; a refused transition opens the refusal dialog and re-reads.
- Fixed: stale record state after navigating; amend Clear deleting the original's file; `mandatory_depends_on` with `fn:`
  conditions now checked like it is shown; child-table paste/CSV only into writable cells; per-type create in the new-record
  picker; Kanban Move-to only authorized targets; partly refused bulk Delete names the refused records; navigation, MobileNav
  and App Switcher drop unpermitted entries and empty groups.

### Security-related compatibility changes (read before upgrading)
- `FrappeConnections` / Form Connections: without `canRead` no linked DocType is listed (no tab, no ⋯ Links); without `canCreate`
  no "+". Remedy: `connections={{ canRead, canCreate }}`.
- `FrappeFormPrint`: omitted `canPrint` follows the print right (was allowed). `FrappeAssignTo`: omitted `canAssign` needs known
  read (was true). `FrappeAttachments` / `FrappeDocTags`: add/remove need write (was every reader). Share needs the share right.
- `FrappeErrorState`: raw 5xx exception text only with `developerMode && canSeeTraceback`.
- Lists: Export needs the export right (opt-out `bulk.exportNeedsRight: false`); bulk Assign / Clear Assignment / Apply
  Assignment Rule / Add Tags need write; the export field picker offers permlevel-0 fields when rights are unknown; selection
  checkboxes only when a selection can lead to an action.
- `usePermissions().known` is false while the DocType meta is missing (Administrator excepted); `fieldDisplayStatus` without
  rights returns "Read"; the Frappe query cache is reset when the session user changes. Query keys are not site-scoped — use
  one QueryClient per site.
- Kept for Desk parity (owner decision pending): group-by `assigned_to` counts come from Frappe's unfiltered
  `get_group_by_count`; drop with `sidebar.assignedTo: false`.

### Responsive / touch
- 44 px coarse-pointer hit areas without overlap (check boxes in a 44×44 cell, playbook steps, radio rows, pagination, tags,
  colour swatch, map controls); popovers capped to the viewport height; long URLs/e-mails/labels no longer widen pages; desktop
  geometry unchanged (0 elements moved vs rc.5 and 19cd16e).
- List footer (`ListFooter`, used by `ListView` / `FrappeListView` pagination) wraps in narrow containers: at 360 px the
  Next-page button no longer overflows the card; the page buttons stay at the end (`ms-auto`, RTL-aware).
- `Badge` inside a table cell keeps short words whole (`overflow-wrap: break-word` there; `anywhere` elsewhere so a long e-mail
  still wraps inside the badge): status/priority badges no longer split letter by letter in narrow list columns.

### Record page (Phase 2 canonical consolidation, additive)
- `RecordHeaderCard variant="page"` (and the deprecated `"crm"`) now renders `subtitle` (a line under the title row) and
  `nameAction` (right after `#name`), placed and marked up as in the default look (`data-record-subtitle`). Before, the page look
  silently dropped them; output without them is unchanged.
- `@solvfast/ui/sayr` exports `OPEN_CHECKLIST_METHOD` and `TICK_STEP_METHOD` (the playbook checklist methods `SayrRecordPage`
  calls), so hosts need not redeclare the strings.

### Release fixes (2026-12-05, no API change)
- **Packaging:** `src/record/typeConfig.ts` is now `typeConfigRules.ts`, so `dist/record` no longer holds `TypeConfig.d.ts`
  and `typeConfig.d.ts` (a case-only clash: TS1149 for consumers without `skipLibCheck`, and broken checkouts on
  case-insensitive file systems). Every export name is unchanged; only the internal file name moved.
- **Types:** `@types/lodash` is a dependency. `@solvfast/ui/chart` re-exports recharts types, and recharts 2.x's own `.d.ts`
  imports `lodash` without declaring its types (TS7016 for consumers without `skipLibCheck`).
- **RTL overflow:** `:where(.sf-theme) .sr-only` is pinned with `inset-inline-start: 0` instead of `left: 0`. The physical `left`
  put the -1 px `sr-only` margin on the side an RTL page scrolls to: a 1 px horizontal overflow in Arabic while a dialog or
  sheet was open (the AppShell skip link). LTR output is unchanged.

### Consolidated
- One action-visibility filter; one fail-closed permission check; one `useTicker`; `visitedLifecyclePath`; one timestamp-conflict
  rule for forms; one list/count invalidation; route history for global search; Back buttons via `BackButton`; panel focus traps.

## 0.11.0 — 2026-12-03 (first cut 19cd16e, superseded locally)

Stable release of the 0.11.0 line: Sayr UI parity (rounds 1–3), the mobile experience, and the parallel
0.11.0-dev.7 … dev.14 line (AssistantLauncher, realtime row refresh, Desk feedback, shell breadcrumbs, no Frappe terms)
reconciled into one Design System. Code = rc.5 `4a99cea` merged with `2464d86` (dev.14) and reconciled — see the section
"Merged from 0.11.0-dev.7 … dev.14" below and rc.1–rc.5. API vs 0.10.0: **195 exports + 267 props added, 0 removed**; nothing
removed against rc.5 or dev.14 either (`api/report-0.10.0-to-0.11.0.json`).

Reconciliation (one mechanism each):
- **Realtime:** one provider-level relay; `connectFrappeRealtime` / `useFrappeSocketRealtime` and the `FrappeProvider` site
  socket feed the same hub; lists, views and documents refresh from it.
- **Feedback:** one refusal decision — Desk's message dialog only for blocking kinds (validation, permission, link, duplicate,
  timestamp …); a 500, a network error or an expired session stays in the form's own error state; the Server Error dialog with
  the traceback only for an authorised viewer (`developerMode` and `canSeeTraceback`).
- **Shell:** desktop breadcrumbs from `AppShell breadcrumbs` / `useShellCrumb`; phones keep the one-line header with Back.
  `AssistantLauncher` stays clear of the phone bottom bar.

Upgrading notes:
- Phones (< 768 px) get stacked list cards, bottom-sheet dialogs, one-line headers with icon-only Back, and the record rail
  behind a Details button. Opt-outs: `ListView layout="table"`, `DialogContent phone="dialog"`, `RecordPage phoneAside="stack"`.
- AppShell `<main>` no longer hides sideways overflow — adopt `RecordToolbar` for hand-made record toolbars.
- Mount a `NavigationProvider` (`createRouterNavigationAdapter`) and pass `urlState` to `FrappeListView` / `FrappeViews`.
- Tracebacks need `canSeeTraceback` as well as developer mode; global saved filters are removed by administrators only.
- Optional entries `@solvfast/ui/fields/code` and `@solvfast/ui/fields/map` need their optional peer dependencies.

## Merged from 0.11.0-dev.7 … dev.14 (the parallel `main` line, reconciled into 0.11.0)

The eight dev releases below were made on `main` (from 0.11.0-dev.6) while rc.1–rc.5 were made on the release line.
Both are in 0.11.0; nothing either line exports was removed (API report: the merge is a superset of rc.5 and dev.14).
Where the two lines did the same thing, one implementation remains:
- **Realtime — one hub.** `FrappeProvider realtime` (both lines added it, same meaning) feeds every list (now through
  `useFrappeList`, so FrappeListView, `useFrappeList` pages and the views subscribe once each — FrappeListView no longer
  subscribes a second time), forms, progress and the bell. The contract's optional `RealtimePort.subscribeEvent`
  (dev.10) and the hub's `on` (rc.1) are the same ref-counted relay in `createSocketRealtime` / `createManualRealtime`;
  `connectFrappeRealtime` / `useFrappeSocketRealtime` (rc.4) remain the way to build the port.
- **Progress — one dialog.** The message host's site-wide `publish_progress` dialog (dev.11) and `FrappeProgressDialog`
  / `useFrappeProgress` (rc.1) share one parser, one state hook and one dialog (`realtime/progress.tsx`); while an app
  mounts its own `FrappeProgressDialog`, the provider's dialog stands down (never two dialogs for one event).
- **Refused actions — one decision path.** `useFrappeMessages().showError` (dev.11) builds its dialog with the refusal
  policy's builder (`createRefusalDialogs`, rc.4): "Not permitted" for a 403, business DocType names from
  `FrappeProvider doctypeLabels / doctypeNames`; an error shown by either is not shown again by the other.
  `FrappeForm onSaveError` and `FrappeRecordMenu onError` (rc.4/rc.5) still run first.
- **Only blocking refusals open the dialog (round-2 rule).** `showError` and its callers (FrappeForm save / submit /
  cancel, FrappeRecordMenu delete, the lifecycle rail's actions) use the rc.4 classifier (`isBlockingRefusalError`,
  `DEFAULT_BLOCKING_KINDS`): validation, mandatory, link, duplicate, permission, not_found, csrf → the dialog (a
  timestamp conflict keeps the form's inline box with Reload); a 500, a network error or an expired session stays the
  form's / menu's own error state. **Behaviour change vs dev.11**, where every refused action opened the dialog.
- **Server Error — traceback under the owner's rule.** The Server Error dialog (dev.11) opens only for a viewer the host
  authorised (`developerMode` AND `canSeeTraceback`, owner decision D-D2, rc.3/rc.4); anyone else gets the caller's
  own error state. **Behaviour change vs dev.11**, where any viewer saw the traceback the site sent.
- **Breadcrumbs — one component.** `AppShell breadcrumbs` (dev.13) renders the rc.3 `Breadcrumbs` component (new
  `trailing` prop: a trail that leads to the title). Desktop / tablet only; on phones the bar stays one line and the
  trail's last step is Back's target when no in-app history entry is behind the page.
- **AssistantLauncher on phones:** a 48 px button (≥ 44 px) above the mobile bar and the safe areas; fixed, so it never
  widens the page; the panel keeps clear of the safe areas.
- **Words:** dev.11's `feShowTraceback` / `feCopied` duplicated rc.1's keys — rc.1's wording is kept (one definition);
  dev.12's "no Frappe terms" view reasons keep rc.4's G-13 wording where both changed the same key.
- `<main>` keeps rc.4's "no overflow mask" (the dev line still carried `overflow-x-hidden` from dev.6).

### 0.11.0-dev.16 — the record menu and the family Create follow the same rule

- `FrappeRecordMenu` / `FrappeForm` menu: with the rights known, Duplicate, Rename and Delete the user may not use stay
  in the menu, **disabled** with a lock and the reason ("You don't have permission to delete this record", …) instead
  of being left out. Rights unknown: left out, as before.
- `FrappeNewFamilyRecord`: no create right on the chosen type's DocType → Create shown disabled with "You don't have
  permission to create {type}".
- Additive: `RecordMenuItem.denied`, `FormMenuInput.known`, `FormMenuEntry.deniedRight`,
  `FrappeRecordMenu permissions.known`.

### 0.11.0-dev.15 — controls the user may not use are shown disabled, with the reason

Owner decision 2026-12-06 (reverses Phase 27 #1 "Export always offered" and the hiding of Add / Save):
- `FrappeListView`: with the user's rights known and refused, "Add {DocType}" stays, **disabled** with "You don't have
  permission to create {DocType}"; Export (menu, Actions menu, selection bar) and Import are disabled with their reason
  instead of offered or hidden. Rights unknown (no `session.roles`): as before.
- `FrappeForm` / `SayrRecordPage`: no write right → Save, the record's Edit and each section's Edit are shown disabled
  with "You don't have permission to change this record" instead of hidden.
- New, additive: `Denied` (wraps a control: disabled + the reason, focusable), `ListView permissions` (`create: false`
  disables `primaryAction` and the empty-state actions), `useCan(doctype)` in `@solvfast/ui/frappe`
  (`can(ptype)`, `known`, `denied(ptype, reason)`), `FrappeBulkActions exportDenied`.

### 0.11.0-dev.14 — crumbs for an app's own shell

New, additive:
- `ShellCrumbContext` and `useShellCrumbHost()` are exported, so a shell that is not `AppShell` can collect the
  crumbs pages publish with `useShellCrumb` (a `SayrRecordPage`'s record title) and show them in its own top bar.

### 0.11.0-dev.13 — breadcrumbs in the shell

New, additive (off unless asked for):
- `AppShell breadcrumbs`: the menu path to the page before the top bar's title, each step a link (`onNavigate`), built
  from the `Breadcrumb` primitives. Desktop only.
- `useShellCrumb(title)`: a record page's own last step; its list becomes a step. `SayrRecordPage` publishes the
  record's title once it is read.

### 0.11.0-dev.12 — the phase in words, no Frappe terms on screen

- `SayrRecordPage`: the record's phase (Open / On Hold / Closed) shows as text next to the type, beside the status
  badge that said it only by colour (`data-record-phase`).
- The view switcher's reasons and the field inspector's hints no longer name Frappe or DocTypes ("This record type has
  no image field", "The format is checked on entry.").

### 0.11.0-dev.11 — Desk's messages, errors and progress

New, additive. Desk's feedback, through the message host every `FrappeProvider` renders:
- A refused action — save, submit, cancel, delete, a workflow action — shows Desk's message dialog with the server's
  title and text (`frappe.throw`, "Cannot delete or cancel because … is linked with …"), instead of a line on the page.
  The field marks stay. "Modified after you opened it" keeps its inline box with Reload, and an expired session its
  Log in. `useFrappeMessages().showError(error)` does the same for an app's own action.
- "Server Error": a 500 whose response carries the traceback (`exc`, System Settings "Allow Error Traceback") shows
  its last line, the possible source and the whole traceback as text, with "Copy error to clipboard".
  `FrappeError.traceback` / `.excSource`; `FrappeApi.subscribeErrors`.
- A save / submit / cancel says "Saved" / "Submitted" / "Cancelled" as Desk's alert (the alert region, or `onAlert`
  — route it to the app's toaster); `useFrappeMessages().alert(text)`.
- `frappe.publish_progress` shows a progress dialog (closes at 100 %, closable), when the provider's `realtime` port has
  the new optional `subscribeEvent(event, handler)` — `createSocketRealtime` has it.
- A nested `FrappeProvider` passes its alerts to the outer one (the app's toaster) unless it has its own `onAlert`.
Changed tests: `frappe-form-p35` A43 and `frappe-lifecycle-rail` now read the refusal in the dialog.
`tests/feedback-desk.test.tsx`.

### 0.11.0-dev.10 — Every list refreshes on its own

New, additive. `FrappeProvider realtime={port}`: give the site's realtime connection once and every list below refreshes
when a record of its DocType is saved (Desk's `list_update`, after a quiet 2 s; 15 s for large tables) —
`FrappeListView`, pages built from `useFrappeList` + `ListView`, and the Report, Kanban, Calendar and Image views. A
list's own `realtime` still wins; `realtime={false}` opts one out. `useDoctypeRealtime({ doctypes, onChange })` does the
same for an app's own list (its own query). As before: paused while rows are selected or a bulk action runs, off with
List View Settings "Disable Auto Refresh". `tests/realtime-everywhere.test.tsx`.

### 0.11.0-dev.9 — The assistant floats on every page

Fix. `glass.css`, loaded after the Tailwind stylesheet as the package asks, gives its glass classes
`position: relative`, which beat `fixed`: on Sayr's home page the assistant's panel opened at the bottom of the page
instead of at the side. The button and the panel are now `!fixed`, as `NotificationPanel` is. Checked on a production
build of the playground (the stylesheets in the order apps load them).

### 0.11.0-dev.8 — A closed assistant panel is hidden

Fix. `AssistantLauncher` (0.11.0-dev.7) hid its panel with the `hidden` attribute only, which the panel's `flex` display
utility overrides in the browser: after closing, the panel stayed on screen. The display class now follows the state.
Checked in a real browser (Chromium: open, close from the frame, Ctrl+J, RTL, 390 px); `tests/assistant-launcher.test.tsx`
now asserts the display class.

### 0.11.0-dev.7 — The site's assistant on every page (AssistantLauncher)

New, additive. `AssistantLauncher`: a floating button at the bottom-end corner (above the mobile bar) that opens a side
panel showing the assistant's own page in a frame; Ctrl/Cmd+J toggles it. The frame loads on the first open and stays
loaded, so a conversation survives closing the panel. The page in the frame may post
`{ source: "sf-assistant", action: "close" }` or `{ …, action: "navigate", url }` (same-origin paths only); messages
from another origin or another window are ignored. `readShellAssistant(boot.assistant)` checks what the server sent.
`AppShell` shows it by itself when the page boot announces one (`window.__sf_boot.assistant`), so every app on the site
gets it while the assistant is installed and loses it when it is removed; `assistant` overrides it, `false` hides it.
New messages `assistantOpen`, `assistantPanel` (en, ar). Docs: `docs/components/assistant.md`. Tests:
`tests/assistant-launcher.test.tsx`.
## 0.11.0-rc.5 — fixes found by the apps' real-bundle check of rc.4 (release candidate, not published)

API vs rc.4: additive only (`FrappeKanbanView` / `FrappeCalendarView` `initialSearch`); 0 removed
(`api/report-0.10.0-to-0.11.0-rc.5.json`).
- **Fixed — views keep the URL list state:** with `urlState`, Report, Image, Kanban and Calendar now start from the URL's
  filters, search (`_q`), sort (and page for Report/Image) and write their own changes back (replace); before, only the List
  view did, so List → Report showed an empty search and unfiltered rows. Without `urlState` the search text now carries
  over between views too.
- **Fixed — record header quick actions on phones:** `RecordHeaderCard variant="default"` (used by `SayrRecordPage`) gives
  the quick actions their own full-width row under the title on phones, scrolling inside the card when there are many;
  before, they were cut off by the card. Desktop unchanged.

## 0.11.0-rc.4 — Sayr UI parity round 3 + mobile experience (release candidate, not published)

Owner instruction of 2026-11-30 (round 3, incl. ERP TASK-2026-03241 "Design System fully responsive"). API vs 0.10.0:
186 exports + 256 props added, 0 removed; rc.3 → rc.4: 135 exports + 190 props added, 0 removed
(`api/report-0.10.0-to-0.11.0-rc.4.json`; the report now also covers `./fields/code` and `./fields/map`). Full per-area notes:
`docs/changes/rc4-RESPLIST.md`, `rc4-RESPLAYOUT.md`, `rc4-DSGAPS.md`, `rc4-SHOWCASE.md`.

### Default changes (every consumer: Sayr Studio, ServeFast, Sada, CRM) — phones = below 768 px
- **Phone lists are stacked cards** (`ListView layout="auto"` default; opt out `layout="table"`); phone list toolbar = search +
  one Filters button opening a bottom sheet (filters, saved filters, sort, group-by, columns, secondary actions).
- **Phone dialogs are bottom sheets** (opt out `phone="dialog"`); headers stay on one line (Back · title · primary · ⋯);
  record pages: Back is icon-only (label kept as accessible name), the record rail opens from a Details button
  (`RecordPage phoneAside="stack"` keeps rc.3); child tables are cards with a row editor; phone Kanban shows one column at a
  time (drag off on touch, Move-to menu); phone Calendar is an agenda.
- **Touch (coarse pointer, any width):** 44 px targets; popovers/menus keep 8 px from the screen edge.
- **AppShell `<main>` no longer hides sideways overflow** (layouts that were cut now scroll; use `RecordToolbar`).
- **Global saved filters** are removed by authorized administrators only.
- Arabic «إنشاء {0}» for "New {0}"; Arabic plural forms in counts; Link fields offer "Advanced Search" where the session may
  read the target (`FormServices.linkAdvancedSearch = false` turns it off).
- An all-false `matchMedia` test stub reads as desktop.
- Desktop (mouse, ≥ 1024 px): unchanged (desktop geometry regression vs rc.3: 0 elements moved).

### Added (additive)
- **Navigation contract** `src/navigation`: `NavigationAdapter`, `createBrowserNavigationAdapter`,
  `createRouterNavigationAdapter`, `NavigationProvider`, `useBackAction` (one history step; safe in-app fallback), URL list
  state (`FrappeListView/FrappeViews urlState`: filters, `_q`, `_sort`, `_page`, `_size`, `_view`).
- **Responsive layer:** `BREAKPOINTS` / `useBreakpoint` / `useIsPhone` / `useIsCoarsePointer`, phone sheets, `RecordToolbar`,
  header Back / primary / overflow pieces, `DateDisplayProvider` / `FrappeDateDisplay`, `FormServices.fieldControls` registry.
- **List loading:** rows no longer wait for link-target metadata; per-phase retry timers (no resend of an in-flight request);
  DocType meta and List View Settings cached between visits and revalidated (`cached_timestamp`); full names shared per
  session; fixed the stall where rows were never requested when List View Settings answered after the metadata.
- **Fixed:** a new document created from a filtered list (+ Add) now always starts with the filters on screen, also when Add
  is clicked before the row request exists (race found by the rc.4 gate; `useFrappeList` exposes `appliedQuery`).
- **FrappeViews `views?` allowlist; `FrappeKanbanView canMove?`**; Data Import stepper fits phones.
- **Optional entries** `@solvfast/ui/fields/code` (CodeMirror 6, MIT) and `@solvfast/ui/fields/map` (Leaflet BSD-2 +
  leaflet-draw MIT) — optional peer dependencies; the core never imports them.
- `FrappeSidebarFollowers`, `FrappeSidebarSeenBy`, `websiteRoute`, `FrappeLinkSearchDialog`; `./sayr` display parts
  `SlaStateBadge`, `SlaCountdown`, `PlaybookChecklist` (server values; Sayr rules stay in Sayr); `SlaTargetClock.at_risk /
  used_percent`.
- Shared app helpers lifted from Studio/ServeFast: `connectFrappeRealtime`, `createRefusalDialogs` (host `show`, per-call
  title, 403 "Not permitted"), `createUserPrefs` / `saveUserLanguage` / `saveUserTheme` / `bootThemePreference`;
  `FrappeRecordMenu onError`, `FrappeForm onSaveError`, `FrappeErrorState doctypeNames`, `tracebackRoleCheck`.
- Consumer guides `docs/guides/` (incl. "build a new app"), `docs/responsive/`; Showcase "Build an app" reference sections and
  a viewport switcher (simulated backend — not real-backend verification).

### Deprecated
- `lifecycleHref` stays deprecated; removal moved to 0.12.0 (no consumer uses it).

## 0.11.0-rc.3 — Sayr UI parity round 2 (release candidate, not published)

Owner decisions of 2026-11-29 (round 2). Additive and opt-in unless marked. API vs 0.10.0: 51 exports + 50 props added,
0 removed (`api/report-0.10.0-to-0.11.0-rc.3.json`); rc.2 → rc.3: 11 exports + 22 props added.
- **Traceback for authorized viewers only** (marked: default change, owner D-D2): `FrappeProvider canSeeTraceback`
  (`true` | `"system-manager"` | `(session) => boolean`, inherited; `FrappeErrorState canSeeTraceback`) is required in addition
  to `developerMode` — developer mode alone no longer offers "Show traceback". The Data Import log's traceback is gated the same
  (`FrappeDataImport showTraceback`, default the provider's `canSeeTraceback`). Hosts: add `canSeeTraceback="system-manager"`.
- **Menu targets** (D-C3): `FrappeListView menuTargets` and `FrappeRecordMenu menuTargets` (also `FrappeForm menu`): Import,
  User Permissions, Role Permissions, Customize offered only with the right AND a host destination; `MenuTarget`,
  `MenuDestination`, `resolveMenuTarget`. Without `menuTargets` Desk's URLs as before.
- **Bulk** (D-B1, lifecycle restrictions): `bulk.rowGuard` (per-document veto, never sent, named "Skipped …"),
  `bulk.docstatusAware` (Submit drafts / Cancel submitted only), `bulk.tagsMethod` (app's Add Tags method),
  `BulkOutcome.skipped`; `bulkAddTags(…, method?)`.
- **Record rail** (D-B1/D-B2): `railExtras.share.methods` / `FrappeSidebarShare methods` (`ShareMethods`); the rail's Shared
  With card gets a "Share this document" button (marked: small visual change — before, sharing was unreachable there until
  someone was shared with); a list like also updates the cached document.
- **Connections** (D-A3): `connections.hideWhenEmpty` (real `get_open_count` counts). Marked: a `canRead` that hides every
  group no longer leaves an empty Connections tab.
- **Quick Entry** (D-C1): `create.quickEntry: false` keeps the host's creation flow.
- **Breadcrumbs** (E-04): new `Breadcrumbs` component (root entry). **User menu** (E-03): `ShellUser.menuItems`
  (`ShellUserMenuItem`).
- **Currency** (E-06): `currencyInfoFromRecord`, `withCurrencyRecords`, `currencySymbolOf`; with `fieldTypeParity` the Currency
  input shows its symbol on its side.
- **Grid** (A-08): `gridParity` (FrappeFormView / FrappeForm / SayrRecordPage / family forms): spreadsheet paste and drag
  reorder; Core `DataGrid rowDrag`, `canDragRow`, `onPasteCells`.
- **Field types** (A-01, `fieldTypeParity`): Phone country picker (`FrappePhoneField`, Frappe `country_info`, `+isd-number`),
  Barcode CODE128 generator (dependency-free, `BarcodeInput generate`), Select `sort_options`, Date `minDate`/`maxDate`
  (`DateField minDate / maxDate`).
- **Wording** (G-13; marked: default text): "Table MultiSelect requires a Table with atleast one Link field" → "This field
  cannot offer choices: its setup is incomplete." (ar too). Guards V24.3 (messages) and V24.4 (literals).
- New messages (en, ar): `listBulkSkipped`, `listBulkSkipNotDraft`, `listBulkSkipNotSubmitted`, `gridDragRow`, `gridPasted`,
  `phoneCountry*`, `ftBarcodeText`, `ftBarcodeRefused`.
- **P36 real-site fixes:** DS-C1 — Link columns show the linked record's title for DocTypes in `linkTitleDoctypes`
  (`FrappeListView` / `FrappeProvider`, Desk's `boot.link_title_doctypes`; the rows ask `<link>.<title_field> as
  <link>_<title_field>`; default none = names as before). F3 (marked: behaviour) — server saved filters list only the user's
  own and global `List Filter` rows even if the server returns more, and `remove` refuses any other id (Frappe lets a List
  Filter writer delete other users' filters). F2 — Workflow `allow_edit` stays enforced in the form (test added).
- **Export dialog field names** (G-13 / I-15): `ExportDialog` / `FrappeExportDialog showFieldnames` and
  `FrappeListView exportShowFieldnames` — `false` shows field labels only (default true, Desk's look).
- Note (unchanged since 0.7): row checkboxes appear only with `bulk` or `selectable`; `selectionMode` alone shows none.
- No new dependency; package-lock unchanged except the version.

## 0.11.0-rc.2 — fixes found by the consumers of rc.1 (release candidate, not published)

From the integration of rc.1 into Sayr Studio and ServeFast (consumer findings). Opt-in unless marked.
- **Bulk Edit fields:** `FrappeBulkOptions.editableFieldtypes` (allow-list) and `editFieldFilter(field)`; with no field
  left, Edit is not offered. Default: every editable field.
- **Arabic plural agreement** (marked: default text change, Arabic only): the bulk Delete confirmation reads
  "حذف عنصر واحد / عنصرين / 5 عناصر / 11 عنصرًا / 100 عنصر …" (CLDR categories through `Intl.PluralRules`; new
  helper `pluralMessage` / `pluralCategory` in `lib/plural.ts`, keys `<key>_one|_two|_few|_many|_other`). Submit /
  Cancel get the singular. English wording unchanged.
- **`bulk.labels` per language:** a label may be a string (as rc.1), `{ en, ar }`, or `(language) => string` (`BulkLabel`).
- **Saved filters fallback:** `createFrappeSavedFilters({ fallback: "local", localLabel, onFallback })` and
  `FrappeListView serverStorage={{ savedFilters: { fallback: "local", onFallback } }}`: a refused save (403 /
  PermissionError) or an unreadable server keeps the filter in this browser, listed after the server's with
  "(this browser)" (`sfThisBrowser`); `user` may be a function and, with the fallback, defaults to the provider's
  session user read at each call (a user arriving late). Without the option nothing changes.
- **Export right:** `FrappeBulkOptions.exportNeedsRight` (opt-in): Export only with the `export` right — none while the
  rights are unknown (no session). Default stays Desk's unconditional Export (owner decision Phase 27 #1; the tests
  pin it), so the consumer's request is met as an option, not a default change.
- **Queued background Print timeout** (marked: default behaviour): `FrappePrintDialog taskTimeoutMs` (default 300000;
  `0` = wait forever as before; also `bulk.print.taskTimeoutMs`): when `task_complete` never arrives the dialog stops
  waiting and says the PDF will be in the user's files (`listPrintTimeout`).
- **Package-raised errors in Arabic** (marked: default text in Arabic): `FrappeError.messageKey` / `messageArgs`;
  `FrappeErrorState` shows "No metadata for …", "… not found" and the missing file transport in the UI language
  (`feNoMetadata`, `feNotFoundNamed`, `feNoFileTransport`). `message` stays English.
- **D-09:** `Toaster cardColors` (opt-in): toasts use the card colours in both themes.
- **D-13:** with `FrappeProvider onSessionExpired`, a 403 that comes after the `user_id` cookie turned Guest (while the
  page's user was signed in) counts as an expired session, as Desk's request.js does.
Tests R2.1–R2.9.

## 0.11.0-rc.1 — Sayr UI parity A–G, opt-in (release candidate, not published)

Release candidate of 0.11.0: 0.11.0-dev.1 … dev.6 plus the Sayr UI parity A–G work below. **Every new behaviour is
opt-in**: without the new props / options a consumer renders and requests exactly as on dev.6 — except the wording fix
(GAP-24) and the `List Filter` DocType key fix (GAP-09), marked below. API (`npm run check:api:0.10`, against the
published 0.10.0 snapshot `api/0.10.0.json`): 36 exports and 26 component props added, **0 removed**
(`api/report-0.10.0-to-0.11.0-rc.1.json`). Deprecations kept: `lifecycleHref` / `defaultLifecycleHref` (announced for
removal in 0.11.0) are still there — removing them is left to the owner's decision for 0.11.0 stable.

### Wording (GAP-24) — no "DocType" in what end users read
Visual (text only). The view switcher's reasons say "record type" ("This record type has no image field", "… is not a
tree", "… has no location fields", "Needs server configuration that this record type does not carry"; Arabic
"نوع السجل" instead of "نوع المستند"). `FrappeTypeForm` raises the translated `famTypeNotReady` ("The type {0} is not
ready yet. Save it again in a moment.") instead of "The type X has no DocType yet.". Errors the package raises itself
say `No metadata for "X"`, `X not found` and "The list's fields are not loaded yet.". New message `famTypeNotReady`
(en, ar). Guard test `V24.1` scans every string literal in `src` (simulator excepted). Tests V24.1, V24.2.

### Errors (GAP-03) — field errors in any language; the package's error rules for any transport
Additive / fix.
- `fieldErrorsFromFrappeError` (used by `FrappeFormView` on a failed save) maps a `MandatoryError` /
  `LinkValidationError` to its fields when the server answers in Arabic (or any language): after the English phrases,
  a language-neutral pass uses the error class and Frappe's own message shapes (": {label}" ending, "#{idx}" for a child
  row, "{label}: {value}" items; a label inside a longer one — "Customer" in "Parent Customer: X" — is not a hit of its
  own). English results are unchanged. Tests E03.1–E03.3b, E03.7.
- `frappeResponseError(status, body)` (`@solvfast/ui/frappe`): the default transport's failure rule as a function —
  `FrappeError` (`kind`, `excType`, `messages` with the server HTML, `_error_message` first on 403, `session_expired` →
  401) or `null`. For a host that keeps its own `fetch`. Test E03.4–E03.5.
- `createFrappeClient({ searchParams })`: query parameters on every request URL of the default transports (calls,
  downloads, uploads), e.g. `() => ({ _lang })`; never in the body. Without it URLs are unchanged. Test E03.6.

### Theme (GAP-15 / E-07) — "Automatic (system)", opt-in
Additive. `ThemeProvider` keeps a theme **preference** — `ThemePreference = "light" | "dark" | "auto"`; "auto" follows the
operating system's `prefers-color-scheme`, also when it changes later. `useTheme()` adds `themePreference` /
`setThemePreference`; `theme` / `isDark` stay the resolved light / dark. `defaultTheme` and the controlled `theme` accept
"auto"; new `onThemePreferenceChange(preference)` (e.g. to save it on the User); `onThemeChange` still gets light / dark.
A stored "auto" is honoured. `Navbar` / `AppShell` `showThemeToggle="with-auto"` opens a menu Light · Dark · Automatic;
`true` (default) is the old toggle. Without a stored "auto" nothing changes (the OS theme is read once, as before). New
messages `themeLight`, `themeDark`, `themeAuto` (en, ar). Tests TA.1–TA.4.

### Traceback for developers (GAP-16 / D-08), opt-in
Additive. `FrappeError.traceback` (and `FrappeErrorInfo.traceback`): the server's full traceback(s) from `exc`, which
Frappe sends only when System Settings allow tracebacks. `FrappeProvider developerMode` (default off; an outer
provider's value is inherited, `false` turns it off below): `FrappeErrorState` then offers **Show traceback** — a dialog
(`FrappeTracebackDialog`, exported) with the text as plain text (never HTML) and **Copy**. Without `developerMode`, or
without a traceback from the server, nothing is rendered. New messages `feShowTraceback`, `feTracebackTitle`,
`feTracebackNote`, `feCopy`, `feCopied` (en, ar). Tests TB.1–TB.4.

### Form (GAP-10: A-02, A-08, A-18), all opt-in
Additive.
- **Live `collapsible_depends_on`** — `FrappeFormView` / `FrappeForm` / `SayrRecordPage` `liveCollapsible`: a section
  with a `collapsible_depends_on` opens / closes when its condition's result changes while editing (Desk's
  `refresh_dependency`); a manual toggle holds until then. Default: evaluated at load and after a save (0.10.0). G10.1–2.
- **Grid bulk edit (CSV)** — `gridBulkEdit` (or `FrappeFormServices value={{ gridBulkEdit: true }}`): a Table field with
  `allow_bulk_edit` shows **Download** (Desk's template: title, labels, fieldnames, descriptions, two notes, `------`,
  then the rows; dates ISO) and, when rows may be added and deleted, **Upload** (replaces the rows, as Desk's
  `clear_table` + `add_child`; Int / Check / Float / Currency converted; more than 5000 rows refused; a file without
  this table's columns refused; when a `before_<table>_remove` handler keeps rows nothing is added — an upload replaces,
  never appends; uploaded rows are saved like typed ones). Exported helpers `gridTemplateCsv`, `parseGridCsv` (module `FrappeChildTable`). New
  messages `grid*` (en, ar). G10.3–6, G10.5b.
- **E-mail recipients and preview** — `FrappeEmailComposer searchRecipients="contacts"` searches
  `frappe.email.get_contact_list` as Desk's composer does; `contactRecipientSearch(api, { pageLength, extraFilters })`
  and `CONTACT_LIST_METHOD` exported. `EmailComposer preview` / `FrappeEmailComposer preview`: a **Preview** of
  recipients, subject and the sanitized message. Through the record menu: `menu={{ emailProps: { searchRecipients:
  "contacts", preview: true } }}`. New messages `email*` (en, ar). G10.7–8.

### Field types (GAP-10 / A-01), opt-in
Additive. `FrappeFormView` / `FrappeForm` / `SayrRecordPage` `fieldTypeParity` (or `FormServices.fieldTypeParity`):
**Copy** on Code / JSON / HTML Editor / Markdown Editor; JSON that does not parse is flagged ("Not valid JSON",
`aria-invalid`; the value is kept, like Desk's soft checks); **Edit / Preview** for Markdown Editor and HTML Editor (the
preview goes through the comment sanitizer; Markdown through the new dependency-free `markdownToHtml`, which escapes raw
HTML); **Show / Hide** for Password. Read-only rendering and the default (off) are unchanged. New messages `ftx*`
(en, ar). Tests G10F.1–5.

### SLA countdown (GAP-07 / G-07), opt-in
Additive. `SayrRecordPage slaCountdown` (`true` or `{ atRiskRatio, atRiskSeconds, tickMs, now }`): each open target
of a **running** clock shows the time left ("2 h 15 min left") or "Overdue by …", ticking (default every second); a target
is **At risk** (warning style, `data-sla-at-risk`) when its time left is at most `atRiskSeconds` or at least
`atRiskRatio` of the policy's target time is used — the host gives the threshold. Paused / fulfilled clocks and met
targets show no countdown. Due times are read in the site's system time zone (`formatContext.timeZone.system`) through
the new `systemTimeToEpoch(value, zone)` (`@solvfast/ui/frappe` services). Default: off. Messages `sla*` (en, ar).
Tests SP.sla.1–4.

### Record page extras (GAP-08: A-15, A-19, B-03, B-04, B-05, B-07, B-10), opt-in
Additive. `SayrRecordPage railExtras` (`SayrRailExtras`, exported from `@solvfast/ui/sayr`), each off by default and
hidden where the DocType lacks the feature or the user the right:
- cards after the built-in ones (hideable under Customize sections): `tags` (FrappeDocTags; add / remove with `write`
  only; `{ addMethod, removeMethod }` routes them through an app's wrapper), `share` (FrappeSidebarShare; the `share`
  right), `followers` (Followed By with Follow / Unfollow — `frappe.desk.form.document_follow.get_follow_users` /
  `update_follow`; only for `track_changes` DocTypes; says so when the server did not follow), `seenBy` (`_seen` users,
  `track_seen`; the View Log count, `track_views`), `likes` (FrappeSidebarLikes);
- in the header: `website` ("See on Website" for a published website generator — FrappeFormView's rule, exported as
  `websiteRoute`) and `headerImage` (Change / Remove the record's image, saved at once; `image_field` + `write`; off
  while the form has unsaved changes).
An app card with the same id wins. `FrappeDocTags` takes `addMethod` / `removeMethod` (and `TagVars.method`).
Exported: `FOLLOW_USERS_METHOD`, `UPDATE_FOLLOW_METHOD`, `seenUsers`, `websiteRoute`. Messages `rx*` (en, ar).
Tests SP.rx.1–4.

### Realtime (GAP-04 / GAP-17: C-10, D-05, D-11, D-12), opt-in
Additive. No new dependency: the app brings the socket.
- `createSocketRealtime(socket)` also delivers named events — `on(event, listener)` (`progress`, `notification`,
  `msgprint`, `task_progress`, …; one socket listener per event) and `subscribeTask(taskId)` (Desk's `task_subscribe`,
  re-joined on reconnect). `RealtimePort` is unchanged; the additions are the optional `RealtimeEventsPort`
  (`RealtimeHub` = both; `hasRealtimeEvents(port)`).
- `createManualRealtime()`: the same hub fed by the host (`emit(event, data)`) — for an app without socket.io-client, a
  polling / SSE relay or tests.
- `FrappeProvider realtime`: the default port of every `FrappeListView` (`list_update` → reload) and `FrappeForm`
  (`doc_update` → refresh a clean form; on a dirty one the existing "modified after you opened it" banner with Reload —
  D-05) below that is given none. Default: none.
- `useFrappeProgress` / `FrappeProgressDialog` (D-12): `frappe.publish_progress` (`{ percent }` or `{ progress: [n,
  total] }`), for the user, a document's room or a task; closes on completion. `progressOf` exported.
- `useFrappeNotifications({ limit, pollMs, onOpen })` (D-11): Frappe's Notification Log (`get_notification_logs`,
  `mark_as_read`, `mark_all_as_read`), re-read on the realtime `notification` event; `.panel` fits `AppShell` /
  `Navbar` `notifications`. `notificationHref(log)` gives Desk's target. Also `useFrappeRealtime`, `useRealtimeEvent`.
New message `rtProgress` (en, ar). Tests RT.1–RT.7 (fake socket / fixture backend; no socket.io session has run).

### List bulk and saved filters (GAP-09), opt-in unless marked
Additive.
- `FrappeBulkOptions.exclude` (never offer these, after `only`), `.rights` (an extra right per action on top of Desk's
  rule — e.g. `{ assignment_rule: "write" }`, the Apply-Assignment-Rule guard Sayr Studio needs), `.labels` (entry
  labels), `.chunk` (`true` or `{ delete, update }`): Delete in batches of ≤ 10 then a read-back of what still exists
  (`bulkDeleteChunked` — the failures are named, `BulkOutcome.checked`), Edit / Submit / Cancel in batches of ≤ 19
  (`bulkSubmitCancelOrUpdateChunked`, failed names merged); nothing queued.
- Bulk Print: with `FrappeProvider realtime` carrying named events and no `print.subscribeTask`, a background print
  waits for `task_complete:<task_id>` through it (`printTaskSubscriberOf`).
- `createFrappeSavedFilters({ doctype, legacyLocal })`; `FrappeListView serverStorage` now passes its DocType, so
  `List Filter.reference_doctype` is the DocType even when the page sets its own `viewKey` (**fix**: 0.10.0 wrote the
  view key there), and `serverStorage.legacyLocal` also lists this browser's earlier filters (read-only, removable).
Tests B9.1–B9.6.

## 0.11.0-dev.6 — A list no longer waits forever for its own state

Fix. `FrappeListView` (`useFrappeList`) asks for rows only once the list has reported its state (filters, sort, page,
visible columns). A report that came while the DocType was still loading was dropped, and the list reports only when
its state changes, so the rows were sometimes never asked for: the skeleton, then "This is taking longer than usual",
and Reload could stop at the same place. The last report is now kept and used as soon as the DocType is known.
Test: `LV.slow.3`.

## 0.11.0-dev.5 — A list that keeps loading asks again, then offers Reload

Fix. `FrappeListView` (`useFrappeList`) could show its loading skeleton until the page was refreshed when a request
went unanswered. Now, still loading after 3 s (`LIST_RETRY_MS`), it cancels what is still fetching (meta, list
settings, rows, count) and asks again; still loading after 6 s (`LIST_SLOW_MS`), the skeleton gives way to "This is
taking longer than usual." with **Reload**, which drops the list's requests and remounts it (as a page refresh would),
keeping the meta and settings that did load. New messages `listSlow`, `listReload` (en, ar). Tests LV.slow.1, LV.slow.2.

## 0.11.0-dev.4 — Each section saves itself (sectionEdit, editScope "section")

**Behaviour change.** A record page read first (`sectionEdit`, `editScope` "section", the default) now works like the
CRM reference's Tickets / Deals cards: one section is open at a time, and its header has **Cancel** and **Save** (Update
on a submitted document) and, after a change, **Not saved**. The toolbar no longer shows Save or the Not saved tag
(Submit, Amend and the workflow's actions stay). Opening another section while the open one has unsaved changes asks
Save / Discard / Keep editing (`UnsavedChangesDialog`). With one section open, its Save saves that section's changes
only. `editScope` "record" is unchanged. Tests RE.dirty.1, .3, .5, .6, .8 and RP.view.2.

## 0.11.0-dev.3 — The record page tells the host when a rail change is saved

Additive. `SayrRecordPage` takes `notify(message)`: after a lifecycle move, an assignment change or a playbook step (each
saved at once) it is called with "Saved", for the host's toast. Test RP.lifecycle.4.

## 0.11.0-dev.2 — `oneForm` keeps the app's `fieldFilter`

Fix. `SayrRecordPage` with `oneForm` replaced the app's `fieldFilter` with its own (drop the tab breaks), so a field the
app left out still showed. Both apply now. Test RP.view.7.

## 0.11.0-dev.1 — The record header no longer repeats who created the record

Visual. `SayrRecordPage`'s header card no longer shows who created the record and when: the rail's footer card shows it
(with who last edited it), so it is not repeated (message `rpCreatedOn` removed). Test RP.header.2.

## 0.10.0 — one line again: the 0.9.0 release and the 0.7.x line, consolidated (2026-11-18)

The published **0.9.0** with the 0.7.x `main` line (**0.7.0-dev.23 … dev.36**, never published) merged into it (a true
merge: both histories are kept), then the conflicts and duplicates resolved. Every export and component prop of 0.9.0
is still there (`npm run check:api` against `api/0.9.0.json`: 0 removals); the breaking changes below are behavioural
or type-level. Gates: typecheck, check:boundaries, check:api, the full vitest suite of both lines.

### BREAKING (relative to 0.9.0)
- **"View full lifecycle" opens the lifecycle diagram in place** (`LifecycleGraphDialog`) on `SayrRecordPage` and
  `SayrNewRecordPage`, instead of opening Sayr Studio in a new tab. A host that passes `lifecycleHref` keeps 0.9.0's
  new-tab link (deprecated, below). Needs a Sayr server sending `initial_state` / `transitions` (sear_product b45f539
  and 3fc2461); with an older server the dialog shows the states without arrows.
- `FrappeTypeForm` `designer(typeDoctype, ctx)`: `typeDoctype` is now `string | null` (null: a new type, designed on its
  creation page with `ctx.newType`). Strictly typed callers accept `null`.
- `SayrRecordPage` / `SayrNewRecordPage` `extraCards`: a card whose `id` is a built-in card's (`notes`, `attachments`, …)
  replaces that card in its place (0.9.0 kept the built-in).
- `SayrRecordPage` leaves out the Lifecycle, SLA and Playbook cards when the record's DocType has no lifecycle deployed
  (0.9.0 showed them with "No lifecycle / No SLA / No playbook").
- `workflowLifecycle()` gives Frappe Workflow states a phase: submitted (doc_status 1), cancelled (2) and terminal
  states are `closed`, the others `open` (0.9.0: all `open`). A closed Danger or unstyled state carries a colour for
  `lifecycleTone`. Hosts that drew every Frappe state as open see closed icons and tones.

### Deprecated (removed in 0.11.0 unless stated)
- `lifecycleHref` on `SayrRecordPage` and `SayrNewRecordPage`, and the `defaultLifecycleHref` export
  (`@solvfast/ui/sayr`). Passing `lifecycleHref` keeps the 0.9.0 link and logs one console warning in development.
- `RecordRailCard` in `@solvfast/ui/sayr` (alias of `SayrRailCardId`) and `RecordHeaderCard` `variant="crm"` (alias
  of `"page"`): removed by 1.0.

### Added
- From the 0.7.x line (entries below): translated link DocTypes (`FrappeProvider` `translatedDoctypes`); the type form
  designed on its creation page and wizard-mode step moves; **`SchedulingCalendar`**; rail extra cards with `title` /
  `action`; **record page tabs** (`pageTabs`, `pageTab`, `onPageTabChange`, `RecordPageTab`); `headerLine` /
  `headerActions` and `RecordHeaderCard` `nameAction` / `subtitle` / `actions`; **`viewFirst`** with section editing
  (`FrappeForm` `sectionEdit`, `UnsavedChangesDialog` in `./frappe`); the in-page lifecycle diagram
  (`LifecycleGraphDialog`, `LifecycleGraphData`, `LifecyclePathStep` in `./sayr`).
- **`editScope?: "section" | "record"`** on `SayrRecordPage` (with `viewFirst`) and `FrappeForm` / `FrappeFormView`
  (with `sectionEdit`). `"section"` (default): each section's own Edit / Cancel. `"record"`: one **Edit** by the
  record's name (`data-record-edit`) opens every editable section; Save and one **Cancel** (`data-record-cancel-edit`);
  no section buttons. Same mechanism, same read view. `header` may be `(ctx: FrappeFormHeaderContext) => node`.
- **`stateInHeader?: boolean`** on `SayrRecordPage`: default on only when the record has a Sayr lifecycle.
- **Lifecycle: one model, two renderers.** `LifecycleGraphView` (core, dependency-free SVG; the 0.7.x `LifecycleGraph`
  component, renamed) draws the core `LifecycleGraph` model: `graph`, `initial?`, `currentLabel?`, `labels?`, `dir?`,
  `className?`. `layoutLifecycle(graph, initial?, { rtl? })` returns the placed states and routed edges
  (`LifecycleLayout`, `LifecycleLayoutNode`, `LifecycleLayoutEdge`). `LifecycleFlow` (`./lifecycle-diagram`, React Flow)
  draws the same model. `LifecycleGraph` nodes may carry `meta` / `metaTitle` (additive).
- `FrappeWorkflowActions` `hideCurrent` (compact: no state badge — the page shows the state elsewhere).
- Type `SayrNewType` exported from `./sayr`. Messages `lcDiagram`, `lcTransitions`, `lcTransitionItem`,
  `lcTransitionItemPlain`, `lcReached`, `rpEdit`, `rpCancelEdit`.
- `npm run check:api` / `api:report`: the public API report and its check against the published 0.9.0.

### Changed / fixed
- **Opening a section is not a change**: Not Saved, an enabled Save, `onDirtyChange(true)`, the leave guard and the
  "modified after you opened it" banner react only to a changed value (0.7.0-dev.35 marked the form dirty on opening).
  A clean refresh just updates the values; Reload of a newer copy also updates what Cancel puts back.
  While a section is open and nothing has changed, Save is **held**: shown and clickable (`data-primary-held`), never
  disabled — pressing it right after typing commits the field and saves on that first press; with nothing changed it
  just closes the open sections (no request).
  While held, an invisible, unannounced placeholder keeps Not Saved's place, so the first change does not move Save on
  a narrow, wrapping toolbar (a press landing there was lost on phones).
- `SayrRecordPage` no longer hides a Frappe Workflow's or a status field's state on records without a Sayr lifecycle
  (0.7.0-dev.35 showed it nowhere); while the record page loads, the toolbar state never flashes on a lifecycle record.
- Read view: Desk's column order kept, description-list semantics, theme-token icon tiles, no capitals or letter-spacing
  on Arabic labels.
- **`SayrRecordPage surface`** (new, opt-in): `"glass"` gives the page the record page's glass surfaces and makes the
  header card and the section cards the rail cards' pane (light: white with rim and shadow; dark: airy glass). Default
  `"plain"`: unchanged (the root keeps its classes; glass.css's new rules are all scoped to `sf-sayr-record-glass`).
- `AssignDialog` ("Add to ToDo"): a long user name or e-mail no longer widens the dialog past its edge (the row label,
  its description, the picked chips and the dialog body shrink and truncate; was 49 px over at 1440 and 171 px at 390 on
  Sada); a Latin e-mail on an Arabic page is cut at its end.
- Section cards: an unlabelled section after the first is titled from its own visible fields ("Lifecycle · Status Since";
  translated), so two cards never both read "Details" (the first unlabelled section stays "Details"); a section's Edit
  button is named with its title.
- `SayrRecordPage`: the two fields Sayr's deployment adds to a lifecycle DocType (`sear_lifecycle` "Lifecycle",
  `sear_state_since` "Status Since") read in the UI language when the site has no translation of them (ar: "دورة الحياة",
  "الحالة منذ"), so the card titled from them is not English on an Arabic page. A site translation, or a label the site
  renamed, is used as is.
- `LifecycleGraphView`: mirrors in right-to-left languages (was forced left-to-right), a text alternative (hidden list
  of transitions, each state's progress; en / ar), self-transitions drawn as loops, arrow-head ids unique per graph.
- `LifecycleDiagramDialog` (and so `LifecycleGraphDialog`): closing it gives focus back to the button that opened it, as
  the package's other dialogs do (Radix alone dropped it on `<body>` when there is no `DialogTrigger`).
- `LifecycleGraphView`: an arrow's label keeps off the Current badge and the done tick at a state's top end corner; a
  self-loop's label starts just past the card's end edge (on the current state it sat on the badge).
- A new type's first save no longer brings the DocType's hidden fields back into the arranged order.
- Arabic: wizard steps "Move earlier / Move later" said forward / back (the inverse) — now «نقل لموضع أسبق» /
  «نقل لموضع لاحق»; the History tab is «سجل النشاط» («السجل» means "record" across the DS).
- Messages: the duplicate `lcPhase*` keys of the 0.7.x line are removed (0.9.0's wording kept).
- Tests: the second `FD.ui.7d` is renumbered `FD.ui.7f`.

### Migration
- **From 0.9.0:** no code change needed. Check the behaviour changes above (lifecycle dialog; Lifecycle/SLA/Playbook
  cards on DocTypes without a lifecycle; Frappe Workflow phases). To keep linking to Sayr Studio for now, pass
  `lifecycleHref={defaultLifecycleHref}` (deprecated).
- **From 0.7.0-dev.23 … dev.36 (the 0.7.x line):** you also get the 0.8.0 / 0.9.0 changes since 0.7.0-dev.22 (see 0.8.0
  and 0.9.0 below), notably: `LifecycleBar` and `FrappeWorkflowActions variant="steps"` / `currentMarker` /
  `showCurrentEntry` are gone (use `variant="rail"` — read-only unless `applyFromRail` — or `"actions"`); new default
  form behaviour (shortcuts Ctrl/⌘+P/E, Shift+D; fields locked while saving; the "modified after you opened it"
  banner). The 0.7.x `LifecycleGraph` component is now `LifecycleGraphView` and takes the model (`graph`).
  `viewFirst` hosts that relied on dev.32's one Edit pass `editScope="record"`.
- **Sayr server:** sear_product with b45f539 (record page: `initial_state`, `transitions`), 3fc2461 (type preview) and
  61e1308 (`new_type_deployment`, `target_fields[].hidden`).

## 0.7.0-dev.23 … 0.7.0-dev.35 — the 0.7.x `main` line, folded into 0.10.0 (never published)

These builds were made on `main` after it diverged from the 0.8.x/0.9.x line at 0.7.0-dev.22 (e26ab97). As SemVer
pre-releases of 0.7.0 they sort **below** the published 0.7.0; 0.10.0 supersedes all of them. Two labels were used for
two different builds each: **dev.33** (7afb046, then 108f768 — the LifecycleGraph arrow-routing fix) and **dev.35**
(ceb058e, then 86cba02 — the read view as the CRM reference). Their entries are kept as written.

### 0.7.0-dev.36 — The form designer names the Sayr Platform Administrator role

Patch (main 67ec684, merged into 0.10.0). `createSayrFieldDesignerAdapter`'s refusal (403) says "Designing this form
needs the Sayr Platform Administrator role.": Sayr's roles are named Sayr, no longer Sear. The Arabic text is unchanged
(منصة سير). Test FD.sayr.5.

### 0.7.0-dev.35 — A record is edited section by section; the state shows once; an unsaved-changes dialog

Visual. `FrappeFormView` / `FrappeForm` `sectionEdit`: a saved record reads until a section's own **Edit**, which opens
that section only, with its own **Cancel** (that section's saved values back); an open section counts as not saved
(Not Saved tag, Save); Save saves every open section and closes them; a field to fix opens its section.
`SayrRecordPage viewFirst` now uses it: **BREAKING** (small) the one Edit beside `#name` and the toolbar's Cancel are
gone (`data-record-edit`, `data-record-cancel-edit`, messages `rpEdit` / `rpCancelEdit`).
`stateInHeader` (`SayrRecordPage` always): the toolbar's state tag and the workflow bar's state badge are left out, the
header card shows the state (`LifecycleBar` / `FrappeWorkflowActions` `hideCurrent`).
New `UnsavedChangesDialog` (`@solvfast/ui/frappe`): Save and leave / Discard / Keep editing, for a host's router guard.
The read view is the CRM reference's: with `sectionEdit` each section is a card (icon tile, title, Edit / Cancel) and a
section that reads shows its fields as rows (an internal read row: an icon tile by field type, the label small and
upper-case, the value under it, "— Not provided" when empty), two to a line; help texts show only while editing.
*(0.10.0: the read row is internal, not exported; 0.10.0 keeps Desk's column order, uses a description list and no
upper-case on Arabic labels.)*
Tests RP.view.1–4, UC.1–2.

### 0.7.0-dev.34 — A record's view shows its blank fields; no lifecycle cards where no lifecycle is deployed

Visual. `FrappeFormView viewOnly` (and `SayrRecordPage viewFirst`) keeps a blank field it could edit, read and empty,
so its label stays and a section keeps its columns; before, it was hidden, and a section showed a lone field on one
side. `SayrRecordPage` leaves out the Lifecycle, SLA and Playbook cards when the record's DocType has no lifecycle
deployed (a contact, an organization) instead of saying "No lifecycle / No SLA / No playbook". Test RP.lifecycle.2.

### 0.7.0-dev.33 — View full lifecycle opens the whole diagram in a dialog

**BREAKING** (small): `SayrRecordPage` / `SayrNewRecordPage` `lifecycleHref` and `defaultLifecycleHref` are removed:
"View full lifecycle" no longer opens Sayr Studio in a new tab. It opens `LifecycleGraphDialog`: every state and
transition (Sayr's `record_state` / `type_preview` now send `initial_state` and `transitions`), the record's current
state, the states it passed with who and when, and the path taken in the success colour; "<type> lifecycle ·
<lifecycle>", "<record> · currently <state>". A new record's preview opens its type's lifecycle the same way.
Additive: `LifecycleGraph` (a dependency-free layered diagram with arrows, labels and + / − / fit) and
`layoutLifecycle`; `RecordPageData.lifecycle.initial_state` / `transitions`, `LifecycleGraphData`. Messages
`lcPhaseOpen`, `lcPhaseOnHold`, `lcPhaseClosed`, `lcZoomIn`, `lcZoomOut`, `lcFit`, `rpLifecycleOf`, `rpCurrently`.
Tests RP.lifecycle.3, RP.new.2.

### 0.7.0-dev.32 — A record page can open view-first, with Edit; the header takes a key line and buttons

Additive. `SayrRecordPage viewFirst`: the record's fields open read-only (blank ones hidden, as Desk does) with no Save;
**Edit**, beside the record's code, makes them editable with **Cancel** and **Save**, and a Save or a Cancel (which
drops what was typed) goes back to the view. `headerLine` (a key line under the title, or a function of the record) and `headerActions` (the app's
buttons at the end of the header card). Underneath: `FrappeFormView` / `FrappeForm` `viewOnly` (every field read, no
Save / Update nor Ctrl+S; workflow actions and the menu stay) and `RecordHeaderCard` `nameAction`, `subtitle`,
`actions`; the header card shows the record's photo (its
DocType's `image_field`) instead of its initials; `renderField` is told the field's `status` ("Read" in the view), so an app-drawn field can read too. Messages `rpEdit`, `rpCancelEdit`. Tests RP.view.1–3.

### 0.7.0-dev.31 — The type form designer leaves hidden fields out

A type's own hidden fields (a system link, a derived title) are no longer shown on the designer's canvas as locked
fields: nobody places them. They stay out of the saved order too, and Sayr keeps them after the arranged fields.
A field added in the designer and set hidden stays on the canvas. Test FD.sayr.9.

### 0.7.0-dev.30 — A new type's form keeps the fields its DocType was made with

Fix. A new type is made with more than its shared fields (e.g. the SLA section its Configuration deploys), which its
design could not show; a step added after the shared block was then anchored inside them and refused. Its Save now reads
the made form first and places those fields after the shared block, before the form's own rows. *(0.10.0: hidden made
fields stay out, as on load.)*
FD.sayr.8 covers it.

### 0.7.0-dev.29 — A new type's form is designed on its creation page

Additive for apps; one signature widens. jsdom tests only. Needs Sayr's `deployments.new_type_deployment`.

- `FrappeTypeForm`'s `designer` is called for a new type too, with `typeDoctype` `null` and `context.newType`
  (`{ parent, doctype() }`): the designer starts from the family's shared fields (locked, movable) and Wizard mode, and
  the same Save creates the type, then saves the form onto the DocType it made. `designer`'s first argument is now
  `string | null` (**BREAKING** for a host typed `(doctype: string) => …`).
- `SayrFieldDesigner` takes `doctype: string | null` and `newType`; `createSayrFieldDesignerAdapter(api, target)` takes a
  DocType or a `SayrNewType`. Tests FD.sayr.8, FAM.screens.6.

### 0.7.0-dev.28 — SayrRecordPage: a page tab keeps what was just typed

Fix. A page tab opens on mouse-down, before the focused field loses focus and commits what was typed; the form's body
then left with it and the edit was lost. The tab now takes focus off the field first. Test RP.tabs.3.

### 0.7.0-dev.27 — SayrRecordPage: page tabs (About, History, the app's own)

Additive (a page given no `pageTabs` is unchanged). jsdom tests only.

- `SayrRecordPage` takes `pageTabs` (`RecordPageTab`: `{ id, label, icon, render(doc) }`): a full-width tab bar under the
  header card, **About** (the form, its own tab bar below), **History** (`FrappeTimeline`: comments and changes), then
  the app's tabs (rendered only while open). `pageTab` / `onPageTabChange` let the app open one (e.g. from a rail card).
  The form stays mounted while another tab is open, so unsaved edits are kept.
- `FrappeFormView` / `FrappeForm`: `pageTabBar` (under `header`) and `pageTabPanel` (shown instead of the form's tab bar
  and fields while set).
- Messages: `rpAbout`, `rpHistory`, `rpPageTabs`. Tests RP.tabs.1–2.

### 0.7.0-dev.26 — SayrRecordPage: an app card can replace a built-in card, with a title and an action

Additive (nothing changes for an app that passes no such card). jsdom tests only.

- `RecordRailExtraCard` takes `title` (the card's header, e.g. with a count; `label` stays its Customize sections name)
  and `action` (beside the title, e.g. an Add button).
- An app card whose `id` is a built-in card's (`assignment`, `sla`, `playbook`, `tasks`, `notes`, `attachments`) replaces
  that card in its place; `railOrder` no longer lists it twice. `SayrNewRecordPage` keeps the built-in preview.
- Test RP.cards.6.

### 0.7.0-dev.25 — SchedulingCalendar: guests' events on one grid, a meeting's time picked on it

Additive (new component; nothing else changes). jsdom tests only.

- `SchedulingCalendar` (Core, `src/calendar/`): every guest's events on one shared Day / Week time grid (side by side
  where they overlap, in the guest's colour, "Busy" without a title) or a Month grid of chips ("+N more"); the meeting
  being scheduled (`proposal`) on top in the primary colour. Click a slot, drag across slots, drag the proposal or its
  bottom edge, or use the arrow keys on it (Shift resizes): each gives a new slot snapped to `slotMinutes` through
  `onProposalChange` only. A month day click keeps the proposal's times and opens Day view. Toolbar (Today, previous /
  next mirrored in RTL, range, Day | Week | Month, Working hours only), a legend and a resizable height (pointer and
  keyboard). View, date, working-hours switch and height are controlled or not. docs/components/scheduling-calendar.md.
- Slot helpers: `toLocalDate`, `slotFromDrag`, `moveSlot`, `resizeSlot`, `shiftSlot`, `slotOnDay`; types `ScheduleGuest`,
  `ScheduleEvent`, `ScheduleSlot`, `ScheduleView`, `SchedulingCalendarProps`, `SchedulingCalendarLabels`.
- Messages (`messages-ws/schedule.ts`): `schedToday`, `schedPrev`, `schedNext`, `schedDay`, `schedWeek`, `schedMonth`,
  `schedView`, `schedWorkingHoursOnly`, `schedBusy`, `schedMore`, `schedLegend`, `schedProposal`, `schedProposalHint`,
  `schedResizeProposal`, `schedResizePanel`, `schedGrid`.

### 0.7.0-dev.24 — Wizard mode: steps move, turning it off asks first

Hosts that pass `FieldDesigner`'s `wizard` / show family records. jsdom tests only.

- `FieldDesigner` with wizard mode on: a step the author added moves to another place, with all its sections and
  fields: drag it onto another step, or select it and use Move earlier / Move later. The first step (the form's
  standard fields) stays first. *(0.10.0 note: the `moveTab` layout helper is internal — not exported from the package.)*
- Turning wizard mode off when the author added steps asks first ("Turn off Wizard mode?"); Turn off merges their
  sections into one form in step order, Cancel keeps the steps.
- The Wizard mode help reads "Split the form into ordered steps, shown one after another when a record is created."
- `FrappeNewFamilyRecord`: a wizard type's creation page says "Step N of M" above its stepper.
- Messages: `fdMoveStepEarlier`, `fdMoveStepLater`, `fdConfirmMergeTitle`, `fdConfirmMergeBody`, `fdConfirmMergeAction`,
  `famStepOf`; `fdWizardHint` reworded.

### 0.7.0-dev.23 — links show translated DocTypes in the UI language

Additive. jsdom tests only.

- `FrappeLinkField`: a Link to a translated DocType (Desk `boot.translated_doctypes`, e.g. Country) shows its value
  and its search results translated (`__()` of the name, from the provider's translations), as Desk's link control does.
  Other DocTypes keep the name or the title.
- `FrappeProvider` / `FrappeSettings` `translatedDoctypes`; `readFrappeBoot` reads `translated_doctypes` from the page
  boot (`FrappeBoot.translatedDoctypes`).

## 0.9.0 — 2026-11-15

Stable release of the 0.9.0 line (owner-approved). **0.9.0 is the verified 0.9.0-dev.3 source**: the only changes are
the version (`package.json`, the root entries of `package-lock.json`) and this entry. Additive — no 0.8.0 export changed
or was removed; the public API is the dev.3 API, names unchanged (owner decision). The detail is in the dev.1–dev.3
entries below.

- **Type configuration page** — `TypeConfigPage` and its parts; the field library in two modes (**All fields**,
  **Selected fields**); import and label rules (`planFieldImport`, `typeFormConflicts`, `typeSaveBlock`, …). No default
  page subtitle or section description. docs/components/type-config.md
- **Form builder** — `FormBuilder` (wizard steps, sections side by side, 1–4 field columns, 28 field types, every
  Field Library property, locked standard fields, drag and drop with keyboard / panel alternatives, interactive canvas
  previews that are never saved), `FieldTypePicker`, `FormFieldInspector`, `FieldLivePreview`, the field-type registry
  and a pure model. `TypeFormSection builder` renders it. docs/components/form-builder.md
- **Glass** — the record page's surface rules also apply inside `TypeConfigPage` and `FormBuilder` (no new values).
- **Docs** — `CONSUMING.md`: a `PageHeader` subtitle inside `AppShell` is its own strip; only for content the design has.

Upgrade from 0.8.0: no change needed. Verified: CRM Lead / Deal / Task Type pages migrated in the lab and compared with
0.8.0 behaviour; drag and drop verified in Chromium (Firefox / WebKit not available in the lab — every drag action also
has a panel / keyboard path).

## 0.9.0-dev.3 — form builder: interactive previews, moving without dragging (Core, additive)

- **Interactive canvas previews** (`FormBuilder interactivePreviews`, default on): each field on the canvas is its real
  control to try — type, pick, tick, rate, format text — as in the Field Library builder. What is entered there lives
  only in the preview (`FieldLivePreview`): it starts from the field's default value, starts over when the type or the
  default changes, and has no way to change the field or the form; configuration stays in `FormFieldInspector`, whose
  panel says so. `interactivePreviews={false}`: the decorative previews of 0.9.0-dev.2.
- **Moving without dragging** (any browser, keyboard): a field's panel has **Move to** (section, column); a section's
  panel has **Move to step** (wizard) and **Place beside** (another section of its step, or its own row). Together with
  the Arrow / Alt + Arrow handles, every drag action has a non-drag path.
- Field and section handles are focusable `role="button"` spans (Enter / Space select, arrows reorder): Firefox starts no
  drag from a draggable `<button>`.
- Messages: `fbPreview*`, `fbMove*`, `fbPlaceBeside`, `fbOwnRow`, … (en + ar).

## 0.9.0-dev.2 — the form builder (Core, additive)

The type form builder of the SOLV FAST Field Library / CRM type pages, extracted as a package capability and plugged
into the type configuration page. docs/components/form-builder.md

- **`FormBuilder`** — steps (wizard mode: add, rename, icon, show-when condition, reorder by drag or Alt + Arrow, move
  sections onto a step, delete with "move sections to…" or delete), sections (add at the end or between, rename,
  description, 1–3 field columns — 4 with `advancedFieldTypes` — side by side in rows of up to 3 by dropping on an edge,
  collapsible / starts collapsed, reorder by drag or Arrow keys, delete with "move fields to…" or delete — standard
  fields are always rescued), fields (add into a column, move between sections and columns, reorder by drag or Arrow
  keys, full width, delete; standard `core` fields locked with `lockCore`), empty-step warning. Controlled
  (`value` / `onChange`, `{ wizard, steps }`), glass surfaces (`sf-form-builder`).
- **`FieldTypePicker`** ("Add a field") — the 28 Field Library types in 9 groups with icons, names and descriptions
  (en / ar), search; Table and Display Value with `advanced`. Registry `FORM_FIELD_TYPES` (capabilities per type),
  `FORM_FIELD_GROUPS`, `fieldTypeInfo`, `pickFieldTypes`, `tableColumnTypes`.
- **`FormFieldInspector`** — the property sections each type takes: Basics (title, helper, placeholder / search hint,
  required, type-aware default value), Value from, Table (rows source, columns: type, user-entered / derived, options,
  one nested level), Choices (options; Arabic labels and live sources with `advanced`), Link target (object, inline
  "Limit the records shown" rules), Validation (unique, max length, min / max), Conditions (show / required / read-only
  when), Auto-fill, Display (list view, print, closed, filter, search, bold, hidden, read only, translatable).
- **App data in, no app code**: `linkTargets`, `sources`, `stepIcons`, `renderCondition`, `renderTitleInput`,
  `renderFieldProperties`, `renderSectionProperties`, `labels`.
- **Model** (pure, exported): `newFormField`, `newSection`, `newStep`, `normalizeForm`, `setWizard` / `enableWizard` /
  `disableWizard`, `addSection`, `deleteSection`, `moveSection`, `placeAside`, `setSectionColumns`, `nudgeSection`,
  `addField`, `removeField`, `updateField`, `moveField`, `nudgeField`, `addStep`, `updateStep`, `reorderStep`,
  `removeStep`, `rowGroups`, `rowCountOf`, `maxFieldCols`, … and the types `FormBuilderValue` / `FormBuilderStep` /
  `FormBuilderSection` / `FormBuilderField`.
- **`TypeFormSection builder`** renders the builder; its wizard switch drives it. `TypeWizardToggle` = `WizardToggle`.
- **Glass**: the record page's surface rules (glass.css, from styles/src/sf-record-page.css) now also apply inside
  `TypeConfigPage` (`sf-type-config`) and `FormBuilder` (`sf-form-builder`) — the CRM's surfaces in both themes, with no
  new values. Inside the CRM both rule sets apply with identical declarations.
- Messages `fb*` (en + ar). Showcase: *Type configuration* uses the builder; *FormBuilder on its own*.
- Tests: `tests/form-builder.test.tsx`.

## 0.9.0-dev.1 — the type configuration page (Core, additive)

A type's settings page (Lead Type, Deal Type, Task Type, Asset Type…) as reusable parts, extracted from the CRM's
Lead / Deal / Task Type pages, which now use them. No existing export changed. docs/components/type-config.md

- **UI** (`@solvfast/ui`): `TypeConfigPage` (one header: the app's title, a subtitle only when passed; ordered sections;
  action row), `TypeConfigSection`, `TypeAppearanceSection` (the `IconColorPicker`, or the app's picker), `TypeSettingsGrid`,
  `TypeSettingField` (label, required mark, manage link, the app's control, hint lines), `TypeFormSection` (library
  button + picker, wizard switch, label problems, then the app's form designer), `TypeWizardToggle`, `TypeFormIssues`,
  `TypeConfigFooter`, and **`TypeFieldPicker`** — field selection in two modes: **All fields** (a whole library group in
  one click) and **Selected fields** (fields picked one by one across groups, with search; fields that cannot be added
  are shown with the reason). `useFieldImportSummary` words an import's result.
- **Rules** (pure, structural types — any steps → sections → fields model fits): `planFieldImport` (one-time copy; standard
  fields never; reserved and present labels skipped and counted; new ids; side-by-side rows kept; empty sections dropped;
  `mode: "all" | "selected"`), `appendImportedSections`, `fieldImportStatus`, `typeFormConflicts` (blocking label clashes,
  with an `exempt` predicate), `typeFormReservedWarnings`, `typeFormFields`, `typeSaveBlock` (`busy` / `name` /
  `conflicts` / `unchanged`), `normLabel`.
- **Messages**: `tc*` (en + ar). No default page subtitle or section description.
- **Showcase**: Patterns → *Type configuration* (an Asset Type page; the picker alone).
- Tests: `tests/type-config.test.tsx` (rules, parts, both picker modes, a whole non-CRM type page).
- Docs: `docs/CONSUMING.md` — a `PageHeader` `subtitle` / `meta` inside `AppShell` is its own strip under the top bar; pass
  one only when the page's design has that content, never a made-up page description.

## 0.8.0 — 2026-11-14

Stable release of the 0.8.0 line (owner-approved). **0.8.0 is byte-for-byte the 0.8.0-dev.10 source**: the only changes
are the version (`package.json`, the root entries of `package-lock.json`) and this entry. The per-step detail is in the
0.8.0-dev.1 … 0.8.0-dev.10 entries below; this entry summarises the line relative to the last published release,
**0.7.0**. One **BREAKING** change (the legacy lifecycle stepper, below); everything else is additive or an intentional,
recorded behaviour / visual change.

**BREAKING — removed**
- **`LifecycleBar`** and its type **`LifecycleBarProps`** (`@solvfast/ui`) — the old vertical stepper, deprecated since
  0.8.0-dev.5.
- **`FrappeWorkflowActions variant="steps"`** (`@solvfast/ui/frappe`) and its stepper-only props **`currentMarker`** and
  **`showCurrentEntry`**. `FrappeWorkflowActionsProps["variant"]` is now `"compact" | "actions" | "rail"` (a JavaScript
  caller still passing `"steps"` gets the compact badge + menu).
- The stepper's six message keys (en + ar): `recCurrentState`, `lcSteps`, `lcStepDone`, `lcStepNotReached`,
  `coreStepSkipped`, `coreStepFailed`.

**Retained lifecycle API** (unchanged by the removal)
- Core contract (framework-free): `LifecycleDefinition` + `lifecycleTone`, `lifecycleRoots`, `lifecyclePath`,
  `lifecycleTransitionsFrom`, `lifecycleNext`, `lifecycleGraph`.
- Components: `LifecycleRail`; `LifecycleActions` (the header Actions menu, built on `ActionBar`);
  `LifecycleDiagramDialog`, `LifecycleStateCard`, `LifecycleEdgeLabel`, `LifecycleDiagramLegend`,
  `LIFECYCLE_DIAGRAM_COLORS`, `LifecycleStepDot`; `ActionBar`, `StatusBadge`, type `LifecycleStep`, `lifecycleStates` /
  `LifecycleStateItem`, `stateEntries`.
- `@solvfast/ui/lifecycle-diagram`: `LifecycleFlowDialog` (with `LifecycleFlow`, `lifecycleFlowLayout`, `roundedPath`).
- `FrappeWorkflowActions`: `variant="compact"` (the default; FrappeForm's toolbar — same DOM and classes as before,
  proven against the 0.8.0-dev.9 capture), `variant="actions"`, `variant="rail"`. Frappe workflow semantics are unchanged.

**Migration**
- The stepper (`<LifecycleBar variant="steps">`) → **`LifecycleRail`** (`path`, `next`, `ended`, `onViewAll`); for the
  full diagram, **`lifecycleGraph`** with **`LifecycleFlowDialog`** (`@solvfast/ui/lifecycle-diagram`).
- The stepper's actions → **`LifecycleActions`** or, on Frappe data, **`FrappeWorkflowActions variant="actions"`**.
- `<LifecycleBar variant="compact">` (badge + menu) → `StatusBadge` + `ActionBar` side by side, or on Frappe data
  `FrappeWorkflowActions` with the default `variant="compact"`.
- A Frappe Lifecycle card → **`FrappeWorkflowActions variant="rail"`** (read-only by default; `applyFromRail` to run
  transitions from it).
- Callers of **`FrappeWorkflowActions variant="steps"`** → **`variant="rail"`**. `currentMarker` / `showCurrentEntry`
  have no replacement (the rail marks the current state itself; `railLabels.current`).

**Added since 0.7.0** (additive; see the dev entries)
- The Sayr families line (`@solvfast/ui/sayr`; entries labelled 0.7.0-dev.8 … 0.7.0-dev.22, built after 0.7.0 and never
  published) and `RecordRail` with its rail modules (0.8.0-dev.1); `FrappeWorkflowActions variant="rail"`,
  `FrappeFormView` / `FrappeForm` `aside`.
- The record page: `RecordPage` (`surface` "glass" | "plain"), `RecordHeaderCard variant="page"` (`"crm"` kept as a
  deprecated alias), `RecordTabs` (`overflow`, `hidden` tabs), `RecordSectionCard`, `RecordEditSession` and the About
  cards (0.8.0-dev.2 … dev.5).
- The Lifecycle contract, `LifecycleActions`, `FrappeWorkflowActions variant="actions"`, `workflowLifecycle`
  (0.8.0-dev.5); the new entry **`@solvfast/ui/lifecycle-diagram`** with **new optional peer dependencies `reactflow`
  ^11.11.4 and `@dagrejs/dagre` ^3.1.3** (only that entry imports them) and its stylesheet
  `@solvfast/ui/lifecycle-diagram.css` (0.8.0-dev.6).
- Run 1 P1 / P2 closures (0.8.0-dev.6): data-loss fixes (Text Editor "desk" sanitizer profile, Datetime, comment edit,
  save freeze), accessibility and navigation work, one translation path for the list layer, `ListView` totals /
  `onResultChange` / sort-menu options, form shortcuts, and more.
- Phase 4 CRM parity additions (0.8.0-dev.9): `BulkEditDialog`, `BulkTagsDialog`, `BulkAction.preflight`,
  `printListDocument` / `printList`, the XLSX writer and reader, `RecordMenu bindShortcuts`, `RecordRailAssignment team`
  changes, `fuzzyMatch` / `fuzzySearch` / `fillTemplate` / `createRouteHistory` in Core.

**Behaviour and visual changes to note when upgrading from 0.7.0** (each recorded in its dev entry)
- D-64 (0.8.0-dev.6 … dev.8): Desk indicator colours resolve to theme tokens; tinted pills' text (`StatusBadge` tone
  pills, `Badge` success / warning / info, `statusColorStyles(...).pill`) is mixed 45 % with the foreground for contrast;
  `statusColorStyles(...).text` stays at 55 %.
- B-03: the list's Status (indicator) column is shown by default (the `status` field's own column is then hidden).
- C-25: `DateTimeField` no longer rounds the minute down to the interval.
- Dialog / sheet focus returns to the opener; navigation items are links (`<a href>`); `PageHeader` renders a node title
  inside an `AppShell` as `<h2>`.

**For users of the 0.8.0 pre-releases** (not in 0.7.0): since 0.8.0-dev.5, `FrappeWorkflowActions variant="rail"` (added in
0.8.0-dev.1) is read-only by default (`applyFromRail` restores the clickable rail).

## 0.8.0-dev.10 — removal of the legacy lifecycle component — **BREAKING (0.8.0 pre-release line)**

Owner-approved cleanup. The CRM uses only the new lifecycle implementation (`LifecycleRail`, `LifecycleActions`,
`lifecycleGraph` / `lifecycleNext` / `lifecyclePath` / `lifecycleTone`, `LifecycleFlowDialog`, the docstatus helpers); the
old vertical stepper, deprecated since 0.8.0-dev.5, is removed. No runtime dependency change.

**Removed (BREAKING)**
- **`LifecycleBar`** and its type **`LifecycleBarProps`** (`@solvfast/ui`; `src/record/LifecycleBar.tsx`).
- **`FrappeWorkflowActions variant="steps"`** (`@solvfast/ui/frappe`) and its stepper-only props **`currentMarker`** and
  **`showCurrentEntry`**. `FrappeWorkflowActionsProps["variant"]` is now `"compact" | "actions" | "rail"`; the console
  deprecation warning is gone with it. (A JavaScript caller still passing `"steps"` gets the compact badge + menu.)
- The stepper's chrome strings, now unused (en + ar): `recCurrentState`, `lcSteps`, `lcStepDone`, `lcStepNotReached`,
  `coreStepSkipped`, `coreStepFailed`.

**Migration**
- The stepper (`<LifecycleBar variant="steps">`, `FrappeWorkflowActions variant="steps"`) → **`LifecycleRail`** (generic:
  `path` = the states entered with `meta` "who · when", `next`, `ended`, `onViewAll`) or, on Frappe data,
  **`FrappeWorkflowActions variant="rail"`** (path from the workflow log, read-only by default; `applyFromRail` to run
  transitions from it).
- The menu inside the stepper → **`LifecycleActions`** (generic header Actions menu) or **`FrappeWorkflowActions
  variant="actions"`**.
- `<LifecycleBar variant="compact">` (badge + menu) → `StatusBadge` + `ActionBar` side by side (both unchanged), or on
  Frappe data **`FrappeWorkflowActions`** with the default `variant="compact"`.
- `currentMarker` / `showCurrentEntry`: no replacement (the rail marks the current state itself; `railLabels.current`).

**Unchanged**
- `FrappeWorkflowActions variant="compact"` (the default; FrappeForm's toolbar) renders the same DOM and classes as before
  (`StatusBadge` + `ActionBar`, now rendered by FrappeWorkflowActions itself): proven against HTML captured on 0.8.0-dev.9
  (`tests/fixtures/workflow-actions-compact.before.json`, 17 scenarios). `actions` and `rail` are unchanged. Frappe
  workflow semantics (apply_workflow, transitions, roles / permissions, docstatus, confirm, beforeApply / afterApply,
  mandatory checks) are unchanged.
- Kept: `ActionBar`, `StatusBadge`, `LifecycleStepDot`, type `LifecycleStep`, `lifecycleStates` / `LifecycleStateItem`
  (the compact badge's label and tone; `by` / `at` / `step` stay on the type as host data — no package component renders
  them), `stateEntries` (the rail's who · when).

Tests: `tests/workflow-actions-compact-dom.test.tsx` (compact DOM = the dev.9 capture; compact / actions / rail apply
through the simulated fixture transport), `tests/lifecycle-legacy-removed.test.ts` (not exported from `.` / `./frappe`,
the retained API is, dist scan). Stepper-only tests removed; their retained assertions ported to the rail and the dot atom.
Docs: `record.md` §1, §2.1, §2.5, §3.1, §3.6, §8.3, §9.5; `p35-core.md` G7; `CONSUMING.md`. Showcase: the stepper demos
are now `LifecycleRail` / `LifecycleActions`.

## 0.8.0-dev.9 — Phase 4: CRM parity proposals (Core, additive)

Owner-approved Phase 4 of the CRM parity plan (gap ids from the CRM parity gap audit §3). Everything is **additive**: no
existing API changes, no visual change to an existing component unless the host opts in, no new dependency. Core stays
Frappe-free (`check:boundaries`). Tests: `tests/phase4-parity-dev9.test.tsx`, `tests/phase4-io-dev9.test.ts`. Docs:
`list.md` §6c and §8b, `record.md` §5.1 and §10.3, `search.md` API.

- **L-01 `BulkEditDialog`** (new): set values on every selected record — several [Field][Value] rows (each field once;
  `multiple={false}` = Desk's single field), the field type's own value control (select, check, date, datetime, time,
  int / float / currency, text, long-text, link via `search`), typed values to `onApply` (numbers, booleans, empty → `null`);
  Apply disabled until a row has a field; a rejected `onApply` is shown in the dialog. Also `BulkEditValueInput`,
  `bulkEditTypedValue`. `FrappeBulkActions`' Edit is unchanged.
- **L-03 `BulkTagsDialog`** (new): `mode="add"` (the package `TagInput`, suggestions as a list or a search) and
  `mode="remove"` ("tag · n" checkboxes from `existing`; with no tags it says so and Apply is disabled with that reason).
  `countTags(tagLists)` builds `existing`.
- **L-02 `BulkAction.preflight`** (new, optional): `preflight(ctx) → { blocked: { key, reason }[] }`. When it blocks any
  selected key the runner lists them with reasons, its button counts what will run ("Delete 2"), only Close is offered when
  nothing may run, `run` receives only the allowed keys (rows too with the new optional `rowKey`), then `onSkipped(keys)`.
  Actions without `preflight` run exactly as before.
- **L-05 `printListDocument` / `printList`** (new): a clean list printout — heading, optional subtitle, "{n} records", one
  table with exactly the given columns and every given row, escaped, no app chrome; printed through `printHtmlDocument`.
- **L-06 XLSX writer** (new): `buildXlsx(headers, rows, { sheetName?, rtl? }): Blob` — one sheet, inline strings and
  numbers, stored ZIP with CRC-32, deterministic (`buildXlsxBytes`, `xlsxParts`, `zipStored`, `crc32` exported too). A host
  passes `ExportDialog fileTypes={["Excel", "CSV"]}` and writes Excel with it.
- **L-07 XLSX reader and import hint**: `parseXlsx(file): Promise<string[][]>` (first sheet; shared / inline strings,
  numbers, booleans; deflated entries through the platform's `DecompressionStream`; `.xls` refused). `DataImportDialog`'s
  file hint now names what `adapter.accept` lists (`importFileHint`: ".csv" → "CSV", ".csv,.xlsx" → "CSV or XLSX", en / ar;
  known types in a fixed order) unless `labels.fileHint` is given; the default accept, and ".csv,.xlsx,.xls", keep
  "CSV, XLS or XLSX". The hint paragraph gains a `data-import-file-hint` attribute.
- **M-07 `RecordMenu bindShortcuts`** (new, opt-in): the items' `shortcut` hints become working keys through the same
  confirm as a click; not while typing, while a dialog / menu is open, for hidden / disabled items or a disabled / busy
  menu; exact modifiers, "Ctrl" also ⌘; removed on unmount. `parseShortcut`, `shortcutMatches` exported.
- **AS-06 `RecordRailAssignment team`**: `team` also takes `onChange`, `options`, `changeLabel` → a "Change team" menu on
  the team row. Without `onChange` the row's markup is unchanged.
- **S-07** Core now exports `fuzzyMatch`, `fuzzySearch`, `fillTemplate` (moved from the Frappe layer to `src/lib/fuzzy.ts`;
  `@solvfast/ui/frappe` re-exports the same functions) and the new framework-free `createRouteHistory({ max, storage?,
  key?, equals? })` (`record`, `list`, `recent`, `clear`).
- Strings: new catalogue keys `bke*`, `btg*`, `bpf*`, `rrChangeTeam` (en / ar).

## 0.8.0-dev.8 — Run 1: D-64 scope correction

- **D-64 scope**: 0.8.0-dev.7 also moved `statusColorStyles(...).text` (plain text with no tint, e.g. the CRM's rail
  card status labels) to 45 %; the CRM parity run (`p0-lab/runs/run1-run1c-rail`) showed it as a visible change outside
  D-64 (decision 8 covers text on a tint). `text` is back to P35's 55 %; only `.pill` (text on its 15 % tint) uses 45 %.
  Test: `run1-acceptance` "D-64 scope". 0.8.0-dev.7 is superseded (lab only, never published).

## 0.8.0-dev.7 — Run 1: D-64 contrast correction and acceptance tests

- **D-64 contrast correction (visible, decision 8)**: tinted pills' text is now the colour mixed **45 %** with the
  foreground (was 55 % in 0.8.0-dev.6): `StatusBadge` tone pills, `Badge` success / warning / info and
  `statusColorStyles(...).pill` (custom / Desk colours on a tint). `statusColorStyles(...).text` (plain text, no tint)
  keeps 55 % (unchanged since P35). Measured in a browser on the CRM lab build (`p0-lab/runs/run1-d64-*`), the
  0.8.0-dev.6 info pills on Glass reached only 4.42:1 (the palette calculation had assumed a white card). At 45 % every
  palette colour is ≥ 5.31:1 on the tint over white, Glass (246 / 246 / 248) and a darker panel (236 / 236 / 240), light
  and dark (`p0-lab/run1/d64-contrast-measured.py`). Tests pinning the mix (`core-p35` P35 colour, `run1-step4` D-64) follow.
- Tests: `tests/run1-acceptance.test.tsx` asserts the audit acceptance items the ledger reconciliation found unasserted
  (A-25, A-29, B-02, B-26, B-38, B-42, B-55, B-56, B-61, C-25, C-79, C-81…C-84, D-08, D-41, D-54, D-64, E-14). No
  behaviour change. E-14 "export sends add_totals_row" stays open (`it.todo`).

## 0.8.0-dev.6 — Run 1: P1 / P2 closures

Run 1 of the P1 / P2 roadmap (owner authorization 2026-11-13; rows keep their Phase-30 ids, `docs/specs/` and
`p0-lab/run1/LEDGER.md` hold the per-row record). Real site: every server-dependent row is simulator-tested only (I5 pending).

**Step 1 — data loss and P1 defects**
- **C-29 Text Editor (data loss)**: `sanitizeHtml(html, profile)` / `RichText profile` / `RichTextEditor profile` — new
  `"desk"` profile keeps what Desk's Text Editor (Quill 2) stores: headings, tables, images (http(s), `/files/…`,
  png/jpeg/gif/webp data URLs), colours / alignment / direction (a listed set of CSS properties; no `url()`, expressions,
  escapes or positioning), Quill's `ql-*` classes and `data-list` / `data-row`, mention spans, site-relative links.
  `FrappeField` Text Editor (edit and read) uses it. The default `"basic"` profile is **unchanged** (CRM `RichTextEditor`,
  `EmailComposer`). The editor never emits on mount or on a synced value. New handle method `replaceBeforeCaret`, props
  `onKeyDown` / `onInputCaret`.
- **C-24 Date**: `DateField` opt-in aids `clearable` (Clear button; the selected day again clears), `showToday`,
  `parseDisplay` + `parseHint` (typed entry in the popover), `invalid`. `FrappeField` Date uses them (typed in the site's
  `date_format` via `parseUserDate`); a required empty Date is `aria-invalid`. Without the props the DS field is unchanged.
- **C-25 Datetime (data loss)**: the minute is never rounded down to the interval any more (an off-interval minute is kept
  in the list) — **behaviour fix for every `DateTimeField`**, including the CRM's call forms (10:37 stayed 10:30 on Apply).
  Opt-in `withSeconds` (value `YYYY-MM-DDTHH:mm:ss`; Apply without touching the time keeps the seconds), `showNow`,
  `clearable`, `invalid`. `FrappeField` Datetime: every minute, seconds kept, Clear / Now, edited in the user's time zone
  and stored in the system's (`datetimeToUserInput` / `datetimeFromUserInput`; simulator only).
- **D-28 comment edit (data loss)**: an HTML comment is edited in `CommentRichEditor` (new export: `RichTextEditor` with the
  "desk" profile + @mentions): formatting, links, images and mentions survive; image-only comments can be saved.
  Plain-text comments (`bodyFormat: "text"`) keep `CommentComposer`. New comments are still written in `CommentComposer`.
- **C-71 save freeze (data loss)**: `FrappeFormView`'s fields are `inert` + `aria-busy` while saving / cancelling; a value
  written during the request is re-applied over the server's answer (the form stays Not Saved).
- **D-55 / K1**: `FrappeWorkflowActions` outside `FrappeForm`: `frm` (the host form's controller) runs Desk's sequence
  (check_mandatory → before_workflow_action → apply → after_workflow_action); without it, the document is checked against
  its meta's mandatory fields (Missing Fields dialog; `checkMandatory={false}` opts out).
- **E-19 report export**: the list's "Export as report" sends the checked rows as `selected_items`; the dialog's labels
  come from the catalogue (`rx*`, en / ar; `reportExportLabels(t)`).
**Step 2 — P1 accessibility**
- **A-09 `NotificationPanel`**: focus moves into the panel on open and back to the bell on close (Escape, ×, outside,
  a row); the bell is named with the unread count ("Notifications, 3 unread", en / ar) and controls the panel; opt-in
  `onMarkRead` (per-row "Mark as read", does not open the row) and `loading`. Look unchanged.
- **A-27 `MobileNav`**: default mode lists a group's whole sub-tree in More (indented) — every child reachable on a phone;
  the bar is a named landmark (`ariaLabel`, default "Main navigation"); More has `aria-haspopup` / `aria-controls`.
  (The CRM passes `primary`: unchanged.)
- **B-42 focus return (G28)**: `DialogContent`, `AlertDialogContent` and `SheetContent` give focus back to the element
  that opened them (a menu item → its menu's trigger; `DropdownMenuItem` notes it) — every list dialog opened from the ⋯
  or Actions menu now returns focus to its trigger. New prop `returnFocus` overrides. No visual change.
- **D-01 / D-07 `AssigneeGroup variant="avatars"`**: the stack is one button named with every assignee (overflow included)
  that opens the full list with Remove / Done (keyboard and touch); the hover-only remove on an avatar is gone (it was
  unreachable). `FrappeAssignTo`: `canWrite` omitted → the user's write right (`usePermissions`, meta loaded); a failed
  `get_docinfo` is an error, not "nobody assigned". The CRM uses `variant="list"`: unchanged.
- **D-62 lifecycle stepper**: `FrappeWorkflowActions variant="steps"` (deprecated, kept) ticks only states the record
  entered; a state it never entered before the current one is "skipped". `LifecycleBar`'s list is named "Lifecycle"
  (translated; was the untranslated "lifecycle") and each step has a screen-reader state (completed / not reached).
- Tests changed with the behaviour: `shell` NotificationPanel test (bell name now counts unread);
  `frappe-lifecycle-rail` steps test selects the list by `data-lifecycle-steps` (its name is translated now).

**Step 3 — one translation path**
- **B-61 (G58)**: the list layer reads the provider's translations (Desk `__(text, null, doctype)`; `FrappeProvider
  translations`, boot `__messages`, the meta's own): column / filter labels, child-table labels, Select options and
  Select cell values (stored values unchanged), the DocType's name (Add, empty states), status words.
  `useFrappeTranslate(bundle)` (new, `@solvfast/ui/frappe`), `buildFrappeListMeta(…, { translate })`,
  `useFrappeList().translate`. English sites without a dictionary: unchanged.
- **B-03 (decision B-D2)**: the Status (indicator) column is **shown by default** (was offered, hidden); as Desk
  (list_view.js:412-416) the `status` field's own column is then hidden (still offered). `rowMeta` options unchanged.
- **B-38** bulk workflow actions, **D-54** `FrappeWorkflowActions` / `FrappeStatusIndicator` (default `translate` = the
  provider's translations; was identity), **B-39** the exporter's DocType, group, ID and field labels, the report export's
  DocType title: in the session language.
- **D-41**: a communication's delivery status in the session language (site translation, then the package's `commStatus*`
  catalogue); the medium as the entry icon (Email / Phone / Meeting / Other — form_timeline.js:227-238).
  `FrappeTimeline`'s default `translate` is the provider's (was identity).
- **A-51 dialog base**: the × is named from the catalogue (was "Close" in every language; `DialogContent`, `SheetContent`);
  new `DialogContent` props `dismissible={false}` (Desk `static`: no Escape / outside close, no ×), `hideClose`,
  `size` ("sm" | "md" | "lg" | "xl" | "full"; "md" = the unchanged default); `DialogTitle indicator`.
- Tests changed with the behaviour: `list-query` "spends Desk's Status slot" (the indicator now takes the slot, the
  status field column is hidden — expected headers unchanged, test renamed).

**Step 4 — accessibility and navigation**
- **A-28** `AppShell`: a "Skip to main content" link (en / ar) is the first Tab stop; `<main>` is focusable.
- **A-29** `AppShell documentTitle` (default on): the tab title is "{page} · {brand}" (function or `false`); restored on unmount.
- **A-23** `Sidebar`: a named landmark ("Main navigation"); the current item is scrolled into view; `NavItem.section` = a
  collapsible heading over its items.
- **A-25** navigation targets are links (`<a href>`): Sidebar items, MobileNav items, AppSwitcher apps — a plain click
  still goes through `onNavigate`, Ctrl / ⌘ / middle click open a new tab. No visual change.
- **B-02** `ColumnDef.href` / `title` (Core); `FrappeListView` / `useFrappeList` `formHref`: the Subject is a link to Desk's
  `/app/<slug>/<name>` (titled, the name when the title is empty); Ctrl/⌘-click on a link no longer opens the row.
- **B-56** list keyboard: the rows are one Tab stop (roving tabindex); ↑ / ↓ move, Space ticks, Shift+↑ / ↓ extends,
  Enter opens; ignored inside controls. Table and card layouts.
- **C-08** `FrappeField`: `aria-required` on required controls, the description is the control's `aria-describedby`;
  Rating and Text Editor take the invalid / required state; `Input`, `Textarea`, `SelectTrigger` show `aria-invalid`.
- **C-57** `DataGrid`: one Tab stop per row (its first editable cell); Enter / F2 opens the row with that editor focused;
  ↑ / ↓ in an editor move to the same column of the previous / next row; Tab past the last editor of the last row adds a
  row; Add Row opens the new row with its first editor focused.
- **A-22** `ThemeProvider locale` + `useLocale().locale / setLocale`, `isRtlLanguage`, `RTL_LANGUAGES` (ar, he, fa, ps):
  the direction follows Frappe's RTL list; chrome stays en / ar. `FrappeProvider` applies `boot.lang`
  (`applyBootLanguage={false}` opts out).
- **A-61** `FrappeProvider onSessionExpired` ("redirect" = Desk's `/login?redirect-to=…`, or a function): fired once per
  burst for any query / mutation answering session expired. Opt-in (no global action by default). `loginRedirectUrl`.
- **C-79** `FrappeFormView`: a newer server copy while dirty shows "modified after you opened it" + Reload (keeps the
  edits until Reload); `FrappeForm realtime` (doc_subscribe); `FrappeForm` shows the newer of its save answer and the
  loaded copy (was: its own save hid a later change).
- **D-43** communications paging counts automated messages (Desk: 21 of both kinds); no duplicates when paging.
- **D-64 (intentional visible change, decision 8)**: Desk's indicator colour names all resolve to theme tokens (new
  `--indicator-blue / -light-blue / -pink / -darkgrey`, light and dark; `DESK_INDICATOR_COLOURS`); the Frappe form header,
  record chip and list Status pill paint Desk's colour. **Tinted pills' text is darker / lighter for contrast** (≥ 4.5:1
  on the tint): `StatusBadge` tone pills and `Badge` success / warning / info — visible on every CRM status badge.
- Tests changed with the behaviour: `shell` / `merged` / `run1-step2` nav items are queried as links (A-25); `list` F22
  (one Tab stop: other rows `tabindex=-1`, B-56); `fields` DataGrid add test (the new row opens for editing first,
  C-57). A Sayr-named AppShell test pins the backdrop as the shell's first child: the skip link is placed after it (no
  Sayr file changed).

**Step 5 — CRM-evidenced completion**
- **C-81…C-84 form shortcuts (decision 10)**: `FrappeRecordMenu shortcuts` binds Ctrl/⌘+P Print, Ctrl/⌘+E Email, Shift+D
  Duplicate, Shift+Ctrl/⌘+D Delete (asks first) — topmost menu only, not while typing or with a dialog open, only for the
  entries offered. `FrappeForm` turns it on (off with `hotkeys={false}` / `menu={{ shortcuts: false }}`). A host with its
  own menu (the CRM's `useRecordMenu`, which binds on `window`) gets no package binding: no double handlers. Print shows
  its Ctrl+P hint.
- **B-26** `ListView controls.sortMenuOptions` (`options` independent of the visible columns, `directionToggle`,
  `clearable`), `SortMenu directionToggle / clearable`; `sortOptionsFromMeta` (Desk's sort-selector options) — passed by
  `FrappeListView` when the host turns `sortMenu` on. Off by default (decision B-D3).
- **B-48** `FrappeListView`: a new document starts with the list's "=" / tree filters on editable non-standard fields (Desk
  make_new_doc); the app's `create.defaults.routeOptions` win.
- **B-55** `ListView emptyFilteredAction`, `emptyDescription`, `emptyIllustration`; `FrappeListView` offers "Create a new
  {DocType}" in the filtered-empty state to a user who may create (decision B-D5) and the DocType's description.
- **A-33** `StatCard` / `IconStatCard`: `state` ("loading" | "empty" N/A | "error"), `errorText`, `format`, `compact`
  (1.2M), `menu`. Without them: unchanged. (The Frappe Number Card binding stays deferred: decision 5.)
- **A-42 / C-67** `EditableTitle`: an async `onSave` shows the new title busy and reverts with the message on failure;
  `className`. `PageHeader`: inside an AppShell a node title is an `<h2>` (one `<h1>` per page — G19); `titleInShell`
  makes it the top bar's `<h1>` (e.g. an EditableTitle). `RenameDialog title / allowNameChange`. `FrappeFormView
  onRenameTitle` + `FrappeForm onRenamed`: the form title opens Desk's title / rename dialog
  (`frappe.model.rename_doc.update_document_title`; simulator handler added).
- **E-14** `ListView totals`: a `<tfoot>` totals row (a "Total" row header; numeric columns or `ColumnDef.total`; summed
  over every filtered row; per currency with `ColumnDef.currency`), the user's "Show totals row" switch in the column
  manager remembered with the prefs (`ListPrefs.showTotals`). The Report view's own totals card is unchanged (shipped
  views frozen, decision 3).
- Tests changed with the behaviour: `merged` PageHeader test (a node title in a shell is an `<h2>`, not a second
  `<h1>`); `frappe-form-integration` FV.K4 picks `/^Print/` (the item now carries its Ctrl+P hint).

**Step 6 — tests-only closures** (the behaviour existed; now asserted): A-05 awesome-bar new tab (Ctrl/⌘-click,
Ctrl+Enter); A-06 Dashboard rows, frequent links, "Find x in Y"; C-69 the beforeunload guard; D-08 a refused Done shown
inline; D-13 the share dialog in Arabic / RTL; E-01 the view switcher by keyboard (en / ar); E-59 moves within a Kanban
column (drop + Desk's update_order args). One addition with E-59: **`KanbanBoard` Alt+↑ / ↓ reorder a card within its
column** — the keyboard equivalent of the existing in-column drag (accessibility; the shipped view otherwise unchanged).

**Step 7 — initiative P1**
- **I1 `@solvfast/ui/lifecycle-diagram`** (new entry, owner decision E3 option B): `LifecycleFlow`, `LifecycleFlowDialog`,
  `lifecycleFlowLayout`, `roundedPath` — the CRM's React Flow + dagre diagram ported onto Core's `lifecycleGraph`
  contract and look. **New optional peer dependencies `reactflow` ^11.11.4 and `@dagrejs/dagre` ^3.1.3** (dev-installed at
  the CRM's exact versions); only this entry imports them (boundary check: Core and the other entries never do).
  Stylesheet `@solvfast/ui/lifecycle-diagram.css` (the zoom controls on the theme tokens; load after
  `reactflow/dist/style.css`). Phase words `lcPhaseOpen / OnHold / Closed` (en / ar).
- **I3 `ListView onResultChange`** (docs/specs/LISTVIEW-API.md §4): client mode reports `{ rows, visibleColumns, filtered }`
  (every matching row, sorted, all pages) on query / search / sort / column / row changes; never on paging; never in
  server mode.
- **D-64 fix-up**: the four new indicator tokens moved to `styles/src/sf-components.css` (`styles/theme.css` is
  generated: the step 4 edit was regenerated away by the build and never shipped; the tests could not see CSS variables).
  **C-29 styles**: `.sf-rich-text` now styles what the desk profile keeps (h1/h2/h4–h6, tables, images, pre, hr, Quill
  alignment / direction / indent classes).

**Review fixes (before the CRM parity run)**
- B-61: a translated Select cell keeps its pill (`Badge`), as the untranslated one.
- C-29: a site-relative URL may not start `/\` (browsers read `/\host` as `//host`) — href and img src.
- A-25: a navigation item without an `href` stays a button (`NavTarget`: link with href, button without).
- I3: `onResultChange` does not re-fire for the same result (same row objects, columns, flag) — a host that re-renders
  with a fresh array and sets state in the callback cannot loop.
- C-25: Apply without touching the date or time returns the value exactly as it was (never rebuilt through a local Date).
- A-22: `boot.lang` is applied once per page load and language — a provider mounted again never undoes the user's switch.
- B-03: with curated columns (`columns`), the indicator column stays offered, hidden (the app decides; no second Status).
- `.sf-rich-text` Quill bullet lists (`li[data-list=bullet]`) show bullets; the list rows' index map is computed once.
- `VENDORED.md` lists every Run 1 edit to a vendored primitive (a re-vendor would revert them).

- Tests changed with the behaviour (old → new): `merged`/sanitizer pins unchanged; comment-edit tests in `record`,
  `social-p36b` (P36B.social.18), `history-p36d` (P36D.history.8) now type into the rich editor; `trace-p36e`
  P36E.trace.11 asserted the Date defect (no clear, no typing) and now asserts the fix.

## 0.8.0-dev.5 — P0: RecordTabs, RecordSectionCard, the Lifecycle contract, a second-domain showcase, the ListView spec

Additive; nothing changes for existing code.
- **T5 `RecordTabs`**: `overflow?: "fill" | "scroll"` (default `"fill"` = the 0.8.0-dev.4 markup, tested), `ariaLabel?`, and
  `RecordTab.hidden?`. `"scroll"` is the CRM's scrollable tab bar (Deal / Ticket / Order Activities sub-tabs: an
  `overflow-x-auto` wrapper, a `min-w-max` list, `whitespace-nowrap` tabs). `hidden` = the CRM's conditional (feature
  flagged) tabs. Keyboard (arrows, RTL reversed) skips hidden tabs (tested).
- **T6 `RecordSectionCard`**: a read-only record page card — the shell of `RecordEditableCard` without editing (same DOM
  as a read-only editable card, tested). Docs §11.5: composing a record page (slots; Core vs adapter vs app).
- **T7 Lifecycle** (docs §9.4–§9.5; reference: CRM-REFERENCE.md §3):
  - Core contract `record/lifecycle.ts` (framework-free): `LifecycleDefinition`, `lifecycleTone`, `lifecycleRoots`,
    `lifecyclePath` (shortest path), `lifecycleTransitionsFrom`, `lifecycleNext`, `lifecycleGraph` (diagram model; no
    renderer in Core).
  - `LifecycleActions`: the header Actions menu (plain items, immediate run, per-item disabled reason, blocked button).
  - `FrappeWorkflowActions`: new `variant="actions"` (the header menu, `blockedReason`, `blockedIcon`); `variant="rail"` is
    now **read-only by default** (where the workflow goes from here) — `applyFromRail` keeps the previous clickable rail
    (an intentional change of the rail's default; its only consumer is the CRM lab). `variant="steps"` **deprecated**
    (kept, unchanged; warns once in the console). `compact` unchanged. `workflowLifecycle(workflow)` (`@solvfast/ui/frappe`).
    Consumer check: no app passes `steps` to the package (the CRM maps its own `steps` to `rail`); the showcase's
    workflow demo now shows `actions` + `rail`.
- **T8** showcase › Record page (dental patient): the record page parts for another domain, package components only (a
  patient journey on the Lifecycle contract, five scrolling tabs, an edit session, an app card and rail section, an
  embedded ListView). Captured in light / dark × en / ar × 390 / 820 / 1440: no CRM CSS or strings, no truncated tab.
- **T9** `docs/specs/LISTVIEW-API.md`: the ListView API classified against the CRM's lists (covered / gap / app-level /
  not required / future). One proposed change (not implemented): `onResultChange` in client mode.
- **T10** parity: a CRM build from the frozen control snapshot `20261112T183811Z-crm-p0` with this package (and the CRM-side
  lab patches) compared with the control build, every capture and behaviour suite in one session. Record:
  `docs/audit/p08/P0-FINAL.md`. Not published; the live CRM is unchanged.

## 0.8.0-dev.4 — RecordPage `surface` (P0 T4)

Additive; nothing changes for existing code (glass stays the default).
- `RecordPage` **`surface?: "glass" | "plain"`** (new type `RecordPageSurface`). `"glass"` is the **default**: no
  `surface` and `surface="glass"` render exactly what 0.8.0-dev.3 rendered (root class `sf-record-page p-4 md:p-6
  max-w-[1600px] mx-auto`; same DOM, tested). `"plain"` is an explicit opt-out: no `sf-record-page`, so no record page
  glass styling; the components keep their own surfaces. Nothing else differs between the two (DOM, roles, focus order).
- The glass rules and tokens are unchanged; `glass.css` is byte-identical to 0.8.0-dev.3 (`sf-record-page.css` changed
  in its source comment only). Showcase: the record page demo passes `surface` and has a Glass / Plain switch.

## 0.8.0-dev.3 — neutral RecordPage naming (P0 T3)

No visual or behaviour change; existing code keeps working.
- `RecordHeaderCard`: **`variant="page"`** is the record page header's name. `variant="crm"` (0.8.0-dev.2) stays as a
  **deprecated alias** with identical output (tested: the same DOM for every prop, en and ar, alone and inside a
  `RecordPage`). New exported type `RecordHeaderCardVariant` (`"default" | "page" | "crm"`).
  The page header's `data-record-header` attribute now reads `"page"` (was `"crm"`; no consumer selects on it).
- Messages: the internal module `messages-ws/recordPageCrm.ts` is now one module per component, as the other message
  modules: `recordEditSession.ts` (`res*`) and `recordAbout.ts` (`rpg*`). Not exported; keys and wording are unchanged
  (tested against the 0.8.0-dev.2 values).
- Docs: the prop docs of `RecordPage`, `RecordQuickActionMenu`, `RecordMenu` and `RecordRail` and the file docs of
  `RecordRail`, `RecordAbout`, `RecordEditSession` and `RecordHeaderCard` use neutral wording (no app component names). The
  CRM record page is named only as the reference. Showcase: `variant="page"`.

## 0.8.0-dev.2 — the CRM record page: RecordPage, the CRM header, the edit session, the About cards

Additive (nothing changes for a consumer that does not use the new components or props). docs/components/record.md §11.
- `RecordPage` (+ `sf-record-page` surfaces in glass.css: the CRM's airy glass cards, any app), `RecordHeaderCard
  variant="crm"` + `RecordHeaderIcon`, `RecordQuickAction`, `RecordQuickActionMenu`, `RecordTabs`.
- `RecordEditSession` (page-level Save and single-card models, the unsaved-changes prompt), `RecordEditableCard`,
  `RecordNotSavedPill`, `RecordSaveButton`, `useRecordEditSession`; `res*` messages.
- About cards: `RecordInfoTile`, `RecordInfoRow`, `RecordScoreRing`, `RecordFieldList`, `RecordInsightCard`,
  `RecordClosedNotice`, `RecordInteractions`; `rpg*` messages.
- `RecordMenu`: `contentClassName`, `shortcutDir`, `layout` (defaults unchanged).
- Evidence: a lab build of the CRM on these components matched the live CRM Deal page — main column and toolbar in 15
  states (tabs, menus, title edit, profile edit / dirty / refused, the unsaved prompt, prerequisites edit, won and lost
  deals) × 4 combinations: structural signatures and screenshots identical (the ⋯ menu: one more <span> per item, same
  pixels); the edit flow behaves identically (40 checks on both). jsdom tests: record-page, record-edit-session.

## 0.8.0-dev.1 — integration: 0.7.0 + the Sayr families line + RecordRail

The first prerelease after 0.7.0 (`feat/0.8.x/integration`, from tag `v0.7.0`). It merges `feat/0.7.x/families` at
`e26ab97` and `feat/0.7.x/p0-record-rail`. The families entries below keep the labels they were vendored under
(0.7.0-dev.8 … 0.7.0-dev.22: built after 0.7.0 but never published to the registry; as SemVer prereleases those labels
sort below 0.7.0, which is why this line continues as 0.8.0-dev.N). 0.7.0's group-by fixes, which the families line
did not have, are included. Nothing below changes for a consumer of 0.7.0 that does not use the new APIs.

### RecordRail, Lifecycle on Frappe data, FormView aside (from `feat/0.7.x/p0-record-rail`)

**RecordRail — the CRM record page's right rail as DS components** (docs/components/record.md §10)
- New Core `RecordRail`, `RecordRailCard`, `RecordRailSection`, `RecordRailRow`, `RecordRailCustomize`,
  `RecordRailFooter`, and the modules `RecordRailAssignment`, `RecordRailLinkedRecord` (Organization),
  `RecordRailTasks`, `RecordRailArticles` + `RecordRailArticleReader`; `recordRailCardClass` for the Attachments card
  (`FrappeAttachments`). A 1:1 port of the CRM's rail pieces (same DOM and classes); on the CRM Deal page the migrated
  rail is pixel-identical to the pre-migration capture. Hosts can pass their own glyphs.
- The Desk form sidebar (`FormSidebar`, `FrappeFormSidebar`) is unchanged; both sidebar systems remain.
- `rr*` messages (en / ar).

**Lifecycle on Frappe data**
- `FrappeWorkflowActions variant="rail"`: the record's Lifecycle as `LifecycleRail` (path from workflow logs / versions,
  the server's transitions as buttons that apply them, back-moves tagged, End of lifecycle only when no transition
  leaves the state). `onViewAll`, `railLabels`. `compact` and `steps` are unchanged.
- `LifecycleRail` gains `onSelectNext` (the same change as on `feat/0.7.x/families`).

**FormView**
- `FrappeFormView` / `FrappeForm` `aside`: a record rail next to the form (3 + 1 columns from `lg` up). Absent → the
  layout is unchanged.

### Naming
- `@solvfast/ui/sayr`: the rail's card-id type is now `SayrRailCardId`. `RecordRailCard` stays there as a **deprecated
  alias** (same type), because the core entry's `RecordRailCard` is the CRM rail's card component.

## 0.7.0-dev.22 — a family's extra registry columns and the new record's form hooks

Additive. jsdom tests only.

- `FamilyDescriptor.extraFields`: more registry columns read into `FamilyType.row` (e.g. a type's unit price and
  currency); a column the registry lacks is skipped.
- `FrappeNewFamilyRecord` / `SayrNewRecordPage` `formProps(type)`: the chosen type's form gets `events`, `childEvents`
  and `renderField` (e.g. a price filled on a new record, a quantity stepper drawn by the app).

## 0.7.0-dev.21 — locked fields show a lock; the app adds its own rail cards

Additive, with a visual change in the form builder. jsdom tests only.

- `FieldDesigner`: a field shared from the family parent (a locked field) shows a lock instead of the share icon; its
  note says it moves to any position, section or step but is never removed, renamed or given another field type.
- `SayrRecordPage` / `SayrNewRecordPage` `extraCards`: the app's own rail cards (`RecordRailExtraCard`:
  `{ id, label, icon, render(doc) }`), after Playbook, in Customize sections, hidden per DocType like the others. On a new
  record they wait for it. Exports `railOrder`, `RecordRailExtraCard`.

## 0.7.0-dev.20 — assignee avatars name their user and filter by them

Additive. jsdom tests only.

- `FrappeListView` Assigned To cell (Desk's assignee avatars): each avatar shows its user's full name in a tooltip on
  hover or focus, and a click filters the list by that user (`_assign like %user%`, the sidebar's Assigned To filter)
  without opening the row. A "+N" shows the other names. The group's native `title` is gone; each avatar is a button
  labelled with the user's name (`data-assignee` holds the user id).

## 0.7.0-dev.19 — the type on a new record is a searchable link field

Visual change (the type picker). jsdom tests only.

- `FrappeNewFamilyRecord` (and so `SayrNewRecordPage`): the type picker is a `LinkInput` instead of a `Select`: typing
  searches the loaded types by their English or Arabic name or their name, a click opens the whole list, × clears it
  back to empty (no type: the form waits). The id `sf-family-type` and the label are unchanged.
- Changing or clearing the type warns only after the user has changed a field (`FormController.canUndo`); before, a new
  record counted as changed as soon as it opened, so every switch warned.
- Labels `searchTypes`, `noMatchingTypes`; messages `famSearchTypes`, `famNoMatchingTypes`.

## 0.7.0-dev.18 — "Not sure? Find the right type" on a new record

Additive. jsdom tests only.

- `@solvfast/ui/sayr` `SayrTypeFinder`: walks a Sayr decision tree (`sear_product.apis.routing.routing.decision_tree_walk`)
  in a dialog, one answer at a time, with Back and Start over. An outcome that is one of the types offered gets "Use this
  type", which picks it; an outcome in another registry, or a type not offered, shows a warning and the type stays empty;
  a walk error is shown as the server words it. Exports `WALK_TREE_METHOD`, `TreeStep`.
- `SayrNewRecordPage` `decisionTree`: the tree behind the "Not sure? Find the right type" link under the type picker;
  none, no link.
- `FrappeNewFamilyRecord` `typeHelp({ types, choose })`: content under the type picker (both layouts).
- Messages: the `tf…` block.

## 0.7.0-dev.17 — rowMeta can show single columns by default

Additive. jsdom tests only.

- `FrappeListView` / `useFrappeList` `rowMeta` object: a column set `true` (e.g. `{ assignees: true }`, Desk's assignee
  avatars) is shown by default; the others stay offered in the column manager, hidden. `false` still removes one;
  `true` (all shown) and the default (all offered, hidden) are unchanged. `rowMetaColumns` `hidden` also takes a
  per-column function.

## 0.7.0-dev.16 — Field cards show their control

Visual change in `FieldDesigner`. jsdom tests only.

- Each field's card draws its control under the label: a text box for text, a checkbox beside the label for a check, a
  toolbar and an area for an editor, a dropdown (its first choice) for a choice, a search box for a link, a drop zone for
  a file or image, a pad for a signature, a map for a location, a grid for a table, stars for a rating, a date or number
  box… The type's name stays at the card's end. Decorative only (`aria-hidden`, no focus): the card is what is selected
  and dragged.
- Core `FieldPreview` / `previewKind` (+ `FieldPreviewProps`): the preview for a Frappe fieldtype ("Check") or a Field
  Library type key ("checkbox"). Type icons now also follow Frappe fieldtypes.
- Messages: the `fp…` block.

## 0.7.0-dev.15 — Wizard mode decides the form's shape

Intentional visual change for hosts that pass `FieldDesigner`'s `wizard` / show family records. jsdom tests only.

- `FieldDesigner` with `wizard` offered and **off**: the form is one list — every tab's sections in order, no tab bar,
  no Add tab (Add section adds at the end). Turning wizard mode **off** removes the tabs added on the type (`own`,
  not `native`), so their fields join the step before, in the same order. **On**: the tabs are steps ("Step N ·",
  Add step, Step name, Remove step, a locked step's note), and a field dragged onto a step is highlighted there
  (`data-drop-target`) and moves to it. Hosts without `wizard` are unchanged.
- `FrappeNewFamilyRecord` `layout="record"`: a type without wizard mode is one form again (no tab bar); a wizard type
  walks its steps with Back / Next (unchanged).
- `SayrRecordPage` `oneForm`: every field in one form, no tab bar (for a type without wizard mode). Default unchanged:
  the DocType's tabs as the full-width bar.
- Messages: `fdStepName`, `fdRemoveStep`, `fdStepLocked`; `fdWizardHint` reworded.

## 0.7.0-dev.14 — SayrNewRecordPage: a new record laid out like the record page

Additive. jsdom tests only; the record page (dev.13) was checked on a real site.

- `@solvfast/ui/sayr`: `SayrNewRecordPage` — Back and Create on top, a header card (title, Not Saved, who and today)
  holding the type picker, the type's tabs as a full-width bar, and a rail that previews the chosen type through Sayr's
  `sear_product.apis.tickets.tickets.type_preview`: the lifecycle and its first status, the SLA policy with its targets
  per priority, the assignment profiles; Playbook, Tasks, Pinned Notes and Attachments say they come after the record is
  created. "Customize sections" as on the record page (same storage key). Exports `TYPE_PREVIEW_METHOD`, `TypePreviewData`.
- `FrappeNewFamilyRecord`: `layout: "record"`, `aside(type)`, `backLabel`, label `title` (default "New record").
- Core `RecordHeaderCard` (+ `RecordHeaderCardProps`, `RecordHeaderFact`): the record page's header card; SayrRecordPage
  now uses it.
- SayrRecordPage: Pinned Notes says "No notes yet" when empty; the next actions follow the server's list (no write gate);
  the header and cards are read again when the record's `modified` changes (a save or a toolbar workflow action).
- Messages: `rpNoNotes`, `rpChooseTypePreview`, `rpAfterCreate`, `rpStartsIn`, `rpStatusesCount`,
  `rpNoAssignmentProfile`, `rpPr…`; `famNewRecord`.

## 0.7.0-dev.13 — SayrRecordPage: a record opened as a page

Additive. jsdom tests only; checked on a real site (servefast-dev) before vendoring.

- `@solvfast/ui/sayr`: `SayrRecordPage` — header card (title, name, status, creator's name, created on, type chip),
  the record's own tabs as a full-width bar, and a rail: Lifecycle (current status, next actions that run
  `execute_transition`, "View full lifecycle" to the builder), Assignment, SLA (read only), Playbook, Tasks (scroll past
  five), Pinned Notes (comments), Attachments, Created by / Last edited by; "Customize sections" per DocType
  (localStorage). Reads `sear_product.apis.tickets.tickets.record_page` (needs Sayr with that endpoint). Also exports
  `RECORD_RAIL_CARDS`, `RECORD_PAGE_METHOD`, `TRANSITION_METHOD`, `defaultLifecycleHref`.
- `@solvfast/ui/frappe`: `useRefreshDoc()` — read a document and its docinfo again after an outside change.
- `FrappeFormView` / `FrappeForm`: `header` (shown under the toolbar instead of its title block), `toolbarStart`, and
  `tabBar: "record"` (full-width tabs).
- `LifecycleRail`: `onSelectNext` makes the next options buttons.
- `AssignDialog`: `threePriorities` (Low / Medium / High only, Medium preselected). `FrappeAssignTo`: `comment` (the
  dialog's Comment instead of the title field) and `threePriorities`.
- Messages: the `rp…` block.

## 0.7.0-dev.12 — Families: the field set picker is a searchable link field

jsdom tests only. Deploy a field set: the published sets are a `SearchCombobox` (description and field count under
each) instead of a list of cards. `INSPECTED_PROPERTIES` no longer lists `collapsible` (a Section Break's, not a field's).
Messages `fdChooseSetShort`, `fdSearchSets`, `fdNoMatchingSets`, `fdFieldsCount`; `fdOtherSet` removed.

## 0.7.0-dev.11 — Families: fields added on a type's form, one Save

jsdom tests only; no real-site run. **BREAKING** for `FieldDesigner` hosts: fields are removed from the properties
panel (no Remove button on the cards), the Add fields dialog is now the "Deploy a field set" panel, and
`context.wizard.onChange` no longer saves on its own.

**The Form section** — docs/components/family.md §7, §8, §11
- `FieldDesigner`: a canvas with a properties panel beside it. Add field (per column) from the adapter's field types,
  edited in the new `FieldInspector` with every property a field set's field has; Add section / Add tab (Add step);
  Deploy a field set in the panel. `onPendingChange` hands its changes to a host's Save (no Save form button then).
- New adapter methods (optional): `makeSection`, `fieldTypes`, `linkTargets`, `linkTargetFields`. `DesignerItem`
  gains `own` and `definition`. New core exports: `FieldInspector`, `INSPECTED_PROPERTIES`, `designerKeys`,
  `FieldDefinition`, `FieldTypeRegistry` (+ related types); `src/record` adds `keyFromLabel`, `deriveKey`, `ownKeys`,
  `retype`, `definitionProblem`.
- `@solvfast/ui/sayr`: the form's own fields live in the deployment's `own_fields` (needs Sayr with that table);
  rows are anchored by tokens (`@own::<key>`, `@section::<label>` added); `definitionOfRow` / `rowOfDefinition`.
- `FrappeTypeForm`: `context.onPendingChange`; Wizard mode is set on the type and saved with it.
- `FrappeFormView` / `FrappeForm`: `alsoSave: { dirty, save }` — outside changes that count as unsaved and are
  saved after the document (alone when only they changed).
- Messages: the `fd…` block rewritten; new `fi…` block (the inspector).

## 0.7.0-dev.10 — Families: the Appearance section

Additive. jsdom tests only; no real-site run.

- Core `IconColorPicker` (+ `APPEARANCE_ICONS`, `APPEARANCE_ICON_NAMES`, `APPEARANCE_COLORS`): Sayr Studio's icon +
  colour picker with a preview; icons imported by name. Messages `icIcon`, `icColor`, `icNoIcon`, `icNoIconSelected`,
  `icPreview`.
- `FrappeTypeForm` draws the icon field with it (`appearancePicker`, default on); the colour field and
  `appearance_column` leave the form.
- `FrappeFormView` / `FrappeForm` `renderField(df, {value, doc, setValue})`.

## 0.7.0-dev.9 — Families: Wizard mode and a new type's defaults

Additive. jsdom tests only; no real-site run.

**Wizard mode** — docs/components/family.md §9
- `FamilyType.wizard` (registry `wizardField`, default `wizard_mode`); `FrappeNewFamilyRecord` walks a wizard type's tabs
  as steps (`Stepper`, Back / Next, Create on the last step).
- `FrappeTypeForm` `designer(typeDoctype, context)`: `context.wizard = { on, onChange }`, saved with
  `frappe.client.set_value`; the field is kept off the type's form. `FieldDesigner` `wizard` prop: the switch, and tabs
  labelled "Step N · …". Messages `famBack`, `famNext`, `famSteps`, `fdWizard`, `fdWizardHint`, `fdStep`.
- `FrappeFormView` / `FrappeForm`: `activeTab`, `hideTabBar`, `onTabsChange`.

**A new type's defaults**
- `FrappeTypeForm` `defaults`: values a new type starts with (through `newDocDefaults.routeOptions`).

## 0.7.0-dev.8 — Families: the family screens, a type's Form section and @solvfast/ui/sayr

Additive: nothing changes for a consumer that does not use the new components. jsdom tests only; no real-site run.

**Families** (Sayr's inheritance: a parent, a type registry, one DocType per type) — docs/components/family.md
- Core `FamilyTabs`: the Records | Types tabs above a family's pages; `records={false}` shows Types alone.
- Frappe `FrappeNewFamilyRecord`: the type first (enabled types with a DocType, both names), then that type's form in one
  list (Tab Breaks left out), Cancel / Create; changing the type after filling fields asks first.
- Frappe `FrappeFamilyRecord`: a record opened from its parent row, in its type's DocType.
- Frappe `FrappeTypeForm`: the registry's form, Configuration (Linked Lifecycle, SLA Policy, Assignment Profile) shown
  by default or hidden with `configuration={false}`; a `designer` slot under a saved type.
- `FamilyDescriptor` (field names per family, Sayr's by default), `useFamilyTypes`, `useFamilyRecord`,
  `fetchFamilyTypes`, `fetchFamilyRecord`, `SAYR_CONFIGURATION_FIELDS`. Stock methods only (`getdoctype`, `get_list`).
- Messages `famRecords` … `famNotFound` (en + ar).

**A type's Form section** (placement only) — docs/components/family.md §7–8
- Core `FieldDesigner` over a `FieldDesignerAdapter`: tabs → sections → columns; standard fields locked, shared ones
  movable, a field set's fields movable and removable; Add fields (from a published set, as a new section or into one),
  Add tab, remove an added section or tab; moves by drag or by the up / down buttons (keyboard); Save form asks before
  removing fields that hold values and before withdrawing every added field. Layout model ported from Sayr's Field Library
  canvas (`toLayout`, `fromLayout`, `moveItem`, `stepItem`, `insertSectionAfter`, `appendTab`, `removeSection`,
  `removeTab`, `previousId`, `kindOfFieldtype`). Messages `fdTitle` … `fdRecords` (en + ar).
- **New entry `@solvfast/ui/sayr`** — the only one that calls Sayr's own methods: `SayrFieldDesigner`,
  `createSayrFieldDesignerAdapter` (Sayr's `doctype_deployment`, `Sear Field Deployment` save, `save_field_order`,
  `withdraw_deployment`, `deployment_removal_impact`), `sayrToken`. `check-boundaries` keeps core, `./frappe` and the
  other entries from reaching it.

## 0.7.0 — Sayr's Appearance and First Day of the Week

Stable package release. Additive, plus the group-by sidebar compatibility fixes under **Fixes** below (they change
what `FrappeGroupBySidebar` and `useGroupByCounts` do with numeric server values); apart from those, nothing changes
for a consumer that does not pass the new props. Ported from Sayr (sear_product), where these pieces lived in the app;
Sayr and ServeFast now take them from the package. Automated package tests and builds passed; no authenticated
real-site validation has been performed.

**Brand colours** (Sayr: System Settings › Appearance)
- New `applyBrandTheme(brand, isDark, defaults?)`, `brandTokens`, `hexToHsl`, `DEFAULT_BRAND_COLORS` and the
  `<BrandTheme brand />` component. The primary sets `--primary`, `--ring`, `--brand-violet`, `--primary-foreground`,
  `--btn-primary-bg` / `-fg`; the secondary `--brand-sky`, `--brand-cyan`, inline on `<html>`. At the default colours
  nothing is set. In dark mode a dark primary is lifted to 60% lightness with dark text on it. Needs the
  ThemeProvider's default `scope="document"`.

**Workspace background**
- New `WorkspaceBackground` type, `colorBackground`, `imageLayerStyle`, `imageOverlayStyle`, `isImageBackground`,
  `BACKGROUND_PRESETS`, `presetBackground`, `DEFAULT_WORKSPACE_BACKGROUND`, `BACKGROUND_INTENSITY_CAP` (35),
  `BACKGROUND_MAX_COLORS` (6) and `<WorkspaceBackdrop bg isDark? base? />`. A photo's URL is quoted, so file names with
  spaces or brackets (Frappe's `logo (3).png`) work.
- `AppShell` `background`: the backdrop behind the sidebar and pages, in the shell's own stacking context (`relative
  isolate`, backdrop `-z-10`): over the shell's background and the dark aurora, under everything else.

**Header**
- New `UserMenu` (`ShellUser`: `name`, `fullName`, `image?`, `onProfile`, `onLogout`) and `userInitials`: the photo or
  Frappe's initials; the menu shows the name and email, My Profile and Log out (en/ar strings `account`, `myProfile`,
  `logOut`).
- New `CompanyLogo` (`src`, `darkSrc?`, `alt?`).
- `Navbar` / `AppShell` `companyLogo` (before the title, desktop only; optional `onClick`) and `user` (last in the bar).

**First Day of the Week**
- `FormatContext.firstDayOfWeek` (0 Sunday … 6 Saturday), read by `formatContextFromBoot` from
  `sysdefaults.first_day_of_the_week`.
- `DateField` / `DateTimeField` `weekStartsOn`; `FrappeField` Date and Datetime pass the FormatContext's. Unset: the
  calendar locale's (Saturday in Arabic, Sunday in English), as before.

**Fixes** (`FrappeGroupBySidebar`; Frappe's `get_group_by_count` sends Check and Int values as JSON numbers)
- `useGroupByCounts` now matches its `GroupByCount.name: string | null` type: a numeric `name` becomes its decimal
  string (`0` → `"0"`). Strings, null and `count` are passed as sent. An app that read the numbers from the hook gets
  strings now.
- Check: `0` / `"0"` / `false` show No, anything else Yes (Desk's `name == "0"`, list_sidebar_group_by.js:223); a click
  filters `= 0` / `= 1`; a filter-builder Check filter (`"true"` / `"false"`) shows as applied and is removed on click.
  Before, a numeric value showed Yes for both and a click sent no request.
- Int: a numeric value filters `= n`, shows as applied when the filter builder set it, and works with the section
  search. Before, a click threw (`value.trim`) and unmounted the list, and the search threw.
- String values (and every other field) behave as before. The server's number shape was checked with a read-only
  server-side call on a local Frappe 15.109 bench; the hook and sidebar flows are jsdom tests (stubbed / SIMULATED).

## 0.7.0-dev.6 — P36e FrappeField trace, field types, FrappeField without a server, Frappe-like print, docstatus, Lifecycle rail

P36e follows up on the P36d Lead Details audit. Evidence comes from jsdom tests, the in-package SIMULATOR and Playwright
runs on local CRM builds (mock data and simulated builds). **Nothing was validated on a real Frappe site**: the 96
prepared real-site tests are still Pending.

**FrappeField without a Frappe server**
- New `FrappeLocalForm`, `createLocalFormServices`, `localSearchLink` / `localValidateLink` / `localLinkTitle`,
  `createNoServerClient` / `noServerClient`, `localModeError` and `useFormCapabilities` (`SERVER_CAPABILITIES` /
  `LOCAL_CAPABILITIES`).
- `FrappeField` / `FrappeLinkField` / Dynamic Link run with no server. Link search, validate_link and get_link_title run
  locally over rows the host supplies (desk/search.py, client.py semantics).
- The client refuses every server call with a non-retried `LocalModeError`. Nothing reaches the network; tests assert
  it.
- `useFormCapabilities()` reports what local mode cannot do: permissions, custom queries, Create New, uploads and
  server save validation.

**Field types** (`docs/audit/p36d/FIELD-TYPES.md`: 43 DocField types now **16 Complete · 27 Partial · 0 Missing**)
- Source trace and re-grade (`docs/audit/p36d/FRAPPEFIELD-TRACE.md`): locations, call chains, public API and FrappeField
  without a provider. The 43 types were re-graded against `controls/*.js`, from 22 / 17 / 4 to 15 / 24 / 4 before the
  new controls. The showcase data now matches the table, with a drift-guard test.
- New Core `SignatureInput`: canvas → PNG data URL, as jSignature stores it. FrappeField Signature fields use it.
  **Complete.**
- New Core `IconInput` and Frappe `FrappeIconField`: a picker over Desk's icon names, with glyphs where the page carries
  Desk's sprite. **Partial.**
- New Core `BarcodeInput` with `sanitizeSvg`: shows a stored JsBarcode SVG (sanitised) and clears it. Generating a
  barcode needs `jsbarcode` (not included; owner decision). **Partial.**
- New Core `GeolocationInput` with `parseGeolocation`: a read-only list of GeoJSON features. Drawing needs Leaflet +
  Leaflet.draw (not included; owner decision). **Partial.**
- Signature, Icon, Barcode and Geolocation are no longer reported as unsupported. New `PARTIAL_FIELDTYPES`.

**Print**
- New Frappe-free Core components:
  - `PrintView` / `PrintViewDialog`: Desk's print page;
  - `PrintDocumentsDialog`: Desk's list "Print Documents";
  - `composePrintDocument` + `printHtmlDocument`: one HTML document, one record per page, `@page` size in mm for every
    Desk size and Custom, dir / lang, a no-script CSP, printed through a hidden iframe.
- `PrintPreviewFrame` gains `srcDoc`.
- `FrappeFormPrint` and `FrappePrintDialog` render the Core components, with unchanged behaviour. `FrappeFormPrint` gains
  `variant="page"` with `onBack`.
- `PRINT_PAGE_SIZES`, `NO_LETTERHEAD` and `MAX_PRINT_LIMIT` now live in Core and are still exported from
  `@solvfast/ui/frappe`.

**Docstatus (submittable DocTypes, lifecycle-driven)**
- New Core module `src/record/docstatus.ts`: Frappe's docstatus rules as pure functions. Messages are in
  `messages-ws/submit.ts` (en / ar).
  - Rules covered: check_docstatus_transition, the apply_workflow docstatus step, validate_docstatus, mandatory checks,
    update after submit, delete and linked-delete, amend names.
  - For hosts without a server (the CRM's submittable Proposals).
- Changed: the `FrappeListView` indicator pill takes Desk's docstatus description as its title on submittable DocTypes.
  Visible wherever the package is updated.
- Fixed: `FrappeForm` Amend under a workflow starts in the docstatus-0 default state, as Desk's `set_default_state` does.
  This affects every workflow DocType's Amend.
- New SIMULATED `withSubmitRules(transport)`:
  - update after submit is enforced on savedocs, save, set_value and bulk update;
  - a new document gets the first workflow state on save;
  - `delete_items` deletes item by item.

**Simulator** (SIMULATED)
- The fixture transport's save runs Frappe's `_validate_data_fields` (Data options Email / Name / Phone / URL / IBAN),
  `_validate_non_negative` and `_validate_length`, in document.py:624-646 order.
- Messages and exception types are verbatim.
- Not reproduced: the Phone fieldtype's `phonenumbers` check.

**Tests:** `trace-p36e` (P36E.trace.*), `ftypes-p36e` (P36E.ftypes.1-19), `mock-p36e` (P36E.mock.1-10),
`print-p36e` (P36E.print.1-11), `sim-validate-p36e` (P36E.sim.1-9), `submit-p36e` (P36E.submit.1-17).

**Lifecycle — one shared rail + diagram look for CRM and Tickets** (another session's `feat/0.7.x/lifecycle-ds`, 954b084; first
shipped to the CRM inside the vendored `0.7.0-dev.5-954b084` tarball, published here)

**Added (core entry, Frappe-free)**
- `LifecycleRail` — the record lifecycle card: past states, the current state, what can happen next (one dashed row, or a
  box of options with back-moves tagged; optional `disabled` options), End of lifecycle, View full lifecycle. View model
  props only (`path`, `next`, `ended`, `onViewAll`, `labels`).
- `LifecycleDiagramDialog`, `LifecycleStateCard`, `LifecycleEdgeLabel`, `LifecycleDiagramLegend`, `LIFECYCLE_DIAGRAM_COLORS`
  — the full-lifecycle diagram look; the consumer keeps its graph engine (React Flow + dagre in the CRM) and layout.
- `LifecycleStepDot` — the shared dot atom. `lc*` chrome strings (en / ar).

**Changed (intentional visual change)**
- `LifecycleBar`: past steps and their connectors are `success` (were `primary`); the current label is `primary`;
  connectors to unreached steps are dashed. API and `data-step` markup unchanged.

Tests: `tests/lifecycle.test.tsx`. Docs: `docs/components/record.md` §9. Showcase: Record status, lifecycle & feed.

## 0.7.0-dev.5 (unreleased) — P36d CRM Lead Details audit + Frappe field parity

P36d: the CRM Lead Details page was audited as the first reference page for DS / Frappe parity. Evidence is jsdom tests,
the in-package SIMULATOR and Playwright runs on local mock-data CRM builds. Nothing was validated on a real Frappe site.

**Changed defaults (owner decisions)**
- **LinkInput** (owner decision, P36c item 7). Three behaviours are now the default in every mode; before, they were
  picker mode only:
  - the highlighted row is scrolled into view;
  - keys pressed during an IME composition (`isComposing` / keyCode 229) belong to the IME;
  - Escape restores the previously shown value.

  Two consequences:
  - `SuggestionList` (used by LinkInput and TagInput) ignores the Escape that ends an IME composition.
  - This differs from Desk, whose Link only closes the list on Escape. Typing, the arrows, Enter, the blur commit and
    picker mode are unchanged.

  Tests: `tests/linkinput-p36d.test.tsx` (P36D.linkinput.1-9).
- **Focus colour**:
  - Inside `.sf-theme`, the glass focus token `--c-focus` is the theme ring (violet in light, flame in dark). It used to
    be Sky cyan (#25D0FE).
  - DateField, TimeField, DateTimeField, MonthInput and EditableTitle show one focus ring instead of a ring stacked on a
    browser outline.
  - CRM Lead page audit: 223 of 490 focus stops were cyan before, 0 after.
  - Tests: `tests/visual-p36d.test.tsx` (P36D.visual.1-7).

**Frappe field parity (`FrappeField` / `FrappeLinkField`)**
- Data fields with options Email / Phone / Name / URL:
  - validate with Frappe's own patterns (`utils.js` validate_type), using `split_emails` for e-mail addresses;
  - the input is always `type="text" autocomplete="off"`, as in Desk (`data.js`);
  - new `splitEmails` export.
- Desk's maxlength (`df.length || 140`) applies to Link and Dynamic Link, with the "Data Clipped" paste message.
  Numeric inputs select their text on focus. Placeholders are translated and reach Link and Text inputs.
- Link titles of `show_title_field_in_link` targets are fetched with `frappe.desk.search.get_link_title` (new optional
  `FormServices.getLinkTitle`), with a SIMULATED handler.
- `LinkInput` has typed `maxLength` and `onPaste` props.
- Tests: `tests/fields-p36d.test.tsx` (P36D.fields.1-11).

**Record Detail history (`Timeline` / `FrappeTimeline`)**
- Timeline wording, avatars and links:
  - Desk relative times (`timeFormat: "desk"`) and author avatars (`showAvatars`);
  - Copy Link;
  - the absolute date follows the app language.
- Communications as cards, with delivery status and attachments. Automated messages read "Notification sent to …".
- Version lines: "via …", "Impersonated by" and "[Action taken by]". `additional_timeline_content` entries that carry
  content are shown.
- Error, Published and edit-box behaviour:
  - a failed load shows `FrappeErrorState` with Retry;
  - the Published marker always shows;
  - the edit box always says Save.
- See `docs/components/record.md` §7. Tests: `tests/history-p36d.test.tsx` (P36D.history.1-15).

**Frappe Field Types foundation**
- `docs/audit/p36d/FIELD-TYPES.md`: the Frappe 15.110 inventory.
  - Scope: 43 DocField types, Long Int, Page Break and the 6 Data options.
  - For each: the native control, formatter and server validation with file:line, and DS coverage (22 complete,
    17 partial, 4 missing: Signature, Barcode, Geolocation, Icon).
  - The Core / Frappe / CRM strategy and a phased plan.
- `docs/components/frappe-field-types.md`: the consumer guide.
- Showcase: a new **Frappe Field Types** group with four pages: Inventory, Inspect a field type, Links & files
  (SIMULATED), and Layout & display types.
- Tests: `tests/fieldtypes-p36d.test.tsx` (P36D.fieldtypes.1-16).

**Audit records:** `docs/audit/p36d/` (README, LEAD-FIELDS, FIELD-TYPES).

## 0.7.0-dev.4 (unreleased) — P36 owner decisions

P36c — the owner's final decisions on the batch-2 open items: LinkInput picker keyboard reviewed against Desk, a small
phone-header title gain, the Report view's de-duplication kept and pinned by tests, Commission & Referral not migrated,
**Image view Actions** and **Assign To User Group** implemented. `package.json` `version` is `0.7.0-dev.4` (not tagged, not
published). Coverage of the fixed P35 list is unchanged (**258 / 301**; `docs/audit/p35/COVERAGE.md` §11). **No real-site
validation:** evidence is jsdom unit tests and the in-package simulator. Index: `docs/audit/p36c/README.md` (repository
only).

Owner decisions (final): (1) LinkInput picker: review every difference against Desk, keep native keyboard behaviour,
document the intentional differences; (2) the 390 px header is acceptable, take a small title-space gain without a
redesign; (3) the Report view keeps its per-document de-duplication (intended deviation) with regression tests for every
name-taking action; (4) CRM Commission & Referral is **not** migrated (every-row editing, no card layout, horizontal
scroll kept); (5) the Image view gets Desk's Actions; (6) Assign To User Group is added. Item 7 of the owner's message was
cut off: the LinkInput **default-mode** candidates are unchanged, pending the owner.

### Added
- **Image view Actions (`@solvfast/ui/frappe`)** — `FrappeImageView` `bulk?: FrappeBulkOptions` gives the checked cards
  Desk's Actions menu, as Desk's Image view inherits it from the List view (image_view.js:6, :17-21, :113): Edit, Export,
  Assign To, Clear Assignment, Apply Assignment Rule, Add Tags, Print, Submit, Cancel, Delete and the workflow's actions,
  with the List view's permission gates and selection outcomes through the shared `useFrappeSelectionActions`. "Add
  {DocType}" (the host's `primaryAction`) gives way to Actions while cards are checked. `FrappeViews` `bulk` now reaches
  the Image view too (`image.bulk` overrides). Opt-in, as in the List / Report views.
- **Core `ImageView`** (additive) gains the List view's selection props — `primaryAction`, `bulkActions`,
  `renderBulkActions`, `selectionMode`, `renderActionsMenu`, `onActionsOpenChange`, `actionsLabel` — and, with any of them,
  the Add ↔ Actions swap and a selection strip (select-all on the page, "{n} items selected", Clear). A plain `selectable`
  `ImageView` is unchanged.
- **Assign To User Group** — Core `AssignDialog` `groups?: AssignGroupSource` (`search`, `members`, `label`, `placeholder`,
  `debounceMs`; hidden with `single`) and `uniqueMembers`; Frappe `FrappeAssignTo layout="sidebar"` `userGroups` (Add to
  ToDo) and `FrappeBulkOptions.userGroups` (the list / report Actions → Assign To dialog), both **default on**, and the
  helpers `userGroupSource`, `getUserGroupMembers`, `searchUserGroups`, `userGroupMembersArgs`, `USER_GROUP_DOCTYPE`,
  `USER_GROUP_MEMBER_DOCTYPE`, `USER_GROUP_MEMBERS_FIELD`, `USER_GROUP_MEMBERS_METHOD`, `USER_GROUP_MEMBERS_LIMIT`. As
  Desk (assign_to.js:142-160): picking a group **replaces** the users to assign with its members and unticks Assign to me;
  the members are read with `frappe.desk.reportview.get_list` on User Group Member (`parent_doctype: "User Group"`,
  `limit: 20` — Desk's `frappe.db.get_list` default, so a group expands to its first 20 members). Empty group → list
  emptied, Add disabled; a refused read shows the server message under the field. The `assign_to.add` / `add_multiple`
  payloads are unchanged (only the `assign_to` list changes). The opt-in bar's `AssignPicker` popover has no group field.
- **Messages** (en + ar): `sbAssignGroup`, `sbAssignGroupSearch`, `sbAssignGroupEmpty`, `sbAssignGroupMembers`.
- **Simulator (SIMULATED)** — `withSimulatedSidebar` answers `frappe.desk.reportview.get_list` on a child DocType with
  `parent_doctype` (Frappe's has_child_permission: a valid parent with a table of the child, then read on the parent;
  `limit` / `start` / `fields`), recorded in `store.calls`.

### Changed (behaviour visible to 0.7.0-dev.3 consumers)
1. **`Navbar` on phones — a default change for every `Navbar` / `AppShell` consumer.** Below `md` the header uses 12 px
   inline padding (was 16 px) and 2 px between its icon buttons (was 4 px). The page title gets 18 px more at every phone
   width (CRM: 106 → 124 px at 390 px, 76 → 94 px at 360 px; truncated CRM titles 68 → 48 per theme over 27 routes × en /
   ar × 390 / 360). Buttons stay 32 × 32 (`icon-sm`), the search trigger keeps its accessible name and Ctrl/⌘+G; desktop
   (≥ `md`) is unchanged. No opt-out prop.
2. **LinkInput picker mode keyboard** (`openOnClickWhenFilled`, opt-in): a plain **Space** on a filled, closed box with
   nothing typed opens the full list instead of appending a space (Desk's Select is a native `<select>`); Space still
   types once the list is open, while typing, on an empty box, with a modifier or during IME composition, and never in the
   default mode. **Every keyboard open (Enter / ArrowDown / Space) selects the shown text**, as a click does (see Fixed).
   No prop or API change; the default mode (`FrappeLinkField`) is unchanged.
3. **Assign To dialogs show a group field by default:** `FrappeAssignTo layout="sidebar"` (`userGroups={false}` opts out)
   and the Actions → Assign To dialog of `FrappeListView` / `FrappeReportView` (`bulk={{ userGroups: false }}` opts out).
4. **Simulator ships Frappe's User Group and User Group Member metas by default** (`createFixtureTransport`,
   `BUILTIN_FIXTURE_META`; integrator `44bff60`), so the group field works on every simulated site. A consumer test that
   counted the built-in metas, or expected "DocType User Group not found", sees them.
5. `useFrappeBulkActions` follows the DocType meta once it loads: bulk **Edit** opens on the first editable field (see
   Fixed).

### Fixed
- **Bulk Edit in the Report and Image views opened an empty field picker** (integrator `44bff60`): `useFrappeBulkActions`
  chose its field while the view's DocType meta was still the empty placeholder. It now follows the meta once it arrives.
  Regression test `P36C.views.32` (fails without the fix).
- **LinkInput picker mode, keyboard reopen:** after a keyboard pick the caret sat after the label, so Enter / ArrowDown
  reopened with the text unselected and typing appended to it ("Enterprise dealsSMB", 0 rows). Every keyboard open now
  selects the shown text (`P36C.linkinput.9`; default mode unchanged, `.10`).

### Deviations from Desk (each deliberate; details in `docs/audit/p36c/README.md` §3)
- **LinkInput picker mode** (opt-in; supersedes the 0.7.0-dev.3 LinkInput entry): opens the full list on a filled box (click / tap / Enter / ArrowDown / Space; Desk's
  Link never does, link.js:35-41), selects the shown text, marks the current value (`aria-selected`), Escape restores the
  shown value, Home / End move in the open list, `keepValueWhenEmptied`. **Reviewed and no longer differences:** arrows
  wrap (= Awesomplete), no Ctrl+N / Ctrl+P (cmdk's `vimBindings`; not Desk keys), height = the DS field height, 36 px (the
  4 px came from the old CRM picker, a 40 px `Button`).
- **Image view Actions:** a selection strip (select-all on the page, count, Clear) that Desk's Image view lacks (its header
  is commented out, image_view.js:161-177); the card checkbox stays on phones (Desk `hidden-xs`); the rows request
  `docstatus`, so **Print works** on submittable DocTypes (Desk's image rows carry none and its Print check refuses every
  card for non-Administrators); no shift-click range select; `bulk` is opt-in.
- **Report view** keeps sending a document shown on several rows **once** (owner decision 3), now pinned for every
  name-taking action: Submit, Cancel, Delete, Edit, Assign To, Clear Assignment, Apply Assignment Rule, Add Tags, Print,
  Export, Workflow (`P36C.views.20–31`).
- **Assign To User Group:** a repeated member row is listed and sent once (Desk sends it twice and the server answers
  "Already in … ToDo list"); a status / "has no members" line under the field; a refusal is shown under the field and keeps
  the list (Desk: modal msgprint); a known full name replaces the user id in the pill; a refused members read keeps the
  list (Desk unticks Assign to me first, which empties the list when it was ticked). The owner's brief said "merge"; Desk **replaces**, and
  the package follows Desk.
- **Phone header:** DS chrome with no Desk equivalent (Desk keeps its 300 px search bar on phones).

### Validation status
- **No real-site validation.** No Frappe site was contacted, seeded, read or written. Evidence: `tests/views-p36c.test.tsx`
  (27), `tests/usergroup-p36c.test.tsx` (14), `tests/linkinput-p36c.test.tsx` (10), `tests/header-p36c.test.tsx` (3) — jsdom
  + the simulator. LinkInput and the header were also measured in Chromium on local static builds (showcase; CRM in mock
  mode) — not a Frappe site.
- Coverage of the fixed list is unchanged (**258 / 301**); 8 rows gained evidence (LV.F1, LV.F3, LV.F8, LV.F9, LV.F12,
  LV.F14, LV.H1, LV.H5) — `docs/audit/p35/COVERAGE.md` §11.
- Real-site validation stays **prepared, not run**: the catalogue gained 3 P36c tests (now **94**: 80 API, 7 browser,
  7 manual) — V-IMAGE-2, F-SB-ASSIGN-2 (needs the `sysmgr` account), V-REPORT-3 (`docs/audit/p36/VALIDATION-MATRIX.md` §5).
  LinkInput and the Navbar are client-only. Every real-site result is BLOCKED.
- Integration gates at this docs commit: `npx vitest run` — 85 files, 1678 passed, 10 todo, 0 failed (0.7.0-dev.3: 81 files, 1624); `node e2e/frappe-site/matrix/render.mjs --check` current;
  `tests/frappe-site-guards.test.ts` 23 passed. Integrator gates (typecheck, boundaries, build, CRM regression):
  `docs/audit/p36c/README.md` "Integrator gate results".

## 0.7.0-dev.3 (unreleased) — P36 batch 2

P36 batch 2 (P36b) — owner-requested features: LinkInput picker mode, Submit / Cancel in the Report view, Frappe Global
Search, the Form Sidebar (Assign, Attach, Tags) and its Share / Like / Comments parts; mid-batch, Desk's **Attach / Attach
Image** control and the **Workflow → Lifecycle** label in the design system's chrome. `package.json` `version` is
`0.7.0-dev.3` (not tagged, not published). Coverage of the fixed P35 list is unchanged (**258 / 301**); the batch-2 features
without a requirement row are recorded outside the denominator (`docs/audit/p35/COVERAGE.md` §9–§10). **No real-site
validation:** every new server path is simulator-only. Index: `docs/audit/p36b/README.md` (repository only).

### Added
- **LinkInput picker mode (Core, opt-in)** — for Link pickers over a known list: `openOnClickWhenFilled` (click / tap /
  Enter / ArrowDown opens the FULL list on a filled box, the shown text selected; Escape closes and restores the shown
  value; Home / End move in the open list; decorative chevron), `selectedIndicator` + `selectedValue` (check mark and
  `aria-selected` on the current value, the highlight via `aria-activedescendant`; `selectedValue` marks a "None" row),
  `keepValueWhenEmptied`, `emptyText`, `searchPlaceholder`. Defaults unchanged, so `FrappeLinkField` is unchanged.
- **Report view Submit / Cancel (`@solvfast/ui/frappe`)** — `FrappeReportView` `bulk?: FrappeBulkOptions` gives the
  checked rows Desk's whole Actions menu, as the Report view inherits it from the List view (report_view.js:9, 360,
  371-374): Edit, Export, Assign, Tags, Print, **Submit** (submittable + submit right + no active Workflow), **Cancel**
  (cancel right + no active Workflow), Delete, workflow actions. `FrappeViews` `bulk` forwards it to the List and Report
  views (`list.bulk` / `report.bulk` override per view). New `useFrappeSelectionActions` (the selection → Actions wiring
  shared by `FrappeListView` and `FrappeReportView`) and `uniqueNames`.
- **Global Search** — Core `GlobalSearchBar` / `GlobalSearchDialog` (Desk's awesome bar and Global Search dialog:
  Ctrl/⌘+G, 100 ms / 300 ms debounce, index-ranked rows, "Search for …", grouped results with All Results (4 + More) and
  per-group paging (20 + More), loading / empty / error + Retry, keyboard, RTL; phones get an icon + full-screen dialog),
  types `GlobalSearchSource`, `SearchItem`, `SearchResultGroup`; `Navbar` `search={{ slot }}` (`NavbarSearchSlot`, rendered
  at every width). Frappe adapter `useFrappeGlobalSearch` / `createFrappeSearchSource` over
  `frappe.utils.global_search.search` (`{text, start, limit, doctype}`) and Desk's boot lists (`DeskSearchBoot`,
  `deskSearchBootFrom`, Desk's fuzzy ranking `fuzzySearch`), routing through `onNavigate(url, info)`.
- **Form Sidebar** — Core `FormSidebar`, `SidebarSection`, `AttachmentList`, `AttachDialog`, `TagList`
  (`FORM_SIDEBAR_SECTIONS`); Frappe `FrappeFormSidebar` (Desk's order: Assigned To, Attachments, Tags, Share,
  likes · comments, last edited / created; Share / Likes / comment count / Comments render by default, a host node or
  `null` replaces each), `FrappeAttachments` (upload, Library, Link, remove, `max_attachments`, `protect_attached_files`),
  `FrappeDocTags`, `FrappeAssignTo layout="sidebar"` (+ `allowComplete`, `bundle`), `useFormSidebarActions`, and the
  `attachments.ts` / `tags.ts` helpers. All sections read the one shared docinfo query (`useRecordDocInfo`).
- **Share / Likes / Comments** — Core `ShareDialog`, `SharedAvatars`, `LikedBy` (`SHARE_RIGHTS`); Frappe
  `FrappeSidebarShare` (`frappe.share.get_users / add / set_permission`), `FrappeSidebarLikes`
  (`frappe.desk.like.toggle_like`, reads `doc._liked_by`), `FrappeComments` (`variant="list" | "count"`; add, edit, delete,
  publish, @mentions; `focusCommentBox`) and the `share.ts` / `like.ts` / `comments.ts` helpers; Core `Timeline`
  `onTogglePublish` / `canPublish` / `isPublished` (+ labels); `FrappeTimeline` `allowPublish` (default off). Never
  optimistic: the UI changes only after the server answered.
- **Attach / Attach Image (mid-batch, `@solvfast/ui/frappe`)** — `FrappeAttachField` reproduces Desk's control
  (attach.js, attach_image.js, FileUploader.vue): "Attach" opens the uploader dialog (My Device / Library / Link / Camera;
  per file a thumbnail, Private + Desk's public-file warning, Optimize, Crop), `image/*` for Attach Image (drop too), the
  site's `max_file_size` read on every opening (a file of that size or more is skipped); uploads carry `fieldname` and
  `folder` "Home"; "Clear" asks, then (in a form) removes the File with `remove_attach` and saves; "Reload File"; the image
  preview is Desk's 150 px popover (hover and focus). New: `FrappeAttachHost` / `useAttachHost` / `attachSaveAction`
  (the form an Attach control saves — `FrappeFormView` provides it), `useFrappeAttach`, `attachUploadOptions`,
  `fileIdForUrl`, `MAX_FILE_SIZE_METHOD`, `ATTACH_FIELD_FOLDER`; `FrappeFormImage` (the form header image's Change →
  Upload / Remove menu for users who can write, on saved documents, unless the image field is read-only);
  `FrappeFormView` `attachHost?: boolean` (default true).
- **Core (mid-batch)** — `AttachInput` + `parseAttachValue` (Desk's Attach button / attached-file row); `ImageCropper`
  (`initialCropBox`, `clampCropBox`, `CropBox`; dependency-free, ratios 1:1 / 4:3 / 16:9 / Free, keyboard); `CameraCapture`
  (`cameraSupported`, `captureFileName`, `dataUrlToFile`). `AttachDialog` (additive): `onUpload(file, isPrivate,
  { optimize })`, `allowOptimize` (default false; per image on above 200 KB, never SVG), `allowCrop`, `cropAspectRatio`,
  `allowCamera`, thumbnails, the public-file warning, the drop zone hides once `maxFiles` files are listed.
- `createFrappeClient().uploadFile`: `UploadFileOptions.optimize` / `maxWidth` / `maxHeight` → multipart `optimize`,
  `max_width`, `max_height` (handler.py:229-235). `UploadAttachmentVars.optimize` (`useFormSidebarActions`).
- Additive props: `TagInput` `exclude`, `autoFocus`; `AssigneeGroup` `hideHeading`, `onComplete`, `canComplete`;
  `AssignDialog` `defaultDetails`.
- **Messages** (en + ar): `listBulkCannotSubmit` "Cannot submit {names}.", `listBulkCannotCancel` "Cannot cancel {names}.",
  the search / sidebar / social chrome strings (`src/theme/messages-ws/{search,sidebar,social}.ts`), and the Attach strings
  `formAttachReload`, `formAttachErrors`, `formAttachPreview`, `formImageChange` / `formImageUpload` / `formImageRemove` and
  the uploader's `formUp*` keys (`messages-ws/form.ts`).
- **Simulator (`@solvfast/ui/frappe/testing`, SIMULATED)** — built-in handlers for `frappe.utils.global_search.search`
  (DocType-level read filter, Global Search Settings order), `upload_file` (JSON `library_file_name` / `file_url`),
  `frappe.desk.form.utils.remove_attach`, `tag.add_tag` / `remove_tag` / `get_tags`,
  `frappe.core.api.file.get_files_by_search_text`, `frappe.share.get_users` / `add` / `set_permission`,
  `update_comment_publicity`, and an `add_comment` that records Mention notifications. New exports: `withSimulatedSidebar`
  (docinfo attachments / tags + attachment uploads), `bulkUpdateHandler` (opt-in: the form path + submitted back links),
  `bulkDemoBackend`. Mid-batch: `frappe.core.api.file.get_max_file_size` (System Settings → conf → 25 MiB, core/api/file.py:86-91)
  and a `savedocs` that relinks Files uploaded against a `new-…` name (relink_mismatched_files, file/utils.py:377-419).

### Changed (behaviour visible to 0.7.0-dev.2 consumers)
1. **Bulk Submit / Cancel failure wording** (`FrappeBulkActions`, List and Report views): the outcome line now adds Desk's
   sentence "Cannot submit {names}." / "Cannot cancel {names}." (bulk_operations.js:286-298). Desk shows it in an error
   dialog and does not refresh; the package keeps its status line, keeps the selection and reloads (P36 rule).
2. **Report view de-duplicates names (documented deviation from Desk).** With `bulk`, a document shown on several Report
   rows (one per child-table row) is sent once and counted once in the confirmation. Desk sends one name per checked row
   (report_view.js:1339-1352) and the server then reports the second copy as failed.
3. `FrappeListView` builds its selection actions through `useFrappeSelectionActions` (extracted unchanged; no behaviour
   change).
4. `FrappeTimeline` wraps its comment composer in `<div data-sf-comment-box>` (the sidebar comment counter focuses it) —
   a DOM change only.
5. **Simulator fidelity changes that can affect consumers' own tests** (`createFixtureTransport`):
   - `submit_cancel_or_update_docs` follows bulk_update.py:51-114: Submit takes drafts only (submitting an already
     submitted document is now reported as **failed**, before it "succeeded" as an update), Cancel takes submitted
     documents only, Update skips cancelled ones; an **unknown name fails the whole request** (404; documents before it
     stay changed); 20–500 names answer with no `message` and the alert "Bulk operation is enqueued in background." (the
     job runs at once in the simulator); more than 500 → 417 "Too Many Documents".
   - `tag.add_tags` checks **write** on each document when the transport has permissions (tag.py:147-152 `update_tags`);
     the P27 test that read "no permission check" was corrected.
   - `get_docinfo` / getdoc docinfo `comments` carry `published` (load.py:158).
   - `add_comment` (social handler) truncates the parent's `_comments` entries at 100 characters (comment.py:130-131) and
     writes Mention Notification Log rows.
   - Mid-batch: `savedocs` re-attaches `new-…` Files of Attach / Attach Image fields to the inserted name (created in the
     last 60 minutes, same `file_url` and field); the upload stub records `optimize`.
6. **`FrappeFormView` saves after an Attach upload or Clear (mid-batch attachimage).** It now provides `FrappeAttachHost`,
   so an Attach / Attach Image field inside it saves the form after an upload or a Clear, as Desk's `frm.save()`
   (attach.js:45, 141) — "Update" on a submitted document (an `allow_on_submit` field). Pass `attachHost={false}` for the
   old value-only behaviour; `FrappeQuickEntry` passes it (Desk's quick-entry controls have no `frm`). A bare `FrappeField`
   outside a host still only sets / clears the value.
7. **Attach / Attach Image field behaviour** (`FrappeAttachField`, mid-batch): "Attach" opens the uploader dialog instead of
   the OS file picker; an unsaved document's upload is attached to its `new-…` name (was unattached; Frappe relinks it on
   insert); "Clear" asks for confirmation and, in a form, deletes the File via `remove_attach` (the File was kept); the link
   text is the stored URL (was the file name); the Attach Image thumbnail is now a hover / focus preview; the uploader
   rejects non-images for Attach Image and files ≥ the site's `max_file_size`.
8. **Form Sidebar uploader offers Optimize** (integrator `2dd3c6e`): Desk's sidebar keeps FileUploader's
   `allow_toggle_optimize` default (FileUploader.vue:305-307; attachments.js:249-258), so `FrappeAttachments` passes
   `allowOptimize` and forwards `optimize` to `upload_file` (on by default for images above 200 KB). Thumbnails, the
   public-file warning, Crop and Camera come with the shared `AttachDialog`.
9. **Design-system label Workflow → Lifecycle (mid-batch lifecycle).** `listBulkWorkflow` "Workflow" → **"Lifecycle"**
   (ar "سير العمل" → **"دورة الحياة"**; the opt-in `selectionMode="bar"` menu button) and `listBulkWorkflowNone` → "No
   lifecycle action applies to all the selected documents" (ar "لا يوجد إجراء في دورة الحياة ينطبق على كل المستندات
   المحددة"; the disabled item in the Actions menu). Consumers that do not override these keys see the new text; apps that
   override them (the CRM does, `CrmAppLayout.tsx:173-176`) see no change. Message keys, component / hook / prop names,
   test ids (`sf-bulk-workflow`), Frappe methods, fields, DocTypes and server-sent text are unchanged; Showcase and docs
   follow. Guard test `P36B.lifecycle.1` (no en / ar message value says Workflow).

### Fixed
- Simulator: bulk Submit of a submitted document succeeded; bulk calls had no 20 / 500 thresholds and an unknown name was
  reported as a per-document failure instead of failing the request (Changed 5).
- Simulator: `tag.add_tags` accepted a user without write.
- Simulator: docinfo comments lacked `published`, so the "Published" marker never showed.
- Attach / Attach Image (mid-batch; Desk mismatches of the previous control): an upload on an unsaved document went out unattached (no
  doctype / docname / fieldname, so Frappe could not relink it on insert); Clear left the File on the server and did not
  save; the site's `max_file_size` and Attach Image's `image/*` restriction were not enforced before the request (only the
  OS picker's `accept`).

### Deviations from Desk (each deliberate; details in `docs/audit/p36b/README.md` §4)
- **LinkInput picker mode** opens on click / Enter on a filled box (Desk's Link never does, link.js:35-41) and marks the
  current value (Awesomplete marks the highlight) — owner requirement (select parity); opt-in. Space types instead of
  opening, arrows wrap, no Ctrl+N/P bindings.
- **Report view** sends each document once (Changed 2).
- **Bulk outcome** is a status line + reload, not Desk's error dialog without refresh (Changed 1); no `task_id` progress bar.
- **Global Search:** no calculator (Desk `eval`s), random password, `#tag` search, Help table, executables or Marketplace
  rows; phones get an icon + full-screen dialog (Desk keeps a 300 px bar); the dialog adds an error state with Retry and
  ↑/↓/Enter navigation; "New X" goes to `/app/<slug>/new` (Desk may open Quick Entry); result links are the canonical
  `/app/<slug>/<name>`.
- **Form Sidebar:** assignees listed one per row with Done / × (Desk: avatar stack + "Assignments" dialog); no "Assign To
  User Group"; no upload percentage or Google Drive (Camera, Crop and Optimize arrived mid-batch); Library is a text
  search (no folder tree);
  empty-section texts; a refused tag pill is removed with the server message (Desk keeps it); not hidden on phones (Desk
  `hidden-xs hidden-sm`); not reproduced: sidebar image (the image menu is in the form header), Follow, Reviews,
  auto-repeat, page views; the comment list is in
  the sidebar slot (Desk: form footer). Attach "+" and Tags add / remove are offered to every reader as in Desk (the
  server refuses: handler.py:220-221, tag.py:152); removing an attachment still needs write (attachments.js:161).
- **Share / Like / Comments:** full name + id in share rows; an "Everyone" pill; a read-only hint naming the reason;
  `disable_document_sharing` is a prop (`sharingDisabled`); a saving share row is disabled until the answer; the liked-by
  list opens from the count button (Desk: hover only); comment edit is not optimistic (Desk shows the new text first);
  Delete / Publish are icon buttons with Desk's confirmations; the count focuses the comment box.
- **Attach / Attach Image:** no Google Drive / app upload handlers, no upload percentage (`fetch`); the cropper is
  dependency-free (no cropperjs; no rotate / zoom — Desk disables zoom too); Camera uses `getUserMedia` first on every
  device (Desk: the `capture` input on phones; the package falls back to it) and ignores
  `force_web_capture_mode_for_uploads`; the preview also opens on focus; Reload File re-sends this session's last local
  file; the image menu is in the form header and its Remove saves with the form's default action ("Update" when
  submitted; Desk: "Save"); `df.options` is not merged into the uploader options; the Clear lookup also uses Files this
  control uploaded (Desk pushes the new File into docinfo). The simulator does not run `optimize_image`.
- **Lifecycle:** Desk says "Workflow"; the design system says "Lifecycle" (owner wording) in its own chrome only — Desk
  shows no group label for workflow items in the Actions menu, so the label appears only in the opt-in bar button and the
  "none applies" item.

### Validation status
- **No real-site validation.** No Frappe site was contacted, seeded, read or written in batch 2. Evidence is jsdom + the
  in-package simulator: `tests/bulk-p36b.test.tsx` (21), `tests/form-sidebar-p36b.test.tsx` (23, incl. `.23` Optimize),
  `tests/social-p36b.test.tsx` (22), `tests/global-search-p36b.test.tsx` (15), `tests/linkinput-p36b.test.tsx` (13),
  `tests/attach-image-p36b.test.tsx` (37), `tests/attach.test.tsx` (6, adapted), `tests/lifecycle-p36b.test.ts` (1).
- Coverage of the fixed list is unchanged (**258 / 301**): FV.A20 / FV.A21 stay COMPLETE with new evidence; FV.G10 stays
  PARTIAL (the row test mounts `FrappeField` with `parent`, not `FrappeChildTable`) — `docs/audit/p35/COVERAGE.md` §9.
- Real-site validation stays **prepared, not run**: the catalogue gained 16 batch-2 tests (now **91**: 77 API, 7 browser,
  7 manual) — `docs/audit/p36/VALIDATION-MATRIX.md` §5 (L-BULK-5, V-REPORT-2, F-SB-ASSIGN-1, F-SB-ATTACH-1, F-SB-ATTACH-2,
  F-SB-TAGS-1, S-SHARE-1, F-SB-LIKE-1, F-SB-COMMENT-1, S-GSEARCH-1, S-GSEARCH-2; mid-batch F-ATTIMG-1 Optimize (manual),
  F-ATTIMG-2 Clear, F-ATTIMG-3 new-document relink, F-ATTIMG-4 `max_file_size`, F-ATTIMG-5 private default). Every
  real-site result is BLOCKED.
- Integration gates at this docs commit: `npx vitest run` — 81 files, 1624 passed, 10 todo, 0 failed (first batch-2 docs
  commit: 79 files, 1585; 0.7.0-dev.2 batch 2 before the merges: 74 files, 1492); `node e2e/frappe-site/matrix/render.mjs
  --check` current; `tests/frappe-site-guards.test.ts` 23 passed. Integrator gates (typecheck, boundaries, build, CRM
  regression): `docs/audit/p36b/README.md` "Integrator gate results".

## 0.7.0-dev.2 (unreleased) — P36

P36 — owner decisions on the P35 open items, and real-site validation **prepared, not run**. `package.json` `version` is
`0.7.0-dev.2` (not tagged, not published). Coverage of the fixed P35 list is unchanged (**258 / 301**,
`docs/audit/p35/COVERAGE.md` §8 lists the rows whose evidence changed). **No real-site validation has been done;** every
write path is still simulator-only. Index: `docs/audit/p36/README.md` (repository only).

Owner decisions (final): (1) Desk's header-actions selection is the List View standard; (2) CRM pickers migrate per usage,
by semantics only; (3) CRM confirmations use `AlertDialog`; (4) no CRM Commission `DataGrid` migration until its responsive
behaviour is verified; (5) Report view editing matches Frappe 15.110 by default, with an explicit opt-in. (2)–(4) are CRM
work; the package delivers (1) and (5). `DataGrid` is unchanged from 0.7.0-dev.1 (see Reverted).

### Added
- **List (Core)** — Ctrl/⌘-click on a row toggles its selection instead of opening it (Desk `list_view.js:1296-1306`; not
  on links).
- **Report view (`@solvfast/ui/frappe`)** — `FrappeReportView` `editable`: `"desk"` (default) | `"strict"` (adds the
  field-permlevel write, `write`-not-`create`, `submit` on submitted documents, `read_only_depends_on` always evaluated) |
  `(df, row, info) => boolean` (`info.desk` = Desk's verdict). Child-table cells are editable as in Desk and save through
  `frappe.client.set_value` on the child row.
- **Exports from `@solvfast/ui/frappe`** — `deskCanWrite`, `evaluateReportReadOnlyDependsOn`, `isNonStdField`,
  `rowFromSavedDoc`, `updateCachedRows`; types `ReportEditable`, `ReportEditInfo`, `ReportEditMode`, `ReportEditOptions`;
  `selectionAfterBulk(kind, outcome, count)` (Desk's selection outcome per bulk action, `src/frappe/list/bulk.ts`).
- **Messages** — `listNoActions` ("No actions available for the selection"), en + ar.
- **Simulator (not public)** — `reportSetValueHandler` in `src/frappe/testing/handlers/views.ts`: SIMULATED
  `frappe.client.set_value` with the child-table branch, the submit right and update-after-submit validation. It is **not**
  exported from `@solvfast/ui/frappe/testing` (the showcase imports it directly) and not part of the builtin handlers.
- **Real-site validation infrastructure (repository only, NOT RUN)** — `docs/audit/p36/VALIDATION-MATRIX.md` (every COVERAGE
  row classified, 75-test catalogue), `e2e/frappe-site/run-matrix.mjs` (matrix runner: `--dry-run`, `--write`,
  `--browser`), `staging-seed.py` / `staging-teardown.py` with `fixtures/staging/*.json`, `guards.mjs` /
  `staging_guards.py` / `production-denylist.json` (refuse production names, loopback, a missing owner approval or a
  private directory inside a repository), a FrappeForm / FrappeListView / FrappeViews harness, `tests/frappe-site-guards.test.ts`
  (23 tests).

### Changed (behaviour visible to 0.7.0-dev.1 consumers)
1. **List selection follows Frappe Desk's header actions by default** (owner decision 1). `ListView` and `FrappeListView`
   now default to `selectionMode="header"`: no bulk bar; with ≥ 1 row selected the header shows "{n} items selected" +
   Clear, and the primary action ("Add {DocType}" / `primaryAction`) is replaced in place by the Actions menu; clearing
   the selection restores it. `selectionMode="bar"` remains as an explicit opt-in (not Desk's layout).
   **What apps must do:**
   - Any `ListView` / `FrappeListView` with `selectable` (or `bulk`) and no `selectionMode` now renders the header mode:
     `bulkActions` are Actions-menu items, and the column titles are replaced by the count while rows are selected (header
     sorting is unavailable during a selection — offer `controls.sortMenu`). To keep the bar, pass `selectionMode="bar"`.
   - Put the "New" button in `primaryAction`, not `toolbarActions`: only `primaryAction` gives way to the Actions menu
     (Desk's swap); `toolbarActions` content is never hidden.
   - `renderBulkActions` content renders in the toolbar next to the Actions menu (header) instead of inside the bar.
   - In header mode the selected rows are resolved across pages (`rowByKey`), so Print's draft / cancelled check and the
     workflow `get_common_transition_actions` see every selected row; opting back into `"bar"` keeps the current-page-only
     `ctx.rows`.
2. Header mode swaps the primary action on the selection alone (Desk `list_view.js:1634`): when no action applies, the
   Actions menu shows a disabled "No actions available for the selection" item instead of bringing the primary action back.
3. `FrappeListView` / `useFrappeBulkActions` / `FrappeBulkActions`: **the selection after an action follows Desk's
   callbacks** (`selectionAfterBulk`). Edit and workflow actions keep the selection (the list reloads); Submit / Cancel
   clear it only when every document went through (a partial failure keeps it and reloads; a queued job keeps it, no
   reload); dismissing Clear Assignment's confirmation clears the selection and reloads (Desk's `reject_action`). Assign
   To / Apply Assignment Rule / Add Tags / Delete (clear on success) and Export / Print (keep) are unchanged.
4. **`FrappeReportView` / `isCellEditable` (LV.H1): inline editing follows Frappe 15.110's report view by default**
   (owner decision 5), verified from report_view.js `is_editable` + `build_row` and frappe-datatable's `=== false` check.
   On a DocType without a Table field, plain fields are editable and a field with `read_only_depends_on` is editable when
   it evaluates false on the loaded row (true → read-only); with a Table field `read_only_depends_on` is not evaluated; the
   write right is Desk's `can_write` (level-0 write or create) and the field's permlevel is not checked (the server
   silently resets such a change). Before (0.7.0-dev.1): `read_only_depends_on` fields were never editable, a permlevel
   without write locked the cell, and child cells were read-only. `editable="strict"` restores the per-permlevel check.
5. `FrappeReportView` refreshes the edited row (every loaded row of that document) from the returned document, sends
   nothing for an unchanged value, and treats a response without `message` as a failure — the editor stays open (Desk).
6. Repository only: `e2e/frappe-site/seed-crm-site.py` and `teardown-crm-site.py` now refuse to run (they targeted a
   production site); the legacy `seed.py` / `validate.mjs` and the harness proxy refuse anything but an approved staging site.

Unchanged: `DataGrid` (byte-identical to 0.7.0-dev.1: the `32rem` minimum and horizontal scrolling on phones), so
`FrappeChildTable` and other existing grids are unaffected. `package.json` `exports` unchanged.

### Reverted (owner decision, P36 batch 2)
- **DataGrid mobile card layout** — implemented in the 0.7.0-dev.2 work (W3, merge `7bd1595`: `DataGrid layout="table" |
  "cards" | "auto"`, `cardsBelow`, `minTableWidth`, `DataGridColumn.mobile`, the `coreGridEditRow` message, the showcase
  page, `e2e/datagrid-mobile.mjs`, `tests/datagrid-p36.test.tsx`) and reverted before release (`ccb232d`). Owner: no
  card-based mobile layout, no change to the table's responsive behaviour; horizontal scrolling on phones is acceptable
  for now; Frappe Table fields are not migrated to cards. `DataGrid` is unchanged from 0.7.0-dev.1. (`ListView`'s phone
  cards, `layout="cards" | "auto"` + `ColumnDef.mobile` from 0.7.0-dev.1, are a different feature and stay.)

### BREAKING (vs 0.7.0-dev.1)
- `isCellEditable(df, row, levels)` → `isCellEditable(df, row, { fields, levels, issingle?, child?: { name }, mode?: "desk" |
  "strict", onIssue? })`. Migrate: pass the DocType's `fields` and the user's `levels` in the options object; pass
  `mode: "strict"` for the 0.7.0-dev.1 permlevel check. (0.7.0-dev.1 was never released; 0.6.0 has no `isCellEditable`.)

### Fixed
- Header selection mode: the primary action no longer stays visible while rows are selected and no action applies.
- `FrappeReportView`: a response without `message` was treated as a successful save; an unchanged value sent a
  `set_value` request.
- The Report view editability deviation recorded in P35 (`views.md` §3, "deliberately not :772-777") rested on a misread of
  Desk; the rule now matches 15.110 (Changed 4).

### Docs
- `docs/LIMITATIONS.md`, `docs/FRAPPE.md`, `docs/CONSUMING.md`, `docs/release/LISTVIEW-FRAPPE-PARITY.md`: header selection is
  the default; Report view editability; real-site status "prepared, not run"; Frappe 15.110 server
  rules the validation run must confirm (read from source, not yet observed on a site).
- `docs/components/list.md` (selection default, "The selection after an action"), `views.md` §3 (truth table, save path,
  opt-in), `docs/FEATURES.md` (F20, F21, C3, C4) — updated by the workstreams.
- `docs/audit/p35/COVERAGE.md` (§8 P36 changes; no status change), `docs/audit/p35/CRM-MIGRATION.md` (§5 decisions),
  new `docs/audit/p36/README.md` and `VALIDATION-MATRIX.md` (repository only).

### Validation status
- **No real-site validation.** No Frappe site was contacted, seeded, read or written in P36; every real-site result in
  `VALIDATION-MATRIX.md` is BLOCKED (not run). Running it needs an owner-approved, isolated staging site
  (`docs/audit/p36/README.md` §"What the owner must provide").
- Evidence for the P36 changes is jsdom / simulator only (`tests/list-selection-desk.test.tsx`,
  `tests/list-selection-header.test.tsx`, `tests/frappe-views-report.test.tsx` 26 `LV.H1`, `tests/frappe-site-guards.test.ts`
  23).
- Integration gates (batch 2, after the DataGrid revert): `npx vitest run` — 74 files, 1492 passed, 10 todo, 0 failed
  (batch 1 before the revert: 75 files, 1505; 0.7.0-dev.1: 72 files, 1415 passed); `npm run typecheck` exit 0; `check-boundaries` source rules OK. Not run at integration: `npm run build` (so `dist/styles/full.css` for consumers without Tailwind has not been rebuilt), `check:package`, `showcase:build`, `e2e/showcase-smoke.mjs` (its list checks were rewritten for the header
  default by W1 and have not run), `e2e/consumers/run.sh`.

## 0.7.0-dev.1 (unreleased)

P35 — Form View / List View coverage. Coverage of the fixed P35 requirement list (`docs/audit/p35/COVERAGE.md`, repository
only): **148 / 301 = 49.2 % at 0.6.0 → 258 / 301 = 85.7 %** (Form 155 / 181, List 103 / 120). **No authenticated real-site
validation has been done; every write path is simulator-only** (`docs/LIMITATIONS.md`). `package.json` `version` is
`0.7.0-dev.1` (not tagged); `files` now also ships `docs/components/views.md` and `docs/components/p35-core.md`.

Exports: **0 removed** against 0.6.0 (snapshot of the built `dist/*.d.ts`, TypeScript checker: `.` 466 → 553, `./frappe`
494 → 620, `./frappe/testing` 25 → 29, `toast` / `chart` / `form` unchanged); `package.json` `exports` unchanged (13
entries). 66 exports changed signature, all widening; the ones a consumer could notice are listed under "Export
signatures" below.

Gates (integration, at `826013d`; `410169d` changes only `e2e/consumers/run.sh`, whose gate was re-run): typecheck exit 0;
`npm test` 72 files, 1415 passed, 10 todo, 0 failed; `npm run build` exit 0 (775 files, 888.7 kB packed; extracted styles
regenerated identical); `check:boundaries` OK (source + dist rules); `check:package` OK (13 exports, 507 built files);
`showcase:build` OK; `e2e/showcase-smoke.mjs` PASS (73 sections × light / dark × en / ar, 0 page / console errors);
`e2e/consumers/run.sh` both clean consumers (Tailwind 3 + preset; no Tailwind) tsc + build OK, one React copy. None of these
is a real-site check.

### Added
- **Form (`@solvfast/ui/frappe`)**
  - `FrappeQuickEntry` (Desk's Quick Entry dialog over `FrappeFormView`, "Edit Full Form" hand-over), `useQuickEntryHost`,
    `quickEntryFields` / `quickEntryFilter` (port of quick_entry.js:59-110); `FrappeForm` opens it from a Link's
    "Create a new X" when the target is quick-entry eligible; `FrappeFormProps.onOpenFullForm`.
  - `FrappeFormView` slots and options: `menu`, `extraTabs`, `fieldFilter`, `hotkeys`; header image from `meta.image_field`;
    "See on Website" (`__onload.is_website_generator` + `published` + `route`, fallback `has_web_view`).
  - Undo / Redo: `DocStore.undo/redo/canUndo/canRedo/eraseHistory`, `HistoryEntry`; Ctrl/⌘+Z, Ctrl/⌘+Shift+Z, Ctrl/⌘+Y.
  - `FormController`: `addCustomButton` / `removeCustomButton` / `clearCustomButtons` (grouped buttons form a dropdown),
    `save(action?)`, `checkMandatory()`, `selectedWorkflowAction`, `undo()` / `redo()` / `canUndo` / `canRedo`;
    `before_workflow_action` is abortable; `FrappeWorkflowActionsProps.beforeApply` / `afterApply`.
  - Server save errors on fields: `fieldErrorsFromFrappeError` (MandatoryError, LinkValidationError).
  - Fieldtypes: Autocomplete control (`df.options`); `SUPPORTED_FIELDTYPES`, `analyzeFieldtypes`, `FieldtypeIssue`.
  - `useUnsavedChangesBlocker` (router-agnostic in-app navigation guard); `defaultLinkHref`; `FormServices.builtin`,
    `FormServices.quickEntry`.
  - Client / boot: `getDoc` keeps getdoc's `_link_titles` (`linkTitlesOf`, `LoadedDocWithTitles`); `userDefaultsFromBoot`,
    `FrappeBootPayload.defaults` / `user_permissions`, `FrappeBoot.userDefaults`.
- **Record (Core `@solvfast/ui` + `@solvfast/ui/frappe`)**
  - Core: `RecordMenu`, `groupMenuItems`, `RenameDialog`, `PrintPreviewFrame`, `printSrcDoc`, `ConnectionsPanel`,
    `EmailComposer`, `isValidEmail`, `ReminderDialog` (+ `toFrappeDatetime`, `remindAtFor`, `reminderSetText`).
  - Frappe: the form ⋯ menu `FrappeRecordMenu` + `formMenuItems` / `FORM_MENU_ORDER` / `printAllowedForStatus` /
    `customizeHref` (Print, Email, Links, Duplicate, Copy to Clipboard, Rename, Reload, Delete, Remind Me, Undo / Redo,
    Customize, New — Desk's order and rules); `FrappeFormPrint`, `FrappePrintPreview` (+ `downloadPdfUrl`, `printViewUrl`,
    …); `FrappeConnections`, `connectionsFromMeta`, `useOpenCounts`; `FrappeEmailComposer`, `emailMakeArgs`;
    `FrappeReminder`.
- **List**
  - Core: `GroupBySidebar` and `ListView` `aside` / `asideOpen`; multi-bucket grouping (`GroupBucket`); page-size picker
    (`ListPagination pageSize/pageSizes/onPageSize`, `useListState().setPageSize`, `ListViewProps.pageSizes`); "Select all
    {n} matching" (`ListViewProps.selectAllMatching`, `BulkAction.allMatching`, `SelectionMatching`); phone cards
    (`ListViewProps.layout: "table" | "cards" | "auto"`, `ColumnDef.mobile`); `SavedFilter.global`, `SaveFilterOptions`,
    `SavedFilters canSaveGlobal`, `ListViewProps.savedFiltersGlobal`; `FilterField.operators`; `ListActions.removeCondition`.
  - Frappe: workflow state in the row indicator from the DocType (`indicatorWorkflowFromMeta`); Assigned To / Tags filter
    fields, per-user / per-tag grouping, `TagsCell`; group-by sidebar with server counts and tag stats (`sidebar`,
    `FrappeGroupBySidebar`, `useGroupByCounts`, `useTagStats`) + "Toggle Sidebar"; "Add {DocType}" (`create`,
    `FrappeListCreate`); menu entries User Permissions / Role Permissions Manager / Customize / List Settings
    (`FrappeListSettingsDialog`, `save_listview_settings`), `onNavigate`, `userPermissionsUrl`, `rolePermissionsUrl`,
    `customizeUrl`; typed Bulk Edit value (`BulkEditValue`); `DESK_PAGE_SIZES`; `actsAsSystemManagerFor`.
- **Views** — Core: `ViewSwitcher`, `ViewToolbar`, `ImageGrid`, `ImageView`, `KanbanBoard`, `CalendarMonth` and helpers;
  Frappe: `FrappeViews`, `availableViews`, `FrappeReportView` (column picker incl. child fields, permission-aware inline
  edit, totals), `FrappeImageView`, `FrappeKanbanView` (Kanban Board or Select-field mode), `FrappeCalendarView`,
  `useFrappeViewList`. Gantt, Dashboard, Map, Tree and Inbox are not implemented (`docs/components/views.md` §7).
- **Core capabilities for the CRM** — `StatusBadge` / `StatusDot` `color` (+ `STATUS_PALETTE`, `resolveStatusColor`,
  `statusColorStyles`); `LifecycleStateItem.step` (`past` / `current` / `future` / `skipped` / `failed`); `FileDropzone`;
  `SearchCombobox` static `options`, `multiple`, `values`, `variant`; `TimelineItem.icon` rendered + `tone`,
  `Timeline onItemSelect` / `showActor`; `Suggestion.group` / `icon` (LinkInput, TagInput); `IconStatCard trend`;
  `EmptyState`; `RichTextEditorHandle` (`insertText`, `insertHtml`, `focus`, `getHtml`) + `toolbarEnd`; `MonthInput`;
  `Stepper overflowCue` / `followCurrent`; `AssigneeGroup` list variant shows `description` under the name.
- **Integration (defaults and wiring)** — `FrappeForm` `menu?: boolean | FrappeFormMenuOptions | ReactNode | ((ctx) => ReactNode)`
  and `connections?: boolean | FrappeFormConnectionsOptions` (types exported; `FrappeFormMenuOptions.onOpened(doc, "duplicate"
  | "new")`); `FrappeFormView` `menu` also takes a function of `FrappeFormMenuContext` (`frm`, live `doc`, `dirty`, `reload`,
  `showTab`, `tabs`); `FrappeListCreate.onOpenFullForm` / `defaults`; `FrappeListViewProps.onQueryStateChange` (FrappeViews
  uses it to carry the List view's filters and sort); `FrappeProviderProps.userDefaults` / `FrappeSettings.userDefaults`;
  Core `ColumnDef.status` (`color` / `tone` / `variant` → the default cell renders a `StatusBadge`).
- **Simulator (`@solvfast/ui/frappe/testing`)** — handlers receive a `FixtureContext` (exported type: permission engine,
  `assertDoc` / `assertDoctype`, the transport's row filter `rows`, `printSettings()`, clock, user, options); two-argument
  handlers still work. The entry re-exports `KANBAN_BOARD_FIXTURE_META`, `VIEWS_DEMO_META`, `viewsDemoBackend`.
  SIMULATED handlers for `get_group_by_count`, `get_sidebar_stats`,
  `save_listview_settings`, `get_open_count`, `get_html_and_style`, `communication.email.make`, `get_email_template`,
  `create_new_reminder`, `get_kanban_boards`, `update_order_for_single_card`, `calendar.get_events`.
- **Showcase** — SIMULATED pages `#frappe-form-p35`, `#frappe-record-actions`, `#p35-list`, `#frappe-views`; Core pages
  `core-fields`, `file-dropzone`, `combobox-p35`, `empty-trend`, `record-p35`, `editor-stepper-p35`, `record-extras`.

### Changed (behaviour visible to 0.6.0 consumers)
The 32 behaviour changes reported by the integration (`ws/integration.md` §2), in its order, then the export signatures.

**Integration**
1. `FrappeForm` renders Desk's ⋯ menu (`FrappeRecordMenu`) by default; `menu={false}` opts out, a node replaces it.
2. `FrappeForm` adds a "Connections" tab by default when the DocType has a dashboard (`meta.__dashboard` with
   transactions); a form without Tab Breaks therefore gets a "Details" + "Connections" tab bar. `connections={false}` opts out.
3. Duplicate / New from that menu open the unsaved document in the same form; saving it inserts a new document. The form's
   `name` prop is unchanged — route with `menu.onOpened`.
4. `FrappeForm` no longer passes the loaded docinfo, or offers Reload, when the shown document is not the loaded name
   (local copy, new document, saved amendment). Before, a saved amendment and the cancelled original shared docinfo.
5. `FrappeProvider` forwards `boot.userDefaults` to new documents (FrappeForm, Quick Entry, list create);
   `userDefaults={false}` opts out; the app's own `newDocDefaults.userDefaults` wins.
6. `FrappeListView create={{ … }}` with neither `render` nor `onCreate`: before, no Add button; now Add opens
   `FrappeQuickEntry` (eligible DocType), or calls `create.onOpenFullForm`, or shows the Quick Entry dialog with the whole form.
7. `FrappeViews` carries the List view's filters and sort into the other views.
8. `TagInput` closes its suggestion list after Enter / comma creates a tag.
9. Simulator (`@solvfast/ui/frappe/testing`, SIMULATED): record / list / views handlers refuse through the permission
   engine (if_owner, User Permissions, shares) with Frappe's messages instead of a role-only check; `get_group_by_count` /
   `get_sidebar_stats` apply child-table filters and row permissions, equal counts ordered by value; `get_events` supports
   every simulated operator and needs read, `update_order_for_single_card` needs write; `get_docinfo` lists stored
   Communications and `get_communications` returns them (was `[]`); a stored "Print Settings" single also governs the
   builtin multi-PDF print check.

**Form**
10. **Ctrl/⌘+S runs the visible primary action** (Save / Submit → confirm / Update / Amend; Desk's
    `trigger_primary_action`), at document level, only the topmost form; it blurs the focused input first and does nothing
    with `saveDisabled`, without rights or while workflow actions replace the buttons; `hotkeys={false}` opts out. Before:
    save / update, only with focus inside the form.
11. A dirty submitted document shows **Update and no Cancel** (toolbar.js:668-689).
12. **Amend needs the amend and the create right.**
13. Duplicate / Amend copies start from the new-document defaults, with `__run_link_triggers` and `modified_by` reset
    (`no_copy` fields get their default; child rows keep `_amended_from`).
14. **Link "Create a new X" needs the target's create right by default** (was: whenever `onCreateNew` was given).
15. **The open-record link is hidden without read on the target**, and for a session without roles. App overrides
    (`canCreate`, `linkHref`) still decide alone.
16. **Unsupported fieldtypes** (Signature, Geolocation, Barcode, Icon, …) **are read-only** and listed in the form's
    banner (were editable text boxes).
17. `""` in a required field no longer forces a collapsible section open (only `null`, section.js:150).
18. A new document of a workflow DocType gets the workflow's default state.
19. The form header shows the `image_field` avatar and "See on Website".
20. `frm.save("Submit")` asks for confirmation first (Desk `savesubmit`).

**List**
21. **`FrappeListView` shows the page-size picker by default** (20 / 100 / 500 / 2500, stored in `user_settings`
    `List.sf_ui.pageSize`); `pageSizes={[]}` hides it.
22. **System Managers see four more ⋯ entries:** User Permissions, Role Permissions Manager, Customize, List Settings
    (`menu={{ … : false }}` per entry). Import also navigates through `onNavigate` when given.
23. **The empty-state "Create your first …" needs the create right** (was ungated).
24. **The localStorage saved-filter adapter rejects duplicate names** (it replaced them).
25. **Workflow DocTypes get the workflow indicator by default** (`workflow={false}` opts out); with the width cap it takes
    Desk's Status slot.
26. The Frappe group-by "no value" bucket is labelled **"Not Set" / "No Tags"** (was "—"); Assigned To / Tags rows go into
    one group per user / tag, user groups labelled with full names.
27. Saved filters ask for confirmation before removal (System Managers also get an "Is Global" checkbox in FrappeListView).
28. Group-row React keys are prefixed by the group.

**Core**
29. `AssigneeGroup variant="list"` renders `Assignee.description` as a second line (rows without one are unchanged).
30. `RichTextEditor` is a `forwardRef` component: JSX use is unchanged; calling it as a plain function no longer type-checks.
31. `SearchComboboxProps.search` / `onSelect` are optional.
32. `TimelineItem.icon` is rendered (it was ignored).

Also from WS1 (not in the integration list): workflow transitions run Desk's pre-steps — mandatory check (incl.
`mandatory_depends_on`) → `before_workflow_action` → `apply_workflow` → `after_workflow_action`; `frm.save()` checks the
right first.

**Export signatures** (no export removed; every change widens, but these can be noticed):
- `RichTextEditor`: function component → `ForwardRefExoticComponent<RichTextEditorProps & RefAttributes<RichTextEditorHandle>>`.
- `GroupByOption.groupOf` may return `GroupBucket | GroupBucket[]`: code that *calls* it must handle an array; code that
  implements it is unaffected.
- `SearchComboboxProps.search` / `onSelect` are optional — a narrowing only for code that reads the props.
- `Messages` gained required keys and the message-key union grew: a full hand-typed `Messages` object, or a `t` typed
  against 0.6.0's keys passed to `operatorLabel` / `TimelineContext.t` / `buildFrappeListMeta` / `columnsFromMeta` /
  `filterFieldsFromMeta`, no longer type-checks. `useLocale().t` and `Partial` messages are unaffected.
- `FormController`, `DocStore` and `FormServices` gained required members (undo / redo / canUndo / canRedo, custom buttons,
  `save`, `checkMandatory`, `selectedWorkflowAction`, `eraseHistory`, `builtin`): only hand-written mocks need them.
- Widened (optional props / params, new union members): e.g. `ListViewProps`, `ColumnDef` (`mobile`, `status`),
  `FrappeListViewProps`, `FrappeFormProps` / `FrappeFormViewProps` (`menu` also a function), `FrappeProviderProps`
  (`userDefaults`), `FixtureHandler` (optional `ctx`), `BulkAction.run` / `resolveBulkActions` / `SavedFiltersStorage.save`
  (optional extra parameter), `copyDoc` / `amendDoc` / `buildLayout` (optional option), `FrappeListOptions.workflow`
  (accepts `false`). `FormSkeleton` moved to its own module and is still exported from `@solvfast/ui/frappe`.

### Fixed (native Frappe 15.110 mismatches, `docs/audit/p35/C-native.md`)
- F1 Ctrl+S (above). F2 workflow pre / post steps (above). F3 getdoc `_link_titles` are kept and seed the link-title cache,
  so saved forms show Link titles without a search. F4 Link create / open permission defaults (above). F5 Update without
  Cancel (above; `tests/parity/review-r1.test.ts` updated to the native expectation). F6 in-app navigation:
  `onDirtyChange` + `useUnsavedChangesBlocker`. F8 Amend right and copy defaults (above). F7 stale `docs/FRAPPE.md` /
  `docs/LIMITATIONS.md` (Docs below). **F9 not fixed:** no source boundary rule yet forbids `src/frappe/**` from importing
  `./testing` (the dist rule exists).

### Docs
- `docs/FRAPPE.md` rewritten: the entry's contents, every whitelisted method called (rows via `reportview.get`;
  `get_list` for lookups only), writes, `user_settings`, realtime, validation status.
- `docs/LIMITATIONS.md` rewritten for 0.7.0-dev.1: no authenticated real-site validation, simulator-only areas, views not
  implemented and why, known bugs; stale "Not supported: child tables, realtime, per-user list settings" removed.
- `docs/components/forms.md` (P35 APIs, behaviour changes, regenerated fieldtype table — Attach uploads), `record.md` §5,
  `list.md` (stale "selection-bar buttons only", "sidebar not reproduced", "List Settings read only" removed),
  `views.md` (new), `p35-core.md` (new) — both now shipped (`package.json` `files`); integration added forms.md §2.3 / §2.4
  (provider defaults, menu / connections / `FrappeFormMenuContext`), list.md `create` defaults and `onQueryStateChange`,
  record.md / views.md simulator notes, p35-core.md status columns and TagInput.
- `docs/audit/p35/COVERAGE.md`, `docs/audit/p35/CRM-MIGRATION.md` (new); `docs/release/COMPONENT-COMPLETION-MATRIX.md` and
  `LISTVIEW-FRAPPE-PARITY.md` marked superseded where stale.

## [0.6.0] — 2026-11-06

Version decision: **0.6.0** (minor), not 0.5.1. Reason, checked on the public surface `v0.5.0..HEAD`: `src/index.ts` gains
new exports (ExportDialog, DataImportDialog, the import model / views / labels, buildCsv / parseCsv / saveBlob …);
`src/frappe/index.ts` and `package.json` `exports` are unchanged; nothing is removed or renamed (`GroupedImportWarnings` /
`ImportFieldOption` are now aliases of identical Core types; `ExportDialogLabels` gains optional keys). Behaviour visible to
existing consumers changes on purpose: `FrappeExportDialog` labels follow the language (Arabic under `ar`), an empty
selection shows a hint, the File Type resets to CSV on each opening, and both import / export dialogs keep wide content
inside at phone widths. New public API + intentional visual change = minor under the policy above. Dev builds were numbered
0.5.1-dev.1 … dev.5 before this check; they continue as 0.6.0-dev.N. No release commit or tag.

### Added (additive; dev builds 0.6.0-dev.N — not released)
- **Core `ExportDialog`** (core entry): the Design System's Export Data dialog without a backend — File Type, Export Type
  (All / Filtered or Selected (n) / 5 Records / Blank Template, optional counts), field groups with label, key and
  "(Mandatory)", Select All / Select Mandatory / Unselect All, `lockMandatory`, `defaultSelection`, validation (nothing
  selected), loading, error (`renderError`) and success (closes) states; en / ar labels from the message catalogue
  (`export*` keys). `onExport({ fileType, records, fields })` — the host writes the file. Utilities: `buildCsv`,
  `parseCsv`, `saveBlob`, `mandatorySelection`, `orderedSelection`.
- `ExportDialog`: `filtered` (default Export Type = Selected (n) with a selection, else Filtered Records when the list is
  filtered, else All Records; never Blank Template unless `defaultRecords` asks), `ExportField.note` (e.g. a conditional or
  update-only requirement shown after the key).
- Import requirements: `ImportField.requiredOn` (create-only / update-only mandatory), `ImportField.requiredWhen`
  (conditional: `{ test, label, on }`), `validateImport(…, importType)` and `isMandatoryFor`; Update Existing Records checks
  that each row matches an existing record (no duplicate flags then).
- **Core `DataImportDialog`** (core entry): the Data Import tool's steps (Upload → Preview → Import → Result) behind a
  `DataImportAdapter` (`parse`, `fields` with mandatory / per-value checks / aliases, `duplicates`, `run` or
  `runUnavailable: reason`, `template` → the Core ExportDialog). Client-side auto-mapping, per-row validation, duplicate
  detection (existing records and within the file), column mapper, duplicate handling, progress and the run's result —
  never a success the run did not report. Model: `autoMapColumns`, `validateImport`, `importableRows`,
  `importPreviewColumns`. Views: `ImportPreviewTable`, `ImportWarningsPanel`, `ColumnMappingForm`. Labels:
  `DATA_IMPORT_LABELS_EN/AR` (moved to Core, still exported from `/frappe`), `IMPORT_DIALOG_LABELS_EN/AR`.

### Changed (no API change)
- `FrappeExportDialog` renders the Core `ExportDialog` (same props, same `download_template` request); its labels now
  default to the catalogue (Arabic under `language: "ar"`), and an empty selection shows "Select at least one field".
- A host re-render with new-but-equal `groups` / adapter no longer resets the user's picks in `ExportDialog` or the
  unsaved column mapping in `DataImportDialog` (reset only on open or a structural change).
- Phone widths: the Export / Data Import dialogs (Core and `FrappeDataImport`) keep their content inside the dialog
  (`grid-cols-[minmax(0,1fr)]`): a wide preview grid scrolls horizontally instead of widening the dialog past the screen.
- `FrappeImportPreview`, `FrappeImportWarnings`, `FrappeColumnMapping` render the Core views; `FrappeDataImport` keeps its
  server orchestration (every step a server request) on those views.

## [0.5.0] — 2026-11-06

### Added (additive API and an opt-in visual mode = minor per the policy above; tested as dev builds 0.4.1-dev.1 … dev.2)
- **Desk's selection layout for the List View** (Frappe 15.110 `list_view.js:590-598, 1613-1634, 1855-2127`): `ListView` /
  `FrappeListView` `selectionMode="header"` — no bar row; the header shows "{n} items selected" + Clear; the toolbar's new
  `primaryAction` gives way to an **Actions** menu (`ListActionsMenu`) while rows are selected. Default `"bar"`: no change for
  existing consumers. Shift-click range selection (`:1400-1421`).
- **Typed bulk actions**: `BulkAction` gains `tone`, `hidden(ctx)`, `disabled(ctx)` (with a reason), `confirm`, `group`;
  `resolveBulkActions`, `useBulkActionRunner`, `BulkActionContext`, `BulkActionConfirm`.
- **`AssignDialog`** (Core): Desk's Assign To dialog — users, Assign to me (also for single-assignee hosts), current assignees,
  optional Complete By / Priority / Comment.
- **`useFrappeBulkActions`** (`/frappe`): Desk's Actions (order, gates, workflow items asked on every opening, dialogs) as data;
  `FrappeBulkActions` renders the same as bar buttons. `FrappeListView` `selectionMode="header"` uses it (Assign To → `AssignDialog`).

### Fixed
- `ListView.onSelectionChange` fired only when the NUMBER of selected rows changed: unchecking A and checking B in one update
  left a host that mirrors the selection with A — and its bulk action on the wrong record. It now fires on
  every change of the selected set.

## [0.4.0] — 2026-11-04

Frappe-integrated components: the `@solvfast/ui/frappe` entry (client, provider, hooks, `FrappeListView`, `FrappeForm`,
workflow, assignment, timeline, Import / Export, permissions) and the simulator `@solvfast/ui/frappe/testing`; the CRM
handoff is `docs/release/CRM-HANDOFF.md`. **Known limitation:** the Frappe layer is verified against recorded 15.110
responses and the simulator only; no authenticated real-site session or write has been verified yet (docs/LIMITATIONS.md).

### Added
- **Desk Like (the list's favorite heart).** Core `LikeToggle` (a `<button aria-pressed>`, not optimistic, pending /
  error states) and `ListTable` / `ListView` `like`; `FrappeListView` shows it by default for a logged-in user
  (`like={false}` to opt out, `onLikeError`), toggles through `frappe.desk.like.toggle_like`, updates the cached rows
  without a reload, and offers Desk's "Liked by me" filter (`_liked_by like %user%`). Simulator support.
- **Attach / Attach Image upload** in `FrappeField` / `FrappeForm` (`FrappeAttachField`): file picker → `upload_file`,
  attached to the saved document, private unless the field / DocType makes attachments public, `file_url` stored,
  pending and error states, image preview, Clear.


Work towards 0.4.0 (Frappe-integrated components) on branch `feat/0.4.0-frappe`; see docs/CONTRACT-0.4.md.

### Already in the published 0.3.0 tarball but missing from this changelog (published content ≠ tag `v0.3.0`)
- Column manager: PMO's design (`66af191`).
- Date filters like Frappe's — timespans, `between` on dates (`63bbd1b`).

### Added (in progress)
- `@solvfast/ui/frappe`: the 0.4.0 integration contract (`contract.ts`): metadata bundles, documents and docinfo,
  permissions, structured errors, client surface (documents, workflow, assignment, comments), query keys and
  invalidation rules, realtime port, simulated-backend input.
- Real Frappe 15.110 metadata fixtures (`tests/fixtures/real-15.110/`) and the read-only capture script.

## [0.3.0] — 2026-10-19

Additive: every component in PMO's `components/ui` is now in the package, in the package's look, so PMO and new
BildFast projects can import them from `@solvfast/ui`. Two new entries with optional peer dependencies:
**`@solvfast/ui/chart` needs `recharts` 2**, **`@solvfast/ui/form` needs `react-hook-form` 7** (docs/CONSUMING.md §7).
Apps that don't use the new parts see no change: the existing parity suites were rerun (docs/VALIDATION.md).

### Added — Design System v0.3.0 primitives (as in PMO)
- `Alert` (`AlertTitle`, `AlertDescription`), `Progress`, `Toggle` (+ `toggleVariants`), `ToggleGroup` / `ToggleGroupItem`,
  `StatusDot`, `Pill`, `Accordion` (`AccordionItem`, `AccordionTrigger`, `AccordionContent`), `Collapsible`
  (`CollapsibleTrigger`, `CollapsibleContent`), `Breadcrumb` (`BreadcrumbList`, `BreadcrumbItem`, `BreadcrumbLink`,
  `BreadcrumbPage`, `BreadcrumbSeparator`, `BreadcrumbEllipsis`), `Pagination` (`PaginationContent`, `PaginationItem`,
  `PaginationLink`, `PaginationPrevious`, `PaginationNext`, `PaginationEllipsis`), `Slider`, `AspectRatio`, `HoverCard`
  (`HoverCardTrigger`, `HoverCardContent`), `ContextMenu` (+ 14 parts), `Menubar` (+ 15 parts), `NavigationMenu`
  (+ 7 parts and `navigationMenuTriggerStyle`).
- Their popups render inside the theme scope and carry the package's popper glass, as the dropdown menu does (hover
  card, context menu, menubar; also the navigation menu's panel, which Radix keeps inline).
- Arabic: pagination and breadcrumb strings come from the package messages; their chevrons, and the context-menu and
  menubar sub-menu chevrons, point the reading way; `Progress` fills from the right.

### Added — from PMO
- `SearchCombobox` (+ `ComboOption`, `SearchComboboxProps`): PMO's async combobox (Link fields, repo pickers) without
  React Query. It loads when opened and 200 ms after typing stops, ignores late answers to older searches, and shows
  "Loading…" instead of "empty" while a search runs. Same props; `queryKey` is optional (a reset key).
- `RichText`, `RichTextEditor`, `sanitizeHtml`, `htmlIsEmpty`: PMO's rich-text editor and viewer, with the package's
  field look and toolbar labels in Arabic and English. The rich-text styles ship in theme.css / full.css (`.sf-rich-text`).
- `PageHeader` (back button, title, subtitle, details row, actions; router-free: `onBack`) and `EditableTitle`.
- New message keys: `back`, `loading`, `pagination`, `previous`, `next`, `morePages`, `breadcrumb`, `editTitle`,
  `textFormatting`, `bold`, `italic`, `underline`, `strikethrough`, `bulletedList`, `numberedList`.

### Added — new entries (optional peer dependencies; the core never imports them)
- **`@solvfast/ui/chart`**: `ChartContainer`, `ChartTooltip`, `ChartTooltipContent`, `ChartLegend`, `ChartLegendContent`,
  `ChartStyle`, `ChartConfig` — the Design System's chart helpers. **New optional peer dependency `recharts`
  `^2.15.0`.**
- **`@solvfast/ui/form`**: `Form`, `FormField`, `FormItem`, `FormLabel`, `FormControl`, `FormDescription`,
  `FormMessage`, `useFormField` — the Design System's react-hook-form bindings. **New optional peer dependency
  `react-hook-form` `^7.50.0`.**

### Added — shell
- `PageHeader` inside `AppShell`: a text title becomes the top bar's title (the page's one `<h1>`, as on Sear's pages)
  while the header is mounted. The header then shows only its back button, subtitle, details and actions. AppShell's
  `title` prop still wins; outside a shell the header has its own `<h1>`.
- `MobileNav` `primary` (also `AppShell` `mobile.primary`): the app picks the mobile bar's items, and "More" lists the
  whole navigation tree. Without it nothing changes (an app whose navigation is all groups got only "Home" and "More").

### Changed
- **`ColumnManager` is PMO's column picker (Frappe CRM's), at the owner's request.** It replaces Sear's checkbox list
  with up/down buttons, so `ListView` and `FrappeListView` get it too:
  - the shown columns are rows you drag by their grip (mouse, touch or pen), or move with ↑ / ↓ on the focused grip;
    the new position is announced;
  - × removes a column;
  - **Add column** opens a searchable list of every other field.
  - Locked columns stay listed at the top. Keys the menu doesn't manage (locked, or not loaded yet) keep their place.
  - New messages: `editColumns`, `addColumn`, `moveColumn`, `moveColumnHint`, `removeColumn`, `columnMoved`,
    `lockedColumn`.
- **Date filters work like Frappe's, at the owner's request** (frappe/public/js/frappe/ui/filters/filter.js):
  - Datetime fields (e.g. Created On) offer Is, After, Before, On or After, On or Before, Between, Timespan and Fiscal
    Year. Date fields also offer Equals / Not equals.
  - "Is" takes Set / Not Set. Between takes From / To (either may be empty). Timespan offers Frappe's 24 periods.
    Fiscal Year offers the site's fiscal years.
  - New operators `between`, `timespan` and `fiscal_year`, with values `"YYYY-MM-DD,YYYY-MM-DD"`, a TIMESPANS key and a
    FiscalYear name.
  - New helpers `operatorsFor`, `defaultOperator`, `operatorLabelKey`, `timespanRange`, `splitRange` / `joinRange`.
  - New props `fiscalYears` / `loadFiscalYears` on `ListView` and `FilterBuilder`. A new date condition starts on
    Between.
  - Client-side date filtering compares calendar days, as the Frappe layer already did: After 15 Oct excludes all of
    15 Oct. Timespans match Frappe's server dates, tested against Frappe 15.110's own output for 7 dates × 24 periods.
  - The Frappe entry sends `between`, Frappe's native `timespan`, and Fiscal Year as a `between` over the year. It reads
    the site's Fiscal Year records (ERPNext) only when the filter opens or a query needs them, once per session; none
    means the option isn't offered. `fiscalYears={false}` turns it off.

### Dependencies
- New: `@radix-ui/react-accordion` 1.2.20, `-aspect-ratio` 1.1.15, `-collapsible` 1.1.20, `-context-menu` 2.3.7,
  `-hover-card` 1.1.23, `-menubar` 1.1.24, `-navigation-menu` 1.2.22, `-progress` 1.1.16, `-slider` 1.4.7, `-toggle`
  1.1.18, `-toggle-group` 1.1.19. They are from the same Radix release as the existing pins, so they reuse the installed
  Radix internals (one copy each; no new internal packages).

### Fixed
- `DateField`, `TimeField`, `DateTimeField`: with an `id` and no `aria-label`, the field is named by its
  `<label htmlFor>`. Before, the name was always "Date" / "Time" / "Date and time", which overrode the label. The
  selected value is now the field's description. Without an `id`, nothing changes.
- Relative to PMO, `sanitizeHtml`: content inside any non-allowed element (`<font>`, `<section>`, a custom tag…) was
  not sanitized, so `<img onerror>`, `javascript:` links and `on*` / `style` attributes got through; `htmlIsEmpty`
  parsed the raw value into a live element (an `<img onerror>` would run); the editor wrote the raw value into the
  page. The package rebuilds the HTML from an allowlist, parses inertly, and only writes and emits sanitized HTML.
- Relative to the Design System: `Progress` passes `value` to Radix (it had no `aria-valuenow`); the display names of
  `MenubarShortcut` and `BreadcrumbEllipsis`.

### Not added (docs/LIMITATIONS.md)
- drawer (vaul), carousel (embla), input-otp, resizable (react-resizable-panels): apps keep their own shadcn copies,
  themed by the package tokens under `.sf-theme`.

## [0.2.0] — 2026-10-18

Additive: four components and a new entry. **Apps that import `@solvfast/ui/toast` need `sonner`** (1.7 or 2) —
docs/CONSUMING.md §5.

### Added
- `Table` (`TableHeader`, `TableBody`, `TableFooter`, `TableRow`, `TableHead`, `TableCell`, `TableCaption`) and
  `RadioGroup` / `RadioGroupItem`: the Design System's primitives, as Sear renders them.
- `Stepper` (`StepperStep`, `StepState`): the Design System's stepper pattern, identical to Sear's. Labels and notes
  take a string or `{ en, ar }`.
- New entry **`@solvfast/ui/toast`**: `Toaster` (the Design System's sonner host — theme- and direction-aware) and
  `toast`.
- New dependency `@radix-ui/react-radio-group` 1.4.7, the version Sear runs. It reuses the Radix internals already
  installed.
- **New optional peer dependency `sonner` (`^1.7.0 || ^2.0.0`).** It is needed only for `@solvfast/ui/toast`. The
  app's own sonner is shared, so `toast()` from "sonner" reaches the package's `Toaster`.

## [0.1.0] — 2026-10-18

The first release, for GitHub Packages (`@solvfast` organisation, private; install with a token — docs/CONSUMING.md).
It is 0.1.0-rc.1 plus the changes below. Frappe layer: simulated-request tests passed; real-site validation is
deferred until the first real-project integration (not done).

### Changed
- **Licence: proprietary.** LICENSE: Copyright (c) 2026 Solvfast, all rights reserved; only Solvfast and those it
  authorises may use, copy or modify the package. `package.json` `license` is `UNLICENSED` (0.1.0-rc.1, never
  published, said `MIT`). README and docs say the same.
- `THIRD-PARTY-NOTICES.md`: the MIT notice of shadcn/ui, from which the primitives derive (via the Design System).
  It ships in the tarball.
- `THIRD-PARTY-NOTICES.md`: also the MIT notice of tailwindcss-animate, whose generated keyframes are in
  `dist/styles/full.css`.
- Docs: CONSUMING — integrating into an existing app (a host that already uses `tailwindcss-animate`, or `@tailwind`
  directives; an app that already owns theme and language), from the Sear integration rehearsal.

### Added
- `StatCard`: the Design System's stat card (liquid glass, label, large value, optional up/down trend pill).
- `IconStatCard`: Sear Studio's overview card (pane, tinted icon square, name, total).
- Both are static by default; `href` makes a link and `onClick` a button. Numbers are formatted for the language.
  Pixel parity with the sources is recorded in docs/VALIDATION.md.

### Changed — Sear's look for tabs, dialogs and the calendar
- **Tabs** look like Sear's `SegmentedTabs` (used across Sear, e.g. the Working Hours form): a liquid-glass pill rail
  with pill tabs, the active one in the primary colour. Was the DS underline strip. Same Radix API and keyboard
  behaviour; full-width and compact are classes (see the showcase).
- **Dialog and AlertDialog** are glassy: Sear's `.sear-glass-dialog` treatment (the poppers' liquid glass) instead of
  the DS aurora gradient, with fallbacks for reduced transparency and browsers without backdrop-filter.
- **Calendar** on its own has the date pickers' glass and rounded corners instead of the DS's opaque, square
  gradient panel. Date pickers are unchanged.

### Added (repository only, not in the package)
- `showcase/`: a browsable component site with live examples of the package's real components, in light/dark and
  Arabic/English (`npm run showcase`, `showcase:build`, `showcase:preview`; `e2e/showcase-smoke.mjs`). See
  showcase/README.md.

## [0.1.0-rc.1] — 2026-10-17 — release candidate (not published)

The first release candidate: theme and primitives (5.1), app shell (5.2), List View (5.3) and the optional Frappe
layer (5.4), with the changes from their reviews. Not published; the owner publishes (docs/RELEASING.md).

**Validation status:** core verified (unit tests, pixel parity with Sear's real components, clean installs for both CSS
paths). Frappe layer: simulated-request tests **passed**; **real-site validation deferred** until the package is
integrated into a real project — not done (docs/LIMITATIONS.md).

### Release preparation (5.5)
- `package.json`: version `0.1.0-rc.1`; `repository` (`solvfast/solvfast-ui`); the tarball also carries CHANGELOG,
  VENDORED and the user docs; scripts `check:package` and `prepublishOnly` (refuses to publish without a clean tree, a
  `v<version>` tag on HEAD and a named copyright holder).
- Package audit in the build (`scripts/check-package.mjs`): exports exist and have types, every import in `dist/` is a
  declared dependency, no unused dependency, no absolute local path in the tarball.
- Docs: `docs/LIMITATIONS.md` (one list of what is not done, not verified or intentionally different),
  `docs/RELEASING.md` (checklist), README rewritten, install-from-GitHub-Packages section in CONSUMING.
- `e2e/frappe-site/`: a prepared real-site validation procedure — **never run**.

### Fixed (5.5)
- Frappe types: `useFrappeMeta`'s `refetch` no longer exposes `@tanstack/query-core` types in the published
  declarations (that package isn't a dependency; strict installers couldn't resolve it). It is now
  `() => Promise<void>`.

### Added — increment 5.4 (Frappe layer, `@solvfast/ui/frappe`)
- `FrappeListView` (ListView over a DocType), `useFrappeList`, `useFrappeMeta`, `FrappeProvider`, `createFrappeClient`
  (same-origin session cookie + CSRF; replaceable transport), `FrappeError`, `frappeRetry`, `invalidateFrappeList`,
  and the pure helpers `buildFrappeListMeta`, `columnsFromMeta`, `filterFieldsFromMeta`, `queryToFrappe`,
  `conditionToFrappe`, `buildListRequest`, `frappeLinkSearch`. Stock methods only: `getdoctype`, `client.get_list`,
  `reportview.get_count`, `search.search_link`. Docs: docs/FRAPPE.md.
- Core additions used by it (usable on their own): `ListView` `searchHint`; `useListState` `selectionScope`; rich-text
  cells (Frappe Text Editor HTML) shown as plain text; messages `fieldId`, `fieldCreated`, `fieldModified`,
  `searchTitleOnly`.
- Rule C2 (Frappe's single `or_filters` list): search uses it across the search fields with "Match all" filters, and
  narrows to the title field with a visible note with "Match any" filters.

### Fixed — Frappe (relative to Sear's never-run Frappe path; docs/FEATURES.md)
- Totals honour "Match any" filters (`reportview.get_count`; Sear sent `or_filters` to `frappe.client.get_count`,
  which drops them).
- Requests never name fields the DocType doesn't have (an old saved filter or a render-only column made Frappe
  reject the whole request).
- A date on a Datetime field matches the whole day; Dynamic Link fields filter as text; ID / Created On / Last Updated
  are localized; link filter values use Frappe's link search.

### Changed — after the 5.3 review
- List View: every filter-row control has an accessible name (Field / Condition / Value / Match); they were unnamed
  comboboxes, as in Sear and PMO.
- List View: no pager or total while the list shows an error.
- List View on phones: the toolbar's buttons wrap instead of widening the page (Sear's list page was 506 px wide at
  390 px, with its page action cut off). Desktop unchanged.
- List View, grouped: all groups are sections of one table (a header row per group with collapse, count and the
  group's select-all), so they share the header's column order and widths; the table scrolls horizontally inside its
  card when narrow. The header's select-all covers the rows on screen (expanded groups). Was one table per group (PMO),
  whose columns didn't line up. New message key `selectGroup`.
- Buttons: the glass variants (default, secondary, outline, ghost, destructive) now use the DS Button's documented
  motion — 180 ms hover, 120 ms press (design_system `button.tsx`, v0.3.0) — instead of the glass engine's 0.4 s /
  0.16 s, which they had in Sear. Nothing else changes: an audit of every element's transition on the primitives,
  shell and list pages differs only on buttons; no motion under `prefers-reduced-motion`; the list pager keeps
  Sear's 150 ms.

### Added — increment 5.3 (List View)
- `ListView` — Sear's data grid (toolbar, glass table, pill pager) with PMO's list features as props: selection and
  bulk actions, group-by, sort menu, quick filters of any type with a field picker, row actions with confirm,
  conditional row styles, keyboard rows, loading / empty / error states. Client and server data modes.
- `useListState` (headless) and the parts: `ListTable`, `GroupedListTable`, `DefaultCell`, `FilterBuilder`,
  `FilterValueInput`, `SavedFilters`, `ColumnManager`, `QuickFilters`, `SortMenu`, `GroupByMenu`, `ListPagination`,
  `BulkActionBar`; the filter model (`applyFilterQuery`, 12 operators), `compareValues` / `sortRows`, `groupRows`,
  `mergeColumns`, storage adapters (`createLocalStorageAdapter`, `ListPrefsStorage`, `SavedFiltersStorage`).
- List strings in Arabic and English. Coverage per feature: docs/FEATURES.md.

### Fixed — list (relative to Sear and PMO; details in docs/FEATURES.md)
- Row actions are a fixed last column — no longer offered in the column manager, the filter fields or sorting.
- Non-sortable columns have no sort button; sorted headers carry `aria-sort`; rows open with Enter.
- Load errors are shown with Retry (Sear's grid showed nothing).
- Sorting: empty values last in both directions; text such as "Room 101" no longer sorts as a date; natural order.
- Server mode: search and text filters wait for a typing pause (one request, not one per keystroke).
- Selection is pruned when search or filters change; a group's select-all reflects that group.
- Filter value inputs keep focus while typing; filter condition ids never collide.
- Saved-filter storage failures reach the app (`onSavedFiltersError`) instead of being swallowed.

### Added — increment 5.2 (app shell)
- `AppShell`, `Sidebar`, `Navbar`, `MobileNav`, `AppSwitcher`, `NotificationPanel` — Sear's StudioShell with its
  navigation, routing, switcher sections, notifications, help and search supplied by the app; `NavItem` model with
  any nesting depth; `relativeTime` / `timeGroup`; shell strings in Arabic and English.

### Fixed — shell (relative to Sear)
- Notification panel is glass in dark mode too (Sear's dark override made it opaque).
- Mobile "More" sheet opens on the start edge in Arabic (Sear: the left edge).
- The app switcher highlights the current app (Sear's name comparison never matched).
- The top bar renders without a provider; app-switcher and shell labels are localized (Sear's were English-only).

### Added — increment 5.1 (foundation)
- Core entry `@solvfast/ui`: `ThemeProvider` (`useTheme`, `useLocale`, `usePortalContainer`), `cn`, and 23 primitives
  vendored from the DS v0.3.0 with Sear's effective look (VENDORED.md), plus `DateField` / `TimeField` / `DateTimeField`.
- Styles: `theme.css` + `glass.css` (+ opt-in `base.css`) for Tailwind 3 apps with the `tailwind-preset`;
  `full.css` (+ opt-in `full-base.css`) precompiled for apps without Tailwind.
- `LICENSE`: full MIT terms; the copyright holder is pending the owner's confirmation.
- Tooling: pinned `upstream/` sources, CSS extraction, boundary check, Sear parity harness (`tools/parity`),
  clean-consumer test (`e2e/consumers`).

### Fixed (relative to Sear / the DS)
- Popovers, selects and menus fall back to a solid surface under `prefers-reduced-transparency` and without
  `backdrop-filter` (Sear's popper glass out-ranked the DS fallbacks).
- Button motion durations 180/120 ms now emit CSS (DS D5) — effective on `ai-outline` and Calendar day buttons; glass
  buttons keep the glass engine's timings, as in Sear. No motion under `prefers-reduced-motion` (verified).
- Path B: Tailwind's preflight is also applied to the scope element's own `::before`/`::after`.
- Hooks never throw outside `ThemeProvider` (Sear's Navbar crashed without its provider).

## 0.4.0-dev.26 (2026-11-03, Phase 26 Lead pre-work)
- `canImport(meta, roles, level0)`, `canExport(roles, level0)`, `readableFields(fields, levels)` in `@solvfast/ui/frappe`
  (Desk `model.js:434-450`, server `permissions.py:600-615`): missing roles / meta / rights deny.
- `DocTypeMeta.allow_import`.
- Client file primitives: `api.download(method, args)` (a whitelisted method that streams a file; JSON refusals become
  `FrappeError`) and `api.uploadFile(file, filename, opts)` (`upload_file`, Desk's multipart fields). Stubbable through
  `createFrappeClient({ files })`; a client with a custom JSON `transport` and no `files` refuses file calls.
- `docs/release/COMPONENT-COMPLETION-MATRIX.md`.

## 0.4.0-dev.27 (2026-11-03, Phase 26 D — permissions)
- **Behaviour change (rule 9):** without `session.roles` nothing is granted beyond the server's `docinfo.permissions` of a
  saved doc; a NEW doc is denied (no fields, no Save) and `usePermissions().known` is false (FrappeForm shows "Read only").
  Pass `session.roles` to `FrappeProvider`. The Administrator USER keeps everything; the "Administrator" ROLE on another user
  is just its DocPerm rows.
- `bulkMenu`: Assign To gated on `read` (server: `assign_to.py:67-68`), was `write`.
- `permissionsKnown`, `isAdministrator` exported. `tests/parity/permissions-matrix.test.tsx` (31 tests, SIMULATED).
- `docs/release/PERMISSION-AUDIT.md`.

## 0.4.0-dev.28 (2026-11-03, Phase 26 C — list Import/Export)
- `FrappeListView`: list menu with **Import** (only when `canImport`; `onImport` or navigation to Data Import) and
  **Export** (only when `canExport`) → `FrappeExportDialog` → server `download_template` (Desk's Data Exporter request;
  the file comes from the server, never from client data). Props `onImport`, `menu`, `ioLabels`. Row checkboxes stay
  opt-in (`selectable` / `bulk`), unchanged from dev.27.
- `startDataImport` and friends reproduce Desk's Data Import call sequence (`savedocs` → `upload_file` → `savedocs` →
  `get_preview_from_template` → `form_start_import`), `useImportStatus` polls `get_import_status`. No preview grid / column
  mapper yet (owner decision). **All verified against stubs only; nothing has run on a site.**
- Columns of permlevel fields the user cannot read are dropped (`restrictMetaToReadable`) when the roles are known.
- Bulk Delete outcome wording: "N requested — the server reports failures in its messages" (`delete_items` answers nothing).
- `docs/release/LISTVIEW-FRAPPE-PARITY.md`: verdict **not Frappe-compatible yet** (missing list in §5).

## 0.4.0-dev.29 (2026-11-03, Phase 26 B — showcase; light-mode popups)
- Light mode: popovers, menus, select lists, command palette, hover cards, dialogs and sheets are solid white
  (`--popover`), no backdrop blur. Dark mode unchanged.
- Showcase (repository only, not in the tarball): "Frappe layer" group with 10 sections on an in-browser simulated
  site, every section labelled SIMULATED; smoke test extended (61 sections × light/dark × en/ar, 38 interactive checks).

## 0.4.0-dev.30 (2026-11-03, Phase 27 E — source maps)
- Source maps no longer embed the TypeScript source (`sourcemapExcludeSources`); they keep line mappings and relative
  `src/` paths. `scripts/check-package.mjs` fails the build when a shipped map carries `sourcesContent` or an absolute
  source path. Packed size 846 kB → 524 kB.

## 0.4.0-dev.31 (2026-11-03, Phase 27 B — list query)
- Nested-set filter operators (Desk's labels: Descendants Of / inclusive / Not Descendants Of / Ancestors Of / Not Ancestors Of), offered
  only for Link fields to tree DocTypes, sent to the server unchanged; en/ar labels.
- Width-based column limit (Desk `list_view.js:375-457`), URL filters (read and write-back), report-view export
  (`export_query` through `api.download`; on a real site it writes an Access Log row) — functions and `useFrappeList`
  options; `FrappeListView` wiring follows in the actions merge.
- Generic `useListState`: `initialQuery`; visible columns follow changes in the columns' default visibility until the user
  picks columns (List View Settings arriving after the first render now apply).

## 0.4.0-dev.32 (2026-11-03, Phase 27 A + B + C merged)
- **Permissions (A):** `FrappeFormView` without a `permissions` prop grants nothing (read-only, "Read only" notice);
  Cancel All only when the cancel rights are known to be true; workflow transitions come from the server's
  `get_transitions` (client-side filtering without roles offers none); the Administrator user without a role list behaves
  as Frappe 15.110 (every role: `permissions.py:506-507`); `canImport` / `canExport` accept the session.
- **List actions (B):** Desk's full Actions menu in the selection bar — Print (`download_multi_pdf`, background above 25),
  Clear Assignment, Apply Assignment Rule, Add Tags, workflow bulk approval — plus **Export offered to everyone as Desk
  does** (the server refuses; the dialog shows it) and **Import navigating to the Data Import list**.
- **List query (B):** `FrappeListView` now **caps generated columns by window width by default**, as Desk
  (`list_view.js:432-444`; app-curated `columns` are never capped; `columnLimit={false}` opts out); `urlFilters`,
  `treeDoctypes`, `hideNameColumn` forwarded; "Export as report" (`export_query`) in the list menu when `canExport`.
- **Import (C):** `FrappeDataImport` — upload, the server's preview and warnings, column mapping (`template_options`),
  Start / Retry, server-confirmed result, import log, errored rows.
- All of the above is tested against stubs / the simulator only; nothing has run on a site.

## 0.4.0-dev.33 (2026-11-03, Phase 27 D — simulator permissions)
- `@solvfast/ui/frappe/testing` only: `createFixtureTransport(backend, { permissions })` evaluates permissions server-side
  (roles as `get_roles`, DocPerm rows, `if_owner`, User Permissions, sharing, permlevel stripping and reset, 403s on
  writes, workflow roles, assignment, `download_template` / `export_query` with `can_export`); seven `simScenario.*`
  builders (Administrator, full access, read-only, restricted DocType, restricted fields, User Permissions, unknown roles).
  Without the option the simulator behaves as before. Handlers for the dev.32 methods (Print, tags, assignment, workflow
  bulk, report export, Data Import). Files it returns are labelled SIMULATED and carry labels and the request only — no
  document values, no counts. The production `./frappe` entry never imports it (`check:boundaries`).

## 0.4.0-dev.34 (2026-11-03, Phase 27.5 — handoff fixes and polish)
- **Fix — custom `rowKey`:** bulk actions, the selection-bar Export and the workflow menu sent the list's UI row keys as
  Frappe document names. `FrappeListView` now resolves the selection through a key → `name` map of every row it has
  shown (selection across pages included) — `documentNamesForKeys`; an unresolvable key withholds the actions.
- **Date display:** an editable Frappe Date field shows the site's `date_format`, like its read-only display
  (`DateField` gained an optional display-only `formatDisplay`; the value stays `YYYY-MM-DD`).
- **Assign To dialog:** DS `DateField` ("Complete by", with its purpose), DS `Select` (Priority; "Default (Medium)" sends
  nothing, as before), DS `Checkbox` / `Input` / `Textarea`, visible labels and hints; payload unchanged.
- **Dark mode:** Saved Filters, Columns and the filter builder's popovers use the DS glass (they were near-black);
  light mode unchanged.
- **"Export as report"** is opt-in (`menu={{ reportExport: true }}`): Desk's List View has no such entry.
- **Polish:** CommentComposer uses the DS Textarea and a DS Popover for @mentions; focus rings and `type="button"` on
  plain buttons (sort headers, group toggles, total, indicator pills, section headers, alert dismiss); translated DS
  file picker in `FrappeDataImport`; checkbox labels dim with their checkbox; form section columns stack on phones.
