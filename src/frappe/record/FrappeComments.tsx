/**
 * FrappeComments — a document's comments (P36b social): Desk's comment box and the comment entries of the form
 * timeline, or (variant "count") the sidebar's comment counter. Frappe 15.110 `form/footer/footer.js:21-58`,
 * `form/footer/form_timeline.js:330-356, 607-760`, `form/templates/timeline_message_box.html`,
 * `form/sidebar/form_sidebar.js:51-55, 253-256`. Rules in ./comments.ts.
 *
 * - Reads `docinfo.comments` through the package's shared docinfo query (`useRecordDocInfo` → `frappeKeys.docinfo`).
 *   Every comment is listed — docinfo is not paged for comments (load.py:156-160); there is no "load more" here.
 * - 0.12.0 final: the list is `FrappeTimeline kinds={["comment"]}` (one comment wiring). Add / edit / delete go through `useDocAction` (add_comment, update_comment, frappe.client.delete Comment), which
 *   invalidates docinfo; Publish / Unpublish calls `update_comment_publicity` and invalidates docinfo too.
 *   Nothing changes on screen before the server answered (Desk's edit shows the new text first, form_timeline.js:637-650
 *   — not reproduced: a refusal would leave wrong text on screen).
 * - Edit only for the author or Administrator; Delete for (author or System Manager) with delete on Comment; Publish for
 *   the author or a System Manager (comments.ts). `readOnly`: no box, no actions. The server still decides.
 * - variant "count": the number of comments (`docinfo.comments.length`); a click goes to the comment box (Desk scrolls
 *   to `.comment-box`, form_sidebar.js:51-55) — `onCountClick`, else the nearest `[data-sf-comment-box]` on the page.
 */
import { isNewName } from "./data";
import * as React from "react";
import { MessageSquare } from "lucide-react";
import { cn } from "../../lib/cn";
import { Skeleton } from "../../primitives/skeleton";
import type { CommentComposerLabels } from "../../record/CommentComposer";
import type { TimelineLabels, TimelineTimeFormat } from "../../record/Timeline";
import type { MentionOption } from "../../record/types";
import { fmt } from "../../record/format";
import { useLocale } from "../../theme/ThemeProvider";
import type { DocInfo, FrappeDoc } from "../contract";
import { useFrappeSettings } from "../FrappeProvider";
import { useRecordDocInfo, useRecordMeta } from "./data";
import { useCommentRight } from "./useCommentRight";
import { commentRights } from "./comments";
import { FrappeTimeline } from "./FrappeTimeline";

export interface FrappeCommentsProps {
  doctype: string;
  name: string;
  /** No comment box and no edit / delete / publish (the list stays). */
  readOnly?: boolean;
  /** The page's docinfo when it has it. */
  docinfo?: DocInfo;
  /** "list" (default): the comment box and the comments; "count": the sidebar's comment counter. */
  variant?: "list" | "count";
  /** variant "count": what a click does (default: scroll to and focus the page's comment box). */
  onCountClick?: () => void;
  /** Default "newest-first" (Desk's timeline order). */
  order?: "newest-first" | "oldest-first";
  /** Replace the default `get_names_for_mentions` search. */
  searchMentions?: (query: string) => Promise<MentionOption[]>;
  /** Override what the session's roles say (a site that customised the Comment DocType's permissions). */
  canDeleteComment?: boolean;
  isSystemManager?: boolean;
  labels?: TimelineLabels;
  composerLabels?: CommentComposerLabels;
  /** P36d history: relative-time wording ("desk" = Frappe's comment_when) and author avatars (timeline_message_box.html). */
  timeFormat?: TimelineTimeFormat;
  showAvatars?: boolean;
  className?: string;
}


/** Scroll to and focus the page's comment box (form_sidebar.js:51-55). */
export function focusCommentBox(root: ParentNode = document): boolean {
  const box = root.querySelector<HTMLElement>("[data-sf-comment-box]");
  if (!box) return false;
  box.scrollIntoView?.({ behavior: "smooth", block: "center" });
  box.querySelector<HTMLTextAreaElement>("textarea")?.focus();
  return true;
}

export function FrappeComments({
  doctype, name, readOnly, docinfo, variant = "list", onCountClick, order = "newest-first", searchMentions, canDeleteComment, isSystemManager, labels, composerLabels, className,
  timeFormat, showAvatars,
}: FrappeCommentsProps) {
  const { t } = useLocale();
  const { session } = useFrappeSettings();
  const unsaved = isNewName(name);
  const q = useRecordDocInfo(unsaved ? undefined : doctype, name, docinfo);
  const info = q.data;
  const user = session?.user ?? "";
  const meta = useRecordMeta(unsaved ? undefined : doctype);
  const ref = React.useMemo(() => ({ doctype, name } as FrappeDoc), [doctype, name]);
  const { canComment } = useCommentRight(meta.data, ref, info);
  const rights = React.useMemo(() => commentRights(session, { canDeleteComment, isSystemManager }), [session, canDeleteComment, isSystemManager]);

  if (unsaved) return null; // Desk hides the footer (comment box + timeline) of a new document (footer.js:65-72)

  if (variant === "count") {
    const n = info?.comments?.length ?? 0;
    if (q.isLoading) return <Skeleton className="h-6 w-10" />;
    return (
      <button type="button" data-sf-comment-count="" aria-label={fmt(t("socCommentCount"), n)} title={labels?.comments ?? t("socComments")}
        onClick={() => (onCountClick ? onCountClick() : void focusCommentBox())}
        className={cn("inline-flex items-center gap-1.5 rounded px-1 text-sm tabular-nums text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring", className)}>
        <MessageSquare className="h-4 w-4" aria-hidden />{n}
      </button>
    );
  }

  // 0.12.0 final (dedup "FrappeComments re-implements FrappeTimeline wiring"): the list IS FrappeTimeline, filtered to the
  // comments (`kinds`) — its comment box, add / edit / delete / publish wiring and its load error (FrappeErrorState with
  // Retry). This component keeps its props, the count variant and the rule below.
  // 0.12.0-record.5 (SECURITY): the box, Edit / Delete and Publish only with `read` KNOWN (roles known too); an explicit
  // `readOnly` still wins
  const editable = !readOnly && canComment;
  return (
    <FrappeTimeline doc={ref} user={user} docinfo={docinfo} kinds={COMMENT_KINDS} rootProps={{ className, "data-sf-comments": "" }}
      canComment={editable} commentActions={editable} allowPublish={editable} isSystemManager={rights.isSystemManager} canDeleteComment={rights.canDeleteComment}
      activity="communications" showDocumentEmail={false} order={order} timeFormat={timeFormat} showAvatars={showAvatars}
      labels={{ empty: t("socNoComments"), heading: t("socComments"), ...labels }} composerLabels={composerLabels} searchMentions={searchMentions} />
  );
}

const COMMENT_KINDS = ["comment"] as const;
