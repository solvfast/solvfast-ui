/**
 * Record page parts (generic binding) — RecordPage + RecordHeaderCard variant="page" + quick actions + RecordRail, with no
 * app CSS: what another app gets from the package. The canonical page is `#ref-record` (Binding: Generic / Frappe / Sayr). Surface: "glass" (the default, the CRM record page's look) or "plain" (the
 * components' own surfaces) — switch above the demo, or `?surface=plain` in the URL. Data is illustrative.
 */
import * as React from "react";
import {
  Building2, Calendar, CalendarPlus, CheckSquare, ClipboardList, GitBranch, Handshake, Mail, Paperclip, Percent, PhoneCall, ShieldCheck, StickyNote, TrendingUp, User, Wrench, Zap,
} from "lucide-react";
import {
  Button, LifecycleRail, RecordHeaderCard, RecordHeaderIcon, RecordPage, RecordQuickAction, RecordQuickActionMenu, RecordRail, RecordRailArticles,
  RecordRailAssignment, RecordRailFooter, RecordRailLinkedRecord, RecordRailSection, RecordRailTasks, StatusBadge, TabsContent, RecordTabs,
  RecordEditSession, RecordEditableCard, RecordSaveButton, RecordNotSavedPill, RecordInfoTile, RecordInfoRow, RecordScoreRing, RecordInteractions, Input, Label,
  LifecycleActions, ListView, RecordField, RecordFieldGrid, RecordSectionCard, lifecycleNext, lifecyclePath, lifecycleTone, lifecycleTransitionsFrom, useRecordEditSession,
  type ColumnDef, type LifecycleDefinition,
} from "@ui";
import { Example, Section } from "../doc/Doc";
import { l, useTr } from "../i18n";

export function RecordPageDemoPage() {
  const tr = useTr();
  const [tab, setTab] = React.useState("about");
  const [value, setValue] = React.useState(12500000);
  const [draft, setDraft] = React.useState(String(value));
  const L = (en: string, ar: string) => tr({ en, ar });
  const [surface, setSurface] = React.useState<"glass" | "plain">(() =>
    (typeof window !== "undefined" && new URLSearchParams(window.location.search).get("surface") === "plain" ? "plain" : "glass"));
  return (
    <Section title={l("Record page parts (generic)", "أجزاء صفحة السجل (عامة)")}
      description={l("The generic binding's parts on their own. The canonical record page — the same frame in the Generic, Frappe and Sayr bindings — is Build an Application › Record Page (#ref-record).", "أجزاء الربط العام منفردة. صفحة السجل المعتمدة — الإطار نفسه في الارتباطات العامة وفرابيه وصاير — هي بناء تطبيق › صفحة السجل (‎#ref-record‎).")}>
      <Example title={l("A deal on the record frame", "صفقة على إطار السجل")}>
        <div className="mb-3 flex items-center gap-2" data-demo-surface-switch>
          {(["glass", "plain"] as const).map((v) => (
            <Button key={v} size="sm" variant={surface === v ? "default" : "outline"} aria-pressed={surface === v} onClick={() => setSurface(v)}>
              {v === "glass" ? L("Glass (default)", "زجاجي (الافتراضي)") : L("Plain", "عادي")}
            </Button>
          ))}
        </div>
        <div data-demo="record-page" data-demo-surface={surface}>
          <RecordEditSession pageSave commit={(m) => { setValue(Number(m.value)); return true; }}>
          <RecordPage
            surface={surface}
            back={{ label: L("Back to Deals", "العودة للصفقات"), onClick: () => {} }}
            actions={<><RecordSaveButton /><Button size="sm">{L("Actions", "الإجراءات")}</Button></>}
            header={
              <RecordHeaderCard variant="page" avatar={<RecordHeaderIcon icon={Handshake} />} title={L("Annual Corporate Travel Contract", "عقد السفر المؤسسي السنوي")}
                name="1" statusNode={<StatusBadge label={L("Negotiation", "تفاوض")} tone="info" />} titleExtra={<RecordNotSavedPill />}
                facts={[{ icon: Building2, text: "Al-Faisaliah Group", onClick: () => {} }, { icon: User, text: "Sara Al-Otaibi" }, { icon: Calendar, text: "2026-11-15" }]}
                value={`${value.toLocaleString()} USD`}
                actions={<>
                  <RecordQuickAction icon={PhoneCall} label={L("Log Call", "تسجيل مكالمة")} onClick={() => {}} />
                  <RecordQuickActionMenu variant="split" icon={CalendarPlus} label={L("Meeting", "اجتماع")} items={[
                    { label: L("Schedule meeting", "جدولة اجتماع"), icon: CalendarPlus, iconClassName: "text-brand-violet", onSelect: () => {} },
                    { label: L("Log meeting", "تسجيل اجتماع"), icon: ClipboardList, onSelect: () => {} },
                  ]} />
                  <RecordQuickAction icon={StickyNote} label={L("Note", "ملاحظة")} onClick={() => {}} />
                  <RecordQuickActionMenu variant="more" label={L("More", "المزيد")} items={[{ label: L("Attachment", "رفع ملف"), icon: Paperclip, onSelect: () => {} }]} />
                </>} />
            }
            aside={
              <RecordRail className="lg:col-span-1 lg:sticky lg:top-4 lg:self-start space-y-4"
                sections={[
                  { id: "workflow", label: L("Lifecycle", "دورة الحياة"), pinned: true, render: () => (
                    <RecordRailSection title={L("Lifecycle", "دورة الحياة")} icon={GitBranch} spec={{ kind: "process" }}>
                      <LifecycleRail path={[{ id: "q", label: L("Qualification", "تأهيل"), meta: "Sara · Apr 15" }, { id: "n", label: L("Negotiation", "تفاوض"), meta: "Sara · Apr 17" }]}
                        next={[{ id: "a", label: L("Awaiting Client", "بانتظار العميل") }]} onViewAll={() => {}} />
                    </RecordRailSection>
                  ) },
                  { id: "assignment", label: L("Assignment", "التعيين"), render: () => (
                    <RecordRailSection title={L("Assignment", "التعيين")} icon={ShieldCheck} spec={{ kind: "single" }}>
                      <RecordRailAssignment team={{ label: L("Team", "الفريق"), value: "Reservations" }}><p className="text-xs">Sara Al-Otaibi</p></RecordRailAssignment>
                    </RecordRailSection>
                  ) },
                  { id: "organization", label: L("Organization", "المؤسسة"), render: () => (
                    <RecordRailLinkedRecord title={L("Organization", "المؤسسة")} icon={Building2} emptyLabel="—" onChange={() => {}} onClear={() => {}}
                      record={{ name: "Al-Faisaliah Group", subline: "Corporate / Diversified", iconTint: "bg-brand-violet/10 text-brand-violet", onClick: () => {} }} />
                  ) },
                  { id: "tasks", label: L("Tasks", "المهام"), render: () => (
                    <RecordRailTasks title={L("Tasks", "المهام")} emptyLabel="—" openLabel={L("Open in My Work", "فتح في مهامي")}
                      tasks={[{ id: "t1", title: "Prep talking points", subline: "Assignee: Layla", status: "To Do", onOpen: () => {} }]} />
                  ) },
                ]}
                footer={<RecordRailFooter lines={[{ label: L("Created by", "أنشئ بواسطة"), who: "Sara Al-Otaibi", when: "212d" }]} />}
                after={<RecordRailArticles articles={[{ id: "a1", title: "When will my refund reach my card", meta: "FAQ · from Senaiy-Pedia" }]} onOpen={() => {}} />} />
            }>
            <RecordTabs value={tab} onValueChange={setTab} tabs={[{ value: "about", label: L("About", "النبذة"), icon: Handshake }, { value: "history", label: L("History", "السجل"), icon: CheckSquare }]}>
              <TabsContent value="about" className="mt-4 space-y-4">
                <RecordEditableCard cardId="profile" label={L("Deal Profile", "ملف الصفقة")}
                  icon={<span className="h-7 w-7 rounded-md bg-brand-violet/10 flex items-center justify-center"><Handshake className="h-4 w-4 text-brand-violet" /></span>}
                  onSave={() => {}} onCancel={() => setDraft(String(value))} getPatch={() => (Number(draft) > 0 ? { value: draft } : false)}
                  renderEdit={({ markDirty }) => (
                    <div className="space-y-1.5"><Label htmlFor="demo-value" className="text-xs">{L("Value (USD)", "القيمة (USD)")}</Label>
                      <Input id="demo-value" value={draft} onChange={(e) => { setDraft(e.target.value); markDirty(); }} /></div>
                  )}>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-3">
                    <RecordInfoTile label={L("Assignee", "المُكلَّف")} icon={ShieldCheck}><p className="text-sm font-medium">Sara Al-Otaibi</p></RecordInfoTile>
                    <RecordInfoTile label={L("Probability", "الاحتمالية")} icon={Percent}><RecordScoreRing value={75} color="hsl(var(--primary))" size={64} /></RecordInfoTile>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6">
                    <RecordInfoRow icon={TrendingUp} label={L("Expected Value", "القيمة المتوقعة")} value={`${value.toLocaleString()} USD`} dir="ltr" tone="bg-success/15 text-success" />
                    <RecordInfoRow icon={Calendar} label={L("Expected Close", "الإغلاق المتوقع")} value="2026-11-15" tone="bg-info/15 text-info" />
                  </div>
                </RecordEditableCard>
                <RecordInteractions inbound={[{ id: "i1", title: "Call from Abdullah", when: "Apr 24, 10:00 AM", channel: "Phone", preview: "Asked for the revised proposal", icon: PhoneCall, iconClassName: "bg-info/10 text-info" }]}
                  outbound={[{ id: "o1", title: "Proposal v2 sent", when: "Apr 24, 11:30 AM", channel: "Email", preview: "Revised rates attached", icon: Mail, iconClassName: "bg-primary/10 text-primary" }]} />
              </TabsContent>
              <TabsContent value="history" className="mt-4 space-y-4"><div className="rounded-xl border border-border bg-card p-5 text-sm">{L("History", "السجل")}</div></TabsContent>
            </RecordTabs>
          </RecordPage>
          </RecordEditSession>
        </div>
      </Example>
      <Example title={l("The same parts for another domain: a closed request", "الأجزاء نفسها لمجال آخر: طلب مغلق")}>
        <div data-demo="record-page-parts"><RequestRecord L={L} /></div>
      </Example>
    </Section>
  );
}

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
