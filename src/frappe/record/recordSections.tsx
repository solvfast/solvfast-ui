/**
 * 0.12.0 (P1 record foundation) — the Frappe record page's rail sections, as reusable section definitions for the core
 * `RecordRail` (the CRM rail look): Lifecycle (a Frappe Workflow's read-only `FrappeWorkflowActions variant="rail"`,
 * pinned, only when the DocType has a workflow), Assignment (`FrappeAssignTo`), Attachments (`FrappeAttachments`),
 * Comments (`FrappeComments`), Tags (`FrappeDocTags`), Shared With (`FrappeSidebarShare`), and the opt-in Followed By /
 * Seen By / Likes — plus the footer (Created by / Last edited by, `RecordRailFooter`).
 *
 * Every section is the EXISTING leaf component with its own permission logic (fail closed: the leaves decide with
 * `permitted()`, unknown rights offer no change), wired as `FrappeFormSidebar` wires them. The page passes the
 * document, meta and docinfo it already holds, so no section makes a request the page did not make already (the
 * leaves read the shared docinfo / meta queries).
 *
 * Configurable: which built-ins (`sections`), then `RecordSectionsOptions` — include / exclude / order / replace / extra.
 */
import * as React from "react";
import { BellRing, CheckSquare, Eye, GitBranch, Heart, ListChecks, MessageSquare, Paperclip, Share2, ShieldCheck, Tag, Timer } from "lucide-react";
import { Skeleton } from "../../primitives/skeleton";
import { Button } from "../../primitives/button";
import { fmt } from "../../record/format";
import { Zap } from "lucide-react";
import { RecordStamps, RecordUserActions, type FormSidebarStamp } from "../../record/FormSidebar";
import { useFrappeSettings as useSettings } from "../FrappeProvider";
import { describeError, safeErrorText } from "../feedback/FrappeErrorState";
import { useQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { frappeKeys } from "../contract";
import { useFrappeApi } from "../FrappeProvider";
import { RecordRailCard, RecordRailFooter, composeRecordSections, type RecordRailSectionDef, type RecordSectionsOptions } from "../../record/RecordRail";
import { useLocale } from "../../theme/ThemeProvider";
import type { DocInfo, FrappeDoc, MetaBundle } from "../contract";
import { useDeniedControls, useFrappeSettings } from "../FrappeProvider";
import { permitted } from "../services/permissions";
import { failClosedPermissions, usePermissions, type PermissionsResult } from "../hooks/usePermissions";
import { useCan } from "../hooks/useCan";
import { FrappeAssignTo, type FrappeAssignToProps } from "./FrappeAssignTo";
import { FrappeAttachments, type FrappeAttachmentsProps } from "./FrappeAttachments";
import { FrappeComments, type FrappeCommentsProps } from "./FrappeComments";
import { FrappeDocTags, type FrappeDocTagsProps } from "./FrappeDocTags";
import { FrappeSidebarShare, type FrappeSidebarShareProps } from "./FrappeSidebarShare";
import { FrappeSidebarLikes } from "./FrappeSidebarLikes";
import { FrappeFollowersBody, FrappeSeenByBody, canFollow, canSeeViews } from "./followSeen";
import { FrappeWorkflowActions } from "./FrappeWorkflowActions";
import { parseFrappeTime } from "./timeline";
import { FrappeRecordTasks, useRecordTasks, type FrappeRecordTasksProps } from "./FrappeRecordTasks";
import { useFormatContext, useFrappeCapabilities } from "../FrappeProvider";
import { useRefreshDoc } from "../hooks/useDoc";
import { PlaybookBody, SayrLifecycleBody, SlaBody, useSayrCall, useSayrLifecycle, type SayrLifecycleController, type SlaCountdownOptions, type UseSayrLifecycleArgs } from "./lifecycleCards/railCards";
import { RECORD_PAGE_METHOD, type RecordPageData } from "./lifecycleCards/recordPage";
import { htmlToText } from "../../record/sanitize";
import { frappeDocTitle } from "./data";

/** The built-in sections' ids (the same ids SayrRecordPage's cards use). */
export type FrappeRecordSectionId = "lifecycle" | "assignment" | "sla" | "playbook" | "tasks" | "attachments" | "notes" | "tags" | "shared" | "followers" | "seen" | "likes";
/** Every built-in, in the rail's order (CRM-REC-07: pinned Lifecycle → Assignment → Tasks → … → Attachments → app sections). */
export const FRAPPE_RECORD_SECTIONS: readonly FrappeRecordSectionId[] = ["lifecycle", "assignment", "sla", "playbook", "tasks", "notes", "attachments", "tags", "shared", "followers", "seen", "likes"];
/** The built-ins a record page shows unless told otherwise. 0.12.0-record.3: EVERY built-in (complete by default) — each
 *  still needs its feature (SLA / Playbook / Sayr's Lifecycle: the site's `sayr` capability and Sayr knowing the DocType;
 *  a workflow for Lifecycle, `track_changes` for Followed By, `track_seen` / `track_views` for
 *  Seen By, not a Single for Tags, the ToDo list readable for Tasks); opt out with `exclude` or `{ <id>: false }`. */
export const DEFAULT_FRAPPE_RECORD_SECTIONS: readonly FrappeRecordSectionId[] = FRAPPE_RECORD_SECTIONS;
/** The record.1 / record.2 default (no Tasks; Followed By, Seen By and Likes opt-in): `sections={{ sections: LEGACY_… }}`. */
export const LEGACY_FRAPPE_RECORD_SECTIONS: readonly FrappeRecordSectionId[] = ["lifecycle", "assignment", "notes", "attachments", "tags", "shared"];

export interface FrappeRecordSectionsOptions extends RecordSectionsOptions, Partial<Record<FrappeRecordSectionId, boolean>> {
  /** The built-ins to offer (default `DEFAULT_FRAPPE_RECORD_SECTIONS`); a built-in also needs its feature on the DocType
   *  (a workflow for Lifecycle, `track_changes` for Followed By, `track_seen` / `track_views` for Seen By, not a Single for
   *  Tags). Then `include` / `exclude` / `order` / `replace` / `extra` apply. */
  sections?: readonly FrappeRecordSectionId[];
  /** No change from the rail (every add / remove left out). The leaves' own permission checks apply either way. */
  readOnly?: boolean;
  /** After a change the rail made (an assignment, a share …): e.g. the page's "Saved" toast. */
  onChanged?: (section: FrappeRecordSectionId) => void;
  /** The Lifecycle section's "View full lifecycle". */
  onViewLifecycle?: () => void;
  /** Passed to the leaves. */
  assignProps?: Partial<Omit<FrappeAssignToProps, "doc" | "docinfo" | "bundle" | "user" | "layout">>;
  attachmentsProps?: Partial<Omit<FrappeAttachmentsProps, "doctype" | "name" | "doc" | "bundle" | "docinfo">>;
  commentsProps?: Partial<Omit<FrappeCommentsProps, "doctype" | "name" | "docinfo">>;
  tagsProps?: Partial<Pick<FrappeDocTagsProps, "addMethod" | "removeMethod">>;
  shareProps?: Partial<Pick<FrappeSidebarShareProps, "methods" | "searchUsers" | "sharingDisabled" | "labels">>;
  /** Section titles (defaults: the package's words in the page language). */
  labels?: Partial<Record<FrappeRecordSectionId, string>>;
  /** 0.12.0-record.3: the form has unsaved edits (Sayr's lifecycle moves wait for a save). */
  dirty?: boolean;
  /** 0.12.0-record.3: the SLA card's countdown (`SlaCountdownOptions`; default on, `false`: due dates only). */
  slaCountdown?: boolean | SlaCountdownOptions;
  /** 0.12.0-record.3: after a Sayr lifecycle move (the page reads the record again itself). */
  onLifecycleMoved?: () => void;
  /** 0.12.0-record.3: the Tasks section's options (`FrappeRecordTasks`: `methods`). */
  tasksProps?: Partial<Pick<FrappeRecordTasksProps, "methods" | "emptyLabel">>;
  /** 0.12.0-record.4: before a Sayr lifecycle move (e.g. the form's `checkMandatory()`): false stops it. */
  beforeLifecycleMove?: () => boolean | Promise<boolean>;
  /** 0.12.0-record.5: Sayr's `record_page` answer when the page has read it already (SayrRecordPage): the Lifecycle, SLA,
   *  Playbook and Tasks sections, the footer and the load error come from it (no second request, no capability check). */
  sayrPage?: SayrRecordPageSource;
  /** 0.12.0-record.5: with `sayrPage`, a section whose capability is absent (no SLA, no playbook) says so instead of
   *  being left out (SayrRecordPage `railPlaceholders`). */
  placeholders?: boolean;
  /** 0.12.0-record.5: Desk's `frm.sidebar.add_user_action` links, as a rail section ("actions") and in the sidebar. */
  userActions?: { label: string; onClick: () => void }[];
  /** 0.12.0-record.5: without `permissions`, the rights count as known only once the session's roles are (default true;
   *  `false`: the server's answer alone, as before). */
  requireKnownRoles?: boolean;
  /** 0.12.0-record.5: clock for the footer's relative times (tests). */
  now?: number;
  /** 0.12.0-record.5: the comment count's click (default: scroll to and focus the comment box). */
  onCommentsClick?: () => void;
  /** 0.12.0-record.5: ask before a Sayr lifecycle move (the app's rule; the server's `requires_confirmation` asks anyway):
   *  `true` every move, or per action (a string is the question). */
  confirmTransitions?: UseSayrLifecycleArgs["confirm"];
  /** 0.12.0-record.5: the sections' icons (defaults: the package's). */
  icons?: Partial<Record<FrappeRecordSectionId, React.ComponentType<{ className?: string }>>>;
  /** 0.12.0-record.5: the Lifecycle diagram's title words (the record's type) and the deprecated "View full lifecycle" href. */
  typeLabel?: string;
  lifecycleHref?: (lifecycle: string) => string;
}

/** 0.12.0-record.5: a `record_page` answer as `useSayrCall` gives it. */
export interface SayrRecordPageSource {
  data?: RecordPageData;
  pending: boolean;
  error?: Error;
  reload: () => Promise<void> | void;
}

export interface UseFrappeRecordSectionsArgs extends FrappeRecordSectionsOptions {
  doctype: string;
  name: string;
  /** The document as the page holds it (unsaved → no sections: Desk hides the sidebar of a new document). */
  doc?: FrappeDoc;
  docinfo?: DocInfo;
  bundle?: MetaBundle;
  /** The user's rights (`usePermissions`); computed from doc / bundle / docinfo when omitted. */
  permissions?: PermissionsResult;
}

export interface FrappeRecordSections {
  /** The rail's sections, composed (`RecordRail sections`). Empty for an unsaved document. */
  sections: RecordRailSectionDef[];
  /** The rail's footer (Created by / Last edited by), or null before the document is read. */
  footer: React.ReactNode;
  /** 0.12.0-record.4: the Sayr lifecycle's transition controller (the Lifecycle card's), for the toolbar's Actions
   *  (`SayrLifecycleToolbarActions`) — null without a Sayr lifecycle on this record. */
  lifecycle: SayrLifecycleController | null;
  /** 0.12.0-record.4: Sayr's `record_page` is being read (whether a Sayr lifecycle supersedes a Frappe Workflow is not
   *  known yet). */
  lifecyclePending: boolean;
  /** 0.12.0-record.5: before the sections (a failed `record_page` read, as a line). */
  before: React.ReactNode;
  /** 0.12.0-record.5: each Frappe section's body (the leaf with its gating, no card) — the ONE implementation the rail's
   *  cards and Desk's sidebar layout (FrappeFormSidebar) both draw. Absent: the section does not apply. */
  bodies: FrappeRecordSectionBodies;
}

/** 0.12.0-record.5: the bodies of the Frappe sections (`"rail"`: inside a rail card; `"sidebar"`: Desk's sidebar layout). */
export type FrappeRecordSectionBodies = Partial<Record<FrappeRecordSectionId | "actions", (variant: "rail" | "sidebar") => React.ReactNode>>;

/** 0.12.0-record.5: the record's created / last-edited stamps (one resolver for the rail footer and FrappeFormSidebar):
 *  the full names from the page's record_page header when given, else docinfo's `user_info`. */
export function frappeRecordStamps(doc: FrappeDoc, docinfo: DocInfo | undefined, user: string, header?: { owner?: string; owner_name?: string | null; modified_by?: string; modified_by_name?: string | null; creation?: string; modified?: string } | null): { created?: FormSidebarStamp; modified?: FormSidebarStamp } {
  const who = (u: string, given?: string | null) => given || docinfo?.user_info?.[u]?.fullname || u;
  const stamp = (u: unknown, given: string | null | undefined, at: unknown): FormSidebarStamp | undefined => (typeof u === "string" && u
    ? { name: who(u, given), isYou: !!user && u === user, at: parseFrappeTime(typeof at === "string" ? at : undefined) || undefined } : undefined);
  return header
    ? { created: stamp(header.owner, header.owner_name, header.creation), modified: stamp(header.modified_by, header.modified_by_name, header.modified) }
    : { created: stamp(doc.owner, undefined, doc.creation), modified: stamp(doc.modified_by, undefined, doc.modified) };
}

/** Scroll to and focus a comment box on the page (the rail's or the sidebar's), or call the host's handler. */
function focusComments(onClick?: () => void) {
  if (onClick) { onClick(); return; }
  if (typeof document === "undefined") return;
  // the comment box first (a comma list would return the first match in document order — the container)
  const box = document.querySelector<HTMLElement>("[data-rail-comments] [data-sf-comment-box]") ?? document.querySelector<HTMLElement>("[data-sf-comment-box]")
    ?? document.querySelector<HTMLElement>("[data-rail-comments]");
  box?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  (box?.querySelector<HTMLElement>("textarea, [contenteditable=true], input, button") ?? box)?.focus?.();
}

/**
 * The Frappe record page's rail: section definitions over the existing leaves, and its footer. Pure composition — use
 * with `<RecordRail sections={…} footer={…} />` (FrappeRecordPage does), or pick sections for an app's own rail.
 */
export function useFrappeRecordSections(args: UseFrappeRecordSectionsArgs): FrappeRecordSections {
  const { doctype, name, doc, docinfo, bundle, readOnly, onChanged, onViewLifecycle, assignProps, attachmentsProps, commentsProps, tagsProps, shareProps, labels } = args;
  const { t, language } = useLocale();
  const { session } = useFrappeSettings();
  const server = usePermissions(bundle, doc, docinfo);
  // 0.12.0-record.5: used alone (no `permissions` from a page), the rights count as known only once the session's roles
  // are — the record page's rule (`requireKnownRoles`), so every host of the sections fails closed the same way
  const rolesKnown = useCan(doctype).known;
  const own = React.useMemo(() => (args.requireKnownRoles !== false && !rolesKnown ? failClosedPermissions(server) : server), [args.requireKnownRoles, rolesKnown, server]);
  const perms = args.permissions ?? own;
  const meta = bundle?.meta;
  const saved = !!doc && !doc.__islocal;
  const user = session?.user ?? "";
  const label = (id: FrappeRecordSectionId, fallback: string) => labels?.[id] ?? fallback;
  // 0.12.0-record.3: `{ <id>: false }` leaves a built-in out, `{ <id>: true }` adds one `sections` did not list
  const enabled = new Set(args.sections ?? DEFAULT_FRAPPE_RECORD_SECTIONS);
  for (const id of FRAPPE_RECORD_SECTIONS) { if (args[id] === false) enabled.delete(id); else if (args[id] === true) enabled.add(id); }
  // Tasks (the record's ToDos): offered once the list could be read (a site / user that cannot read ToDo has none)
  // (the page's own record_page lists them: no second read)
  const wantTasks = !args.sayrPage && enabled.has("tasks") && !args.exclude?.includes("tasks") && !!doc && !doc.__islocal && !!name;
  const tasks = useRecordTasks(doctype, name, { enabled: wantTasks, method: args.tasksProps?.methods?.list });

  // 0.12.0-record.3: Sayr's Lifecycle / SLA / Playbook, only when the site DECLARES the `sayr` capability (no probe
  // otherwise) and its `record_page` knows this DocType; an error or an unknown DocType → no card, no message
  const caps = useFrappeCapabilities();
  const sayrMethod = typeof caps.sayr === "object" ? caps.sayr.recordPageMethod ?? RECORD_PAGE_METHOD : RECORD_PAGE_METHOD;
  const given = args.sayrPage;
  const wantSayr = !given && !!caps.sayr && !!doc && !doc.__islocal && !!name && ["lifecycle", "sla", "playbook"].some((id) => enabled.has(id as FrappeRecordSectionId) && !args.exclude?.includes(id));
  const ownSayr = useSayrCall<RecordPageData>(sayrMethod, { doctype, name }, `${doctype}\u0001${name}`, wantSayr);
  // 0.12.0-record.5: ONE Sayr source — the page's own answer (SayrRecordPage) or this hook's read (a Frappe record page)
  const sayr: SayrRecordPageSource = given ?? ownSayr;
  const sayrOn = !!given || wantSayr;
  const sayrData = sayrOn && (given || !ownSayr.error) ? sayr.data : undefined;
  // a save or a workflow action changes `modified`: the Sayr cards follow
  const seenModified = React.useRef<string | undefined>(undefined);
  React.useEffect(() => {
    const m = doc?.modified as string | undefined;
    if (!wantSayr || !m) return; // a given source is kept fresh by its owner
    if (seenModified.current && seenModified.current !== m) void sayr.reload();
    seenModified.current = m;
  }, [doc?.modified, wantSayr]); // eslint-disable-line react-hooks/exhaustive-deps
  const refreshDoc = useRefreshDoc();
  const formatCtx = useFormatContext();
  const sayrLc = sayrData?.lifecycle ?? null;
  const docTitle = doc ? frappeDocTitle(doc, meta) : name;
  // 0.12.0-record.4: unknown rights (or a read-only rail) → no change offered by any leaf (fail closed)
  const locked = !!readOnly || !perms.known;
  const deniedControls = useDeniedControls();
  // the right a transition / a tick needs (what execute_transition / tick_step check): unknown → undefined (none offered);
  // a workflow state's edit lock (workflowReadOnly strips write) does NOT apply to a transition — the server's own list
  // (and its can_tick) decide then; otherwise `write`
  const writeRight: boolean | undefined = !perms.known ? undefined : perms.workflowReadOnly ? true : permitted(perms, "write");
  // ONE transition controller: the Lifecycle card and the toolbar's Actions (FrappeRecordPage) share it
  const lifecycleCtl = useSayrLifecycle({
    doctype, name, data: sayrData, pending: sayrOn && sayr.pending, dirty: !!args.dirty,
    canAct: readOnly ? undefined : writeRight, deniedReason: deniedControls === "disable" ? t("rpNoWriteRight") : undefined,
    beforeMove: args.beforeLifecycleMove, doc, bundle, confirm: args.confirmTransitions,
    onMoved: async () => { await refreshDoc(doctype, name); await sayr.reload(); args.onLifecycleMoved?.(); onChanged?.("lifecycle"); },
    onRefused: () => void sayr.reload(),
  });

  const icon = (id: FrappeRecordSectionId, fallback: React.ComponentType<{ className?: string }>) => args.icons?.[id] ?? fallback;
  // with the page's own record_page (SayrRecordPage): a DocType without a deployed lifecycle has no Lifecycle / SLA /
  // Playbook; while it is read, the Lifecycle card waits (skeleton) rather than appearing late
  const noLifecycle = !!given && !!given.data && !given.data.lifecycle_deployed && !given.data.lifecycle;
  const sayrChanged = (id: FrappeRecordSectionId) => () => { if (sayrOn) void sayr.reload(); onChanged?.(id); };
  // 0.12.0-record.5: ONE implementation of each Frappe section — the leaf with its gating (`locked` always wins over the
  // host's leaf props) — drawn in a rail card here and in Desk's sidebar layout by FrappeFormSidebar (`bodies`)
  const bodies: FrappeRecordSectionBodies = {};
  if (saved && doc) {
    bodies.actions = args.userActions?.length ? () => <RecordUserActions actions={args.userActions!} /> : undefined;
    bodies.assignment = () => (user ? (
      <FrappeAssignTo layout="sidebar" doc={doc} bundle={bundle} docinfo={docinfo} user={user} userFullName={session?.fullName}
        canAssign={locked ? false : undefined} canWrite={!locked && permitted(perms, "write")} onChanged={sayrChanged("assignment")}
        comment={sayrData?.assignment.todo_description ? htmlToText(sayrData.assignment.todo_description) : undefined} {...assignProps}
        readOnly={locked || !!assignProps?.readOnly} />
    ) : given ? <Skeleton className="h-8" /> : null);
    // D9 (0.12.0-record.2): add_comment needs `read` (known): unknown rights draw no comment box (fail closed)
    bodies.notes = (variant) => variant === "sidebar" ? (
      <FrappeComments doctype={doctype} name={name} docinfo={docinfo} {...commentsProps} readOnly={locked || !permitted(perms, "read") || !!commentsProps?.readOnly} />
    ) : (
      <div className="max-h-96 overflow-y-auto pe-1" data-rail-comments="">
        <FrappeComments doctype={doctype} name={name} docinfo={docinfo} order="newest-first" {...commentsProps} readOnly={locked || !permitted(perms, "read") || !!commentsProps?.readOnly} />
      </div>
    );
    bodies.attachments = () => <FrappeAttachments doctype={doctype} name={name} doc={doc} bundle={bundle} docinfo={docinfo} {...attachmentsProps} readOnly={locked || !!attachmentsProps?.readOnly} />;
    if (enabled.has("tags") && !Number(meta?.issingle ?? 0)) bodies.tags = () => <FrappeDocTags doctype={doctype} name={name} doc={doc} bundle={bundle} docinfo={docinfo} {...tagsProps} readOnly={locked} />;
    bodies.shared = (variant) => <FrappeSidebarShare doctype={doctype} name={name} docinfo={docinfo} heading={variant === "sidebar"} {...shareProps} readOnly={locked} />;
    if (enabled.has("followers") && canFollow(meta)) bodies.followers = () => <FrappeFollowersBody doctype={doctype} name={name} user={user || undefined} docinfo={docinfo} readOnly={locked} />;
    if (enabled.has("seen") && canSeeViews(meta)) bodies.seen = () => <FrappeSeenByBody doc={doc} meta={meta} docinfo={docinfo} />;
    bodies.likes = () => <FrappeSidebarLikes doctype={doctype} name={name} docinfo={docinfo} readOnly={locked} />;
  }
  const card = (id: FrappeRecordSectionId, fallbackIcon: React.ComponentType<{ className?: string }>, title: string, action?: React.ReactNode): RecordRailSectionDef => ({
    id, label: label(id, title.replace(/ \(\d+\)$/, "")), render: () => (
      <RecordRailCard cardId={id} icon={icon(id, fallbackIcon)} title={title} action={action}>{bodies[id]?.("rail")}</RecordRailCard>
    ),
  });
  const base: RecordRailSectionDef[] = [];
  if (saved && doc) {
    const hasWorkflow = !!perms.workflow;
    if (enabled.has("lifecycle") && given && !noLifecycle) {
      base.push({
        id: "lifecycle", label: label("lifecycle", t("rpLifecycle")), pinned: true, render: () => (
          <RecordRailCard cardId="lifecycle" icon={icon("lifecycle", GitBranch)} title={sayrLc?.title ? `${label("lifecycle", t("rpLifecycle"))} · ${sayrLc.title}` : label("lifecycle", t("rpLifecycle"))}>
            <SayrLifecycleBody doctype={doctype} name={name} data={sayrData} pending={given.pending} doc={doc} docinfo={docinfo} dirty={!!args.dirty || !!readOnly}
              typeLabel={args.typeLabel} title={docTitle} lifecycleHref={args.lifecycleHref} controller={lifecycleCtl} />
          </RecordRailCard>
        ),
      });
    } else if (enabled.has("lifecycle") && sayrLc) {
      // Sayr's lifecycle supersedes a Frappe Workflow's card (one Lifecycle card)
      base.push({
        id: "lifecycle", label: label("lifecycle", t("rpLifecycle")), pinned: true, render: () => (
          <RecordRailCard cardId="lifecycle" icon={icon("lifecycle", GitBranch)} title={sayrLc.title ? `${label("lifecycle", t("rpLifecycle"))} · ${sayrLc.title}` : label("lifecycle", t("rpLifecycle"))}>
            <SayrLifecycleBody doctype={doctype} name={name} data={sayrData} pending={false} doc={doc} docinfo={docinfo} dirty={!!args.dirty || !!readOnly}
              typeLabel={args.typeLabel} title={docTitle} lifecycleHref={args.lifecycleHref} controller={lifecycleCtl} />
          </RecordRailCard>
        ),
      });
    } else if (enabled.has("lifecycle") && hasWorkflow) {
      base.push({
        id: "lifecycle", label: label("lifecycle", t("rpLifecycle")), pinned: true, render: () => (
          <RecordRailCard cardId="lifecycle" icon={GitBranch} title={label("lifecycle", t("rpLifecycle"))}>
            {/* read-only (CRM-REC-08): transitions run from the toolbar's Actions — the form's own FrappeWorkflowActions */}
            {user ? <FrappeWorkflowActions variant="rail" doc={doc} user={user} roles={session?.roles} docinfo={docinfo} onViewAll={onViewLifecycle} /> : null}
          </RecordRailCard>
        ),
      });
    }
    if (enabled.has("assignment")) base.push(card("assignment", ShieldCheck, label("assignment", t("rpAssignment"))));
    // SLA / Playbook: where Sayr deployed them; with `placeholders` (and the page's own record_page) a card that says so
    const placeholders = !!given && !!args.placeholders && !noLifecycle;
    if (enabled.has("sla") && !noLifecycle && (sayrData?.sla.deployed || placeholders)) {
      const cd = args.slaCountdown ?? true;
      base.push({
        id: "sla", label: label("sla", t("rpSla")), render: () => (
          <RecordRailCard cardId="sla" icon={icon("sla", Timer)} title={label("sla", t("rpSla"))}>
            {sayr.pending ? <Skeleton className="h-16" /> : <SlaBody data={sayrData} t={t} language={language} countdown={cd ? (cd === true ? {} : cd) : undefined} systemTimeZone={formatCtx.timeZone?.system} />}
          </RecordRailCard>
        ),
      });
    }
    if (enabled.has("playbook") && !noLifecycle && ((sayrLc?.playbook && sayrLc.status) || placeholders)) {
      const status = sayrLc?.playbook ? sayrLc.status : null;
      base.push({
        id: "playbook", label: label("playbook", t("rpPlaybook")), render: () => (
          <RecordRailCard cardId="playbook" icon={icon("playbook", ListChecks)} title={label("playbook", t("rpPlaybook"))}>
            {sayr.pending ? <Skeleton className="h-12" /> : status ? (
              <PlaybookBody doctype={doctype} name={name} status={status} t={t} onSaved={() => onChanged?.("playbook")}
                canTick={readOnly || writeRight === undefined ? "unknown" : writeRight} />
            ) : <p className="text-xs text-muted-foreground">{t("rpNoPlaybook")}</p>}
          </RecordRailCard>
        ),
      });
    }
    // Tasks: the record's ToDos — from the page's record_page (SayrRecordPage), else the ToDo list
    const taskList = given ? given.data?.tasks : tasks.data;
    if (given ? enabled.has("tasks") && !args.exclude?.includes("tasks") : wantTasks && tasks.data) {
      const count = (taskList ?? []).filter((x) => x.status === "Open").length;
      base.push({
        id: "tasks", label: label("tasks", t("rpTasks")), render: () => (
          <RecordRailCard cardId="tasks" icon={icon("tasks", CheckSquare)} title={count ? `${label("tasks", t("rpTasks"))} (${count})` : label("tasks", t("rpTasks"))}>
            {given && given.pending ? <Skeleton className="h-12" /> : (
              <FrappeRecordTasks doctype={doctype} name={name} tasks={taskList ?? []} canWrite={!readOnly && permitted(perms, "write")} onChanged={sayrChanged("tasks")} {...args.tasksProps} />
            )}
          </RecordRailCard>
        ),
      });
    }
    if (enabled.has("notes")) {
      const count = docinfo?.comments?.length ?? 0;
      const title = label("notes", t("sbComments"));
      // the comment count (Desk's sidebar stats): a button that takes the viewer to the comment box (or the host's
      // `onCommentsClick`)
      base.push(card("notes", MessageSquare, count ? `${title} (${count})` : title, count ? (
        <Button type="button" variant="ghost" size="icon-sm" className="h-7 w-auto gap-1 px-1.5 text-xs text-muted-foreground" data-rail-comment-count=""
          aria-label={fmt(t("sbCommentCount"), count)} title={t("sbComments")} onClick={() => focusComments(args.onCommentsClick)}>
          <MessageSquare className="size-3.5" aria-hidden />{count}
        </Button>
      ) : undefined));
    }
    if (enabled.has("attachments")) base.push(card("attachments", Paperclip, label("attachments", t("rpAttachments"))));
    if (bodies.tags) base.push(card("tags", Tag, label("tags", t("rxTags"))));
    if (enabled.has("shared")) base.push(card("shared", Share2, label("shared", t("rxShared"))));
    if (bodies.followers) base.push(card("followers", BellRing, label("followers", t("rxFollowers"))));
    if (bodies.seen) base.push(card("seen", Eye, label("seen", t("rxSeenBy"))));
    if (enabled.has("likes")) base.push(card("likes", Heart, label("likes", t("rxLikes"))));
    // Desk's `add_user_action` links (the sidebar's first block): a section of their own when given
    if (args.userActions?.length) base.unshift({
      id: "actions", label: label("actions" as FrappeRecordSectionId, t("rpUserActions")), render: () => (
        <RecordRailCard cardId="actions" icon={icon("actions" as FrappeRecordSectionId, Zap)} title={label("actions" as FrappeRecordSectionId, t("rpUserActions"))}>
          {bodies.actions!("rail")}
        </RecordRailCard>
      ),
    });
  }
  const sections = composeRecordSections(base, args);

  let footer: React.ReactNode = null;
  if (saved && doc) {
    // 0.12.0-record.5: ONE footer — Desk's wording ("You last edited this · 2h ago"), modified first, `<time dateTime>`
    // (RecordStamps, shared with FrappeFormSidebar); the names from the page's record_page (SayrRecordPage: the
    // header's full names) or docinfo
    const h = given?.data?.header;
    const stamps = frappeRecordStamps(doc, docinfo, user, h);
    footer = given && !h ? null : (
      <div data-rail-footer="">
        <RecordRailFooter lines={[]} className={given ? "text-[11px] text-muted-foreground" : undefined}>
          <RecordStamps created={stamps.created} modified={stamps.modified} now={args.now} className="text-[11px]" />
        </RecordRailFooter>
      </div>
    );
  }
  // a failed read of the page's own record_page: one line before the sections (a raw text only for a developer)
  const settings = useSettings();
  const rawOk = !!settings.developerMode && !!settings.canSeeTraceback;
  // 0.12.0-record.5 (atom #6): ONE rail-level line for a failed rail read — the page's record_page (any failure, as
  // before), this hook's own record_page read or the shared docinfo re-read (only when retrying can help: network / 5xx
  // / rate limit / unavailable; a refusal or an unknown DocType still shows nothing) — with ONE Retry re-running each
  // failed read (the same refetch / reload the reads use)
  const api = useFrappeApi();
  const infoQ = useQuery<DocInfo>({
    queryKey: frappeKeys.docinfo(doctype, name ?? ""),
    queryFn: () => api.getDocInfo(doctype, name),
    enabled: false, // observes the shared docinfo query (useDoc / useDocInfo read it); never a request of its own
  });
  const retryable = (e: unknown) => !!e && ["network", "server", "rate_limited", "unavailable"].includes(describeError(e).kind);
  const sayrFailed = given?.error ?? (wantSayr && retryable(ownSayr.error) ? ownSayr.error : undefined);
  const infoFailed = saved && !!name && infoQ.isError && retryable(infoQ.error) ? infoQ.error : undefined;
  const railError = sayrFailed ?? infoFailed;
  const retryRail = () => { if (sayrFailed) void sayr.reload(); if (infoFailed) void infoQ.refetch(); };
  const before = railError ? (
    <div role="alert" data-rail-load-error="" className="flex flex-wrap items-center gap-2 text-xs text-destructive">
      <span className="min-w-0 flex-1">{safeErrorText(railError, t("rpLoadFailed"), rawOk)}</span>
      {retryable(sayrFailed) || infoFailed ? (
        <Button type="button" size="sm" variant="outline" className="h-7 gap-1 px-2 text-xs" onClick={retryRail} data-rail-retry="">
          <RefreshCw aria-hidden className="size-3.5" />{t("retry")}
        </Button>
      ) : null}
    </div>
  ) : null;
  return { sections, footer, lifecycle: sayrLc && saved ? lifecycleCtl : null, lifecyclePending: sayrOn && sayr.pending, before, bodies };
}
