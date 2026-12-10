/**
 * Record Page, "Frappe record" variant: Desk's form page composed from `@solvfast/ui/frappe` — FrappeForm (header,
 * status, toolbar, tabs, ⋯ menu, Connections, Frappe Workflow actions) with FrappeFormSidebar + Followed By + Seen By +
 * See on Website in its `aside`, and FrappeTimeline below. Every right comes from the simulated server (the session
 * user and its DocPerm rows): the user, System Manager and "may delete comments" are read from it, never assumed.
 */
import * as React from "react";
import { Skeleton, type FormSidebarSectionId } from "@ui";
import { ExternalLink } from "lucide-react";
import {
  FrappeComments, FrappeForm, FrappeFormSidebar, FrappeRecordPage, DEFAULT_FRAPPE_RECORD_SECTIONS, FrappeSidebarFollowers, FrappeSidebarLikes, FrappeSidebarSeenBy, FrappeSidebarShare,
  FrappeTimeline, useDoc, useFrappeSettings, useMetaBundle, websiteRoute, type FrappeDoc, type FrappeRecordSectionId,
} from "@ui/frappe";
import { l, useTr } from "../../../i18n";
import { RefProvider, simRights } from "../shared";
import { seedRecordActivity, SR, type FrappeRecordChoice, type FrappeRecordName } from "./sites";
import type { RefSite } from "../../../../../playground/src/demo/reference-site";
import type { DataState } from "../../../demos/canonical";

export type ConnectionsMode = "off" | "on" | "hide-empty";
export type EditMode = "always" | "section" | "record";

export interface FrappeRecordOptions {
  /** The Desk-style page: a saved record per docstatus. The canonical binding also offers "new". */
  record: FrappeRecordChoice;
  editMode: EditMode;
  /** FrappeFormSidebar `sections` (undefined = Desk's full order). */
  sections?: readonly FormSidebarSectionId[];
  /** FrappeTimeline `showFilters`. */
  timelineFilters: boolean;
  connections: ConnectionsMode;
  /** Desk-style page: FrappeForm / FrappeFormView `phoneAside` (default "stack"; "sheet" = the 0.12.0 opt-in Details sheet). */
  phoneAside?: "stack" | "sheet";
  /** Canonical binding: FrappeRecordPage `sections.sections` (undefined = DEFAULT_FRAPPE_RECORD_SECTIONS). */
  railSections?: readonly FrappeRecordSectionId[];
  /** Canonical binding: FrappeRecordPage `customize` (default true). */
  customize?: boolean;
}

function useSessionUser() {
  const { session } = useFrappeSettings();
  return { user: session?.user ?? "Guest", isSystemManager: !!session?.roles?.includes("System Manager") };
}

/** The activity below the form: FrappeTimeline (comments with @mentions, e-mail, versions, assignment logs). */
function Activity({ name, showFilters, canDeleteComment }: { name: string; showFilters: boolean; canDeleteComment: boolean }) {
  const tr = useTr();
  const bundle = useMetaBundle(SR);
  const q = useDoc(SR, name);
  const { user, isSystemManager } = useSessionUser();
  // a failed read is shown once, by FrappeForm's error state above
  if (q.isError || bundle.isError) return null;
  if (!q.data || !bundle.data) return <Skeleton className="h-48 w-full" />;
  return (
    <section aria-label={tr(l("Activity", "النشاط"))} className="space-y-3" data-testid="ref-activity">
      <h4 className="text-sm font-semibold text-foreground">{tr(l("Activity", "النشاط"))}</h4>
      <FrappeTimeline doc={q.data.doc} docinfo={q.data.docinfo} bundle={bundle.data} user={user} isSystemManager={isSystemManager} canDeleteComment={canDeleteComment} showFilters={showFilters} />
    </section>
  );
}

/** The sidebar: FrappeFormSidebar (with the Share / Likes / comment-count slots) + Followed By / Seen By + See on Website. */
function Sidebar({ name, sections }: { name: string; sections?: readonly FormSidebarSectionId[] }) {
  const tr = useTr();
  const bundle = useMetaBundle(SR);
  const q = useDoc(SR, name);
  const { user } = useSessionUser();
  const meta = bundle.data?.meta;
  const doc = q.data?.doc;
  const route = websiteRoute(doc, meta);
  return (
    <div className="space-y-4 lg:sticky lg:top-24" data-testid="ref-sidebar">
      {route && (
        <a href={route} onClick={(e) => e.preventDefault()} className="inline-flex min-h-11 items-center gap-1.5 text-xs font-medium text-primary hover:underline md:min-h-0" data-testid="see-on-website" title={tr(l("The site's web route (not followed in the Showcase)", "مسار الموقع (لا يُتبع في العرض)"))}>
          <ExternalLink className="size-3.5" aria-hidden />{tr(l("See on Website", "عرض على الموقع"))} <span className="font-mono text-[11px] text-muted-foreground" dir="ltr">{route}</span>
        </a>
      )}
      <FrappeFormSidebar doctype={SR} name={name} sections={sections}
        share={<FrappeSidebarShare doctype={SR} name={name} />}
        likes={<FrappeSidebarLikes doctype={SR} name={name} />}
        comments={<FrappeComments doctype={SR} name={name} variant="count" />} />
      <FrappeSidebarFollowers doctype={SR} name={name} user={user} meta={meta} doc={doc} docinfo={q.data?.docinfo} />
      <FrappeSidebarSeenBy doc={doc} meta={meta} docinfo={q.data?.docinfo} />
    </div>
  );
}

export function FrappeRecordDemo({ site, state, options, push }: { site: RefSite; state: DataState; options: FrappeRecordOptions; push: (line: string) => void }) {
  const { editMode, sections, timelineFilters, connections } = options;
  const record: FrappeRecordName = options.record === "new" ? "SR-0001" : options.record;
  // Normal: the record's activity is sent to the simulated server first (as the profile's user). Loading / Error: the
  // components meet the slow or failing server at once (their own skeleton / error state). Empty: nothing is seeded.
  const [ready, setReady] = React.useState(state !== "normal");
  React.useEffect(() => {
    if (state !== "normal") { setReady(true); return; }
    let live = true;
    setReady(false);
    void seedRecordActivity(site, record).then(() => { if (live) setReady(true); });
    return () => { live = false; };
  }, [site, state, record]);
  const rights = simRights(site.transport);
  const conn = connections === "off" ? false : connections === "hide-empty" ? { hideWhenEmpty: true, ...rights } : { ...rights };
  const canDeleteComment = site.transport.permissions ? site.transport.permissions.hasPermission("Comment", "delete") : true;
  if (!ready) return <Skeleton className="h-96 w-full" />;
  return (
    <RefProvider site={site}>
      <div className="space-y-8" data-testid="ref-record" data-record-variant="desk" data-record-name={record}>
        <FrappeForm key={record} doctype={SR} name={record} guardUnload={false} phoneAside={options.phoneAside === "sheet" ? "sheet" : undefined}
          sectionEdit={editMode !== "always"} editScope={editMode === "record" ? "record" : undefined}
          connections={conn}
          onSaved={(d: FrappeDoc, a) => push(`onSaved: ${a} → ${d.name}`)}
          menu={{ onDeleted: () => push("onDeleted → route back"), onRenamed: (n) => push(`onRenamed → ${n}`) }}
          aside={<Sidebar name={record} sections={sections} />} />
        <Activity name={record} showFilters={timelineFilters} canDeleteComment={canDeleteComment} />
      </div>
    </RefProvider>
  );
}

/** The canonical Frappe binding (`#ref-record`): `FrappeRecordPage` — one toolbar, the canonical rail, card sections, glass,
 *  the rail in a Details sheet on phones — on the simulated server (a new document: no name, no rail until saved). */
export function FrappeRecordPageDemo({ site, state, options, push }: { site: RefSite; state: DataState; options: FrappeRecordOptions; push: (line: string) => void }) {
  const { record, editMode, connections } = options;
  const isNew = record === "new";
  const [ready, setReady] = React.useState(state !== "normal" || isNew);
  React.useEffect(() => {
    if (state !== "normal" || isNew) { setReady(true); return; }
    let live = true;
    setReady(false);
    void seedRecordActivity(site, record).then(() => { if (live) setReady(true); });
    return () => { live = false; };
  }, [site, state, record, isNew]);
  const tr = useTr();
  const rights = simRights(site.transport);
  const conn = connections === "off" ? false : connections === "hide-empty" ? { hideWhenEmpty: true, ...rights } : { ...rights };
  if (!ready) return <Skeleton className="h-96 w-full" />;
  return (
    <RefProvider site={site}>
      <div data-testid="ref-record" data-record-variant="frappe" data-record-name={record}>
        <FrappeRecordPage key={record} doctype={SR} name={isNew ? undefined : record} guardUnload={false}
          viewFirst={editMode !== "always"} editScope={editMode === "record" ? "record" : undefined}
          connections={conn}
          onBack={() => push("onBack → the list")} backLabel={tr(l("Service Requests", "طلبات الخدمة"))}
          sections={{ sections: options.railSections ?? [...DEFAULT_FRAPPE_RECORD_SECTIONS, "followers", "seen", "likes"] }}
          customize={options.customize}
          railStorageKey="sfui-showcase-frappe-rail"
          notify={(m) => push(`notify: ${m}`)}
          onSaved={(d: FrappeDoc, a) => push(`onSaved: ${a} → ${d.name}`)}
          menu={{ onDeleted: () => push("onDeleted → route back"), onRenamed: (n) => push(`onRenamed → ${n}`) }} />
      </div>
    </RefProvider>
  );
}
