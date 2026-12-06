/**
 * Breadcrumbs — 0.11.0-rc.3 (E-04): a ready trail over the `Breadcrumb*` primitives for apps where the hierarchy means
 * something (workspace → list → record, a tree's ancestors). Desk shows one (`frappe.breadcrumbs`, breadcrumbs.js:
 * module / workspace → DocType list → the form); this is the same idea, with the app's own items.
 *
 * - The last item is the current page (`aria-current="page"`, not a link).
 * - A link with `href` is a real `<a>` (open in a new tab works); `onNavigate(item, event)` lets a single-page app route
 *   on a plain click (the default is prevented only then — Ctrl / ⌘ / middle clicks keep the browser's behaviour).
 *   An item with only `onSelect` is a button.
 * - More than `maxItems` (default 4): the first item, a "More" menu with the hidden middle items, and the last
 *   `maxItems - 2` items.
 * - The separator points the reading way (RTL) and the nav's name is translated ("Breadcrumb" / "مسار التنقل").
 * - `trailing` (merged 0.11.0-dev.13): the trail leads to a title shown after it (AppShell `breadcrumbs`, the top bar's
 *   <h1>) — every item is a step, none is the current page, and a separator follows the last. AppShell's breadcrumbs
 *   are this component (one breadcrumb implementation).
 */
import * as React from "react";
import {
  Breadcrumb, BreadcrumbEllipsis, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator,
} from "../primitives/breadcrumb";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../primitives/dropdown-menu";
import { cn } from "../lib/cn";
import { useLocale } from "../theme/ThemeProvider";

export interface BreadcrumbsItem {
  /** Stable key (default: the label and position). */
  id?: string;
  label: React.ReactNode;
  href?: string;
  /** A click on this item (a button when there is no `href`). */
  onSelect?: () => void;
  /** An icon before the label (e.g. the workspace's). */
  icon?: React.ComponentType<{ className?: string }>;
}

export interface BreadcrumbsProps {
  items: readonly BreadcrumbsItem[];
  /** Route a plain click on a link item (SPA). */
  onNavigate?: (item: BreadcrumbsItem, event?: React.SyntheticEvent | Event) => void;
  /** Collapse the middle items into a "More" menu beyond this many items (min 3). Default 4. */
  maxItems?: number;
  className?: string;
  /** Overrides the translated nav name. */
  "aria-label"?: string;
  /** Merged 0.11.0-dev.13: the items lead to a title rendered after the trail — no current item, a separator after the last. */
  trailing?: boolean;
  /** Data attributes for the nav (e.g. `data-shell-breadcrumbs`). */
  [data: `data-${string}`]: string | undefined;
}

const plainClick = (e: React.MouseEvent) => e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

export function Breadcrumbs({ items, onNavigate, maxItems = 4, className, "aria-label": ariaLabel, trailing = false, ...data }: BreadcrumbsProps) {
  const { t } = useLocale();
  if (!items.length) return null;
  const max = Math.max(3, maxItems);
  const collapse = items.length > max;
  const head = collapse ? items.slice(0, 1) : items;
  const hidden = collapse ? items.slice(1, items.length - (max - 2)) : [];
  const tail = collapse ? items.slice(items.length - (max - 2)) : [];
  const last = trailing ? undefined : items[items.length - 1];
  const keyOf = (it: BreadcrumbsItem, i: number) => it.id ?? `${i}:${typeof it.label === "string" ? it.label : ""}`;

  const crumb = (it: BreadcrumbsItem) => {
    const Icon = it.icon;
    const body = <>{Icon ? <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden /> : null}<span className="truncate">{it.label}</span></>;
    if (it === last) return <BreadcrumbPage className="inline-flex min-w-0 items-center gap-1" data-breadcrumb-current="">{body}</BreadcrumbPage>;
    if (it.href) {
      return (
        <BreadcrumbLink href={it.href} className="inline-flex min-w-0 items-center gap-1"
          onClick={(e) => {
            if (!plainClick(e)) return;
            if (onNavigate) { e.preventDefault(); onNavigate(it, e); }
            it.onSelect?.();
          }}>{body}</BreadcrumbLink>
      );
    }
    if (it.onSelect) {
      return (
        <button type="button" onClick={it.onSelect}
          className="inline-flex min-w-0 items-center gap-1 rounded transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">{body}</button>
      );
    }
    return <span className="inline-flex min-w-0 items-center gap-1">{body}</span>;
  };

  const row = (list: readonly BreadcrumbsItem[], offset: number) => list.map((it, i) => (
    <React.Fragment key={keyOf(it, offset + i)}>
      {offset + i > 0 ? <BreadcrumbSeparator /> : null}
      <BreadcrumbItem className="min-w-0 max-w-[16rem]">{crumb(it)}</BreadcrumbItem>
    </React.Fragment>
  ));

  return (
    <Breadcrumb {...data} {...(ariaLabel ? { "aria-label": ariaLabel } : {})} className={cn("min-w-0", className)} data-breadcrumbs="">
      <BreadcrumbList className="flex-nowrap overflow-hidden">
        {row(head, 0)}
        {collapse ? (
          <>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              <DropdownMenu>
                <DropdownMenuTrigger className="rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-label={t("more")} data-breadcrumbs-more="">
                  <BreadcrumbEllipsis className="h-6 w-6" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start">
                  {hidden.map((it, i) => (
                    <DropdownMenuItem key={keyOf(it, 1 + i)} data-breadcrumb-hidden=""
                      onSelect={(e) => {
                        if (it.href) { if (onNavigate) onNavigate(it, e); else if (typeof location !== "undefined") location.assign(it.href); }
                        it.onSelect?.();
                      }}>
                      {it.label}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
            </BreadcrumbItem>
            {row(tail, items.length - tail.length)}
          </>
        ) : null}
        {trailing ? <BreadcrumbSeparator /> : null}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
