/**
 * FormSidebar — Desk's form sidebar API (Frappe 15.110 `form/templates/form_sidebar.html`, `form/sidebar/form_sidebar.js`),
 * Frappe-free. 0.12.0 final: a THIN ADAPTER of the canonical record rail — it draws `RecordRail` (the record page's
 * cards, glass, Customize, order and saved choice), never a Desk sidebar layout of its own. The host passes each part's
 * content; each becomes the body of the record rail's card of the same meaning:
 *
 *   userActions → "actions" · assign → "assignment" · comments → "notes" (Comments; the count is in its header) ·
 *   attachments · tags · share → "shared" · followers · seenBy → "seen" · likes (the stats row) → "likes" ·
 *   created / modified (meta) → the rail footer.
 *
 * Order: the record rail's (`RECORD_RAIL_CARD_ORDER`) unless `sections` says otherwise (then the host's ids, mapped, in
 * the host's order). A part with no content is not drawn. `hidden` (Desk: a new, unsaved document, form_sidebar.js:71-74)
 * renders nothing; `loading` the rail's skeleton; `error` the rail's load-error line with Retry.
 * See docs/final/sidebar-adapter-props.md for every prop's mapping.
 */
import * as React from "react";
import { cn } from "../lib/cn";
import { useLocale } from "../theme/ThemeProvider";
import { RecordRail, RecordRailCard, useRecordRailPreferences, type RecordRailSectionDef } from "./RecordRail";
import {
  RECORD_RAIL_CARDS, RECORD_RAIL_CARD_ORDER, RecordRailCommentCount, RecordRailLoadError, RecordRailSkeleton, RecordRailStampsFooter, RecordUserActions,
  focusRailComments, type RecordRailBuiltinCardId,
} from "./railParts";

export { RecordStamps, RecordUserActions } from "./railParts";

export type FormSidebarSectionId = "userActions" | "assign" | "attachments" | "tags" | "share" | "followers" | "stats" | "seenBy" | "meta" | "comments";
/** Desk's section ids (form_sidebar.html order). 0.12.0 final: the ids `sections` accepts; each maps to the record rail's
 *  card (`FORM_SIDEBAR_RAIL_IDS`). Reviews, auto-repeat and page views are not part of the DS sidebar. */
export const FORM_SIDEBAR_SECTIONS: readonly FormSidebarSectionId[] = ["userActions", "assign", "attachments", "tags", "share", "followers", "stats", "seenBy", "meta", "comments"];

/** 0.12.0 final: Desk's section id → the record rail's card id (`meta` is the rail footer, not a card). */
export const FORM_SIDEBAR_RAIL_IDS: Readonly<Record<FormSidebarSectionId, RecordRailBuiltinCardId | null>> = {
  userActions: "actions", assign: "assignment", attachments: "attachments", tags: "tags", share: "shared", followers: "followers",
  stats: "likes", seenBy: "seen", meta: null, comments: "notes",
};

/** @internal 0.12.0 final: what `sections` (Desk ids) asks of the rail — its card ids in the host's order (undefined: the
 *  rail's own order), whether the footer (`meta`) and the comment count (`stats`) are drawn. */
export function formSidebarRailPlan(sections?: readonly FormSidebarSectionId[]): { ids?: string[]; footer: boolean; count: boolean; countOnly: boolean } {
  if (!sections) return { footer: true, count: true, countOnly: false };
  const ids: string[] = [];
  // 0.12.0-rc.1 (compat finding): Desk's stats row carries the comment count even when the comments part is left out
  // (`sections` with "stats" and without "comments") — the count then keeps the Comments card, header only, where stats is
  const countOnly = sections.includes("stats") && !sections.includes("comments");
  for (const s of sections) {
    const id = FORM_SIDEBAR_RAIL_IDS[s];
    if (id && !ids.includes(id)) ids.push(id);
    if (s === "stats" && countOnly && !ids.includes("notes")) ids.push("notes");
  }
  return { ids, footer: sections.includes("meta"), count: sections.includes("stats"), countOnly };
}

export interface FormSidebarUserAction { label: string; onClick: () => void }
/** "{who} created / last edited this · {when}". `isYou` → "You …" (Desk `get_user_message`). */
export interface FormSidebarStamp { name: string; isYou?: boolean; at?: number }

export interface FormSidebarProps {
  /** The Assignment card's body. */
  assign?: React.ReactNode;
  /** The Attachments card's body. */
  attachments?: React.ReactNode;
  /** The Tags card's body. */
  tags?: React.ReactNode;
  /** The Shared With card's body. */
  share?: React.ReactNode;
  /** 0.11.0-rc.4 (R-Y9): the Followed By card's body (e.g. FrappeSidebarFollowers). */
  followers?: React.ReactNode;
  /** 0.11.0-rc.4 (R-Y9): the Seen By card's body (e.g. FrappeSidebarSeenBy). */
  seenBy?: React.ReactNode;
  /** The Likes card's body (Desk: the heart and the like count of the stats row). */
  likes?: React.ReactNode;
  /** The Comments card's body (the anchor of the comment count). */
  comments?: React.ReactNode;
  /** Comment count, in the Comments card's title and header (Desk: `docinfo.comments.length`). Undefined → no count. */
  commentCount?: number;
  /** Replaces the Comments card's built-in count button (a host / Frappe count component). */
  commentCountSlot?: React.ReactNode;
  /** Comment count click. Default: scroll to and focus the comment box. */
  onCommentsClick?: () => void;
  /** Desk's `add_user_action` links: the rail's "actions" card. */
  userActions?: FormSidebarUserAction[];
  /** The rail footer's stamps. */
  created?: FormSidebarStamp;
  modified?: FormSidebarStamp;
  /** Which parts, in which order (Desk ids, mapped to the rail's cards; default: every part, in the rail's order). */
  sections?: readonly FormSidebarSectionId[];
  /** Nothing is rendered (Desk hides the sidebar of an unsaved document). */
  hidden?: boolean;
  /** The rail's busy skeleton. */
  loading?: boolean;
  /** A load failure (the rail's error line); with `onRetry` a Retry button. */
  error?: React.ReactNode;
  onRetry?: () => void;
  /** Clock for the relative times (tests). */
  now?: number;
  /** Classes of the rail's `aside` (default spacing `space-y-4`). */
  className?: string;
  /** 0.12.0 final: where the viewer's Customize choice (hidden cards, order) is kept — the FULL localStorage name, as
   *  RecordPage's `rail.storageKey` (e.g. `recordRailStorageName("Deal")`). Without it the choice lasts for the mount. */
  storageKey?: string;
  /** 0.12.0 final: offer "Customize sections" above the cards (default true). */
  customize?: boolean;
  /** 0.12.0 final: the cards' surface — "glass" (default, the record page's glass cards) or "plain". */
  surface?: "glass" | "plain";
}

/** @internal 0.12.0 final: a rail-only sidebar column — `RecordRail` with its one customization controller (show / hide,
 *  order, saved under `storageKey`), the "Customize sections" button and the record page's glass. FormSidebar and
 *  FrappeFormSidebar draw it. */
export function FormSidebarRail({ sections, footer, before, storageKey, customize = true, surface = "glass", className }: {
  sections: RecordRailSectionDef[]; footer?: React.ReactNode; before?: React.ReactNode; storageKey?: string; customize?: boolean; surface?: "glass" | "plain"; className?: string;
}) {
  const { t } = useLocale();
  const prefs = useRecordRailPreferences(storageKey);
  return (
    <RecordRail sections={sections} hidden={prefs.hidden} onHiddenChange={prefs.setHidden} order={prefs.order} onOrderChange={prefs.setOrder}
      customize={customize} customizeLabels={{ trigger: t("rpCustomize"), heading: t("rpVisibleSections") }} footer={footer} before={before}
      ariaLabel={t("rpVisibleSections")} className={cn("space-y-4", surface === "glass" && "sf-record-page", className)} />
  );
}

/** @internal the rail's shell for a state (loading / error) — the same `aside` as the rail. */
export function FormSidebarState({ busy, children, surface = "glass", className }: { busy?: boolean; children: React.ReactNode; surface?: "glass" | "plain"; className?: string }) {
  const { t } = useLocale();
  return (
    <aside data-record-rail="" aria-busy={busy || undefined} aria-label={t("rpVisibleSections")} className={cn("space-y-4", surface === "glass" && "sf-record-page", className)}>{children}</aside>
  );
}

export function FormSidebar({
  assign, attachments, tags, share, followers, seenBy, likes, comments, commentCount, commentCountSlot, onCommentsClick, userActions, created, modified, sections,
  hidden, loading, error, onRetry, now, className, storageKey, customize, surface,
}: FormSidebarProps) {
  const { t } = useLocale();
  if (hidden) return null;
  if (loading) return <FormSidebarState busy surface={surface} className={className}><RecordRailSkeleton /></FormSidebarState>;
  if (error) return <FormSidebarState surface={surface} className={className}><RecordRailLoadError message={error} onRetry={onRetry} /></FormSidebarState>;

  const plan = formSidebarRailPlan(sections);
  const bodies: Partial<Record<RecordRailBuiltinCardId, React.ReactNode>> = {
    actions: userActions?.length ? <RecordUserActions actions={userActions} /> : null,
    assignment: assign, attachments, tags, shared: share, followers, seen: seenBy, likes,
    notes: comments ? <div className="max-h-96 overflow-y-auto pe-1" data-rail-comments="" tabIndex={-1}>{comments}</div> : null,
  };
  // a count without a comments part (Desk's stats row alone) still has its card: the count in its header
  const countOnly = !comments && plan.count && (commentCountSlot != null || commentCount !== undefined);
  const card = (id: RecordRailBuiltinCardId): RecordRailSectionDef => {
    const meta = RECORD_RAIL_CARDS[id];
    const title = t(meta.title);
    const n = id === "notes" && plan.count ? commentCount ?? 0 : 0;
    const action = id !== "notes" || !plan.count ? undefined : commentCountSlot ?? (n ? <RecordRailCommentCount count={n} onClick={onCommentsClick ?? (() => focusRailComments())} /> : undefined);
    return { id, label: title, render: () => <RecordRailCard cardId={id} icon={meta.icon} title={n ? `${title} (${n})` : title} action={action}>{bodies[id]}</RecordRailCard> };
  };
  const ids = (plan.ids ?? RECORD_RAIL_CARD_ORDER) as RecordRailBuiltinCardId[];
  const defs = ids.filter((id) => !!bodies[id] || (id === "notes" && countOnly)).map(card);
  const footer = plan.footer && (created || modified) ? <RecordRailStampsFooter created={created} modified={modified} now={now} /> : null;
  return <FormSidebarRail sections={defs} footer={footer} storageKey={storageKey} customize={customize} surface={surface} className={className} />;
}
