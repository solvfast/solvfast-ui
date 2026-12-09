/**
 * FrappeFormSidebar — Desk's form sidebar for any DocType (Frappe 15.110 `form/sidebar/form_sidebar.js`,
 * `form/templates/form_sidebar.html`) over the package client, laid out by the Core `FormSidebar` in Desk's order:
 * Assigned To → Attachments → Tags → Share → likes · comment count → "… last edited this" / "… created this" → comments.
 *
 * ONE docinfo: every section reads the shared `useRecordDocInfo` → `useDocInfo(doctype, name)` query (key `frappeKeys.docinfo`, seeded by
 * getdoc through `useDoc`) and every write ends in `applyDocInfoChange` — the sidebar, the timeline and any other
 * docinfo reader refresh together, as Desk's `frm.sidebar.reload_docinfo` / realtime `docinfo_update` do. The Share,
 * Likes and Comments parts are slots (`share`, `likes`, `comments`), drawn at Desk's positions.
 *
 * Desk hides the sidebar of an unsaved document (form_sidebar.js:71-74): nothing is rendered for one.
 *
 * 0.12.0-record.5: an ADAPTER. Every section's content is the record rail's own implementation
 * (`useFrappeRecordSections(...).bodies`, the same leaves with the same gating as FrappeRecordPage's rail), drawn in
 * Desk's sidebar layout (Core `FormSidebar`, which keeps the `data-form-sidebar` / `data-sidebar-section` /
 * `data-sidebar-slot` DOM and the public section ids). Mapping to the rail's ids: assign → assignment, share → shared,
 * comments → notes, seenBy → seen, stats → likes + the comment count, meta → the footer stamps (`RecordStamps`),
 * userActions → the rail's "actions" section. A slot given a node replaces the section; `null` leaves it out.
 * Behaviour changes (the rail's rules): unknown rights → nothing can be changed (`requireKnownRoles`, default true);
 * `readOnly` also hides the assignment's Done / Remove; "Followed by" and "Seen by" are drawn where the DocType has them.
 */
import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import { FormSidebar, type FormSidebarSectionId, type FormSidebarUserAction } from "../../record/FormSidebar";
import { useLocale } from "../../theme/ThemeProvider";
import { frappeKeys, type DocInfo, type FrappeDoc, type MetaBundle } from "../contract";
import { useFrappeSettings } from "../FrappeProvider";
import { useDoc, useMetaBundle } from "../hooks";
import { useRecordDocInfo } from "./data";
import { failClosedPermissions, usePermissions } from "../hooks/usePermissions";
import { useCan } from "../hooks/useCan";
import { type FrappeAssignToProps } from "./FrappeAssignTo";
import { type FrappeAttachmentsProps } from "./FrappeAttachments";
import { FrappeComments } from "./FrappeComments";
import { frappeRecordStamps, useFrappeRecordSections } from "./recordSections";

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
  /** Slots at Desk's positions: Share (after Tags), Likes (stats row), Comments (last). */
  share?: React.ReactNode;
  likes?: React.ReactNode;
  comments?: React.ReactNode;
  /** Replaces the built-in comment count of the stats row (e.g. `<FrappeComments variant="count" />`). */
  commentCount?: React.ReactNode;
  /** Which sections, in which order (Core `FORM_SIDEBAR_SECTIONS` by default). Desk's own rules still apply. */
  sections?: readonly FormSidebarSectionId[];
  /** Desk's `frm.sidebar.add_user_action` links (form_sidebar.js:186-193). */
  userActions?: FormSidebarUserAction[];
  /** The stats row's comment count click (default: scroll to the comments slot). */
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
  className?: string;
}

export function FrappeFormSidebar({
  doctype, name, doc: givenDoc, bundle: givenBundle, docinfo: givenInfo, readOnly, share, likes, comments, commentCount, sections, userActions, onCommentsClick, onOpenFileList, fileRecordHref,
  assignProps, now, requireKnownRoles = true, className,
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
  const server = usePermissions(bundle, doc, info);
  // the record page's rule: rights count as known only once the session's roles are; `requireKnownRoles={false}` is the
  // legacy opt-out (the server's answer alone — it still refuses what the user may not do)
  const rolesKnown = useCan(doctype).known;
  const perms = React.useMemo(() => (requireKnownRoles && !rolesKnown ? failClosedPermissions(server) : server), [requireKnownRoles, rolesKnown, server]);
  const user = session?.user ?? "";
  // the record rail's sections — their bodies are the content of Desk's sidebar parts (no Sayr / Tasks: no extra request)
  const rail = useFrappeRecordSections({
    doctype, name: doc?.name ?? name, doc: info ? doc : undefined, bundle, docinfo: givenInfo, permissions: perms, readOnly,
    lifecycle: false, sla: false, playbook: false, tasks: false,
    assignProps, attachmentsProps: { onOpenFileList, fileRecordHref },
  });

  if (unsaved || doc?.__islocal) return <FormSidebar hidden />;
  if (!doc || !bundle || !info) {
    const error = (givenDoc ? infoQ.error : docQ.error) ?? metaQ.error;
    if (error) {
      const retry = () => { void (givenDoc ? qc.invalidateQueries({ queryKey: frappeKeys.docinfo(doctype, name), exact: true }) : docQ.refetch()); if (metaQ.error) void metaQ.refetch(); };
      return <FormSidebar error={error.message || t("sbLoadFailed")} onRetry={retry} className={className} />;
    }
    return <FormSidebar loading className={className} />;
  }

  const locked = !!readOnly || !perms.known;
  const part = (body: ((v: "rail" | "sidebar") => React.ReactNode) | undefined) => body?.("sidebar") ?? null;
  const stamps = frappeRecordStamps(doc, info, user);
  return (
    <FormSidebar
      className={className} sections={sections} userActions={userActions} now={now}
      assign={part(rail.bodies.assignment)}
      attachments={part(rail.bodies.attachments)}
      tags={part(rail.bodies.tags)}
      // a host passes its own node, or `null` to leave a slot empty
      share={share === undefined ? part(rail.bodies.shared) : share}
      followers={part(rail.bodies.followers)}
      seenBy={part(rail.bodies.seen)}
      likes={likes === undefined ? part(rail.bodies.likes) : likes}
      comments={comments === undefined ? part(rail.bodies.notes) : comments}
      commentCount={(info.comments ?? []).length}
      commentCountSlot={commentCount === undefined ? <FrappeComments doctype={doctype} name={doc.name} variant="count" readOnly={locked} docinfo={givenInfo} onCountClick={onCommentsClick} /> : commentCount}
      onCommentsClick={onCommentsClick}
      modified={stamps.modified} created={stamps.created}
    />
  );
}
