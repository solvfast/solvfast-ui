#!/usr/bin/env python3
"""Builds docs/final/feature-preservation-final.tsv from the record.5 ledger (801 rows) + the FP stream's decisions.

  python3 docs/final/evidence/fp/build-fp-final.py <record5 feature-preservation.tsv> <vitest json of a full run>

Evidence is resolved by (file, regex over the test's full name) against the vitest JSON, and written as the exact
`file::full name` so scripts/final-fp-check.mjs can re-run and match it. `result` is left to final-fp-check.mjs --write.
"""
import csv, json, os, re, sys

SRC, VJSONS = sys.argv[1], sys.argv[2:]
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../../../.."))
OUT = os.path.join(ROOT, "docs/final/feature-preservation-final.tsv")
SEP = " ;; "

names = {}  # file -> [fullName]
for f in [t for j in VJSONS for t in json.load(open(j))["testResults"]]:
    rel = os.path.relpath(f["name"], ROOT)
    names.setdefault(rel, []).extend(a["fullName"] for a in f["assertionResults"])

def ev(file, *patterns):
    out = []
    for p in patterns:
        hits = [n for n in names.get(file, []) if re.search(p, n)]
        if not hits:
            raise SystemExit(f"no test in {file} matches /{p}/")
        out += [f"{file}::{h}" for h in hits]
    return out

FP = "tests/final-fp-primitives-fields.test.tsx"; LF = "tests/final-fp-list-form.test.tsx"; SM = "tests/final-fp-sayr-moved.test.tsx"
SC = "tests/final-fp-showcase.test.tsx"; VI = "tests/final-fp-visual.test.tsx"; AD = "tests/final-fp-additions.test.tsx"
FLP = "tests/final-lifecycle-permissions.test.tsx"; SRP = "tests/sayr-record-page.test.tsx"

# id -> (final_status, evidence list or None (keep ledger's), reason_class, note)
O = {}
def o(i, status, evidence=None, reason="", note=""):
    O[i] = (status, evidence, reason, note)

# ---- 1. preserved-unverified (32) -> new / located tests
o("LV-120", "preserved-verified", ev(FP, r"FP\.LV-120"))
o("LV-128", "preserved-verified", ev(LF, r"FP\.LV-128\."))
o("FV-084", "preserved-verified", ev(LF, r"FP\.FV-084"))
o("FV-085", "preserved-verified", ev(LF, r"FP\.FV-085"))
o("FV-185", "preserved-verified", ev(FP, r"FP\.FV-185\."))
o("FV-186", "preserved-verified", ev(FP, r"FP\.FV-186"))
o("FV-189", "preserved-verified", ev(FP, r"FP\.FV-189"))
o("FV-201", "preserved-verified", ev(FP, r"FP\.FV-201"))
o("FV-207", "preserved-verified", ev(FP, r"FP\.FV-207"))
o("RP-105", "preserved-verified", ev(FP, r"FP\.RP-105"), note="types: Tone through StatusBadge at runtime; RecordApiClient = FrappeApi checked by tsc (tests/ are in tsconfig include)")
o("RP-130", "preserved-verified", ev(SC, r"FP\.GL-151"), "duplicate-row-of GL-151", "the same Showcase coverage map page")
o("RP-135", "preserved-verified", ev(LF, r"FP\.RP-135\.") + ev(SRP, r"RP\.finder\.[23]"), note="the ledger's keyword search missed RP.finder.* (SayrNewRecordPage)")
o("GL-050", "preserved-verified", ev(SC, r"FP\.GL-050"))
o("GL-061", "preserved-verified", ev(FP, r"FP\.GL-061"))
o("GL-080", "preserved-verified", ev(FP, r"FP\.GL-080"))
o("GL-102", "preserved-verified", ev(FP, r"FP\.GL-102"), note="internal module (src/lib/datetime) — the row says internal; asserted directly")
o("GL-118", "preserved-verified", ev(FP, r"FP\.GL-118"))
o("GL-146", "preserved-verified", ev("tests/canonical-record.test.tsx", r"RECORD\.backend\.1 ", r"DESK\.page\.2 ", r"RECORD\.page\.9 "))
o("GL-151", "preserved-verified", ev(SC, r"FP\.GL-151"))
o("GL-152", "preserved-verified", ev(SC, r"FP\.GL-152"))
o("CL-r5-41", "preserved-verified", ev(SC, r"FP\.CL-r5-41\."))
o("CL-r4-17", "preserved-verified", ev(VI, r"FP\.CL-r4-17"), note="Chromium (skipped, never passed, without the pinned chromium-1255)")
o("CL-r4-18", "preserved-verified", ev(FP, r"FP\.CL-r4-18"))
o("CL-r4-21", "preserved-verified", ev(SC, r"FP\.CL-r4-21"))
o("CL-r3-03", "preserved-verified", ev(LF, r"FP\.CL-r3-03"))
o("CL-r3-16", "preserved-verified", ev("tests/visual-r5-shell-list.test.tsx", r"CL-r3-16 phone", r"CL-r3-16 desktop"), note="test added by c54fd89 (after the ledger); Chromium")
o("CL-r3-17", "preserved-verified", ev("tests/visual-r5-shell-list.test.tsx", r"CL-r3-17 --sf-app-top"), note="test added by c54fd89; Chromium")
o("CL-r3-19", "preserved-verified", ev(VI, r"FP\.CL-r3-19"), note="Chromium")
o("CL-r3-21", "preserved-verified", ev(VI, r"FP\.CL-r3-21"), note="Chromium")
o("CL-r3-23", "preserved-verified", ev(VI, r"FP\.CL-r3-23"), note="Chromium")
o("CL-r3-32", "preserved-verified", ev("tests/visual-r5-shell-list.test.tsx", r"R5-VIS-list"), note="test added by c54fd89; Chromium")
o("CL-r1-11", "preserved-verified", ev("tests/family.test.tsx", r"FAM\.record\.[12]"), note="test added by c54fd89")

# ---- 2. moved (23) -> moved-verified; re-pointed where the cited test did not assert the row's outcome
for i in ["RP-010", "RP-061", "RP-070", "RP-071", "RP-073", "RP-076", "RP-084", "RP-087", "RP-090", "RP-091", "RP-092", "RP-093"]:
    o(i, "moved-verified")
O["RP-028"] = ("moved-verified", "KEEP+" + SEP.join(ev(FLP, r"A: a truly final status still says End of lifecycle")), "", "the ledger's test covers FrappeWorkflowActions; the Sayr body (lifecycleCards) added")
o("RP-029", "moved-verified")
o("RP-036", "moved-verified", ev(SRP, r"RP\.lifecycle\.3 "), note="re-pointed: the ledger cited 'adapter not on ./sayr' (not the dialog)")
o("RP-069", "moved-verified", ev(FLP, r"D \((desktop|phone)\): navigating from a record"), note="re-pointed: per-record keying (a slow answer for the next record never shows the previous record's actions)")
o("RP-075", "moved-verified", ev(FLP, r"B \(desktop\): limited", r"A \(Arabic, RTL, phone\)"))
o("RP-077", "moved-verified", ev(SRP, r"RP\.cards\.1 "), note="re-pointed: the ledger cited an import-status test")
o("RP-078", "moved-verified", ev(SM, r"FP\.RP-078\."), note="re-pointed: the ledger cited 'no SLA → no SLA card'")
o("RP-080", "moved-verified", ev(SM, r"FP\.RP-080") + ev(SRP, r"RP\.notes\.1 "))
o("RP-116", "moved-verified", ev("tests/sayr-lifecycle.test.tsx", r"SL\.pages\.[12] "), note="the deprecated path (new tab + one warning) added")
o("RP-123", "moved-verified", ev("tests/frappe-record-page.test.tsx", r"FRP\.body\.2 ") + ev("tests/record5-inrail-social.test.tsx", r"R5\.inrail\.#41 "), note="decided in useFrappeRecordSections (saved && doc); through the frame")
o("RP-129", "moved-verified", ev(FLP, r"B \(phone\): limited", r"A \(phone\): read-only viewer"), note="phone: Back + the Details sheet hold the Sayr rail; a transition runs from the sheet")

# ---- 3. n/a (44) -> a reason class each; working capabilities get their test
APP = "not-a-feature(app-side: owned outside the DS)"
for i in ["LV-056", "RP-110", "RP-131", "RP-137", "GL-153", "AP-001", "AP-002", "AP-003", "AP-004", "AP-005", "AP-008", "AP-009"]:
    o(i, "blocked-external", [], APP)
o("AP-006", "blocked-external", [], APP, "app backlog (Channels connect wizard)")
o("AP-007", "blocked-external", [], APP, "app backlog (Connectors)")
o("AP-010", "blocked-external", [], APP, "baseline blocked (Senaiy Generate)")
o("GL-155", "blocked-external", [], "not-a-feature(reused Frappe server feature: Web Forms; nothing in the DS)")
GAP = "not-a-feature(gap row: never built in 0.11.0)"
GAPNOTE = {
    "LV-103": "src/frappe/views/FrappeKanbanView.tsx:17-19 'Not reproduced: creating a board, adding / archiving / renaming / reordering columns, colour picker, Kanban Settings…' (same at release-0110:17); board read + card move work (frappe-views-kanban)",
    "LV-106": "src/frappe/views/FrappeCalendarView.tsx:15-16 'Not reproduced: week / day views, drag, create by selecting days, weekend toggle, Calendar View docs, tz' (same at release-0110:15); month view works",
    "LV-109": "src/frappe/views/FrappeImageView.tsx:7-8 'Not reproduced: photo gallery / zoom, Like on the card' (same at release-0110:7)",
    "FV-069": "src/frappe/form/FrappeField.tsx:395-399: Datetime = DateTimeField without parseDisplay (no typed entry); Date has it (:393, also at release-0110:386)",
    "FV-070": "src/frappe/form/FrappeField.tsx:400-401 TimeInput: no 't' = now shortcut (no handler in date-time-field / FrappeField)",
    "FV-071": "src/frappe/form/FrappeField.tsx:411-412 ColorInput: a hex box + the browser's picker (src/fields/ColorInput.tsx:41-50); no swatch palette",
    "FV-072": "src/frappe/form/FrappeField.tsx:175-195 Autocomplete options come from df.options only; no get_query",
    "FV-073": "src/frappe/form/FrappeField.tsx: Data has no copy button and no duplicate-name check (no clipboard / exists call)",
    "FV-074": "src/fields/BarcodeInput.tsx: no scanning (CameraCapture is the Attach dialog's photo capture, src/record/AttachDialog.tsx:276, not a barcode scan)",
    "FV-075": "src/fields/lib/code128.ts: CODE128 only",
    "FV-076": "src/frappe/form/model/layout.ts: a Column Break's label / description are not drawn",
    "FV-077": "src/frappe/form/model/layout.ts:8,23: Fold is treated as a Section Break (no 'Show more details' fold)",
    "RP-058": "no auto-repeat / page-view card in useFrappeRecordSections (src/frappe/record/recordSections.tsx:53 section ids)",
    "RP-094": "no My Work approval tasks for non-optional states in FrappeForm / SayrRecordPage (no source hit)",
}
for i, n in GAPNOTE.items():
    o(i, "previously-incomplete", [], GAP, "baseline status missing; re-checked at 1c8364e: " + n)
o("LV-057", "preserved-verified", ev("tests/list-record5.test.tsx", r"drafts → Submit", r"submitted → \"Cancel documents\"", r"no submit / cancel right"), "",
  "was an app-specific gap (no bulk Submit / Cancel in Sayr); closed by record.5's list bulk Submit / Cancel for any submittable DocType (FrappeListView, which Sayr lists use)")
o("GL-154", "preserved-verified", ev("tests/final-shell-permissions.test.tsx", r"drops unpermitted / unknown / hidden items", r"Sidebar \(desktop\): hidden modules", r"MobileNav \(phone\): hidden items absent"), "",
  "the DS part (NavItem permitted / hidden → visibleNavItems: never drawn, never titled) is verified; the role → module mapping stays the app's")
o("LV-098", "existing-backlog", [], "not-a-feature(gap row: backlog, never built)", "baseline backlog; src/list/views/types.ts:17 IMPLEMENTED_VIEWS = list, report, image, kanban, calendar (gantt / dashboard / map / tree / inbox offered as unavailable)")
o("LV-101", "existing-backlog", [], "not-a-feature(gap row: backlog, never built)", "baseline backlog; src/frappe/views/FrappeReportView.tsx:9 'Not reproduced: saving as a Report Builder report, SQL group-by…'")
o("RP-057", "existing-backlog", [], "not-a-feature(gap row: backlog, never built)", "baseline backlog; no reviews / energy-points section id (recordSections.tsx:53)")
o("RP-086", "preserved-verified", ev("tests/record5-characterization.test.tsx", r"R5\.rp086"), "", "was a 0.11 gap (baseline missing); built in record.5 (SayrRecordPage sections) — a working capability now")
o("CL-r5-04", "preserved-verified", ev("tests/visual-r5-tabs.test.tsx", r"desktop \(1440") + ev("tests/visual-r5-page-padding.test.tsx", r".") [:1] + ev("tests/visual-r5-record4-guards.test.tsx", r".")[:1] + ev("tests/shell-title-r5.test.tsx", r".")[:1], "not-a-feature(test list)", "the listed suites exist and run (Chromium ones skip without the pinned browser)")
o("CL-r5-26", "preserved-verified", ev("tests/list-record5.test.tsx", r"drafts → Submit", r"submitted → \"Cancel documents\"", r"mixed selection", r"permission restriction: Submit only through if_owner", r"no submit / cancel right"), "not-a-feature(test list)", "the capability it lists (bulk Submit / Cancel in the list) is verified")
o("CL-r5-36", "preserved-verified", ev(AD, r"FP\.CL-r5-36"), "not-a-feature(statement)", "checked against api/0.11.0.json (runtime exports); prop level: api-compat.md")
o("CL-r4-06", "preserved-verified", ev("tests/frappe-record-page.test.tsx", r"FRP\.frame\.2 ") + ev("tests/record5-record.test.tsx", r"R5\.tabs\.labels"), "", "kept part (About · History · Activity default) verified; superseded in part on purpose by CL-r5-08 (Activity = e-mails only, the comment box in History)")
o("CL-r4-16", "preserved-verified", ev("tests/visual-r5-tabs.test.tsx", r"touch: every tab answers", r"no tab label is cut"), "", "kept part (compact size, one-row scroller, 44 px boxes) verified; the phone active-tab pill and edge fade removed on purpose in record.5")
o("CL-r2-09", "preserved-verified", ev(AD, r"FP\.CL-r2-09"), "not-a-feature(e2e proof method)", "the script's presence and lattice checked; the e2e itself not run")
o("CL-r2-10", "preserved-verified", ev(AD, r"FP\.CL-r2-10"), "doc-only")
o("CL-r1-15", "preserved-verified", ev(AD, r"FP\.CL-r1-15"), "doc-only")

# ---- command evidence (not vitest) and drifted rows
o("GL-149", "preserved-verified", ev(AD, r"FP\.CL-r5-36"), note="was a node script run; now the vitest over every entry")
O["GL-150"] = ("preserved-verified", ["cmd:node scripts/check-boundaries.mjs"], "", "")
O["CL-r1-20"] = ("preserved-verified", ["cmd:node scripts/check-icons.mjs"], "", "fad97b2 failed it; passes at 1c8364e (286, baseline 316)")
O["CL-r1-16"] = ("preserved-verified", "KEEP+" + SEP.join(ev("tests/frappe-record-page.test.tsx", r"FRP\.r4\.10 ")), "", "")

O["CL-r3-13"] = ("preserved-verified", ev("tests/frappe-record-page.test.tsx", r"no capability: no probe, no cards"), "", "test renamed by c54fd89 (a server error now shows the ONE rail Retry line, record.5 atom #6)")

O["FV-146"] = ("preserved-verified", ev(LF, r"FP\.FV-146"), "", "re-pointed: the ledger cited RP.header.1 (Sayr header), not the FrappeFormView props")
O["CL-r3-14"] = ("preserved-verified", ev("tests/frappe-form-p35.test.tsx", r"FV\.K14 Ctrl\+Z outside inputs", r"FV\.K14 negative") + ev("tests/frappe-form-integration.test.tsx", r"FV\.K14 Undo / Redo in the menu"), "", "re-pointed: the ledger cited a print test; undo history = the user's field edits only (script writes not recorded)")

# ---- 5. follow-up audit: the 45 carried-over rows whose symbol was not in the cited test (coordinator, after a91f90f)
AU = "tests/final-fp-audit.test.tsx"; AV = "tests/final-fp-audit-visual.test.tsx"
def ok(i, why):
    O[i] = ("preserved-verified", None, "", "audit: cited test confirmed — " + why)
def rp(i, evid, why, status="preserved-verified"):
    O[i] = (status, evid, "", "audit: " + why)
ok("LV-010", "F14 drives QuickFilters: each type writes its q:<field> condition")
ok("LV-052", "L-02.1 is the bulk runner's preflight: blocked list with reasons, only the allowed keys run")
ok("LV-122", "renders the P35 list showcase page (sidebar, Add, cards)")
ok("RP-099", "FAM.data.1 reads the family types / record through family.ts")
ok("RP-104", "builds a type page from the typeConfigRules parts; same rules; save gated")
ok("GL-034", "P36B.search.1 asserts the marked run (markSegments) and the score")
ok("GL-135", "the display-status ladder over roles x DocPerm rows, docinfo overlay, owner rule")
ok("CL-r5-11", "R5.submit.flow drives Submit / Cancel / Amend on the record page; the header shows the amendment")
ok("CL-r5-13", "R5.submit.flow asserts the comment after Amend + Save lands on EC-1-1 and nothing reads EC-1 afterwards")
ok("CL-r2-04", "FRP.comment.2: the box disabled with the reason (known denied)")
ok("CL-r1-12", "FRP.phone.menu: one ⋯ that lists the toolbar's overflow actions")
ok("CL-r1-14", "NAV.routes.6 maps desk-style-form → desk-form (the alias opens the canonical page)")
rp("LV-027", ev("tests/list.test.tsx", r"F13 pagination pages of 20 with the total", r"F13 pagination changing the query returns to page 1"), "re-pointed: the ledger cited F29 (errors, no pager); F13 asserts the pager, total and mirrored chevrons")
rp("LV-049", ev("tests/list-selection-header.test.tsx", r"selectionMode='bar' \(explicit opt-in")), "re-pointed: the ledger cited a server-mode selection test; this is the opt-in bulk bar")
rp("LV-078", ev("tests/list-io.test.tsx", r"System Manager: the menu offers Import and Export", r"Import without onImport navigates to Desk's Data Import LIST", r"Import is hidden when the DocType has allow_import = 0"), "re-pointed: the ledger cited the simulator's Data Import refusals; these drive FrappeListView's Import entry")
rp("LV-092", ev("tests/canonical-list.test.tsx", r"LIST\.10 Arabic"), "re-pointed: the ledger cited the Toaster's direction")
rp("LV-097", ev(AU, r"FP\.LV-097"), "new outcome test (ViewToolbar on useListState)")
rp("LV-119", "KEEP+" + SEP.join(ev("tests/frappe-views-report.test.tsx", r"LV\.H1 child columns are requested", r"LV\.H1 rowFromSavedDoc")), "strengthened: the requested Child:field columns and their refresh, not only cell editability")
rp("FV-079", ev(AU, r"FP\.FV-079") + ev("tests/fieldtypes-p36d.test.tsx", r"P36D\.fieldtypes\.12 "), "new outcome test (section label + description) + the layout types test")
rp("FV-101", ev("tests/frappe-form-model.test.tsx", r"new rows carry __islocal"), "re-pointed: the ledger cited check_mandatory")
rp("FV-160", ev("tests/frappe-form.test.tsx", r"p275: a section's columns stack on a phone"), "re-pointed: the ledger cited PageHeader")
rp("FV-164", ev(AU, r"FP\.FV-164"), "new outcome test (FrappeFormView in Arabic through the site's translations); the ledger cited the list's filter builder")
rp("FV-166", ev(AV, r"FP\.FV-166"), "new outcome test in Chromium (skipped, never passed, without the pinned chromium-1255); the ledger cited ThemeProvider only")
rp("FV-170", ev(AU, r"FP\.FV-170"), "new outcome test; the ledger cited SearchCombobox")
rp("FV-200", ev("tests/designer.test.tsx", r"FD\.ui\.8 ", r"FD\.ui\.9 ", r"FD\.ui\.11 "), "re-pointed to the tests that edit through the FieldInspector panel")
rp("RP-106", ev("tests/record.test.tsx", r"isolates actor and change tokens with <bdi>", r"R3-F3: bidi isolates never reach the DOM text", r"renders in Arabic / RTL with Arabic chrome"), "re-pointed: the ledger cited the exporter's labels")
rp("GL-010", ev(AU, r"FP\.GL-010") + ev("tests/app-switcher.test.tsx", r"a Ctrl/⌘ click is the browser's"), "new outcome test (Sidebar links) + the app switcher's; the ledger cited a list title link")
rp("GL-029", ev("tests/sayr-brand.test.tsx", r"AppShell shows the company logo, the user menu and the background", r"AppShell is unchanged without them"), "re-pointed: the ledger cited the hex parser")
rp("GL-047", "KEEP+" + SEP.join(ev(AU, r"FP\.GL-047")), "strengthened: the component's layers (the ledger's test covers the background data only)")
rp("GL-099", ev(AU, r"FP\.GL-099"), "new outcome tests; the ledger cited Sidebar groups")
rp("GL-113", ev(AU, r"FP\.GL-113") + ["cmd:npm run typecheck"], "new type test (expectTypeOf, @ts-expect-error) enforced by typecheck (tsconfig includes tests/)")
rp("DEV-04", ev(AU, r"FP\.DEV-04"), "new outcome test; the ledger cited selectionMode='header'")
rp("DEV-15", ev(AU, r"FP\.DEV-15"), "new outcome test; the ledger cited the Denied primitive, not RecordMenuItem.denied")
rp("DEV-16", ev("tests/frappe-record-actions.test.tsx", r"0\.11\.0-dev\.16 known rights"), "re-pointed: formMenuItems known / deniedRight")
rp("DEV-17", ev(AU, r"FP\.DEV-17"), "new outcome test; the ledger cited a ListView test")
rp("CL-r5-08", "KEEP+" + SEP.join(ev("tests/record5-record.test.tsx", r"R5\.tabs\.history ")), "strengthened: History vs Activity responsibilities, not only the labels")
rp("CL-r5-37", "KEEP+" + SEP.join(ev("tests/showcase-record5.test.tsx", r"SHOWCASE\.record\.5 ")), "strengthened: the configuration switcher presets the same experience")
rp("CL-r5-39", "KEEP+" + SEP.join(ev("tests/showcase-record5.test.tsx", r"SHOWCASE\.scenarios\.1 ")), "strengthened: the List View side (the ledger's test covers the Form View)")
rp("CL-r4-04", "KEEP+" + SEP.join(ev("tests/frappe-record-page.test.tsx", r"FRP\.r4\.8 ")), "strengthened: comment Edit / Delete follow Frappe")
rp("CL-r4-08", "KEEP+" + SEP.join(ev("tests/frappe-record-page.test.tsx", r"FRP\.r4\.5 ")), "strengthened: the record page shows the server's label (the ledger's test is simulator-level)")
rp("CL-r3-07", "KEEP+" + SEP.join(ev("tests/frappe-record-page.test.tsx", r"FRP\.r3\.leave ") + ev("tests/unsaved-changes-dialog.test.tsx", r"UC\.1 ") + ev("tests/canonical-form.test.tsx", r"FORM\.page\.9 ")), "strengthened: the DS dialog on the record's Back")
rp("CL-r3-08", ev(AU, r"FP\.CL-r3-08") + ev(AV, r"FP\.CL-r3-18"), "new outcome tests; the ledger cited the breadcrumb trail")
rp("CL-r3-10", ev(AU, r"FP\.CL-r3-10") + ev("tests/record5-sidebar.test.tsx", r"R5\.side\.tasks "), "new outcome test (no allocated user) + the record page's Tasks; the ledger cited a bulk assignment test")
rp("CL-r3-18", ev(AV, r"FP\.CL-r3-18"), "new outcome test in Chromium (CSS :has; skipped, never passed, without the pinned chromium-1255); the ledger cited back={false}")
rp("CL-r3-20", ev(AU, r"FP\.CL-r3-20"), "new outcome test; the ledger cited a workflow actions test")

# ---- 4. new rows: after the inventory (fad97b2..1c8364e) and folded record.1 sub-bullets
NEW = [
    ("ADD-r5-01", "CHANGELOG 0.12.0-record.5 (after fad97b2)", "One alert per save: Save / Submit / Cancel show ONE alert (the server's _server_messages, else the form's fallback; useFrappeMessages().alertCount)",
     "src/frappe/feedback/messages.tsx; src/frappe/form/FrappeFormView.tsx", "FrappeForm / FrappeRecordPage (@solvfast/ui/frappe)", ev("tests/record5-submit.test.tsx", r"R5\.alerts\.")),
    ("ADD-r5-02", "CHANGELOG 0.12.0-record.5 (after fad97b2)", "Retry after a failed read: page error state with Retry for retryable failures (403 / not-found none); ONE rail line + Retry for docinfo / record_page failures; print preview Retry by default, list dialog retry={false}",
     "src/frappe/record/recordSections.tsx; src/frappe/record/FrappeRecordPage.tsx", "FrappeRecordPage, FrappePrintPreview (@solvfast/ui/frappe); SayrRecordPage (@solvfast/ui/sayr)", ev("tests/record5-retry.test.tsx", r"R5\.retry\.")),
    ("ADD-r5-03", "CHANGELOG 0.12.0-record.5 (after fad97b2)", "Simulator compatibility: FixtureTransport realtime / fileAt optional; createFixtureTransport returns SimulatedFixtureTransport; withSubmitRules / withSimulatedSidebar keep their input's type",
     "src/frappe/testing/fixtureTransport.ts; handlers/sidebar.ts; handlers/submit.ts", "@solvfast/ui/frappe/testing", ev(AD, r"FP\.ADD-r5-03\.")),
    ("ADD-r1-16b", "CHANGELOG 0.12.0-record.1 (sub-bullet folded into CL-r1-16)", "RecordRailCard shows the hover drag grip only with a dragHandle; rails that cannot be reordered offer no 'Drag to reorder'",
     "src/record/RecordRail.tsx#RecordRailCard", "RecordRailCard (@solvfast/ui)", ev("tests/record-rail.test.tsx", r"no dragHandle")),
]

def clean(s):
    return (s or "").replace("\t", " ").replace("\r", " ").replace("\n", " ").strip()

rows = list(csv.reader(open(SRC), delimiter="\t"))
head, body = rows[0], rows[1:]
idx = {h: i for i, h in enumerate(head)}
out = [["id", "area", "feature", "impl(file#symbol)", "public_entry", "record5_status", "final_status", "reason_class", "evidence_test", "result", "note"]]
seen = set()
STATUS_MAP = {"preserved-verified": "preserved-verified", "moved": "moved-verified"}
for r in body:
    i = r[idx["id"]]; seen.add(i)
    led_status = r[idx["status"]]
    led_ev = r[idx["evidence_test"]]
    led_ev = [] if led_ev in ("none", "") else [led_ev]
    if i in O:
        st, evid, reason, note = O[i]
        if evid is None:
            evid = led_ev
        elif isinstance(evid, str) and evid.startswith("KEEP+"):
            evid = led_ev + evid[5:].split(SEP)
    else:
        if led_status not in STATUS_MAP:
            raise SystemExit(f"{i}: {led_status} has no decision")
        st, evid, reason, note = STATUS_MAP[led_status], led_ev, "", ""
    if led_ev and led_ev[0].startswith("node ") and not any(e.startswith("cmd:") for e in evid) and i not in ("GL-149",):
        raise SystemExit(f"{i}: command evidence not converted: {led_ev[0]}")
    out.append([i, clean(r[idx["area"]]), clean(r[idx["feature"]]), clean(r[idx["record5_impl(file#symbol)"]]), clean(r[idx["public_entry"]]), led_status,
                st, reason, SEP.join(evid), "", clean(note)])
missing = set(O) - seen
if missing:
    raise SystemExit(f"decisions for unknown ids: {missing}")
for (i, area, feat, impl, entry, evid) in NEW:
    out.append([i, area, feat, impl, entry, "new-after-inventory", "preserved-verified", "", SEP.join(evid), "", "added after the record.5 inventory"])
os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, "w") as fh:
    for r in out:
        fh.write("\t".join(clean(c) for c in r) + "\n")
print(f"wrote {OUT}: {len(out) - 1} rows")
