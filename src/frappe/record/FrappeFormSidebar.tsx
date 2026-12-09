/**
 * FrappeFormSidebar — Desk's form sidebar for any DocType (Frappe 15.110 `form/sidebar/form_sidebar.js`), over the
 * package client. 0.12.0 final: a THIN ADAPTER of the canonical record rail — it draws exactly the record page's rail
 * (`useFrappeRecordSections` → `RecordRail`: the same cards, glass, order, Customize and saved choice per DocType as
 * FrappeRecordPage, key `sf-record-rail:<doctype>`), never a Desk sidebar layout of its own.
 *
 * ONE docinfo: every section reads the shared docinfo query (`useRecordDocInfo` → `frappeKeys.docinfo`, seeded by getdoc
 * through `useDoc`) and every write ends in `applyDocInfoChange`. Request economy: the rail's sections that would read
 * more (Sayr's Lifecycle / SLA / Playbook, Tasks' ToDo list) and the Frappe Workflow card are left out, as before.
 *
 * Desk's parts → the rail: assign → Assignment, attachments, tags, share → Shared With, followers, seenBy → Seen By,
 * stats → Likes (+ the Comments card's count), meta → the rail footer, comments → Comments, userActions → Actions.
 * The slots (`share`, `likes`, `comments`, `commentCount`): a node replaces that card's body (its card stays), `null`
 * leaves the card out. Desk hides the sidebar of an unsaved document (form_sidebar.js:71-74): nothing is rendered.
 * Unknown rights → nothing can be changed (`requireKnownRoles`, default true). docs/final/sidebar-adapter-props.md.
 */
import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { FormSidebarRail, FormSidebarState, formSidebarRailPlan, type FormSidebarSectionId, type FormSidebarUserAction } from "../../record/FormSidebar";
import { RecordRailLoadError, RecordRailSkeleton, RecordRailStampsFooter } from "../../record/railParts";
import { useFrappeSettings } from "../FrappeProvider";
import { recordRailStorageName } from "../../record/RecordRail";
import { safeErrorText } from "../feedback/FrappeErrorState";
import { useLocale } from "../../theme/ThemeProvider";
import { frappeKeys, type DocInfo, type FrappeDoc, type MetaBundle } from "../contract";
import { useDoc, useMetaBundle } from "../hooks";
import { useRecordDocInfo } from "./data";
import { useRecordPermissions } from "../hooks/useRecordPermissions";
import { type FrappeAssignToProps } from "./FrappeAssignTo";
import { type FrappeAttachmentsProps } from "./FrappeAttachments";
import { frappeRecordStamps, useFrappeRecordSections, type FrappeRecordSectionId } from "./recordSections";

export interface FrappeFormSidebarProps {
  doctype: string;
  name: string;
  /** The document / meta when the page has them (FrappeForm does); else read through `useDoc` / `useMetaBundle`. */
  doc?: FrappeDoc;
  bundle?: MetaBundle;
  /** docinfo when the page keeps it fresh itself; else the shared docinfo query (`useRecordDocInfo` → `useDocInfo`). */
  docinfo?: DocInfo;
  /** No changes from the sidebar (every add / remove hidden); passed on to the slots' owners by the host. */
  readOnly?: boolean;
  /** Slots: a node replaces the Shared With / Likes / Comments card's body (the card stays); `null` leaves the card out. */
  share?: React.ReactNode;
  likes?: React.ReactNode;
  comments?: React.ReactNode;
  /** Replaces the Comments card's count button (e.g. `<FrappeComments variant="count" />`); `null`: no count. */
  commentCount?: React.ReactNode;
  /** Which parts, in which order (Desk ids, mapped to the rail's cards — `FORM_SIDEBAR_RAIL_IDS`). Default: every card, in
   *  the record rail's order. Desk's own rules still apply. */
  sections?: readonly FormSidebarSectionId[];
  /** Desk's `frm.sidebar.add_user_action` links (form_sidebar.js:186-193): the rail's Actions card. */
  userActions?: FormSidebarUserAction[];
  /** The Comments card's count click (default: scroll to and focus the comment box). */
  onCommentsClick?: () => void;
  onOpenFileList?: FrappeAttachmentsProps["onOpenFileList"];
  fileRecordHref?: FrappeAttachmentsProps["fileRecordHref"];
  /** Passed to the assignment section (user search, labels…). */
  assignProps?: Partial<Pick<FrappeAssignToProps, "searchUsers" | "labels" | "withDetails" | "onChanged">>;
  /** Clock for the relative times (tests). */
  now?: number;
  /** 0.12.0-record.5: unknown rights (roles / permissions not loaded) → nothing can be changed (fail closed, as the
   *  record rail). `false` restores the pre-record.5 behaviour (changes offered until the server refuses them). */
  requireKnownRoles?: boolean;
  /** Classes of the rail's `aside`. */
  className?: string;
  /** 0.12.0 final: where Customize keeps the choice (the FULL localStorage name). Default `sf-record-rail:<doctype>` —
   *  FrappeRecordPage's key, so the sidebar and the record page share the viewer's choice. */
  storageKey?: string;
  /** 0.12.0 final: offer "Customize sections" above the cards (default true). */
  customize?: boolean;
  /** 0.12.0 final: "glass" (default, the record page's glass cards) or "plain". */
  surface?: "glass" | "plain";
}

export function FrappeFormSidebar({
  doctype, name, doc: givenDoc, bundle: givenBundle, docinfo: givenInfo, readOnly, share, likes, comments, commentCount, sections, userActions, onCommentsClick, onOpenFileList, fileRecordHref,
  assignProps, now, requireKnownRoles = true, className, storageKey, customize, surface,
}: FrappeFormSidebarProps) {
  const { t } = useLocale();
  const { session } = useFrappeSettings();
  const unsaved = !!givenDoc?.__islocal;
  const docQ = useDoc(givenDoc || !name ? undefined : doctype, givenDoc ? undefined : name);
  const metaQ = useMetaBundle(givenBundle ? undefined : doctype);
  const doc = givenDoc ?? docQ.data?.doc;
  const bundle = givenBundle ?? metaQ.data;
  // with a given doc, the shared docinfo query runs on its own (a doc loaded by `useDoc` has seeded it — no second request)
  const infoQ = useRecordDocInfo(givenDoc && !unsaved ? doctype : undefined, givenDoc ? name : undefined, givenInfo);
  const info = givenInfo ?? (givenDoc ? infoQ.data : docQ.data?.docinfo);
  const qc = useQueryClient();
  // the record page's permission frame (unknown session roles fail closed unless `requireKnownRoles={false}`)
  const perms = useRecordPermissions(doctype, bundle, doc, info, requireKnownRoles);
  // Desk's ids → the rail's (the host's order when `sections` is given)
  const plan = formSidebarRailPlan(sections);
  const exclude = [share === null && "shared", likes === null && "likes", comments === null && "notes"].filter(Boolean) as FrappeRecordSectionId[];
  const slotBodies: Partial<Record<FrappeRecordSectionId, React.ReactNode>> = {};
  if (share != null) slotBodies.shared = share;
  if (likes != null) slotBodies.likes = likes;
  if (comments != null) slotBodies.notes = comments;
  // 0.12.0-rc.1: "stats" without "comments" — the Comments card shows only its count (header), no composer / list
  else if (plan.countOnly) slotBodies.notes = false;
  // the record rail's sections (no Sayr / Tasks / Workflow card: no extra request)
  const rail = useFrappeRecordSections({
    doctype, name: doc?.name ?? name, doc: info ? doc : undefined, bundle, docinfo: givenInfo, permissions: perms, readOnly,
    lifecycle: false, sla: false, playbook: false, tasks: false,
    assignProps, attachmentsProps: { onOpenFileList, fileRecordHref },
    userActions, onCommentsClick, now, slotBodies,
    commentCount: !plan.count ? null : commentCount,
    exclude, ...(plan.ids ? { include: plan.ids, order: plan.ids } : {}),
  });

  if (unsaved || doc?.__islocal) return null;
  if (!doc || !bundle || !info) {
    const error = (givenDoc ? infoQ.error : docQ.error) ?? metaQ.error;
    if (error) {
      const retry = () => { void (givenDoc ? qc.invalidateQueries({ queryKey: frappeKeys.docinfo(doctype, name), exact: true }) : docQ.refetch()); if (metaQ.error) void metaQ.refetch(); };
      return <FormSidebarState surface={surface} className={className}><RecordRailLoadError message={safeErrorText(error, t("sbLoadFailed"))} onRetry={retry} /></FormSidebarState>;
    }
    return <FormSidebarState busy surface={surface} className={className}><RecordRailSkeleton /></FormSidebarState>;
  }
  // the footer's names from the docinfo this sidebar holds (its `user_info`; the rail's own reads the given docinfo only)
  const stamps = frappeRecordStamps(doc, info, session?.user ?? "");
  return (
    <FormSidebarRail sections={rail.sections} footer={plan.footer ? <RecordRailStampsFooter created={stamps.created} modified={stamps.modified} now={now} /> : null} before={rail.before}
      storageKey={storageKey ?? recordRailStorageName(doctype)} customize={customize} surface={surface} className={className} />
  );
}
