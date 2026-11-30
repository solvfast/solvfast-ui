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
import { ChevronDown, ExternalLink } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../primitives/dropdown-menu";
import { useLocale } from "../theme/ThemeProvider";
import type { DocInfo, DocTypeMeta, FrappeDoc, MetaBundle } from "../frappe/contract";
import { useFrappeApi } from "../frappe/FrappeProvider";
import { useFrappeAttach } from "../frappe/form/FrappeAttachField";
import { type T } from "./rail";
import { FrappeFollowersBody, FrappeSeenByBody } from "../frappe/record/followSeen";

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

// rc.4: the generic Frappe parts live in ./frappe (FrappeSidebarFollowers / FrappeSidebarSeenBy); re-exported here as before
export { FOLLOW_USERS_METHOD, UPDATE_FOLLOW_METHOD, canFollow, canSeeViews, websiteRoute, seenUsers } from "../frappe/record/followSeen";

export function FollowersBody({ doctype, name, user, docinfo }: { doctype: string; name: string; user?: string; docinfo?: DocInfo; t: T }) {
  return <FrappeFollowersBody doctype={doctype} name={name} user={user} docinfo={docinfo} />;
}

export function SeenByBody({ doc, meta, docinfo }: { doc?: FrappeDoc; meta?: DocTypeMeta; docinfo?: DocInfo; t: T }) {
  return <FrappeSeenByBody doc={doc} meta={meta} docinfo={docinfo} />;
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
    <a href={route} target="_blank" rel="noopener noreferrer" data-web-link="" data-sf-touch="" className="inline-flex items-center gap-1 text-xs text-primary underline-offset-2 hover:underline">
      <ExternalLink className="h-3 w-3" aria-hidden />{t("rxSeeOnWebsite")}
    </a>
  );
}
