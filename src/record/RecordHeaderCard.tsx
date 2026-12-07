/**
 * RecordHeaderCard — the card at the top of a record page: an icon or initials, the title, the record's name, a status
 * badge, a row of facts (who, when) and chips; `children` go under them (e.g. a new record's type picker).
 * Frappe-free: the host passes what to show.
 *
 * Two looks, one structure (the title row and the facts row are the same markup):
 *  - `variant="default"` — the original header card (gradient surface, 56 px avatar). Unchanged.
 *  - `variant="page"` (0.8.0-dev.3) — the `RecordPage` header: a plain card, the host's avatar (e.g. `RecordHeaderIcon`,
 *    a photo), a larger title that takes an editable title, `titleExtra` after the status (e.g. a "Not saved" pill),
 *    facts that can be links (`onClick`), a `value` line, `chips` as given, and `actions` (the quick action pills) at
 *    the end of the card. Its reference is the CRM record page (Deal / Lead / Contact / Organization / Ticket).
 *  - `variant="crm"` — deprecated alias of `"page"` (its name in 0.8.0-dev.2): the same output.
 */
import * as React from "react";
import { cn } from "../lib/cn";
import { Badge, type BadgeProps } from "../primitives/badge";

export interface RecordHeaderFact {
  icon?: React.ComponentType<{ className?: string }>;
  text: React.ReactNode;
  /** Tooltip (e.g. the exact date). */
  title?: string;
  /** `page` variant: the fact is a link (e.g. the record's organization). */
  onClick?: () => void;
}

/** `"crm"`: @deprecated 0.8.0-dev.3 — use `"page"` (the same output). */
export type RecordHeaderCardVariant = "default" | "page" | "crm";

export interface RecordHeaderCardProps {
  title: React.ReactNode;
  /** The record's name, shown as `#name`. */
  name?: string;
  /** The square at the start: an icon, or initials. */
  avatar?: React.ReactNode;
  status?: { label: React.ReactNode; variant?: BadgeProps["variant"]; key?: string };
  facts?: RecordHeaderFact[];
  chips?: React.ReactNode;
  /** Right after `#name` (e.g. a record page's Edit). Both looks (`page` since 0.11.0, Phase 2 canonical RP F-8). */
  nameAction?: React.ReactNode;
  /** A key line under the title (e.g. job title · organization). Both looks (`page` since 0.11.0, Phase 2 canonical RP F-8). */
  subtitle?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
  /** `default` = the original header card (unchanged); `page` = the `RecordPage` header. `crm` is a deprecated alias of `page`
   *  (0.8.0-dev.2's name; same output). */
  variant?: RecordHeaderCardVariant;
  /** `page`: the status as a node (e.g. a `StatusBadge` in the lifecycle tone); wins over `status`. */
  statusNode?: React.ReactNode;
  /** `page`: after the status in the title row (e.g. the "Not saved" pill). */
  titleExtra?: React.ReactNode;
  /** `page`: the value line under the facts (e.g. "12,500,000 USD"; shown left-to-right, tabular digits). */
  value?: React.ReactNode;
  /** The record's own buttons at the end of the card — `default`: plain buttons; `page`: the quick actions
   *  (`RecordQuickAction`, `RecordQuickActionMenu`). */
  actions?: React.ReactNode;
  /** `page`: before the title in the title row (e.g. a person's salutation, "Mr."). */
  titlePrefix?: React.ReactNode;
}

export function RecordHeaderCard(props: RecordHeaderCardProps) {
  return isPageVariant(props.variant) ? <PageRecordHeader {...props} /> : <DefaultRecordHeader {...props} />;
}

/** `"crm"` (deprecated) is `"page"`. */
const isPageVariant = (v: RecordHeaderCardVariant | undefined) => v === "page" || v === "crm";

function DefaultRecordHeader({ title, name, avatar, status, facts, chips, nameAction, subtitle, actions, children, className }: RecordHeaderCardProps) {
  return (
    <div className={cn("relative overflow-hidden rounded-2xl border border-border/60 bg-gradient-to-r from-primary/10 via-card to-accent/10 p-5 shadow-sm", className)} data-record-header>
      {/* R3: on phones the actions take their own full-width row under the title (one row, scrolling sideways inside the
          card when there are many) instead of squeezing the title and being cut at the card's edge */}
      <div className="flex items-start gap-4 max-md:flex-wrap max-md:gap-3">
        {avatar !== undefined ? (
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-card text-lg font-semibold text-primary ring-2 ring-primary/20" aria-hidden>
            {avatar}
          </div>
        ) : null}
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="min-w-0 truncate text-xl font-semibold">{title}</h1>
            {name ? <span className="font-mono text-xs text-muted-foreground" data-record-id=""><bdi dir="ltr">#{name}</bdi></span> : null}
            {nameAction}
            {status ? <Badge variant={status.variant ?? "outline"} data-status={status.key}>{status.label}</Badge> : null}
          </div>
          {subtitle ? <p className="truncate text-sm text-muted-foreground" data-record-subtitle>{subtitle}</p> : null}
          {facts?.length ? (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
              {facts.map((f, i) => (
                <React.Fragment key={i}>
                  {i > 0 ? <span className="opacity-40" aria-hidden>•</span> : null}
                  <span className={cn("inline-flex items-center gap-1", i === 0 && "font-medium")} title={f.title}>
                    {f.icon ? <f.icon className="h-3.5 w-3.5" aria-hidden /> : null}{f.text}
                  </span>
                </React.Fragment>
              ))}
            </div>
          ) : null}
          {chips ? <div className="flex flex-wrap items-center gap-2">{chips}</div> : null}
          {children}
        </div>
        {actions ? <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 max-md:-mx-1 max-md:min-w-0 max-md:basis-full max-md:flex-nowrap max-md:justify-start max-md:overflow-x-auto max-md:px-1 max-md:pb-1 max-md:[&>*]:shrink-0" data-record-actions>{actions}</div> : null}
      </div>
    </div>
  );
}

/** The `page` header's avatar: the record type's icon on a card tile with the brand halo (violet → flame → violet). */
export function RecordHeaderIcon({ icon: Icon, color, className }: {
  icon: React.ComponentType<{ className?: string }>;
  /** The icon's colour (e.g. the record type's colour); default: inherited. */
  color?: string;
  className?: string;
}) {
  return (
    <div className={cn("relative shrink-0", className)} data-record-header-icon>
      <div className="absolute -inset-0.5 rounded-xl bg-gradient-to-br from-brand-violet via-brand-flame to-brand-violet opacity-60 blur-[2px]" />
      <div className="relative h-[68px] w-[68px] rounded-xl flex items-center justify-center bg-card ring-2 ring-card" style={color ? { color } : undefined}>
        <Icon className="h-8 w-8" />
      </div>
    </div>
  );
}

// RP F-8 (Phase 2 canonical): `subtitle` and `nameAction` render as in the default look (nameAction right after `#name`,
// the subtitle line under the title row); without them the output is unchanged.
function PageRecordHeader({ title, titlePrefix, name, nameAction, subtitle, avatar, status, statusNode, titleExtra, facts, value, chips, actions, children, className }: RecordHeaderCardProps) {
  return (
    <div className={cn("relative overflow-hidden rounded-2xl border border-border bg-card", className)} data-record-header="page">
      <div className="relative p-5 space-y-4 max-md:p-4">
        <div className="flex flex-col md:flex-row md:items-start gap-4">
          <div className="flex items-start gap-4 flex-1 min-w-0">
            {avatar}
            <div className="flex-1 min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                {titlePrefix != null ? <span className="text-xl md:text-2xl font-semibold text-foreground">{titlePrefix}</span> : null}
                {/* R3: on phones the title wraps to two lines (then clamps) instead of cutting at "Mariam Al…"; `title` keeps it whole */}
                <h1 className="min-w-0 max-w-full truncate text-xl md:text-2xl font-semibold text-foreground max-md:line-clamp-2 max-md:whitespace-normal max-md:break-words" title={typeof title === "string" ? title : undefined}>{title}</h1>
                {name ? <span className="font-mono text-xs text-muted-foreground" data-record-id=""><bdi dir="ltr">#{name}</bdi></span> : null}
                {nameAction}
                {statusNode ?? (status ? <Badge variant={status.variant ?? "outline"} data-status={status.key}>{status.label}</Badge> : null)}
                {titleExtra}
              </div>
              {subtitle ? <p className="truncate text-sm text-muted-foreground" data-record-subtitle>{subtitle}</p> : null}
              {facts?.length ? (
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
                  {facts.map((f, i) => (
                    <React.Fragment key={i}>
                      {i > 0 ? <span className="opacity-40">•</span> : null}
                      {f.onClick ? (
                        <button type="button" className="inline-flex items-center gap-1 hover:text-brand-violet font-medium transition-colors" title={f.title} onClick={f.onClick}>
                          {f.icon ? <f.icon className="h-3.5 w-3.5" /> : null}{f.text}
                        </button>
                      ) : f.icon ? (
                        <span className="inline-flex items-center gap-1" title={f.title}><f.icon className="h-3.5 w-3.5" />{f.text}</span>
                      ) : (
                        <span title={f.title}>{f.text}</span>
                      )}
                    </React.Fragment>
                  ))}
                </div>
              ) : null}
              {value != null ? (
                <div className="flex items-center gap-3 pt-1">
                  <span className="text-lg font-semibold tabular-nums" dir="ltr">{value}</span>
                </div>
              ) : null}
              {chips}
              {children}
            </div>
          </div>
          {/* R3: on phones the quick actions are one row that scrolls sideways (never 2–3 wrapped rows) */}
          {actions ? <div className="flex flex-wrap items-center gap-1.5 md:self-start md:ms-auto md:pt-1 shrink-0 max-md:-mx-1 max-md:flex-nowrap max-md:overflow-x-auto max-md:px-1 max-md:pb-1 max-md:[&>*]:shrink-0" data-record-actions="">{actions}</div> : null}
        </div>
      </div>
    </div>
  );
}
