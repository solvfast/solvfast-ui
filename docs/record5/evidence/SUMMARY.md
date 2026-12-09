# record.5 review evidence: summary (fad97b2)

**Scope.** The source of truth is `feat/0.12.x/record5-rc` at fad97b2. Every `src/` check reads `git show fad97b2:` and the CHANGELOG is read from fad97b2.

During this work HEAD moved to e23af72 (+ "one alert per save"). That commit is excluded: its CHANGELOG bullet is not in the table and no test run includes it.

## Test runs (vitest, fad97b2)

| run | scope | result |
|---|---|---|
| Full suite | rc5-main working tree, clean at fad97b2, 15:56–15:59 UTC | 216 files, 3349 tests: 3338 passed, 0 failed, 11 todo (not used as evidence). Report: `vitest-fad97b2-full.json` |
| Batch | 78 files: the evidence files of affected rows as first picked, plus every Task 2 test, run again on a `git archive` of fad97b2 (files cited after the hand review rely on the full run) | 1418 tests: 1416 passed, 1 todo, 1 failed |

The one failure in the batch is `frappe-list.test.tsx::rows through reportview.get rowMeta: assignees …`. It passed in the full run and in 3 of 3 isolated re-runs, so it is flaky under load. No row cites it. Report: `vitest-fad97b2-affected-batch.json`.

The Chromium visual tests (`visual-r5-*`) really ran: the pinned chromium-1255 is present. e2e/ scripts were not run.

## feature-preservation.tsv: 801 rows

| status | frozen inventory (662) | CHANGELOG bullets (139) |
|---|---|---|
| preserved-verified | 583 | 119 |
| moved | 23 | 0 |
| preserved-unverified | 20 | 12 |
| n/a | 36 | 8 |
| MISSING | **0** | **0** |
| consolidation_affected = yes | 118: 116 with a test that passed; 2 are n/a with no test (RP-057 backlog, RP-058 missing) | 83: 77 with a test that passed; 5 preserved-unverified with no located test (listed below); 1 n/a (CL-r2-10, docs) |

**Inventory n/a (36):** baseline status missing 15, app-specific 7, backlog 5, blocked 1; app-side source not in the DS 7; reused Frappe server feature 1.

**CHANGELOG coverage.** These are the top-level bullets of record.5 (43), record.4 (23), record.3 (34), record.2 (12), record.1 (20), dev.3 (3), dev.2 (1) and dev.1 (3). Nested sub-bullets are folded into their parent.

**CHANGELOG n/a (8):**
- Two test-list bullets (CL-r5-04, CL-r5-26).
- The "No export … removed" statement (CL-r5-36); api-compat.md checks it.
- Docs (CL-r1-15).
- An e2e proof script (CL-r2-09).
- A generated documentation TSV (CL-r2-10).
- **CL-r4-06** (record.4: Activity = comments and e-mails, with the box). Superseded in part on purpose by record.5 7.2 (CL-r5-08): Activity is now e-mails / communications only, and the comment box is in History. The About · History · Activity default is kept (R5.tabs.labels passed).
- **CL-r4-16** (record.4 phone record tabs). It was superseded in part on purpose: the active-tab pill and the edge fade were removed (ledger-visual = removed-duplicate). The compact size, the one-row scroller and the 44 px boxes are kept, as shown by visual-r5-tabs. CL-r3-15 (density standard) is kept, apart from its §4 painted tab bar, which was removed the same way.

**MISSING candidate that was investigated and cleared:** RP-104. The inventory points at `src/record/typeConfig.ts`, which was renamed to `typeConfigRules.ts` in 06ace33, before 0.11.0. It is a stale pointer, not a removal.

**Moved (23)**, all with a test that passed:
- Sayr page internals now live in the one frame and section provider: RP-010, 070, 071, 073, 075, 076, 080, 087, 123, 129 → `FrappeRecordFrame`, `useFrappeRecordSections`, `useSayrLifecycle`.
- Sayr lifecycle, SLA and playbook pieces now live in `src/frappe/record/lifecycleCards/*`: RP-028, 029, 036, 069, 077, 078, 084, 090–093, 116.
- RP-061 → `followSeen.tsx`.

**Unverified and affected (5, all CHANGELOG; no inventory row):**
- CL-r3-16 sticky phone record toolbar (CSS only, e2e not run).
- CL-r3-17 AppShell `--sf-app-top` / `--sf-shell-header-h` / `--sf-app-bottom` variables (CSS only, e2e not run).
- CL-r3-32 one-line list rows with ellipsis (CSS only).
- CL-r1-11 `FrappeNewFamilyRecord layout="record"` (no located test asserts that layout).
- CL-r5-41 showcase Overview / Playground padding (showcase only).
The code for each exists at fad97b2. They are marked affected only because they name a ledger component (AppShell, ListView, RecordPage, SayrRecordPage).

**The brief's rule that affected rows must have a located, run test is not met for 8 rows.** These are the 5 above, which have no test that asserts them. The other 3 are n/a with nothing to test: RP-057 and RP-058 were never implemented (backlog / missing), and CL-r2-10 is documentation.

**Unverified, not affected (27).** Most have no unit test:
- LV-120, LV-128
- FV-084, FV-085, FV-185, FV-186, FV-189, FV-201, FV-207
- RP-105, RP-130, RP-135
- GL-050, GL-061, GL-080, GL-102, GL-118, GL-146, GL-151, GL-152
- CL-r4-17, CL-r4-18, CL-r4-21, CL-r3-03, CL-r3-19, CL-r3-21, CL-r3-23 (CSS, showcase or e2e-only)

**Finding: CL-r1-20.** `node scripts/check-icons.mjs` fails on a fad97b2 archive: FrappeListView.tsx is at 12 against a baseline of 9, ListPrintDialog.tsx 1/0, and designer-parts.tsx 2/0. It already failed at 11ae735. In record.5, `lifecycleCards/rail.tsx` was fixed and `designer-parts.tsx` was added as a new violating file.

**Method limits.**
- Affected rows were reviewed by hand, one by one (118 inventory, 83 CHANGELOG). In about 70 of them the keyword-picked test did not match the feature, for example RP-076 / RP-079 / RP-080 (the Sayr cards) and CL-r4-03. Each one was re-pointed to a specific test that passed, mostly from the ledgers' own evidence (R5.char.*, R5.lc.*, RP.*, FRP.*, record.5 §7.4 / §7.5). Where no specific test exists, the row was downgraded to unverified (the 5 above).
- Evidence results come from the full fad97b2 run. The 78-file batch re-run covers the files cited before that review. A few files cited afterwards (for example frappe.test.tsx, sim-sayr-r3, list-record4, canonical-nav) pass in the full run only.
- `status` and `symbol_exists` use only the allowed values. Every n/a reason is in `note` as "status reason: …". 17 rows have symbol_exists = no, and all of them are n/a: app-side, app-specific, backlog or blocked rows, plus statements.
- For rows not affected, `evidence_test` is the best-scoring test: id in the test name, then the symbol or prop in the test body, then keyword overlap, preferring the inventory's own test files. It does not prove that every aspect of a row is covered.
- `consolidation_affected` = yes if any of these holds: the row is a Task 2 sidebar atom; the row is cited in a ledger; its 0.11.0 code is in the same symbol or line range as a removed / migrated / adapter / done / partial / superseded ledger `previous_impl` at 11ae735; or it moved file in record.5. When unsure, the row was marked yes.

## sidebar-parity-record5.tsv: 68 atoms

| status | count |
|---|---|
| in-rail-verified | 20 |
| in-rail-unverified | 36 |
| outside-rail-by-design | 11 |
| MISSING | 1 |

**The bar, applied to all 68 rows.** An atom is in-rail-verified only if a test that mounts FrappeRecordPage / SayrRecordPage, or the rail's section cards, asserts that atom's outcome: the data shown, the request sent, or the gate applied. A test that only shows a control is present does not verify an action atom. Under this bar, #18 (Done), #19 (Remove) and #44 (share dialog rows) dropped from verified to unverified, the same as #12 (Add).

**MISSING: #6, load failure with Retry.**
- A getdoc refusal on the record page is the page state `FrappeErrorState`, with no `onRetry` (FrappeRecordPage.tsx:481).
- A failed docinfo or record_page read shows per-leaf text or a single line, with no Retry.
- Retry still exists in FrappeFormSidebar (FormSidebar `onRetry`).
- ledger-record row "B load error with Retry" records this as `partial`.

**in-rail-unverified (36)** — atoms #12–20, 23–36, 38, 39, 41, 42, 44–48 and 50–53:
- They cover the Assign dialog details, Done / Remove, the attachment uploader options, tag suggestions / remove / refusal, share flags / Everyone / sharingDisabled, the like toggle and list, comment @mentions, and edit / delete in the rail card.
- Each is implemented in the rail: `recordSections.tsx` `bodies.*` lines 251–270.
- For most of them, the tests found exercise the atom only through the FrappeFormSidebar adapter or the leaf component. For #18, #19 and #44 (and #12), a rail test exists but does not assert the outcome: it shows only that the control is present or gated.
- Since record.5 the adapter draws the same `bodies.*` (FrappeFormSidebar.tsx:115–120). So these tests exercise the same code, but not through the rail.

**outside-rail-by-design (11):**
- #21, 22, 59, 60, 61 were never implemented in either surface. Inventory: RP-057 backlog, RP-058 missing.
- #62–67 belong to the ⋯ menu, the header or the page tab, each with a test through the page that passed.

**New in the rail in record.5 (were gaps at record.4), all verified:** loading skeleton (#5), clickable comment count (#54), one Desk-worded footer (#55), user actions (#56).

**Two bars across the two files.** feature-preservation.tsv counts a row as verified when a test that passed exercises the capability through its public entry, and that can include the FrappeFormSidebar adapter. sidebar-parity-record5.tsv requires the test to go through the rail or the record page. So RP-053 (attachments), RP-054 (tags) and RP-127 (Assign To User Group) are preserved-verified in Task 1, while the same atoms are in-rail-unverified in Task 2. Both readings are true. Since record.5 the adapter draws the rail's own `bodies.*`.

**Partial wrapper coverage (still verified, noted in the file):** #40 exercises only the tags `addMethod`; #49 only the share `getUsers`.

## Deliberate record.5 behaviour changes (statuses unchanged; for the owner)

- Rail footer wording: "Created by / Last edited by" now reads "You last edited this · 2h" / "{name} created this · 3d", modified first (RP-020, RP-087, atom #55).
- FrappeFormSidebar: `readOnly` now also hides the assignment's Done / Remove (atom #9). Unknown rights fail closed by default (`requireKnownRoles`, atom #10). "Followed by" / "Seen by" appear where the DocType tracks them.
- The fail-closed lock now wins over the host's `commentsProps` / `attachmentsProps` (R5.side.lock).
- A 403 / not-found answer wins over a cached copy: the page shows only the refusal (R5.pad.5).
- History = comments with the box, changes and filters. Activity = e-mails / communications only (supersedes CL-r4-06 in part).
- FrappeTimeline without `canComment`, and FrappeEmailComposer without `canEmail`, no longer default to allowed. FrappeComments fails closed.
- FrappePrintDialog's preview is FrappePrintPreview by name, with no Retry. The record page's getdoc refusal also has no Retry (Task 2 #6 MISSING).

## api-compat.md

There are 0 removed exports, against both the published 0.11.0 JSON (2165 → 2262) and 11ae735 (2248 → 2262), and 0 removed prop names.

For the 17 named components (plus the 266 exported types their props reference), at the prop-type level:
- 0 removed props, 0 optional → required, 0 new required inputs and 0 narrowed types.
- All type changes are widenings or type moves with the same members. Distinct props, counting an X / XProps pair once: vs 0.11.0, 9 widened (8 on the 17 plus `RecordMenu.bindShortcuts`), 3 moved and 3 identical; vs record.4, 8 widened (4 on the 17 plus 4 closure types: Kanban / Report `selectColours`, `FrappeRecordSectionsOptions.extra` and `RecordMenu.bindShortcuts`) and 1 identical.

Outside those 17:
- `FixtureTransport` (./frappe/testing) now requires `realtime` and `fileAt`. This narrows the input of `withSubmitRules` and `withSimulatedSidebar` when a transport is built by hand.
- `Messages` gained 18 required keys. This affects only code that declares a complete `Messages` object.

## Files (all in /home/frappe/sfui-dev/rc-artifacts/record5-ledger/)

- feature-preservation.tsv (801 rows + header, 11 columns; the extra `note` column holds the affected reason and caveats)
- sidebar-parity-record5.tsv (68 rows + header, 7 columns; the extra `note` column)
- api-compat.md
- api-proptypes-raw.txt (the prop-type checker's raw diff)
- vitest-fad97b2-full.json
- vitest-fad97b2-affected-batch.json
- SUMMARY.md
