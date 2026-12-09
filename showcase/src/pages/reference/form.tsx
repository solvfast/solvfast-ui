/**
 * Build an Application → Form View (`#ref-form`): THE recommended Form View — one FrappeForm on the reference DocType
 * Service Request over the SIMULATED reference site (playground/src/demo/reference-site.ts), with the canonical
 * controls. Every control drives the simulated backend or a real FrappeForm prop, never page JSX:
 *  - profile (8 Playground profiles) → the site's server-side session and DocPerm rows (`PLAYGROUND_SR`);
 *  - data state → transport latency / a failing getdoc (403 or 500) / an emptied Service Request table;
 *  - save answer → savedocs answers 417 TimestampMismatchError;
 *  - record state → which document is opened (New, Draft, Submitted, Cancelled, Amended, with a Workflow);
 *  - feature toggles → FrappeForm props (viewOnly, sectionEdit / editScope, gridBulkEdit, gridParity, fieldTypeParity,
 *    liveCollapsible, alsoSave, guardUnload) and the FormServices `fieldControls` registration (Code / Map).
 * Inner ids and test ids kept from the baseline page: `ref-form-complete`, `ref-form`, `link-search-open`,
 * `simulated-backend`; the record picker keeps one radio per document (smoke: /SR-0004/).
 */
import * as React from "react";
import { CalendarClock, ChevronDown, Plus, RefreshCw, Search, Undo2 } from "lucide-react";
import { Alert, AlertDescription, Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger, Input, Label } from "@ui";
import {
  FrappeForm, FrappeFormServices, FrappeLinkSearchDialog, tracebackRoleCheck, type FormController, type FormEvents, type FrappeDoc, type FrappeFieldControlProps,
} from "@ui/frappe";
import "leaflet/dist/leaflet.css";
import "leaflet-draw/dist/leaflet.draw.css";
import { CodeEditor } from "../../../../src/fields/code";
import { GeolocationMap } from "../../../../src/fields/map";
import { LOCAL_GRID_TILE } from "./localTile";
import { SR } from "../../../../playground/src/demo/reference-site";
import { Example, Props, Section } from "../../doc/Doc";
import { l, useTr } from "../../i18n";
import { Readout } from "../frappe/shared";
import { Covers, RefProvider, RequestLog, SimulatedBackend, simRights, useLog } from "./shared";
import { AdvancedExamples, CanonicalControls, CodeBlock, PermissionScope, Recipe, Scenarios, useCanonicalProfile, type DataState } from "../../demos/canonical";
import { FORM_SCENARIOS } from "./scenarios";
import { createFormSite, FORM_PRESENT, RECORDS, simulateOtherUserSave, type RecordKey } from "./form/site";
import { COMPLETE, GENERIC_FORM_CODE, IMPORT_LINE, LOCAL_CODE, MINIMAL, PROVIDER, VIEW_CODE, configCode, type FormConfig } from "./form/recipe";
import { FORM_ADVANCED } from "./form/advanced";
import { Choice, LocalFieldsDemo, PropToggle, useLeaveGuard } from "./form/parts";

/** Custom buttons and a grouped "Create" menu in the form toolbar (Desk's frm.add_custom_button / group). */
function CustomActions({ onLog }: { onLog: (s: string) => void }) {
  const tr = useTr();
  return (
    <>
      <Button size="sm" variant="outline" className="gap-1.5" onClick={() => onLog("custom button: Schedule visit (host action)")}>
        <CalendarClock className="size-4" aria-hidden />{tr(l("Schedule visit", "جدولة زيارة"))}
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="sm" variant="outline" className="gap-1.5"><Plus className="size-4" aria-hidden />{tr(l("Create", "إنشاء"))}<ChevronDown className="size-4" aria-hidden /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuLabel>{tr(l("Create from this request", "إنشاء من هذا الطلب"))}</DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => onLog("Create → Quotation (host routes to a new linked record)")}>{tr(l("Quotation", "عرض سعر"))}</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onLog("Create → Follow-up task (ToDo)")}>{tr(l("Follow-up task", "مهمة متابعة"))}</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => onLog("Create → Site visit")}>{tr(l("Site visit", "زيارة موقع"))}</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}

/** R-Y3 field-control registry: the optional entries plugged in for Code / JSON / Markdown Editor and Geolocation. */
function CodeControl(p: FrappeFieldControlProps) {
  return <div dir="ltr"><CodeEditor id={p.id} value={p.value} onChange={p.onChange} readOnly={p.readOnly} fieldtype={p.df.fieldtype} options={p.df.options} label={p.df.label ?? undefined} invalid={p.invalid} /></div>;
}
function MapControl(p: FrappeFieldControlProps) {
  return <GeolocationMap id={p.id} value={p.value} onChange={p.onChange} readOnly={p.readOnly} label={p.df.label ?? undefined} tileUrl={LOCAL_GRID_TILE} attribution="Local grid tile (Showcase) — no map host" center={[24.7136, 46.6753]} zoom={11} height="240px" />;
}
const WITH_CONTROLS = { fieldControls: { Code: CodeControl, JSON: CodeControl, "Markdown Editor": CodeControl, Geolocation: MapControl } };
const NO_CONTROLS = {};

const RECORD_OPTIONS: { value: RecordKey; label: { en: string; ar: string } }[] = [
  { value: "new", label: l("New (unsaved)", "جديد (غير محفوظ)") },
  { value: "draft", label: l("Draft SR-0001", "مسودة SR-0001") },
  { value: "submitted", label: l("Submitted SR-0002", "معتمد SR-0002") },
  { value: "cancelled", label: l("Cancelled SR-0003 (Amend)", "ملغى SR-0003 (تعديل)") },
  { value: "amended", label: l("Amended SR-0003-1", "معدّل SR-0003-1") },
  { value: "workflow", label: l("With a Workflow SR-0004", "مع سير عمل SR-0004") },
];

const DEFAULT_CONFIG: FormConfig = { viewOnly: false, editing: "desk", gridBulkEdit: true, gridParity: true, fieldTypeParity: true, liveCollapsible: true, fieldControls: true };

export function RefFormPage() {
  const tr = useTr();
  const [profile, setProfile, p] = useCanonicalProfile();
  const [state, setState] = React.useState<DataState>("normal");
  const [errorStatus, setErrorStatus] = React.useState<"403" | "500">("403");
  const [saveAnswer, setSaveAnswer] = React.useState<"ok" | "417">("ok");
  const [key, setKey] = React.useState<RecordKey>("draft");
  const [cfg, setCfg] = React.useState<FormConfig>(DEFAULT_CONFIG);
  const set = <K extends keyof FormConfig>(k: K) => (v: FormConfig[K]) => setCfg((c) => ({ ...c, [k]: v }));
  const [alsoSaveOn, setAlsoSaveOn] = React.useState(false);
  const [guardUnload, setGuardUnload] = React.useState(false);
  const site = React.useMemo(
    () => createFormSite({ profile: p, state, errorStatus: errorStatus === "500" ? 500 : 403, saveConflict: saveAnswer === "417", record: key }),
    [p, state, errorStatus, saveAnswer, key],
  );
  const siteKey = `${profile}|${state}|${errorStatus}|${saveAnswer}|${key}`;
  const { log, push, clear } = useLog();
  const [opened, setOpened] = React.useState<string | undefined>(RECORDS[key].name);
  const [dirty, setDirty] = React.useState(false);
  const ctrl = React.useRef<FormController | null>(null);
  const [linkSearch, setLinkSearch] = React.useState(false);
  // a host-side value saved by the form's own Save (alsoSave)
  const [hostNote, setHostNote] = React.useState("Bring the ladder");
  const [hostSaved, setHostSaved] = React.useState("Bring the ladder");
  React.useEffect(() => { setOpened(RECORDS[key].name); setDirty(false); clear(); }, [siteKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const events = React.useMemo<FormEvents>(() => ({
    run_diagnostics: (frm) => { push(`Button run_diagnostics → events.run_diagnostics(frm) on ${frm.docname}`); },
  }), [push]);
  const leave = useLeaveGuard({
    dirty: dirty || (alsoSaveOn && hostNote !== hostSaved),
    save: async () => (ctrl.current ? ctrl.current.save() : false),
    onLeave: (how) => push(`Back to the list → ${how}`),
  });
  const config = { ...cfg, name: opened, alsoSave: alsoSaveOn, guardUnload };

  return (
    <div className="space-y-10">
      <SimulatedBackend />
      <CanonicalControls pageId="ref-form" profile={profile} onProfileChange={setProfile} dataState={state} onDataStateChange={setState}>
        <Choice testId="ref-form-editing" legend={l("Editing", "التعديل")} value={cfg.editing} onChange={set("editing")} options={[
          { value: "desk", label: l("Desk form", "نموذج ديسك") },
          { value: "section", label: l("By section", "حسب القسم") },
          { value: "record", label: l("Whole record", "السجل كاملاً") },
        ]} />
        <PropToggle prop="viewOnly" label={l("Read-only", "للقراءة فقط")} pressed={cfg.viewOnly} onChange={set("viewOnly")} />
        <Choice testId="ref-form-save-answer" legend={l("Save answer", "رد الحفظ")} value={saveAnswer} onChange={setSaveAnswer} options={[
          { value: "ok", label: l("Accepted", "مقبول") }, { value: "417", label: l("417 conflict", "تعارض 417") },
        ]} />
        {state === "error" && (
          <Choice testId="ref-form-error-status" legend={l("Error answer", "رد الخطأ")} value={errorStatus} onChange={setErrorStatus} options={[
            { value: "403", label: l("403 denied", "403 مرفوض") }, { value: "500", label: l("500 server", "500 خادم") },
          ]} />
        )}
      </CanonicalControls>

      <Alert data-testid="ref-form-honest">
        <AlertDescription className="text-xs">
          {tr(l(
            "Not yet unified (owner decisions, ARCH-FV F1–F3, F9): the grid and field-parity opt-ins are off by default in the package although every app switches them on, and no app registers fieldControls; two form designers (FieldDesigner, FormBuilder), two record-editing engines (sectionEdit here, RecordEditSession on #record-page-crm) and three leave prompts still exist side by side.",
            "غير موحّد بعد (قرارات المالك، ARCH-FV F1–F3 و F9): خيارات الجدول وتكافؤ الحقول معطّلة افتراضياً في الحزمة مع أن كل التطبيقات تفعّلها، ولا يسجّل أي تطبيق fieldControls؛ ولا يزال هناك مصمّما نماذج ومحرّكا تعديل سجل وثلاثة تنبيهات مغادرة جنباً إلى جنب."))}
        </AlertDescription>
      </Alert>

      <Section id="ref-form-complete" title={l("A complete Form View", "عرض نموذج كامل")}
        description={l(
          "Service Request is authored to use every common Frappe feature. Pick a record state, then edit, save, submit, cancel and amend; open the ⋯ menu (Print, Email, Duplicate, Rename, Remind Me…) and the Connections tab. Tabs: Details (Link + fetch_from, Select, Date/Datetime/Time, collapsible Escalation with depends_on), Pricing (numbers, Currency, Rating, Color, child table with CSV/paste/reorder, Table MultiSelect, Phone/Email/URL), Notes (Text Editor, Markdown, JSON, Code, permlevel 1), Site (Attach Image, Attach, Signature, Barcode, Geolocation, Icon, Autocomplete, Dynamic Link), More types (Password, Text, Long Int, Read Only, HTML Editor, Button, Image, Page Break, Fold). The data state acts on the document read: a New record still opens.",
          "صُمّم «طلب الخدمة» ليستخدم كل ميزات فرابيه الشائعة. اختر حالة السجل ثم عدّل واحفظ واعتمد وألغِ وعدّل بعد الإلغاء؛ افتح قائمة ⋯ وتبويب الارتباطات. التبويبات: التفاصيل، التسعير، الملاحظات، الموقع، وأنواع أخرى (كلمة مرور، نص، عدد صحيح طويل، للقراءة فقط، محرّر HTML، زر، صورة، فاصل صفحة، طيّ). حالة البيانات تؤثّر في قراءة المستند: السجل الجديد يُفتح دائماً.")}>
        <Choice testId="ref-form-record" legend={l("Record state", "حالة السجل")} value={key} onChange={setKey} options={RECORD_OPTIONS} />
        <div className="flex min-w-0 flex-wrap items-center gap-2 rounded-xl border border-border bg-card/60 p-2" data-testid="ref-form-optins" role="group" aria-label={tr(l("Opt-in props", "خصائص اختيارية"))}>
          <span className="px-1 text-xs font-medium text-muted-foreground">{tr(l("Opt-in props (on in the apps):", "خصائص اختيارية (مفعّلة في التطبيقات):"))}</span>
          <PropToggle prop="gridBulkEdit" pressed={cfg.gridBulkEdit} onChange={set("gridBulkEdit")} hint={l("CSV Download / Upload on allow_bulk_edit tables", "تنزيل / رفع CSV")} />
          <PropToggle prop="gridParity" pressed={cfg.gridParity} onChange={set("gridParity")} hint={l("Paste rows and drag to reorder", "لصق الصفوف والسحب")} />
          <PropToggle prop="fieldTypeParity" pressed={cfg.fieldTypeParity} onChange={set("fieldTypeParity")} hint={l("Copy, JSON check, Markdown / HTML preview, Password Show / Hide", "نسخ، فحص JSON، معاينة، إظهار كلمة المرور")} />
          <PropToggle prop="liveCollapsible" pressed={cfg.liveCollapsible} onChange={set("liveCollapsible")} hint={l("collapsible_depends_on while editing", "الطي الحي")} />
          <PropToggle prop="fieldControls" pressed={cfg.fieldControls} onChange={set("fieldControls")} hint={l("CodeEditor + GeolocationMap registered through FrappeFormServices", "تسجيل محرّر الكود والخريطة")} />
          <PropToggle prop="alsoSave" pressed={alsoSaveOn} onChange={setAlsoSaveOn} hint={l("A host value saved by the form's own Save", "قيمة لدى المضيف يحفظها زر الحفظ")} />
          <PropToggle prop="guardUnload" pressed={guardUnload} onChange={setGuardUnload} hint={l("Ask before closing the tab with unsaved changes", "السؤال قبل إغلاق الصفحة")} />
        </div>
        {alsoSaveOn && (
          <div className="flex min-w-0 flex-wrap items-center gap-2 text-sm" data-testid="ref-form-alsosave">
            <Label htmlFor="ref-form-host-note" className="text-xs">{tr(l("Host field (kept outside the document, saved with it):", "حقل لدى المضيف (خارج المستند، يُحفظ معه):"))}</Label>
            <Input id="ref-form-host-note" value={hostNote} onChange={(e) => setHostNote(e.target.value)} className="h-9 w-full max-w-xs max-md:h-11" />
            <span className="text-xs text-muted-foreground">{tr(l("saved:", "المحفوظ:"))} <span dir="auto">{hostSaved}</span></span>
          </div>
        )}
        <Covers items={[
          ["A-01", l("Every common field type on five tabs (FrappeField per fieldtype); More types holds Password, Text, Long Int, Read Only, HTML Editor, Button, Image, Page Break, Fold", "كل أنواع الحقول على خمسة تبويبات")],
          ["A-02", l("Tabs, sections, columns; Escalation and Technical are collapsible; Escalation opens when Priority = Urgent", "تبويبات وأقسام وأعمدة؛ أقسام قابلة للطي؛ التصعيد يُفتح عند «عاجل»")],
          ["A-03 / A-04", l("Tick Escalated → reason appears and is mandatory; Status On Hold → reason; Priority Low → Customer PO read-only", "علّم «مُصعَّد» → يظهر السبب وإلزامي؛ «معلّق» → سبب؛ «منخفضة» → رقم الطلب للقراءة فقط")],
          ["A-06", l("Change Customer → Customer name and Customer company are fetched (fetch_from)", "غيّر العميل → يُجلب الاسم والشركة تلقائياً")],
          ["A-07", l("Customer link search; type a new name → Create a new Contact (Quick Entry); Advanced Search from the dropdown and the button below", "بحث الرابط؛ إنشاء جهة اتصال (إدخال سريع)؛ البحث المتقدّم")],
          ["A-01 (rc.4)", l("fieldControls on: Code / JSON / Markdown use CodeEditor and Geolocation uses GeolocationMap; off: textareas and a feature list (what the apps run)", "مع fieldControls: محرّر الكود والخريطة؛ بدونها: مربعات نص وقائمة")],
          ["A-08", l("Parts table: add / delete rows, open a row form, Download / Upload CSV (gridBulkEdit), paste and drag (gridParity); cards on a phone", "جدول القطع: إضافة وحذف ونموذج الصف وCSV ولصق وسحب؛ بطاقات على الهاتف")],
          ["A-09 / A-17", l("Save → Submit → read-only except allow_on_submit fields (Update) → Cancel → Amend; Amended SR-0003-1 shows amended_from", "حفظ ← اعتماد ← إلغاء ← تعديل؛ السجل المعدّل")],
          ["A-10", l("With a Workflow: Actions → Approve / Reject (Submit hidden); none under No lifecycle transitions", "مع سير عمل: موافقة / رفض؛ لا شيء دون انتقالات")],
          ["A-11 / A-15", l("Header title (title_field), image (image_field), status pill Not Saved / Draft / Submitted / Cancelled / workflow state", "عنوان الرأس والصورة وحبّة الحالة")],
          ["A-12", l("Custom button Schedule visit + grouped Create menu (toolbarExtra); Button field Run diagnostics → events", "زر مخصّص + قائمة إنشاء؛ زر الحقل ← الأحداث")],
          ["A-13 / A-14 / A-18", l("⋯ menu: Print, Email, Duplicate, Copy, Rename, Delete, Reload, Links, Remind Me, Undo / Redo, New", "قائمة ⋯: طباعة، بريد، نسخ، إعادة تسمية، حذف، تذكير…")],
          ["A-16", l("Connections tab: ToDos linked to SR-0001 with counts", "تبويب الارتباطات بالأعداد")],
          ["D-02 / D-10", l("Clear Subject and Save → missing-fields dialog; Submit / Cancel ask for confirmation", "امسح الموضوع واحفظ ← حوار الحقول الناقصة")],
          ["Data", l("Loading → FormSkeleton; Error → FrappeErrorState (403 without Retry, 500 with Retry; the developer profile sees the traceback); Empty → the record is not found (New still opens); Save answer 417 → the edits stay, Reload offered", "التحميل ← هيكل؛ الخطأ ← حالة الخطأ؛ فارغ ← السجل غير موجود؛ 417 ← تبقى التعديلات مع إعادة التحميل")],
          ["Profiles", l("Read-only: no Save / Submit, fields read-only; Limited fields: Estimated cost and Internal notes absent; Restricted actions: Save but no Submit / Delete", "قراءة فقط: لا حفظ ولا اعتماد؛ حقول محدودة؛ إجراءات مقيّدة")],
          ["Editing", l("Read-only = viewOnly (Submit / Cancel / workflow stay); By section / Whole record = sectionEdit + editScope; another user's change → newer copy (realtime), Reload while dirty; Back to the list → the host's UnsavedChangesDialog", "للقراءة = viewOnly؛ التعديل حسب القسم أو السجل؛ تغيير مستخدم آخر؛ تنبيه المغادرة")],
        ]} />
        <PermissionScope profile={profile} present={FORM_PRESENT[profile]} className="space-y-4">
          <Example title={l("FrappeForm — Service Request", "FrappeForm — طلب الخدمة")} code={configCode(config)} className="p-3 sm:p-6">
            <RefProvider site={site} key={siteKey} extra={{ developerMode: p.developerMode, canSeeTraceback: tracebackRoleCheck() }}>
              <FrappeFormServices value={cfg.fieldControls ? WITH_CONTROLS : NO_CONTROLS}>
                <div data-testid="ref-form" data-form-editing={cfg.editing} data-form-view-only={cfg.viewOnly ? "" : undefined}>
                  <FrappeForm key={`${opened ?? "new"}|${cfg.editing}`} doctype={SR} name={opened} guardUnload={guardUnload}
                    gridBulkEdit={cfg.gridBulkEdit} gridParity={cfg.gridParity} liveCollapsible={cfg.liveCollapsible} fieldTypeParity={cfg.fieldTypeParity}
                    viewOnly={cfg.viewOnly} sectionEdit={cfg.editing !== "desk"} editScope={cfg.editing === "record" ? "record" : "section"}
                    alsoSave={alsoSaveOn ? { dirty: hostNote !== hostSaved, save: async () => { setHostSaved(hostNote); push(`alsoSave.save() → host value "${hostNote}" stored`); } } : undefined}
                    events={events} onDirtyChange={setDirty}
                    toolbarExtra={<CustomActions onLog={push} />} controllerRef={ctrl}
                    menu={{
                      onOpened: (d: FrappeDoc, via) => { push(`${via} → ${d.name} opened in the form (unsaved)`); },
                      onRenamed: (n) => { push(`onRenamed → ${n}`); setOpened(n); },
                      onDeleted: () => { push("onDeleted → the host routes back to the list"); setOpened(undefined); },
                      onCustomize: (href) => push(`onCustomize → ${href} (Desk URL, not opened)`),
                      writeClipboard: async (t) => push(`Copy to Clipboard → ${t.length} characters`),
                      emailProps: { onSent: (r) => push(`email.make → Communication ${r.name} recorded (SIMULATED — nothing sent)`) },
                      onReminderCreated: (r) => push(`Reminder at ${r.remindAt} (SIMULATED)`),
                    }}
                    connections={{ hideWhenEmpty: true, ...simRights(site.transport), onOpenList: (d, f) => push(`Connections → open ${d} list ${JSON.stringify(f)}`), onNew: (d, f) => push(`Connections → new ${d} ${JSON.stringify(f)}`) }}
                    onSaved={(d, a) => { push(`onSaved: ${a} → ${d.name} (docstatus ${String(d.docstatus)})`); if (d.name !== opened) setOpened(String(d.name)); }}
                    onSaveError={(e, a) => { push(`onSaveError: ${a} → ${e instanceof Error ? e.message : String(e)}`); }}
                    onAmended={(d) => { push(`onAmended → ${d.name}`); setOpened(String(d.name)); }}
                  />
                  <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-3">
                    <Button size="sm" variant="outline" className="gap-1.5 max-md:min-h-11" onClick={() => setLinkSearch(true)} data-testid="link-search-open"><Search className="size-4" aria-hidden />{tr(l("Advanced search: Customer", "بحث متقدّم: العميل"))}</Button>
                    <Button size="sm" variant="outline" className="gap-1.5 max-md:min-h-11" disabled={!opened || state !== "normal"} data-testid="ref-form-other-save"
                      onClick={() => { const m = opened ? simulateOtherUserSave(site, opened) : undefined; push(m ? `realtime doc_update → ${opened} modified ${m} by khaled@example.com` : "no stored record"); }}>
                      <RefreshCw className="size-4" aria-hidden />{tr(l("Another user changes this record", "مستخدم آخر يغيّر هذا السجل"))}
                    </Button>
                    <Button size="sm" variant="outline" className="gap-1.5 max-md:min-h-11" onClick={leave.request} data-testid="ref-form-leave">
                      <Undo2 className="size-4 rtl:-scale-x-100" aria-hidden />{tr(l("Back to the list", "العودة إلى القائمة"))}
                    </Button>
                  </div>
                  <FrappeLinkSearchDialog doctype="Contact" open={linkSearch} onOpenChange={setLinkSearch}
                    onSelect={(v) => { ctrl.current?.setValue("customer", v); push(`Advanced search → customer = ${v}`); setLinkSearch(false); }} />
                  {leave.dialog}
                </div>
              </FrappeFormServices>
            </RefProvider>
          </Example>
        </PermissionScope>
        <div className="grid gap-3 lg:grid-cols-2">
          <Readout label={tr(l("Host callbacks:", "استدعاءات المضيف:"))}>{log.length ? log.join("\n") : "—"}</Readout>
          <RequestLog site={site} />
        </div>
      </Section>

      <Section id="ref-form-local" title={l("Standalone fields without a server (FrappeLocalForm)", "حقول مستقلة دون خادم (FrappeLocalForm)")}
        description={l("FrappeField renders one DocField anywhere. FrappeLocalForm is not a form: it is a provider that lets FrappeField (and Link search) run over your own rows, with every server call refused — for mock pages and fields outside a document. Type in Customer: the search runs over three host rows.",
          "FrappeField يعرض حقلاً واحداً في أي مكان. FrappeLocalForm ليس نموذجاً: إنه مزوّد يشغّل FrappeField (وبحث الروابط) على صفوفك أنت، مع رفض كل طلب للخادم. اكتب في «العميل»: البحث يجري على ثلاثة صفوف لدى المضيف.")}>
        <Example code={LOCAL_CODE} className="p-3 sm:p-6"><LocalFieldsDemo /></Example>
      </Section>

      <Section id="ref-form-props" title={l("Props you will use", "الخصائص التي ستستخدمها")}>
        <Props rows={[
          ["doctype / name", "string", l("The DocType and document; no name = new document with Desk defaults (newDocDefaults for route options).", "نوع المستند والمستند؛ دون اسم = مستند جديد بقيم ديسك الافتراضية.")],
          ["menu", "boolean | FrappeFormMenuOptions | ReactNode", l("The ⋯ menu (default on); host callbacks replace built-in wiring (route on Duplicate / New / Rename / Delete); a node replaces the menu.", "قائمة ⋯ (مفعّلة افتراضياً)؛ استدعاءات المضيف تستبدل السلوك المدمج.")],
          ["connections", "boolean | { hideWhenEmpty, canRead, canCreate, onOpenList, onNew }", l("Connections tab from the DocType dashboard; hideWhenEmpty hides it with no linked records; without canRead it fails closed.", "تبويب الارتباطات من لوحة نوع المستند.")],
          ["toolbarExtra / header / aside", "ReactNode", l("Custom buttons, your own header, a side column (for a record page use FrappeRecordPage — #ref-record; FrappeFormSidebar is the Desk-style aside — #desk-form).", "أزرار مخصّصة ورأس خاص وعمود جانبي.")],
          ["gridBulkEdit · gridParity · fieldTypeParity · liveCollapsible", "boolean", l("Opt-ins (default off; the apps switch the first three on in FrappeFormServices): CSV for allow_bulk_edit tables, paste + drag reorder, field-control parity, collapsible_depends_on while editing.", "خيارات اختيارية (معطّلة افتراضياً؛ التطبيقات تفعّل الثلاثة الأولى).")],
          ["viewOnly", "boolean", l("Every field read-only and no Save / Update / Ctrl+S; Submit, Cancel, workflow actions and the menu stay.", "كل الحقول للقراءة ولا حفظ؛ يبقى الاعتماد والإلغاء وسير العمل والقائمة.")],
          ["sectionEdit · editScope", "boolean · \"section\" | \"record\"", l("Read-first forms: each section (or the whole record) reads until Edit.", "نماذج للقراءة أولاً: كل قسم يُقرأ حتى «تعديل».")],
          ["events · controllerRef", "FormEvents · Ref<FormController>", l("Client-Script events (refresh, validate, field changes, Button fields) and the frm API for code outside them.", "أحداث النموذج وواجهة frm.")],
          ["alsoSave", "{ dirty, save }", l("Host changes the form's Save also saves: while dirty the form counts as not saved.", "تغييرات المضيف التي يحفظها زر الحفظ.")],
          ["onSaved · onSaveError · onAmended · onDirtyChange", "callbacks", l("React to Save / Submit / Update / Cancel, failures, amendments and unsaved changes (drive your leave prompt).", "التفاعل مع الحفظ والأخطاء والتعديل والتغييرات غير المحفوظة.")],
          ["guardUnload · realtime", "boolean · RealtimePort", l("Ask before closing the tab (default true); another user's save refreshes a clean form and offers Reload on a dirty one (the provider's port by default).", "السؤال قبل الإغلاق؛ وتحديث النموذج عند حفظ مستخدم آخر.")],
        ]} />
      </Section>

      <Recipe id="ref-form-recipe" importLine={IMPORT_LINE} provider={PROVIDER} minimal={MINIMAL} complete={COMPLETE} />
      <Section id="ref-form-recipe-notes" title={l("What you get, and what you supply", "ما تحصل عليه وما تقدّمه")}>
        <CodeBlock label={l("This page's configuration (follows the toggles)", "إعداد هذه الصفحة (يتبع الخيارات)")} code={configCode(config)} />
        <Props rows={[
          ["Automatic", "FrappeForm", l("Meta, document, docinfo and rights loading; layout, depends_on, mandatory, fetch_from, defaults; Save / Submit / Update / Cancel / Amend with confirmations and Missing Fields; workflow actions; the ⋯ menu; Connections; Quick Entry from Links; Advanced Search; rename; undo / redo; Ctrl+S; loading skeleton and error state; RTL, dark, phone layout.", "تحميل البيانات والحقوق؛ التخطيط والاعتماديات؛ الحفظ والاعتماد والإلغاء؛ سير العمل؛ القائمة؛ الارتباطات؛ الإدخال السريع؛ الهيكل وحالة الخطأ؛ الاتجاه والسمة والهاتف.")],
          ["Opt-in", "props / FrappeFormServices", l("gridBulkEdit, gridParity, fieldTypeParity, liveCollapsible, sectionEdit / editScope, viewOnly, alsoSave, fieldControls (CodeEditor / GeolocationMap from the optional entries, peer deps CodeMirror / Leaflet).", "الخيارات الاختيارية وتسجيل عناصر الحقول.")],
          ["Backend", "Frappe 15 methods", l("getdoctype / getdoc / savedocs / cancel, search_link / validate_link, get_open_count (Connections), workflow transitions, upload_file, print and email methods. A realtime port (FrappeProvider realtime or useFrappeSocketRealtime) for live refresh.", "طرق فرابيه 15 القياسية ومنفذ الوقت الحقيقي للتحديث الحي.")],
          ["Permissions", "FrappeProvider session / boot", l("Supplied by the provider's session (boot): docinfo.permissions decides Save / Submit / Cancel / Delete and permlevel fields; without roles everything is read-only (rule 9). Connections needs canRead / canCreate from the boot. The page never hides a control itself.", "الحقوق من جلسة المزوّد؛ دون أدوار يصبح كل شيء للقراءة فقط.")],
          ["Routing", "callbacks", l("FrappeForm never navigates: route on onSaved (new name), onAmended, menu.onOpened / onRenamed / onDeleted, connections.onOpenList, onOpenFullForm; useUnsavedChangesBlocker + onDirtyChange (or UnsavedChangesDialog) for in-app leaving.", "النموذج لا يتنقّل بنفسه: وجّه من الاستدعاءات.")],
          ["Responsive", "automatic", l("One column on phones, the toolbar's extra actions move to ⋯, child tables become cards with a row sheet, dialogs become bottom sheets, 44 px targets on touch.", "عمود واحد على الهاتف، والإجراءات الإضافية في ⋯، والجداول بطاقات، والحوارات أوراق سفلية.")],
        ]} />
        <div className="grid gap-3 lg:grid-cols-2">
          <CodeBlock label={l("Lower level: FrappeFormView (your own data)", "مستوى أدنى: FrappeFormView (بياناتك)")} code={VIEW_CODE} />
          <CodeBlock label={l("Not Frappe: the generic Form (react-hook-form)", "ليس فرابيه: النموذج العام")} code={GENERIC_FORM_CODE} />
        </div>
        <p className="max-w-3xl text-sm text-muted-foreground">{tr(l(
          "Use FrappeForm for every Frappe document. Use FrappeFormView only when you own the data (pass permissions, or it is read-only); FrappeField with FrappeLocalForm for single fields without a document; the generic Form from @solvfast/ui/form for forms that are not Frappe DocTypes; SayrRecordPage (#ref-sayr) or FrappeForm + aside (#ref-record) for a record page.",
          "استخدم FrappeForm لكل مستند فرابيه؛ و FrappeFormView فقط إذا كانت البيانات لديك؛ و FrappeField مع FrappeLocalForm لحقول مفردة؛ والنموذج العام للنماذج غير فرابيه؛ و SayrRecordPage أو FrappeForm مع aside لصفحة سجل."))}</p>
      </Section>

      <Scenarios host="ref-form" items={FORM_SCENARIOS} />
      <AdvancedExamples id="ref-form-advanced" items={FORM_ADVANCED} title={l("Related components", "مكوّنات ذات صلة")}
        description={l("Field controls, pickers and specialised screens a form uses, each documented on its own.", "عناصر الحقول والمنتقيات والشاشات المتخصّصة، لكلٍّ توثيقه.")} />
    </div>
  );
}
