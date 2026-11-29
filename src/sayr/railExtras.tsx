/**
 * 0.11.0-rc.1 (GAP-08: A-15, A-19, B-03, B-04, B-05, B-07, B-10) — SayrRecordPage's optional Frappe extras, each off
 * by default and each hiding itself when the DocType lacks the feature or the user lacks the right:
 *  - Tags (FrappeDocTags; add / remove only with `write` — Frappe's tag.py:147-152 also refuses without it; an app may
 *    route the calls through its own wrapper with `addMethod` / `removeMethod`); not on a Single DocType;
 *  - Shared With (FrappeSidebarShare; sharing needs the `share` right, the server checks it);
 *  - Followed By (frappe.desk.form.document_follow `get_follow_users` / `update_follow`): only for a DocType with
 *    `track_changes` (document_follow.py:46-47); the server follows only when the user has "document follow"
 *    notifications on, so the card says so when a Follow did not take;
 *  - Seen By (`_seen`, `track_seen`) and the view count (View Log, docinfo `views`, `track_views`);
 *  - Likes (FrappeSidebarLikes, `_liked_by`);
 *  - "See on Website" (form.js:1149-1158, as FrappeFormView's header) — for a published website generator only;
 *  - the header image's Change / Remove (as FrappeFormImage) — with an `image_field` and `write` only.
 */
import * as React from "react";
import { ChevronDown, ExternalLink } from "lucide-react";
import { Button } from "../primitives/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../primitives/dropdown-menu";
import { Skeleton } from "../primitives/skeleton";
import { fmt } from "../record/format";
import { useLocale } from "../theme/ThemeProvider";
import type { DocInfo, DocTypeMeta, FrappeDoc, MetaBundle } from "../frappe/contract";
import { useFrappeApi } from "../frappe/FrappeProvider";
import { useFrappeAttach } from "../frappe/form/FrappeAttachField";
import { Empty, type T } from "./rail";

export interface SayrRailExtras {
  /** Tags card. `{ addMethod, removeMethod }`: the app's whitelisted wrappers (same `{ tag, dt, dn }` arguments). */
  tags?: boolean | { addMethod?: string; removeMethod?: string };
  /** Shared With card. 0.11.0-rc.3: `{ methods }` — the app's permission-checked share methods (`ShareMethods`). */
  share?: boolean | { methods?: { getUsers?: string; add?: string; setPermission?: string } };
  /** Followed By card (Follow / Unfollow for the viewer). */
  followers?: boolean;
  /** Seen By card (`_seen`) with the view count (View Log). */
  seenBy?: boolean;
  /** Likes card. */
  likes?: boolean;
  /** "See on Website" in the header (published website generators only). */
  website?: boolean;
  /** Change / Remove the record's image from the header (DocTypes with an `image_field`, `write` only). */
  headerImage?: boolean;
}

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

const nameOf = (info: DocInfo | undefined, user: string) => info?.user_info?.[user]?.fullname || user;

export function FollowersBody({ doctype, name, user, docinfo, t }: { doctype: string; name: string; user?: string; docinfo?: DocInfo; t: T }) {
  const api = useFrappeApi();
  // plain state (the sayr layer does not use React Query directly — check-boundaries)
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
      {user && user !== "Administrator" ? (
        <Button type="button" size="sm" variant="outline" className="h-7 text-xs" disabled={busy} onClick={() => void toggle()} data-follow-toggle={following ? "unfollow" : "follow"}>
          {following ? t("rxUnfollow") : t("rxFollow")}
        </Button>
      ) : null}
      {note ? <p role={note.error ? "alert" : "status"} className={note.error ? "text-destructive" : "text-muted-foreground"}>{note.text}</p> : null}
    </div>
  );
}

/** `_seen` is a JSON list of users (document.py `add_seen`). */
export function seenUsers(doc: FrappeDoc | undefined): string[] {
  const raw = doc?._seen;
  if (Array.isArray(raw)) return raw.map(String);
  if (typeof raw !== "string" || !raw.trim()) return [];
  try { const v = JSON.parse(raw); return Array.isArray(v) ? v.map(String) : []; } catch { return []; }
}

export function SeenByBody({ doc, meta, docinfo, t }: { doc?: FrappeDoc; meta?: DocTypeMeta; docinfo?: DocInfo; t: T }) {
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

/** The header image's Change (Upload) / Remove, saved at once with `frappe.client.set_value` (FrappeFormImage's menu). */
export function HeaderImageMenu({ bundle, doc, docinfo, disabled, onChanged }: { bundle: MetaBundle; doc: FrappeDoc; docinfo?: DocInfo; disabled?: boolean; onChanged: () => void }) {
  const { t } = useLocale();
  const api = useFrappeApi();
  const field = String(bundle.meta.image_field ?? "");
  const value = String(doc[field] ?? "");
  const df = bundle.meta.fields?.find((f) => f.fieldname === field) ?? { fieldname: field, fieldtype: "Attach Image" };
  const set = async (url: string) => {
    await api.call("frappe.client.set_value", { doctype: doc.doctype, name: doc.name, fieldname: field, value: url });
    onChanged();
  };
  const a = useFrappeAttach({ df, bundle, doctype: bundle.meta.name, docname: doc.name, imageOnly: true, getDocInfo: () => docinfo, onUploaded: (url) => void set(url) });
  if (Number(df.read_only ?? 0)) return null;
  return (
    <span className="inline-flex items-center gap-1" data-header-image-menu="">
      <DropdownMenu>
        <DropdownMenuTrigger disabled={disabled} className="inline-flex items-center gap-0.5 rounded-md px-1 text-xs text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50">
          {t("formImageChange")}<ChevronDown className="size-3" aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuItem onSelect={() => a.open()}>{t("formImageUpload")}</DropdownMenuItem>
          {value ? <DropdownMenuItem onSelect={() => void (async () => { a.setFailure(null); if (await a.removeByUrl(value)) await set(""); })()}>{t("formImageRemove")}</DropdownMenuItem> : null}
        </DropdownMenuContent>
      </DropdownMenu>
      {a.failure ? <span role="alert" className="text-xs text-destructive">{a.failure}</span> : null}
      {a.dialog}
    </span>
  );
}

export function WebsiteLink({ route, t }: { route: string; t: T }) {
  return (
    <a href={route} target="_blank" rel="noopener noreferrer" data-web-link="" className="inline-flex items-center gap-1 text-xs text-primary underline-offset-2 hover:underline">
      <ExternalLink className="h-3 w-3" aria-hidden />{t("rxSeeOnWebsite")}
    </a>
  );
}
