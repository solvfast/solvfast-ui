import * as React from "react";
import { ChevronDown } from "lucide-react";
import { useLocale } from "../theme/ThemeProvider";
import { Button } from "../primitives/button";
import { ActionBar, type ActionBarLabels } from "./ActionBar";
import type { LifecycleActionItem } from "./types";
import { hasVisibleActions, visibleActions } from "../lib/actions";

/**
 * LifecycleActions — a record page's Actions menu: the lifecycle transitions the user may run from the current state
 * (e.g. `lifecycleActions(def, current, roles)`), each item named by its action. Reference: the CRM record page's header
 * Actions menu — plain items (no colour), a transition runs as soon as it is chosen (unless the item asks to `confirm`),
 * an item whose condition is unmet stays visible and disabled with its reason after its label, and the whole menu is
 * replaced by a disabled button with a tooltip while it is blocked (e.g. "Save your changes first" while the page has
 * unsaved changes).
 *
 * 0.11.0 (owner task §5.2 / §5.6, the reported bug): with NO permitted action — none passed, or every one `hidden` /
 * `permitted !== true` — nothing is rendered: no trigger, no empty menu, no "No actions" text, no reserved space, and
 * also no blocked button (`blockedReason` only blocks actions the user HAS). Pass only the transitions the user may
 * perform (the server's answer), or mark the others `permitted: false`.
 */
export interface LifecycleActionsItem extends Pick<LifecycleActionItem, "id" | "label" | "confirm" | "permitted" | "hidden"> {
  /** Shown but not available: the item is disabled and the reason follows its label ("Approve — reason"). */
  disabledReason?: string;
}

export interface LifecycleActionsProps {
  actions: LifecycleActionsItem[];
  onAction: (id: string) => void | Promise<unknown>;
  /** The whole menu is unavailable right now (e.g. unsaved changes): a disabled Actions button with this tooltip. */
  blockedReason?: string;
  /** The blocked button's leading icon (e.g. the app's actions glyph). */
  blockedIcon?: React.ComponentType<{ className?: string }>;
  /** A transition is running (the trigger shows "Working…"). */
  busy?: boolean;
  labels?: ActionBarLabels;
  className?: string;
}

export function LifecycleActions({ actions, onAction, blockedReason, blockedIcon: Icon, busy, labels, className }: LifecycleActionsProps) {
  const { t } = useLocale();
  const shown = visibleActions(actions);
  if (!hasVisibleActions(shown)) return null;
  if (blockedReason) {
    return (
      <Button size="sm" disabled title={blockedReason} className="h-8 gap-1.5">
        {Icon ? <Icon className="h-4 w-4" /> : null}{labels?.actions ?? t("recActions")}
        <ChevronDown className="h-3.5 w-3.5 opacity-70" />
      </Button>
    );
  }
  const items: LifecycleActionItem[] = shown.map((a) => ({
    id: a.id, label: a.disabledReason ? `${a.label} — ${a.disabledReason}` : a.label, disabled: !!a.disabledReason, confirm: a.confirm,
  }));
  return (
    <ActionBar variant="menu" className={className} actions={items} busy={busy} labels={labels}
      onAction={(item) => { const a = actions.find((x) => x.id === item.id); if (a && !a.disabledReason) return onAction(a.id); }} />
  );
}
