/** Row cells Desk draws on every list row: indicator pill, assignee avatars, comment count, likes (docs 13 §2.3). */
import { Heart, MessageSquare } from "lucide-react";
import { Badge } from "../../primitives/badge";
import { DESK_INDICATOR_COLOURS, statusColorStyles } from "../../primitives/status-dot";
import { Avatar, AvatarFallback, AvatarImage } from "../../primitives/avatar";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "../../primitives/tooltip";
import { useListActions } from "../../list/ListActionsContext";
import type { ColumnDef } from "../../list/model/columns";
import { getIndicator, toneOf, type IndicatorConfig } from "./indicator";
import { guessColour } from "../services/indicator";
import { commentCount, type ReportviewUser } from "./reportview";
import { useLocale } from "../../theme/ThemeProvider";
import { DOCSTATUS_DESCRIPTION_KEY, toDocStatus } from "../../record/docstatus";
import { fmt } from "../../record/format";
import { initials } from "../../lib/initials";
import { absoluteTime } from "../../record/Timeline";

const parseList = (v: unknown): string[] => { try { const l = JSON.parse(String(v || "[]")) as unknown; return Array.isArray(l) ? l.map(String) : []; } catch { return []; } };
/** Assignee initials: an e-mail splits on "@" and "." too (lib/initials.ts). */
const userInitials = (s: string) => initials(s, { separator: /[\s@.]+/ });

export function IndicatorCell({ row, config }: { row: Record<string, unknown>; config: IndicatorConfig }) {
  const actions = useListActions();
  const { t } = useLocale();
  const ind = getIndicator(row, config);
  if (!ind) return <span className="text-muted-foreground">—</span>;
  const variant = ind.tone === "muted" ? "secondary" : ind.tone === "destructive" ? "destructive" : ind.tone;
  // P36e submit: Desk's pill title tells the docstatus — with a workflow the pill shows the STATE (list_view.js:1105-1119).
  // Shown for submittable DocTypes only (Desk sets it on every row; on a non-submittable one it always says "draft").
  const ds = config.isSubmittable ? toDocStatus(row.docstatus) : undefined;
  // Run 1 D-64: Desk's colour name through the themed palette (distinct light-blue / blue / cyan / pink …)
  const painted = ind.color && DESK_INDICATOR_COLOURS.includes(ind.color.toLowerCase()) ? statusColorStyles(ind.color.toLowerCase())?.pill : undefined;
  const badge = <Badge variant={variant} className="max-w-full font-normal" style={painted} data-indicator={ind.color} data-docstatus={ds} title={ds === undefined ? undefined : t(DOCSTATUS_DESCRIPTION_KEY[ds])}><span className="truncate">{ind.label}</span></Badge>;
  if (!ind.filter || !actions) return badge;
  const [field, value] = ind.filter;
  // filter-on-click, as Desk's pill (it must not open the row)
  return <button type="button" className="max-w-full rounded-md transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={(e) => { e.stopPropagation(); actions.applyCondition(field, "equals", String(value)); }}>{badge}</button>;
}

/**
 * 0.12.0-record.4: the colour of a Select value in a list cell — Desk's list column (list_view.js:866-872) draws a Select
 * value as an `indicator-pill` coloured by `frappe.utils.guess_colour(value)` (Open / Urgent / High → red, Pending /
 * Medium → orange, Closed / Completed / Approved → green, Submitted → blue, anything else gray). For the `status` field a
 * DocType State row (`meta.states`, the indicator's own rule) wins. The STORED value decides the colour (guess_colour is
 * English, case-sensitive); the label is translated by the caller. Gray → `null` tone (the neutral pill).
 */
export function selectColour(value: unknown, fieldname?: string, states?: readonly { title: string; color?: string }[], colours?: Readonly<Record<string, string>>): string {
  const v = value == null ? "" : String(value);
  // record.5: an app's own mapping for the field wins; a value it does not list is neutral
  if (colours) return (colours[v] ?? "gray").toLowerCase().replace(/\s+/g, "-");
  const state = fieldname === "status" && v ? states?.find((s) => s.title === v) : undefined;
  if (state) return (state.color ?? "gray").toLowerCase().replace(/\s+/g, "-");
  return guessColour(v);
}

/** record.5: an app's semantic colours per field — `{ fieldname: { value: deskColour } }` (e.g. `{ stage: { Won: "green",
 *  Lost: "red" } }`), the `selectColours` option of the list, report and kanban views. */
export type SelectColourMap = Readonly<Record<string, Readonly<Record<string, string>>>>;
/** `true` (default): Desk's colours; `false`: the neutral badge of record.3; a map: Desk's colours plus the app's own. */
export type SelectColoursOption = boolean | SelectColourMap;
/** The app's mapping for a field, if any. */
export const coloursFor = (opt: SelectColoursOption | undefined, fieldname: string | undefined): Readonly<Record<string, string>> | undefined =>
  opt && typeof opt === "object" && fieldname ? opt[fieldname] : undefined;

/**
 * record.5 (§7.5): the ONE rule (list, report, kanban) for which fields are drawn as the semantic pill. Select fields
 * (record.4); `status` / `priority` stored as Data / Small Text (record.4); a field the app mapped (`selectColours` map);
 * and a STATUS Link — a Link named `status` / `priority`, or a Link to a status DocType (its name ends in "Status", e.g.
 * "Lead Status"). Any other Link (Customer, User, …) is never coloured: guess_colour is not applied to arbitrary names.
 * `false` turns it off (the caller keeps record.3's neutral Select badge).
 */
export function semanticPill(fieldname: string | undefined, df: { fieldtype?: string; options?: unknown } | undefined, opt?: SelectColoursOption): boolean {
  if (!df || opt === false) return false;
  if (coloursFor(opt, fieldname)) return true;
  const ft = df.fieldtype;
  if (ft === "Select") return true;
  const statusName = fieldname === "status" || fieldname === "priority";
  if (statusName && (ft === "Data" || ft === "Small Text")) return true;
  if (ft === "Link") {
    const target = String(df.options ?? "");
    if (!target || target === "User") return false;
    return statusName || /(^|[\s_-])status$/i.test(target);
  }
  return false;
}

/** 0.12.0-record.4: a Select value as Desk's coloured pill (one line, truncated, the colour kept). `filterable` (opt-in):
 *  a click filters the list by `field = value` (Desk's `filterable` pill) instead of opening the row. */
export function SelectCell({ value, label, fieldname, states, filterable = false, colours, title }: { value: unknown; label?: string; fieldname?: string; states?: readonly { title: string; color?: string }[]; filterable?: boolean; /** record.5: the app's mapping for this field. */ colours?: Readonly<Record<string, string>>; /** record.5: hover text (a Link pill: the stored name when the label is the linked record's title). */ title?: string }) {
  const actions = useListActions();
  if (value === null || value === undefined || value === "") return <span className="text-muted-foreground">—</span>;
  const colour = selectColour(value, fieldname, states, colours);
  const tone = toneOf(colour);
  const variant = tone === "muted" ? "secondary" : tone === "destructive" ? "destructive" : tone;
  const painted = colour && DESK_INDICATOR_COLOURS.includes(colour) && tone !== "muted" ? statusColorStyles(colour)?.pill : undefined;
  const text = label ?? String(value);
  const badge = <Badge variant={variant} className="max-w-full font-normal" style={painted} data-select-colour={colour} data-select-tone={tone} title={title}><span className="truncate">{text}</span></Badge>;
  if (!filterable || !actions || !fieldname) return badge;
  return <button type="button" className="max-w-full rounded-md transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" onClick={(e) => { e.stopPropagation(); actions.applyCondition(fieldname, "equals", String(value)); }}>{badge}</button>;
}

/** Desk's assignee avatars (list_view.js get_assign_html): each one names its user on hover and, in a list, filters it by
 *  that user on click (`_assign like %user%`, the sidebar's "Assigned To" filter) without opening the row. */
export function AssigneesCell({ value, userInfo }: { value: unknown; userInfo: Record<string, ReportviewUser> }) {
  const actions = useListActions();
  const users = parseList(value);
  if (!users.length) return <span className="text-muted-foreground">—</span>;
  const shown = users.slice(0, 3);
  const name = (u: string) => userInfo[u]?.fullname || u;
  return (
    <TooltipProvider delayDuration={200}>
      <div className="flex items-center -space-x-2 rtl:space-x-reverse" data-assignees="">
        {shown.map((u) => {
          const avatar = (
            <Avatar className="h-6 w-6 border border-background">
              {userInfo[u]?.image ? <AvatarImage src={String(userInfo[u].image)} alt="" /> : null}
              <AvatarFallback className="text-[10px]">{userInitials(name(u))}</AvatarFallback>
            </Avatar>
          );
          return (
            <Tooltip key={u}>
              <TooltipTrigger asChild>
                {actions ? (
                  <button type="button" aria-label={name(u)} data-assignee={u}
                    className="rounded-full transition-transform hover:z-10 hover:scale-110 focus-visible:z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    onClick={(e) => { e.stopPropagation(); actions.applyCondition("_assign", "like", u); }}>{avatar}</button>
                ) : <span aria-label={name(u)} data-assignee={u} className="rounded-full">{avatar}</span>}
              </TooltipTrigger>
              <TooltipContent>{name(u)}</TooltipContent>
            </Tooltip>
          );
        })}
        {users.length > shown.length && (
          <Tooltip>
            <TooltipTrigger asChild><span className="ps-3 text-xs text-muted-foreground" dir="ltr">+{users.length - shown.length}</span></TooltipTrigger>
            <TooltipContent>{users.slice(shown.length).map(name).join(", ")}</TooltipContent>
          </Tooltip>
        )}
      </div>
    </TooltipProvider>
  );
}

/** `_user_tags` (",a,b", tag.py) → the row's tags (Desk's tag column, list_view.js:799-809); a tag click filters the list by
 *  it (`_user_tags like %tag%`, as the sidebar's tag stats do, list_sidebar.js:232-247). */
export function parseTags(value: unknown): string[] {
  return String(value ?? "").split(",").map((x) => x.trim()).filter(Boolean);
}
export function TagsCell({ value }: { value: unknown }) {
  const actions = useListActions();
  const tags = parseTags(value);
  if (!tags.length) return <span className="text-muted-foreground">—</span>;
  return (
    <span className="inline-flex flex-wrap items-center gap-1" data-tags="">
      {tags.slice(0, 3).map((tag) => {
        const pill = <Badge variant="secondary" className="font-normal">{tag}</Badge>;
        return actions ? (
          <button key={tag} type="button" className="rounded-md hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            onClick={(e) => { e.stopPropagation(); actions.applyCondition("_user_tags", "like", tag); }}>{pill}</button>
        ) : <span key={tag}>{pill}</span>;
      })}
      {tags.length > 3 && <span className="text-xs text-muted-foreground" dir="ltr">+{tags.length - 3}</span>}
    </span>
  );
}

export function CommentsCell({ row }: { row: Record<string, unknown> }) {
  const n = commentCount(row);
  if (!n) return <span className="text-muted-foreground">—</span>;
  return <span className="inline-flex items-center gap-1 text-sm" dir="ltr"><MessageSquare className="h-3.5 w-3.5" aria-hidden />{n > 99 ? "99+" : n}</span>;
}

export function LikesCell({ value }: { value: unknown }) {
  const users = parseList(value);
  if (!users.length) return <span className="text-muted-foreground">—</span>;
  return <span className="inline-flex items-center gap-1 text-sm" title={users.join(", ")} dir="ltr"><Heart className="h-3.5 w-3.5 fill-current text-destructive" aria-hidden />{users.length}</span>;
}

type ShortTimeKey = "listAgoNow" | "listAgoMinutes" | "listAgoHours" | "listAgoDays" | "listAgoWeeks" | "listAgoMonths" | "listAgoYears";
/** Frappe's prettyDate short form (pretty_date.js:23-43), what Desk's list rows show for `modified`. */
export function deskShortTime(at: number, t: (key: ShortTimeKey) => string, now: number = Date.now()): string {
  const diff = (now - at) / 1000;
  const n = new Date(now); const d = new Date(at);
  const dayDiff = Math.floor((new Date(n.getFullYear(), n.getMonth(), n.getDate()).getTime() - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 86_400_000);
  if (Number.isNaN(dayDiff) || dayDiff < 0) return "";
  if (dayDiff === 0) {
    if (diff < 60) return t("listAgoNow");
    if (diff < 3600) return fmt(t("listAgoMinutes"), Math.floor(diff / 60));
    return fmt(t("listAgoHours"), Math.floor(diff / 3600));
  }
  if (dayDiff < 7) return fmt(t("listAgoDays"), dayDiff);
  if (dayDiff < 31) return fmt(t("listAgoWeeks"), Math.floor(dayDiff / 7));
  if (dayDiff < 365) return fmt(t("listAgoMonths"), Math.floor(dayDiff / 30));
  return fmt(t("listAgoYears"), Math.floor(dayDiff / 365));
}

/** Desk's row activity before the heart (list_view.js:946-998): last modified, then the comment count and a dot.
 *  `comments` undefined = comment counts are off (List View Settings). */
export function RowActivity({ at, comments }: { at: number; comments?: number }) {
  const { t, language } = useLocale();
  const when = Number.isNaN(at) ? "" : deskShortTime(at, t);
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap text-xs text-muted-foreground" data-row-activity="">
      {when && <span title={absoluteTime(at, language)} data-modified="">{when}</span>}
      {comments !== undefined && (
        <>
          <span className="inline-flex items-center gap-1" title={t("listComments")} data-comment-count={comments}>
            <MessageSquare className="h-3.5 w-3.5" aria-hidden /><span dir="ltr" className="tabular-nums">{comments > 99 ? "99+" : comments}</span>
          </span>
          <span aria-hidden>·</span>
        </>
      )}
    </span>
  );
}

/** Desk's header count (list_view.js:658-684, 1001-1030): "20 of 24", the total a placeholder while it is counted, so
 *  the rows never wait for it; a capped total ("1,000+") is a button that counts exactly. */
export function ListCount({ shown, total, counting, onExact }: { shown: string; total: string; counting: boolean; onExact?: () => void }) {
  const { t } = useLocale();
  const [before, after = ""] = t("listCountOf").replace("{shown}", shown).split("{total}");
  const value = counting ? <span role="status" aria-label={t("listCounting")} title={t("listCounting")} className="sf-skeleton-shimmer inline-block h-3 w-6 rounded-md align-middle" />
    : onExact ? <button type="button" className="rounded-sm underline decoration-dotted underline-offset-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" title={t("listCountExact")} onClick={onExact}>{total}</button>
    : total;
  return (
    <span className="whitespace-nowrap text-xs font-normal normal-case tracking-normal tabular-nums" aria-busy={counting || undefined} data-list-count={counting ? "counting" : total}>
      {before}{value}{after}
    </span>
  );
}

export interface RowMetaColumnOptions {
  indicator?: IndicatorConfig | null;
  assignees?: boolean;
  comments?: boolean;
  likes?: boolean;
  tags?: boolean;
  userInfo: Record<string, ReportviewUser>;
  /** Start hidden (offered in the column manager) — used when the app curates its own columns. A function decides per
   *  column (`__indicator`, `_assign`, `_comments`, `_liked_by`, `_user_tags`). */
  hidden: boolean | ((key: string) => boolean);
  labels: { indicator: string; assigned: string; comments: string; likes: string; tags?: string };
}

/** Columns for the row metadata Desk shows; `render` closes over the response's `user_info`. */
export function rowMetaColumns(o: RowMetaColumnOptions): { indicator?: ColumnDef<Record<string, unknown>>; trailing: ColumnDef<Record<string, unknown>>[] } {
  const hiddenOf = (key: string) => (typeof o.hidden === "function" ? o.hidden(key) : o.hidden);
  const base = { sortable: false, filterable: false, hidden: o.hidden === true };
  const col = (key: string) => ({ ...base, key, hidden: hiddenOf(key) });
  // rc.4 (R3 cards): the indicator is the card's status badge; tag / comment / like counts stay off the phone card
  const trailing: ColumnDef<Record<string, unknown>>[] = [];
  if (o.tags) trailing.push({ ...col("_user_tags"), label: o.labels.tags ?? "Tags", mobile: false, render: (r) => <TagsCell value={r._user_tags} /> });
  if (o.assignees) trailing.push({ ...col("_assign"), label: o.labels.assigned, render: (r) => <AssigneesCell value={r._assign} userInfo={o.userInfo} /> });
  if (o.comments) trailing.push({ ...col("_comments"), label: o.labels.comments, mobile: false, render: (r) => <CommentsCell row={r} /> });
  if (o.likes) trailing.push({ ...col("_liked_by"), label: o.labels.likes, mobile: false, render: (r) => <LikesCell value={r._liked_by} /> });
  const cfg = o.indicator;
  return { indicator: cfg ? { ...col("__indicator"), label: o.labels.indicator, mobile: "status" as const, render: (r) => <IndicatorCell row={r} config={cfg} /> } : undefined, trailing };
}
