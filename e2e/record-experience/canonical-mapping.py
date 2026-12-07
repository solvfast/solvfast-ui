#!/usr/bin/env python3
"""D8 (0.12.0-record.2): the canonical-entry mapping of the frozen 662-row feature inventory's Record Page (RP) and Form
View (FV) rows. The inventory itself is READ ONLY (never edited here):

  python3 -I e2e/record-experience/canonical-mapping.py <feature-index.tsv> docs/features/canonical-mapping-0.12.tsv

For every RP / FV row: the old canonical entry (from the inventory's `recommended` column), the new one, the status
(preserved | moved | n/a), whether / how the feature is reached on the canonical record page, the Showcase addresses
and the evidence (tests). The script checks that it covers exactly 137 RP + 210 FV rows, that every cited test file
exists in this repository and that every cited Showcase address is a deeplink address or a section id of the Showcase source.
"""
import csv
import os
import re
import sys

SRC, OUT = sys.argv[1], sys.argv[2]
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
HASHES = set(open(os.path.join(ROOT, "e2e/record-experience/deeplinks-hashes.txt")).read().split())
# + the Showcase's own section ids (e.g. #desk-form, added in 0.12.0-record.1 after the ea643c2 deeplink baseline)
for dp, _, fs in os.walk(os.path.join(ROOT, "showcase/src")):
    for f in fs:
        if f.endswith((".ts", ".tsx")):
            HASHES.update(re.findall(r'id: "([\w-]+)"', open(os.path.join(dp, f), encoding="utf8").read()))

G = "RecordPage frame (Generic RecordPage + RecordRail; the frame of FrappeRecordPage and SayrRecordPage)"
GEN = "RecordPage (Generic binding)"
F = "FrappeRecordPage (@solvfast/ui/frappe)"
S = "SayrRecordPage (@solvfast/ui/sayr; on the shared frame)"
FS = "FrappeRecordPage / SayrRecordPage"
D = "FrappeForm + aside (the Desk-style form, #desk-form; unchanged, specialised path)"
FF = "FrappeRecordPage (hosts FrappeForm: the same engine; FrappeForm props pass through) · FrappeForm (Desk-style, unchanged)"
SAME = "unchanged (not a record-page entry)"

T_FRP = "tests/frappe-record-page.test.tsx"
T_SRP = "tests/sayr-record-page.test.tsx"
T_RP = "tests/record-page.test.tsx"
T_CAN = "tests/canonical-record.test.tsx"
E_CB = "e2e/record-experience/canonical-bindings.mjs"
E_CR = "e2e/canonical-record.mjs"

# id → (new entry, status, on the canonical page, how, showcase, evidence)
RP = {
  "RP-001": (G, "preserved", "yes", "the one frame of every binding (D1): toolbar + 3+1 grid, the rail as the 4th column", "#ref-record #record-page-crm", f"{T_RP}; {T_CAN}; {E_CB} B1"),
  "RP-002": (G, "preserved", "yes", "`surface` on RecordPage / FrappeRecordPage / SayrRecordPage (glass default)", "#ref-record", f"{T_RP} T4; {T_FRP} FRP.body.4"),
  "RP-003": (G, "preserved", "yes", "RecordPage's toolbar; FrappeRecordPage draws the form's controls into it (toolbarContainer: one toolbar)", "#ref-record #responsive-headers", f"{T_FRP} FRP.frame.1; {E_CB} B1"),
  "RP-004": (G, "preserved", "yes", "`onBack` / `backLabel` (FrappeRecordPage, SayrRecordPage), `back` (RecordPage); an icon on phones", "#ref-record", f"{E_CB} B1; {T_FRP} FRP.phone.1"),
  "RP-005": (G, "preserved", "yes", "`phoneAside=\"sheet\"` (default of every binding): Details button → bottom sheet with the rail; hit areas proved (DS-1)", "#ref-record #vp390-ref-record", f"{E_CB} B2 B4 P2; {T_FRP} FRP.phone.1 FRP.phone.hit"),
  "RP-006": (G, "preserved", "yes", "the page tabs About · History (+ `pageTabs`) are a RecordTabs bar", "#ref-record", f"{T_FRP} FRP.frame.2; {E_CB} H1"),
  "RP-007": (GEN, "preserved", "yes", "Generic header quick actions; FrappeRecordPage / SayrRecordPage `headerActions`", "#record-page-crm #ref-record", f"{T_RP}"),
  "RP-008": (G, "preserved", "yes", "FrappeRecordPage / SayrRecordPage header = RecordHeaderCard (useFrappeRecordHeader)", "#ref-record", f"{T_FRP} FRP.frame.state; {E_CB} B1"),
  "RP-009": (G, "preserved", "yes", "RecordHeaderCard variant=\"page\" is the canonical header of every binding", "#ref-record #record-page-crm", f"{T_RP}; {E_CB} B1"),
  "RP-010": (S, "preserved", "yes", "unchanged SayrRecordPage header (title, #name, photo) on the frame", "#ref-record", f"{T_SRP}"),
  "RP-011": (FS, "preserved", "yes", "the frame passes `stateInHeader=\"all\"`: a state is drawn once (header), Not saved in the toolbar", "#ref-record", f"{T_FRP} FRP.frame.state"),
  "RP-012": (S, "preserved", "yes", "unchanged", "#ref-record", f"{T_SRP}"),
  "RP-013": (FS, "preserved", "yes", "`headerLine` / `headerActions` on SayrRecordPage and FrappeRecordPage", "#ref-record", f"{T_SRP} RP.view.1"),
  "RP-014": (G, "preserved", "yes", "StatusBadge in the header card / rail", "#record-p35", f"{T_RP}"),
  "RP-015": (F, "preserved", "yes", "the header's status is FrappeStatusIndicator of the saved copy", "#ref-record", f"{T_FRP} FRP.frame.state"),
  "RP-016": (F, "moved", "yes", "title / status in the RecordHeaderCard, the primary action (Save / Submit …) in the frame's toolbar (instead of the Desk title block)", "#ref-record", f"{T_FRP} FRP.frame.1 FRP.frame.3; {E_CB} B1"),
  "RP-017": (G, "preserved", "yes", "RecordRail is the canonical rail (D3) of every binding", "#ref-record #record-page-crm", f"{T_FRP} FRP.rail.1-4; {E_CB} B2"),
  "RP-018": (G, "preserved", "yes", "every rail section is a RecordRailCard", "#ref-record", f"{T_FRP} FRP.rail.1"),
  "RP-019": (G, "preserved", "yes", "Customize sections (`customize`, per DocType: `sf-record-rail:<doctype>`)", "#ref-record", f"{T_FRP} FRP.rail.1 FRP.rail.2"),
  "RP-020": (G, "preserved", "yes", "the rail footer (created by / last edited by) under the Frappe and Sayr rails", "#ref-record", f"{T_FRP} (ready: [data-rail-footer])"),
  "RP-021": (G, "preserved", "yes", "presentational card for any binding's rail (`extraSections` / `extraCards`); Frappe uses FrappeAssignTo in its Assignment card", "#record-page-crm", f"{T_RP}"),
  "RP-022": (G, "preserved", "yes", "for any binding's rail via `extraSections` / `extraCards`", "#record-page-crm", f"{T_RP}"),
  "RP-023": (G, "preserved", "yes", "for any binding's rail via `extraSections` / `extraCards`; Sayr's Tasks card", "#record-page-crm #ref-record", f"{T_RP}; {T_SRP}"),
  "RP-024": (G, "preserved", "yes", "for any binding's rail via `extraSections` / `extraCards`", "#record-page-crm", f"{T_RP}"),
  "RP-025": (G, "preserved", "yes", "the section cards: Generic RecordSectionCard; Frappe / Sayr sections render as the same cards (`sectionStyle=\"card\"`)", "#record-page-crm #ref-record", f"{T_FRP} FRP.body.1"),
  "RP-026": (G, "preserved", "n/a", "framework-free helpers, unchanged", "#release-010", "tests (unchanged; see the inventory)"),
  "RP-027": (G, "preserved", "yes", "LifecycleRail inside the Lifecycle rail card (Generic, Sayr; Frappe with a Workflow)", "#ref-record", f"{E_CB} B2 W1"),
  "RP-028": (FS, "preserved", "yes", "Approved / end of lifecycle offers no Actions", "#ref-record", f"{E_CB} W1"),
  "RP-029": (S, "preserved", "yes", "unchanged", "", f"{T_SRP}"),
  "RP-030": (G, "preserved", "yes", "the lifecycle Actions menu in the frame's toolbar", "#ref-record", f"{E_CB} P1 W1"),
  "RP-031": (G, "preserved", "yes", "unchanged (FrappeWorkflowActions / Generic Actions)", "#frappe-workflow", "tests (unchanged; see the inventory)"),
  "RP-032": (G, "preserved", "yes", "unchanged atom of LifecycleRail", "#record-p35", "tests (unchanged; see the inventory)"),
  "RP-033": (G, "preserved", "yes", "the Lifecycle card's diagram dialog", "#ref-record", "tests (unchanged; see the inventory)"),
  "RP-034": (G, "preserved", "yes", "unchanged", "#release-010", "tests (unchanged; see the inventory)"),
  "RP-035": ("@solvfast/ui/lifecycle-diagram (optional entry)", "preserved", "n/a", "optional entry, unchanged", "", "tests (unchanged; see the inventory)"),
  "RP-036": (S, "preserved", "yes", "the Sayr Lifecycle card's full diagram in place", "#ref-record", f"{T_SRP}"),
  "RP-037": (F, "preserved", "yes", "the form's workflow Actions in the frame's toolbar (one control) + the Lifecycle rail card (FrappeWorkflowActions variant rail, read-only)", "#ref-record", f"{T_FRP} FRP.calls.2 FRP.rail.4; {E_CB} W1 F1"),
  "RP-038": (F, "preserved", "yes", "unchanged; the definition now reads the cached meta (one getdoctype)", "#ref-record", f"{T_FRP} FRP.calls.1 FRP.calls.2"),
  "RP-039": (G, "preserved", "yes", "the one ⋯ at the end of the frame's toolbar", "#ref-record", f"{E_CB} B1"),
  "RP-040": (F, "preserved", "yes", "the form's ⋯ (FrappeRecordMenu) drawn into the frame's toolbar; on phones it also lists the toolbar overflow", "#ref-record", f"{T_FRP} FRP.phone.menu; {E_CB} B1"),
  "RP-041": (F, "preserved", "yes", "⋯ Rename / the header's name action", "#ref-record", "tests (unchanged; see the inventory)"),
  "RP-042": (F, "preserved", "yes", "⋯ Remind Me", "#ref-record", "tests (unchanged; see the inventory)"),
  "RP-043": (F, "preserved", "yes", "⋯ Print (form menu)", "#ref-record", "tests (unchanged; see the inventory)"),
  "RP-044": (SAME, "n/a", "n/a", "host-rendered print, unchanged", "#print-p36e", "tests (unchanged; see the inventory)"),
  "RP-045": (F, "preserved", "yes", "⋯ Email (form menu)", "#ref-record", "tests (unchanged; see the inventory)"),
  "RP-046": (F, "preserved", "yes", "`connections` prop → the form's Connections tab", "#ref-record", f"{E_CR} F3"),
  "RP-047": (D, "moved", "no (Desk-style)", "on the canonical page the rail (RecordRail + useFrappeRecordSections) replaces Desk's sidebar layout; FormSidebar stays the Desk-style form's sidebar", "#desk-form #frappe-form-sidebar", f"{E_CR} F1 F2"),
  "RP-048": (D, "moved", "no (Desk-style)", "its sections are the canonical rail's sections (assignment, notes, attachments, tags, shared, followers, seen, likes); the wired Desk sidebar stays on the Desk-style form", "#desk-form", f"{E_CR} F1 F2; {T_FRP} FRP.rail.1"),
  "RP-049": (D, "moved", "no (Desk-style)", "Desk sidebar parts; the canonical rail uses RecordRailCard", "#desk-form #frappe-form-sidebar", "tests (unchanged; see the inventory)"),
  "RP-050": (G, "preserved", "yes", "inside the Assignment card (FrappeAssignTo)", "#ref-record", f"{T_FRP} FRP.perm.1"),
  "RP-051": (G, "preserved", "yes", "the Assignment card's add opens AssignDialog", "#ref-record", f"{T_FRP} FRP.perm.1"),
  "RP-052": (F, "preserved", "yes", "rail section `assignment`", "#ref-record", f"{T_FRP} FRP.rail.1 FRP.perm.1"),
  "RP-053": (F, "preserved", "yes", "rail section `attachments`", "#ref-record", f"{T_FRP} FRP.perm.1"),
  "RP-054": (F, "preserved", "yes", "rail section `tags`", "#ref-record", f"{T_FRP} FRP.perm.2"),
  "RP-055": (F, "preserved", "yes", "rail section `shared`", "#ref-record", f"{T_FRP} FRP.perm.1 FRP.perm.2"),
  "RP-056": (F, "preserved", "opt-in", "rail section `likes` (opt-in: `sections`, as in the CRM); Sayr railExtras", "#ref-record", f"{T_FRP} FRP.rail.3"),
  "RP-057": (SAME, "n/a", "no", "backlog (deferred) in the inventory, unchanged — not on either path", "", "—"),
  "RP-058": (SAME, "n/a", "no", "missing in the inventory (pre-existing gap), unchanged — not on either path", "", "—"),
  "RP-059": (F, "preserved", "opt-in", "rail section `followers` (opt-in); Sayr railExtras", "#ref-record", f"{T_FRP} FRP.rail.3"),
  "RP-060": (F, "preserved", "opt-in", "rail section `seen` (opt-in); Sayr railExtras", "#ref-record", f"{T_FRP} FRP.rail.3"),
  "RP-061": (F, "preserved", "yes", "FrappeRecordPage: the header's See on Website on desktop (0.12.0-record.2, bd72753), the form's ⋯ on phones; Sayr railExtras `website`", "#ref-record", f"{T_FRP} FRP.web.1"),
  "RP-062": (G, "preserved", "yes", "the History tab's timeline", "#ref-record", f"{T_FRP} FRP.frame.2"),
  "RP-063": (G, "preserved", "yes", "the History tab's box and the rail Comments card — follow `read` (D9, 0.12.0-record.2)", "#ref-record", f"{T_FRP} FRP.comment.1-3; {E_CB} H1"),
  "RP-064": (F, "preserved", "yes", "rail section `notes` (Comments)", "#ref-record", f"{T_FRP} FRP.comment.3"),
  "RP-065": (F, "preserved", "yes", "the History tab = FrappeTimeline; options through `historyProps` (0.12.0-record.2)", "#ref-record", f"{T_FRP} FRP.frame.2 FRP.comment.history"),
  "RP-066": (F, "preserved", "yes", "in the History tab (FrappeTimeline)", "#ref-record", "tests (unchanged; see the inventory)"),
  "RP-067": (F, "preserved", "yes", "the form engine's rules, unchanged", "#ref-record", "tests (unchanged; see the inventory)"),
  "RP-068": (S, "preserved", "yes", "re-hosted on the shared frame (FrappeRecordFrame); props unchanged", "#ref-record", f"{T_SRP}; {E_CB}"),
  "RP-069": (S, "preserved", "yes", "unchanged", "#ref-record", f"{T_SRP}"),
  "RP-070": (S, "preserved", "yes", "the Lifecycle card / toolbar Actions", "#ref-record", f"{T_SRP}; {E_CB} P1"),
  "RP-071": (S, "preserved", "yes", "unchanged", "#ref-record #ref-permissions", f"{T_SRP}"),
  "RP-072": (FS, "preserved", "yes", "FrappeRecordPage: `viewFirst` default true since 0.12.0-record.2 (`viewFirst={false}` opts out); SayrRecordPage: `viewFirst` opt-in (unchanged)", "#ref-record", f"{T_FRP} FRP.body.0 FRP.body.3; {T_SRP} RP.view.*; {E_CB} V1 E2"),
  "RP-073": (FS, "preserved", "yes", "`oneForm` on both", "#ref-record", f"{T_SRP}"),
  "RP-074": (FS, "preserved", "yes", "FrappeRecordPage: About · History by default (+ `pageTabs`); SayrRecordPage: with `pageTabs`", "#ref-record", f"{T_FRP} FRP.frame.2; {E_CB} H1"),
  "RP-075": (S, "preserved", "yes", "Sayr Lifecycle card in the canonical rail (railStyle \"crm\")", "#ref-record", f"{T_SRP}; {E_CB} B2 P1"),
  "RP-076": (S, "preserved", "yes", "Sayr Assignment card", "#ref-record", f"{T_SRP}"),
  "RP-077": (S, "preserved", "yes", "Sayr SLA card", "#ref-record", f"{T_SRP}"),
  "RP-078": (S, "preserved", "yes", "Sayr Playbook card", "#ref-record", f"{T_SRP}"),
  "RP-079": (S, "preserved", "yes", "Sayr Tasks card", "#ref-record", f"{T_SRP}"),
  "RP-080": (S, "preserved", "yes", "Sayr Notes card (its box follows `read` since 0.12.0-record.2)", "#ref-record", f"{T_SRP}"),
  "RP-081": (S, "preserved", "yes", "Sayr Attachments card", "#ref-record", f"{T_SRP}"),
  "RP-082": (S, "preserved", "yes", "`railExtras`", "#ref-record", f"{T_SRP}"),
  "RP-083": (S, "preserved", "yes", "Sayr: railExtras `headerImage` (unchanged). FrappeRecordPage: see FV-145", "#ref-record", f"{T_SRP}"),
  "RP-084": (S, "preserved", "yes", "`extraCards` (Sayr); `extraSections` (Frappe)", "#ref-record", f"{T_SRP}; {T_FRP} FRP.rail.3"),
  "RP-085": (S, "preserved", "yes", "Customize sections on the canonical rail, saved choices kept (same key and format)", "#ref-record", f"{T_SRP}"),
  "RP-086": (S, "n/a", "no", "missing in the inventory (pre-existing gap, unchanged)", "", "—"),
  "RP-087": (S, "preserved", "yes", "the rail footer", "#ref-record", f"{T_SRP}"),
  "RP-088": (S, "preserved", "yes", "History page tab with `pageTabs` (unchanged); its box follows `read` (0.12.0-record.2)", "#ref-record", f"{T_SRP}; {E_CB} H1"),
  "RP-089": (S, "preserved", "yes", "unchanged", "#ref-record", f"{T_SRP}"),
  "RP-090": (S, "preserved", "n/a", "exports, unchanged", "", "tests (unchanged; see the inventory)"),
  "RP-091": (S, "preserved", "yes", "in the SLA card", "#ref-sayr", f"{T_SRP}"),
  "RP-092": (S, "preserved", "yes", "in the SLA card", "#ref-record #ref-sayr", f"{T_SRP}"),
  "RP-093": (S, "preserved", "yes", "in the Playbook card", "#ref-record #ref-sayr", f"{T_SRP}"),
  "RP-094": (S, "preserved", "n/a", "unchanged", "#ref-sayr", "tests (unchanged; see the inventory)"),
  "RP-095": ("SayrNewRecordPage (hosted on RecordPage)", "preserved", "yes", "the new-record page on the frame", "#ref-sayr-create", "tests (unchanged; see the inventory)"),
  "RP-096": ("SayrTypeFinder", "preserved", "yes", "inside SayrNewRecordPage", "#ref-sayr-create", "tests (unchanged; see the inventory)"),
  "RP-097": ("FrappeNewFamilyRecord layout=\"record\" (on RecordPage)", "preserved", "yes", "`layout=\"record\"` hosts it on the frame", "#ref-sayr-create", "tests (unchanged; see the inventory)"),
  "RP-098": (SAME, "preserved", "n/a", "unchanged", "", "tests (unchanged; see the inventory)"),
  "RP-099": (SAME, "preserved", "n/a", "unchanged", "#ref-sayr-create", "tests (unchanged; see the inventory)"),
  "RP-100": (SAME, "preserved", "n/a", "unchanged", "", "tests (unchanged; see the inventory)"),
  "RP-101": (SAME, "preserved", "n/a", "unchanged", "", "tests (unchanged; see the inventory)"),
  "RP-102": (SAME, "preserved", "n/a", "unchanged", "", "tests (unchanged; see the inventory)"),
  "RP-103": (SAME, "preserved", "n/a", "unchanged (the type configuration page)", "#type-config", "tests (unchanged; see the inventory)"),
  "RP-104": (SAME, "preserved", "n/a", "unchanged", "#type-config", "tests (unchanged; see the inventory)"),
  "RP-105": (SAME, "preserved", "n/a", "unchanged", "", "tests (unchanged; see the inventory)"),
  "RP-106": (G, "preserved", "yes", "every binding in Arabic / RTL", "#ref-record", f"{E_CB} (ar × 1440 / 390 / 360); {T_FRP} FRP.body.5"),
  "RP-107": (G, "preserved", "yes", "every binding light / dark", "#ref-record", f"{E_CB} (light × dark)"),
  "RP-108": (G, "preserved", "yes", "unchanged; touch hit areas proved by an elementFromPoint lattice (DS-1)", "#ref-record", f"{E_CB} B4 P2"),
  "RP-109": (G, "preserved", "yes", "the permission profiles on #ref-record for the three bindings (fail closed, D9)", "#ref-record #ref-permissions", f"{E_CB} P1 H1; {T_FRP} FRP.perm.*"),
  "RP-110": (SAME, "n/a", "n/a", "app-specific, report only", "", "—"),
  "RP-111": (F, "preserved", "yes", "the form's workflow Actions in the frame's toolbar (blocked while unsaved; on phones they leave the row)", "#ref-record", f"{T_FRP} FRP.phone.dirty3; {E_CB} F1"),
  "RP-112": (F, "preserved", "yes", "the form engine, unchanged", "", "tests (unchanged; see the inventory)"),
  "RP-113": (F, "preserved", "yes", "the form engine, unchanged", "#ref-record", "tests (unchanged; see the inventory)"),
  "RP-114": (F, "preserved", "yes", "the Lifecycle rail card is the read-only rail variant", "#ref-record", f"{T_FRP} FRP.calls.2"),
  "RP-115": (G, "preserved", "yes", "LifecycleRail in the Lifecycle card", "#record-p35", "tests (unchanged; see the inventory)"),
  "RP-116": (S, "preserved", "n/a", "deprecated, unchanged", "", "tests (unchanged; see the inventory)"),
  "RP-117": (F, "preserved", "yes", "the form's ⋯", "#ref-record", "tests (unchanged; see the inventory)"),
  "RP-118": (F, "preserved", "yes", "the form's ⋯", "#ref-record", "tests (unchanged; see the inventory)"),
  "RP-119": (F, "preserved", "yes", "the form's ⋯", "#ref-record", "tests (unchanged; see the inventory)"),
  "RP-120": (F, "preserved", "yes", "the form's ⋯", "#ref-record", "tests (unchanged; see the inventory)"),
  "RP-121": (F, "preserved", "yes", "the form's ⋯ Print", "", "tests (unchanged; see the inventory)"),
  "RP-122": (F, "preserved", "yes", "`connections={{ hideWhenEmpty: true, … }}`", "#ref-record", "tests (unchanged; see the inventory)"),
  "RP-123": (F, "preserved", "yes", "a new document has no rail and no History (as Desk)", "#ref-record", f"{T_FRP} FRP.body.2"),
  "RP-124": (F, "preserved", "yes", "rail section `attachments`", "#ref-record", "tests (unchanged; see the inventory)"),
  "RP-125": (F, "preserved", "yes", "rail Comments / History; the box follows `read` (0.12.0-record.2)", "#ref-record", f"{T_FRP} FRP.comment.1-3"),
  "RP-126": (F, "preserved", "yes", "FrappeRecordPage `historyProps={{ showFilters: true }}` (0.12.0-record.2; the History tab draws the timeline's defaults otherwise)", "#ref-record", f"{T_FRP} FRP.comment.history"),
  "RP-127": (F, "preserved", "yes", "the Assignment card's AssignDialog", "#ref-record", "tests (unchanged; see the inventory)"),
  "RP-128": (S, "preserved", "yes", "unchanged", "#ref-record", f"{T_SRP}"),
  "RP-129": (S, "preserved", "yes", "Back · Details · actions; the rail in the Details sheet", "#ref-record", f"{E_CB} (sayr × 390 / 360)"),
  "RP-130": (SAME, "n/a", "n/a", "a Showcase page", "#ref-coverage", "—"),
  "RP-131": (SAME, "n/a", "n/a", "app-specific, report only", "", "—"),
  "RP-132": (SAME, "n/a", "n/a", "Sayr backend authoring, unchanged", "", "—"),
  "RP-133": (SAME, "n/a", "n/a", "Sayr backend, unchanged", "", "—"),
  "RP-134": (SAME, "n/a", "n/a", "Sayr backend authoring, unchanged", "", "—"),
  "RP-135": (SAME, "n/a", "n/a", "Sayr backend, unchanged", "", "—"),
  "RP-136": (SAME, "n/a", "n/a", "Sayr backend, unchanged", "", "—"),
  "RP-137": (SAME, "n/a", "n/a", "app-side (ServeFast), partial, unchanged", "", "—"),
}

FV_DEFAULT = (FF, "preserved", "yes", "FrappeRecordPage renders FrappeForm in the frame (card sections): the engine's behaviour is unchanged", "#ref-record #desk-form", f"{T_FRP}; {E_CB} F1 E2")
FV = {
  "FV-001": (FF, "preserved", "yes", "FrappeRecordPage wraps FrappeForm (design B); FrappeForm stays the engine and the Desk-style entry", "#ref-record #desk-form", f"{T_FRP} FRP.calls.1"),
  "FV-004": (SAME, "preserved", "n/a", "no-server form, unchanged", "#ref-form", "tests (unchanged; see the inventory)"),
  "FV-005": (SAME, "preserved", "n/a", "unchanged", "#ref-form", "tests (unchanged; see the inventory)"),
  "FV-008": (SAME, "n/a", "n/a", "the generic react-hook-form Form, not a record-page entry", "", "tests (unchanged; see the inventory)"),
  "FV-085": (F, "moved", "yes", "set by the frame (`tabBar=\"record\"` is not a FrappeRecordPage prop)", "#ref-record", f"{T_FRP}"),
  "FV-094": (FF, "preserved", "yes", "the read-only notice in the frame (and on phones in the page)", "#ref-record", f"{T_FRP} FRP.perm.3; {E_CB} P1"),
  "FV-121": (SAME, "n/a", "n/a", "standalone helpers, unchanged", "", "tests (unchanged; see the inventory)"),
  "FV-122": (SAME, "n/a", "n/a", "Frappe-free DataGrid (touch: the row-action column is 3.5rem on coarse pointers, 0.12.0-record.2)", "#core-fields", "e2e/icon-standard/touch-sweep.mjs; e2e/icon-standard/probes/grid-probe.mjs"),
  "FV-144": (F, "moved", "yes", "RecordHeaderCard header (title, #name, status indicator); See on Website: the header on desktop (0.12.0-record.2), the ⋯ on phones", "#ref-record", f"{T_FRP} FRP.frame.state FRP.web.1"),
  "FV-145": (F, "moved", "partial", "the header shows the image (read); Change / Remove are NOT in the frame's header — the image field in its card when the DocType shows it, else the Desk-style form's header (GAP, reported)", "#ref-record #desk-form #p36b-attachimage", "tests (unchanged; see the inventory)"),
  "FV-146": (F, "moved", "yes", "owned by the frame: `renderHeader`, header options, `pageTabs` replace header / toolbarStart / pageTabBar / pageTabPanel", "#ref-record", f"{T_FRP} FRP.frame.1 FRP.frame.2"),
  "FV-147": (F, "moved", "yes", "the rail: `sections` / `extraSections` (FrappeForm `aside` is the Desk-style path)", "#ref-record #desk-form", f"{T_FRP} FRP.rail.1-4"),
  "FV-158": (F, "moved", "yes", "`viewFirst` (default true since 0.12.0-record.2) = sectionEdit, editScope \"section\"", "#ref-record", f"{T_FRP} FRP.body.0 FRP.body.3; {E_CB} V1 E2"),
  "FV-159": (F, "moved", "yes", "`editScope=\"record\"` with viewFirst", "#ref-record", "tests (unchanged; see the inventory)"),
  "FV-161": (FF, "preserved", "yes", "the frame's toolbar on phones: one ⋯ that lists the overflow", "#ref-record #vp390-ref-record", f"{T_FRP} FRP.phone.menu; {E_CB} F1"),
  "FV-163": (FF, "preserved", "yes", "44 px touch hit areas (icon standard P0) + the honest lattice test (DS-1)", "#ref-record", f"{E_CB} B4 P2"),
  "FV-167": (SAME, "preserved", "n/a", "helper, unchanged", "", "tests (unchanged; see the inventory)"),
  "FV-168": (SAME, "preserved", "n/a", "helper, unchanged", "", "tests (unchanged; see the inventory)"),
  "FV-169": (SAME, "n/a", "n/a", "list helpers", "#frappe-list-view", "tests (unchanged; see the inventory)"),
  "FV-187": (SAME, "n/a", "n/a", "type configuration", "#type-config", "tests (unchanged; see the inventory)"),
  "FV-193": (GEN, "preserved", "yes", "the Generic binding's page-level Save", "#record-page-crm #ref-record", f"{E_CB} G1"),
  "FV-194": (GEN, "preserved", "yes", "the Generic binding's cards", "#record-page-crm #ref-record", f"{E_CB} G1"),
  "FV-195": (GEN, "preserved", "yes", "the Generic binding's toolbar", "#record-page-crm #ref-record", f"{E_CB} G1"),
  "FV-196": (GEN, "preserved", "yes", "the Generic binding", "#record-page-crm", "tests (unchanged; see the inventory)"),
  "FV-209": (SAME, "n/a", "n/a", "a primitive, not a record-page entry", "#combobox-p35", "tests (unchanged; see the inventory)"),
}
for i in range(170, 193):  # field primitives (FieldShell … GeolocationMap): the form's controls
    FV.setdefault(f"FV-{i:03d}", (SAME, "preserved", "via the form", "a field control the form engine renders in its cards; unchanged", "", "tests (unchanged; see the inventory)"))
for i in range(197, 209):  # designers / form builder
    FV.setdefault(f"FV-{i:03d}", (SAME, "n/a", "n/a", "designer / form builder, not a record-page entry", "", "tests (unchanged; see the inventory)"))

rows = [r for r in csv.DictReader(open(SRC, newline=""), delimiter="\t")]
assert len(rows) == 662, len(rows)
rp = [r for r in rows if r["id"].startswith("RP-")]
fv = [r for r in rows if r["id"].startswith("FV-")]
assert len(rp) == 137 and len(fv) == 210, (len(rp), len(fv))
assert set(RP) == {r["id"] for r in rp}, sorted(set(RP) ^ {r["id"] for r in rp})

problems = []
out = []
for r in rp + fv:
    m = re.search(r"canonical entry:\s*(.*)", r["recommended"])
    old = (m.group(1).strip() if m else r["recommended"].strip()) or "—"
    new, status, page, how, show, ev = (RP[r["id"]] if r["id"].startswith("RP-") else FV.get(r["id"], FV_DEFAULT))
    assert status in ("preserved", "moved", "n/a"), r["id"]
    for f in re.findall(r"(?:tests|e2e)/[\w./-]+\.(?:tsx|ts|mjs)", ev):
        if not os.path.exists(os.path.join(ROOT, f)):
            problems.append(f"{r['id']}: missing evidence file {f}")
    for h in re.findall(r"#([\w-]+)", show):
        if h not in HASHES:
            problems.append(f"{r['id']}: unknown Showcase address #{h}")
    orig = r["tests"].strip()
    out.append([r["id"], r["area"], r["feature"], old, new, status, page, how, show or "—", ev + (f" | inventory: {orig}" if orig else ""), r["status"]])

if problems:
    print("\n".join(problems))
    sys.exit(1)
os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, "w", newline="") as fh:
    w = csv.writer(fh, delimiter="\t", lineterminator="\n")
    w.writerow(["feature_id", "area", "feature", "old_canonical_entry", "new_canonical_entry", "status", "on_canonical_page", "how", "showcase", "evidence", "inventory_status"])
    w.writerows(out)
from collections import Counter
print(f"{len(out)} rows (RP {len(rp)}, FV {len(fv)}) → {OUT}")
print("status:", dict(Counter(x[5] for x in out)))
print("on the canonical page:", dict(Counter(x[6] for x in out)))
print("gaps:", [x[0] for x in out if x[6] in ("partial", "no", "no (Desk-style)")])
