/**
 * Generic (Frappe-free) lifecycle controls: LifecycleRail + LifecycleActions + ActionBar over host state, with a confirm and
 * a server refusal. record.5 (dedup "Showcase: lifecycle demos"): moved here from the Frappe Workflow page (#frappe-workflow),
 * so the generic rail is documented once in the component library (#record-p35) next to its other states; the Record Page's
 * Generic binding (#ref-record, Lifecycle on) shows it inside a record.
 */
import * as React from "react";
import { ActionBar, LifecycleActions, LifecycleRail, StatusBadge, type LifecycleActionItem } from "@ui";
import { Example, Section } from "../doc/Doc";
import { l, useTr } from "../i18n";
import { Readout } from "./frappe/shared";

const DEAL_STATES = [
  { id: "new", label: l("New", "جديدة"), tone: "info" as const }, { id: "qualified", label: l("Qualified", "مؤهّلة"), tone: "brand" as const },
  { id: "proposal", label: l("Proposal sent", "أُرسل العرض"), tone: "warning" as const }, { id: "won", label: l("Won", "رُبحت"), tone: "success" as const },
];

function GenericLifecycleDemo() {
  const tr = useTr();
  const [idx, setIdx] = React.useState(1);
  const [history, setHistory] = React.useState<Record<string, { by: string; at: number }>>({ new: { by: "Sara Q", at: Date.now() - 3 * 864e5 }, qualified: { by: "Khaled Q", at: Date.now() - 36e5 } });
  const [log, setLog] = React.useState("");
  const day = new Intl.DateTimeFormat(tr(l("en", "ar")), { month: "short", day: "numeric" });
  // the path: the states entered up to the current one, with who · when
  const path = DEAL_STATES.slice(0, idx + 1).map((s) => ({ id: s.id, label: tr(s.label), meta: history[s.id] ? `${history[s.id].by} · ${day.format(history[s.id].at)}` : undefined }));
  const next = DEAL_STATES[idx + 1];
  const actions: LifecycleActionItem[] = [
    ...(next ? [{ id: next.id, label: tr(l(`Move to ${next.label.en}`, `نقل إلى ${next.label.ar}`)), confirm: next.id === "won" ? tr(l("Close this deal as won?", "إغلاق هذه الصفقة كرابحة؟")) : undefined }] : []),
    ...(idx > 0 ? [{ id: DEAL_STATES[idx - 1].id, label: tr(l("Step back", "خطوة للخلف")), tone: "neutral" as const }] : []),
    { id: "lost", label: tr(l("Mark lost (fails)", "تعليم كخاسرة (تفشل)")), tone: "danger" as const },
  ];
  const run = async (a: LifecycleActionItem) => {
    await new Promise((r) => setTimeout(r, 400));
    if (a.id === "lost") throw new Error(tr(l("The server refused: a deal with an open proposal cannot be lost.", "رفض الخادم: لا يمكن خسارة صفقة لها عرض مفتوح.")));
    const i = DEAL_STATES.findIndex((s) => s.id === a.id);
    setIdx(i);
    setHistory((h) => ({ ...h, [a.id]: { by: "You", at: Date.now() } }));
    setLog(`onAction: ${a.id}`);
  };
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start gap-6">
        <div className="w-72"><LifecycleRail path={path} next={next ? [{ id: next.id, label: tr(next.label) }] : []} ended={!next} /></div>
        <LifecycleActions actions={actions} onAction={(id) => run(actions.find((a) => a.id === id)!)} />
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-xs text-muted-foreground">{tr(l("ActionBar alone, variant=\"buttons\":", "ActionBar وحده، variant=\"buttons\":"))}</span>
        <ActionBar actions={actions} onAction={run} variant="buttons" />
        <StatusBadge label={tr(DEAL_STATES[idx].label)} tone={DEAL_STATES[idx].tone} variant="dot" />
      </div>
      <Readout label="→">{log || "—"}</Readout>
    </div>
  );
}

export function GenericLifecycleSection() {
  return (
  <Section title={l("Generic LifecycleRail, LifecycleActions and ActionBar", "LifecycleRail و LifecycleActions و ActionBar العامّة")} description={l("Frappe-free: the path, the ways forward, the actions and callbacks are props. \"Mark lost\" rejects on purpose to show the inline error and retry.", "بلا فرابيه: المسار والطرق التالية والإجراءات والاستدعاءات كلها خصائص. «تعليم كخاسرة» يرفض عمداً ليُظهر الخطأ المضمّن وإعادة المحاولة.")}>
    <Example code={`<LifecycleRail path={[{ id: "new", label: "New", meta: "Sara · Nov 11" }, { id: "qualified", label: "Qualified" }]}
  next={[{ id: "proposal", label: "Proposal sent" }]} />
<LifecycleActions actions={[{ id: "proposal", label: "Move to Proposal sent" }, { id: "won", label: "Move to Won", confirm: "Close this deal as won?" }]}
  onAction={async (id) => api.apply(id)} />`}>
      <GenericLifecycleDemo />
    </Example>
  </Section>
  );
}
