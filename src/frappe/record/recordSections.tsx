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
import { BellRing, Eye, GitBranch, Heart, MessageSquare, Paperclip, Share2, ShieldCheck, Tag } from "lucide-react";
import { RecordRailCard, RecordRailFooter, composeRecordSections, type RecordRailSectionDef, type RecordSectionsOptions } from "../../record/RecordRail";
import { relativeTime } from "../../lib/relative-time";
import { useLocale } from "../../theme/ThemeProvider";
import type { DocInfo, FrappeDoc, MetaBundle } from "../contract";
import { useFrappeSettings } from "../FrappeProvider";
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

/** The built-in sections' ids (the same ids SayrRecordPage's cards use). */
export type FrappeRecordSectionId = "lifecycle" | "assignment" | "attachments" | "notes" | "tags" | "shared" | "followers" | "seen" | "likes";
/** Every built-in, in the rail's order (CRM-REC-07: pinned Lifecycle → Assignment → … → Attachments → app sections). */
export const FRAPPE_RECORD_SECTIONS: readonly FrappeRecordSectionId[] = ["lifecycle", "assignment", "notes", "attachments", "tags", "shared", "followers", "seen", "likes"];
/** The built-ins a record page shows unless told otherwise (Followed By, Seen By and Likes are opt-in, as in the CRM). */
export const DEFAULT_FRAPPE_RECORD_SECTIONS: readonly FrappeRecordSectionId[] = ["lifecycle", "assignment", "notes", "attachments", "tags", "shared"];

export interface FrappeRecordSectionsOptions extends RecordSectionsOptions {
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
  const enabled = new Set(args.sections ?? DEFAULT_FRAPPE_RECORD_SECTIONS);
  const changed = (id: FrappeRecordSectionId) => () => onChanged?.(id);

  const base: RecordRailSectionDef[] = [];
  if (saved && doc) {
    const hasWorkflow = !!perms.workflow;
    if (enabled.has("lifecycle") && hasWorkflow) {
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
              canAssign={readOnly ? false : undefined} canWrite={!readOnly && permitted(perms, "write")} onChanged={changed("assignment")} {...assignProps} />
          ) : null}
        </RecordRailCard>
      ),
    });
    if (enabled.has("notes")) {
      const count = docinfo?.comments?.length ?? 0;
      base.push({
        id: "notes", label: label("notes", t("sbComments")), render: () => (
          <RecordRailCard cardId="notes" icon={MessageSquare} title={count ? `${label("notes", t("sbComments"))} (${count})` : label("notes", t("sbComments"))}>
            <div className="max-h-96 overflow-y-auto pe-1">
              {/* D9 (0.12.0-record.2): add_comment needs `read` (known): unknown rights draw no comment box (fail closed) */}
              <FrappeComments doctype={doctype} name={name} docinfo={docinfo} readOnly={readOnly || !permitted(perms, "read")} order="newest-first" {...commentsProps} />
            </div>
          </RecordRailCard>
        ),
      });
    }
    if (enabled.has("attachments")) base.push({
      id: "attachments", label: label("attachments", t("rpAttachments")), render: () => (
        <RecordRailCard cardId="attachments" icon={Paperclip} title={label("attachments", t("rpAttachments"))}>
          <FrappeAttachments doctype={doctype} name={name} doc={doc} bundle={bundle} docinfo={docinfo} readOnly={readOnly} {...attachmentsProps} />
        </RecordRailCard>
      ),
    });
    if (enabled.has("tags") && !Number(meta?.issingle ?? 0)) base.push({
      id: "tags", label: label("tags", t("rxTags")), render: () => (
        <RecordRailCard cardId="tags" icon={Tag} title={label("tags", t("rxTags"))}>
          <FrappeDocTags doctype={doctype} name={name} doc={doc} bundle={bundle} docinfo={docinfo} readOnly={readOnly} {...tagsProps} />
        </RecordRailCard>
      ),
    });
    if (enabled.has("shared")) base.push({
      id: "shared", label: label("shared", t("rxShared")), render: () => (
        <RecordRailCard cardId="shared" icon={Share2} title={label("shared", t("rxShared"))}>
          <FrappeSidebarShare doctype={doctype} name={name} docinfo={docinfo} readOnly={readOnly} heading={false} {...shareProps} />
        </RecordRailCard>
      ),
    });
    if (enabled.has("followers") && canFollow(meta)) base.push({
      id: "followers", label: label("followers", t("rxFollowers")), render: () => (
        <RecordRailCard cardId="followers" icon={BellRing} title={label("followers", t("rxFollowers"))}>
          <FrappeFollowersBody doctype={doctype} name={name} user={user || undefined} docinfo={docinfo} readOnly={readOnly} />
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
          <FrappeSidebarLikes doctype={doctype} name={name} docinfo={docinfo} readOnly={readOnly} />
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
  return { sections, footer };
}
