/**
 * Build an app → Form View: one complete Frappe form (FrappeForm) on the reference DocType Service Request, over the
 * SIMULATED reference site (playground/src/demo/reference-site.ts). Every control is the exported package component.
 */
import * as React from "react";
import { CalendarClock, ChevronDown, Plus, Search } from "lucide-react";
import { Button, DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@ui";
import { FrappeForm, FrappeFormServices, FrappeLinkSearchDialog, type FormController, type FrappeDoc, type FrappeFieldControlProps } from "@ui/frappe";
import "leaflet/dist/leaflet.css";
import "leaflet-draw/dist/leaflet.draw.css";
import { CodeEditor } from "../../../../src/fields/code";
import { GeolocationMap } from "../../../../src/fields/map";
import { LOCAL_GRID_TILE } from "./localTile";
import { SR } from "../../../../playground/src/demo/reference-site";
import { Example, Props, Section } from "../../doc/Doc";
import { l, useTr } from "../../i18n";
import { Picker, Readout } from "../frappe/shared";
import { Covers, RefProvider, RequestLog, SimulatedBackend, simRights, useLog, useRefSite } from "./shared";

type DocKey = "new" | "draft" | "submitted" | "cancelled" | "workflow";
const DOCS: Record<DocKey, { name?: string; workflow?: boolean }> = {
  new: {}, draft: { name: "SR-0001" }, submitted: { name: "SR-0002" }, cancelled: { name: "SR-0003" }, workflow: { name: "SR-0004", workflow: true },
};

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
          <Button size="sm" variant="outline" className="gap-1.5"><Plus className="size-4" aria-hidden />{tr(l("Create", "إنشاء"))}<ChevronDown className="size-3.5" aria-hidden /></Button>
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
const FIELD_CONTROLS = { fieldControls: { Code: CodeControl, JSON: CodeControl, "Markdown Editor": CodeControl, Geolocation: MapControl } };

const CODE = `import { FrappeProvider, FrappeForm } from "@solvfast/ui/frappe";

<FrappeProvider realtime={socketRealtime} onSessionExpired="redirect">
 <FrappeFormServices value={{ fieldControls: { Code: CodeControl, JSON: CodeControl, Geolocation: MapControl } }}>  // optional entries
  <FrappeForm
    doctype="Service Request" name={name}          // omit name → a new document with Desk defaults
    gridBulkEdit gridParity liveCollapsible fieldTypeParity   // rc.3 opt-ins: CSV (allow_bulk_edit), paste + reorder, live collapsible_depends_on, field parity
    toolbarExtra={<><Button>Schedule visit</Button><CreateMenu /></>}
    menu={{ onOpened, onRenamed, onDeleted, onCustomize }}  // the ⋯ menu: Print, Email, Duplicate, Copy, Rename, Delete, Reload, Links, Remind Me, Undo/Redo, New
    connections={{ hideWhenEmpty: true, canRead, canCreate, onOpenList, onNew }} // from boot user.can_read / can_create (fail closed without)
    onSaved={(doc, action) => toast(\`\${action}: \${doc.name}\`)}
  />
</FrappeProvider>`;

export function RefFormPage() {
  const tr = useTr();
  const [key, setKey] = React.useState<DocKey>("draft");
  const doc = DOCS[key];
  const site = useRefSite({ workflow: !!doc.workflow }, [key]);
  const { log, push, clear } = useLog();
  const [opened, setOpened] = React.useState<string | undefined>(doc.name);
  const ctrl = React.useRef<FormController | null>(null);
  const [linkSearch, setLinkSearch] = React.useState(false);
  React.useEffect(() => { setOpened(doc.name); clear(); }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="space-y-10">
      <SimulatedBackend />
      <Section id="ref-form-complete" title={l("A complete Form View", "عرض نموذج كامل")}
        description={l(
          "Service Request is authored to use every common Frappe feature. Pick a document state, then edit, save, submit, cancel and amend; open the ⋯ menu (Print, Email, Duplicate, Rename, Remind Me…) and the Connections tab. Tabs: Details (Link + fetch_from, Select, Date/Datetime/Time, collapsible Escalation with depends_on), Pricing (numbers, Currency, Rating, Color, child table with CSV/paste/reorder, Table MultiSelect, Phone/Email/URL), Notes (Text Editor, Markdown, JSON, Code, permlevel 1), Site (Attach Image, Attach, Signature, Barcode, Geolocation, Icon, Autocomplete, Dynamic Link).",
          "صُمّم «طلب الخدمة» ليستخدم كل ميزات فرابيه الشائعة. اختر حالة المستند ثم عدّل واحفظ واعتمد وألغِ وعدّل بعد الإلغاء؛ افتح قائمة ⋯ (طباعة، بريد، نسخ، إعادة تسمية، تذكير…) وتبويب الارتباطات. التبويبات: التفاصيل (رابط + جلب تلقائي، اختيار، تاريخ/وقت، قسم تصعيد قابل للطي مع depends_on)، التسعير (أرقام، عملة، تقييم، لون، جدول فرعي مع CSV ولصق وإعادة ترتيب، اختيار متعدد، هاتف/بريد/رابط)، الملاحظات (محرّر نص، Markdown، JSON، كود، permlevel 1)، الموقع (صورة، مرفق، توقيع، باركود، موقع جغرافي، أيقونة، إكمال تلقائي، رابط ديناميكي).")}>
        <Picker legend={l("Document", "المستند")} value={key} onChange={setKey} options={[
          { value: "new", label: l("New (unsaved)", "جديد (غير محفوظ)") },
          { value: "draft", label: l("Draft SR-0001", "مسودة SR-0001") },
          { value: "submitted", label: l("Submitted SR-0002", "معتمد SR-0002") },
          { value: "cancelled", label: l("Cancelled SR-0003 (Amend)", "ملغى SR-0003 (تعديل)") },
          { value: "workflow", label: l("With a Workflow SR-0004", "مع سير عمل SR-0004") },
        ]} />
        <Covers items={[
          ["A-01", l("Every common field type on four tabs (FrappeField per fieldtype)", "كل أنواع الحقول الشائعة على أربعة تبويبات")],
          ["A-02", l("Tabs, sections, columns; Escalation and Technical are collapsible; Escalation opens when Priority = Urgent", "تبويبات وأقسام وأعمدة؛ أقسام قابلة للطي؛ التصعيد يُفتح عند «عاجل»")],
          ["A-03 / A-04", l("Tick Escalated → reason appears and is mandatory; Status On Hold → reason; Priority Low → Customer PO read-only", "علّم «مُصعَّد» → يظهر السبب وإلزامي؛ «معلّق» → سبب؛ «منخفضة» → رقم الطلب للقراءة فقط")],
          ["A-06", l("Change Customer → Customer name is fetched (fetch_from)", "غيّر العميل → يُجلب الاسم تلقائياً")],
          ["A-07", l("Customer link search; type a new name → Create a new Contact (Quick Entry)", "بحث الرابط؛ اكتب اسماً جديداً → إنشاء جهة اتصال (إدخال سريع)")],
          ["A-07 (rc.4)", l("Advanced search: FrappeLinkSearchDialog with the target's standard filters; the pick sets Customer", "البحث المتقدّم: الاختيار يضبط العميل")],
          ["A-01 (rc.4)", l("Code / JSON / Markdown use CodeEditor and Geolocation uses GeolocationMap through FormServices.fieldControls (Notes › Technical, Site tab); Customer's dropdown has Advanced Search", "الكود و JSON و Markdown عبر CodeEditor والموقع عبر الخريطة؛ وقائمة العميل فيها «بحث متقدّم»")],
          ["A-08", l("Parts table: add / delete rows, open a row form, Download / Upload CSV, paste, drag to reorder", "جدول القطع: إضافة وحذف ونموذج الصف وتنزيل/رفع CSV ولصق وسحب")],
          ["A-09 / A-17", l("Save → Submit → read-only except allow_on_submit fields (Update) → Cancel → Amend", "حفظ ← اعتماد ← للقراءة فقط عدا حقول allow_on_submit ← إلغاء ← تعديل")],
          ["A-10", l("With a Workflow: Actions → Approve / Reject (Submit hidden)", "مع سير عمل: إجراءات ← موافقة / رفض")],
          ["A-11 / A-15", l("Header title (title_field), image (image_field), status pill Not Saved / Draft / Submitted / Cancelled / workflow state", "عنوان الرأس والصورة وحبّة الحالة")],
          ["A-12", l("Custom button Schedule visit + grouped Create menu (toolbarExtra)", "زر مخصّص + قائمة إنشاء مجمّعة")],
          ["A-13 / A-14 / A-18", l("⋯ menu: Print (format, letter head, preview), Email (template, attachments), Duplicate, Copy, Rename, Delete, Reload, Links, Remind Me, Undo / Redo, New", "قائمة ⋯: طباعة، بريد، نسخ، إعادة تسمية، حذف، تذكير…")],
          ["A-16", l("Connections tab: ToDos linked to SR-0001 with counts", "تبويب الارتباطات بالأعداد")],
          ["D-02 / D-10", l("Clear Subject and Save → missing-fields dialog; Submit / Cancel ask for confirmation", "امسح الموضوع واحفظ ← حوار الحقول الناقصة؛ الاعتماد والإلغاء يطلبان تأكيداً")],
        ]} />
        <Example title={l("FrappeForm — Service Request", "FrappeForm — طلب الخدمة")} code={CODE} className="p-3 sm:p-6">
          <RefProvider site={site} key={key}>
            <FrappeFormServices value={FIELD_CONTROLS}>
            <div data-testid="ref-form">
              <FrappeForm doctype={SR} name={opened} guardUnload={false} gridBulkEdit gridParity liveCollapsible fieldTypeParity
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
                onAmended={(d) => { push(`onAmended → ${d.name}`); setOpened(String(d.name)); }}
              />
              <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-3">
                <Button size="sm" variant="outline" className="gap-1.5" onClick={() => setLinkSearch(true)} data-testid="link-search-open"><Search className="size-4" aria-hidden />{tr(l("Advanced search: Customer", "بحث متقدّم: العميل"))}</Button>
                <span className="text-xs text-muted-foreground">{tr(l("FrappeLinkSearchDialog (rc.4): Desk's link selector — standard filters of the target, More, pick → sets the field.", "FrappeLinkSearchDialog (rc.4): منتقي الروابط في ديسك — مرشحات الهدف، المزيد، الاختيار يضبط الحقل."))}</span>
              </div>
              <FrappeLinkSearchDialog doctype="Contact" open={linkSearch} onOpenChange={setLinkSearch}
                onSelect={(v) => { ctrl.current?.setValue("customer", v); push(`Advanced search → customer = ${v}`); setLinkSearch(false); }} />
            </div>
            </FrappeFormServices>
          </RefProvider>
        </Example>
        <div className="grid gap-3 lg:grid-cols-2">
          <Readout label={tr(l("Host callbacks:", "استدعاءات المضيف:"))}>{log.length ? log.join("\n") : "—"}</Readout>
          <RequestLog site={site} />
        </div>
      </Section>
      <Section title={l("Props you will use", "الخصائص التي ستستخدمها")}>
        <Props rows={[
          ["doctype / name", "string", l("The DocType and document; no name = new document with Desk defaults (newDocDefaults for route options).", "نوع المستند والمستند؛ دون اسم = مستند جديد بقيم ديسك الافتراضية.")],
          ["menu", "boolean | FrappeFormMenuOptions", l("The ⋯ menu (default on); host callbacks replace built-in wiring (route on Duplicate / New / Rename / Delete).", "قائمة ⋯ (مفعّلة افتراضياً)؛ استدعاءات المضيف تستبدل السلوك المدمج.")],
          ["connections", "boolean | { hideWhenEmpty, canRead, canCreate, onOpenList, onNew }", l("Connections tab from the DocType dashboard; hideWhenEmpty (rc.3) hides it with no linked records.", "تبويب الارتباطات من لوحة نوع المستند.")],
          ["toolbarExtra / header / aside", "ReactNode", l("Custom buttons, your own header, a side column (e.g. FrappeFormSidebar).", "أزرار مخصّصة ورأس خاص وعمود جانبي.")],
          ["gridBulkEdit · gridParity · liveCollapsible · fieldTypeParity", "boolean", l("rc.3 opt-ins: CSV for allow_bulk_edit tables, paste + drag reorder, collapsible_depends_on while editing, field-control parity.", "خيارات rc.3: CSV والجداول، اللصق وإعادة الترتيب، الطي الحي، تكافؤ الحقول.")],
          ["sectionEdit · editScope", "boolean · \"section\" | \"record\"", l("Read-first forms: each section (or the whole record) reads until Edit.", "نماذج للقراءة أولاً: كل قسم يُقرأ حتى «تعديل».")],
          ["onSaved · onAmended · onDirtyChange", "callbacks", l("React to Save / Submit / Update / Cancel, amendments and unsaved changes.", "التفاعل مع الحفظ والاعتماد والتعديل والتغييرات غير المحفوظة.")],
        ]} />
      </Section>
    </div>
  );
}
