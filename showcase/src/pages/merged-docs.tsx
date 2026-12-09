/**
 * record.5 (§5): component docs that were split over several Showcase entries, each now ONE entry. The parts keep their
 * page modules (tests import them by path) and their former ids as inner anchors (doc/compat.json):
 *  - `#list-view` — the Core ListView (plain data): the basics, the opt-in features (former `#list-features`) and the
 *    loading / empty / error states (former `#list-states`);
 *  - `#frappe-assign` — assignment, likes and comments: FrappeAssignTo / AssigneeGroup / AssignPicker / CommentComposer,
 *    LikeToggle + AssignDialog (former `#record-extras`), Assign To User Group (former `#frappe-assign-user-group`);
 *  - `#frappe-form-sidebar` — the Desk form sidebar: FormSidebar / FrappeFormSidebar and its Share, likes and comments
 *    (former `#p36b-social`; dedup inventory "Showcase: record edit / assign / sidebar demos").
 */
import * as React from "react";
import { Section } from "../doc/Doc";
import { l } from "../i18n";
import { ListFeaturesPage, ListStatesPage, ListViewPage } from "./data";
import { FrappeAssignPage } from "./frappe";
import { RecordExtrasPage } from "./p35-core";
import { UserGroupAssignPage } from "./p36c-usergroup";
import { FormSidebarPage } from "./p36b-sidebar";
import { P36bSocialPage } from "./p36b-social";

function Part({ id, title, children }: { id: string; title: { en: string; ar: string }; children: React.ReactNode }) {
  return <div id={id} className="scroll-mt-32 space-y-6 lg:scroll-mt-24" data-merged-part={id}><Section title={title}><div id={`${id}-content`} data-compat-root="">{children}</div></Section></div>;
}

export function CoreListViewDocPage() {
  return (
    <div className="space-y-10">
      <ListViewPage />
      <Part id="list-features" title={l("Opt-in features", "الميزات الاختيارية")}><ListFeaturesPage /></Part>
      <Part id="list-states" title={l("Loading, empty and error", "التحميل والفراغ والخطأ")}><ListStatesPage /></Part>
    </div>
  );
}

export function AssignmentDocPage() {
  return (
    <div className="space-y-10">
      <FrappeAssignPage />
      <Part id="record-extras" title={l("LikeToggle and AssignDialog (no Frappe)", "LikeToggle و AssignDialog (بلا فرابيه)")}><RecordExtrasPage /></Part>
      <Part id="frappe-assign-user-group" title={l("Assign To User Group (SIMULATED)", "الإسناد إلى مجموعة مستخدمين (محاكاة)")}><UserGroupAssignPage /></Part>
    </div>
  );
}

export function FormSidebarDocPage() {
  return (
    <div className="space-y-10">
      <FormSidebarPage />
      <Part id="p36b-social" title={l("Share, likes & comments (SIMULATED)", "المشاركة والإعجاب والتعليقات (محاكاة)")}><P36bSocialPage /></Part>
    </div>
  );
}
