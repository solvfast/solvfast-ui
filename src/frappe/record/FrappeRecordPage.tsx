/**
 * 0.12.0 (P1 record foundation, D1/D2) — FrappeRecordPage: a Frappe record as the canonical record page. A thin
 * composition, no engine of its own:
 *  - the frame is the core `RecordPage` (one full-width toolbar: Back at the start; on phones Back · Details · actions with
 *    ⋯ last; the 3 + 1 grid; the rail in a Details bottom sheet on phones; glass surfaces);
 *  - the header is `RecordHeaderCard variant="page"` filled from meta and doc (`useFrappeRecordHeader`: title_field,
 *    image_field, the status indicator, optional facts / chips / line / actions);
 *  - the body is the Frappe form engine (`FrappeForm`): its toolbar controls (state indicator, Save / Submit / Update /
 *    Cancel / Amend, Edit, workflow Actions, custom buttons, the ⋯ menu) are drawn INTO the frame's toolbar
 *    (`FrappeFormView toolbarContainer`) — the same controls, the same save pipeline, never a second copy; every section
 *    is a CRM card (`sectionStyle="card"`, D5) that reads first with its own Edit (`viewFirst`, default on since
 *    0.12.0-record.2 — the CRM record's view-first cards; `viewFirst={false}` keeps every field editable);
 *  - the rail is the core `RecordRail` (the CRM look) over `useFrappeRecordSections` (Lifecycle, Assignment, Comments,
 *    Attachments, Tags, Shared With …), hidden sections kept per DocType (`sf-record-rail:<doctype>`);
 *  - the page tabs About · History (+ the app's) are a `RecordTabs` bar above the form; another tab's panel replaces the
 *    form's fields while the form stays mounted (its edits kept).
 * Permissions fail closed: the form and the leaves use the user's rights as `usePermissions` knows them (`permitted`,
 * `known`); a known refusal shows as the provider's `deniedControls` says (disabled with the reason by default).
 */
import * as React from "react";
import { ExternalLink, FileText, History, Link2, UsersRound } from "lucide-react";
import { RecordPage, RecordTabs, type RecordPageProps, type RecordPageSurface } from "../../record/RecordPage";
import { RecordHeaderCard, RecordHeaderIcon, type RecordHeaderCardProps, type RecordHeaderFact } from "../../record/RecordHeaderCard";
import { RecordRail, recordRailStorageName, useRecordRailHidden, type RecordRailSectionDef } from "../../record/RecordRail";
import { initials } from "../../record/format";
import { Badge } from "../../primitives/badge";
import { Skeleton } from "../../primitives/skeleton";
import { useShellCrumb } from "../../primitives/shell-crumb";
import { interpolate } from "../../fields/FieldShell";
import { htmlToText } from "../../record/sanitize";
import { useLocale } from "../../theme/ThemeProvider";
import type { DocTypeMeta, FrappeDoc, FrappeDocField, MetaBundle } from "../contract";
import { useDeniedControls, useFrappeSettings, type DeniedControls } from "../FrappeProvider";
import { useDoc, useMetaBundle, useRefreshDoc } from "../hooks/useDoc";
import { FrappeHeaderImageMenu } from "./FrappeHeaderImageMenu";
import { usePermissions, type PermissionsResult } from "../hooks/usePermissions";
import { permitted } from "../services/permissions";
import { FrappeForm, type FrappeFormProps } from "../form/FrappeForm";
import { FrappeFormServices, useFormServices, type FormServices } from "../form/services";
import { useUnsavedChangesDialog } from "../form/unsavedChanges";
import { UnsavedChangesDialog } from "../form/UnsavedChangesDialog";
import type { FormController } from "../form/events";
import type { FrappeFormHeaderContext } from "../form/FrappeFormView";
import { FrappeStatusIndicator } from "./FrappeStatusIndicator";
import { FrappeTimeline, type FrappeTimelineProps } from "./FrappeTimeline";
import { websiteRoute } from "./followSeen";
import { useIsPhone } from "../../theme/breakpoints";
import { useFrappeRecordSections, type FrappeRecordSectionsOptions } from "./recordSections";

type IconType = React.ComponentType<{ className?: string }>;

/** A page tab of the app's (e.g. Activities): rendered only while open, for the record as loaded. */
export interface FrappeRecordPageTab {
  id: string;
  label: string;
  icon: IconType;
  render: (doc: Record<string, unknown> | undefined) => React.ReactNode;
}

export interface FrappeRecordHeaderOptions {
  /** The record's type, shown as a chip (e.g. "Bug"). */
  typeLabel?: string;
  /** A key line under the title (e.g. job title · organization), or made from the record. */
  headerLine?: React.ReactNode | ((doc: FrappeDoc) => React.ReactNode);
  /** The record's own buttons in the header card (`RecordQuickAction`, `RecordQuickActionMenu`). */
  headerActions?: React.ReactNode;
  /** The facts row (who, when, links), made from the record. */
  headerFacts?: (doc: FrappeDoc, meta: DocTypeMeta) => RecordHeaderFact[];
  /** Chips after the facts. */
  headerChips?: React.ReactNode | ((doc: FrappeDoc) => React.ReactNode);
  /** The header's icon tile (the record type's icon) when the record has no image. Default: its initials. */
  headerIcon?: IconType;
  /** The icon's colour (e.g. the record type's colour). */
  headerIconColor?: string;
}

type HeaderBuildArgs = FrappeRecordHeaderOptions & {
  doctype: string;
  /** The document as shown (unsaved edits included: the title follows them). */
  doc?: FrappeDoc;
  /** The saved copy (its status is the header's; the toolbar says "Not saved"). Default `doc`. */
  savedDoc?: FrappeDoc;
  bundle?: MetaBundle;
};

function buildHeader(a: HeaderBuildArgs, t: ReturnType<typeof useLocale>["t"], translate: FormServices["translate"]): RecordHeaderCardProps & { title: string } {
  const { doc, bundle, doctype, typeLabel, headerLine, headerActions, headerFacts, headerChips, headerIcon, headerIconColor } = a;
  const saved = a.savedDoc ?? doc;
  const meta = bundle?.meta;
  const titleField = meta?.title_field;
  const docLabel = bundle ? translate(bundle, doctype) : doctype;
  const title = !doc ? "" : doc.__islocal ? interpolate(t("formNewDoc"), { doctype: docLabel }) : htmlToText(String((titleField && doc[titleField]) || "")) || doc.name;
  const imageField = meta?.image_field;
  const photo = imageField && doc?.[imageField] ? String(doc[imageField]) : null;
  const avatar = photo ? (
    <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl ring-2 ring-primary/20" aria-hidden><img src={photo} alt="" className="h-full w-full object-cover" data-record-photo /></div>
  ) : headerIcon ? <RecordHeaderIcon icon={headerIcon} color={headerIconColor} /> : (
    <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-lg font-semibold text-primary ring-2 ring-primary/20" aria-hidden>
      {initials(title) || <FileText className="size-6" />}
    </div>
  );
  const chips = doc ? (typeof headerChips === "function" ? headerChips(doc) : headerChips) : undefined;
  return {
    variant: "page",
    title,
    name: doc && !doc.__islocal ? doc.name : undefined,
    avatar,
    statusNode: saved && !saved.__islocal && bundle ? <FrappeStatusIndicator doc={saved} bundle={bundle} /> : undefined,
    subtitle: typeof headerLine === "function" ? (doc ? headerLine(doc) : undefined) : headerLine,
    facts: doc && meta && headerFacts ? headerFacts(doc, meta) : undefined,
    chips: typeLabel || chips ? <div className="flex flex-wrap items-center gap-2">{typeLabel ? <Badge variant="brand">{typeLabel}</Badge> : null}{chips}</div> : undefined,
    actions: headerActions,
  };
}

/**
 * The header card's props for a Frappe record (`RecordHeaderCard variant="page"`): the title (title_field, HTML
 * stripped; "New {DocType}" for a new one), `#name`, the image (image_field) or an icon / initials tile, the status
 * indicator of the saved copy (`FrappeStatusIndicator`: workflow state → Draft / Cancelled → meta.states → status …) and
 * the options (type chip, line, facts, chips, quick actions).
 */
export function useFrappeRecordHeader(args: HeaderBuildArgs): RecordHeaderCardProps & { title: string } {
  const { t } = useLocale();
  const services = useFormServices();
  return buildHeader(args, t, services.translate);
}

export interface FrappeRecordPageProps extends Omit<FrappeFormProps,
  "doctype" | "name" | "header" | "toolbarStart" | "tabBar" | "toolbarContainer" | "phoneAside" | "asideLabel" | "pageTabBar" | "pageTabPanel" | "sectionEdit" | "className">,
  FrappeRecordHeaderOptions {
  doctype: string;
  /** A saved document's name; omit (or a `new-…` name) for a new document (no rail until it is saved, as Desk). */
  name?: string;
  /** "Back to <list>" at the toolbar's start (an icon on phones). */
  onBack?: () => void;
  backLabel?: string;
  /** The whole header card, instead of the default (`props`: what the default would draw; `editAction`: the record's Edit
   *  with `viewFirst editScope="record"`, to place by the name). */
  renderHeader?: (ctx: FrappeFormHeaderContext & { doc?: FrappeDoc; props: RecordHeaderCardProps }) => React.ReactNode;
  /** The rail: which sections and how (`useFrappeRecordSections` options). */
  sections?: FrappeRecordSectionsOptions;
  /** The app's own rail sections (shorthand for `sections.extra`): after the built-ins, hidden like them; an id of a
   *  built-in replaces it in its place. */
  extraSections?: ReadonlyArray<RecordRailSectionDef & { after?: string }>;
  /** "Customize sections" (default true). */
  customize?: boolean;
  /** Where the hidden sections are kept (the full localStorage key). Default `sf-record-rail:<doctype>`. */
  railStorageKey?: string;
  /** The page tabs after About (the form) and History (the timeline), e.g. the app's Activities. `false`: no page tab bar
   *  (the form alone). Default: About · History. */
  pageTabs?: readonly FrappeRecordPageTab[] | false;
  /** The open page tab (`about`, `history` or a `pageTabs` id; controlled — default: kept by the page, About first). */
  pageTab?: string;
  onPageTabChange?: (id: string) => void;
  /** All fields as one form, no DocType tabs. */
  oneForm?: boolean;
  /** 0.12.0-record.3 (J): how the DocType's own tabs (Tab Breaks) and the form's extra tabs (Connections) sit with the page
   *  tabs. "merged" (default): ONE tab bar — About (the form's first tab) · the DocType's other tabs · Connections · History ·
   *  the app's tabs. "nested": the record.2 layout — the page bar (About · History) with the form's own bar under About. */
  tabsLayout?: "merged" | "nested";
  /** Read first (FrappeForm `sectionEdit`): each section card shows its values and opens with its own Edit (`editScope=
   *  "record"`: one Edit by the name) — the CRM record page (D5). A new record is always editable. Default true since
   *  0.12.0-record.2 (was false in record.1); `false`: every field editable as `FrappeForm` (the Desk-like body). */
  viewFirst?: boolean;
  /** 0.12.0-record.2: the History tab's timeline options (`FrappeTimeline`: `showFilters`, `hiddenKinds`, `activity`,
   *  `allowPublish`, `copyLinks`, `communicationHref`, labels …). The comment box follows the user's rights and is not
   *  set here. Default: none (the timeline's defaults). */
  historyProps?: Partial<Omit<FrappeTimelineProps, "doc" | "user" | "docinfo" | "bundle" | "canComment" | "commentDisabledReason">>;
  /** The sections' look (FrappeFormView `sectionStyle`). Default "card" (the CRM record page's cards). */
  sectionStyle?: "plain" | "card";
  /** The page's surfaces: "glass" (default) or "plain" (RecordPage `surface`). */
  surface?: RecordPageSurface;
  /** Where the rail goes on phones: "sheet" (default, a Details bottom sheet) or "stack" (RecordPage `phoneAside`). */
  phoneAside?: RecordPageProps["phoneAside"];
  /** The Details button's label / sheet title. */
  asideLabel?: string;
  /** A change made in the rail is saved at once (an assignment, a share …): called with "Saved" (translated). */
  notify?: (message: string) => void;
  /** The page root's classes. */
  className?: string;
  /** 0.12.0-record.3 (D): ask with the DS UnsavedChangesDialog before leaving unsaved changes (the toolbar's Back and
   *  navigations through the NavigationAdapter). Default true; `false`: no question from the page (record.2). */
  leaveGuard?: boolean;
  /** 0.12.0-record.3 (E, FV-145): Change / Remove the record's image from the header (a DocType with an `image_field`,
   *  the `write` right known, the field not read-only; disabled while the form has unsaved edits). Default true. */
  headerImage?: boolean;
}

/** @internal What SayrRecordPage adds on top (not part of the public props). */
export interface FrappeRecordFrameInternals {
  /** Remount the form (after a change made outside it, e.g. a Sayr transition). */
  formKey?: React.Key;
  /** Form services for the form (memoized by the caller). */
  formServices?: Partial<FormServices>;
  /** The rail, drawn instead of the Frappe sections' rail (null: no rail). */
  railOverride?: React.ReactNode;
  /** The page root's attributes. */
  rootProps?: RecordPageProps["rootProps"];
  /** The form's own className (FrappeForm `className`). */
  formClassName?: string;
  /** Desk's "See on Website" in the header on desktop (default true; SayrRecordPage draws its own, opt-in via railExtras). */
  headerWebLink?: boolean;
}

/** D9: the record's comment box from the user's rights (`permitted` / `known`) and the deniedControls policy. */
function commentGate(rights: PermissionsResult, denied: DeniedControls, reason: string): { show: boolean; reason?: string } {
  if (permitted(rights, "read")) return { show: true };
  if (rights.known && denied === "disable") return { show: true, reason };
  return { show: false };
}

const noTabBreaks = (df: { fieldtype: string }) => df.fieldtype !== "Tab Break";
const isNewName = (name?: string) => !name || name.startsWith("new-");

/** A Frappe record as the canonical record page (see the module comment). */
export function FrappeRecordPage(props: FrappeRecordPageProps) {
  return <FrappeRecordFrame {...props} />;
}

/** @internal FrappeRecordPage with SayrRecordPage's extras. */
export function FrappeRecordFrame(props: FrappeRecordPageProps & FrappeRecordFrameInternals) {
  const {
    doctype, name, onBack, backLabel, typeLabel, headerLine, headerActions, headerFacts, headerChips, headerIcon, headerIconColor, renderHeader,
    sections: sectionOpts, extraSections, customize = true, railStorageKey, pageTabs, pageTab, onPageTabChange, oneForm, tabsLayout = "merged", viewFirst = true,
    sectionStyle = "card", surface = "glass", phoneAside = "sheet", asideLabel, notify, className, historyProps, leaveGuard = true, headerImage = true,
    formKey, formServices, railOverride, rootProps, formClassName, headerWebLink = true, ...form
  } = props;
  const { t } = useLocale();
  const { session } = useFrappeSettings();
  const meta = useMetaBundle(doctype);
  const creating = isNewName(name);
  // the same queries FrappeForm reads (one request each, shared through the query cache)
  const loaded = useDoc(doctype, creating ? undefined : name);
  const doc = loaded.data?.doc as FrappeDoc | undefined;
  const docinfo = loaded.data?.docinfo;
  const permissions = usePermissions(meta.data, doc, docinfo);

  // the frame's toolbar end: the form draws its controls into it (one toolbar)
  const [toolbarEl, setToolbarEl] = React.useState<HTMLDivElement | null>(null);

  // 0.12.0-record.3 (D): leaving with unsaved changes — the toolbar's Back and any navigation through the NavigationAdapter
  // — asks with the DS UnsavedChangesDialog (Keep editing / Discard / Save and leave); "Save and leave" is the form's own
  // save (`frm.save()`, the one pipeline) and leaves only when it succeeded. A reload / tab close keeps the browser's
  // native prompt (beforeunload). `leaveGuard={false}` restores record.2 (no question from the frame).
  const ownCtrl = React.useRef<FormController | null>(null);
  const ctrlRef = form.controllerRef ?? ownCtrl;
  const [dirty, setDirty] = React.useState(false);
  const leave = useUnsavedChangesDialog(leaveGuard ? dirty : false, { onSave: async () => (ctrlRef.current ? ctrlRef.current.save() : false) });

  const services = useFormServices();
  const headerOpts: HeaderBuildArgs = { doctype, doc, bundle: meta.data, typeLabel, headerLine, headerActions, headerFacts, headerChips, headerIcon, headerIconColor };
  useShellCrumb(doc ? buildHeader(headerOpts, t, services.translate).title : undefined);

  // D9 (0.12.0-record.2): the History tab's comment box follows the user's rights — Frappe's add_comment needs `read` on the
  // document (desk/form/utils.py: check_permission()). Known and allowed → enabled; known and refused → disabled with the
  // reason (the provider's deniedControls "hide": not drawn); unknown / loading → not drawn (fail closed). The server
  // still decides.
  const deniedControls = useDeniedControls();
  const comment = commentGate(permissions, deniedControls, t("rpNoCommentRight"));

  // page tabs: About (the form) · History (the timeline) · the app's
  // 0.12.0-record.3 (J): "merged" — the form's own tabs (its DocType's Tab Breaks) and its extra tabs (Connections) join this
  // bar, so the page has ONE tab bar: About (the form's first tab) · its other tabs · Connections · History · the app's.
  // A page tab of the form ("form:<key>", "extra:<key>") shows the form with that tab open; History / the app's tabs
  // replace the form's fields (the form stays mounted, its edits kept).
  const [ownTab, setOwnTab] = React.useState("about");
  const openTab = pageTab ?? ownTab;
  const [formTabs, setFormTabs] = React.useState<{ key: string; label: string }[]>([]);
  const [formExtras, setFormExtras] = React.useState<{ key: string; label: string }[]>([]);
  const showTab = (id: string) => {
    // A field keeps what is typed until it loses focus; a tab opens on mouse-down, before that, and would drop it.
    if (typeof document !== "undefined" && document.activeElement instanceof HTMLElement) document.activeElement.blur();
    setOwnTab(id);
    onPageTabChange?.(id);
  };
  const merged = tabsLayout === "merged" && pageTabs !== false;
  const ownFormTabs = merged && !oneForm ? formTabs : [];
  const tabs = pageTabs === false ? null : [
    { id: "about", label: ownFormTabs.length > 1 && ownFormTabs[0]!.label !== t("formDetails") ? ownFormTabs[0]!.label : t("rpAbout"), icon: UsersRound },
    ...ownFormTabs.slice(1).map((ft) => ({ id: `form:${ft.key}`, label: ft.label, icon: FileText })),
    ...(merged ? formExtras.map((x) => ({ id: x.key, label: x.label, icon: x.key === "extra:connections" ? Link2 : FileText })) : []),
    ...(creating ? [] : [{ id: "history", label: t("rpHistory"), icon: History }]),
    ...(pageTabs ?? []),
  ];
  const pageTabBar = tabs && tabs.length > 1 ? (
    <RecordTabs value={openTab} onValueChange={showTab} overflow="scroll" ariaLabel={t("rpPageTabs")}
      tabs={tabs.map((tab) => ({ value: tab.id, label: <span className="truncate">{tab.label}</span>, icon: tab.icon }))}
      listProps={{ "data-page-tabs": "", "data-tabs-layout": merged ? "merged" : "nested" }} tabProps={(tab) => ({ "data-page-tab": tab.value })} />
  ) : undefined;
  const isFormTab = (id: string) => id === "about" || id.startsWith("form:") || id.startsWith("extra:");
  const pageTabPanel = !pageTabBar || isFormTab(openTab) ? undefined : openTab === "history" ? (
    doc && session?.user ? <FrappeTimeline {...historyProps} doc={doc} docinfo={docinfo} bundle={meta.data} user={session.user} canComment={comment.show} commentDisabledReason={comment.reason} /> : <Skeleton className="h-32" />
  ) : ((pageTabs || []).find((tab) => tab.id === openTab)?.render(doc) ?? null);
  // the form's tab for the open page tab (merged): its first tab for About
  const formActiveTab = !merged || !pageTabBar ? undefined
    : openTab.startsWith("form:") ? openTab.slice(5) : openTab.startsWith("extra:") ? openTab : formTabs[0]?.key;
  // the form's tabs are always followed (a later switch to the merged bar knows them at once)
  const mergedFormProps: Partial<FrappeFormProps> = {
    onTabsChange: (list) => { setFormTabs(list); form.onTabsChange?.(list); },
    onExtraTabsChange: (list) => { setFormExtras(list); form.onExtraTabsChange?.(list); },
    ...(merged && pageTabBar ? {
      hideTabBar: true,
      activeTab: formActiveTab,
      // the form opened a tab itself (a field with an error, ⋯ Links → Connections): the page bar follows
      onActiveTabChange: (key: string) => { showTab(key.startsWith("extra:") ? key : key === formTabs[0]?.key ? "about" : `form:${key}`); form.onActiveTabChange?.(key); },
    } : {}),
  };

  // the rail
  const { sections, footer } = useFrappeRecordSections({
    doctype, name: name ?? "", doc, docinfo, bundle: meta.data, permissions, onChanged: () => notify?.(t("formSaved")),
    ...sectionOpts,
    extra: [...(sectionOpts?.extra ?? []), ...(extraSections ?? [])],
    // a binding that draws its own rail (SayrRecordPage) reads nothing for this one
    ...(railOverride !== undefined ? { tasks: false, sla: false, playbook: false, lifecycle: false } : {}),
    dirty,
  });
  const railKey = railStorageKey ?? recordRailStorageName(doctype);
  const rail = useRecordRailHidden(railKey);
  const railNode = railOverride !== undefined ? railOverride : sections.length ? (
    <RecordRail sections={sections} hidden={rail.hidden} onHiddenChange={rail.setHidden} customize={customize}
      customizeLabels={{ trigger: t("rpCustomize"), heading: t("rpVisibleSections") }} footer={footer} ariaLabel={t("rpVisibleSections")}
      className="space-y-4 lg:sticky lg:top-4 lg:col-span-1 lg:self-start" />
  ) : null;

  const ownFilter = form.fieldFilter;
  const oneFormFilter = React.useCallback((df: FrappeDocField) => noTabBreaks(df) && (ownFilter ? ownFilter(df) : true), [ownFilter]);

  const phone = useIsPhone();
  const webRoute = phone || !headerWebLink ? null : websiteRoute(doc, meta.data?.meta);
  // E (FV-145): the header image's Change / Remove — the existing attach / upload flow, saved at once, then the record is
  // read again (the form takes the new copy). Fail closed: only with `write` known.
  const refreshDoc = useRefreshDoc();
  const imageMenu = headerImage && !creating && !!doc && !!meta.data?.meta.image_field && permitted(permissions, "write") && meta.data ? (
    <FrappeHeaderImageMenu bundle={meta.data} doc={doc} docinfo={docinfo} disabled={dirty}
      onChanged={() => { void refreshDoc(doctype, doc.name); notify?.(t("formSaved")); }} />
  ) : null;
  const headerFn = (ctx: FrappeFormHeaderContext) => {
    // the title follows the form's live document (a new one too); the status is the saved copy's
    const live = ctx.doc ?? doc;
    const cardProps: RecordHeaderCardProps = {
      ...buildHeader({ ...headerOpts, doc: live, savedDoc: doc }, t, services.translate), nameAction: ctx.editAction,
      // on phones the toolbar row keeps Save / the actions in view: "Not saved" is said here, after the status;
      // 0.12.0-record.2: Desk's "See on Website" (the form's title block is not drawn in a record frame; on phones the
      // form's ⋯ menu has it)
      titleExtra: ctx.notSaved || webRoute || imageMenu ? (
        <>
          {imageMenu}
          {ctx.notSaved ? <Badge variant="warning" data-form-indicator="" data-not-saved="">{t("formNotSaved")}</Badge> : null}
          {webRoute ? (
            <a href={webRoute} target="_blank" rel="noopener noreferrer" data-web-link="" className="inline-flex items-center gap-1 text-xs text-primary underline-offset-2 hover:underline">
              {t("formSeeOnWebsite")}<ExternalLink className="size-3" aria-hidden />
            </a>
          ) : null}
        </>
      ) : undefined,
    };
    return renderHeader ? renderHeader({ ...ctx, doc: live, props: cardProps }) : <RecordHeaderCard {...cardProps} />;
  };

  const body = (
    <FrappeForm
      key={formKey}
      stateInHeader="all"
      {...form}
      className={formClassName}
      doctype={doctype}
      name={name}
      header={headerFn}
      tabBar="record"
      sectionEdit={viewFirst}
      sectionStyle={sectionStyle}
      toolbarContainer={toolbarEl}
      pageTabBar={pageTabBar}
      pageTabPanel={pageTabPanel}
      fieldFilter={oneForm ? oneFormFilter : form.fieldFilter}
      {...mergedFormProps}
      controllerRef={ctrlRef}
      onDirtyChange={(d) => { setDirty(d); form.onDirtyChange?.(d); }}
    />
  );

  return (
    <RecordPage
      back={onBack ? { label: backLabel ?? t("rpBack"), onClick: () => leave.requestLeave(onBack) } : undefined}
      between={<UnsavedChangesDialog {...leave.dialogProps} />}
      actions={<div ref={setToolbarEl} className="flex min-w-0 items-center" data-record-toolbar-target="" />}
      aside={railNode ?? undefined}
      surface={surface}
      phoneAside={phoneAside}
      asideLabel={asideLabel}
      className={className}
      rootProps={rootProps}
    >
      {formServices ? <FrappeFormServices value={formServices}>{body}</FrappeFormServices> : body}
    </RecordPage>
  );
}
