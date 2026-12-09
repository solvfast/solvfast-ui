/**
 * RecordMenu — a record's "⋯" menu (Desk: the form toolbar's menu, `page.add_menu_item`, toolbar.js:340-530), Frappe-free.
 * Items are grouped (a separator between groups, in order of first appearance), may show a keyboard-shortcut hint
 * (display only, unless `bindShortcuts` — 0.8.0-dev.9, M-07 — binds them), may be `hidden` or `disabled` (with a reason as the item's title), and
 * may ask first (`confirm`, an AlertDialog). A destructive item is styled as such. An item's action may return a
 * promise: the trigger shows a spinner meanwhile, and a rejection is shown under the trigger (role="alert") — the
 * caller's error, never a success the server did not give.
 */
import * as React from "react";
import { Loader2, Lock, MoreHorizontal } from "lucide-react";
import { Button, buttonVariants } from "../primitives/button";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuShortcut, DropdownMenuTrigger,
} from "../primitives/dropdown-menu";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "../primitives/alert-dialog";
import { cn } from "../lib/cn";
import { useLocale } from "../theme/ThemeProvider";
import { errorText, fmt } from "./format";
import { visibleActions } from "../lib/actions";

export interface RecordMenuConfirm { title?: string; body?: string; confirmLabel?: string }

export interface RecordMenuItem {
  id: string;
  label: string;
  /** Items of one group are kept together; groups are separated. Default: one group. */
  group?: string;
  /** A shortcut hint shown at the end of the item (e.g. "Ctrl+E", "Shift+D", "Shift+Ctrl+D"). Display only, unless the
   *  menu's `bindShortcuts` is on (then the key runs the item; "Ctrl" also matches ⌘). */
  shortcut?: string;
  destructive?: boolean;
  disabled?: boolean;
  /** Why the item is disabled (the item's title). */
  disabledReason?: string;
  /** The user lacks the right (0.11.0-dev.16): with `disabled`, shown with a lock and the reason read out. */
  denied?: boolean;
  hidden?: boolean;
  /** 0.11.0: the effective permission for this item — only `true` draws it (`visibleActions`); leave it out when the
   *  host already resolved it. A menu whose every item is unpermitted renders no trigger. */
  permitted?: boolean | null;
  /** Ask first: true (generic text), a body string, or a title / body / button label. */
  confirm?: boolean | string | RecordMenuConfirm;
  icon?: React.ReactNode;
  /** The action. A rejection is shown under the trigger. Without it, `RecordMenu.onSelect` runs. */
  onSelect?: () => void | Promise<unknown>;
}

export interface RecordMenuLabels { menu?: string; confirmTitle?: string; confirmBody?: string; confirm?: string; cancel?: string; working?: string }

export interface RecordMenuProps {
  items: RecordMenuItem[];
  /** Fallback action for items without their own `onSelect`. */
  onSelect?: (item: RecordMenuItem) => void | Promise<unknown>;
  /** Called with the rejection of an action (it is shown under the trigger as well). */
  onError?: (error: unknown, item: RecordMenuItem) => void;
  disabled?: boolean;
  /** Controlled busy state (the menu also tracks its own action's promise). */
  busy?: boolean;
  align?: "start" | "end";
  labels?: RecordMenuLabels;
  /** Replace the default "⋯" trigger (must accept a ref / props — rendered with `asChild`). */
  trigger?: React.ReactElement;
  className?: string;
  /** The open menu's classes (default `min-w-[12rem]`), e.g. `w-60` (the record page's toolbar menu). */
  contentClassName?: string;
  /** The shortcut hints' direction: "ltr" (default — keys read left to right) or "inherit" (the record page's toolbar menu: the
   *  hint follows the item's direction, so it sits at the end of the row in RTL too). */
  shortcutDir?: "ltr" | "inherit";
  /** "stacked" (default): the trigger in a column with the error under it; "inline": the trigger alone in its row (e.g. a
   *  record page's toolbar), the error after it. */
  layout?: "stacked" | "inline";
  /**
   * 0.8.0-dev.9 (M-07): make each item's `shortcut` work. The key runs the item exactly as a click does (its `confirm`
   * first). Ignored while typing (input, textarea, select, contenteditable), while a dialog or menu is open, while the
   * menu is `disabled` or busy, and for `hidden` or `disabled` items; the modifiers must match exactly ("Shift+D" does not
   * fire on Shift+Ctrl+D); "Ctrl" matches Ctrl or ⌘. With several bound menus mounted, the last mounted answers. Removed
   * on unmount. Default false (hints only). Do not enable it on a menu whose keys the host already binds.
   * 0.12.0-record.5: a list of item ids binds only those items' keys (the others stay hints — e.g. a form's Ctrl+Z that
   * its editor owns).
   */
  bindShortcuts?: boolean | readonly string[];
}

/** A parsed `shortcut` ("Shift+Ctrl+D" → { mod, shift, alt, key: "d" }); null when it cannot be bound. */
export interface ParsedShortcut { mod: boolean; shift: boolean; alt: boolean; key: string }
export function parseShortcut(text: string | undefined): ParsedShortcut | null {
  if (!text) return null;
  const parts = text.split("+").map((p) => p.trim()).filter(Boolean);
  if (!parts.length) return null;
  const out: ParsedShortcut = { mod: false, shift: false, alt: false, key: "" };
  for (const [i, raw] of parts.entries()) {
    const p = raw.toLowerCase();
    const last = i === parts.length - 1;
    if (!last && ["ctrl", "control", "cmd", "command", "meta", "mod", "⌘"].includes(p)) out.mod = true;
    else if (!last && ["shift", "⇧"].includes(p)) out.shift = true;
    else if (!last && ["alt", "option", "opt", "⌥"].includes(p)) out.alt = true;
    else if (last) out.key = p === "esc" ? "escape" : p === "del" ? "delete" : p === "space" ? " " : p;
    else return null;
  }
  return out.key ? out : null;
}
/** Does the key event match the parsed shortcut (exact modifiers; letters / digits also by physical key, so a non-Latin
 *  layout still matches)? */
export function shortcutMatches(s: ParsedShortcut, e: Pick<KeyboardEvent, "key" | "code" | "ctrlKey" | "metaKey" | "shiftKey" | "altKey">): boolean {
  if ((e.ctrlKey || e.metaKey) !== s.mod || e.shiftKey !== s.shift || e.altKey !== s.alt) return false;
  const k = (e.key ?? "").toLowerCase();
  if (k === s.key) return true;
  if (/^[a-z]$/.test(s.key)) return e.code === `Key${s.key.toUpperCase()}`;
  if (/^[0-9]$/.test(s.key)) return e.code === `Digit${s.key}`;
  return false;
}
const typingIn = (el: EventTarget | null): boolean => {
  const n = el as HTMLElement | null;
  if (!n || typeof n.closest !== "function") return false;
  if (n.tagName === "INPUT" || n.tagName === "TEXTAREA" || n.tagName === "SELECT" || n.isContentEditable) return true;
  return !!n.closest('[contenteditable=""],[contenteditable="true"],[contenteditable="plaintext-only"]');
};
/** Bound menus in mount order: only the last (topmost) answers. */
const boundMenus: object[] = [];

/** Visible items grouped in order of first appearance (pure; exported for tests and custom renderers). */
export function groupMenuItems(items: RecordMenuItem[]): RecordMenuItem[][] {
  const order: string[] = [];
  const by = new Map<string, RecordMenuItem[]>();
  for (const it of visibleActions(items)) {
    const g = it.group ?? "";
    if (!by.has(g)) { by.set(g, []); order.push(g); }
    by.get(g)!.push(it);
  }
  return order.map((g) => by.get(g)!);
}

export function RecordMenu({ items, onSelect, onError, disabled, busy, align = "end", labels, trigger, className, contentClassName, shortcutDir = "ltr", layout = "stacked", bindShortcuts = false }: RecordMenuProps) {
  const { t } = useLocale();
  const L = {
    menu: labels?.menu ?? t("r35Menu"), confirmTitle: labels?.confirmTitle ?? t("r35ConfirmTitle"), confirmBody: labels?.confirmBody ?? t("r35ConfirmBody"),
    confirm: labels?.confirm ?? t("r35Confirm"), cancel: labels?.cancel ?? t("r35Cancel"), working: labels?.working ?? t("r35Working"),
  };
  const [pending, setPending] = React.useState<RecordMenuItem | null>(null);
  const [running, setRunning] = React.useState(false);
  const [error, setError] = React.useState("");
  const mounted = React.useRef(true);
  React.useEffect(() => () => { mounted.current = false; }, []);
  const groups = React.useMemo(() => groupMenuItems(items), [items]);
  const isBusy = !!busy || running;

  const run = async (it: RecordMenuItem) => {
    setError("");
    const action = it.onSelect ?? (onSelect ? () => onSelect(it) : undefined);
    if (!action) return;
    let result: void | Promise<unknown>;
    try { result = action(); } catch (e) { setError(errorText(e) || "Error"); onError?.(e, it); return; }
    if (!result || typeof (result as Promise<unknown>).then !== "function") return;
    setRunning(true);
    try { await result; } catch (e) { if (mounted.current) setError(errorText(e) || "Error"); onError?.(e, it); }
    finally { if (mounted.current) setRunning(false); }
  };
  const choose = (it: RecordMenuItem) => { if (it.confirm) setPending(it); else void run(it); };

  // M-07: the items' shortcuts, through the same `choose` (confirm first) as a click
  const latest = React.useRef({ items, choose, blocked: !!disabled || isBusy, hasDefault: !!onSelect, bind: bindShortcuts });
  latest.current = { items, choose, blocked: !!disabled || isBusy, hasDefault: !!onSelect, bind: bindShortcuts };
  React.useEffect(() => {
    if (!bindShortcuts || typeof document === "undefined") return;
    const token = {};
    boundMenus.push(token);
    const onKey = (e: KeyboardEvent) => {
      if (boundMenus[boundMenus.length - 1] !== token || e.defaultPrevented || e.repeat || typingIn(e.target)) return;
      const cur = latest.current;
      if (cur.blocked) return;
      if (document.querySelector('[role="dialog"],[role="alertdialog"],[role="menu"]')) return;
      const only = Array.isArray(cur.bind) ? cur.bind : null;
      const it = visibleActions(cur.items).find((x) => { if (only && !only.includes(x.id)) return false; const s = parseShortcut(x.shortcut); return !!s && shortcutMatches(s, e); });
      if (!it || it.disabled || (!it.onSelect && !cur.hasDefault)) return;
      e.preventDefault();
      cur.choose(it);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      const i = boundMenus.indexOf(token);
      if (i >= 0) boundMenus.splice(i, 1);
    };
  }, [!!bindShortcuts]); // eslint-disable-line react-hooks/exhaustive-deps

  const confirm = pending?.confirm;
  const c: RecordMenuConfirm = typeof confirm === "object" ? confirm : typeof confirm === "string" ? { body: confirm } : {};
  if (!groups.length) return null;

  const menu = (
      <DropdownMenu>
        <DropdownMenuTrigger asChild disabled={disabled || isBusy}>
          {trigger ?? (
            <Button type="button" size="icon-sm" variant="outline" aria-label={isBusy ? L.working : L.menu} title={L.menu} disabled={disabled || isBusy}>
              {isBusy ? <Loader2 className="animate-spin" aria-hidden /> : <MoreHorizontal aria-hidden />}
            </Button>
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent align={align} className={cn("min-w-[12rem]", contentClassName)}>
          {groups.map((g, gi) => (
            <React.Fragment key={gi}>
              {gi > 0 && <DropdownMenuSeparator />}
              {g.map((it) => (
                <DropdownMenuItem key={it.id} data-item={it.id} disabled={it.disabled} title={it.disabled ? it.disabledReason : undefined}
                  data-denied={it.disabled && it.denied ? (it.disabledReason ?? "") : undefined}
                  className={it.destructive ? "text-destructive focus:text-destructive" : undefined} onSelect={() => choose(it)}>
                  {it.icon}
                  <span>{it.label}</span>
                  {it.disabled && it.denied ? <><Lock className="ms-auto size-4" aria-hidden />{it.disabledReason ? <span className="sr-only">{it.disabledReason}</span> : null}</> : null}
                  {it.shortcut ? <DropdownMenuShortcut dir={shortcutDir === "ltr" ? "ltr" : undefined}>{it.shortcut}</DropdownMenuShortcut> : null}
                </DropdownMenuItem>
              ))}
            </React.Fragment>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
  );
  const errorEl = error ? <p role="alert" className="mt-1 max-w-xs text-xs text-destructive">{error}</p> : null;
  const dialog = (
      <AlertDialog open={!!pending} onOpenChange={(o) => { if (!o) setPending(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{c.title ?? fmt(L.confirmTitle, pending?.label ?? "")}</AlertDialogTitle>
            <AlertDialogDescription>{c.body ?? L.confirmBody}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{L.cancel}</AlertDialogCancel>
            <AlertDialogAction className={pending?.destructive ? buttonVariants({ variant: "destructive" }) : undefined}
              onClick={() => { const it = pending; setPending(null); if (it) void run(it); }}>{c.confirmLabel ?? L.confirm}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
  );
  if (layout === "inline") return <>{menu}{errorEl}{dialog}</>;
  return (
    <div className={cn("inline-flex flex-col items-end", className)} data-busy={isBusy || undefined}>
      {menu}
      {errorEl}
      {dialog}
    </div>
  );
}
