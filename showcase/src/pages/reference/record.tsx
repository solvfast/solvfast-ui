/**
 * Build an app → Record page: Desk's form layout composed from exported components — FrappeForm (header, status, toolbar,
 * tabs, ⋯ menu) with FrappeFormSidebar in its `aside` (Assigned To, Attachments, Tags, Share, Likes, comment count,
 * created / modified) and the activity below (FrappeTimeline: comments with mentions, communications, versions,
 * assignment logs). SIMULATED reference site.
 */
import * as React from "react";
import { Skeleton } from "@ui";
import { ExternalLink } from "lucide-react";
import { FrappeComments, FrappeForm, FrappeFormSidebar, FrappeSidebarFollowers, FrappeSidebarLikes, FrappeSidebarSeenBy, FrappeSidebarShare, FrappeTimeline, useDoc, useMetaBundle, websiteRoute } from "@ui/frappe";
import { SR } from "../../../../playground/src/demo/reference-site";
import { Example, Section } from "../../doc/Doc";
import { l, useTr } from "../../i18n";
import { Readout } from "../frappe/shared";
import { Covers, RefProvider, RequestLog, SimulatedBackend, useLog, useRefSite } from "./shared";

function Activity({ name }: { name: string }) {
  const tr = useTr();
  const bundle = useMetaBundle(SR);
  const q = useDoc(SR, name);
  if (!q.data || !bundle.data) return <Skeleton className="h-48 w-full" />;
  return (
    <section aria-label={tr(l("Activity", "النشاط"))} className="space-y-3" data-testid="ref-activity">
      <h4 className="text-sm font-semibold text-foreground">{tr(l("Activity", "النشاط"))}</h4>
      <FrappeTimeline doc={q.data.doc} docinfo={q.data.docinfo} bundle={bundle.data} user="Administrator" isSystemManager canDeleteComment showFilters />
    </section>
  );
}

/** The sidebar: FrappeFormSidebar + the rc.4 generic Followed By / Seen By sections + See on Website (websiteRoute). */
function Sidebar({ name }: { name: string }) {
  const tr = useTr();
  const bundle = useMetaBundle(SR);
  const q = useDoc(SR, name);
  const meta = bundle.data?.meta;
  const doc = q.data?.doc;
  const route = websiteRoute(doc, meta);
  return (
    <div className="space-y-4 lg:sticky lg:top-24" data-testid="ref-sidebar">
      {route && (
        <a href={route} onClick={(e) => e.preventDefault()} className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline" data-testid="see-on-website" title={tr(l("The site's web route (not followed in the Showcase)", "مسار الموقع (لا يُتبع في العرض)"))}>
          <ExternalLink className="size-3.5" aria-hidden />{tr(l("See on Website", "عرض على الموقع"))} <span className="font-mono text-[11px] text-muted-foreground" dir="ltr">{route}</span>
        </a>
      )}
      <FrappeFormSidebar doctype={SR} name={name}
        share={<FrappeSidebarShare doctype={SR} name={name} />}
        likes={<FrappeSidebarLikes doctype={SR} name={name} />}
        comments={<FrappeComments doctype={SR} name={name} variant="count" />} />
      <FrappeSidebarFollowers doctype={SR} name={name} user="Administrator" meta={meta} doc={doc} docinfo={q.data?.docinfo} />
      <FrappeSidebarSeenBy doc={doc} meta={meta} docinfo={q.data?.docinfo} />
    </div>
  );
}

const CODE = `<FrappeForm doctype="Service Request" name={name}
  aside={
    <FrappeFormSidebar doctype="Service Request" name={name}
      share={<FrappeSidebarShare doctype="Service Request" name={name} />}
      likes={<FrappeSidebarLikes doctype="Service Request" name={name} />}
      comments={<FrappeComments doctype="Service Request" name={name} variant="count" />} />
    <FrappeSidebarFollowers doctype="Service Request" name={name} user={session.user} meta={meta} doc={doc} docinfo={docinfo} />
    <FrappeSidebarSeenBy doc={doc} meta={meta} docinfo={docinfo} />
    {websiteRoute(doc, meta) && <a href={websiteRoute(doc, meta)}>See on Website</a>}
  } />
<FrappeTimeline doc={doc} docinfo={docinfo} bundle={bundle} user={session.user} showFilters />  // comments, emails, versions, assignments`;

export function RefRecordPage() {
  const tr = useTr();
  const site = useRefSite({}, []);
  const [ready, setReady] = React.useState(false);
  const { log, push } = useLog();
  React.useEffect(() => {
    let live = true;
    setReady(false);
    void site.seedActivity("SR-0001").catch(() => undefined).then(() => { if (live) setReady(true); });
    return () => { live = false; };
  }, [site]);
  const name = "SR-0001";
  return (
    <div className="space-y-10">
      <SimulatedBackend />
      <Section id="ref-record-page" title={l("A complete record page", "صفحة سجل كاملة")}
        description={l(
          "Desk's form page from package components: the header (title_field, image, status pill, Submit, custom buttons, ⋯ menu) and the tabs from FrappeForm; the sidebar (Assigned To, Attachments, Tags, Shared With, Likes, comment count, created / modified) in its aside; the activity timeline below with comments (@mentions), an e-mail Communication, field changes and assignment logs. Per-role behaviour (read-only users, permlevels) is shown in #frappe-form-sidebar and #frappe-permissions.",
          "صفحة نموذج ديسك من مكوّنات الحزمة: الرأس (العنوان والصورة وحبّة الحالة والاعتماد والأزرار المخصّصة وقائمة ⋯) والتبويبات من FrappeForm؛ الشريط الجانبي (مُسنَد إلى، المرفقات، الوسوم، المشاركة، الإعجابات، عدد التعليقات، الإنشاء والتعديل)؛ وسجل النشاط أسفلها مع التعليقات والإشارات ورسالة بريد وتغييرات الحقول وسجلات الإسناد. سلوك الأدوار (القراءة فقط و permlevel) معروض في ‎#frappe-form-sidebar‎ و ‎#frappe-permissions‎.")}>
        <Covers items={[
          ["A-15 / A-11", l("Header: title, image (Change), status pill", "الرأس: العنوان والصورة وحبّة الحالة")],
          ["B-01", l("Assigned To: add (with details), mark Done, remove", "مُسنَد إلى: إضافة مع التفاصيل وإنهاء وإزالة")],
          ["B-02", l("Attachments: upload / Library / Link, remove (max_attachments 5)", "المرفقات: رفع ومكتبة ورابط وحذف")],
          ["B-03", l("Tags: add with suggestions, remove", "الوسوم: إضافة مع اقتراحات وحذف")],
          ["B-04", l("Shared With: Share dialog (Everyone + users, Read / Write / Submit / Share)", "المشاركة: حوار المشاركة")],
          ["B-06", l("Created by / last edited by, relative times", "أنشأه / آخر تعديل")],
          ["B-05 / B-10 / A-19", l("Followed By (Follow / Unfollow), Seen By, See on Website (published route) — generic ./frappe pieces", "المتابعون وشوهد من والعرض على الموقع")],
          ["B-07", l("Like (heart) and liked-by list", "الإعجاب وقائمة المعجبين")],
          ["B-08", l("Timeline: field changes from Version rows, assignment logs, filters", "السجل: تغييرات الحقول وسجلات الإسناد والتصفية")],
          ["B-09", l("Comments with @mentions (edit, delete), an e-mail Communication", "التعليقات مع الإشارات ورسالة بريد")],
          ["G-13", l("Business words only (no DocType / docfield terms) in the sidebar", "كلمات أعمال فقط في الشريط الجانبي")],
        ]} />
        <Example title={l("FrappeForm + FrappeFormSidebar + FrappeTimeline", "FrappeForm + FrappeFormSidebar + FrappeTimeline")} code={CODE} className="p-3 sm:p-6">
          {!ready ? <Skeleton className="h-96 w-full" /> : (
            <RefProvider site={site}>
              <div className="space-y-8" data-testid="ref-record">
                <FrappeForm doctype={SR} name={name} guardUnload={false}
                  onSaved={(d, a) => push(`onSaved: ${a} → ${d.name}`)}
                  menu={{ onDeleted: () => push("onDeleted → route back"), onRenamed: (n) => push(`onRenamed → ${n}`) }}
                  aside={<Sidebar name={name} />} />
                <Activity name={name} />
              </div>
            </RefProvider>
          )}
        </Example>
        <div className="grid gap-3 lg:grid-cols-2">
          <Readout label={tr(l("Host callbacks:", "استدعاءات المضيف:"))}>{log.length ? log.join("\n") : "—"}</Readout>
          <RequestLog site={site} filter={(m) => !m.includes("getdoctype")} />
        </div>
      </Section>
    </div>
  );
}
