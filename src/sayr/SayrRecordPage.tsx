/**
 * SayrRecordPage — a Sayr record opened as a page: a header card (title, name, status, who created it and when), the
 * record's form with its own tabs as a full-width bar, and a side rail. The rail shows the Lifecycle card (always first),
 * then Assignment, SLA, Playbook, Tasks, Pinned Notes and Attachments, which the viewer can hide per DocType ("Customize
 * sections", kept in this browser). A card with nothing to show says so ("No SLA deployed") instead of disappearing.
 *
 * Reads Sayr's `record_page` (header, lifecycle, SLA, the assign comment, the record's ToDos) in one call; assignment,
 * comments and attachments are Frappe's own (docinfo). A next action runs Sayr's `execute_transition`, then the form
 * is read again.
 */
import { safeErrorText } from "../frappe/feedback/FrappeErrorState";
import * as React from "react";
import {
  ArrowLeft, ArrowRight, BellRing, CheckSquare, Eye, FileText, GitBranch, Heart, History, ListChecks, Paperclip, Share2, ShieldCheck, Tag,
  StickyNote, Timer, UsersRound, ExternalLink,
} from "lucide-react";
import { cn } from "../lib/cn";
import { relativeTime } from "../lib/relative-time";
import { Badge } from "../primitives/badge";
import { Button } from "../primitives/button";
import { Card } from "../primitives/card";
import { Skeleton } from "../primitives/skeleton";
import { Tabs, TabsList, TabsTrigger } from "../primitives/tabs";
import { LifecycleRail, type LifecycleRailNext } from "../record/LifecycleRail";
import { LifecycleGraphDialog } from "./LifecycleGraphDialog";
import { openLifecycleHref, sayrPhase, warnLifecycleHrefDeprecated } from "./lifecycleModel";
import { useShellCrumb } from "../primitives/shell-crumb";
import { fmt, initials } from "../record/format";
import { RecordHeaderCard } from "../record/RecordHeaderCard";
import { PlaybookChecklist, SlaCountdown } from "./presentational";
import { RecordAsideButton, RecordAsideSheet, type RecordPageSurface } from "../record/RecordPage";
import { useIsPhone } from "../theme/breakpoints";
import { htmlToText } from "../record/sanitize";
import { useLocale } from "../theme/ThemeProvider";
import type { FrappeDoc, FrappeDocField } from "../frappe/contract";
import { FrappeForm, type FrappeFormProps } from "../frappe/form/FrappeForm";
import { FrappeFormServices, useFormServices, type FormServices } from "../frappe/form/services";
import type { FrappeFormHeaderContext } from "../frappe/form/FrappeFormView";
import { useFormatContext, useFrappeApi, useFrappeSettings } from "../frappe/FrappeProvider";
import { useFrappeMessages } from "../frappe/feedback/messages";
import { isBlockingRefusalError } from "../frappe/feedback/refusalModel";
import { systemTimeToEpoch } from "../frappe/services/format";
import { useDoc, useMetaBundle, usePermissions, useRefreshDoc } from "../frappe/hooks";
import { FrappeAssignTo } from "../frappe/record/FrappeAssignTo";
import { FrappeAttachments } from "../frappe/record/FrappeAttachments";
import { FrappeComments } from "../frappe/record/FrappeComments";
import { FrappeTimeline } from "../frappe/record/FrappeTimeline";
import { stateEntries } from "../frappe/record/stateHistory";
import { parseFrappeTime } from "../frappe/record/timeline";
import {
  OPEN_CHECKLIST_METHOD, RECORD_PAGE_METHOD, TICK_STEP_METHOD, TRANSITION_METHOD,
  type ChecklistData, type RecordPageData, type SlaTargetClock,
} from "./recordPage";
import { FollowersBody, HeaderImageMenu, SeenByBody, canFollow, canSeeViews, websiteRoute, type SayrRailExtras } from "./railExtras";
import { FrappeDocTags } from "../frappe/record/FrappeDocTags";
import { FrappeSidebarShare } from "../frappe/record/FrappeSidebarShare";
import { FrappeSidebarLikes } from "../frappe/record/FrappeSidebarLikes";
import {
  CustomizeSections, Empty, PHASE_VARIANT, RailCard, railOrder, dateTime, duration, railStorageKeyOf, useHiddenCards,
  type RecordRailExtraCard, type T,
} from "./rail";

const TASKS_BEFORE_SCROLL = 5;
/** The cards a lifecycle brings: left out where none is deployed. */
const LIFECYCLE_CARDS = new Set(["sla", "playbook"]);

export interface SayrRecordPageProps extends Omit<FrappeFormProps, "doctype" | "name" | "header" | "toolbarStart" | "tabBar"> {
  doctype: string;
  name: string;
  onBack?: () => void;
  backLabel?: string;
  /** The record's type, shown as a chip in the header (e.g. "Bug"). */
  typeLabel?: string;
  /** Where "View full lifecycle" opens, in a new tab (0.9.0's behaviour). Without it the lifecycle diagram opens in
   *  place (`LifecycleGraphDialog`).
   *  @deprecated since 0.10.0 — to be removed in 0.12.0. The first use warns once in development. */
  lifecycleHref?: (lifecycle: string) => string;
  /** Where the hidden cards are kept (localStorage). Default `sf-record-rail:<doctype>`. */
  railStorageKey?: string;
  /** All fields as one form, no tabs (a family type without wizard mode). Default: the DocType's tabs as a
   *  full-width bar (a wizard type's steps). */
  oneForm?: boolean;
  /** The app's own cards (e.g. the record's CRM contact and organization), after Playbook. */
  extraCards?: readonly RecordRailExtraCard[];
  /** The fields open read-only, as section cards (FrappeForm `sectionEdit`); `editScope` says what an Edit opens. Opening
   *  is not a change: the record counts as not saved only once a value changes. Save saves every open section and
   *  closes them. Default: always editable (where the user may write). */
  viewFirst?: boolean;
  /** With `viewFirst`: `"section"` (default) — each section has its own Edit and Cancel; `"record"` — one Edit by the
   *  record's name (`data-record-edit`) opens every editable section, the toolbar has Save and one Cancel
   *  (`data-record-cancel-edit`) that puts back the saved copy, and Save goes back to reading. */
  editScope?: "section" | "record";
  /** 0.10.0, opt-in: `"glass"` gives the page the record page's glass surfaces (`sf-record-page`, as `RecordPage`) and
   *  makes the header card and the section cards the same pane as the rail cards — light: a white card with the rim and
   *  cast shadow; dark: the airy glass pane over the aurora (`sf-sayr-record-glass`, glass.css). Default `"plain"`: the
   *  page looks exactly as before (no class, no rule applies). Needs glass.css. */
  surface?: RecordPageSurface;
  /** The record's state shows in the header card, by the title, and not in the form's toolbar (no state indicator, no
   *  workflow state badge). Default: true when the record has a Sayr lifecycle (the page's `record_page` data), else
   *  false — a Frappe Workflow's or a `status` field's state then shows in the toolbar, as in 0.9.0. */
  stateInHeader?: boolean;
  /** A key line in the header card, under the title (e.g. job title · organization), or made from the record. */
  headerLine?: React.ReactNode | ((doc: FrappeDoc) => React.ReactNode);
  /** The record's own buttons in the header card (e.g. Meeting, Note, More). */
  headerActions?: React.ReactNode;
  /** A change made in the rail is saved at once — a lifecycle move, the assignment, a playbook step: the page calls this
   *  with "Saved" (translated) after each, e.g. for the host's toast. The change is in the History tab too. */
  notify?: (message: string) => void;
  /** The page's tabs after About (the form) and History (the record's timeline), e.g. the app's Activities. With none
   *  the page has no page tabs, as before. */
  pageTabs?: readonly RecordPageTab[];
  /** The open page tab, `about`, `history` or a `pageTabs` id (controlled; default: kept by the page, About first). */
  pageTab?: string;
  onPageTabChange?: (id: string) => void;
  /**
   * 0.11.0-rc.1 (GAP-07 / G-07), opt-in: the SLA card counts down to each open target ("2 h 15 min left", "Overdue by
   * 5 min"), ticking while the clock runs (a paused or fulfilled clock shows no countdown). A target is **At risk** (warning
   * style, `data-sla-at-risk`) when its time left is at most `atRiskSeconds`, or when at least `atRiskRatio` (0–1) of the
   * policy's target time is used (`sla.targets`). The host provides the threshold (e.g. Sayr's policy setting; the
   * audit's recommendation is 0.8). Due times are read in the site's system time zone (`FrappeProvider formatContext
   * .timeZone.system`), else as browser-local time. Default: off — the card shows "Due {date}" as before.
   */
  slaCountdown?: boolean | SlaCountdownOptions;
  /**
   * 0.11.0-rc.1 (GAP-08), opt-in: Frappe's form-sidebar extras as rail cards / header parts — `tags`, `share`,
   * `followers`, `seenBy`, `likes` (cards after the built-in ones, hidden like them under Customize sections), `website`
   * ("See on Website" in the header) and `headerImage` (Change / Remove the image from the header). Each is off by
   * default and hides itself when the DocType lacks the feature (Single, no track_changes / track_seen / track_views, no
   * image_field, not a published website generator) or the user lacks the right (write for tags and the image). See
   * `SayrRailExtras`.
   */
  railExtras?: SayrRailExtras;
}

export interface SlaCountdownOptions {
  atRiskRatio?: number;
  atRiskSeconds?: number;
  /** Tick interval in ms (default 1000). */
  tickMs?: number;
  /** Clock for tests. */
  now?: () => number;
}

/** A page tab of the app's (e.g. Activities): rendered only while open, for the record as loaded. */
export interface RecordPageTab {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  render: (doc: Record<string, unknown> | undefined) => React.ReactNode;
}

const noTabBreaks = (df: { fieldtype: string }) => df.fieldtype !== "Tab Break";

/** One Sayr method's answer, read again when `key` changes or on `reload`. 0.11.0 (§5.5): the answer belongs to its
 *  `key` (doctype + name [+ status]) — after navigating to another record the previous record's data (its lifecycle
 *  actions, its checklist's `can_tick`) is never shown or acted on; a failed read of the NEW key shows the error, not
 *  the old answer. A failed RE-read of the same key keeps the last good answer (the error is reported beside it). */
export function useSayrCall<D>(method: string, args: Record<string, unknown>, key: string, enabled = true) {
  const api = useFrappeApi();
  const [state, setState] = React.useState<{ key: string; data?: D; error?: Error; pending: boolean }>({ key, pending: enabled });
  const latest = React.useRef(0);
  const reload = React.useCallback(async () => {
    const run = ++latest.current;
    setState((s) => (s.key === key ? { ...s, pending: s.data === undefined } : { key, pending: true }));
    try {
      const data = (await api.call(method, args)).message as D;
      if (run === latest.current) setState({ key, data, pending: false });
    } catch (error) {
      if (run === latest.current) setState((s) => (s.key === key ? { ...s, error: error as Error, pending: false } : { key, error: error as Error, pending: false }));
    }
  }, [api, method, key]); // eslint-disable-line react-hooks/exhaustive-deps
  React.useEffect(() => { if (enabled) void reload(); }, [reload, enabled]);
  const set = React.useCallback((data: D) => setState({ key, data, pending: false }), [key]);
  // fail closed during the render before the effect: another key's answer is not this record's
  const own = state.key === key ? state : { key, pending: enabled };
  return { data: own.data, error: own.error, pending: own.pending, reload, set };
}

const PHASE_LABEL = { open: "lcPhaseOpen", on_hold: "lcPhaseOnHold", closed: "lcPhaseClosed" } as const;

export function SayrRecordPage({
  doctype, name, onBack, backLabel, typeLabel, lifecycleHref, railStorageKey, oneForm, extraCards, pageTabs, pageTab,
  onPageTabChange, onDirtyChange, onSaved, viewFirst, headerLine, headerActions, notify, surface = "plain", slaCountdown, railExtras, ...form
}: SayrRecordPageProps) {
  const { t, language, isRTL } = useLocale();
  // R3: below 768 px the rail (lifecycle, SLA, playbook, tasks, attachments …) opens from a Details button as a bottom
  // sheet, instead of sitting under the whole form
  const phone = useIsPhone();
  const [railOpen, setRailOpen] = React.useState(false);
  const api = useFrappeApi();
  const refreshDoc = useRefreshDoc();
  const ownFilter = form.fieldFilter;
  // One form drops the tab breaks and still leaves out what the app's own `fieldFilter` leaves out.
  const oneFormFilter = React.useCallback((df: FrappeDocField) => noTabBreaks(df) && (ownFilter ? ownFilter(df) : true), [ownFilter]);
  const { session } = useFrappeSettings();
  const formatCtx = useFormatContext();
  const meta = useMetaBundle(doctype);
  const loaded = useDoc(doctype, name);
  const doc = loaded.data?.doc as FrappeDoc | undefined;
  const docinfo = loaded.data?.docinfo;
  const permissions = usePermissions(meta.data, doc, docinfo);
  // The fields Sayr's deployment adds to every lifecycle DocType carry fixed English labels; a site without their
  // translation showed them (and a section titled from them) in English on an Arabic page. Only those labels, only while
  // the site has no translation of its own: the package's words for them.
  const outerServices = useFormServices();
  const sayrLabels = React.useMemo(() => {
    const own: Record<string, string> = { sear_lifecycle: "Lifecycle", sear_state_since: "Status Since" };
    const ours: Record<string, string> = { sear_lifecycle: t("rpLifecycle"), sear_state_since: t("rpStateSince") };
    const m = new Map<string, string>();
    for (const f of meta.data?.meta.fields ?? []) if (own[f.fieldname] && f.label === own[f.fieldname]) m.set(f.label, ours[f.fieldname]);
    return m;
  }, [meta.data, t]);
  const formServices = React.useMemo<Partial<FormServices>>(() => ({
    translate: (bundle, text) => {
      const done = outerServices.translate(bundle, text);
      return done === text ? (sayrLabels.get(text) ?? done) : done;
    },
  }), [outerServices, sayrLabels]);
  const canWrite = !!doc && permissions.can("write");
  const [dirty, setDirty] = React.useState(false);
  const [formKey, setFormKey] = React.useState(0);
  const [ownTab, setOwnTab] = React.useState("about");
  const openTab = pageTab ?? ownTab;
  const showTab = (id: string) => {
    // A field keeps what is typed until it loses focus; a tab opens on mouse-down, before that, and would drop it.
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    setOwnTab(id);
    onPageTabChange?.(id);
  };

  const page = useSayrCall<RecordPageData>(RECORD_PAGE_METHOD, { doctype, name }, `${doctype}\u0001${name}`);
  const refresh = page.reload;
  // A save, a toolbar workflow action or a transition changes `modified`: the header and cards follow.
  const seenModified = React.useRef<string | undefined>(undefined);
  React.useEffect(() => {
    const modified = doc?.modified as string | undefined;
    if (!modified) return;
    if (seenModified.current && seenModified.current !== modified) void page.reload();
    seenModified.current = modified;
  }, [doc?.modified]); // eslint-disable-line react-hooks/exhaustive-deps
  const [moving, setMoving] = React.useState(false);
  const [diagram, setDiagram] = React.useState(false);
  const [moveNote, setMoveNote] = React.useState<{ text: string; error: boolean } | null>(null);
  const messages = useFrappeMessages();
  const settings = useFrappeSettings();
  // 0.11.0: a raw server failure's text only for an authorised developer (FrappeErrorState's rule)
  const rawOk = !!settings.developerMode && !!settings.canSeeTraceback;
  // a note about another record is not shown on this one
  React.useEffect(() => { setMoveNote(null); setDiagram(false); }, [doctype, name]);

  const runTransition = async (next: LifecycleRailNext) => {
    setMoving(true);
    setMoveNote(null);
    try {
      await api.call(TRANSITION_METHOD, { doctype, name, transition_key: next.id });
      const lc = page.data?.lifecycle;
      const to = lc?.states.find((s) => s.state_key === lc.actions.find((a) => a.transition_key === next.id)?.to_state);
      await refreshDoc(doctype, name);
      await page.reload();
      // The form keeps the copy it last saved; a new key reads the moved record instead.
      setFormKey((k) => k + 1);
      setMoveNote({ text: fmt(t("rpMoved"), (isRTL && to?.name_ar) || to?.name_en || next.label), error: false });
      notify?.(t("formSaved"));
    } catch (e) {
      // §5.6 D/E: a refused transition (403, Transition Refused, a condition no longer met — e.g. a stale action after
      // the user's rights changed) opens the one refusal dialog and the page is read again, so the stale action goes;
      // a 500 / network error stays the card's own line
      if (isBlockingRefusalError(e)) {
        void page.reload();
        if (messages.showError) messages.showError(e); else setMoveNote({ text: (e as Error).message, error: true });
      } else setMoveNote({ text: safeErrorText(e, t("feErrServer"), rawOk), error: true });
    } finally {
      setMoving(false);
    }
  };

  const { hidden, toggle } = useHiddenCards(railStorageKey ?? railStorageKeyOf(doctype));

  // GAP-08 (opt-in): Frappe's sidebar extras, each only where the DocType has the feature
  const bundleMeta = meta.data?.meta;
  const saved = !!doc && !doc.__islocal;
  const tagsOpt = railExtras?.tags;
  const appIds = new Set((extraCards ?? []).map((c) => c.id));
  const parityCards: RecordRailExtraCard[] = (!railExtras || !saved ? [] : [
    ...(tagsOpt && !Number(bundleMeta?.issingle ?? 0) ? [{ id: "tags", label: t("rxTags"), icon: Tag, render: () => (
      <FrappeDocTags doctype={doctype} name={name} doc={doc} bundle={meta.data} docinfo={docinfo} readOnly={!canWrite}
        addMethod={typeof tagsOpt === "object" ? tagsOpt.addMethod : undefined} removeMethod={typeof tagsOpt === "object" ? tagsOpt.removeMethod : undefined} />
    ) }] : []),
    ...(railExtras.share ? [{ id: "shared", label: t("rxShared"), icon: Share2, render: () => (
      <FrappeSidebarShare doctype={doctype} name={name} docinfo={docinfo} readOnly={!permissions.can("share")} heading={false}
        methods={typeof railExtras.share === "object" ? railExtras.share.methods : undefined} />
    ) }] : []),
    ...(railExtras.followers && canFollow(bundleMeta) ? [{ id: "followers", label: t("rxFollowers"), icon: BellRing, render: () => (
      <FollowersBody doctype={doctype} name={name} user={session?.user} docinfo={docinfo} t={t} />
    ) }] : []),
    ...(railExtras.seenBy && canSeeViews(bundleMeta) ? [{ id: "seen", label: t("rxSeenBy"), icon: Eye, render: () => (
      <SeenByBody doc={doc} meta={bundleMeta} docinfo={docinfo} t={t} />
    ) }] : []),
    ...(railExtras.likes ? [{ id: "likes", label: t("rxLikes"), icon: Heart, render: () => (
      <FrappeSidebarLikes doctype={doctype} name={name} docinfo={docinfo} />
    ) }] : []),
  ] as RecordRailExtraCard[]).filter((c) => !appIds.has(c.id)); // an app card with the same id wins
  const allExtra = parityCards.length ? [...(extraCards ?? []), ...parityCards] : extraCards;
  const webRoute = railExtras?.website ? websiteRoute(doc, bundleMeta) : null;
  const headerImage = !!railExtras?.headerImage && saved && !!bundleMeta?.image_field && canWrite && meta.data && doc
    ? <HeaderImageMenu bundle={meta.data} doc={doc} docinfo={docinfo} disabled={dirty} onChanged={() => { void refreshDoc(doctype, name).then(() => setFormKey((k) => k + 1)); notify?.(t("formSaved")); }} />
    : null;

  const data = page.data;
  const lc = data?.lifecycle ?? null;
  const stateLabel = (s?: { name_en: string; name_ar: string | null }) => (s ? (isRTL && s.name_ar) || s.name_en : "");
  const current = lc?.states.find((s) => s.is_current);
  const titleField = meta.data?.meta.title_field;
  const title = doc ? htmlToText(String((titleField && doc[titleField]) || "")) || doc.name : name;
  // The last step of the shell's breadcrumb trail, once the record is read (AppShell `breadcrumbs`).
  useShellCrumb(doc ? title : undefined);
  // The record's photo (the DocType's image field, as Desk's form sidebar), else its initials.
  const imageField = meta.data?.meta.image_field;
  const photo = imageField && doc?.[imageField] ? String(doc[imageField]) : null;

  // The state shows once: by the title when the record has a Sayr lifecycle, else in the form's toolbar (a Frappe
  // Workflow's badge, the status indicator). The host decides when it says so.
  // The state shows by the title only when the record has a Sayr lifecycle. While record_page loads the answer is not known:
  // keep the toolbar state hidden until then, so on a lifecycle record it never shows and then disappears (only appears).
  const stateInHeader = form.stateInHeader ?? (page.pending ? true : !!lc);

  const header = ({ editAction }: FrappeFormHeaderContext) => (
    <RecordHeaderCard
      title={title}
      name={name}
      avatar={photo ? <img src={photo} alt="" className="h-full w-full rounded-xl object-cover" data-record-photo /> : initials(title) || <FileText className="h-6 w-6" />}
      status={current ? { label: stateLabel(current), variant: PHASE_VARIANT[current.phase as keyof typeof PHASE_VARIANT] ?? "outline", key: current.state_key } : undefined}
      // Who created it and when is the rail's footer card (with who last edited it): not repeated here.
      // The phase in words (the status badge says it only by its colour) — 0.11.0-dev.12, kept with rc.4's header image
      // and "See on Website".
      chips={typeLabel || current || webRoute || headerImage ? (
        <>
          {typeLabel ? <Badge variant="brand">{typeLabel}</Badge> : null}
          {current ? <Badge variant="outline" data-record-phase={sayrPhase(current.phase)}>{t(PHASE_LABEL[sayrPhase(current.phase)])}</Badge> : null}
          {headerImage}
          {/* R3: on phones "See on Website" is in the form toolbar's ⋯ menu (FrappeFormView); on touch tablets / desktops the
              link keeps its size and gets a 44 px hit area (data-sf-hit) so the header does not grow (A-19 stays visible) */}
          {webRoute && !phone ? (
            <a href={webRoute} target="_blank" rel="noopener noreferrer" data-web-link="" data-sf-hit="" className="inline-flex items-center gap-1 text-xs text-primary underline-offset-2 hover:underline">
              <ExternalLink className="h-3 w-3" aria-hidden />{t("rxSeeOnWebsite")}
            </a>
          ) : null}
        </>
      ) : undefined}
      subtitle={typeof headerLine === "function" ? (doc ? headerLine(doc) : undefined) : headerLine}
      actions={headerActions}
      nameAction={editAction}
    >
      {data ? null : <Skeleton className="h-4 w-48" />}
    </RecordHeaderCard>
  );

  const backButton = onBack ? (phone ? (
    <Button type="button" variant="ghost" size="icon-sm" className="shrink-0 text-muted-foreground" onClick={onBack} aria-label={backLabel ?? t("rpBack")} title={backLabel ?? t("rpBack")} data-header-back="">
      {isRTL ? <ArrowRight className="h-4 w-4" aria-hidden /> : <ArrowLeft className="h-4 w-4" aria-hidden />}
    </Button>
  ) : (
    <Button type="button" variant="ghost" size="sm" className="gap-1.5 text-muted-foreground" onClick={onBack}>
      {isRTL ? <ArrowRight className="h-4 w-4" aria-hidden /> : <ArrowLeft className="h-4 w-4" aria-hidden />}{backLabel ?? t("rpBack")}
    </Button>
  )) : null;
  const back = phone ? (
    <div className="flex items-center gap-1.5">{backButton}<RecordAsideButton onClick={() => setRailOpen(true)} /></div>
  ) : backButton;

  const path = lc ? lifecyclePath(lc, doc, docinfo, isRTL, language) : [];
  const noLifecycle = !!data && !data.lifecycle_deployed && !data.lifecycle;
  const lifecycleCard = (
    <RailCard id="lifecycle" icon={GitBranch} title={lc?.title ? `${t("rpLifecycle")} · ${lc.title}` : t("rpLifecycle")}>
      {page.pending ? <Skeleton className="h-24" /> : !lc ? (
        <Empty>{data?.lifecycle_deployed ? t("rpNotUnderLifecycle") : t("rpNoLifecycle")}</Empty>
      ) : (
        <LifecycleRail
          path={path}
          next={lc.actions.map((a) => ({
            id: a.transition_key,
            label: (isRTL && a.action_ar) || a.action_en,
            back: false,
            disabled: dirty || moving,
            disabledReason: dirty ? t("rpSaveFirst") : undefined,
          }))}
          // End of lifecycle: no transition leaves the current state FOR ANYONE (the lifecycle's graph) — not "none for this
          // user": a read-only viewer mid-lifecycle sees the path and nothing more (0.11.0, §5.6 A). Without the graph
          // (an older server), a closed state.
          ended={lc.transitions ? !lc.transitions.some((tr) => tr.from_state === lc.status) : sayrPhase(current?.phase ?? "") === "closed"}
          // The server lists only actions this user may take (`record_state`: empty without write — `may_act`); a
          // state's edit lock does not apply to a transition. Zero actions → no way forward is drawn.
          onSelectNext={(n) => void runTransition(n)}
          onViewAll={() => {
            if (!lifecycleHref) return setDiagram(true);
            warnLifecycleHrefDeprecated("SayrRecordPage");
            openLifecycleHref(lifecycleHref, lc.lifecycle);
          }}
        />
      )}
      {lc ? (
        <LifecycleGraphDialog open={diagram} onOpenChange={setDiagram} lifecycle={lc} status={lc.status} path={path}
          title={fmt(t("rpLifecycleOf"), typeLabel || doctype, lc.title || lc.lifecycle)}
          subtitle={fmt(t("rpCurrently"), title, stateLabel(current))} />
      ) : null}
      {moveNote ? <p role={moveNote.error ? "alert" : "status"} className={cn("text-xs", moveNote.error ? "text-destructive" : "text-muted-foreground")}>{moveNote.text}</p> : null}
    </RailCard>
  );

  const cards: Record<string, React.ReactNode> = {
    assignment: (
      <RailCard id="assignment" icon={ShieldCheck} title={t("rpAssignment")}>
        {doc && session?.user ? (
          <FrappeAssignTo layout="sidebar" doc={doc} docinfo={docinfo} bundle={meta.data} user={session.user} userFullName={session.fullName}
            canWrite={canWrite} comment={data?.assignment.todo_description ? htmlToText(data.assignment.todo_description) : undefined} threePriorities onChanged={() => { void refresh(); notify?.(t("formSaved")); }} />
        ) : <Skeleton className="h-8" />}
      </RailCard>
    ),
    sla: <RailCard id="sla" icon={Timer} title={t("rpSla")}>{page.pending ? <Skeleton className="h-16" /> : <SlaBody data={data} t={t} language={language} countdown={slaCountdown ? (slaCountdown === true ? {} : slaCountdown) : undefined} systemTimeZone={formatCtx.timeZone?.system} />}</RailCard>,
    playbook: (
      <RailCard id="playbook" icon={ListChecks} title={t("rpPlaybook")}>
        {page.pending ? <Skeleton className="h-12" /> : lc?.playbook && lc.status ? (
          <PlaybookBody doctype={doctype} name={name} status={lc.status} t={t} onSaved={() => notify?.(t("formSaved"))} />
        ) : <Empty>{t("rpNoPlaybook")}</Empty>}
      </RailCard>
    ),
    tasks: (
      <RailCard id="tasks" icon={CheckSquare} title={data?.tasks.length ? `${t("rpTasks")} (${data.tasks.length})` : t("rpTasks")}>
        {page.pending ? <Skeleton className="h-12" /> : !data?.tasks.length ? <Empty>{t("rpNoTasks")}</Empty> : (
          <ul className={cn("space-y-2", data.tasks.length > TASKS_BEFORE_SCROLL && "max-h-80 overflow-y-auto pe-1")} data-tasks-scroll={data.tasks.length > TASKS_BEFORE_SCROLL || undefined}>
            {data.tasks.map((task) => (
              <li key={task.name} className="rounded-lg border border-border/60 bg-background/40 p-2.5" data-task={task.name}>
                <p className="line-clamp-2 text-sm">{htmlToText(task.description || "") || task.name}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                  <span className="truncate">{task.allocated_to_name || task.allocated_to}</span>
                  <Badge variant={task.status === "Open" ? "info" : "success"} className="h-5 px-1.5 text-[10px]">
                    {task.status === "Open" ? t("rpTaskOpen") : t("rpTaskClosed")}
                  </Badge>
                  {task.priority ? <Badge variant="outline" className="h-5 px-1.5 text-[10px]">{t(`recPriority${task.priority}` as Parameters<T>[0]) || task.priority}</Badge> : null}
                  {task.date ? <span>{task.date}</span> : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </RailCard>
    ),
    notes: (
      <RailCard id="notes" icon={StickyNote} title={docinfo?.comments?.length ? `${t("rpNotes")} (${docinfo.comments.length})` : t("rpNotes")}>
        <div className="max-h-96 overflow-y-auto pe-1">
          <FrappeComments doctype={doctype} name={name} docinfo={docinfo} order="newest-first" labels={{ empty: t("rpNoNotes") }} />
        </div>
      </RailCard>
    ),
    attachments: (
      <RailCard id="attachments" icon={Paperclip} title={t("rpAttachments")}>
        <FrappeAttachments doctype={doctype} name={name} doc={doc} bundle={meta.data} docinfo={docinfo} readOnly={!canWrite} />
      </RailCard>
    ),
    // The app's own cards; one with a built-in card's id replaces it.
    ...Object.fromEntries([...parityCards, ...(extraCards ?? [])].map((c) => [c.id, <RailCard id={c.id} icon={c.icon} title={c.title ?? c.label} action={c.action}>{c.render(doc)}</RailCard>])),
  };

  const railBody = (
    <>
        <CustomizeSections hidden={hidden} onToggle={toggle} extra={allExtra} />
        {page.error ? <p role="alert" className="text-xs text-destructive">{safeErrorText(page.error, t("rpLoadFailed"), rawOk)}</p> : null}
        {/* No lifecycle deployed (a contact, an organization): no lifecycle, SLA or playbook to show. */}
        {noLifecycle ? null : lifecycleCard}
        {[...railOrder(extraCards), ...parityCards.map((c) => c.id)].filter((card) => !hidden.has(card) && !(noLifecycle && LIFECYCLE_CARDS.has(card)))
          .map((card) => <React.Fragment key={card}>{cards[card]}</React.Fragment>)}
        {data ? (
          <Card className="space-y-1 p-4 text-[11px] text-muted-foreground" data-rail-footer>
            <FooterLine label={t("rpCreatedBy")} who={data.header.owner_name || data.header.owner} at={data.header.creation} isRTL={isRTL} language={language} />
            <FooterLine label={t("rpEditedBy")} who={data.header.modified_by_name || data.header.modified_by} at={data.header.modified} isRTL={isRTL} language={language} />
          </Card>
        ) : null}
    </>
  );

  return (
    <div className={cn("grid grid-cols-1 items-start gap-5 lg:grid-cols-4", surface === "glass" && "sf-record-page sf-sayr-record-glass")}
      data-sayr-record-page data-surface={surface === "glass" ? "glass" : undefined}>
      <div className="min-w-0 lg:col-span-3">
        <FrappeFormServices value={formServices}>
        <FrappeForm
          key={formKey}
          {...form}
          doctype={doctype}
          name={name}
          header={header}
          toolbarStart={back}
          tabBar="record"
          sectionEdit={!!viewFirst}
          stateInHeader={stateInHeader}
          pageTabBar={pageTabs?.length ? (
            <Tabs value={openTab} onValueChange={showTab}>
              <TabsList className="flex w-full max-w-full overflow-x-auto" aria-label={t("rpPageTabs")} data-page-tabs>
                {[{ id: "about", label: t("rpAbout"), icon: UsersRound }, { id: "history", label: t("rpHistory"), icon: History }, ...pageTabs].map((tab) => (
                  <TabsTrigger key={tab.id} value={tab.id} className="min-w-0 flex-1 gap-1.5" data-page-tab={tab.id}>
                    <tab.icon className="h-4 w-4 shrink-0" aria-hidden /><span className="truncate">{tab.label}</span>
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          ) : undefined}
          pageTabPanel={!pageTabs?.length || openTab === "about" ? undefined : openTab === "history" ? (
            doc && session?.user ? <FrappeTimeline doc={doc} docinfo={docinfo} bundle={meta.data} user={session.user} /> : <Skeleton className="h-32" />
          ) : (pageTabs.find((tab) => tab.id === openTab)?.render(doc) ?? null)}
          fieldFilter={oneForm ? oneFormFilter : form.fieldFilter}
          onDirtyChange={(d) => { setDirty(d); onDirtyChange?.(d); }}
          onSaved={(saved, action) => { void refresh(); onSaved?.(saved, action); }}
        />
        </FrappeFormServices>
      </div>
      {phone ? (
        <RecordAsideSheet open={railOpen} onOpenChange={setRailOpen}>
          <div className="space-y-4" aria-label={t("rpVisibleSections")} role="region">
            {railBody}
          </div>
        </RecordAsideSheet>
      ) : (
      <aside className="space-y-4 lg:sticky lg:top-4 lg:col-span-1 lg:self-start" aria-label={t("rpVisibleSections")}>
        {railBody}
      </aside>
      )}
    </div>
  );
}

function FooterLine({ label, who, at, isRTL, language }: { label: string; who: string; at: string; isRTL: boolean; language: string }) {
  const ms = parseFrappeTime(at);
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <span>{label}</span>
      <span className="font-medium text-foreground">{who}</span>
      <span title={dateTime(ms, language)}>· {relativeTime(ms, isRTL)}</span>
    </div>
  );
}

/** The states the record went through (Frappe's workflow log and versions), oldest first, ending at the current one. */
function lifecyclePath(lc: NonNullable<RecordPageData["lifecycle"]>, doc: FrappeDoc | undefined, docinfo: Parameters<typeof stateEntries>[0]["docinfo"], isRTL: boolean, language: string) {
  const label = (s: { name_en: string; name_ar: string | null }) => (isRTL && s.name_ar) || s.name_en;
  const byName = new Map(lc.states.map((s) => [s.name_en, s]));
  const entries = doc ? stateEntries({ doc, docinfo, stateField: "workflow_state", states: lc.states.map((s) => s.name_en) }) : new Map();
  const visited = [...entries.entries()].sort((a, b) => a[1].at - b[1].at)
    .map(([stateName, e]) => ({ state: byName.get(stateName)!, entry: e }))
    .filter((x) => x.state && x.state.state_key !== lc.status);
  const current = lc.states.find((s) => s.state_key === lc.status);
  const currentEntry = current ? entries.get(current.name_en) : undefined;
  const step = (s: typeof lc.states[number], e?: { by: string; at: number }) => ({
    id: s.state_key,
    label: label(s),
    meta: e ? `${e.by.split(/\s+/)[0]} · ${new Intl.DateTimeFormat(language, { month: "short", day: "numeric" }).format(new Date(e.at))}` : undefined,
    metaTitle: e ? `${e.by} · ${dateTime(e.at, language)}` : undefined,
  });
  return [...visited.map((v) => step(v.state, v.entry)), ...(current ? [step(current, currentEntry)] : [])];
}

function useTicker(on: boolean, tickMs: number, now: () => number): number {
  const [at, setAt] = React.useState(now);
  React.useEffect(() => {
    if (!on) return;
    setAt(now());
    const id = setInterval(() => setAt(now()), tickMs);
    return () => clearInterval(id);
  }, [on, tickMs, now]);
  return at;
}

function SlaBody({ data, t, language, countdown, systemTimeZone }: { data?: RecordPageData; t: T; language: string; countdown?: SlaCountdownOptions; systemTimeZone?: string }) {
  const sla = data?.sla;
  const clockNow = countdown?.now ?? Date.now;
  const ticking = !!countdown && !!sla && sla.deployed && sla.clock?.status === "Running";
  const nowMs = useTicker(ticking, countdown?.tickMs ?? 1000, clockNow);
  if (!sla || !sla.deployed) return <Empty>{t("rpNoSla")}</Empty>;
  const level = sla.level ? t(`rpLevel${sla.level}` as Parameters<T>[0]) || sla.level : null;
  const clock = sla.clock;
  const breached = !!clock && (clock.first_response.breached || clock.resolution.breached);
  const status = clock ? (breached ? { text: t("rpBreached"), variant: "destructive" as const }
    : { text: t(`rpSla${clock.status}` as Parameters<T>[0]), variant: ({ Running: "info", Paused: "warning", Fulfilled: "success" } as const)[clock.status] }) : null;
  const target = (label: string, clockTarget: SlaTargetClock | undefined, seconds?: number) => {
    // GAP-07 (opt-in): time left on an open target, At risk past the host's threshold
    // only a running clock counts down: a paused one has no running time (Sayr re-plans the due time on resume)
    const due = countdown && clockTarget?.due && !clockTarget.met_on && clock?.status === "Running" ? systemTimeToEpoch(clockTarget.due, systemTimeZone) : Number.NaN;
    const left = Number.isNaN(due) ? null : due - nowMs;
    const overdue = left != null && (left <= 0 || !!clockTarget?.breached);
    const ratio = countdown?.atRiskRatio;
    // R-DS-4 (ARCH): Sayr measures WORKING minutes; when the server sends its verdict (`at_risk`) or the share used
    // (`used_percent`, 0–100), it wins over the browser's wall-clock ratio, which stays only as the fallback.
    // Optional fields (DSGAPS adds them to SlaTargetClock); read loosely so either shape compiles.
    const server = clockTarget as (SlaTargetClock & { at_risk?: boolean | number | null; used_percent?: number | null }) | undefined;
    const serverRisk = server?.at_risk != null ? !!server.at_risk
      : server?.used_percent != null && ratio != null ? server.used_percent / 100 >= ratio : null;
    const atRisk = left != null && !overdue && (serverRisk ?? (
      (countdown?.atRiskSeconds != null && left <= countdown.atRiskSeconds * 1000)
      || (ratio != null && !!seconds && 1 - left / (seconds * 1000) >= ratio)));
    return (
      <div className="flex items-start justify-between gap-2" data-sla-target={label}>
        <span className="text-muted-foreground">{label}</span>
        <span className={cn("text-end font-medium", clockTarget?.breached || overdue ? "text-destructive" : atRisk ? "text-warning" : "text-foreground")}>
          {clockTarget?.met_on ? fmt(t("rpMetAt"), dateTime(parseFrappeTime(clockTarget.met_on), language))
            : clockTarget?.due ? fmt(t("rpDueAt"), dateTime(parseFrappeTime(clockTarget.due), language))
            : seconds ? fmt(t("rpTarget"), duration(seconds, t)) : "—"}
          {/* R-Y8b: the countdown is DSGAPS's SlaCountdown (same markup; server at_risk / used_percent first) */}
          {left != null && countdown && clockTarget ? (
            <SlaCountdown className="block text-[11px] font-normal" target={clockTarget} running={clock?.status === "Running"}
              systemTimeZone={systemTimeZone} atRiskRatio={countdown.atRiskRatio} atRiskSeconds={countdown.atRiskSeconds}
              totalSeconds={seconds} tickMs={countdown.tickMs} now={countdown.now} />
          ) : null}
        </span>
      </div>
    );
  };
  return (
    <div className="space-y-2 text-xs" data-sla-status={clock ? (breached ? "breached" : clock.status) : "none"}>
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{sla.policy_name}</p>
          {level ? <Badge variant="outline" className="mt-1 h-5 px-1.5 text-[10px]">{level}</Badge> : null}
        </div>
        {status ? <Badge variant={status.variant}>{status.text}</Badge> : null}
      </div>
      {clock ? (
        <div className="space-y-1.5 border-t border-border/40 pt-2">
          {target(t("rpFirstResponse"), clock.first_response, sla.targets?.first_response)}
          {target(t("rpResolution"), clock.resolution, sla.targets?.resolution)}
        </div>
      ) : (
        <div className="space-y-0.5 border-t border-border/40 pt-2">
          <p className="text-muted-foreground">{t("rpNoClock")}</p>
          <p className="text-[11px] text-muted-foreground/80">{t("rpNoClockHint")}</p>
        </div>
      )}
      <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground">
        {sla.priority ? <span>{t("rpPriority")}: {sla.priority}</span> : null}
        {sla.calendar_name ? <span>{t("rpWorkingHours")}: {sla.calendar_name}</span> : null}
      </div>
    </div>
  );
}

function PlaybookBody({ doctype, name, status, t, onSaved }: { doctype: string; name: string; status: string; t: T; onSaved: () => void }) {
  const api = useFrappeApi();
  const messages = useFrappeMessages();
  const settings = useFrappeSettings();
  const rawOk = !!settings.developerMode && !!settings.canSeeTraceback;
  const checklist = useSayrCall<ChecklistData | null>(OPEN_CHECKLIST_METHOD, { doctype, name }, `${doctype}\u0001${name}\u0001${status}`);
  const [ticking, setTicking] = React.useState(false);
  const [tickError, setTickError] = React.useState<string | null>(null);
  const tick = async (step: string, done: boolean) => {
    setTicking(true);
    setTickError(null);
    try {
      checklist.set((await api.call(TICK_STEP_METHOD, { checklist: checklist.data!.name, step, done: done ? 1 : 0 })).message as ChecklistData);
      onSaved();
    } catch (e) {
      // a refused tick (rights changed: `tick_step` needs write) → the refusal dialog, and the checklist (its
      // `can_tick`) is read again; anything else stays the card's line
      if (isBlockingRefusalError(e) && messages.showError) { void checklist.reload(); messages.showError(e); }
      else setTickError(safeErrorText(e, t("feErrServer"), rawOk));
    } finally {
      setTicking(false);
    }
  };
  if (checklist.pending) return <Skeleton className="h-12" />;
  if (checklist.error) return <p role="alert" className="text-xs text-destructive">{safeErrorText(checklist.error, t("rpLoadFailed"), rawOk)}</p>;
  const c = checklist.data;
  if (!c) return <Empty>{t("rpNoPlaybook")}</Empty>;
  return <PlaybookChecklist checklist={c} onTick={(step, done) => void tick(step, done)} busy={ticking} error={tickError} />;
}
