// From Solvfast PMO frontend/src/components/layouts/PageHeader.tsx (pristine copy + sha256 in upstream/pmo/) — see
// VENDORED.md. PMO's header is the Design System's PageHeader (= Sear's) plus a back button and a details row; same
// markup and classes. Router-free: `onBack` instead of `backTo` + react-router; the label comes from the package
// messages; the arrow follows the reading direction (useLocale). The back button is the package's ghost icon button.
// Inside an AppShell (Sear's pattern: the glass top bar's title IS the page title, pages have no heading of their own)
// a text title goes to the top bar instead of an in-page <h1>.
import * as React from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { cn } from "../lib/cn";
import { loc, type Localized } from "../lib/localized";
import { useLocale } from "../theme/ThemeProvider";
import { Button } from "./button";
import { useIsPhone } from "../theme/breakpoints";
import { hasVisibleActions, isActionAllowed } from "../lib/actions";
import { BackButton, HeaderOverflowMenu, HeaderPrimaryButton, HeaderSecondaryButtons, useHeaderBack, type HeaderAction, type HeaderBack } from "./header-actions";

/* ---- The shell's page title: PageHeaders publish, AppShell shows it in its top bar ------------------------------ */

export interface ShellTitleApi {
  publish: (id: string, title: Localized) => void;
  unpublish: (id: string) => void;
  /** Run 1 (A-42 / G19): the top bar's title element, for a PageHeader whose node title (e.g. an EditableTitle) becomes
   *  the page's one title (`titleInShell`); `claim` hides the shell's own text while it is there. */
  slot?: HTMLElement | null;
  claim?: (id: string) => void;
  release?: (id: string) => void;
}
/** Provided by AppShell around the page content. Internal (not exported from the package). */
export const ShellTitleContext = React.createContext<ShellTitleApi | null>(null);

const sameTitle = (a: Localized, b: Localized) =>
  typeof a === "string" || typeof b === "string" ? a === b : a.en === b.en && a.ar === b.ar;

/** For AppShell: the title published by the most recently mounted PageHeader (undefined when none), and the API. */
export function useShellTitleHost(): [Localized | undefined, ShellTitleApi] {
  const [stack, setStack] = React.useState<{ id: string; title: Localized }[]>([]);
  const api = React.useMemo<ShellTitleApi>(() => ({
    publish: (id, title) => setStack((s) => {
      const i = s.findIndex((e) => e.id === id);
      if (i < 0) return [...s, { id, title }];
      if (sameTitle(s[i].title, title)) return s;
      const next = s.slice();
      next[i] = { id, title };
      return next;
    }),
    unpublish: (id) => setStack((s) => (s.some((e) => e.id === id) ? s.filter((e) => e.id !== id) : s)),
  }), []);
  return [stack.length ? stack[stack.length - 1].title : undefined, api];
}

const isLocalized = (v: unknown): v is Localized =>
  (typeof v === "string" && v !== "") ||
  (!!v && typeof v === "object" && !React.isValidElement(v) && typeof (v as { en?: unknown }).en === "string" && typeof (v as { ar?: unknown }).ar === "string");

const useIsoLayoutEffect = typeof window !== "undefined" ? React.useLayoutEffect : React.useEffect;

/* ---- PageHeader ------------------------------------------------------------------------------------------------- */

export interface PageHeaderProps {
  /** The page title: text (`string` or `{ en, ar }`), or any node. Inside an AppShell, text goes to the top bar; a node
   *  stays in the page as a sub-heading (`<h2>`, Run 1 G19: the top bar's `<h1>` is the page's one title) unless
   *  `titleInShell`. */
  title: React.ReactNode | Localized;
  /** Run 1 (A-42 / G19): inside an AppShell, a node title (e.g. an `EditableTitle`) is shown AS the top bar's title — the
   *  page's single `<h1>` — instead of the shell's text. */
  titleInShell?: boolean;
  subtitle?: React.ReactNode;
  /** A details row under the title (status, dates, owner…). */
  meta?: React.ReactNode;
  /** End-aligned actions. */
  actions?: React.ReactNode;
  /** Shows a back button at the start (navigate in it, e.g. `() => navigate(-1)`). */
  onBack?: () => void;
  /** The back button's accessible name and tooltip (default: the "back" message — "Back" / "رجوع"). */
  backLabel?: string;
  /** 0.11.0-rc.4 (R3): Back through the app's navigation (NavigationProvider): one history step when the app has a
   *  previous entry, else `fallbackHref`; hidden when there is neither. `onBack` wins. */
  back?: HeaderBack;
  /** 0.11.0-rc.4 (R3): the main action — a button at every width (on phones icon-only when it has an icon). */
  primaryAction?: HeaderAction;
  /** 0.11.0-rc.4 (R3): other actions — outline buttons on tablet / desktop, the ⋯ overflow menu on phones, so the
   *  phone header stays one line. */
  secondaryActions?: readonly HeaderAction[];
  className?: string;
}

/**
 * Consistent page header. Layout (start → end): [ back ] [ title / subtitle / meta ] …………… [ actions ].
 * Outside an AppShell the title is the page's <h1>. Inside one, a text title becomes the top bar's title (the page's
 * <h1>) while this header is mounted, and the header shows only the back button, subtitle, meta and actions — nothing
 * when none is set. A non-text title (a node) always stays in place. AppShell's own `title` prop still wins.
 */
export function PageHeader({ title, subtitle, meta, actions, onBack, backLabel, className, titleInShell, back, primaryAction: primaryGiven, secondaryActions: secondaryGiven }: PageHeaderProps) {
  // 0.11.0: hidden / unpermitted actions are dropped before any container is drawn (no empty ⋯, no empty action row)
  const primaryAction = primaryGiven && isActionAllowed(primaryGiven) ? primaryGiven : undefined;
  const secondaryActions = hasVisibleActions(secondaryGiven) ? secondaryGiven : undefined;
  const { t, isRTL, language } = useLocale();
  const phone = useIsPhone();
  const backNav = useHeaderBack({ onBack, back });
  const shell = React.useContext(ShellTitleContext);
  const id = React.useId();
  const text = isLocalized(title) ? title : null;
  const toShell = !!shell && text !== null;
  const key = text === null ? null : typeof text === "string" ? text : `${text.en}\u0001${text.ar}`;
  const latest = React.useRef(text);
  latest.current = text;
  useIsoLayoutEffect(() => {
    if (!shell || key === null || !latest.current) return;
    shell.publish(id, latest.current);
    return () => shell.unpublish(id);
  }, [shell, key, id]);

  // Run 1 G19: a node title can be the shell's title (portal into the top bar's <h1>)
  const nodeToShell = !!shell?.slot && text === null && !!titleInShell && title != null;
  useIsoLayoutEffect(() => {
    if (!nodeToShell || !shell?.claim) return;
    shell.claim(id);
    return () => shell.release?.(id);
  }, [nodeToShell, shell, id]);
  const portal = nodeToShell ? createPortal(<>{title as React.ReactNode}</>, shell!.slot!) : null;
  const inShell = !!shell;

  const Back = isRTL ? ArrowRight : ArrowLeft;
  const label = backLabel ?? backNav.label ?? t("back");
  const structured = !!primaryAction || !!secondaryActions?.length;
  const hasActions = !!actions || structured;
  if ((toShell || nodeToShell) && !backNav.show && !subtitle && !meta && !hasActions) return portal;
  const fullTitle = text !== null ? loc(text, language) : undefined;

  if (phone) {
    // R3: one line on phones — back · title (truncated; the full title stays in the accessible name and the tooltip) ·
    // primary · ⋯. Meta goes under the title row. A plain `actions` node stays on the row without wrapping (it scrolls
    // sideways inside its own box when too wide); pass primaryAction / secondaryActions for the overflow menu.
    return (
      <div className={cn("border-b border-border bg-card px-3 py-2", className)}>
        <div className="flex min-h-11 flex-nowrap items-center gap-1.5" data-sf-header="page">
          {backNav.show && <BackButton onClick={backNav.onClick} label={label} />}
          <div className="min-w-0 flex-1">
            {!toShell && !nodeToShell && (inShell
              ? <h2 className="truncate text-base font-semibold tracking-tight" title={fullTitle} dir="auto">{title as React.ReactNode}</h2>
              : <h1 className="truncate text-base font-semibold tracking-tight" title={fullTitle} dir="auto">{fullTitle ?? (title as React.ReactNode)}</h1>)}
            {subtitle && <p className="truncate text-xs text-muted-foreground">{subtitle}</p>}
          </div>
          {actions && <div className="flex min-w-0 max-w-[60%] shrink-0 flex-nowrap items-center gap-1.5 overflow-x-auto">{actions}</div>}
          {primaryAction && <HeaderPrimaryButton action={primaryAction} compact />}
          {secondaryActions?.length ? <HeaderOverflowMenu actions={secondaryActions} /> : null}
        </div>
        {meta && <div className="mt-1 min-w-0">{meta}</div>}
        {portal}
      </div>
    );
  }

  return (
    <div className={cn("flex flex-wrap items-center justify-between gap-3 border-b border-border bg-card px-4 py-4 md:px-6", className)}>
      <div className="flex min-w-0 items-center gap-2.5">
        {backNav.show && (
          <Button variant="ghost" size="icon-sm" className="shrink-0" onClick={backNav.onClick} aria-label={label} title={label}>
            <Back className="h-4 w-4" aria-hidden />
          </Button>
        )}
        <div className="min-w-0">
          {!toShell && !nodeToShell && (inShell
            // inside a shell the top bar's <h1> is the page title: a node title here is a sub-heading (Run 1 G19)
            ? <h2 className="truncate text-lg font-semibold tracking-tight">{title as React.ReactNode}</h2>
            : <h1 className="truncate text-lg font-semibold tracking-tight">{text !== null ? loc(text, language) : (title as React.ReactNode)}</h1>)}
          {subtitle && <p className={cn("truncate text-sm text-muted-foreground", !toShell && "mt-0.5")}>{subtitle}</p>}
          {meta && <div className={cn(!(toShell && !subtitle) && "mt-1.5")}>{meta}</div>}
        </div>
      </div>
      {hasActions && (
        <div className="flex shrink-0 items-center gap-2">
          {secondaryActions?.length ? <HeaderSecondaryButtons actions={secondaryActions} /> : null}
          {actions}
          {primaryAction && <HeaderPrimaryButton action={primaryAction} />}
        </div>
      )}
      {portal}
    </div>
  );
}
