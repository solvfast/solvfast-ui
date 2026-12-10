/**
 * 0.12.0 final (SIDEBAR stream) — the record rail's small shared parts, Frappe-free: ONE implementation each, used by the
 * Frappe record page's rail (`useFrappeRecordSections`, FrappeRecordPage) and by the sidebar adapters (FormSidebar /
 * FrappeFormSidebar), so a record sidebar can only ever look like the canonical RecordRail.
 *
 *  - `RECORD_RAIL_CARDS`: the built-in Frappe-style section cards' icon and title (assignment, notes, attachments …);
 *  - `RecordRailCommentCount`: the Comments card's count button (takes the viewer to the comment box);
 *  - `focusRailComments`: scroll to and focus the comment box (the rail's first);
 *  - `RecordRailStampsFooter`: the rail footer with the created / last-edited stamps (`RecordStamps`);
 *  - `RecordRailSkeleton`: the busy rail while the record is read;
 *  - `RecordRailLoadError`: the rail's one-line load error with Retry;
 *  - `RecordStamps` / `RecordUserActions` (0.12.0-record.5, moved here from FormSidebar.tsx, still exported there).
 */
import * as React from "react";
import { BellRing, Eye, Heart, MessageSquare, Paperclip, RefreshCw, Share2, ShieldCheck, Tag, Zap } from "lucide-react";
import { Button } from "../primitives/button";
import { Skeleton } from "../primitives/skeleton";
import { useLocale } from "../theme/ThemeProvider";
import type { Messages } from "../theme/messages";
import { cn } from "../lib/cn";
import { browserLocale } from "../lib/intlLocale";
import { relativeTime } from "../lib/relative-time";
import { fmt } from "./format";
import type { FormSidebarStamp, FormSidebarUserAction } from "./FormSidebar";
import { RecordRailFooter } from "./RecordRail";

type IconType = React.ComponentType<{ className?: string }>;

/** The built-in record sections drawn as plain cards (their ids are the record rail's public section ids). */
export type RecordRailBuiltinCardId = "actions" | "assignment" | "notes" | "attachments" | "tags" | "shared" | "followers" | "seen" | "likes";

/** Each built-in card's icon and title (message key). */
export const RECORD_RAIL_CARDS: Readonly<Record<RecordRailBuiltinCardId, { icon: IconType; title: keyof Messages }>> = {
  actions: { icon: Zap, title: "rpUserActions" },
  assignment: { icon: ShieldCheck, title: "rpAssignment" },
  notes: { icon: MessageSquare, title: "sbComments" },
  attachments: { icon: Paperclip, title: "rpAttachments" },
  tags: { icon: Tag, title: "rxTags" },
  shared: { icon: Share2, title: "rxShared" },
  followers: { icon: BellRing, title: "rxFollowers" },
  seen: { icon: Eye, title: "rxSeenBy" },
  likes: { icon: Heart, title: "rxLikes" },
};

/** The built-in cards in the record rail's order (CRM-REC-07; Desk's "user actions" first). */
export const RECORD_RAIL_CARD_ORDER: readonly RecordRailBuiltinCardId[] = ["actions", "assignment", "notes", "attachments", "tags", "shared", "followers", "seen", "likes"];

/** Scroll to and focus a comment box on the page (the rail's first), or call the host's handler. */
export function focusRailComments(onClick?: () => void) {
  if (onClick) { onClick(); return; }
  if (typeof document === "undefined") return;
  // the comment box first (a comma list would return the first match in document order — the container)
  const box = document.querySelector<HTMLElement>("[data-rail-comments] [data-sf-comment-box]") ?? document.querySelector<HTMLElement>("[data-sf-comment-box]")
    ?? document.querySelector<HTMLElement>("[data-rail-comments]");
  box?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  (box?.querySelector<HTMLElement>("textarea, [contenteditable=true], input, button") ?? box)?.focus?.();
}

/** The Comments card's count (Desk's sidebar stats): a button that takes the viewer to the comment box. */
export function RecordRailCommentCount({ count, onClick }: { count: number; onClick?: () => void }) {
  const { t } = useLocale();
  return (
    <Button type="button" variant="ghost" size="icon-sm" className="h-7 w-auto gap-1 px-1.5 text-xs text-muted-foreground" data-rail-comment-count=""
      aria-label={fmt(t("sbCommentCount"), count)} title={t("sbComments")} onClick={() => focusRailComments(onClick)}>
      <MessageSquare className="size-3.5" aria-hidden />{count}
    </Button>
  );
}

/** The rail's footer: "You last edited this · 2h ago" / "… created this" (`RecordStamps`) in a `RecordRailFooter`. */
export function RecordRailStampsFooter({ created, modified, now, className }: { created?: FormSidebarStamp; modified?: FormSidebarStamp; now?: number; className?: string }) {
  return (
    <div data-rail-footer="">
      <RecordRailFooter lines={[]} className={className}>
        <RecordStamps created={created} modified={modified} now={now} className="text-[11px]" />
      </RecordRailFooter>
    </div>
  );
}

/** The rail while the record is read: a busy column of card skeletons (no empty column, no jump). */
export function RecordRailSkeleton() {
  return (
    <div aria-busy="true" data-rail-loading="" className="space-y-4">
      {[0, 1, 2, 3].map((i) => <div key={i} className="space-y-1.5 rounded-xl border border-border p-4"><Skeleton className="h-4 w-24" /><Skeleton className="h-7 w-full" /></div>)}
    </div>
  );
}

/** The rail's load error: ONE line (the safe text the host gives) with Retry when retrying can help. */
export function RecordRailLoadError({ message, onRetry }: { message: React.ReactNode; onRetry?: () => void }) {
  const { t } = useLocale();
  return (
    <div role="alert" data-rail-load-error="" className="flex flex-wrap items-center gap-2 text-xs text-destructive">
      <span className="min-w-0 flex-1">{message}</span>
      {onRetry ? (
        <Button type="button" size="sm" variant="outline" className="h-7 gap-1 px-2 text-xs" onClick={onRetry} data-rail-retry="">
          <RefreshCw aria-hidden className="size-3.5" />{t("retry")}
        </Button>
      ) : null}
    </div>
  );
}

/**
 * 0.12.0-record.5: the created / last-edited lines in Desk's wording (`get_user_message`: "You last edited this · 2h ago",
 * "{name} created this · 3d ago"), modified first, the time a `<time dateTime>` with the exact date as its tooltip. The
 * ONE implementation of the record's stamps (the rail footer).
 */
export function RecordStamps({ created, modified, now, className }: { created?: FormSidebarStamp; modified?: FormSidebarStamp; now?: number; className?: string }) {
  const { t, isRTL } = useLocale();
  if (!created && !modified) return null;
  const stamp = (s: FormSidebarStamp | undefined, you: string, other: string, kind: string) => (s ? (
    <li data-stamp={kind}>
      {s.isYou ? you : fmt(other, s.name)}
      {s.at ? <time dateTime={new Date(s.at).toISOString()} title={new Date(s.at).toLocaleString(browserLocale())}>{` · ${relativeTime(s.at, isRTL, now)}`}</time> : null}
    </li>
  ) : null);
  return (
    <ul className={cn("space-y-1 text-xs text-muted-foreground", className)} data-record-stamps="">
      {stamp(modified, t("sbYouEdited"), t("sbUserEdited"), "modified")}
      {stamp(created, t("sbYouCreated"), t("sbUserCreated"), "created")}
    </ul>
  );
}

/** 0.12.0-record.5: Desk's `add_user_action` links — the ONE markup (the rail's "actions" card). */
export function RecordUserActions({ actions }: { actions: readonly FormSidebarUserAction[] }) {
  return (
    <ul className="space-y-1" data-sidebar-section="userActions">
      {actions.map((a, i) => (
        <li key={i}><button type="button" onClick={a.onClick} className="text-xs font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded-sm">{a.label}</button></li>
      ))}
    </ul>
  );
}
