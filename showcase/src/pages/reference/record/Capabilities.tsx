/**
 * record.5 (§5): "Which component, which capabilities" — for the Record Page's current configuration: the component a
 * builder uses for this kind of data, and whether each capability is available here (and why not). Reads only the
 * configuration (the demo below shows the same thing live).
 */
import { CheckCircle2, MinusCircle } from "lucide-react";
import { l, useTr, type L } from "../../../i18n";
import type { RecordConfig } from "./config";
import type { SlaScenario } from "./sites";

interface Row { cap: L; on: boolean; why: L }

const USE: Record<RecordConfig["binding"], { component: string; when: L; entry: string }> = {
  generic: { component: "RecordPage + RecordHeaderCard + RecordTabs + RecordRail + RecordEditSession", entry: "@solvfast/ui",
    when: l("Your data is not a Frappe document (any API): you load the record and pass the rights.", "بياناتك ليست مستند فرابيه: تحمّل السجل وتمرّر الحقوق.") },
  frappe: { component: "FrappeRecordPage", entry: "@solvfast/ui/frappe",
    when: l("A Frappe DocType: meta, rights, Save / Submit, Workflow and the rail come from the site. No Sayr needed.", "نوع مستند فرابيه: البيانات الوصفية والحقوق والحفظ والاعتماد وسير العمل والشريط من الموقع. لا حاجة لصاير.") },
  sayr: { component: "SayrRecordPage · SayrNewRecordPage", entry: "@solvfast/ui/sayr",
    when: l("A record under a Sayr lifecycle (Phase / Status, SLA, playbook, type finder).", "سجل تحت دورة حياة صاير (المرحلة والحالة و SLA والكتيّب ومُعين النوع).") },
};

const SLA_ON = (s: SlaScenario) => s !== "none";

export function recordCapabilities(c: RecordConfig): Row[] {
  const ok = c.rights !== "denied";
  const known = c.rights === "known";
  if (c.binding === "generic") {
    return [
      { cap: l("Lifecycle (path, Actions)", "دورة الحياة"), on: ok && c.genLifecycle === "on", why: c.genLifecycle === "on" ? l("The host passes a LifecycleDefinition.", "يمرّر المضيف LifecycleDefinition.") : l("No LifecycleDefinition passed: no Lifecycle card, no Actions.", "لا LifecycleDefinition: لا بطاقة ولا إجراءات.") },
      { cap: l("SLA / Playbook", "SLA / الكتيّب"), on: false, why: l("Not built into generic data: a host can place SlaCountdown / PlaybookChecklist (#sayr-parts) itself.", "غير مدمجة في البيانات العامة: يمكن للمضيف وضع القطع بنفسه (‎#sayr-parts‎).") },
      { cap: l("Submit / Cancel / Amend", "الاعتماد والإلغاء والتعديل"), on: false, why: l("A Frappe concept (docstatus): use the Frappe binding.", "مفهوم فرابيه: استخدم ربط فرابيه.") },
      { cap: l("Edit and Save", "التحرير والحفظ"), on: known, why: known ? l("From the rights the host passes (write).", "من الحقوق التي يمرّرها المضيف.") : l("Rights unknown or denied: nothing that changes the record.", "حقوق غير معروفة أو مرفوضة: لا شيء يغيّر السجل.") },
      { cap: l("Rail sections + Customize, phone Details sheet", "أقسام الشريط والتخصيص ولوحة التفاصيل"), on: ok, why: l("RecordRail (sections are the host's), Details sheet below 768 px.", "RecordRail ولوحة التفاصيل على الهاتف.") },
    ];
  }
  if (c.binding === "frappe") {
    const sub = c.submittable === "yes";
    return [
      { cap: l("Lifecycle (Frappe Workflow)", "دورة الحياة (سير عمل فرابيه)"), on: ok && sub && c.workflow === "on", why: !sub ? l("This DocType is not submittable here, so no Workflow with submit states.", "نوع المستند غير قابل للاعتماد هنا.") : c.workflow === "on" ? l("The DocType has an active Workflow: Actions in the toolbar, the Lifecycle card.", "لنوع المستند سير عمل فعّال.") : l("No Workflow on the DocType: Save / Submit only.", "لا سير عمل: حفظ واعتماد فقط.") },
      { cap: l("SLA / Playbook", "SLA / الكتيّب"), on: false, why: l("Automatic when the site declares the Sayr capability (record_page); this Frappe site does not.", "تلقائية حين يعلن الموقع قدرة صاير؛ وهذا الموقع لا يعلنها.") },
      { cap: l("Submit / Cancel / Amend", "الاعتماد والإلغاء والتعديل"), on: ok && sub, why: sub ? (c.workflow === "on" ? l("is_submittable with a Workflow: submit / cancel run as the Workflow's Actions (doc_status of its states).", "مع سير العمل: يجري الاعتماد والإلغاء كإجراءات سير العمل.") : l("is_submittable: by docstatus and the server's rights.", "is_submittable: بحسب الحالة وحقوق الخادم.")) : l("is_submittable 0: Save only.", "غير قابل للاعتماد: حفظ فقط.") },
      { cap: l("Edit and Save", "التحرير والحفظ"), on: ok, why: c.rights === "denied" ? l("The server refuses the read (403).", "يرفض الخادم القراءة (403).") : l("From docinfo.permissions (a new record with unknown rights: read only).", "من docinfo.permissions.") },
      { cap: l("Assignment, Tasks, Notes, Attachments, Tags, Shared, Followed / Seen By, Likes", "الإسناد والمهام والملاحظات والمرفقات والوسوم والمشاركة والمتابعة والإعجاب"), on: ok, why: l("Built in; each card needs its feature on the DocType and the right.", "مدمجة؛ كل بطاقة تحتاج ميزتها والحق.") },
    ];
  }
  const playbook = c.sayrStatus === "Triage" || c.sayrStatus === "In Progress";
  return [
    { cap: l("Lifecycle (Phase / Status, Actions, diagram)", "دورة الحياة"), on: ok, why: l("Always: the engine lists only the valid transitions the user may take.", "دائماً: يعرض المحرّك الانتقالات الصالحة المسموحة فقط.") },
    { cap: l("SLA countdown", "عدّ SLA"), on: ok && c.sayrRecord === "saved" && SLA_ON(c.sla), why: SLA_ON(c.sla) ? l("An SLA is deployed on the record (the clock you picked).", "SLA منشورة على السجل.") : l("No SLA deployed on this record.", "لا SLA على هذا السجل.") },
    { cap: l("Playbook checklist", "قائمة الكتيّب"), on: ok && c.sayrRecord === "saved" && playbook, why: playbook ? l("The current status has a playbook.", "للحالة الحالية كتيّب.") : l("The current status has no playbook.", "لا كتيّب للحالة الحالية.") },
    { cap: l("Submit / Cancel / Amend", "الاعتماد والإلغاء والتعديل"), on: false, why: l("Repair Ticket is not submittable: the lifecycle is Sayr's.", "تذكرة الإصلاح غير قابلة للاعتماد: دورة الحياة لصاير.") },
    { cap: l("New record: type picker, type preview, Type Finder", "سجل جديد: منتقي النوع ومعاينته ومُعين النوع"), on: c.sayrRecord === "new" && c.rights === "known", why: l("Record: New opens SayrNewRecordPage (unknown rights: no type offered).", "«جديد» يفتح SayrNewRecordPage.") },
  ];
}

export function RecordCapabilities({ config }: { config: RecordConfig }) {
  const tr = useTr();
  const use = USE[config.binding];
  const rows = recordCapabilities(config);
  return (
    <div className="space-y-3 rounded-2xl border border-border bg-card/60 p-3" data-testid="record-capabilities" data-binding={config.binding}>
      <p className="text-sm text-foreground">
        <span className="font-medium">{tr(l("Use", "استخدم"))} </span>
        <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs" dir="ltr">{use.component}</code>
        <span className="text-muted-foreground"> · <span dir="ltr" className="font-mono text-xs">{use.entry}</span> — {tr(use.when)}</span>
      </p>
      <ul className="grid gap-1.5 md:grid-cols-2">
        {rows.map((r) => (
          <li key={r.cap.en} className="flex items-start gap-2 text-xs" data-capability={r.cap.en} data-available={r.on ? "yes" : "no"}>
            {r.on ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" aria-label={tr(l("available", "متاحة"))} /> : <MinusCircle className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-label={tr(l("not available here", "غير متاحة هنا"))} />}
            <span><span className="font-medium text-foreground">{tr(r.cap)}</span> <span className="text-muted-foreground">— {tr(r.why)}</span></span>
          </li>
        ))}
      </ul>
    </div>
  );
}
