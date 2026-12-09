/**
 * 0.11.0-rc.4 (SHOWCASE matrix B-05 / B-10 / A-19): Frappe's own "Followed by", "Seen by" / view count and the web
 * route of a published website generator, for ANY Frappe form — not only SayrRecordPage (whose `railExtras` now use
 * these). Display + Frappe's stock methods only; each part hides itself when the DocType lacks the feature.
 *  - Followed By: `frappe.desk.form.document_follow.get_follow_users` / `update_follow` — only for a DocType with
 *    `track_changes` (document_follow.py:46-47) that Frappe follows at all; the server follows only when the user has
 *    "document follow" notifications on, so a Follow that did not take says so.
 *  - Seen By: the document's `_seen` (`track_seen`, document.py `add_seen`) and the view count (docinfo `views`,
 *    `track_views`).
 *  - `websiteRoute(doc, meta)`: "See on Website" (form.js:1149-1158) — FrappeFormView's header already shows it.
 */
import * as React from "react";
import { ExternalLink, Eye, Rss } from "lucide-react";
import { Button } from "../../primitives/button";
import { Skeleton } from "../../primitives/skeleton";
import { SidebarSection } from "../../record/SidebarSection";
import { fmt } from "../../record/format";
import { useLocale } from "../../theme/ThemeProvider";
import type { DocInfo, DocTypeMeta, FrappeDoc } from "../contract";
import { useFrappeApi, useFrappeSettings } from "../FrappeProvider";

export const FOLLOW_USERS_METHOD = "frappe.desk.form.document_follow.get_follow_users";
export const UPDATE_FOLLOW_METHOD = "frappe.desk.form.document_follow.update_follow";
/** DocTypes Frappe never follows (document_follow.py:33-45; log types aside). */
const NOT_FOLLOWED = new Set(["Communication", "ToDo", "Email Unsubscribe", "File", "Comment", "Email Account", "Email Domain"]);

export const canFollow = (meta?: DocTypeMeta) => !!meta && !!Number(meta.track_changes ?? 0) && !NOT_FOLLOWED.has(meta.name) && !Number(meta.issingle ?? 0);
export const canSeeViews = (meta?: DocTypeMeta) => !!meta && (!!Number(meta.track_seen ?? 0) || !!Number(meta.track_views ?? 0));

/** The record's web route when it is a published website generator (FrappeFormView's rule), else null. */
export function websiteRoute(doc: FrappeDoc | undefined, meta: DocTypeMeta | undefined): string | null {
  if (!doc || !meta || doc.__islocal) return null;
  const onload = (doc.__onload ?? {}) as { is_website_generator?: unknown; published?: unknown };
  const route = typeof doc.route === "string" ? doc.route.replace(/^\/+/, "") : "";
  const published = onload.is_website_generator
    ? !!onload.published
    : !!meta.has_web_view && !!meta.is_published_field && !!Number(doc[String(meta.is_published_field)] ?? 0);
  return route && published ? `/${route}` : null;
}

/** `_seen` is a JSON list of users (document.py `add_seen`). */
/**
 * Desk's "See on Website" link (form.js:1149-1158) to `route` (from `websiteRoute`): the one implementation for
 * FrappeFormView's title block and the record page's header (dedup row 33). `touch` keeps a 44 px touch target on
 * coarse pointers (the form's own title block; the record header keeps its inline size).
 */
export function FrappeWebsiteLink({ route, touch }: { route: string; touch?: boolean }) {
  const { t } = useLocale();
  return (
    <a href={route} target="_blank" rel="noopener noreferrer" data-web-link="" {...(touch ? { "data-sf-touch": "" } : {})} className="inline-flex items-center gap-1 text-xs text-primary underline-offset-2 hover:underline">
      {t("formSeeOnWebsite")}<ExternalLink className="size-3" aria-hidden />
    </a>
  );
}

export function seenUsers(doc: FrappeDoc | undefined): string[] {
  const raw = doc?._seen;
  if (Array.isArray(raw)) return raw.map(String);
  if (typeof raw !== "string" || !raw.trim()) return [];
  try { const v = JSON.parse(raw); return Array.isArray(v) ? v.map(String) : []; } catch { return []; }
}

const nameOf = (info: DocInfo | undefined, user: string) => info?.user_info?.[user]?.fullname || user;
const Empty = ({ children }: { children: React.ReactNode }) => <p className="text-xs text-muted-foreground">{children}</p>;

export interface FrappeFollowersBodyProps {
  doctype: string;
  name: string;
  /** The viewer (default: the provider's session user). The Administrator gets no Follow button (as Desk). */
  user?: string;
  docinfo?: DocInfo;
  /** No Follow / Unfollow button. */
  readOnly?: boolean;
}

/** The followers list and the viewer's Follow / Unfollow (no section chrome). */
export function FrappeFollowersBody({ doctype, name, user: givenUser, docinfo, readOnly }: FrappeFollowersBodyProps) {
  const { t } = useLocale();
  const api = useFrappeApi();
  const { session } = useFrappeSettings();
  const user = givenUser ?? session?.user;
  const [q, setQ] = React.useState<{ data?: string[]; isLoading: boolean }>({ isLoading: true });
  const load = React.useCallback(async () => {
    try {
      const users = ((await api.call(FOLLOW_USERS_METHOD, { doctype, doc_name: name })).message as Array<{ user: string }> | null ?? []).map((r) => r.user);
      setQ({ data: users, isLoading: false });
    } catch { setQ((s) => ({ ...s, isLoading: false })); }
  }, [api, doctype, name]);
  React.useEffect(() => { void load(); }, [load]);
  const [busy, setBusy] = React.useState(false);
  const [note, setNote] = React.useState<{ text: string; error: boolean } | null>(null);
  const following = !!user && (q.data ?? []).includes(user);
  const toggle = async () => {
    setBusy(true); setNote(null);
    try {
      const r = await api.call(UPDATE_FOLLOW_METHOD, { doctype, doc_name: name, following: !following });
      await load();
      // follow_document returns nothing when the user has document-follow notifications off (document_follow.py:51-52)
      if (!following && !r.message) setNote({ text: t("rxFollowNotTaken"), error: false });
    } catch (e) {
      setNote({ text: (e as Error).message, error: true });
    } finally { setBusy(false); }
  };
  if (q.isLoading) return <Skeleton className="h-8" />;
  const users = q.data ?? [];
  return (
    <div className="space-y-2 text-xs" data-followers={users.length}>
      {users.length ? (
        <ul className="flex flex-wrap gap-1.5">{users.map((u) => <li key={u} className="rounded-full border border-border/60 px-2 py-0.5" data-follower={u}>{nameOf(docinfo, u)}</li>)}</ul>
      ) : <Empty>{t("rxNoFollowers")}</Empty>}
      {user && user !== "Administrator" && !readOnly ? (
        <Button type="button" size="sm" variant="outline" className="h-7 text-xs" disabled={busy} onClick={() => void toggle()} data-follow-toggle={following ? "unfollow" : "follow"}>
          {following ? t("rxUnfollow") : t("rxFollow")}
        </Button>
      ) : null}
      {note ? <p role={note.error ? "alert" : "status"} className={note.error ? "text-destructive" : "text-muted-foreground"}>{note.text}</p> : null}
    </div>
  );
}

export interface FrappeSeenByBodyProps { doc?: FrappeDoc; meta?: DocTypeMeta; docinfo?: DocInfo }

/** Who has seen the record (`_seen`) and the view count (no section chrome). */
export function FrappeSeenByBody({ doc, meta, docinfo }: FrappeSeenByBodyProps) {
  const { t } = useLocale();
  const users = Number(meta?.track_seen ?? 0) ? seenUsers(doc) : [];
  const views = Number(meta?.track_views ?? 0) ? (docinfo?.views ?? []).length : null;
  return (
    <div className="space-y-2 text-xs" data-seen-by={users.length}>
      {users.length ? (
        <ul className="flex flex-wrap gap-1.5">{users.map((u) => <li key={u} className="rounded-full border border-border/60 px-2 py-0.5" data-seen-user={u}>{nameOf(docinfo, u)}</li>)}</ul>
      ) : Number(meta?.track_seen ?? 0) ? <Empty>{t("rxNotSeen")}</Empty> : null}
      {views != null ? <p className="text-muted-foreground" data-view-count={views}>{fmt(t("rxViews"), views)}</p> : null}
    </div>
  );
}

/** "Followed by" as a form-sidebar section; nothing for a DocType Frappe does not follow (no `track_changes`) or a new doc. */
export function FrappeSidebarFollowers(props: FrappeFollowersBodyProps & { meta?: DocTypeMeta; doc?: FrappeDoc }) {
  const { t } = useLocale();
  if (!canFollow(props.meta) || props.doc?.__islocal) return null;
  return <SidebarSection id="followers" label={t("rxFollowers")} icon={Rss}><FrappeFollowersBody {...props} /></SidebarSection>;
}

/** "Seen by" as a form-sidebar section; nothing without `track_seen` / `track_views`. */
export function FrappeSidebarSeenBy(props: FrappeSeenByBodyProps) {
  const { t } = useLocale();
  if (!canSeeViews(props.meta) || props.doc?.__islocal) return null;
  return <SidebarSection id="seen-by" label={t("rxSeenBy")} icon={Eye}><FrappeSeenByBody {...props} /></SidebarSection>;
}
