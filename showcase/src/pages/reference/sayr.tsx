/**
 * Build an app → Sayr components: the presentational pieces of `@solvfast/ui/sayr` (SayrRecordPage with the lifecycle
 * rail + actions + diagram, SLA countdown with At Risk / Breached, playbook checklist, tasks, rail extras; SayrNewRecordPage
 * with the type preview and SayrTypeFinder) over a FAKE Sayr engine in the browser (playground/src/demo/sayr-site.ts).
 * The engines (lifecycle, SLA, routing, playbooks, assignment) are Sayr's business logic and are NOT in the DS.
 */
import * as React from "react";
import { FrappeProvider } from "@ui/frappe";
import { Badge, Card } from "@ui";
import { PlaybookChecklist, SayrNewRecordPage, SlaCountdown, SlaStateBadge, type ChecklistData, type SlaTargetClock } from "../../../../src/sayr";
import { SAYR_NOW, FAMILY, createSayrSite, sayrStamp, type SlaScenario } from "../../../../playground/src/demo/sayr-site";
import { Example, Section } from "../../doc/Doc";
import { l, useTr } from "../../i18n";
import { Picker, Readout } from "../frappe/shared";
import { Covers, SimulatedBackend, useLog } from "./shared";
import { SayrRecordDemo } from "./record/SayrRecordDemo";

const ENGINE = l("Sayr engine simulated (fake lifecycle / SLA / playbook / routing)", "محرّك صاير محاكى (دورة حياة وSLA وكتيّب وتوجيه وهمية)");
const NOTE = l(
  "The components are the real @solvfast/ui/sayr exports; Sayr's methods (record_page, execute_transition, open_checklist, tick_step, type_preview, decision_tree_walk) are answered by a fake in-browser engine. Lifecycle, SLA, routing and playbook rules are Sayr business logic — not part of the DS, not verified here (L3).",
  "المكوّنات هي صادرات ‎@solvfast/ui/sayr‎ الحقيقية؛ وطرق صاير يجيب عنها محرّك وهمي داخل المتصفّح. قواعد دورة الحياة وSLA والتوجيه والكتيّبات منطق أعمال صاير — ليست جزءاً من نظام التصميم ولم يُتحقّق منها هنا (L3).");

function useSayr(sla: SlaScenario) {
  return React.useMemo(() => createSayrSite({ sla }), [sla]);
}

export function RefSayrPage() {
  const tr = useTr();
  const [sla, setSla] = React.useState<SlaScenario>("at-risk");
  const site = useSayr(sla);
  const { log, push } = useLog();
  return (
    <div className="space-y-10">
      <SimulatedBackendSayr />
      <Covers items={[
        ["G-04", l("Lifecycle card: the path so far, the current status, only the valid next actions; run one → the form re-reads; View full lifecycle → diagram", "بطاقة دورة الحياة: المسار والحالة الحالية والإجراءات الصالحة فقط؛ المخطط الكامل")],
        ["G-05", l("Phase and Status wording (الحالة = Status, المرحلة = Phase); no State / Stage", "صياغة المرحلة والحالة")],
        ["G-06", l("Playbook checklist of the current status: tick steps (Triage / In Progress have one)", "قائمة الكتيّب للحالة الحالية")],
        ["G-07", l("SLA: policy, level, Running / Paused / Fulfilled / Breached; countdown with At Risk at 80 % (server at_risk wins)", "SLA: العدّ التنازلي و«معرّض للخطر» عند 80٪ و«متجاوز»")],
        ["B-05 / B-10 / A-19", l("Rail extras: Followed By (Follow), Seen By, See on Website (published route), Tags, Share, Likes", "إضافات الشريط: المتابعون، شوهد من، عرض على الموقع")],
        ["B-01 / B-02", l("Assignment (deployment comment), Tasks (the record's ToDos), Pinned Notes, Attachments; Customize sections", "الإسناد والمهام والملاحظات والمرفقات")],
      ]} />
      <Section id="ref-sayr-record" title={l("SayrRecordPage — a Sayr record", "SayrRecordPage — سجل صاير")}
        description={l("Repair Ticket RT-0001 in status In Progress. Pick the SLA clock the fake engine reports; the countdown runs on a fixed clock so the states are reproducible.", "تذكرة إصلاح RT-0001 بالحالة «قيد التنفيذ». اختر ساعة SLA التي يبلغ عنها المحرّك الوهمي؛ العدّ يعمل على ساعة ثابتة.")}>
        <Picker legend={l("SLA clock", "ساعة SLA")} value={sla} onChange={setSla} options={[
          { value: "running", label: l("Running", "جارية") }, { value: "at-risk", label: l("At Risk (88 %)", "معرّضة للخطر (88٪)") }, { value: "breached", label: l("Breached", "متجاوزة") },
          { value: "paused", label: l("Paused", "متوقفة") }, { value: "fulfilled", label: l("Fulfilled", "مستوفاة") }, { value: "none", label: l("No SLA", "بلا SLA") },
        ]} />
        <Example className="p-0" sticky code={`import { SayrRecordPage } from "@solvfast/ui/sayr";

<SayrRecordPage doctype="Repair Ticket" name="RT-0001" typeLabel="Repair"
  onBack={() => navigate("/tickets")} backLabel="Tickets"
  slaCountdown={{ atRiskRatio: 0.8 }}                     // At Risk from 80 % (the server's at_risk / used_percent wins)
  railExtras={{ followers: true, seenBy: true, website: true, tags: true, share: true, likes: true, headerImage: true }}
  surface="glass" />`}>
          <FrappeProvider client={site.client} queryClient={site.qc} session={{ user: "Administrator", fullName: "Administrator", roles: ["System Manager", "All"] }} key={sla}>
            <div data-testid="ref-sayr-record" className="[--sf-record-toolbar-top:6.75rem]">
              <SayrRecordDemo push={push} />
            </div>
          </FrappeProvider>
        </Example>
        <Readout label={tr(l("Host callbacks:", "استدعاءات المضيف:"))}>{log.length ? log.join("\n") : "—"}</Readout>
      </Section>
      <Section id="ref-sayr-parts" title={l("The pieces on their own: SLA badge, countdown, playbook checklist", "القطع منفردة: شارة SLA والعدّ التنازلي وقائمة الكتيّب")}
        description={l("@solvfast/ui/sayr exports the display-only pieces SayrRecordPage uses, for other pages (My Work, lists, dashboards). Fixed clock.", "تصدّر ‎@solvfast/ui/sayr‎ القطع المعروضة التي تستخدمها SayrRecordPage لصفحات أخرى (عملي، القوائم، اللوحات). ساعة ثابتة.")}>
        <Presentational />
      </Section>
    </div>
  );
}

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

function SimulatedBackendSayr() {
  return <SimulatedBackend engine={ENGINE} note={NOTE} />;
}

export function RefSayrCreatePage() {
  const tr = useTr();
  const site = React.useMemo(() => createSayrSite({}), []);
  const { log, push } = useLog();
  return (
    <div className="space-y-10">
      <SimulatedBackendSayr />
      <Covers items={[
        ["G-03", l("A new record = the type's form; the rail previews what the type brings (lifecycle, SLA per priority, assignment)", "سجل جديد = نموذج النوع؛ الشريط يعرض ما يجلبه النوع")],
        ["G-09 / F-11", l("\"Not sure? Find the right type\": walk the routing tree; an outcome outside this family only warns", "«لست متأكداً؟ اعثر على النوع المناسب»")],
        ["G-02 / F-02", l("The type's own configuration page and field library: see #type-config", "صفحة إعداد النوع ومكتبة الحقول: انظر ‎#type-config‎")],
      ]} />
      <Section id="ref-sayr-new" title={l("SayrNewRecordPage + SayrTypeFinder", "SayrNewRecordPage + SayrTypeFinder")}
        description={l("Pick a type (Repair or Installation) or use \"Not sure? Find the right type\" and answer: Something stopped working → Yes leads to Repair; A price quote leads to a type of another registry (warning).", "اختر نوعاً أو استخدم «لست متأكداً؟» وأجب: شيء توقف عن العمل ← نعم يؤدي إلى إصلاح؛ عرض سعر يؤدي إلى نوع من سجل آخر (تحذير).")}>
        <Example className="p-2 sm:p-4" code={`import { SayrNewRecordPage } from "@solvfast/ui/sayr";

<SayrNewRecordPage family={{ parent: "Service Ticket", registry: "Service Ticket Type" }} decisionTree="DT-SERVICE"
  onCreated={(doc) => navigate(\`/tickets/\${doc.name}\`)} onCancel={back} backLabel="Tickets"
  labels={{ title: { en: "New Ticket", ar: "تذكرة جديدة" }, create: { en: "Create Ticket", ar: "إنشاء التذكرة" } }} />`}>
          <FrappeProvider client={site.client} queryClient={site.qc} session={{ user: "Administrator", fullName: "Administrator", roles: ["System Manager", "All"] }}>
            <div data-testid="ref-sayr-new">
              <SayrNewRecordPage family={FAMILY} decisionTree="DT-SERVICE"
                onCreated={(d) => push(`onCreated → ${String(d.doctype)} ${String(d.name)} (SIMULATED insert)`)} onCancel={() => push("onCancel → back")} backLabel={tr(l("Tickets", "التذاكر"))}
                labels={{ title: { en: "New Ticket", ar: "تذكرة جديدة" }, create: { en: "Create Ticket", ar: "إنشاء التذكرة" } }} />
            </div>
          </FrappeProvider>
        </Example>
        <Readout label={tr(l("Host callbacks:", "استدعاءات المضيف:"))}>{log.length ? log.join("\n") : "—"}</Readout>
      </Section>
    </div>
  );
}
