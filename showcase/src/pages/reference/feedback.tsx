/**
 * Build an app → Feedback & errors (D-01..D-13): server refusals as Desk's dialogs by error KIND (createRefusalDialogs),
 * the error state with the role-gated traceback, toasts, confirmations, publish_progress and session expiry — all over the
 * SIMULATED reference site. The refusals are answers the simulator was told to give (labelled), not real server rules.
 */
import * as React from "react";
import { useMutation } from "@tanstack/react-query";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
  Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@ui";
import { toast } from "@ui/toast";
import {
  FrappeError, FrappeErrorState, FrappeForm, FrappeProgressDialog, createRefusalDialogs, toFrappeError, tracebackRoleCheck, useFrappeApi, useFrappeMessages,
} from "@ui/frappe";
import { SR } from "../../../../playground/src/demo/reference-site";
import { Example, Section } from "../../doc/Doc";
import { l, useTr, type L } from "../../i18n";
import { Picker, Readout } from "../frappe/shared";
import { Covers, RefProvider, SimulatedBackend, useLog, useRefSite } from "./shared";

const msgs = (message: string, title?: string) => JSON.stringify([JSON.stringify({ message, indicator: "red", raise_exception: 1, ...(title ? { title } : {}) })]);
const TRACE = "Traceback (most recent call last):\n  File \"apps/frappe/frappe/app.py\", line 114, in application\n    response = frappe.api.handle(request)\n  File \"apps/service_desk/service_desk/doctype/service_request/service_request.py\", line 42, in validate\n    frappe.throw(_(\"Estimated cost exceeds the approval limit\"))\nfrappe.exceptions.ValidationError: Estimated cost exceeds the approval limit";

/** The refusals the simulated server is told to give (exc_type + status + message), one button each. */
const REFUSALS: { id: string; label: L; status: number; body: Record<string, unknown> }[] = [
  { id: "D-01", label: l("Validation (frappe.throw)", "تحقّق (frappe.throw)"), status: 417, body: { exc_type: "ValidationError", _server_messages: msgs("Estimated cost exceeds the approval limit of SAR 10,000.", "Approval needed") } },
  { id: "D-02", label: l("Missing mandatory fields", "حقول إلزامية ناقصة"), status: 417, body: { exc_type: "MandatoryError", _server_messages: msgs("Error: Value missing for Service Request: Customer, Subject", "Missing Fields") } },
  { id: "D-03", label: l("Permission denied (403)", "غير مسموح (403)"), status: 403, body: { exc_type: "PermissionError", _server_messages: msgs("You do not have enough permissions to complete the action") } },
  { id: "D-04", label: l("Could not find (link)", "تعذّر العثور (رابط)"), status: 417, body: { exc_type: "LinkValidationError", _server_messages: msgs("Could not find Customer: Acme Holdings") } },
  { id: "D-05", label: l("Modified after you opened it", "عُدّل بعد فتحك له"), status: 417, body: { exc_type: "TimestampMismatchError", _server_messages: msgs("Error: Document has been modified after you have opened it (2026-11-30 09:12:44, 2026-11-30 09:10:02). Please refresh to get the latest document.") } },
  { id: "D-06", label: l("Duplicate entry", "إدخال مكرّر"), status: 409, body: { exc_type: "DuplicateEntryError", _server_messages: msgs("Service Request SR-0001 already exists", "Duplicate Name") } },
  { id: "D-07", label: l("Linked — cannot delete", "مرتبط — لا يمكن الحذف"), status: 417, body: { exc_type: "LinkExistsError", _server_messages: msgs("Cannot delete or cancel because Service Request <a href=\"/app/service-request/SR-0001\">SR-0001</a> is linked with ToDo <a href=\"/app/todo/TD-SR-1\">TD-SR-1</a>") } },
];

const refusals = createRefusalDialogs({ labels: (rtl): Record<string, string> => (rtl ? { "Service Request": "طلب الخدمة", ToDo: "مهمة" } : {}) });

function RefusalButtons({ onLog }: { onLog: (s: string) => void }) {
  const tr = useTr();
  const api = useFrappeApi();
  const run = async (r: (typeof REFUSALS)[number]) => {
    try { await api.call(`showcase.demo.refuse_${r.id.toLowerCase().replace("-", "_")}`, {}); }
    catch (e) {
      const kind = e instanceof FrappeError ? e.kind : "?";
      refusals.notify(e, () => toast.error(tr(l("Something went wrong — try again", "حدث خطأ — حاول مجدداً"))));
      onLog(`${r.id} → kind "${kind}" → ${refusals.shownInDialog(e) ? "dialog" : "toast"}`);
    }
  };
  return (
    <div className="flex flex-wrap gap-2" data-testid="refusal-buttons">
      {REFUSALS.map((r) => (
        <Button key={r.id} size="sm" variant="outline" onClick={() => void run(r)}><span className="font-mono text-[11px] text-muted-foreground" dir="ltr">{r.id}</span>{tr(r.label)}</Button>
      ))}
      <Button size="sm" variant="outline" onClick={() => void api.call("showcase.demo.refuse_network", {}).catch((e) => { refusals.notify(e, () => toast.error(tr(l("Network error — the change was not saved. Retry.", "خطأ في الشبكة — لم يُحفظ التغيير. أعد المحاولة.")))); onLog("network → transient → toast (not a dialog)"); })}>
        {tr(l("Network error (transient)", "خطأ شبكة (عابر)"))}
      </Button>
    </div>
  );
}

function SessionProbe({ onLog }: { onLog: (s: string) => void }) {
  const tr = useTr();
  const api = useFrappeApi();
  const m = useMutation({ mutationFn: () => api.call("showcase.demo.session_check", {}) });
  return <Button size="sm" variant="outline" onClick={() => { onLog("request → 401 session_expired"); m.mutate(); }}>{tr(l("Make a request after the session expired", "أرسل طلباً بعد انتهاء الجلسة"))}</Button>;
}

export function RefFeedbackPage() {
  const tr = useTr();
  const handlers = React.useMemo(() => Object.fromEntries([
    ...REFUSALS.map((r) => [`showcase.demo.refuse_${r.id.toLowerCase().replace("-", "_")}`, () => { throw toFrappeError(r.status, r.body); }]),
    ["showcase.demo.refuse_network", () => { throw toFrappeError(0, {}); }],
    // a successful answer carrying Desk's alert (frappe.msgprint(..., alert=1) / show_alert): the provider shows it
    ["showcase.demo.save_with_alert", () => ({ message: null, _server_messages: JSON.stringify([JSON.stringify({ message: "Saved — the customer was notified", alert: 1, indicator: "green" })]) })],
  ]), []);
  const site = useRefSite({ handlers }, []);
  const { log, push } = useLog();
  const [viewer, setViewer] = React.useState<"sm" | "user">("sm");
  const [devMode, setDevMode] = React.useState<"on" | "off">("on");
  const [expired, setExpired] = React.useState(false);
  const [confirm, setConfirm] = React.useState(false);
  const onExpired = React.useCallback(() => setExpired(true), []);
  const traceError = React.useMemo(() => toFrappeError(417, { exc_type: "ValidationError", exc: JSON.stringify([TRACE]), _server_messages: msgs("Estimated cost exceeds the approval limit") }), []);
  const progress = () => {
    let p = 0;
    const id = window.setInterval(() => {
      p += 20;
      site.realtime.emit("progress", { percent: p, title: tr(l("Generating 12 service reports", "إنشاء 12 تقرير خدمة")), description: `${p / 20 * 2} / 10` });
      if (p >= 100) window.clearInterval(id);
    }, 600);
    push("realtime progress events 20 % → 100 % (publish_progress)");
  };
  return (
    <div className="space-y-10">
      <SimulatedBackend note={l("Each refusal is an answer the in-browser simulator was told to give (exc_type + HTTP status + message); the DS decides dialog vs toast from the error kind. L3 — not real-backend verification.", "كل رفض هو جواب طُلب من المحاكي داخل المتصفّح (exc_type + رمز HTTP + رسالة)؛ ونظام التصميم يقرّر الحوار أو التنبيه من نوع الخطأ. المستوى L3 — ليس تحققاً حقيقياً.")} />
      <Covers items={[
        ["D-01..D-07", l("Blocking refusals → Desk's message dialog by error kind; DocType names read as business names (AR)", "الرفض المانع ← حوار الرسائل بحسب نوع الخطأ")],
        ["D-08", l("Traceback: only with developer mode AND an authorized role (System Manager)", "التتبّع: فقط في وضع المطوّر ولدور مخوّل")],
        ["D-09", l("Toasts for success and transient errors", "تنبيهات للنجاح والأخطاء العابرة")],
        ["D-10", l("Confirmation before a destructive action", "تأكيد قبل الإجراء المدمّر")],
        ["D-12", l("publish_progress → FrappeProgressDialog", "تقدّم الخادم ← حوار التقدّم")],
        ["D-13", l("Session expired → the app's login prompt (onSessionExpired), once per burst", "انتهاء الجلسة ← طلب تسجيل الدخول")],
        ["D-02 / D-05", l("In a form: the missing-fields dialog with field marks; a save conflict keeps edits and offers Reload", "في النموذج: الحقول الناقصة وتعارض الحفظ")],
      ]} />
      <RefProvider site={site} extra={{ onSessionExpired: onExpired }}>
          <Section id="ref-feedback-refusals" title={l("Server refusals → dialogs by kind", "رفض الخادم ← حوارات بحسب النوع")}
            description={l("createRefusalDialogs() once per app; mount <RefusalBridge /> under the FrappeProvider; in a catch call notify(e, fallback). Blocking kinds (validation, mandatory, link, duplicate, timestamp, permission, not found) open the dialog; transient ones go to your fallback (a toast).", "أنشئ createRefusalDialogs() مرة واحدة؛ ركّب <RefusalBridge /> تحت FrappeProvider؛ وفي catch استدعِ notify(e, fallback). الأنواع المانعة تفتح الحوار والعابرة تذهب إلى البديل (تنبيه).")}>
            <Example code={`const refusals = createRefusalDialogs({ labels: { "Service Request": "طلب الخدمة" } });
<FrappeProvider …><refusals.RefusalBridge />…</FrappeProvider>
try { await api.call("…") } catch (e) { refusals.notify(e, () => toast.error("Try again")) }
const api2 = refusals.withRefusalDialogs(api);   // the package's own saves / deletes open the dialog too`}>
              <refusals.RefusalBridge />
              <RefusalButtons onLog={push} />
            </Example>
          </Section>
          <Section id="ref-feedback-traceback" title={l("Error state and the developer traceback", "حالة الخطأ وتتبّع المطوّر")}
            description={l("FrappeErrorState renders one state per error kind. \"Show traceback\" appears only when the site is in developer mode AND the viewer passes canSeeTraceback (tracebackRoleCheck: System Manager by default; apps add their admin role) AND the server sent a traceback.", "يعرض FrappeErrorState حالة لكل نوع خطأ. يظهر «عرض التتبّع» فقط في وضع المطوّر ولمشاهد مخوّل وعندما يرسل الخادم تتبّعاً.")}>
            <div className="flex flex-wrap gap-4">
              <Picker legend={l("Viewer", "المشاهد")} value={viewer} onChange={setViewer} options={[{ value: "sm", label: l("System Manager", "مدير النظام") }, { value: "user", label: l("Support User", "مستخدم الدعم") }]} />
              <Picker legend={l("Developer mode", "وضع المطوّر")} value={devMode} onChange={setDevMode} options={[{ value: "on", label: l("On", "مفعّل") }, { value: "off", label: l("Off", "معطّل") }]} />
            </div>
            <Example code={`<FrappeProvider developerMode={boot.developer_mode} canSeeTraceback={tracebackRoleCheck(["System Manager", "Sayr Platform Administrator"])} …>
<FrappeErrorState error={error} onRetry={retry} />`}>
              <RefProvider site={site} key={viewer + devMode} user={viewer === "sm" ? "Administrator" : "omar@example.com"} fullName={viewer === "sm" ? "Administrator" : "Omar Q"} roles={viewer === "sm" ? ["System Manager", "All"] : ["Support User", "All"]}
                extra={{ developerMode: devMode === "on", canSeeTraceback: tracebackRoleCheck() }}>
                <TracebackHost error={traceError} />
              </RefProvider>
            </Example>
          </Section>
          <Section id="ref-feedback-toast" title={l("Toasts, confirmations, progress, session expiry", "التنبيهات والتأكيد والتقدّم وانتهاء الجلسة")}>
            <Example code={`toast.success("Saved")                                    // @solvfast/ui/toast, one <Toaster /> in the app
<AlertDialog>…</AlertDialog>                                // destructive actions (a bottom sheet on phones)
<FrappeProgressDialog />                                    // opens on the server's "progress" events
<FrappeProvider onSessionExpired={(e) => openLoginPrompt()} />   // or "redirect" → /login?redirect-to=…`}>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" onClick={() => { toast.success(tr(l("Saved SR-0001", "تم حفظ SR-0001"))); push("toast.success"); }}>{tr(l("Success toast", "تنبيه نجاح"))}</Button>
                <Button size="sm" variant="destructive" onClick={() => setConfirm(true)}>{tr(l("Delete SR-0007…", "حذف SR-0007…"))}</Button>
                <Button size="sm" variant="outline" onClick={progress}>{tr(l("Run a background job", "تشغيل مهمة خلفية"))}</Button>
                <SessionProbe onLog={push} />
              </div>
              <FrappeProgressDialog />
            </Example>
          </Section>
          <Section id="ref-feedback-save" title={l("Save feedback: the \"Saved\" alert", "تغذية الحفظ: تنبيه «تم الحفظ»")}
            description={l("Desk shows a short green alert after a save. The provider's message host shows the alerts the server sends with a response (msgprint alert=1), and useFrappeMessages().alert() is the host app's own call — e.g. from FrappeForm's onSaved. Change a field and Save, or ask the server for an alert.",
              "يعرض ديسك تنبيهاً أخضر قصيراً بعد الحفظ. يعرض مضيف الرسائل التنبيهات التي يرسلها الخادم مع الاستجابة، و useFrappeMessages().alert() هو استدعاء التطبيق نفسه — مثلاً من onSaved في FrappeForm. غيّر حقلاً واحفظ، أو اطلب تنبيهاً من الخادم.")}>
            <Example code={`const messages = useFrappeMessages();
<FrappeForm doctype="Service Request" name={name} onSaved={(doc) => messages.alert(\`Saved \${doc.name}\`)} />
// a response with _server_messages [{ message, alert: 1 }] shows as the same alert (FrappeProvider's message host)`}>
              <SaveFeedback onLog={push} />
            </Example>
          </Section>
          <Section id="ref-feedback-form" title={l("In a form: missing fields and a save conflict", "في النموذج: الحقول الناقصة وتعارض الحفظ")}
            description={l("Clear Subject and Save → the missing-fields dialog marks the field. Then pick \"Conflict\" and Save → the 417 keeps your edits and offers Reload.", "امسح الموضوع واحفظ ← حوار الحقول الناقصة. ثم اختر «تعارض» واحفظ ← يبقي 417 تعديلاتك ويعرض إعادة التحميل.")}>
            <ConflictForm />
          </Section>
      </RefProvider>
      <AlertDialog open={confirm} onOpenChange={setConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tr(l("Delete SR-0007 permanently?", "حذف SR-0007 نهائياً؟"))}</AlertDialogTitle>
            <AlertDialogDescription>{tr(l("This cannot be undone.", "لا يمكن التراجع عن ذلك."))}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tr(l("Cancel", "إلغاء"))}</AlertDialogCancel>
            <AlertDialogAction onClick={() => { toast.success(tr(l("Deleted (SIMULATED)", "حُذف (محاكاة)"))); push("confirmed delete"); }}>{tr(l("Delete", "حذف"))}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      <Dialog open={expired} onOpenChange={setExpired}>
        <DialogContent data-testid="session-expired">
          <DialogHeader>
            <DialogTitle>{tr(l("Your session has expired", "انتهت جلستك"))}</DialogTitle>
            <DialogDescription>{tr(l("Log in again to continue; your unsaved changes stay on this page.", "سجّل الدخول مجدداً للمتابعة؛ تبقى تغييراتك غير المحفوظة في هذه الصفحة."))}</DialogDescription>
          </DialogHeader>
          <DialogFooter><Button onClick={() => { setExpired(false); push("login → /login?redirect-to=… (not followed in the Showcase)"); }}>{tr(l("Log in", "تسجيل الدخول"))}</Button></DialogFooter>
        </DialogContent>
      </Dialog>
      <Readout label={tr(l("What happened:", "ما حدث:"))}>{log.length ? log.join("\n") : "—"}</Readout>
    </div>
  );
}

function SaveFeedback({ onLog }: { onLog: (s: string) => void }) {
  const tr = useTr();
  const messages = useFrappeMessages();
  const api = useFrappeApi();
  return (
    <div className="space-y-3" data-testid="save-feedback">
      <Button size="sm" variant="outline" onClick={() => void api.call("showcase.demo.save_with_alert", {}).then(() => onLog("server answered with an alert (msgprint alert=1) → the alert region"))}>{tr(l("Server sends a \"Saved\" alert", "الخادم يرسل تنبيه «تم الحفظ»"))}</Button>
      <FrappeForm doctype={SR} name="SR-0007" guardUnload={false} menu={false}
        onSaved={(d) => { messages.alert?.(tr(l(`Saved ${String(d.name)}`, `تم حفظ ${String(d.name)}`))); onLog(`onSaved → messages.alert("Saved ${String(d.name)}")`); }} />
    </div>
  );
}

function TracebackHost({ error }: { error: FrappeError }) {
  return <div data-testid="traceback-host"><FrappeErrorState error={error} onRetry={() => undefined} /></div>;
}

function ConflictForm() {
  const [mode, setMode] = React.useState<"normal" | "conflict">("normal");
  const handlers = React.useMemo((): Record<string, () => never> => (mode === "conflict" ? {
    "frappe.desk.form.save.savedocs": () => { throw toFrappeError(417, { exc_type: "TimestampMismatchError", _server_messages: msgs("Error: Document has been modified after you have opened it. Please refresh to get the latest document.") }); },
  } : {}), [mode]);
  const site = useRefSite({ handlers }, [mode]);
  return (
    <>
      <Picker legend={l("Next save", "الحفظ التالي")} value={mode} onChange={setMode} options={[{ value: "normal", label: l("Normal", "عادي") }, { value: "conflict", label: l("Conflict (417)", "تعارض (417)") }]} />
      <Example className="p-3 sm:p-6">
        <RefProvider site={site} key={mode}><FrappeForm doctype={SR} name="SR-0005" guardUnload={false} menu={false} /></RefProvider>
      </Example>
    </>
  );
}
