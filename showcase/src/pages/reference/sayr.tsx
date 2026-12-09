/**
 * Sayr display pieces (`#sayr-parts`): SlaStateBadge, SlaCountdown (My Work rows) and a standalone PlaybookChecklist on a
 * fixed clock. record.5: SayrRecordPage and SayrNewRecordPage are demonstrated by the Record Page's Sayr binding
 * (`#ref-record`; the former `#ref-sayr` / `#ref-sayr-create` open it with that configuration).
 */
import * as React from "react";
import { Badge, Card } from "@ui";
import { PlaybookChecklist, SlaCountdown, SlaStateBadge, type ChecklistData, type SlaTargetClock } from "../../../../src/sayr";
import { SAYR_NOW, sayrStamp } from "../../../../playground/src/demo/sayr-site";
import { Example, Section } from "../../doc/Doc";
import { l, useTr } from "../../i18n";

const HOUR = 3600_000;
/** A My Work row as an app would build it from its own list API (Sayr's My Work is app code; these are the DS pieces). */
const MY_WORK: { name: string; subject: string; status: string; clock: "Running" | "Paused"; target: SlaTargetClock & { at_risk?: boolean; used_percent?: number } }[] = [
  { name: "RT-0001", subject: "Chiller compressor tripping", status: "In Progress", clock: "Running", target: { due: sayrStamp(SAYR_NOW + 1 * HOUR), met_on: null, breached: false, at_risk: true, used_percent: 88 } },
  { name: "RT-0007", subject: "UPS alarm in server room", status: "Triage", clock: "Running", target: { due: sayrStamp(SAYR_NOW - 2 * HOUR), met_on: null, breached: true } },
  { name: "IT-0003", subject: "Install access readers — floor 2", status: "In Progress", clock: "Running", target: { due: sayrStamp(SAYR_NOW + 26 * HOUR), met_on: null, breached: false, at_risk: false, used_percent: 20 } },
  { name: "RT-0012", subject: "Water leak follow-up", status: "Waiting on Customer", clock: "Paused", target: { due: sayrStamp(SAYR_NOW + 3 * HOUR), met_on: null, breached: false } },
];
const START_CHECKLIST: ChecklistData = {
  name: "CL-DEMO", playbook_title: "Repair checklist", checks_done: 1, checks_total: 3, can_tick: true,
  steps: [
    { name: "s1", step_title: "Isolate power", instruction: "Lock out the breaker before opening the unit.", done_check: true, done: true, done_by: "Khaled Q" },
    { name: "s2", step_title: "Replace the faulty part", instruction: null, done_check: true, done: false, done_by: null },
    { name: "s3", step_title: "Run the self-test", instruction: null, done_check: true, done: false, done_by: null },
  ],
};

function Presentational() {
  const tr = useTr();
  const now = React.useCallback(() => SAYR_NOW, []);
  const [checklist, setChecklist] = React.useState(START_CHECKLIST);
  const tick = (step: string, done: boolean) => setChecklist((c) => {
    const steps = c.steps.map((x) => (x.name === step ? { ...x, done, done_by: done ? "Administrator" : null } : x));
    return { ...c, steps, checks_done: steps.filter((x) => x.done).length };
  });
  return (
    <div className="space-y-6">
      <Example title={l("SlaStateBadge — every clock state", "SlaStateBadge — كل حالات الساعة")} code={`<SlaStateBadge status="Running" />  <SlaStateBadge status="Running" atRisk />  <SlaStateBadge breached />  <SlaStateBadge status="Paused" />  <SlaStateBadge status="Fulfilled" />`} center>
        <div className="flex flex-wrap gap-2" data-testid="sla-badges">
          <SlaStateBadge status="Running" /><SlaStateBadge status="Running" atRisk /><SlaStateBadge status="Running" breached /><SlaStateBadge status="Paused" /><SlaStateBadge status="Fulfilled" />
        </div>
      </Example>
      <Example title={l("My Work (recipe): SLA countdown per row", "عملي (وصفة): العدّ التنازلي لكل صف")} code={`// the rows come from the app's My Work API; the DS draws the SLA state and the time left
<SlaStateBadge status={row.clock} atRisk={row.target.at_risk} breached={row.target.breached} />
<SlaCountdown target={row.target} running={row.clock === "Running"} atRiskRatio={0.8} />`}>
        <ul className="divide-y divide-border rounded-xl border border-border" data-testid="my-work">
          {MY_WORK.map((r) => (
            <li key={r.name} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-sm">
              <span className="font-mono text-xs text-muted-foreground" dir="ltr">{r.name}</span>
              <span className="min-w-0 flex-1 truncate">{r.subject}</span>
              <Badge variant="outline">{r.status}</Badge>
              <SlaStateBadge status={r.clock} atRisk={!!r.target.at_risk} breached={r.target.breached} />
              <SlaCountdown target={r.target} running={r.clock === "Running"} atRiskRatio={0.8} now={now} tickMs={60_000} className="text-xs" />
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-muted-foreground">{tr(l("My Work itself (the query) is Sayr app code; the DS supplies the badge and the countdown. Approvals are not in My Work (My Work › Approvals was removed; owner decision pending): lifecycle approval tasks remain as Workflow Action rows — G-08 is not met.", "صفحة «عملي» نفسها كود تطبيق صاير؛ ونظام التصميم يوفّر الشارة والعدّ التنازلي. الموافقات ليست في «عملي» (أُزيلت «عملي › الموافقات»؛ قرار المالك معلّق): تبقى مهام الموافقة كصفوف Workflow Action — البند G-08 غير مستوفى."))}</p>
      </Example>
      <Example title={l("PlaybookChecklist — data in, onTick out", "PlaybookChecklist — بيانات للداخل و onTick للخارج")} code={`<PlaybookChecklist checklist={data} onTick={(step, done) => api.call(TICK_STEP, { checklist: data.name, step, done })} />`}>
        <Card className="max-w-sm p-4" data-testid="playbook-standalone"><PlaybookChecklist checklist={checklist} onTick={tick} /></Card>
      </Example>
    </div>
  );
}

/** record.5: the Sayr display pieces on their own (`#sayr-parts`, Component Library) — the former `#ref-sayr-parts`. The
 *  SayrRecordPage demo of `#ref-sayr` is the Record Page's Sayr binding (`#ref-record`). */
export function SayrPartsPage() {
  return (
    <Section id="sayr-parts-pieces" title={l("SLA badge, countdown, playbook checklist", "شارة SLA والعدّ التنازلي وقائمة الكتيّب")}
      description={l("@solvfast/ui/sayr exports the display-only pieces SayrRecordPage uses, for other pages (My Work, lists, dashboards). Fixed clock.", "تصدّر ‎@solvfast/ui/sayr‎ القطع المعروضة التي تستخدمها SayrRecordPage لصفحات أخرى (عملي، القوائم، اللوحات). ساعة ثابتة.")}>
      <Presentational />
    </Section>
  );
}

