import * as React from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ArrowRight, ChevronDown, PanelLeftOpen, PanelRightOpen } from "lucide-react";
import { cn } from "../lib/cn";
import { hasVisibleActions, visibleActions } from "../lib/actions";
import { useLocale } from "../theme/ThemeProvider";
import { Button } from "../primitives/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../primitives/dropdown-menu";
import { Tabs, TabsList, TabsTrigger } from "../primitives/tabs";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "../primitives/sheet";
import { useIsPhone } from "../theme/breakpoints";
import { useShellOwnBack } from "../primitives/shell-back";
import { BackButton } from "../primitives/header-actions";
import { RecordRail, RecordRailCustomizeDialog, applyRecordRailOrder, useRecordRailPreferences, type RecordRailLook, type RecordRailPreferences, type RecordRailSectionDef } from "./RecordRail";

/**
 * RecordPage — a record's details page as a layout: the toolbar (Back on the start side; Save, Actions and ⋯ on the
 * end side), then the 3 + 1 grid — the main column (the header card, then the tabs) and the right rail (`aside`, e.g. a
 * `RecordRail`). Its reference is the CRM record page (Deal / Lead / Contact / Organization / Ticket details), markup 1:1.
 *
 * Surfaces (`surface`): "glass" (default) sets `sf-record-page`, the record page's glass look (styles/src/sf-record-page.css,
 * shipped in glass.css — airy glass cards with 20px corners, in both themes, as the reference draws them); "plain" omits
 * it, so each component keeps its own surface. Presentational: routing, permissions and the save model are the host's
 * (`actions` takes them).
 */

type IconType = React.ComponentType<{ className?: string }>;

/** The record page's surfaces: "glass" (the default look) or "plain" (the components' own surfaces). */
export type RecordPageSurface = "glass" | "plain";

export interface RecordPageProps {
  /** "Back to <list>": the toolbar's start. */
  back?: { label: React.ReactNode; onClick: () => void; icon?: IconType };
  /** Above the toolbar (e.g. a "sample data" banner). */
  banner?: React.ReactNode;
  /** The toolbar's end: e.g. the page Save button, an Actions menu, the ⋯ menu. */
  actions?: React.ReactNode;
  /** The main column's first block (e.g. a `RecordHeaderCard variant="page"`). */
  header?: React.ReactNode;
  /** Rendered between the toolbar and the grid (dialogs, bridges — nothing visual). */
  between?: React.ReactNode;
  /** The right rail (e.g. `<RecordRail className="lg:col-span-1 lg:sticky lg:top-4 lg:self-start space-y-4" …/>`). */
  aside?: React.ReactNode;
  /** The main column after the header (e.g. the tabs). */
  children?: React.ReactNode;
  className?: string;
  /** "glass" (default): the record page's glass look (`sf-record-page`; needs glass.css). "plain": no record page
   *  surface styling — each component keeps its own surface classes. */
  surface?: RecordPageSurface;
  /** 0.11.0-rc.4 (R3): where `aside` goes below 768 px. "sheet" (default): behind a "Details" button in the toolbar, in a
   *  bottom sheet (the rail no longer sits under the whole form). "stack": under the main column (rc.3). */
  phoneAside?: "sheet" | "stack";
  /** The Details button's label and the sheet's title (default "Details" / "التفاصيل"). */
  asideLabel?: string;
  /** 0.12.0: the record's page tabs (About · History · …) as a full-width `RecordTabs` bar between the header and
   *  `children` (the panels stay the host's: render the open one in `children`). */
  tabs?: RecordTabsProps;
  /** 0.12.0: the phone Details sheet, controlled (default: kept by the page). */
  asideOpen?: boolean;
  onAsideOpenChange?: (open: boolean) => void;
  /** 0.12.0: attributes for the page's root element (e.g. `{ "data-my-page": "" }`); `className` stays the prop above. */
  rootProps?: React.HTMLAttributes<HTMLDivElement> & Record<`data-${string}`, string | number | boolean | undefined>;
  /** 0.12.0-record.5: the page's own padding — the ONE place a record page (and its loading / error / 403 / empty states,
   *  drawn inside it) is padded: 12 px on phones, 16 px, 24 px from 768 px; centred, at most 1600 px wide. Default true;
   *  `false`: flush (a host that pads its content itself). */
  padding?: boolean;
  /** 0.12.0-record.5: the canonical rail, drawn by the page — `RecordRail` over these sections, with ONE customization
   *  controller (which sections show, their order; saved per `storageKey`) shared by the rail and the ⋯ "Customize
   *  sections" dialog the page draws (`customizeOpen`). Instead of `aside` (which stays for a rail of the host's own). */
  rail?: RecordPageRail;
  /** 0.12.0-record.5: a page-level state that REPLACES the record (403, not found, a failed load): only Back, the header
   *  (if any) and this state are drawn — no rail / aside / Details, no tabs, no toolbar actions, nothing between.
   *  Every binding (generic, Frappe, Sayr) passes its refusal here, so "only the state" is the frame's rule. */
  state?: React.ReactNode;
  /** 0.12.0-record.5: the "Customize sections" dialog (controlled; e.g. opened from the record's ⋯ menu). */
  customizeOpen?: boolean;
  onCustomizeOpenChange?: (open: boolean) => void;
}

/** 0.12.0-record.5: the record page's rail, drawn by `RecordPage` (see `RecordPageProps.rail`). */
export interface RecordPageRail {
  sections: RecordRailSectionDef[];
  footer?: React.ReactNode;
  /** Between the Customize button and the sections (e.g. a load error line). */
  before?: React.ReactNode;
  after?: React.ReactNode;
  /** The FULL localStorage name of the hidden list (e.g. `recordRailStorageName("Deal")`); the order is kept beside it. */
  storageKey?: string;
  /** The customization state, when the host keeps it (default: kept by the page under `storageKey`). */
  preferences?: RecordRailPreferences;
  /** Offer "Customize sections" (default true): as the page's dialog (`customizeOpen`); with `customizeButton` also the
   *  standalone button above the cards. */
  customize?: boolean;
  customizeButton?: boolean;
  /** The dialog's / button's words (default the rail's). */
  customizeLabels?: { trigger?: string; heading?: string };
  ariaLabel?: string;
  className?: string;
  /** @deprecated 0.12.0 final — accepted and ignored: the rail has one look (the canonical cards). */
  look?: RecordRailLook;
}

/** 0.12.0-record.5: the Customize options of a rail (its non-pinned sections, in the viewer's order). */
export function recordRailCustomizeOptions(sections: readonly RecordRailSectionDef[], order: readonly string[] | undefined) {
  const own = sections.filter((s) => !s.pinned);
  return applyRecordRailOrder(own.map((s) => s.id), order).map((id) => ({ id, label: own.find((s) => s.id === id)!.label }));
}

/** 0.12.0-record.5 (7.6): the record page's padding — the gutter tokens (`--sf-page-px` / `--sf-page-py`, styles) are the
 *  one source: 12 px on phones, 24 px from 768 px (the fallbacks are the same values); centred, at most 1600 px wide. A
 *  shell that pads its pages itself (AppShell `pagePadding`) overrides it there; `padding={false}` turns it off here. */
export const RECORD_PAGE_PADDING = "px-[var(--sf-page-px,0.75rem)] py-[var(--sf-page-py,0.75rem)] md:px-[var(--sf-page-px,1.5rem)] md:py-[var(--sf-page-py,1.5rem)] max-w-[1600px] mx-auto";

/** @internal the rail a `RecordPage` draws from its `rail` prop, and its Customize dialog. */
function usePageRail(rail: RecordPageRail | undefined, open: boolean, setOpen: (open: boolean) => void) {
  const own = useRecordRailPreferences(rail?.preferences ? undefined : rail?.storageKey);
  if (!rail) return { node: null as React.ReactNode, dialog: null as React.ReactNode };
  const prefs = rail.preferences ?? own;
  const customize = rail.customize !== false;
  const options = recordRailCustomizeOptions(rail.sections, prefs.order);
  const node = rail.sections.length ? (
    <RecordRail sections={rail.sections} hidden={prefs.hidden} onHiddenChange={prefs.setHidden} order={prefs.order} onOrderChange={prefs.setOrder}
      customize={customize && !!rail.customizeButton} customizeLabels={rail.customizeLabels} footer={rail.footer} before={rail.before} after={rail.after}
      ariaLabel={rail.ariaLabel} className={rail.className ?? "space-y-4 lg:sticky lg:top-4 lg:col-span-1 lg:self-start"} />
  ) : null;
  const dialog = customize && options.length ? (
    <RecordRailCustomizeDialog open={open} onOpenChange={setOpen} options={options}
      visible={new Set(options.map((o) => o.id).filter((id) => !prefs.hidden.has(id)))} onToggle={prefs.toggle}
      onReorder={prefs.setOrder} labels={rail.customizeLabels} />
  ) : null;
  return { node, dialog };
}

/** 0.11.0-rc.4 (R3): the phone "Details" button that opens a record's rail in a bottom sheet. */
export function RecordAsideButton({ onClick, label, className, iconOnly = true }: { onClick: () => void; label?: string; className?: string; iconOnly?: boolean }) {
  const { t, isRTL } = useLocale();
  const name = label ?? t("rlDetails");
  // 0.12.0-record.4: the details-panel glyph (the rail is the page's end-side panel), mirrored in RTL
  const Icon = isRTL ? PanelLeftOpen : PanelRightOpen;
  return (
    <Button type="button" variant="outline" size={iconOnly ? "icon-sm" : "sm"} className={cn("shrink-0 gap-1.5", className)} onClick={onClick}
      aria-label={iconOnly ? name : undefined} title={iconOnly ? name : undefined} data-record-aside-open="">
      <Icon className="size-4" aria-hidden />{iconOnly ? null : name}
    </Button>
  );
}

/** 0.11.0-rc.4 (R3): a record's rail (lifecycle, SLA, playbook, attachments, …) in a bottom sheet on phones. */
export function RecordAsideSheet({ open, onOpenChange, title, children }: { open: boolean; onOpenChange: (open: boolean) => void; title?: string; children: React.ReactNode }) {
  const { t } = useLocale();
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="bottom" className="space-y-4 px-4" data-record-aside-sheet="">
        <SheetTitle className="text-base">{title ?? t("rlDetails")}</SheetTitle>
        <SheetDescription className="sr-only">{title ?? t("rlDetails")}</SheetDescription>
        {children}
      </SheetContent>
    </Sheet>
  );
}

/**
 * @internal 0.12.0: keeps a record's rail ONE mounted tree whether it sits in the page's grid or in the phone Details sheet
 * (or nowhere, while the sheet is closed): the rail renders through a portal into a host element that is moved between
 * the two places. A phone rotating past 768 px, or the sheet opening and closing, never remounts the rail (its state,
 * its requests). `inSheet` false → the host is in the grid slot; true → in the sheet slot while the sheet shows, else
 * detached. Without a DOM (server rendering) the content renders in place.
 */
export function useRecordAsideHost(content: React.ReactNode, inSheet: boolean) {
  const [host] = React.useState<HTMLDivElement | null>(() => {
    if (typeof document === "undefined") return null;
    const el = document.createElement("div");
    el.style.display = "contents";
    el.setAttribute("data-record-aside-host", "");
    return el;
  });
  const [gridSlot, setGridSlot] = React.useState<HTMLDivElement | null>(null);
  const [sheetSlot, setSheetSlot] = React.useState<HTMLDivElement | null>(null);
  const useIsoLayoutEffect = typeof window === "undefined" ? React.useEffect : React.useLayoutEffect;
  useIsoLayoutEffect(() => {
    if (!host) return;
    const target = inSheet ? sheetSlot : gridSlot;
    if (target) { if (host.parentNode !== target) target.appendChild(host); }
    else if (host.parentNode) host.parentNode.removeChild(host);
  }, [host, inSheet, gridSlot, sheetSlot]);
  React.useEffect(() => () => { host?.parentNode?.removeChild(host); }, [host]);
  return {
    /** Render once, anywhere in the component's tree (nothing visual). */
    portal: host && content != null ? createPortal(content, host) : null,
    /** In the grid, where the rail goes on wide screens. */
    gridSlot: host ? <div ref={setGridSlot} style={{ display: "contents" }} data-record-aside-slot="" /> : (inSheet ? null : content),
    /** Inside the sheet's content. */
    sheetSlot: host ? <div ref={setSheetSlot} className="space-y-4" data-record-aside-slot="sheet" /> : content,
  };
}

export function RecordPage({ back, banner, actions, header, between, aside: asideProp, children, className, surface = "glass", phoneAside = "sheet", asideLabel, tabs, asideOpen: asideOpenProp, onAsideOpenChange, rootProps, padding = true, rail: railProp, customizeOpen: customizeOpenProp, onCustomizeOpenChange, state }: RecordPageProps) {
  const blocked = state != null && state !== false;
  const rail = blocked ? undefined : railProp;
  const phone = useIsPhone();
  const [ownCustomizeOpen, setOwnCustomizeOpen] = React.useState(false);
  const customizeOpen = customizeOpenProp ?? ownCustomizeOpen;
  const setCustomizeOpen = (open: boolean) => { setOwnCustomizeOpen(open); onCustomizeOpenChange?.(open); };
  const pageRail = usePageRail(rail, customizeOpen, setCustomizeOpen);
  const aside = blocked ? undefined : rail ? pageRail.node ?? undefined : asideProp;
  const [ownAsideOpen, setOwnAsideOpen] = React.useState(false);
  const asideOpen = asideOpenProp ?? ownAsideOpen;
  const setAsideOpen = (open: boolean) => { setOwnAsideOpen(open); onAsideOpenChange?.(open); };
  // R3: ONE tree at every width (the header, children and actions keep their place — nothing remounts when a phone
  // rotates past 768 px); on phones only the classes change, Back is an icon and the rail moves into a Details sheet.
  // 0.12.0: the rail too stays mounted across the breakpoint and while the sheet opens / closes (useRecordAsideHost).
  const asideInSheet = phone && !!aside && phoneAside === "sheet";
  const asideHost = useRecordAsideHost(aside, asideInSheet);
  // 0.12.0-record.3 (L): one Back on phones — the toolbar's Back (it guards unsaved edits and knows the record's list) is
  // kept; a shell that reads `ShellOwnBackContext` (AppShell) leaves its own phone Back out while this page has one.
  useShellOwnBack(!!back);
  return (
    // 0.12.0-record.5 (7.6): the page's padding is decided here only (`padding`); the loading / error / 403 / empty states
    // a binding draws inside the page take it from here (they add none of their own)
    <div {...rootProps} className={cn(surface !== "plain" && "sf-record-page", padding ? RECORD_PAGE_PADDING : "p-0", className)} data-record-page
      data-record-padding={padding ? undefined : "none"} data-record-back={back ? "" : undefined} data-record-state={blocked ? "" : undefined}>
      {banner}
      <RecordToolbar back={back} actions={blocked ? undefined : actions} className={phone ? "mb-3" : "mb-4"}
        details={asideInSheet ? <RecordAsideButton onClick={() => setAsideOpen(true)} label={asideLabel} /> : null} />
      {blocked ? null : between}
      {blocked ? null : pageRail.dialog}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-5 items-start">
        <div className="lg:col-span-3 min-w-0 space-y-5">
          {header}
          {blocked ? state : <>{tabs ? <RecordTabs {...tabs} /> : null}{children}</>}
        </div>
        {asideInSheet ? null : asideHost.gridSlot}
      </div>
      {asideInSheet ? <RecordAsideSheet open={asideOpen} onOpenChange={setAsideOpen} title={asideLabel}>{asideHost.sheetSlot}</RecordAsideSheet> : null}
      {asideHost.portal}
    </div>
  );
}

export interface RecordToolbarProps {
  /** "Back to <list>": an icon button on phones (the label stays its accessible name and tooltip). */
  back?: RecordPageProps["back"];
  /** The end: Save, a status chip, Actions, ⋯ … On phones one row that scrolls sideways inside itself when it is wider
   *  than the screen (it never widens the page); put the least important items last. */
  actions?: React.ReactNode;
  /** Before the actions on phones (RecordPage: the Details button). */
  details?: React.ReactNode;
  /** After Back (e.g. a breadcrumb); hidden on phones. */
  start?: React.ReactNode;
  className?: string;
}

/**
 * 0.11.0-rc.4 (R3): the record page's toolbar on its own — Back on the start side, the actions on the end side — for apps
 * that draw their own record layout (RecordPage uses it). Desktop: rc.3 markup. Phones: one line, Back as an icon, the
 * actions in a row that scrolls inside itself, so a long Back label + Save + a status chip can never push the page wider
 * than the screen (RTL included).
 */
export function RecordToolbar({ back, actions, details, start, className }: RecordToolbarProps) {
  const { isRTL } = useLocale();
  const phone = useIsPhone();
  const BackIcon = back?.icon ?? (isRTL ? ArrowRight : ArrowLeft);
  return (
    // 0.12.0-record.3 (B): on phones the toolbar row stays in view while the page scrolls (Save / the actions reachable in a
    // long section): `position: sticky` only — the offset (`--sf-record-toolbar-top`), z-index and surface are the CSS's
    // (`[data-record-toolbar-sticky]`, styles/src).
    <div className={cn(phone ? "sticky flex min-h-11 min-w-0 flex-nowrap items-center justify-between gap-1.5" : "flex items-center justify-between", className)}
      data-sf-header={phone ? "record-toolbar" : undefined} data-record-toolbar="" data-record-toolbar-sticky={phone ? "" : undefined}>
      {back ? (phone ? (
        // dedup row 89: the one Back icon button (primitives BackButton)
        <BackButton onClick={back.onClick} label={back.label} icon={back.icon} className="text-muted-foreground" />
      ) : (
        <Button variant="ghost" size="sm" className="gap-1.5 text-muted-foreground hover:text-brand-violet" onClick={back.onClick}>
          <BackIcon className="h-4 w-4" />{back.label}
        </Button>
      )) : <span />}
      {start && !phone ? start : null}
      {/* 0.12.0-record.2 (DS-1): the phone row scrolls sideways, so it clips its children (overflow-x: auto makes the
          block axis clip too). It is at least 44 px tall (min-h-11, the toolbar row's own height, so nothing moves) and an
          icon-only control's 44 × 44 touch hit area (sf-icon-button ::after) fits inside it, even when the row holds only
          icon buttons (no Save / Actions); the hook's inline margins keep it clear of the row's ends and neighbours. */}
      <div className={phone ? "flex min-h-11 min-w-0 flex-nowrap items-center gap-1.5 overflow-x-auto [&>*]:shrink-0" : "flex items-center gap-2"} data-record-toolbar-actions={phone ? "" : undefined}>
        {details}
        {actions}
      </div>
    </div>
  );
}

export interface RecordQuickActionProps {
  icon: IconType;
  label: React.ReactNode;
  onClick?: () => void;
  /** `primary` = the secondary-filled pill (e.g. the record's main activity); default outline. */
  variant?: "ghost" | "primary";
  disabled?: boolean;
  className?: string;
}

/** A header quick action (Log Call, Note, …): an outline pill. */
export function RecordQuickAction({ icon: Icon, label, onClick, variant = "ghost", disabled, className }: RecordQuickActionProps) {
  return (
    <Button type="button" size="sm" variant={variant === "primary" ? "secondary" : "outline"} onClick={onClick} disabled={disabled}
      className={cn("h-8 gap-1.5 px-3 rounded-full text-xs font-medium", className)}>
      <Icon className="size-4" />
      <span>{label}</span>
    </Button>
  );
}

export interface RecordQuickActionMenuItem {
  label: React.ReactNode;
  icon?: IconType;
  /** The item icon's colour classes (default muted). */
  iconClassName?: string;
  onSelect: () => void;
  disabled?: boolean;
  /** 0.11.0: the effective permission — only `true` draws the item (`visibleActions`); leave it out when already resolved. */
  permitted?: boolean | null;
  hidden?: boolean;
}

export interface RecordQuickActionMenuProps {
  label: React.ReactNode;
  items: RecordQuickActionMenuItem[];
  /** `split` = an action with its variants (Meeting ▾: Schedule / Log; icon + label + small chevron);
   *  `more` = the "More ▾" overflow pill (label + chevron). */
  variant?: "split" | "more";
  icon?: IconType;
  /** The chevron glyph (default ChevronDown). */
  chevronIcon?: IconType;
  className?: string;
}

/** A header quick action with a menu: a split pill (e.g. Meeting ▾) or a More ▾ pill. */
export function RecordQuickActionMenu({ label, items: given, variant = "split", icon: Icon, chevronIcon: Chevron = ChevronDown, className }: RecordQuickActionMenuProps) {
  // 0.11.0 (owner task §5.2): unpermitted / hidden items are not drawn, and with none left neither is the pill
  const items = visibleActions(given);
  if (!hasVisibleActions(items)) return null;
  const trigger = variant === "more" ? (
    <Button type="button" size="sm" variant="outline" className={cn("h-8 gap-1 px-2.5 rounded-full text-xs font-medium", className)}>
      {label}<Chevron className="size-4" />
    </Button>
  ) : (
    <Button type="button" variant="outline" size="sm"
      className={cn(
        "inline-flex items-center gap-1.5 h-8 px-3 rounded-full text-xs font-medium transition-colors",
        "border border-border/70 bg-card/60 text-foreground/80 hover:border-brand-violet/30 hover:text-brand-violet hover:bg-brand-violet/5",
        className,
      )}>
      {Icon ? <Icon className="size-4" /> : null}
      <span>{label}</span>
      <Chevron className="size-4 opacity-60" />
    </Button>
  );
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>{trigger}</DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        {items.map((it, i) => (
          <DropdownMenuItem key={i} disabled={it.disabled} onSelect={() => it.onSelect()}>
            {it.icon ? <it.icon className={cn("h-4 w-4 me-2", it.iconClassName ?? "text-muted-foreground")} /> : null}
            {it.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export interface RecordTab {
  value: string;
  /** The tab's label (a node: e.g. a label with a count). */
  label: React.ReactNode;
  icon?: IconType;
  /** Leave the tab out (e.g. a tab behind a feature flag). The host keeps `value` on a shown tab. */
  hidden?: boolean;
}

export interface RecordTabsProps {
  value: string;
  onValueChange: (value: string) => void;
  tabs: RecordTab[];
  /** "fill" (default): the tabs share the bar's width. "scroll": each tab keeps its content width (no truncation) and
   *  the bar scrolls horizontally when they don't fit (on a phone, or with many tabs); on a wide screen it still fills.
   *  0.12.0 final: "content": a content-width bar (the standalone Frappe form's, Desk-like) that scrolls sideways
   *  inside its container's width when the tabs don't fit; the tabs keep the primitive's own size. */
  overflow?: "fill" | "scroll" | "content";
  /** The tab list's accessible name (e.g. "Activity sections"). */
  ariaLabel?: string;
  /** The panels (`TabsContent`), after the bar. */
  children?: React.ReactNode;
  className?: string;
  /** 0.12.0: attributes for the tab list (e.g. `{ "data-page-tabs": "" }`). */
  listProps?: Record<`data-${string}`, string | number | boolean | undefined>;
  /** 0.12.0: attributes for each tab (e.g. `(tab) => ({ "data-page-tab": tab.value })`). */
  tabProps?: (tab: RecordTab) => Record<`data-${string}`, string | number | boolean | undefined>;
}

/** The record page's full-width tab bar (About · History · Activities · …): equal tabs, an icon before each label. */
export function RecordTabs({ value, onValueChange, tabs, overflow = "fill", ariaLabel, children, className, listProps, tabProps }: RecordTabsProps) {
  const scroll = overflow === "scroll";
  const content = overflow === "content";
  // 0.12.0-rc.1 (acceptance R1): a bar that scrolls sideways (phones) brings the selected tab fully into view — a tab
  // chosen while cut off at the edge (Activity at 360 px) stayed half hidden. Only the bar scrolls (never the page);
  // a bar that fits is untouched.
  const listRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const el = listRef.current;
    const tab = el?.querySelector<HTMLElement>('[role="tab"][data-state="active"]');
    if (!el || !tab) return;
    const sc = [el, el.parentElement].find((x): x is HTMLElement => !!x && x.scrollWidth > x.clientWidth + 1);
    if (!sc || typeof sc.scrollBy !== "function") return;
    const cs = getComputedStyle(sc);
    const box = sc.getBoundingClientRect(); const r = tab.getBoundingClientRect();
    const start = box.left + (parseFloat(cs.paddingLeft) || 0); const end = box.right - (parseFloat(cs.paddingRight) || 0);
    const delta = r.left < start ? r.left - start : r.right > end ? r.right - end : 0;
    if (Math.abs(delta) >= 1) sc.scrollBy({ left: delta });
  }, [value]);
  const list = (
    <TabsList ref={listRef} {...listProps} className={content ? "max-w-full overflow-x-auto" : scroll ? "flex w-full min-w-max" : "flex w-full"} aria-label={ariaLabel}>
      {tabs.filter((t) => !t.hidden).map((t) => (
        <TabsTrigger {...tabProps?.(t)} key={t.value} value={t.value} className={content ? undefined : scroll ? "min-w-0 flex-1 gap-1.5 whitespace-nowrap" : "min-w-0 flex-1 gap-1.5"}>
          {t.icon ? <t.icon className="h-3.5 w-3.5" /> : null}{t.label}
        </TabsTrigger>
      ))}
    </TabsList>
  );
  return (
    <Tabs value={value} onValueChange={onValueChange} className={className}>
      {scroll ? <div className="w-full overflow-x-auto">{list}</div> : list}
      {children}
    </Tabs>
  );
}
