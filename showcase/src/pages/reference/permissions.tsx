/**
 * Build an app → Permissions Playground (`#ref-permissions`; plain-hash `#perm-<profile>` selects a profile). The real
 * exported components — FrappeForm + FrappeFormSidebar (record page and rail), FrappeViews / FrappeListView (bulk
 * actions, phone cards, Filters sheet), FrappeWorkflowActions (in FrappeForm, with the optional Frappe Workflow),
 * SayrRecordPage (LifecycleRail + Lifecycle Actions, PlaybookChecklist), FrappeErrorState + refusal dialogs + traceback,
 * and the app frame (AppShell, sidebar / MobileNav navigation, awesome bar) — under eight SIMULATED profiles. A profile
 * changes only the components' real inputs: the simulated server's session and DocPerm rows (docinfo.permissions,
 * permlevel stripping, if_owner, DocShare, 403s), the FAKE Sayr engine's `actions` / `can_tick`, the provider's
 * developerMode + canSeeTraceback, and the boot. Nothing on this page hides a control by itself.
 *
 * DOM contract (e2e/showcase-smoke.mjs, e2e/final-perm-responsive.mjs): the switcher is `[data-perm-profiles]` with one
 * `[role=radio][data-perm-profile-id]` per profile; the demo of the active profile is wrapped in
 * `[data-perm-profile=<id>]` with `data-perm-absent` / `data-perm-present` (pipe-separated EN|AR accessible names).
 */
import * as React from "react";
import { Monitor, Smartphone } from "lucide-react";
import { toast } from "@ui/toast";
import { Badge, Button, Skeleton, cn } from "@ui";
import {
  FrappeErrorState, FrappeForm, FrappeFormSidebar, FrappeViews, createRefusalDialogs, toFrappeError, tracebackRoleCheck,
  useDoc, useFrappeApi, type FrappeDoc,
} from "@ui/frappe";
import { SayrRecordPage } from "../../../../src/sayr";
import { createSayrSite, REPAIR, SAYR_NOW } from "../../../../playground/src/demo/sayr-site";
import { SR } from "../../../../playground/src/demo/reference-site";
import {
  PLAYGROUND_PERMS, PLAYGROUND_SR, PLAYGROUND_USERS, PLAYGROUND_WORKFLOW, PROFILES, PROFILE_ORDER, readProfile, storeProfile,
  type PlaygroundProfile, type ProfileId,
} from "../../../../playground/src/demo/permission-profiles";
import { Example, Section } from "../../doc/Doc";
import { l, useTr } from "../../i18n";
import { Picker, Readout } from "../frappe/shared";
import { RefProvider, RequestLog, simRights, useLog, useRefSite } from "./shared";

const TRACE = "Traceback (most recent call last):\n  File \"apps/frappe/frappe/app.py\", line 114, in application\n    response = frappe.api.handle(request)\n  File \"apps/service_desk/service_desk/doctype/service_request/service_request.py\", line 42, in validate\n    frappe.throw(_(\"Estimated cost exceeds the approval limit\"))\nfrappe.exceptions.ValidationError: Estimated cost exceeds the approval limit";
const refusals = createRefusalDialogs();

/** The profile switcher: a radiogroup (arrow keys move and select, as a native radio group does). */
function ProfileSwitch({ value, onChange }: { value: ProfileId; onChange: (v: ProfileId) => void }) {
  const tr = useTr();
  const refs = React.useRef<(HTMLButtonElement | null)[]>([]);
  const onKey = (e: React.KeyboardEvent, i: number) => {
    const rtl = document.documentElement.dir === "rtl";
    const step = e.key === "ArrowDown" || e.key === (rtl ? "ArrowLeft" : "ArrowRight") ? 1 : e.key === "ArrowUp" || e.key === (rtl ? "ArrowRight" : "ArrowLeft") ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const n = (i + step + PROFILE_ORDER.length) % PROFILE_ORDER.length;
    onChange(PROFILE_ORDER[n]);
    refs.current[n]?.focus();
  };
  return (
    <div role="radiogroup" aria-label={tr(l("Simulated user profile", "ملف المستخدم المحاكى"))} data-perm-profiles="" className="flex flex-wrap gap-1.5">
      {PROFILE_ORDER.map((id, i) => {
        const on = id === value;
        return (
          <button key={id} ref={(el) => { refs.current[i] = el; }} type="button" role="radio" aria-checked={on} tabIndex={on ? 0 : -1}
            data-perm-profile-id={id} onClick={() => onChange(id)} onKeyDown={(e) => onKey(e, i)}
            className={cn("min-h-9 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              on ? "border-primary bg-primary text-primary-foreground" : "border-border bg-background text-foreground hover:bg-accent")}>
            {tr(PROFILES[id].label)}
          </button>
        );
      })}
    </div>
  );
}

function Facts({ p }: { p: PlaygroundProfile }) {
  const tr = useTr();
  return (
    <div className="space-y-3 rounded-xl border border-border bg-card/60 p-3 text-sm" data-testid="perm-facts">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <Badge variant="warning">{tr(l("Simulated user", "مستخدم محاكى"))}</Badge>
        <Badge variant="warning">{tr(l("Simulated permissions", "أذونات محاكاة"))}</Badge>
        <Badge variant="warning">{tr(l("Simulated backend", "خلفية محاكاة"))}</Badge>
        <Badge variant="info" dir="ltr" className="max-w-full [overflow-wrap:anywhere]">{p.user}</Badge>
        <Badge variant="outline" dir="ltr" className="max-w-full [overflow-wrap:anywhere]">roles: {p.roles.join(", ")}</Badge>
        <Badge variant="outline" dir="ltr">developerMode: {String(p.developerMode)}</Badge>
        <Badge variant="outline" dir="ltr">Sayr can_act: {String(p.sayr.canAct)} · can_tick: {String(p.sayr.canTick)}</Badge>
      </div>
      <p className="text-muted-foreground">{tr(p.blurb)}</p>
      <div>
        <p className="text-xs font-medium text-foreground">{tr(l("What you should see (manual test):", "ما يجب أن تراه (اختبار يدوي):"))}</p>
        <ul className="mt-1 list-disc space-y-0.5 ps-5 text-xs text-muted-foreground">{p.expect.map((e) => <li key={e.en}>{tr(e)}</li>)}</ul>
      </div>
    </div>
  );
}

/** The form's sidebar: FrappeFormSidebar reads the record's own docinfo — no `readOnly` passed by the page. */
function Rail({ name }: { name: string }) {
  return <div className="space-y-4 lg:sticky lg:top-24" data-testid="perm-rail"><FrappeFormSidebar doctype={SR} name={name} /></div>;
}

/** "Send a save anyway": a direct savedocs as a client could send it — the simulated server decides (Scenario E). */
function ForcedSave({ name, onLog }: { name: string; onLog: (s: string) => void }) {
  const tr = useTr();
  const api = useFrappeApi();
  const q = useDoc(SR, name);
  const run = async () => {
    const doc = q.data?.doc;
    if (!doc) return;
    try {
      await api.call("frappe.desk.form.save.savedocs", { doc: JSON.stringify({ ...doc, subject: `${String(doc.subject)} (forced)` }), action: "Save" });
      onLog(`forced save ${name} → accepted by the simulated server (this profile may write it)`);
    } catch (e) {
      refusals.notify(e, () => toast.error(e instanceof Error ? e.message : String(e)));
      onLog(`forced save ${name} → refused: ${e instanceof Error ? e.message : String(e)}`);
    }
  };
  return <Button size="sm" variant="outline" onClick={() => void run()} data-testid="perm-forced-save">{tr(l("Send a save anyway (direct request)", "أرسل حفظاً على أي حال (طلب مباشر)"))}</Button>;
}

function SayrPart({ p }: { p: PlaygroundProfile }) {
  const tr = useTr();
  const site = React.useMemo(() => createSayrSite({ sla: "at-risk", permissions: p.permissions, perms: PLAYGROUND_PERMS, canAct: p.sayr.canAct, canTick: p.sayr.canTick, extraUsers: PLAYGROUND_USERS }), [p]);
  const now = React.useCallback(() => SAYR_NOW, []);
  const s = site.transport.store.session;
  return (
    <RefProvider site={site as never} user={s?.user} fullName={s?.fullName} roles={s?.roles}>
      <div data-testid="perm-sayr">
        <SayrRecordPage doctype={REPAIR} name="RT-0001" typeLabel="Repair" guardUnload={false} railStorageKey="sfui-showcase-perm-rail"
          backLabel={tr(l("Tickets", "التذاكر"))} onBack={() => undefined} slaCountdown={{ atRiskRatio: 0.8, now, tickMs: 60_000 }}
          railExtras={{ followers: true, seenBy: true, tags: true, share: true, likes: true }} />
      </div>
    </RefProvider>
  );
}

function AppFrame({ p }: { p: PlaygroundProfile }) {
  const tr = useTr();
  const [phone, setPhone] = React.useState(false);
  // mounted on demand: an embedded AppShell scrolls its active sidebar item into view, which would scroll this page
  const [shown, setShown] = React.useState(false);
  if (!shown) return <Button size="sm" variant="outline" onClick={() => setShown(true)} data-testid="perm-app-open">{tr(l("Show the app frame", "اعرض إطار التطبيق"))}</Button>;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant={phone ? "outline" : "default"} className="gap-1.5" onClick={() => setPhone(false)} aria-pressed={!phone}><Monitor className="size-4" aria-hidden />{tr(l("Desktop width", "عرض سطح المكتب"))}</Button>
        <Button size="sm" variant={phone ? "default" : "outline"} className="gap-1.5" onClick={() => setPhone(true)} aria-pressed={phone} data-testid="perm-phone-frame"><Smartphone className="size-4" aria-hidden />{tr(l("Phone frame (390 px)", "إطار الهاتف (390 بكسل)"))}</Button>
        <a className="text-xs font-medium text-primary hover:underline" href={`#demo-perm-app-${p.id}`} target="_blank" rel="noreferrer">{tr(l("Open full screen", "فتح بملء الشاشة"))}</a>
      </div>
      <div className={cn(phone ? "max-w-full overflow-x-auto" : "")}>
      <div className={cn("overflow-hidden rounded-2xl border border-border", phone && "mx-auto w-fit rounded-[28px] border-[10px] border-foreground/80")}>
        <iframe key={`${p.id}-${phone}`} src={`./#demo-perm-app-${p.id}`} title={tr(l("Service Desk app under the selected profile", "تطبيق مكتب الخدمة بالملف المختار"))}
          data-testid="perm-app-frame" className={cn("block bg-background", phone ? "h-[844px] w-[390px]" : "h-[640px] w-full")} />
      </div>
      </div>
    </div>
  );
}

export function RefPermissionsPage() {
  const tr = useTr();
  const [id, setId] = React.useState<ProfileId>(readProfile);
  React.useEffect(() => {
    // `#perm-<profile>` while the page is open
    const on = () => setId(readProfile());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  const choose = (v: ProfileId) => { storeProfile(v); setId(v); };
  const p = PROFILES[id];
  const [workflow, setWorkflow] = React.useState<"off" | "on">("off");
  const site = useRefSite({ permissions: p.permissions, srMeta: PLAYGROUND_SR, extraUsers: PLAYGROUND_USERS, workflow: workflow === "on", workflowInfo: PLAYGROUND_WORKFLOW }, [id, workflow]);
  const records = id === "mixed-records" ? ["SR-0004", "SR-0005", "SR-0001"] : ["SR-0001", "SR-0002", "SR-0004"];
  const [record, setRecord] = React.useState(p.record);
  React.useEffect(() => setRecord(p.record), [p]);
  const { log, push } = useLog();
  const traceError = React.useMemo(() => toFrappeError(417, { exc_type: "ValidationError", exc: JSON.stringify([TRACE]), _server_messages: JSON.stringify([JSON.stringify({ message: "Estimated cost exceeds the approval limit" })]) }), []);
  const extra = { developerMode: p.developerMode, canSeeTraceback: tracebackRoleCheck() };
  return (
    <div className="space-y-8">
      <div role="note" data-testid="simulated-backend" className="flex flex-wrap items-center gap-2 overflow-hidden rounded-xl border border-warning/40 bg-warning/10 px-3 py-2 text-xs text-foreground">
        <Badge variant="warning" className="h-auto max-w-full whitespace-normal text-start">{tr(l("Simulated users · simulated permissions · simulated backend", "مستخدمون محاكَون · أذونات محاكاة · خلفية محاكاة"))}</Badge>
        <span className="min-w-0 flex-1">{tr(l(
          "Real @solvfast/ui components. A profile changes only their inputs: the in-browser simulator's server-side session (DocPerm rows × roles → docinfo.permissions, permlevel stripping, if_owner, DocShare, 403s), the fake Sayr engine's actions / can_tick, developerMode + canSeeTraceback, and the boot. Evidence level L3 — never real-backend verification. Server evaluation in detail: #frappe-permissions.",
          "مكوّنات ‎@solvfast/ui‎ الحقيقية. يغيّر الملف مدخلاتها فقط: جلسة المحاكي على الخادم (صفوف DocPerm × الأدوار ← docinfo.permissions وحذف permlevel و if_owner والمشاركة و403)، وإجراءات محرّك صاير الوهمي و can_tick، ووضع المطوّر وإذن التتبّع، وبيانات الإقلاع. المستوى L3 — ليس تحققاً على خادم حقيقي. تقييم الخادم بالتفصيل: ‎#frappe-permissions‎."))}</span>
      </div>
      <Section id="ref-permissions-profiles" title={l("Pick a simulated profile", "اختر ملفاً محاكى")}
        description={l("Switch profiles and watch the same components below: actions appear and disappear, empty menus go, fields turn read-only or hidden, the lifecycle trigger disappears, playbook steps lock, the app's navigation and the traceback change. Direct links: #perm-full, #perm-read-only, #perm-restricted-actions, #perm-zero-transitions, #perm-limited-fields, #perm-mixed-records, #perm-admin, #perm-developer.",
          "بدّل الملفات وراقب المكوّنات نفسها أدناه: تظهر الإجراءات وتختفي، وتزول القوائم الفارغة، وتصبح الحقول للقراءة أو مخفية، ويختفي زر دورة الحياة، وتُقفل خطوات الكتيّب، ويتغيّر تنقّل التطبيق والتتبّع.")}>
        <ProfileSwitch value={id} onChange={choose} />
        <Facts p={p} />
      </Section>
      <div key={id} data-perm-profile={id} data-perm-absent={p.absent.join("|")} data-perm-present={p.present.join("|")} className="space-y-10">
        <Section id="ref-permissions-record" title={l("Form, record page and sidebar", "النموذج وصفحة السجل والشريط الجانبي")}
          description={l("FrappeForm (header buttons, ⋯ menu, tabs, child table, Frappe Workflow actions) with FrappeFormSidebar in its aside, for the record you pick. Every right comes from that record's own docinfo.permissions as the simulated server computed it.",
            "FrappeForm (أزرار الرأس وقائمة ⋯ والتبويبات والجدول الفرعي وإجراءات سير العمل) مع FrappeFormSidebar، للسجل الذي تختاره. كل حق يأتي من docinfo.permissions لذلك السجل كما حسبها الخادم المحاكى.")}>
          <div className="flex flex-wrap items-center gap-4">
            <Picker legend={l("Record", "السجل")} value={record} onChange={setRecord} options={records.map((r) => ({ value: r, label: l(r === "SR-0002" ? `${r} (submitted)` : r === "SR-0004" && id === "mixed-records" ? `${r} (his own)` : r === "SR-0005" ? `${r} (not his)` : r === "SR-0001" && id === "mixed-records" ? `${r} (shared for write)` : r, r === "SR-0002" ? `${r} (معتمد)` : r) }))} />
            <Picker legend={l("Frappe Workflow", "سير عمل فرابيه")} value={workflow} onChange={setWorkflow} options={[{ value: "off", label: l("Off", "معطّل") }, { value: "on", label: l("On (Approval)", "مفعّل (موافقة)") }]} />
          </div>
          <Example className="p-3 sm:p-6">
            <RefProvider site={site} extra={extra}>
              <refusals.RefusalBridge />
              <div className="space-y-3" data-testid="perm-form">
                <ForcedSave name={record} onLog={push} />
                <FrappeForm key={record} doctype={SR} name={record} guardUnload={false} connections={{ hideWhenEmpty: true, ...simRights(site.transport) }} onSaved={(d: FrappeDoc, a) => push(`saved ${a} → ${d.name}`)} aside={<Rail name={record} />} />
              </div>
            </RefProvider>
          </Example>
        </Section>
        <Section id="ref-permissions-list" title={l("List, bulk actions, phone cards and Filters sheet", "القائمة والإجراءات الجماعية وبطاقات الهاتف ولوحة المرشحات")}
          description={l("FrappeViews over the list the simulated server returns for this user. Select rows for the Actions menu (Export needs the export right here: bulk.exportNeedsRight). Mixed records: select SR-0004 and SR-0005, Delete → the server refuses SR-0005. On a phone (Phone frame below, or the Viewports switcher) the list is stacked cards with one Filters button.",
            "FrappeViews فوق القائمة التي يعيدها الخادم المحاكى لهذا المستخدم. حدّد صفوفاً لقائمة الإجراءات. السجلات المختلطة: حدّد SR-0004 و SR-0005 ثم احذف ← يرفض الخادم SR-0005. على الهاتف تظهر القائمة بطاقات مع زر مرشحات واحد.")}>
          <Example className="p-2 sm:p-4">
            <RefProvider site={site} extra={extra}>
              <div data-testid="perm-list">
                <FrappeViews doctype={SR} showUnavailable calendarView={{ initialMonth: "2026-11-01", today: "2026-11-24" }}
                  bulk={{ exportNeedsRight: true, onDone: (kind, outcome, names) => push(`bulk ${kind}: ${names.length} requested${outcome.failed.length ? `, refused: ${outcome.failed.join(", ")}` : ""}`), onError: (e, kind) => push(`bulk ${kind} refused: ${e instanceof Error ? e.message : String(e)}`) }}
                  list={{ sidebar: true, rowMeta: true, selectionMode: "header", create: { quickEntry: true }, onRowClick: (row) => setRecord(String((row as FrappeDoc).name)), onNavigate: (url, entry) => push(`onNavigate (${entry}) → ${url}`) }} />
              </div>
            </RefProvider>
          </Example>
        </Section>
        <Section id="ref-permissions-sayr" title={l("Sayr record: Lifecycle Actions, state rail, playbook", "سجل صاير: إجراءات دورة الحياة ومسار الحالات والكتيّب")}
          description={l("SayrRecordPage over the FAKE Sayr engine: the engine lists only the transitions this user may take (can_act) and says whether playbook steps can be ticked (can_tick). Lifecycle and playbook rules are Sayr's — configured in Sayr Studio, executed by Sayr's engine — not the DS's.",
            "SayrRecordPage فوق محرّك صاير الوهمي: يعرض المحرّك فقط الانتقالات المسموحة لهذا المستخدم (can_act) ويحدّد إن كانت خطوات الكتيّب قابلة للتأشير (can_tick). قواعد دورة الحياة والكتيّب لصاير — تُعدّ في استوديو صاير وتُنفّذ في محرّكه — وليست من نظام التصميم.")}>
          <Example className="p-2 sm:p-4"><SayrPart p={p} /></Example>
        </Section>
        <Section id="ref-permissions-errors" title={l("Errors, refusals and the traceback", "الأخطاء والرفض والتتبّع")}
          description={l("A server error as FrappeErrorState: Show traceback only when the site is in developer mode AND the viewer passes canSeeTraceback (tracebackRoleCheck: Administrator / System Manager). \"Send a save anyway\" (above) shows the server-side refusal for a profile that may not write.",
            "خطأ خادم في FrappeErrorState: «عرض التتبّع» فقط في وضع المطوّر ولمشاهد يجتاز canSeeTraceback. «أرسل حفظاً على أي حال» (أعلاه) يعرض رفض الخادم لملف لا يملك الكتابة.")}>
          <Example className="p-3 sm:p-6">
            <RefProvider site={site} extra={extra}>
              <div data-testid="perm-error"><FrappeErrorState error={traceError} onRetry={() => push("retry")} /></div>
            </RefProvider>
          </Example>
        </Section>
        <Section id="ref-permissions-app" title={l("Global navigation, search and the phone (app frame)", "التنقّل العام والبحث والهاتف (إطار التطبيق)")}
          description={l("A Service Desk app in a frame: AppShell with the sidebar (MobileNav on a phone), the awesome bar over the boot the simulated server computed (can_read / can_create), breadcrumbs, phone Back; Requests → list (cards on a phone) → a record (its ⋯ actions in a sheet on a phone). Which navigation items exist is the app's filter over the boot (app code, E-08); the DS renders what it is given.",
            "تطبيق مكتب خدمة في إطار: AppShell مع الشريط الجانبي (MobileNav على الهاتف)، وشريط البحث فوق بيانات الإقلاع، ومسار التنقّل، والرجوع على الهاتف؛ الطلبات ← القائمة (بطاقات على الهاتف) ← سجل. عناصر التنقّل يقرّرها التطبيق من بيانات الإقلاع (شيفرة التطبيق)؛ ويعرض نظام التصميم ما يُعطى.")}>
          <AppFrame p={p} />
        </Section>
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <Readout label={tr(l("What happened:", "ما حدث:"))}>{log.length ? log.join("\n") : "—"}</Readout>
        <RequestLog site={site} filter={(m) => !m.includes("getdoctype")} />
      </div>
      {!site && <Skeleton className="h-8 w-full" />}
    </div>
  );
}
