/** P35: per-workstream message blocks merged into the package's en / ar messages. */
import { formEn, formAr } from "./form";
import { recordEn, recordAr } from "./record";
import { listEn, listAr } from "./list";
import { viewsEn, viewsAr } from "./views";
import { coreEn, coreAr } from "./core";
import { searchEn, searchAr } from "./search";
import { sidebarEn, sidebarAr } from "./sidebar";
import { socialEn, socialAr } from "./social";
import { fieldsEn, fieldsAr } from "./fields";
// P36d history
import { historyEn, historyAr } from "./history";
// P36e ftypes
import { ftypesEn, ftypesAr } from "./ftypes";
// P36e print
import { printEn, printAr } from "./print";
// P36e submit
import { submitEn, submitAr } from "./submit";
// Lifecycle (LifecycleRail / LifecycleDiagramDialog)
import { lifecycleEn, lifecycleAr } from "./lifecycle";
// Families (FamilyTabs, FrappeNewFamilyRecord, FrappeFamilyRecord, FrappeTypeForm)
import { familyEn, familyAr } from "./family";
// FieldDesigner (a type's Form section)
import { designerEn, designerAr } from "./designer";
// SayrRecordPage (record header and side cards)
import { recordPageEn, recordPageAr } from "./recordPage";
// Record rail (RecordRail)
import { recordRailEn, recordRailAr } from "./recordRail";
// Record page parts: RecordEditSession (res*), About cards (rpg*)
import { recordEditSessionEn, recordEditSessionAr } from "./recordEditSession";
import { recordAboutEn, recordAboutAr } from "./recordAbout";
// Run 1 (P1 / P2 closures)
import { run1En, run1Ar } from "./run1";
// 0.8.0-dev.9 Phase 4 (BulkEditDialog, BulkTagsDialog, bulk pre-flight, Assignment team change)
import { parityEn, parityAr } from "./parity";
// Type configuration page (TypeConfigPage, TypeFieldPicker)
import { typeConfigEn, typeConfigAr } from "./typeConfig";
// Form builder (FormBuilder, FieldTypePicker, FormFieldInspector)
import { formBuilderEn, formBuilderAr } from "./formBuilder";
// SchedulingCalendar
import { scheduleEn, scheduleAr } from "./schedule";
// 0.11.0-rc.1 Sayr UI parity A–G
import { parityAGEn, parityAGAr } from "./parityAG";
import { round2En, round2Ar } from "./round2";
// 0.11.0-rc.4 R-Y2: gender-neutral "New {0}", plural forms
import { r4dsgapsEn, r4dsgapsAr } from "./r4dsgaps";
// 0.11.0-rc.4 R3 mobile layout
import { r4layoutEn, r4layoutAr } from "./r4layout";

// 0.11.0-dev.7 AssistantLauncher; 0.11.0-dev.11 Desk feedback (merged from the dev.7 … dev.14 line)
import { assistantEn, assistantAr } from "./assistant";
import { feedbackEn, feedbackAr } from "./feedback";

export const wsEn = { ...formEn, ...recordEn, ...listEn, ...viewsEn, ...coreEn, ...searchEn, ...sidebarEn, ...socialEn, ...fieldsEn, ...historyEn, ...ftypesEn, ...printEn, ...submitEn, ...lifecycleEn, ...familyEn, ...designerEn, ...recordPageEn, ...recordRailEn, ...recordEditSessionEn, ...recordAboutEn, ...run1En, ...parityEn, ...typeConfigEn, ...formBuilderEn, ...scheduleEn, ...parityAGEn, ...round2En, ...r4dsgapsEn, ...r4layoutEn, ...assistantEn, ...feedbackEn };
export const wsAr: { [K in keyof typeof wsEn]: string } = { ...formAr, ...recordAr, ...listAr, ...viewsAr, ...coreAr, ...searchAr, ...sidebarAr, ...socialAr, ...fieldsAr, ...historyAr, ...ftypesAr, ...printAr, ...submitAr, ...lifecycleAr, ...familyAr, ...designerAr, ...recordPageAr, ...recordRailAr, ...recordEditSessionAr, ...recordAboutAr, ...run1Ar, ...parityAr, ...typeConfigAr, ...formBuilderAr, ...scheduleAr, ...parityAGAr, ...round2Ar, ...r4dsgapsAr, ...r4layoutAr, ...assistantAr, ...feedbackAr };
