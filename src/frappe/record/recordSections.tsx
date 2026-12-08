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
import { RecordRailCard, RecordRailFooter, composeRecordSections, type RecordRailSectionDef, type RecordSectionsOptions } from "../../record/RecordRail";
import { relativeTime } from "../../lib/relative-time";
import { useLocale } from "../../theme/ThemeProvider";
import type { DocInfo, FrappeDoc, MetaBundle } from "../contract";
import { useDeniedControls, useFrappeSettings } from "../FrappeProvider";
import { permitted } from "../services/permissions";
import { usePermissions, type PermissionsResult } from "../hooks/usePermissions";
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
import { PlaybookBody, SayrLifecycleBody, SlaBody, useSayrCall, useSayrLifecycle, type SayrLifecycleController, type SlaCountdownOptions } from "./lifecycleCards/railCards";
import { RECORD_PAGE_METHOD, type RecordPageData } from "./lifecycleCards/recordPage";
import { htmlToText } from "../../record/sanitize";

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
}

/**
 * The Frappe record page's rail: section definitions over the existing leaves, and its footer. Pure composition — use
 * with `<RecordRail sections={…} footer={…} />` (FrappeRecordPage does), or pick sections for an app's own rail.
 */
export function useFrappeRecordSections(args: UseFrappeRecordSectionsArgs): FrappeRecordSections {
  const { doctype, name, doc, docinfo, bundle, readOnly, onChanged, onViewLifecycle, assignProps, attachmentsProps, commentsProps, tagsProps, shareProps, labels } = args;
  const { t, isRTL, language } = useLocale();
  const { session } = useFrappeSettings();
  const own = usePermissions(bundle, doc, docinfo);
  const perms = args.permissions ?? own;
  const meta = bundle?.meta;
  const saved = !!doc && !doc.__islocal;
  const user = session?.user ?? "";
  const label = (id: FrappeRecordSectionId, fallback: string) => labels?.[id] ?? fallback;
  // 0.12.0-record.3: `{ <id>: false }` leaves a built-in out, `{ <id>: true }` adds one `sections` did not list
  const enabled = new Set(args.sections ?? DEFAULT_FRAPPE_RECORD_SECTIONS);
  for (const id of FRAPPE_RECORD_SECTIONS) { if (args[id] === false) enabled.delete(id); else if (args[id] === true) enabled.add(id); }
  const changed = (id: FrappeRecordSectionId) => () => onChanged?.(id);
  // Tasks (the record's ToDos): offered once the list could be read (a site / user that cannot read ToDo has none)
  const wantTasks = enabled.has("tasks") && !args.exclude?.includes("tasks") && !!doc && !doc.__islocal && !!name;
  const tasks = useRecordTasks(doctype, name, { enabled: wantTasks, method: args.tasksProps?.methods?.list });

  // 0.12.0-record.3: Sayr's Lifecycle / SLA / Playbook, only when the site DECLARES the `sayr` capability (no probe
  // otherwise) and its `record_page` knows this DocType; an error or an unknown DocType → no card, no message
  const caps = useFrappeCapabilities();
  const sayrMethod = typeof caps.sayr === "object" ? caps.sayr.recordPageMethod ?? RECORD_PAGE_METHOD : RECORD_PAGE_METHOD;
  const wantSayr = !!caps.sayr && !!doc && !doc.__islocal && !!name && ["lifecycle", "sla", "playbook"].some((id) => enabled.has(id as FrappeRecordSectionId) && !args.exclude?.includes(id));
  const sayr = useSayrCall<RecordPageData>(sayrMethod, { doctype, name }, `${doctype}\u0001${name}`, wantSayr);
  const sayrData = wantSayr && !sayr.error ? sayr.data : undefined;
  // a save or a workflow action changes `modified`: the Sayr cards follow
  const seenModified = React.useRef<string | undefined>(undefined);
  React.useEffect(() => {
    const m = doc?.modified as string | undefined;
    if (!wantSayr || !m) return;
    if (seenModified.current && seenModified.current !== m) void sayr.reload();
    seenModified.current = m;
  }, [doc?.modified, wantSayr]); // eslint-disable-line react-hooks/exhaustive-deps
  const refreshDoc = useRefreshDoc();
  const formatCtx = useFormatContext();
  const sayrLc = sayrData?.lifecycle ?? null;
  const titleField = meta?.title_field;
  const docTitle = doc ? htmlToText(String((titleField && doc[titleField]) || "")) || doc.name : name;
  // 0.12.0-record.4: unknown rights (or a read-only rail) → no change offered by any leaf (fail closed)
  const locked = !!readOnly || !perms.known;
  const deniedControls = useDeniedControls();
  // the right a transition / a tick needs (what execute_transition / tick_step check): unknown → undefined (none offered);
  // a workflow state's edit lock (workflowReadOnly strips write) does NOT apply to a transition — the server's own list
  // (and its can_tick) decide then; otherwise `write`
  const writeRight: boolean | undefined = !perms.known ? undefined : perms.workflowReadOnly ? true : permitted(perms, "write");
  // ONE transition controller: the Lifecycle card and the toolbar's Actions (FrappeRecordPage) share it
  const lifecycleCtl = useSayrLifecycle({
    doctype, name, data: sayrData, pending: wantSayr && sayr.pending, dirty: !!args.dirty,
    canAct: readOnly ? undefined : writeRight, deniedReason: deniedControls === "disable" ? t("rpNoWriteRight") : undefined,
    beforeMove: args.beforeLifecycleMove,
    onMoved: async () => { await refreshDoc(doctype, name); await sayr.reload(); args.onLifecycleMoved?.(); onChanged?.("lifecycle"); },
    onRefused: () => void sayr.reload(),
  });

  const base: RecordRailSectionDef[] = [];
  if (saved && doc) {
    const hasWorkflow = !!perms.workflow;
    if (enabled.has("lifecycle") && sayrLc) {
      // Sayr's lifecycle supersedes a Frappe Workflow's card (one Lifecycle card)
      base.push({
        id: "lifecycle", label: label("lifecycle", t("rpLifecycle")), pinned: true, render: () => (
          <RecordRailCard cardId="lifecycle" icon={GitBranch} title={sayrLc.title ? `${label("lifecycle", t("rpLifecycle"))} · ${sayrLc.title}` : label("lifecycle", t("rpLifecycle"))}>
            <SayrLifecycleBody doctype={doctype} name={name} data={sayrData} pending={false} doc={doc} docinfo={docinfo} dirty={!!args.dirty || !!readOnly}
              title={docTitle} controller={lifecycleCtl} />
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
    if (enabled.has("assignment")) base.push({
      id: "assignment", label: label("assignment", t("rpAssignment")), render: () => (
        <RecordRailCard cardId="assignment" icon={ShieldCheck} title={label("assignment", t("rpAssignment"))}>
          {user ? (
            <FrappeAssignTo layout="sidebar" doc={doc} bundle={bundle} docinfo={docinfo} user={user} userFullName={session?.fullName}
              canAssign={locked ? false : undefined} canWrite={!locked && permitted(perms, "write")} onChanged={changed("assignment")} {...assignProps}
              readOnly={locked || !!assignProps?.readOnly} />
          ) : null}
        </RecordRailCard>
      ),
    });
    if (enabled.has("sla") && sayrData?.sla.deployed) {
      const cd = args.slaCountdown ?? true;
      base.push({
        id: "sla", label: label("sla", t("rpSla")), render: () => (
          <RecordRailCard cardId="sla" icon={Timer} title={label("sla", t("rpSla"))}>
            <SlaBody data={sayrData} t={t} language={language} countdown={cd ? (cd === true ? {} : cd) : undefined} systemTimeZone={formatCtx.timeZone?.system} />
          </RecordRailCard>
        ),
      });
    }
    if (enabled.has("playbook") && sayrLc?.playbook && sayrLc.status) {
      const status = sayrLc.status;
      base.push({
        id: "playbook", label: label("playbook", t("rpPlaybook")), render: () => (
          <RecordRailCard cardId="playbook" icon={ListChecks} title={label("playbook", t("rpPlaybook"))}>
            <PlaybookBody doctype={doctype} name={name} status={status} t={t} onSaved={() => onChanged?.("playbook")}
              canTick={readOnly || writeRight === undefined ? "unknown" : writeRight} />
          </RecordRailCard>
        ),
      });
    }
    if (wantTasks && tasks.data) {
      const count = tasks.data.filter((x) => x.status === "Open").length;
      base.push({
        id: "tasks", label: label("tasks", t("rpTasks")), render: () => (
          <RecordRailCard cardId="tasks" icon={CheckSquare} title={count ? `${label("tasks", t("rpTasks"))} (${count})` : label("tasks", t("rpTasks"))}>
            <FrappeRecordTasks doctype={doctype} name={name} tasks={tasks.data} canWrite={!readOnly && permitted(perms, "write")} onChanged={changed("tasks")} {...args.tasksProps} />
          </RecordRailCard>
        ),
      });
    }
    if (enabled.has("notes")) {
      const count = docinfo?.comments?.length ?? 0;
      base.push({
        id: "notes", label: label("notes", t("sbComments")), render: () => (
          <RecordRailCard cardId="notes" icon={MessageSquare} title={count ? `${label("notes", t("sbComments"))} (${count})` : label("notes", t("sbComments"))}>
            <div className="max-h-96 overflow-y-auto pe-1">
              {/* D9 (0.12.0-record.2): add_comment needs `read` (known): unknown rights draw no comment box (fail closed) */}
              <FrappeComments doctype={doctype} name={name} docinfo={docinfo} readOnly={locked || !permitted(perms, "read")} order="newest-first" {...commentsProps} />
            </div>
          </RecordRailCard>
        ),
      });
    }
    if (enabled.has("attachments")) base.push({
      id: "attachments", label: label("attachments", t("rpAttachments")), render: () => (
        <RecordRailCard cardId="attachments" icon={Paperclip} title={label("attachments", t("rpAttachments"))}>
          <FrappeAttachments doctype={doctype} name={name} doc={doc} bundle={bundle} docinfo={docinfo} readOnly={locked} {...attachmentsProps} />
        </RecordRailCard>
      ),
    });
    if (enabled.has("tags") && !Number(meta?.issingle ?? 0)) base.push({
      id: "tags", label: label("tags", t("rxTags")), render: () => (
        <RecordRailCard cardId="tags" icon={Tag} title={label("tags", t("rxTags"))}>
          <FrappeDocTags doctype={doctype} name={name} doc={doc} bundle={bundle} docinfo={docinfo} readOnly={locked} {...tagsProps} />
        </RecordRailCard>
      ),
    });
    if (enabled.has("shared")) base.push({
      id: "shared", label: label("shared", t("rxShared")), render: () => (
        <RecordRailCard cardId="shared" icon={Share2} title={label("shared", t("rxShared"))}>
          <FrappeSidebarShare doctype={doctype} name={name} docinfo={docinfo} readOnly={locked} heading={false} {...shareProps} />
        </RecordRailCard>
      ),
    });
    if (enabled.has("followers") && canFollow(meta)) base.push({
      id: "followers", label: label("followers", t("rxFollowers")), render: () => (
        <RecordRailCard cardId="followers" icon={BellRing} title={label("followers", t("rxFollowers"))}>
          <FrappeFollowersBody doctype={doctype} name={name} user={user || undefined} docinfo={docinfo} readOnly={locked} />
        </RecordRailCard>
      ),
    });
    if (enabled.has("seen") && canSeeViews(meta)) base.push({
      id: "seen", label: label("seen", t("rxSeenBy")), render: () => (
        <RecordRailCard cardId="seen" icon={Eye} title={label("seen", t("rxSeenBy"))}>
          <FrappeSeenByBody doc={doc} meta={meta} docinfo={docinfo} />
        </RecordRailCard>
      ),
    });
    if (enabled.has("likes")) base.push({
      id: "likes", label: label("likes", t("rxLikes")), render: () => (
        <RecordRailCard cardId="likes" icon={Heart} title={label("likes", t("rxLikes"))}>
          <FrappeSidebarLikes doctype={doctype} name={name} docinfo={docinfo} readOnly={locked} />
        </RecordRailCard>
      ),
    });
  }
  const sections = composeRecordSections(base, args);

  let footer: React.ReactNode = null;
  if (saved && doc) {
    const who = (u: unknown) => (typeof u === "string" && u ? docinfo?.user_info?.[u]?.fullname || u : undefined);
    const when = (at: unknown) => {
      const ms = parseFrappeTime(typeof at === "string" ? at : undefined);
      return ms ? { when: relativeTime(ms, isRTL), whenTitle: new Intl.DateTimeFormat(language, { dateStyle: "medium", timeStyle: "short" }).format(new Date(ms)) } : {};
    };
    footer = (
      <div data-rail-footer="">
        <RecordRailFooter lines={[
          { label: t("rpCreatedBy"), who: who(doc.owner), ...when(doc.creation) },
          { label: t("rpEditedBy"), who: who(doc.modified_by), ...when(doc.modified) },
        ]} />
      </div>
    );
  }
  return { sections, footer, lifecycle: sayrLc && saved ? lifecycleCtl : null, lifecyclePending: wantSayr && sayr.pending };
}
