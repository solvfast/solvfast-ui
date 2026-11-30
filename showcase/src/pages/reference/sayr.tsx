/**
 * Build an app → Sayr components: the presentational pieces of `@solvfast/ui/sayr` (SayrRecordPage with the lifecycle
 * rail + actions + diagram, SLA countdown with At Risk / Breached, playbook checklist, tasks, rail extras; SayrNewRecordPage
 * with the type preview and SayrTypeFinder) over a FAKE Sayr engine in the browser (playground/src/demo/sayr-site.ts).
 * The engines (lifecycle, SLA, routing, playbooks, assignment) are Sayr's business logic and are NOT in the DS.
 */
import * as React from "react";
import { FrappeProvider, type FrappeDoc } from "@ui/frappe";
import { SayrNewRecordPage, SayrRecordPage } from "../../../../src/sayr";
import { REPAIR, SAYR_NOW, FAMILY, createSayrSite, type SlaScenario } from "../../../../playground/src/demo/sayr-site";
import { Example, Section } from "../../doc/Doc";
import { l, useTr } from "../../i18n";
import { Picker, Readout } from "../frappe/shared";
import { Covers, SimulatedBackend, useLog } from "./shared";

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
  const now = React.useCallback(() => SAYR_NOW, []);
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
        <Example className="p-2 sm:p-4" code={`import { SayrRecordPage } from "@solvfast/ui/sayr";

<SayrRecordPage doctype="Repair Ticket" name="RT-0001" typeLabel="Repair"
  onBack={() => navigate("/tickets")} backLabel="Tickets"
  slaCountdown={{ atRiskRatio: 0.8 }}                     // At Risk from 80 % (the server's at_risk / used_percent wins)
  railExtras={{ followers: true, seenBy: true, website: true, tags: true, share: true, likes: true, headerImage: true }}
  surface="glass" />`}>
          <FrappeProvider client={site.client} queryClient={site.qc} session={{ user: "Administrator", fullName: "Administrator", roles: ["System Manager", "All"] }} key={sla}>
            <div data-testid="ref-sayr-record">
              <SayrRecordPage doctype={REPAIR} name="RT-0001" typeLabel="Repair" guardUnload={false} railStorageKey="sfui-showcase-sayr-rail"
                onBack={() => push("onBack → the tickets list")} backLabel={tr(l("Tickets", "التذاكر"))}
                slaCountdown={{ atRiskRatio: 0.8, now, tickMs: 60_000 }}
                railExtras={{ followers: true, seenBy: true, website: true, tags: true, share: true, likes: true, headerImage: true }}
                notify={(m) => push(`notify: ${m}`)} onSaved={(d: FrappeDoc, a) => push(`onSaved ${a} → ${d.name}`)} />
            </div>
          </FrappeProvider>
        </Example>
        <Readout label={tr(l("Host callbacks:", "استدعاءات المضيف:"))}>{log.length ? log.join("\n") : "—"}</Readout>
      </Section>
    </div>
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
