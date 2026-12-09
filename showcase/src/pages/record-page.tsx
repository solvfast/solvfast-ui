/**
 * Record building blocks (`#record-parts`): RecordPage, RecordHeaderCard, RecordRail, RecordTabs, the edit session and
 * LifecycleActions composed by hand for another domain, with no app CSS. record.5: the former `#record-page-crm` deal
 * example (quick actions, info tiles, interactions, articles, surface glass / plain) is the Record Page's Generic binding
 * (`#ref-record`). Data is illustrative.
 */
import * as React from "react";
import {
  Building2, Calendar, ClipboardList, GitBranch, Paperclip, PhoneCall, StickyNote, Wrench, Zap,
} from "lucide-react";
import {
  Button, LifecycleRail, RecordHeaderCard, RecordHeaderIcon, RecordPage, RecordRail,
  RecordRailSection, StatusBadge, TabsContent, RecordTabs,
  RecordEditSession, RecordEditableCard, RecordSaveButton, RecordNotSavedPill, RecordInfoRow, Input,
  LifecycleActions, ListView, RecordField, RecordFieldGrid, RecordSectionCard, lifecycleNext, lifecyclePath, lifecycleTone, lifecycleTransitionsFrom, useRecordEditSession,
  type ColumnDef, type LifecycleDefinition,
} from "@ui";
import { Example, Section } from "../doc/Doc";
import { l, useTr } from "../i18n";

/** record.5: the record building blocks on their own (`#record-parts`, Component Library). The deal example above is the
 *  Record Page's Generic binding now (`#ref-record`; the former `#record-page-crm` opens it); this composition — a
 *  closed request — is what is left that only the parts show: LifecycleActions at a closed stage (renders nothing),
 *  RecordTabs overflow="scroll", RecordEditableCard + RecordFieldGrid + RecordField required, RecordSectionCard and an
 *  embedded ListView. */
export function RecordPartsPage() {
  const tr = useTr();
  const L = (en: string, ar: string) => tr({ en, ar });
  return (
    <Section title={l("Record building blocks", "لبنات صفحة السجل")}
      description={l("For a screen that is not a record page: the parts RecordPage is made of, composed by hand for another domain. For a record page use Build an Application › Record Page (RecordPage, FrappeRecordPage or SayrRecordPage).", "لشاشة ليست صفحة سجل: الأجزاء التي تتكوّن منها RecordPage مركّبة يدوياً لمجال آخر. لصفحة سجل استخدم بناء تطبيق › صفحة السجل.")}>
      <Example title={l("A closed request, from the parts", "طلب مغلق من الأجزاء")}>
        <div data-demo="record-page-parts"><RequestRecord L={L} /></div>
      </Example>
    </Section>
  );
}

/** Kept from the removed dental example (0.11.0 final): lifecycle helpers, LifecycleActions at a closed stage (renders
 *  nothing), RecordTabs overflow="scroll", RecordEditableCard + RecordFieldGrid + RecordField required, RecordSectionCard
 *  and an embedded ListView — package components only, neutral data. */
type Tr = (en: string, ar: string) => string;
interface Visit { id: string; date: string; work: string }
function RequestRecord({ L }: { L: Tr }) {
  const def = React.useMemo<LifecycleDefinition>(() => ({
    states: [
      { id: "new", label: L("New", "جديد"), phase: "open" },
      { id: "scheduled", label: L("Scheduled", "مجدول"), phase: "open" },
      { id: "done", label: L("Done", "منجز"), phase: "closed", color: "#16a34a" },
    ],
    transitions: [
      { id: "t1", from: "new", to: "scheduled", label: L("Schedule", "جدولة") },
      { id: "t2", from: "scheduled", to: "done", label: L("Complete", "إكمال") },
      { id: "t3", from: "scheduled", to: "new", label: L("Missed visit", "فاتت الزيارة"), trigger: "automatic" },
    ],
  }), [L]);
  const [state, setState] = React.useState("done");
  const [tab, setTab] = React.useState("details");
  const [contact, setContact] = React.useState("+966 55 000 0000");
  const [draft, setDraft] = React.useState(contact);
  const current = def.states.find((s) => s.id === state);
  const path = lifecyclePath(def, state);
  const visits: Visit[] = [{ id: "V-2", date: "2026-11-19", work: L("Replace filter", "تبديل الفلتر") }, { id: "V-1", date: "2026-11-05", work: L("Inspection", "فحص") }];
  const columns: ColumnDef<Visit>[] = [
    { key: "date", label: { en: "Date", ar: "التاريخ" }, type: "date" },
    { key: "work", label: { en: "Work", ar: "العمل" }, type: "text" },
  ];
  return (
    <RecordEditSession pageSave commit={(m) => { if (typeof m.contact === "string") setContact(m.contact); return true; }}>
      <RequestActionsGate>{(dirty) => (
      <RecordPage
        back={{ label: L("Back to Requests", "العودة للطلبات"), onClick: () => {} }}
        actions={<>
          <RecordSaveButton />
          <Button size="sm" variant="outline" data-reopen onClick={() => setState("new")}>{L("Reopen (demo)", "إعادة فتح (عرض)")}</Button>
          <LifecycleActions actions={lifecycleTransitionsFrom(def, state).map((t) => ({ id: t.id, label: t.label ?? t.id }))}
            onAction={(id) => { const t = def.transitions.find((x) => x.id === id); if (t) setState(t.to); }}
            blockedReason={dirty ? L("Save your changes first", "احفظ تغييراتك أولاً") : undefined} blockedIcon={Zap}
            labels={{ actions: L("Actions", "الإجراءات"), none: L("No actions from this stage", "لا توجد إجراءات من هذه المرحلة") }} />
        </>}
        header={<RecordHeaderCard variant="page" avatar={<RecordHeaderIcon icon={Wrench} />} title={L("AC maintenance", "صيانة المكيّف")} name="REQ-0042"
          statusNode={<StatusBadge label={current?.label ?? state} tone={lifecycleTone(current)} />} titleExtra={<RecordNotSavedPill />} />}
        aside={<RecordRail sections={[{ id: "progress", label: L("Progress", "التقدّم"), pinned: true, render: () => (
          <RecordRailSection title={L("Progress", "التقدّم")} icon={GitBranch} spec={{ kind: "process" }}>
            <LifecycleRail path={path.map((s) => ({ id: s.id, label: s.label, meta: s.id === state ? L("You · now", "أنت · الآن") : undefined }))}
              next={lifecycleNext(def, state, path.map((s) => s.id))} ended={lifecycleNext(def, state).length === 0}
              labels={{ back: L("back", "رجوع"), end: L("Request closed", "أُغلق الطلب"), current: L("Current", "الحالية"), next: L("Next", "التالي") }} />
          </RecordRailSection>) }]} />}>
        <RecordTabs value={tab} onValueChange={setTab} overflow="scroll" ariaLabel={L("Request sections", "أقسام الطلب")} tabs={[
          { value: "details", label: L("Details", "التفاصيل"), icon: ClipboardList },
          { value: "visits", label: L("Visits", "الزيارات"), icon: Calendar },
          { value: "parts", label: L("Parts", "القطع"), icon: Wrench },
          { value: "notes", label: L("Notes", "الملاحظات"), icon: StickyNote },
          { value: "files", label: L("Files", "الملفات"), icon: Paperclip },
        ]}>
          <TabsContent value="details" className="mt-4 space-y-4">
            <RecordEditableCard cardId="contact" label={L("Contact", "التواصل")} icon={<PhoneCall className="h-4 w-4 text-primary" />} onSave={() => {}} onCancel={() => setDraft(contact)}
              getPatch={() => (draft.trim() ? { contact: draft } : false)}
              renderEdit={({ markDirty }) => (
                <RecordFieldGrid>
                  <RecordField label={L("Mobile", "الجوال")} htmlFor="req-contact" required>
                    <Input id="req-contact" dir="ltr" value={draft} onChange={(e) => { setDraft(e.target.value); markDirty(); }} />
                  </RecordField>
                </RecordFieldGrid>
              )}>
              <RecordInfoRow icon={PhoneCall} label={L("Mobile", "الجوال")} value={contact} dir="ltr" />
            </RecordEditableCard>
            <RecordSectionCard cardId="site" label={L("Site", "الموقع")} icon={<Building2 className="h-4 w-4 text-primary" />} bodyClassName="space-y-1">
              <p className="text-sm">{L("Building 4, floor 2", "المبنى 4، الطابق 2")}</p>
            </RecordSectionCard>
          </TabsContent>
          <TabsContent value="visits" className="mt-4"><ListView<Visit> rows={visits} columns={columns} rowKey={(r) => r.id} pageSize={10} /></TabsContent>
          {(["parts", "notes", "files"] as const).map((v) => <TabsContent key={v} value={v} className="mt-4"><RecordSectionCard label={v}><p className="text-sm text-muted-foreground">—</p></RecordSectionCard></TabsContent>)}
        </RecordTabs>
      </RecordPage>
      )}</RequestActionsGate>
    </RecordEditSession>
  );
}

/** Reads the surrounding RecordEditSession so the lifecycle actions are blocked while edits are unsaved (blockedReason). */
function RequestActionsGate({ children }: { children: (dirty: boolean) => React.ReactNode }) {
  const session = useRecordEditSession();
  return <>{children(!!session?.dirty)}</>;
}
