import * as React from "react";
import {
  ArrowDown, ArrowUp, BookOpen, CheckSquare, ChevronRight, ExternalLink, FileText, GripVertical, Pencil, Plus, Settings2, Sparkles, User, X, ArrowUpRight,
} from "lucide-react";
import { fmt } from "./format";
import { Card } from "../primitives/card";
import { cn } from "../lib/cn";
import { useLocale } from "../theme/ThemeProvider";
import { Button } from "../primitives/button";
import { Badge } from "../primitives/badge";
import { Checkbox } from "../primitives/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "../primitives/popover";
import { Sheet, SheetContent } from "../primitives/sheet";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../primitives/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuLabel, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "../primitives/dropdown-menu";
import { loc, type Localized } from "../lib/localized";
import { initials } from "../lib/initials";

/**
 * RecordRail — a record page's right rail: "Customize sections", a pinned first card (e.g. the Lifecycle), the visible
 * sections in order, the footer (Created / Last edited / Seen by) and an Articles panel after it. Built from rail cards,
 * sections, a related-record row, the section customizer and the footer. It is NOT the Frappe Desk form sidebar
 * (FormSidebar / FrappeFormSidebar), which stays as it is.
 *
 * Presentational only: data, stores, permissions, undo and routing stay in the app; accents are the host's border classes.
 * Literal class strings only: consumers compile the package's classes from dist (Tailwind path A).
 */

type IconType = React.ComponentType<{ className?: string; "aria-hidden"?: boolean | "true" | "false" }>;

/** Props a sortable list (e.g. dnd-kit) spreads on the card's grip. */
export type RecordRailDragHandle = React.HTMLAttributes<HTMLElement>;

/** The rail card surface (also used by hosts that draw their own header inside, e.g. FrappeAttachments' `className`). */
export const recordRailCardClass = (accent?: string, stacked = true) =>
  cn("group rounded-xl border bg-card p-4", stacked && "space-y-3", "shadow-sm hover:shadow-md transition-shadow", accent ?? RECORD_RAIL_DEFAULT_ACCENT);

/** Default accent: the theme primary at 20% (40% on hover). */
export const RECORD_RAIL_DEFAULT_ACCENT = "border-primary/20 hover:border-primary/40";

/* ── Card ─────────────────────────────────────────────────────────────────────────────────────────────────────────── */

export interface RecordRailCardProps {
  /** Card title (hosts bake a count in, e.g. "Contacts (3)"). Rendered uppercase. */
  title: React.ReactNode;
  icon: IconType;
  /** Header end slot: the "+" / pencil / × buttons or an indicator pill. */
  action?: React.ReactNode;
  /** Accent border classes, e.g. `"border-cyan-500/20 hover:border-cyan-500/40"`. Default: primary. */
  accent?: string;
  /** Grip props from a sortable list. 0.12.0: the hover grip is drawn only with a handle (a rail without reordering
   *  shows none; its slot keeps the header's alignment). */
  dragHandle?: RecordRailDragHandle;
  dragLabel?: string;
  /** The grip glyph (default GripVertical). Hosts on another lucide-react version pass theirs to keep their glyphs. */
  gripIcon?: IconType;
  className?: string;
  children?: React.ReactNode;
  /** 0.12.0: the card's id as `data-rail-card` (a record page's rail sections: tests, Customize, app styles). */
  cardId?: string;
}

/** 0.12.0-record.5: the rail's look. "crm" (default) — the CRM record page's cards; "sayr" — the 0.11 Sayr rail's cards
 *  (SayrRecordPage `railStyle="sayr"`): the same sections, only the card chrome differs. */
export type RecordRailLook = "crm" | "sayr";
const RecordRailLookContext = React.createContext<RecordRailLook>("crm");

/** One rail card: a hover grip (with `dragHandle`), the icon, the uppercase title and an end action; the body is the caller's rows. */
export function RecordRailCard({ title, icon: Icon, action, accent, dragHandle, dragLabel, gripIcon: Grip = GripVertical, className, children, cardId }: RecordRailCardProps) {
  const { t } = useLocale();
  const look = React.useContext(RecordRailLookContext);
  if (look === "sayr") {
    // the 0.11 Sayr card (was lifecycleCards/rail.tsx RailCard): one implementation of each section, this chrome only
    return (
      <Card className={cn("space-y-3 p-4", className)} data-rail-card={cardId} data-record-rail-card="" data-rail-look="sayr">
        <div className="flex min-h-7 items-center justify-between gap-2">
          <h3 className="flex min-w-0 items-center gap-2 text-sm font-semibold">
            <Icon className="h-4 w-4 shrink-0 text-primary" aria-hidden />
            <span className="truncate">{title}</span>
          </h3>
          {action}
        </div>
        {children}
      </Card>
    );
  }
  const { className: gripClass, style: gripStyle, ...grip } = dragHandle ?? {};
  return (
    <div data-record-rail-card="" data-rail-card={cardId} className={cn(recordRailCardClass(accent), className)}>
      <div className="flex items-center justify-between gap-2">
        <h4 className="min-w-0 text-xs font-semibold uppercase tracking-wider inline-flex items-center gap-1.5 text-foreground">
          {dragHandle ? (
            <span
              {...grip}
              data-rail-grip=""
              className={cn(
                "inline-flex items-center justify-center h-5 w-4 shrink-0 rounded text-muted-foreground/40 hover:text-foreground hover:bg-muted/60 opacity-0 group-hover:opacity-100 transition-opacity",
                gripClass,
              )}
              style={gripStyle}
              title={dragLabel ?? t("rrDragToReorder")}
            >
              <Grip className="h-3.5 w-3.5" />
            </span>
          ) : (
            // 0.12.0: no reordering → no hover grip ("Drag to reorder" would be untrue); the slot keeps its width so the
            // header (icon, title) sits exactly where it did
            <span aria-hidden data-rail-grip-space="" className="inline-block h-5 w-4 shrink-0" />
          )}
          <Icon className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{title}</span>
        </h4>
        {action}
      </div>
      {children}
    </div>
  );
}

/* ── Section (card + kind-driven header controls) ─────────────────────────────────────────────────────────────────── */

/**
 * The section's kind decides its header controls:
 *  - `process`: read-only (Lifecycle, SLA, Playbook);
 *  - `single`: one value — pencil "Change" and an optional × "Clear";
 *  - `multi`: label · (count) · "+" link;
 *  - `content`: label · optional "+" add (Tasks has none).
 */
export type RecordRailSectionSpec =
  | { kind: "process" }
  | { kind: "single"; onChange?: () => void; onClear?: () => void }
  | { kind: "multi"; count: number; onAdd?: () => void }
  | { kind: "content"; onAdd?: () => void };

export interface RecordRailSectionLabels { link?: string; add?: string; change?: string; clear?: string }
/** Header button glyphs (defaults Plus / Pencil / X). */
export interface RecordRailSectionIcons { add?: IconType; change?: IconType; clear?: IconType }

export interface RecordRailSectionProps extends Omit<RecordRailCardProps, "action" | "title"> {
  title: string;
  spec: RecordRailSectionSpec;
  /** Shown above the body (e.g. a "sample data" note). */
  notice?: React.ReactNode;
  labels?: RecordRailSectionLabels;
  icons?: RecordRailSectionIcons;
}

export function RecordRailSection({ title, spec, notice, labels, icons, children, ...card }: RecordRailSectionProps) {
  const AddIcon = icons?.add ?? Plus, ChangeIcon = icons?.change ?? Pencil, ClearIcon = icons?.clear ?? X;
  const { t } = useLocale();
  const L = {
    link: labels?.link ?? t("rrLink"), add: labels?.add ?? t("rrAdd"), change: labels?.change ?? t("rrChange"), clear: labels?.clear ?? t("rrClear"),
  };
  const iconButton = (label: string, onClick: () => void, Icon: IconType, cls: string, iconCls: string) => (
    <Button type="button" variant="ghost" size="icon" onClick={onClick} aria-label={label} title={label} className={`h-7 w-7 ${cls}`}>
      <Icon className={iconCls} />
    </Button>
  );
  const action = (() => {
    if (spec.kind === "multi" && spec.onAdd) return iconButton(L.link, spec.onAdd, AddIcon, "text-primary", "h-4 w-4");
    if (spec.kind === "content" && spec.onAdd) return iconButton(L.add, spec.onAdd, AddIcon, "text-primary", "h-4 w-4");
    if (spec.kind === "single" && (spec.onChange || spec.onClear))
      return (
        <span className="flex items-center gap-0.5">
          {spec.onChange && iconButton(L.change, spec.onChange, ChangeIcon, "text-muted-foreground", "size-4")}
          {spec.onClear && iconButton(L.clear, spec.onClear, ClearIcon, "text-muted-foreground hover:text-destructive", "size-4")}
        </span>
      );
    // A `single` section without controls keeps the CRM's empty end slot (an empty span).
    if (spec.kind === "single") return <span className="flex items-center gap-0.5" />;
    return null;
  })();
  const count = spec.kind === "multi" && spec.count > 0 ? ` (${spec.count})` : "";
  return (
    <RecordRailCard {...card} title={`${title}${count}`} action={action}>
      {notice}
      {children}
    </RecordRailCard>
  );
}

/* ── Related-record row ───────────────────────────────────────────────────────────────────────────────────────────── */

export interface RecordRailRowProps {
  icon: IconType;
  /** Classes of the tinted icon square (bg + text). Default: muted. */
  iconTint?: string;
  /** Inline colours for the icon square (e.g. a record type's own colour). */
  iconStyle?: React.CSSProperties;
  /** Shown small above the name; a "#" is added when missing. */
  recordId?: string;
  name: string;
  /** Arabic name, shown when `isAr` (default: the ThemeProvider's language). */
  nameAr?: string;
  isAr?: boolean;
  subline?: React.ReactNode;
  /** Chip row under the name (stage, value, priority…). */
  chips?: React.ReactNode;
  /** Top-end action, revealed on hover / focus (unlink, set primary). */
  action?: React.ReactNode;
  onClick?: () => void;
  className?: string;
}

/** One linked record in a rail card: icon square, #id, name (wraps, never cropped), subline, chips, hover action.
 *  Clickable rows are `div[role=button]` so hosts can nest their own buttons in `chips` / `action`. */
export function RecordRailRow({ icon: Icon, iconTint, iconStyle, recordId, name, nameAr, isAr, subline, chips, action, onClick, className }: RecordRailRowProps) {
  const { language } = useLocale();
  const ar = isAr ?? language === "ar";
  const displayName = (ar ? nameAr : name) || name || nameAr || "";
  const idText = recordId ? (recordId.startsWith("#") ? recordId : `#${recordId}`) : null;
  const clickable = !!onClick;
  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (!onClick) return;
    if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onClick(); }
  };
  return (
    <div
      {...(clickable ? { role: "button", tabIndex: 0, onClick, onKeyDown } : {})}
      data-record-rail-row=""
      className={cn(
        "group/row w-full flex items-start gap-2.5 rounded-lg border border-border/60 bg-card p-2.5 text-start",
        clickable && "cursor-pointer transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        className,
      )}
    >
      <span className={cn("h-8 w-8 shrink-0 rounded-md flex items-center justify-center mt-0.5", iconTint || "bg-muted text-muted-foreground")} style={iconStyle}>
        <Icon className="h-4 w-4" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        {idText && <p className="font-mono text-[10px] leading-none text-muted-foreground mb-0.5" data-record-rail-id=""><bdi dir="ltr">{idText}</bdi></p>}
        <p className="text-sm font-medium text-foreground leading-snug break-words" title={displayName || undefined}>{displayName}</p>
        {subline != null && subline !== "" && <p className="text-[11px] text-muted-foreground break-words mt-0.5">{subline}</p>}
        {chips != null && <div className="flex flex-wrap items-center gap-1.5 mt-1.5">{chips}</div>}
      </div>
      {action != null && (
        <div className="shrink-0 -me-0.5 -mt-0.5 opacity-0 transition-opacity group-hover/row:opacity-100 group-focus-within/row:opacity-100 focus-within:opacity-100">
          {action}
        </div>
      )}
    </div>
  );
}

/* ── Customize sections ───────────────────────────────────────────────────────────────────────────────────────────── */

export interface RecordRailCustomizeOption { id: string; label: React.ReactNode }

export interface RecordRailCustomizeProps {
  options: RecordRailCustomizeOption[];
  visible: ReadonlySet<string>;
  onToggle: (id: string) => void;
  labels?: { trigger?: string; heading?: string };
  /** The button glyph (default Settings2). */
  icon?: IconType;
  className?: string;
  /** 0.12.0-record.5: reorder the sections — `options` are in the rail's order; called with the whole new order. With
   *  it each row has a drag handle (pointer / mouse drag-and-drop) and accessible Move up / Move down buttons (touch,
   *  keyboard, screen readers). Without it the list only shows / hides (record.4). */
  onReorder?: (ids: string[]) => void;
}

/** Move `id` one step (`by` -1 up, +1 down) in `ids`; unchanged at an end. */
export function moveRecordRailId(ids: readonly string[], id: string, by: -1 | 1): string[] {
  const at = ids.indexOf(id);
  const to = at + by;
  if (at < 0 || to < 0 || to >= ids.length) return [...ids];
  const next = [...ids];
  next.splice(at, 1);
  next.splice(to, 0, id);
  return next;
}

/** 0.12.0-record.4: the "Visible sections" checklist on its own — the one customization UI, drawn by the button's popover
 *  (`RecordRailCustomize`) and by the dialog a record page's ⋯ "Customize sections" opens (`RecordRailCustomizeDialog`).
 *  0.12.0-record.5: with `onReorder`, also the order (drag-and-drop + Move up / Move down). */
export function RecordRailCustomizeList({ options, visible, onToggle, heading, onReorder }: Pick<RecordRailCustomizeProps, "options" | "visible" | "onToggle" | "onReorder"> & { heading: string }) {
  const { t } = useLocale();
  const ids = options.map((o) => o.id);
  const [dragging, setDragging] = React.useState<string | null>(null);
  const [over, setOver] = React.useState<string | null>(null);
  const labelText = (opt: RecordRailCustomizeOption) => (typeof opt.label === "string" ? opt.label : opt.id);
  const drop = (target: string) => {
    if (!onReorder || !dragging || dragging === target) return;
    const next = ids.filter((id) => id !== dragging);
    next.splice(next.indexOf(target) + (ids.indexOf(dragging) < ids.indexOf(target) ? 1 : 0), 0, dragging);
    onReorder(next);
  };
  return (
    <div className="space-y-0.5 max-h-80 overflow-y-auto" role="group" aria-label={heading} data-rail-customize-list="" data-rail-reorder={onReorder ? "" : undefined}>
      {onReorder ? <p className="px-2 pb-1 text-[11px] text-muted-foreground" data-rail-reorder-hint="">{t("rrReorderHint")}</p> : null}
      {options.map((opt, i) => (
        <div key={opt.id} data-rail-option={opt.id}
          draggable={onReorder ? true : undefined}
          onDragStart={onReorder ? (e) => { setDragging(opt.id); try { e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", opt.id); } catch { /* jsdom */ } } : undefined}
          onDragOver={onReorder ? (e) => { if (dragging) { e.preventDefault(); setOver(opt.id); } } : undefined}
          onDragLeave={onReorder ? () => setOver((o) => (o === opt.id ? null : o)) : undefined}
          onDrop={onReorder ? (e) => { e.preventDefault(); drop(opt.id); setDragging(null); setOver(null); } : undefined}
          onDragEnd={onReorder ? () => { setDragging(null); setOver(null); } : undefined}
          className={cn("flex items-center gap-1 rounded-md", over === opt.id && dragging !== opt.id && "ring-2 ring-primary/40", dragging === opt.id && "opacity-60")}>
          {onReorder ? (
            <span aria-hidden data-rail-drag-handle="" title={t("rrDragToReorder")} className="inline-flex h-8 w-5 shrink-0 cursor-grab items-center justify-center text-muted-foreground/60 hover:text-foreground">
              <GripVertical className="h-3.5 w-3.5" />
            </span>
          ) : null}
          <label className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1.5 text-sm rounded-md hover:bg-muted text-start cursor-pointer">
            <Checkbox checked={visible.has(opt.id)} onCheckedChange={() => onToggle(opt.id)} className="shrink-0" data-rail-toggle={opt.id} />
            <span className="flex-1 truncate">{opt.label}</span>
          </label>
          {onReorder ? (
            <span className="flex shrink-0 items-center">
              <Button type="button" variant="ghost" size="icon-sm" className="h-8 w-8 text-muted-foreground" disabled={i === 0}
                aria-label={fmt(t("rrMoveUp"), labelText(opt))} title={fmt(t("rrMoveUp"), labelText(opt))} data-rail-move-up={opt.id}
                onClick={() => onReorder(moveRecordRailId(ids, opt.id, -1))}>
                <ArrowUp className="size-4" aria-hidden />
              </Button>
              <Button type="button" variant="ghost" size="icon-sm" className="h-8 w-8 text-muted-foreground" disabled={i === options.length - 1}
                aria-label={fmt(t("rrMoveDown"), labelText(opt))} title={fmt(t("rrMoveDown"), labelText(opt))} data-rail-move-down={opt.id}
                onClick={() => onReorder(moveRecordRailId(ids, opt.id, 1))}>
                <ArrowDown className="size-4" aria-hidden />
              </Button>
            </span>
          ) : null}
        </div>
      ))}
    </div>
  );
}

/** The "Customize sections" button and its "Visible sections" checklist. */
export function RecordRailCustomize({ options, visible, onToggle, labels, icon: Icon = Settings2, className, onReorder }: RecordRailCustomizeProps) {
  const { t } = useLocale();
  const [open, setOpen] = React.useState(false);
  const heading = labels?.heading ?? t("rrVisibleSections");
  return (
    <div className={cn("mb-3 flex justify-end", className)}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <Button type="button" variant="outline" size="sm" data-rail-customize-button=""
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-md border text-xs font-medium transition-colors border-border bg-card hover:border-primary/40 hover:text-primary">
            <Icon className="size-4" />
            <span>{labels?.trigger ?? t("rrCustomize")}</span>
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className={onReorder ? "w-72 p-2" : "w-64 p-2"}>
          <p className="px-2 py-1.5 text-[11px] font-medium text-muted-foreground uppercase tracking-wider">{heading}</p>
          <RecordRailCustomizeList options={options} visible={visible} onToggle={onToggle} heading={heading} onReorder={onReorder} />
        </PopoverContent>
      </Popover>
    </div>
  );
}

export interface RecordRailCustomizeDialogProps extends Omit<RecordRailCustomizeProps, "icon" | "className"> {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** 0.12.0-record.4: the same "Visible sections" checklist in a dialog — what a record page's ⋯ "Customize sections" opens
 *  (the rail may sit in the phone Details sheet, closed, so the page draws this, not the rail). Same ids, same storage. */
export function RecordRailCustomizeDialog({ open, onOpenChange, options, visible, onToggle, labels, onReorder }: RecordRailCustomizeDialogProps) {
  const { t } = useLocale();
  const heading = labels?.heading ?? t("rrVisibleSections");
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm" data-rail-customize-dialog="">
        <DialogHeader>
          <DialogTitle>{labels?.trigger ?? t("rrCustomize")}</DialogTitle>
          <DialogDescription>{heading}</DialogDescription>
        </DialogHeader>
        <RecordRailCustomizeList options={options} visible={visible} onToggle={onToggle} heading={heading} onReorder={onReorder} />
      </DialogContent>
    </Dialog>
  );
}

/* ── Footer ───────────────────────────────────────────────────────────────────────────────────────────────────────── */

export interface RecordRailFooterLine {
  label: string;
  /** Nothing is shown for a line without `who`. */
  who?: string;
  /** Short time, e.g. "3d ago" (shown as "· 3d ago"). */
  when?: string;
  /** Tooltip of the time (the exact date and time). */
  whenTitle?: string;
}

export interface RecordRailFooterProps {
  lines: RecordRailFooterLine[];
  seenBy?: { label: string; people: { name: string; title?: string }[] };
  className?: string;
  /** 0.12.0: replaces the "Created by / Last edited by" lines (e.g. lines with their own markup); `lines` is then
   *  not drawn. */
  children?: React.ReactNode;
}

/** Seen-by avatars: first letters of the first two words, nothing for an empty name (lib/initials.ts). */
const seenInitials = (name: string) => initials(name, { fallback: "" });

/** The always-shown rail footer: Created by / Last edited by, and "Seen by" avatars. */
export function RecordRailFooter({ lines, seenBy, className, children }: RecordRailFooterProps) {
  return (
    <div data-record-rail-footer="" className={cn("space-y-3 rounded-xl border border-border bg-card p-4", className)}>
      <div className="space-y-1">
        {children ?? lines.map((l, i) => l.who ? (
          <div key={i} className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <span>{l.label}</span>
            <span className="font-medium text-foreground">{l.who}</span>
            {l.when != null && <span title={l.whenTitle}>· {l.when}</span>}
          </div>
        ) : null)}
      </div>
      {seenBy && seenBy.people.length > 0 && (
        <div className="flex items-center gap-2 border-t border-border pt-2.5">
          <span className="text-[11px] text-muted-foreground">{seenBy.label}</span>
          <div className="flex -space-x-1.5 rtl:space-x-reverse">
            {seenBy.people.map((p) => (
              <span key={p.name} title={p.title ?? p.name}
                className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-primary/10 text-[10px] font-semibold text-primary ring-1 ring-background">
                {seenInitials(p.name)}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

/* ── Modules ──────────────────────────────────────────────────────────────────────────────────────────────────────── */

export interface RecordRailAssignmentProps {
  /** The assignee UI: the package's AssigneeGroup (`variant="list" withDetails`), or FrappeAssignTo on Frappe data. */
  children: React.ReactNode;
  /** A detail row under the assignees (e.g. Team · Reservations). 0.8.0-dev.9 (AS-06): with `onChange` and `options`
   *  the row also offers "Change team" (a menu of the options, the current one checked; `changeLabel` names it). Without
   *  `onChange` the row is the static one, unchanged. */
  team?: { label: string; value: string; onChange?: (value: string) => void; options?: { value: string; label: string }[]; changeLabel?: Localized };
  /** "Auto-assign" (e.g. when the record's type has an assignment profile). */
  autoAssign?: { label: string; onClick: () => void };
  /** Anything after (e.g. the open assignments' ToDo details). */
  footer?: React.ReactNode;
  /** Glyphs of the team row and the auto-assign link (defaults User / Sparkles). */
  icons?: { team?: IconType; autoAssign?: IconType };
  className?: string;
}

/** Assignment module body (put it in a `single` RecordRailSection): assignees, the team row, auto-assign, details. */
export function RecordRailAssignment({ children, team, autoAssign, footer, icons, className }: RecordRailAssignmentProps) {
  const TeamIcon = icons?.team ?? User, AutoIcon = icons?.autoAssign ?? Sparkles;
  const { t, language } = useLocale();
  return (
    <div data-record-rail-assignment="" className={cn("space-y-2.5 text-xs", className)}>
      {children}
      {team && (
        <div className="flex items-center gap-2 pt-2 border-t border-border/40">
          <TeamIcon className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
          <span className="text-muted-foreground flex-1">{team.label}</span>
          <span className="text-foreground font-medium truncate max-w-[55%] text-end">{team.value}</span>
          {team.onChange && team.options?.length ? <TeamChange value={team.value} options={team.options} onChange={team.onChange} label={team.changeLabel != null ? loc(team.changeLabel, language) : t("rrChangeTeam")} /> : null}
        </div>
      )}
      {autoAssign && (
        <button type="button" onClick={autoAssign.onClick} className="inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline">
          <AutoIcon className="h-3 w-3" />{autoAssign.label}
        </button>
      )}
      {footer}
    </div>
  );
}

/** AS-06: the team row's "Change team" control — a small button opening the options as a radio menu. */
function TeamChange({ value, options, onChange, label }: { value: string; options: { value: string; label: string }[]; onChange: (value: string) => void; label: string }) {
  const current = options.find((o) => o.value === value) ?? options.find((o) => o.label === value);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" variant="ghost" size="icon-sm" className="h-6 w-6 shrink-0 text-muted-foreground hover:text-foreground"
          aria-label={label} title={label} data-record-rail-team-change="">
          <Pencil className="size-4" aria-hidden />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-[11rem]">
        <DropdownMenuLabel className="text-xs">{label}</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={current?.value ?? ""} onValueChange={(v) => { if (v !== current?.value) onChange(v); }}>
          {options.map((o) => <DropdownMenuRadioItem key={o.value} value={o.value} data-team={o.value}>{o.label}</DropdownMenuRadioItem>)}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export interface RecordRailLinkedRecordProps extends Omit<RecordRailSectionProps, "spec" | "children"> {
  /** The linked record, or nothing (→ `emptyLabel`). */
  record?: Omit<RecordRailRowProps, "icon"> & { icon?: IconType };
  emptyLabel: string;
  /** Pencil "Change" (e.g. toggles the host's picker). */
  onChange?: () => void;
  /** × "Clear" (only while a record is linked). */
  onClear?: () => void;
  /** The host's picker (e.g. a LinkInput-based record picker), shown under the row while changing. */
  picker?: React.ReactNode;
}

/** A single linked record (e.g. the Organization of a deal): one row, Change / Clear in the header, a picker slot. */
export function RecordRailLinkedRecord({ record, emptyLabel, onChange, onClear, picker, icon, ...section }: RecordRailLinkedRecordProps) {
  return (
    <RecordRailSection {...section} icon={icon} spec={{ kind: "single", onChange, onClear: record ? onClear : undefined }}>
      {record ? <RecordRailRow {...record} icon={record.icon ?? icon} /> : <p className="text-xs text-muted-foreground">{emptyLabel}</p>}
      {picker}
    </RecordRailSection>
  );
}

export interface RecordRailTask {
  id: string;
  title: string;
  titleAr?: string;
  /** e.g. "Assignee: Layla". */
  subline?: React.ReactNode;
  /** The task's state, as an outline badge. */
  status?: string;
  /** "Open in My Work" link under the row (omit when the user may not open it). */
  onOpen?: () => void;
}

export interface RecordRailTasksProps extends Omit<RecordRailSectionProps, "spec" | "children" | "icon"> {
  icon?: IconType;
  tasks: RecordRailTask[];
  emptyLabel: string;
  openLabel: string;
  /** Rows shown (default 5). */
  max?: number;
  /** Optional "+" (omit it when tasks are created elsewhere). */
  onAdd?: () => void;
  /** Icon-square classes of each row (default: primary tint). */
  iconTint?: string;
  /** Glyph of the "Open in …" link (default ExternalLink). */
  openIcon?: IconType;
  isAr?: boolean;
}

/** Tasks module: the record's linked tasks (count in the title), each with its state and an "Open in …" link. */
export function RecordRailTasks({ title, tasks, emptyLabel, openLabel, max = 5, onAdd, iconTint = "bg-primary/10 text-primary", openIcon: OpenIcon = ExternalLink, isAr, icon = CheckSquare, ...section }: RecordRailTasksProps) {
  return (
    <RecordRailSection {...section} icon={icon} title={`${title}${tasks.length ? ` (${tasks.length})` : ""}`} spec={{ kind: "content", onAdd }}>
      {tasks.length === 0 && <p className="text-xs text-muted-foreground">{emptyLabel}</p>}
      {tasks.slice(0, max).map((w) => (
        <div key={w.id} className="space-y-1" data-record-rail-task={w.id}>
          <RecordRailRow isAr={isAr} icon={icon} iconTint={iconTint} name={w.title} nameAr={w.titleAr} subline={w.subline}
            chips={w.status ? <Badge variant="outline" className="text-[10px] h-5 px-1.5 text-muted-foreground">{w.status}</Badge> : undefined} />
          {w.onOpen && (
            <button type="button" onClick={w.onOpen} className="ms-1 inline-flex items-center gap-1 text-[11px] font-medium text-primary hover:underline">
              <OpenIcon className="h-3 w-3" />{openLabel}
            </button>
          )}
        </div>
      ))}
    </RecordRailSection>
  );
}

export interface RecordRailArticle {
  id: string;
  title: string;
  /** Second line, e.g. "FAQ · from Senaiy-Pedia". */
  meta?: React.ReactNode;
}

export interface RecordRailArticlesProps {
  articles: RecordRailArticle[];
  onOpen: (id: string) => void;
  title?: string;
  /** Glyphs: header (BookOpen), row (FileText), row end (ChevronRight — mirrored in RTL). */
  icons?: { header?: IconType; row?: IconType; chevron?: IconType };
  className?: string;
}

/** Articles module: the knowledge articles attached to the record's app / module / type. Nothing when there are none. */
export function RecordRailArticles({ articles, onOpen, title, icons, className }: RecordRailArticlesProps) {
  const { t } = useLocale();
  const HeaderIcon = icons?.header ?? BookOpen, RowIcon = icons?.row ?? FileText, Chevron = icons?.chevron ?? ChevronRight;
  if (articles.length === 0) return null;
  return (
    <div data-record-rail-articles="" className={cn("rounded-xl border border-border bg-card overflow-hidden", className)}>
      <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-border">
        <div className="flex items-center gap-2">
          <HeaderIcon className="h-4 w-4 text-primary" />
          <h3 className="text-sm font-semibold">{title ?? t("rrArticles")}</h3>
        </div>
        <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-muted px-1.5 text-[11px] font-medium text-muted-foreground">
          {articles.length}
        </span>
      </div>
      <div className="divide-y divide-border/60">
        {articles.map((a) => (
          <button key={a.id} type="button" onClick={() => onOpen(a.id)}
            className="w-full flex items-center gap-3 p-3 text-start transition-colors hover:bg-muted/50 cursor-pointer">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <RowIcon className="h-4 w-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium truncate">{a.title}</span>
              {a.meta != null && <span className="block text-[11px] text-muted-foreground truncate">{a.meta}</span>}
            </span>
            <Chevron className="h-4 w-4 shrink-0 text-muted-foreground rtl:rotate-180" />
          </button>
        ))}
      </div>
    </div>
  );
}

export interface RecordRailArticleReaderProps {
  open: boolean;
  onClose: () => void;
  /** Small line above the title, e.g. "FAQ · from Senaiy-Pedia". */
  kicker?: React.ReactNode;
  title?: React.ReactNode;
  /** The article body (the host renders / sanitises its own content). */
  children?: React.ReactNode;
  /** "Open in …" escape link at the bottom. */
  link?: { href: string; label: string; icon?: React.ReactNode };
  /** The package Sheet's side, which is logical: "right" = the end edge (right in LTR, left in RTL; the default),
   *  "left" = the start edge. `isRTL ? "left" : "right"` gives the right edge in both languages. */
  side?: "left" | "right";
  /** Glyphs: kicker (FileText), link end (ArrowUpRight — turned in RTL). */
  icons?: { kicker?: IconType; link?: IconType };
}

/** The read-only slide-in article reader (single close: the sheet's own). */
export function RecordRailArticleReader({ open, onClose, kicker, title, children, link, side, icons }: RecordRailArticleReaderProps) {
  const KickerIcon = icons?.kicker ?? FileText, LinkIcon = icons?.link ?? ArrowUpRight;
  return (
    <Sheet open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <SheetContent side={side ?? "right"} className="w-full sm:max-w-xl p-0 overflow-y-auto">
        {open && (
          <article className="p-6" data-record-rail-article="">
            <div className="mb-4 pe-8">
              {kicker != null && (
                <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground mb-1">
                  <KickerIcon className="h-3.5 w-3.5" />
                  {kicker}
                </div>
              )}
              <h2 className="text-xl font-bold text-primary leading-snug">{title}</h2>
            </div>
            {children}
            {link && (
              <div className="mt-6 pt-4 border-t border-border">
                <a href={link.href} className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline">
                  {link.icon}
                  {link.label}
                  <LinkIcon className="h-3.5 w-3.5 rtl:rotate-90" />
                </a>
              </div>
            )}
          </article>
        )}
      </SheetContent>
    </Sheet>
  );
}

/* ── The rail ─────────────────────────────────────────────────────────────────────────────────────────────────────── */

export interface RecordRailSectionDef {
  id: string;
  /** The section's name in "Customize sections". */
  label: React.ReactNode;
  /** The section (usually a RecordRailSection or a module); may return null when it does not apply right now. */
  render: () => React.ReactNode;
  /** Always shown, first, and not listed in Customize (e.g. the Lifecycle). */
  pinned?: boolean;
}

export interface RecordRailProps {
  /** The sections, in order. */
  sections: RecordRailSectionDef[];
  /** Visible (non-pinned) section ids — controlled. */
  visible?: ReadonlySet<string>;
  onVisibleChange?: (visible: Set<string>) => void;
  /** Uncontrolled initial visible ids (default: every section). */
  defaultVisible?: Iterable<string>;
  /** Opt-in persistence of the hidden ids in localStorage (`sf-record-rail:<key>`) (e.g. one key per page view).
   *  0.12.0: the stored list keeps ids of sections not rendered right now (a card that appears later, or only on some
   *  records, keeps its choice), a section never chosen is visible, and a new key is read again. */
  storageKey?: string;
  /** 0.12.0: the HIDDEN (non-pinned) section ids — controlled (e.g. `useRecordRailHidden`). Ids of sections not rendered
   *  are kept as they are; a section not in the set is visible. Ignored when `visible` is given. */
  hidden?: ReadonlySet<string>;
  /** 0.12.0: with `hidden`, a Customize toggle (the whole new hidden set, unknown ids included). */
  onHiddenChange?: (hidden: Set<string>) => void;
  /** Show "Customize sections" (default true). */
  customize?: boolean;
  customizeLabels?: RecordRailCustomizeProps["labels"];
  customizeIcon?: IconType;
  /** After the sections (e.g. a RecordRailFooter). */
  footer?: React.ReactNode;
  /** After the footer, outside Customize (e.g. RecordRailArticles). */
  after?: React.ReactNode;
  /** 0.12.0: between Customize and the sections (e.g. a load error line). */
  before?: React.ReactNode;
  /** 0.12.0: the rail's accessible name (`aria-label` of its `aside`). */
  ariaLabel?: string;
  className?: string;
  /** 0.12.0-record.5: the sections' order chosen by the viewer (non-pinned ids; unknown ids ignored, sections not listed keep
   *  their place after their predecessor) — controlled (e.g. `useRecordRailOrder`). */
  order?: readonly string[];
  /** 0.12.0-record.5: with `order`, a reorder from Customize (the whole new order). With `storageKey` and neither `order`
   *  nor `hidden`, the rail keeps the order itself (`<storage name>:order`). */
  onOrderChange?: (order: string[]) => void;
  /** 0.12.0-record.5: the cards' look ("crm" default; "sayr": the 0.11 Sayr cards). */
  look?: RecordRailLook;
}

const storageName = (key: string) => `sf-record-rail:${key}`;
/** 0.12.0: the localStorage key RecordRail's `storageKey` uses (`sf-record-rail:<key>`). */
export const recordRailStorageName = storageName;

function readHiddenList(name: string | undefined): string[] | null {
  if (!name || typeof window === "undefined") return null;
  try { const v = JSON.parse(window.localStorage.getItem(name) ?? "null"); return Array.isArray(v) ? v.filter((x) => typeof x === "string") : null; } catch { return null; }
}
function writeHiddenList(name: string | undefined, hidden: ReadonlySet<string>) {
  if (!name || typeof window === "undefined") return;
  try { window.localStorage.setItem(name, JSON.stringify([...hidden])); } catch { /* storage unavailable: this visit only */ }
}

export interface RecordRailHiddenState {
  /** The hidden section ids (unknown ids included). */
  hidden: ReadonlySet<string>;
  /** Hide a shown section / show a hidden one; saved at once. */
  toggle: (id: string) => void;
  /** Replace the whole set; saved at once. */
  setHidden: (hidden: Iterable<string>) => void;
}

/**
 * 0.12.0: a record rail's hidden sections, kept in localStorage under `storageName` (the FULL key, e.g.
 * `recordRailStorageName("Deal")` or Sayr's `sf-record-rail:<doctype>`) as a JSON array of ids — the format RecordRail and
 * SayrRecordPage have always written. Ids of sections not rendered right now are kept; a section never hidden is visible
 * (a late section shows); a new `storageName` is read again. Without `storageName` the choice lasts for the mount only.
 * `initialHidden`: the hidden ids when nothing is stored.
 */
export function useRecordRailHidden(storageName?: string, initialHidden?: () => Iterable<string>): RecordRailHiddenState {
  const read = (name: string | undefined) => new Set(readHiddenList(name) ?? (initialHidden ? [...initialHidden()] : []));
  const [state, setState] = React.useState<{ name?: string; hidden: Set<string> }>(() => ({ name: storageName, hidden: read(storageName) }));
  let current = state;
  if (state.name !== storageName) {
    current = { name: storageName, hidden: read(storageName) };
    setState(current);
  }
  const toggle = React.useCallback((id: string) => setState((prev) => {
    const next = new Set(prev.hidden);
    if (next.has(id)) next.delete(id); else next.add(id);
    writeHiddenList(prev.name, next);
    return { name: prev.name, hidden: next };
  }), []);
  const setHidden = React.useCallback((ids: Iterable<string>) => setState((prev) => {
    const next = new Set(ids);
    writeHiddenList(prev.name, next);
    return { name: prev.name, hidden: next };
  }), []);
  return { hidden: current.hidden, toggle, setHidden };
}

/** 0.12.0-record.5: where a rail's section ORDER is kept: next to its hidden list (`<storage name>:order`), so the hidden
 *  list keeps its format (a JSON array of hidden ids) and a rail saved before record.5 reads as it did. */
export const recordRailOrderStorageName = (storageName: string) => `${storageName}:order`;

/** 0.12.0-record.5: put `ids` (the provider's order) in the viewer's `saved` order. Ids not saved keep their place after
 *  their predecessor in the provider's order (a new section appears where the provider puts it); saved ids not present now
 *  are ignored (and kept in storage by `useRecordRailOrder`). */
export function applyRecordRailOrder(ids: readonly string[], saved: readonly string[] | undefined): string[] {
  if (!saved?.length) return [...ids];
  const present = new Set(ids);
  const out: string[] = [];
  for (const id of saved) if (present.has(id) && !out.includes(id)) out.push(id);
  ids.forEach((id, i) => {
    if (out.includes(id)) return;
    let at = 0;
    for (let j = i - 1; j >= 0; j--) { const k = out.indexOf(ids[j]!); if (k >= 0) { at = k + 1; break; } }
    out.splice(at, 0, id);
  });
  return out;
}

export interface RecordRailOrderState {
  /** The saved order (ids, unknown ones included); empty: the provider's order. */
  order: readonly string[];
  /** Save a new order of the shown ids (ids saved before and not in it are kept after them). */
  setOrder: (ids: Iterable<string>) => void;
  /** Back to the provider's order. */
  reset: () => void;
}

/** 0.12.0-record.5: a rail's section order, kept in localStorage under `recordRailOrderStorageName(storageName)` as a JSON
 *  array of ids. Without `storageName` the order lasts for the mount only. */
export function useRecordRailOrder(storageName?: string): RecordRailOrderState {
  const key = storageName ? recordRailOrderStorageName(storageName) : undefined;
  const [state, setState] = React.useState<{ key?: string; order: string[] }>(() => ({ key, order: readHiddenList(key) ?? [] }));
  let current = state;
  if (state.key !== key) { current = { key, order: readHiddenList(key) ?? [] }; setState(current); }
  const setOrder = React.useCallback((ids: Iterable<string>) => setState((prev) => {
    const first = [...ids];
    const next = [...first, ...prev.order.filter((id) => !first.includes(id))];
    writeHiddenList(prev.key, new Set(next));
    return { key: prev.key, order: next };
  }), []);
  const reset = React.useCallback(() => setState((prev) => {
    if (prev.key && typeof window !== "undefined") { try { window.localStorage.removeItem(prev.key); } catch { /* storage unavailable */ } }
    return { key: prev.key, order: [] };
  }), []);
  return { order: current.order, setOrder, reset };
}

/** 0.12.0-record.5: ONE controller for a rail's customization — which sections show and in which order, saved per
 *  storage name — shared by the rail, its Customize popover and a page's ⋯ "Customize sections" dialog. */
export interface RecordRailPreferences extends RecordRailHiddenState {
  order: readonly string[];
  setOrder: (ids: Iterable<string>) => void;
  resetOrder: () => void;
}
export function useRecordRailPreferences(storageName?: string): RecordRailPreferences {
  const hidden = useRecordRailHidden(storageName);
  const order = useRecordRailOrder(storageName);
  return { ...hidden, order: order.order, setOrder: order.setOrder, resetOrder: order.reset };
}

/** The whole rail: Customize, pinned sections, the visible sections in order, the footer, then `after`. Renders an `aside`. */
export function RecordRail({ sections, visible, onVisibleChange, defaultVisible, storageKey, hidden: hiddenProp, onHiddenChange, customize = true, customizeLabels, customizeIcon, footer, after, before, ariaLabel, className, order: orderProp, onOrderChange, look = "crm" }: RecordRailProps) {
  // 0.12.0-record.5: the viewer's order (controlled, or kept with the hidden list under `storageKey`)
  const ownOrder = useRecordRailOrder(visible || hiddenProp || orderProp || !storageKey ? undefined : storageName(storageKey));
  const ownsOrder = !orderProp && !visible && !hiddenProp && !!storageKey;
  const savedOrder = orderProp ?? (ownsOrder ? ownOrder.order : undefined);
  const reorder = onOrderChange ?? (ownsOrder ? ownOrder.setOrder : undefined);
  const unordered = sections.filter((s) => !s.pinned);
  const rank = applyRecordRailOrder(unordered.map((s) => s.id), savedOrder);
  const toggleable = rank.map((id) => unordered.find((s) => s.id === id)!);
  // 0.12.0: one hidden-set (not a visible-set computed once at mount): unknown ids kept, late sections visible,
  // a new storageKey read again. Not used while the host controls `visible` or `hidden`.
  const own = useRecordRailHidden(visible || hiddenProp || !storageKey ? undefined : storageName(storageKey),
    () => (defaultVisible ? ((shown) => toggleable.map((s) => s.id).filter((id) => !shown.has(id)))(new Set(defaultVisible)) : []));
  const hiddenSet = hiddenProp ?? own.hidden;
  const shown: ReadonlySet<string> = visible ?? new Set(toggleable.map((s) => s.id).filter((id) => !hiddenSet.has(id)));
  const toggle = (id: string) => {
    const next = new Set(shown);
    if (next.has(id)) next.delete(id); else next.add(id);
    if (visible) {
      if (storageKey) writeHiddenList(storageName(storageKey), new Set(toggleable.map((s) => s.id).filter((x) => !next.has(x))));
    } else if (hiddenProp) {
      const nextHidden = new Set(hiddenProp);
      if (nextHidden.has(id)) nextHidden.delete(id); else nextHidden.add(id);
      onHiddenChange?.(nextHidden);
    } else {
      own.toggle(id);
      if (onHiddenChange) { const nextHidden = new Set(own.hidden); if (nextHidden.has(id)) nextHidden.delete(id); else nextHidden.add(id); onHiddenChange(nextHidden); }
    }
    onVisibleChange?.(next);
  };
  return (
    <RecordRailLookContext.Provider value={look}>
    <aside data-record-rail="" data-rail-look={look === "crm" ? undefined : look} className={className} aria-label={ariaLabel}>
      {customize && toggleable.length > 0 && (
        <RecordRailCustomize options={toggleable.map((s) => ({ id: s.id, label: s.label }))} visible={shown} onToggle={toggle} labels={customizeLabels} icon={customizeIcon}
          onReorder={reorder} className={look === "sayr" ? "mb-0" : undefined} />
      )}
      {before}
      {sections.filter((s) => s.pinned).map((s) => <React.Fragment key={s.id}>{s.render()}</React.Fragment>)}
      {toggleable.filter((s) => shown.has(s.id)).map((s) => <React.Fragment key={s.id}>{s.render()}</React.Fragment>)}
      {footer}
      {after}
    </aside>
    </RecordRailLookContext.Provider>
  );
}

/* ── Section composition (0.12.0) ─────────────────────────────────────────────────────────────────────────────────── */

/** How a record page's rail sections are chosen from a provider's list (Frappe, Sayr or the app's own). */
export interface RecordSectionsOptions {
  /** Only these ids (in the provider's order unless `order` says otherwise). */
  include?: readonly string[];
  /** Leave these ids out. */
  exclude?: readonly string[];
  /** These ids first, in this order; the rest after, in the provider's order. */
  order?: readonly string[];
  /** A section given here replaces the provider's section of the same id, in its place. */
  replace?: Readonly<Record<string, RecordRailSectionDef | ((base: RecordRailSectionDef) => RecordRailSectionDef)>>;
  /** The app's own sections: after the provider's (or at `after: <id>`), hidden and shown like the others. An id of a
   *  provider's section replaces it in its place. */
  extra?: ReadonlyArray<RecordRailSectionDef & { after?: string | readonly string[] }>;
}

/** 0.12.0 (Frappe-free): apply `RecordSectionsOptions` to a provider's sections. Pinned sections stay first. */
export function composeRecordSections(base: readonly RecordRailSectionDef[], opts: RecordSectionsOptions = {}): RecordRailSectionDef[] {
  const extra = opts.extra ?? [];
  const extraById = new Map(extra.map((e) => [e.id, e]));
  let list: RecordRailSectionDef[] = base.map((s) => {
    const r = opts.replace?.[s.id];
    const replaced = r ? (typeof r === "function" ? r(s) : r) : s;
    const e = extraById.get(s.id);
    if (!e) return replaced;
    const { after: _after, ...own } = e;
    return own;
  });
  const placed = new Map<string, number>(); // sections already put after an anchor: the next goes after them (given order)
  for (const e of extra) {
    if (base.some((s) => s.id === e.id)) continue;
    const { after: afters, ...own } = e;
    // 0.12.0-record.5: `after` may list anchors — the first one present is used (e.g. after Playbook, else after SLA …)
    const anchors = afters == null ? [] : typeof afters === "string" ? [afters] : afters;
    const after = anchors.find((a) => list.some((s) => s.id === a));
    const at = after ? list.findIndex((s) => s.id === after) : -1;
    if (at >= 0) {
      const n = placed.get(after!) ?? 0;
      list.splice(at + 1 + n, 0, own);
      placed.set(after!, n + 1);
    } else list.push(own);
  }
  if (opts.include) { const keep = new Set(opts.include); list = list.filter((s) => keep.has(s.id)); }
  if (opts.exclude) { const drop = new Set(opts.exclude); list = list.filter((s) => !drop.has(s.id)); }
  if (opts.order?.length) {
    const rank = new Map(opts.order.map((id, i) => [id, i]));
    list = list.map((s, i) => ({ s, i })).sort((a, b) => (rank.get(a.s.id) ?? opts.order!.length + a.i) - (rank.get(b.s.id) ?? opts.order!.length + b.i)).map((x) => x.s);
  }
  return [...list.filter((s) => s.pinned), ...list.filter((s) => !s.pinned)];
}
