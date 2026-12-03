import * as React from "react";
import { ChevronDown, Loader2 } from "lucide-react";
import { Button } from "../primitives/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../primitives/dropdown-menu";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "../primitives/alert-dialog";
import { useLocale } from "../theme/ThemeProvider";
import { errorText, fmt } from "./format";
import type { LifecycleActionItem } from "./types";
import { hasVisibleActions, visibleActions } from "../lib/actions";

export interface ActionBarLabels { actions?: string; /** @deprecated 0.11.0 — no longer shown: with no permitted action the bar renders nothing. */ none?: string; confirmTitle?: string; confirmBody?: string; confirm?: string; cancel?: string; working?: string }

export interface ActionBarProps {
  actions: LifecycleActionItem[];
  /** Perform the action. A rejection is shown under the bar and the action can be retried. */
  onAction: (action: LifecycleActionItem) => void | Promise<unknown>;
  /** "menu" (default, like Desk's Actions dropdown) or one button per action. */
  variant?: "menu" | "buttons";
  /** An action is in flight (controlled); the bar also tracks its own promise. */
  busy?: boolean;
  disabled?: boolean;
  /** Why the bar is disabled — shown as a tooltip text. */
  disabledReason?: string;
  labels?: ActionBarLabels;
  className?: string;
}

/** The transition actions of a record. `confirm` actions ask first. 0.11.0 (owner task §5.2): unpermitted / hidden
 *  actions are dropped (`visibleActions`), and with none left the bar renders NOTHING — no trigger, no "No actions"
 *  menu, no reserved space (a pending error of the last action is still shown). Disabled actions (authorized but
 *  blocked) stay visible. */
export function ActionBar({ actions: given, onAction, variant = "menu", busy, disabled, disabledReason, labels, className }: ActionBarProps) {
  const { t } = useLocale();
  const L = {
    actions: labels?.actions ?? t("recActions"), confirmTitle: labels?.confirmTitle ?? t("recConfirmTitle"),
    confirmBody: labels?.confirmBody ?? t("recConfirmBody"), confirm: labels?.confirm ?? t("recConfirm"), cancel: labels?.cancel ?? t("recCancel"),
    working: labels?.working ?? t("recWorking"),
  };
  const [pending, setPending] = React.useState<LifecycleActionItem | null>(null);
  const [running, setRunning] = React.useState(false);
  const [error, setError] = React.useState<string>("");
  const mounted = React.useRef(true);
  React.useEffect(() => () => { mounted.current = false; }, []);
  const isBusy = busy || running;
  const off = disabled || isBusy;
  const actions = React.useMemo(() => visibleActions(given), [given]);

  const run = async (a: LifecycleActionItem) => {
    setError(""); setRunning(true);
    try { await onAction(a); } catch (e) { if (mounted.current) setError(errorText(e) || "Error"); }
    finally { if (mounted.current) setRunning(false); }
  };
  const choose = (a: LifecycleActionItem) => { if (a.confirm) setPending(a); else void run(a); };

  if (!hasVisibleActions(actions) && !pending) {
    return error ? <div className={className}><p role="alert" className="text-xs text-destructive">{error}</p></div> : null;
  }
  return (
    <div className={className} data-busy={isBusy || undefined}>
      <div className="flex flex-wrap items-center gap-2">
        {variant === "menu" ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm" disabled={off} title={disabled ? disabledReason : undefined} aria-label={L.actions}>
                {isBusy ? <Loader2 className="animate-spin" aria-hidden /> : null}
                {isBusy ? L.working : L.actions}
                <ChevronDown aria-hidden />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {actions.map((a) => (
                <DropdownMenuItem key={a.id} disabled={a.disabled} onSelect={() => choose(a)}>{a.label}</DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : actions.map((a) => (
          <Button key={a.id} size="sm" variant={a.tone === "danger" ? "destructive" : "default"} disabled={off || a.disabled}
            title={disabled ? disabledReason : undefined} onClick={() => choose(a)}>{a.label}</Button>
        ))}
      </div>
      {error ? <p role="alert" className="mt-2 text-xs text-destructive">{error}</p> : null}
      <AlertDialog open={!!pending} onOpenChange={(o) => { if (!o) setPending(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{fmt(L.confirmTitle, pending?.label ?? "")}</AlertDialogTitle>
            <AlertDialogDescription>{typeof pending?.confirm === "string" ? pending.confirm : L.confirmBody}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{L.cancel}</AlertDialogCancel>
            <AlertDialogAction onClick={() => { const a = pending; setPending(null); if (a) void run(a); }}>{L.confirm}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
