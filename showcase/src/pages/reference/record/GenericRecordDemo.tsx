/**
 * Record Page (`#ref-record`), "Generic" binding: the canonical frame on data that is not a Frappe document — RecordPage +
 * RecordHeaderCard variant="page" + RecordTabs + RecordRail (composeRecordSections, Customize) + RecordEditSession, with a
 * LifecycleActions menu over a generic LifecycleDefinition. There is no backend: the data is illustrative, loaded through
 * the canonical kit's `simulateFetch` (Loading never answers, Error rejects, Empty has nothing attached), and the rights
 * are what a host passes (from the page's profile; unknown rights → nothing that changes the record).
 */
import * as React from "react";
import { Building2, Calendar, CalendarPlus, ClipboardList, GitBranch, Handshake, Info, Lock, Mail, Paperclip, Percent, PhoneCall, RefreshCw, ShieldCheck, StickyNote, TrendingUp, User } from "lucide-react";
import {
  Alert, AlertDescription, AlertTitle, Button, Input, LifecycleActions, LifecycleRail, RecordEditSession, RecordEditableCard, RecordField, RecordFieldGrid,
  RecordHeaderCard, RecordHeaderIcon, RecordInfoRow, RecordInfoTile, RecordInteractions, RecordMenu, RecordNotSavedPill, RecordPage, RecordQuickAction, RecordQuickActionMenu, RecordRail, RecordRailArticles, RecordRailAssignment, RecordScoreRing,
  RecordRailFooter, RecordRailLinkedRecord, RecordRailSection, RecordRailTasks, RecordSaveButton, RecordSectionCard, RecordTabs, Skeleton, StatusBadge,
  TabsContent, composeRecordSections, useIsPhone, lifecycleNext, lifecyclePath, lifecycleTone, lifecycleTransitionsFrom, useRecordEditSession,
  type LifecycleDefinition, type RecordRailSectionDef,
} from "@ui";
import { l, useTr, type L } from "../../../i18n";
import { simulateFetch, type DataState } from "../../../demos/canonical";
import type { EditMode } from "./FrappeRecordDemo";

export type GenericStage = "qualification" | "negotiation" | "won";
export const GENERIC_STAGES: GenericStage[] = ["qualification", "negotiation", "won"];
export type GenericSectionId = "assignment" | "organization" | "tasks";
export const GENERIC_SECTIONS: GenericSectionId[] = ["assignment", "organization", "tasks"];
export const GENERIC_RAIL_KEY = "sfui-showcase-generic-rail";

/** What a host knows about the user's rights on this record (generic data: the host decides; unknown → read only). */
export interface GenericRights { known: boolean; write: boolean; transitions: boolean | "limited";
  /** record.5: the host was told the user may not open this record (Rights: Denied). */
  denied?: boolean }

export interface GenericRecordOptions {
  record: "new" | "saved";
  stage: GenericStage;
  /** The rail sections the page offers (Lifecycle is pinned). */
  sections: GenericSectionId[];
  /** RecordRail "Customize sections". */
  customize: boolean;
  editMode: EditMode;
  /** record.5: a LifecycleDefinition is passed (default true); false = a record without a lifecycle (no Lifecycle card,
   *  no lifecycle Actions; the status badge is the host's own). */
  lifecycle?: boolean;
  /** record.5 (from the former `#record-page-crm`): RecordPage `surface`. */
  surface?: "glass" | "plain";
}

interface Deal { title: string; org?: string; contact?: string; value: number; close: string; tasks: { id: string; title: string; who: string }[] }
const DEAL: Deal = { title: "Annual Corporate Travel Contract", org: "Al-Faisaliah Group", contact: "Sara Al-Otaibi", value: 12_500_000, close: "2026-11-15",
  tasks: [{ id: "t1", title: "Prep talking points", who: "Layla" }, { id: "t2", title: "Send the revised proposal", who: "Sara" }] };
const EMPTY_DEAL: Deal = { title: "Annual Corporate Travel Contract", value: 0, close: "2026-11-15", tasks: [] };

const STAGE_LABEL: Record<GenericStage, L> = {
  qualification: l("Qualification", "تأهيل"), negotiation: l("Negotiation", "تفاوض"), won: l("Won", "ربح"),
};

function useDef(tr: (x: L) => string): LifecycleDefinition {
  return React.useMemo(() => ({
    states: [
      { id: "qualification", label: tr(STAGE_LABEL.qualification), phase: "open" },
      { id: "negotiation", label: tr(STAGE_LABEL.negotiation), phase: "open" },
      { id: "won", label: tr(STAGE_LABEL.won), phase: "closed", color: "#16a34a" },
    ],
    transitions: [
      { id: "negotiate", from: "qualification", to: "negotiation", label: tr(l("Start negotiation", "بدء التفاوض")) },
      { id: "win", from: "negotiation", to: "won", label: tr(l("Mark as won", "تعليم كرابحة")) },
      { id: "requalify", from: "negotiation", to: "qualification", label: tr(l("Back to qualification", "العودة للتأهيل")) },
    ],
  }), [tr]);
}

/** The lifecycle action names a profile gets in a stage (the permission harness's `present` list). */
export function genericPresent(rights: GenericRights, stage: GenericStage, record: "new" | "saved", lifecycle = true): string[] {
  if (!rights.known || rights.denied || !lifecycle || record === "new" || !rights.transitions) return [];
  if (stage === "qualification") return ["Start negotiation", "بدء التفاوض"];
  if (stage === "negotiation") return rights.transitions === "limited" ? ["Back to qualification", "العودة للتأهيل"] : ["Mark as won", "تعليم كرابحة", "Back to qualification", "العودة للتأهيل"];
  return [];
}

/** Blocks the lifecycle actions while the page has unsaved edits (LifecycleActions blockedReason). */
function Dirty({ children }: { children: (dirty: boolean) => React.ReactNode }) {
  const s = useRecordEditSession();
  return <>{children(!!s?.dirty)}</>;
}

export function GenericRecordDemo({ state, rights, options, push }: { state: DataState; rights: GenericRights; options: GenericRecordOptions; push: (line: string) => void }) {
  const tr = useTr();
  const L = (en: string, ar: string) => tr({ en, ar });
  const def = useDef(tr);
  const phone = useIsPhone();
  const [deal, setDeal] = React.useState<Deal | null>(null);
  const [failed, setFailed] = React.useState<string>("");
  const [attempt, setAttempt] = React.useState(0);
  const [stage, setStage] = React.useState<GenericStage>(options.stage);
  const [tab, setTab] = React.useState("about");
  const [draft, setDraft] = React.useState("");
  React.useEffect(() => setStage(options.stage), [options.stage]);
  React.useEffect(() => {
    let live = true;
    setDeal(null); setFailed("");
    simulateFetch(state, () => DEAL, { empty: EMPTY_DEAL }).then((d) => { if (live) { setDeal(d); setDraft(String(d.value)); } }, (e: Error) => { if (live) setFailed(e.message); });
    return () => { live = false; };
  }, [state, attempt]);

  const isNew = options.record === "new";
  const write = rights.known && rights.write;
  const back = { label: L("Back to Deals", "العودة للصفقات"), onClick: () => push("onBack → the deals list") };
  const wrap = (node: React.ReactNode) => <div data-testid="ref-record-generic" data-record-variant="generic" data-stage={stage} data-lifecycle={options.lifecycle === false ? "off" : "on"} data-surface={options.surface ?? "glass"}>{node}</div>;

  const lifecycleOn = options.lifecycle !== false;
  if (rights.denied) {
    return wrap(
      <RecordPage back={back} surface={options.surface} header={<RecordHeaderCard variant="page" avatar={<RecordHeaderIcon icon={Handshake} />} title={L("Deal", "صفقة")} />}>
        <Alert data-kind="denied" data-testid="record-denied">
          <Lock className="size-4" aria-hidden />
          <AlertTitle>{L("You do not have access to this deal", "ليست لديك صلاحية على هذه الصفقة")}</AlertTitle>
          <AlertDescription>{L("The host's permission source said no: nothing of the record is loaded or shown.", "قال مصدر صلاحيات المضيف لا: لا يُحمَّل شيء من السجل ولا يُعرض.")}</AlertDescription>
        </Alert>
      </RecordPage>,
    );
  }
  if (failed) {
    return wrap(
      <RecordPage back={back} header={<RecordHeaderCard variant="page" avatar={<RecordHeaderIcon icon={Handshake} />} title={L("Deal", "صفقة")} />}>
        <Alert variant="destructive" data-kind="server">
          <AlertTitle>{L("The deal could not be loaded", "تعذّر تحميل الصفقة")}</AlertTitle>
          <AlertDescription className="space-y-2">
            <p>{failed}</p>
            <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setAttempt((n) => n + 1)}><RefreshCw className="size-4" aria-hidden />{L("Try again", "حاول مجدداً")}</Button>
          </AlertDescription>
        </Alert>
      </RecordPage>,
    );
  }
  if (!deal) {
    return wrap(
      <RecordPage back={back} header={<div className="space-y-2 rounded-2xl border border-border p-4" data-generic-loading=""><Skeleton className="h-6 w-2/3" /><Skeleton className="h-4 w-1/3" /></div>}
        aside={<div className="space-y-3"><Skeleton className="h-28 w-full" /><Skeleton className="h-20 w-full" /></div>}>
        <Skeleton className="h-64 w-full" />
      </RecordPage>,
    );
  }

  const current = def.states.find((s) => s.id === stage);
  const path = lifecyclePath(def, stage);
  const transitions = !lifecycleOn || !rights.known || isNew || !rights.transitions ? [] : lifecycleTransitionsFrom(def, stage)
    .filter((t) => rights.transitions === true || t.id === "requalify" || t.id === "negotiate");
  const ended = lifecycleNext(def, stage).length === 0;
  const empty = (label: L) => <p className="text-xs text-muted-foreground">{tr(label)}</p>;

  const base: RecordRailSectionDef[] = [
    { id: "lifecycle", label: L("Lifecycle", "دورة الحياة"), pinned: true, render: () => (
      <RecordRailSection cardId="lifecycle" title={L("Lifecycle", "دورة الحياة")} icon={GitBranch} spec={{ kind: "process" }}>
        <LifecycleRail path={path.map((s) => ({ id: s.id, label: s.label, meta: s.id === stage ? L("Sara · now", "سارة · الآن") : undefined }))}
          next={isNew ? [] : lifecycleNext(def, stage, path.map((s) => s.id))} ended={!isNew && ended}
          labels={{ back: L("back", "رجوع"), end: L("Deal closed", "أُغلقت الصفقة"), current: L("Current", "الحالية"), next: L("Next", "التالي") }} />
      </RecordRailSection>) },
    { id: "assignment", label: L("Assignment", "التعيين"), render: () => (
      <RecordRailSection cardId="assignment" title={L("Assignment", "التعيين")} icon={ShieldCheck} spec={write ? { kind: "single", onChange: () => push("assignment → change") } : { kind: "process" }}>
        <RecordRailAssignment team={{ label: L("Team", "الفريق"), value: "Reservations" }}>{deal.contact ? <p className="text-xs">{deal.contact}</p> : empty(l("Not assigned", "غير مُسنَدة"))}</RecordRailAssignment>
      </RecordRailSection>) },
    { id: "organization", label: L("Organization", "المؤسسة"), render: () => (
      <div data-rail-card="organization">
        <RecordRailLinkedRecord title={L("Organization", "المؤسسة")} icon={Building2} emptyLabel={L("No organization", "لا مؤسسة")}
          onChange={write ? () => push("organization → change") : undefined} onClear={write ? () => push("organization → clear") : undefined}
          record={deal.org ? { name: deal.org, subline: "Corporate / Diversified", iconTint: "bg-brand-violet/10 text-brand-violet", onClick: () => push("open organization") } : undefined} />
      </div>) },
    { id: "tasks", label: L("Tasks", "المهام"), render: () => (
      <div data-rail-card="tasks">
        <RecordRailTasks title={L("Tasks", "المهام")} emptyLabel={L("No tasks", "لا توجد مهام")} openLabel={L("Open in My Work", "فتح في مهامي")}
          tasks={deal.tasks.map((t) => ({ id: t.id, title: t.title, subline: `${L("Assignee", "المُكلَّف")}: ${t.who}`, status: "To Do", onOpen: () => push(`open task ${t.id}`) }))} />
      </div>) },
  ];
  const sections = composeRecordSections(lifecycleOn ? base : base.filter((x) => x.id !== "lifecycle"), { exclude: GENERIC_SECTIONS.filter((id) => !options.sections.includes(id)) });

  const editCard = (
    write ? (
      <RecordEditableCard cardId="profile" label={L("Deal Profile", "ملف الصفقة")} icon={<Handshake className="size-4 text-brand-violet" />}
        onSave={() => {}} onCancel={() => setDraft(String(deal.value))} getPatch={() => (Number(draft) >= 0 ? { value: draft } : false)}
        renderEdit={({ markDirty }) => (
          <RecordFieldGrid>
            <RecordField label={L("Value (USD)", "القيمة (USD)")} htmlFor="generic-value" required>
              <Input id="generic-value" dir="ltr" value={draft} onChange={(e) => { setDraft(e.target.value); markDirty(); }} />
            </RecordField>
          </RecordFieldGrid>
        )}>
        <RecordInfoRow icon={TrendingUp} label={L("Expected Value", "القيمة المتوقعة")} value={`${deal.value.toLocaleString()} USD`} dir="ltr" tone="bg-success/15 text-success" />
        <RecordInfoRow icon={Calendar} label={L("Expected Close", "الإغلاق المتوقع")} value={deal.close} tone="bg-info/15 text-info" />
      </RecordEditableCard>
    ) : (
      <RecordSectionCard cardId="profile" label={L("Deal Profile", "ملف الصفقة")} icon={<Handshake className="size-4 text-brand-violet" />}>
        <RecordInfoRow icon={TrendingUp} label={L("Expected Value", "القيمة المتوقعة")} value={`${deal.value.toLocaleString()} USD`} dir="ltr" tone="bg-success/15 text-success" />
        <RecordInfoRow icon={Calendar} label={L("Expected Close", "الإغلاق المتوقع")} value={deal.close} tone="bg-info/15 text-info" />
      </RecordSectionCard>
    )
  );

  return wrap(
    <RecordEditSession pageSave closed={!write} commit={(m) => { const v = Number(m.value); if (Number.isFinite(v)) setDeal((d) => (d ? { ...d, value: v } : d)); push(`commit ${JSON.stringify(m)}`); return true; }}>
      <Dirty>{(dirty) => (
        <RecordPage
          back={back}
          surface={options.surface}
          // phones: one row — Back · Details · Actions · ⋯ while clean, Back · Details · Save · ⋯ with unsaved edits (the
          // Actions cannot run then), as FrappeRecordPage does; desktop keeps Save (disabled until a change) and Actions
          actions={<>
            {write && (!phone || dirty) ? <RecordSaveButton /> : null}
            {transitions.length > 0 && !(phone && dirty) && (
              <LifecycleActions actions={transitions.map((t) => ({ id: t.id, label: t.label ?? t.id }))}
                onAction={(id) => { const t = def.transitions.find((x) => x.id === id); if (t) { setStage(t.to as GenericStage); push(`transition ${id} → ${t.to}`); } }}
                blockedReason={dirty ? L("Save your changes first", "احفظ تغييراتك أولاً") : undefined}
                labels={{ actions: L("Actions", "الإجراءات"), none: L("No actions from this stage", "لا توجد إجراءات من هذه المرحلة") }} />
            )}
            {write && !isNew ? (
              <RecordMenu items={[
                { id: "duplicate", label: L("Duplicate", "تكرار"), onSelect: () => push("menu → duplicate") },
                { id: "delete", label: L("Delete", "حذف"), destructive: true, confirm: true, onSelect: () => push("menu → delete") },
              ]} labels={{ menu: L("Menu", "القائمة") }} />
            ) : null}
          </>}
          header={
            <RecordHeaderCard variant="page" avatar={<RecordHeaderIcon icon={Handshake} />} title={isNew ? L("New deal", "صفقة جديدة") : L("Annual Corporate Travel Contract", "عقد السفر المؤسسي السنوي")}
              name={isNew ? undefined : "DEAL-0001"} statusNode={lifecycleOn ? <StatusBadge label={current?.label ?? stage} tone={lifecycleTone(current)} /> : <StatusBadge label={L("Open", "مفتوحة")} tone="info" />} titleExtra={<RecordNotSavedPill />}
              facts={isNew ? [] : [...(deal.org ? [{ icon: Building2, text: deal.org }] : []), ...(deal.contact ? [{ icon: User, text: deal.contact }] : []), { icon: Calendar, text: deal.close }]}
              value={isNew ? undefined : `${deal.value.toLocaleString()} USD`}
              actions={write && !isNew ? <>
                <RecordQuickAction icon={PhoneCall} label={L("Log Call", "تسجيل مكالمة")} onClick={() => push("quick → log call")} />
                <RecordQuickActionMenu variant="split" icon={CalendarPlus} label={L("Meeting", "اجتماع")} items={[
                  { label: L("Schedule meeting", "جدولة اجتماع"), icon: CalendarPlus, iconClassName: "text-brand-violet", onSelect: () => push("quick → schedule meeting") },
                  { label: L("Log meeting", "تسجيل اجتماع"), icon: ClipboardList, onSelect: () => push("quick → log meeting") },
                ]} />
                <RecordQuickAction icon={StickyNote} label={L("Note", "ملاحظة")} onClick={() => push("quick → note")} />
                <RecordQuickActionMenu variant="more" label={L("More", "المزيد")} items={[{ label: L("Attachment", "رفع ملف"), icon: Paperclip, onSelect: () => push("quick → attachment") }]} />
              </> : undefined} />
          }
          aside={
            <RecordRail className="space-y-4" sections={sections} customize={options.customize} storageKey={GENERIC_RAIL_KEY}
              footer={isNew ? undefined : <RecordRailFooter lines={[{ label: L("Created by", "أنشئ بواسطة"), who: "Sara Al-Otaibi", when: "212d" }]} />}
              after={isNew || state === "empty" ? undefined : <RecordRailArticles articles={[{ id: "a1", title: "When will my refund reach my card", meta: "FAQ · from Senaiy-Pedia" }]} onOpen={() => push("open article a1")} />} />
          }>
          {!rights.known && (
            <p role="status" data-permissions="unknown" className="mb-3 flex items-center gap-1.5 text-xs text-muted-foreground"><Info className="size-4" aria-hidden />{L("Read only — your rights on this record are not known yet.", "للقراءة فقط — صلاحياتك على هذا السجل غير معروفة بعد.")}</p>
          )}
          <RecordTabs value={tab} onValueChange={setTab} tabs={[{ value: "about", label: L("About", "النبذة"), icon: Handshake }, { value: "history", label: L("History", "السجل"), icon: ClipboardList }]}>
            <TabsContent value="about" className="mt-4 space-y-4">
              {editCard}
              {!isNew && state !== "empty" && (
                <>
                  <div className="grid grid-cols-1 gap-3 md:grid-cols-2" data-testid="generic-info-tiles">
                    <RecordInfoTile label={L("Assignee", "المُكلَّف")} icon={ShieldCheck}><p className="text-sm font-medium">{deal.contact}</p></RecordInfoTile>
                    <RecordInfoTile label={L("Probability", "الاحتمالية")} icon={Percent}><RecordScoreRing value={75} color="hsl(var(--primary))" size={64} /></RecordInfoTile>
                  </div>
                  <RecordInteractions inbound={[{ id: "i1", title: "Call from Abdullah", when: "Apr 24, 10:00 AM", channel: "Phone", preview: "Asked for the revised proposal", icon: PhoneCall, iconClassName: "bg-info/10 text-info" }]}
                    outbound={[{ id: "o1", title: "Proposal v2 sent", when: "Apr 24, 11:30 AM", channel: "Email", preview: "Revised rates attached", icon: Mail, iconClassName: "bg-primary/10 text-primary" }]} />
                </>
              )}
            </TabsContent>
            <TabsContent value="history" className="mt-4">
              <RecordSectionCard cardId="history" label={L("History", "السجل")}>{state === "empty" || isNew ? empty(l("No activity yet", "لا يوجد نشاط بعد")) : <p className="text-sm">{L("Sara moved the deal to Negotiation · Apr 17", "نقلت سارة الصفقة إلى التفاوض · 17 أبريل")}</p>}</RecordSectionCard>
            </TabsContent>
          </RecordTabs>
        </RecordPage>
      )}</Dirty>
    </RecordEditSession>,
  );
}
