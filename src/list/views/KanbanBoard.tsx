/**
 * KanbanBoard — Desk's Kanban (frappe/public/js/frappe/views/kanban/kanban_board.bundle.js) as a presentational board:
 * columns with a card count, cards in each column's order, drag and drop between columns, a keyboard alternative, and
 * an "Add card" slot. Frappe-free: the host owns the data and performs a move (`onMove`); the board shows the move at
 * once and takes it back if `onMove` rejects (Desk reverts the same way, bundle.js:203-209).
 *
 * Phones (< 768 px, rc.4 R3): ONE column at a time, full width — a column switcher (tabs with the card counts, wrapping,
 * never wider than the screen) and a horizontal swipe on the board change the column; no horizontal page scrolling.
 * Cards move with their "Move to…" menu (drag and drop is off on touch screens); `canMove` / `onMove` (the host's
 * lifecycle rules) apply exactly as on desktop.
 *
 * Keyboard: each card's "Move to…" menu lists the other columns; Alt+Left / Alt+Right on a focused card moves it to the
 * neighbouring column (in reading direction, so they swap in RTL). Every move is announced in a live region.
 */
import * as React from "react";
import { AlertTriangle, ArrowRightLeft, GripVertical, Plus } from "lucide-react";
import { Badge } from "../../primitives/badge";
import { Button } from "../../primitives/button";
import { Card } from "../../primitives/card";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "../../primitives/dropdown-menu";
import { Skeleton } from "../../primitives/skeleton";
import { cn } from "../../lib/cn";
import { errorText } from "../../lib/errorText";
import { loc, type Localized } from "../../lib/localized";
import { useLocale } from "../../theme/ThemeProvider";
import { useIsPhone } from "../../theme/breakpoints";

/** Kanban Board Column `indicator` options (kanban_board_column.json) → a dot colour. */
export const KANBAN_INDICATOR_COLORS: Record<string, string> = {
  Blue: "#2490ef", Cyan: "#06b6d4", Gray: "#98a1a9", Green: "#28a745", "Light Blue": "#7cd6fd", Orange: "#f39c12",
  Pink: "#f683ae", Purple: "#8e44ad", Red: "#e24c4c", Yellow: "#facc15",
};

export interface KanbanColumn { key: string; label: Localized; /** Kanban Board Column `indicator` name or a CSS colour. */ indicator?: string }

export interface KanbanMove<T> { row: T; key: string; from: string; to: string; fromIndex: number; toIndex: number }

export interface KanbanBoardProps<T> {
  columns: KanbanColumn[];
  rows: T[];
  rowKey: (row: T) => string;
  /** The column key a row belongs to. Rows of unknown columns are not shown. */
  columnOf: (row: T) => string;
  title: (row: T) => string;
  /** Card body under the title. */
  renderCard?: (row: T) => React.ReactNode;
  /** Card order per column (row keys); cards not listed follow in `rows` order. */
  order?: Record<string, string[]>;
  /** Perform a move. Omit for a read-only board. A rejection takes the move back and is announced: the rejection's
   *  text (an Error's message or a string — e.g. the server's refusal reason) when it has one, else "Could not move …". */
  onMove?: (move: KanbanMove<T>) => void | Promise<unknown>;
  /** Per card (e.g. a submitted document cannot move). Default: every card when `onMove` is given. */
  canMove?: (row: T) => boolean;
  /** 0.11.0-rc.4: per card AND target column (e.g. a lifecycle's allowed transitions): `false` or a reason (string) refuses
   *  that move — a drop there is not sent and the refusal is announced. Combined with `canMove`; the host's server stays
   *  authoritative. 0.11.0 final acceptance (owner task §5.2/§5.3): `false` = NOT AUTHORIZED — that column is left out of
   *  the card's Move-to menu; a string = a business reason — the item stays, disabled, with the reason. With no column
   *  left the card has no Move-to trigger; dropping / Alt+arrows onto a refused column are refused and announced. */
  canMoveTo?: (row: T, to: string) => boolean | string | undefined;
  onOpen?: (row: T) => void;
  /** Shows an "Add card" button under each column. */
  onAddCard?: (columnKey: string) => void;
  loading?: boolean;
  error?: React.ReactNode | boolean;
  onRetry?: () => void;
  /** Shown above the board when moving is not allowed (e.g. no write permission). */
  readOnlyReason?: React.ReactNode;
  className?: string;
}

export function KanbanBoard<T>(p: KanbanBoardProps<T>) {
  const { columns, rows, rowKey, columnOf, title, renderCard, order, onMove, onOpen, onAddCard, loading, error, onRetry, readOnlyReason, className } = p;
  const { t, tn, language, direction } = useLocale();
  const [pending, setPending] = React.useState<Record<string, { to: string; index: number }>>({});
  const [announce, setAnnounce] = React.useState("");
  const [over, setOver] = React.useState<string | null>(null);
  const dragKey = React.useRef<string | null>(null);
  const canMove = (row: T) => !!onMove && (p.canMove ? p.canMove(row) : true);
  // 0.11.0 final acceptance: the columns a card may be offered (an unauthorized target — `canMoveTo` false — is not)
  const targetsOf = (row: T) => columns.filter((c) => c.key !== columnOf(row) && p.canMoveTo?.(row, c.key) !== false);
  const phone = useIsPhone();
  const [activeCol, setActiveCol] = React.useState<string | undefined>(columns[0]?.key);
  const shownCol = columns.some((c) => c.key === activeCol) ? activeCol : columns[0]?.key;
  const swipe = React.useRef<{ x: number; y: number } | null>(null);
  const step = (forward: boolean) => {
    const i = columns.findIndex((c) => c.key === shownCol);
    const next = columns[i + (forward ? 1 : -1)];
    if (next) setActiveCol(next.key);
  };
  const colLabel = (key: string) => { const c = columns.find((x) => x.key === key); return c ? loc(c.label, language) : key; };

  // cards per column, in the column's order, with the pending (optimistic) moves applied
  const byColumn = React.useMemo(() => {
    const m = new Map<string, T[]>(columns.map((c) => [c.key, []]));
    const rank = (col: string, k: string) => { const i = order?.[col]?.indexOf(k) ?? -1; return i < 0 ? Number.MAX_SAFE_INTEGER : i; };
    const moved: [T, { to: string; index: number }][] = [];
    for (const r of rows) {
      const k = rowKey(r);
      if (pending[k]) { moved.push([r, pending[k]]); continue; }
      m.get(columnOf(r))?.push(r);
    }
    for (const [col, list] of m) list.sort((a, b) => rank(col, rowKey(a)) - rank(col, rowKey(b)));
    for (const [r, mv] of moved) m.get(mv.to)?.splice(mv.index, 0, r);
    return m;
  }, [columns, rows, rowKey, columnOf, order, pending]);

  const refusal = (row: T, to: string): string | null => {
    if (to === columnOf(row)) return null;
    const v = p.canMoveTo?.(row, to);
    return v === false ? "" : typeof v === "string" ? v : null;
  };
  const move = (row: T, to: string, toIndex?: number) => {
    if (!onMove || !canMove(row)) return;
    const key = rowKey(row);
    const from = columnOf(row);
    const refused = refusal(row, to);
    if (refused !== null) {
      setAnnounce(refused || t("kanbanMoveFailed").replace("{title}", title(row) || key).replace("{column}", colLabel(to)));
      return;
    }
    const fromIndex = (byColumn.get(from) ?? []).findIndex((r) => rowKey(r) === key);
    const target = (byColumn.get(to) ?? []).filter((r) => rowKey(r) !== key);
    const index = toIndex === undefined ? target.length : Math.max(0, Math.min(target.length, toIndex));
    if (from === to && index === fromIndex) return;
    const name = title(row) || key;
    setPending((pnd) => ({ ...pnd, [key]: { to, index } }));
    const done = (ok: boolean, reason = "") => {
      setPending((pnd) => { const n = { ...pnd }; delete n[key]; return n; });
      // 0.12.0 final: a refused move announces the refusal's reason (e.g. the server's message); the generic text is the fallback
      setAnnounce(reason || (ok ? t("kanbanMoved") : t("kanbanMoveFailed")).replace("{title}", name).replace("{column}", colLabel(to)));
    };
    let result: unknown;
    try { result = onMove({ row, key, from, to, fromIndex: Math.max(0, fromIndex), toIndex: index }); } catch (e) { result = Promise.reject(e); }
    Promise.resolve(result).then(() => done(true), (e: unknown) => done(false, errorText(e).trim()));
  };

  const onCardKey = (e: React.KeyboardEvent, row: T) => {
    // Run 1 E-59: Alt+↑ / ↓ reorder within the column — the keyboard way to do what dragging inside a column does
    if (e.altKey && (e.key === "ArrowUp" || e.key === "ArrowDown")) {
      const col = columnOf(row);
      const list = byColumn.get(col) ?? [];
      const i = list.findIndex((r) => rowKey(r) === rowKey(row));
      const j = e.key === "ArrowUp" ? i - 1 : i + 1;
      if (i < 0 || j < 0 || j >= list.length) return;
      e.preventDefault();
      move(row, col, j);
      return;
    }
    if (!e.altKey || (e.key !== "ArrowLeft" && e.key !== "ArrowRight")) return;
    e.preventDefault();
    const forward = (e.key === "ArrowRight") !== (direction === "rtl");
    const i = columns.findIndex((c) => c.key === columnOf(row));
    const next = columns[i + (forward ? 1 : -1)];
    if (next) move(row, next.key);
  };

  if (error) {
    return (
      <Card className={cn("flex flex-col items-center gap-3 p-8 text-center text-sm", className)} role={typeof error === "boolean" ? "alert" : undefined}>
        {typeof error === "boolean" ? <><AlertTriangle className="h-5 w-5 text-destructive" /><span>{t("loadError")}</span></> : error}
        {onRetry && typeof error === "boolean" && <Button variant="outline" size="sm" onClick={onRetry}>{t("retry")}</Button>}
      </Card>
    );
  }

  return (
    <div className={cn("space-y-2", className)}>
      {readOnlyReason && <p className="text-xs text-muted-foreground" role="note">{readOnlyReason}</p>}
      {onMove && <p className="sr-only">{t("kanbanKeyboardHint")}</p>}
      {phone && columns.length > 1 && (
        <div role="tablist" aria-label={t("kanbanBoardLabel")} className="flex flex-wrap gap-1.5" data-kanban-switcher="">
          {columns.map((col) => {
            const n = (byColumn.get(col.key) ?? []).length;
            const on = col.key === shownCol;
            const dot = col.indicator ? KANBAN_INDICATOR_COLORS[col.indicator] ?? col.indicator : undefined;
            return (
              <button key={col.key} type="button" role="tab" aria-selected={on} aria-controls={`sf-kanban-col-${col.key}`} onClick={() => setActiveCol(col.key)} data-column-tab={col.key}
                className={cn("inline-flex min-h-11 max-w-full items-center gap-1.5 rounded-full border px-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  on ? "border-primary bg-primary/10 font-medium" : "border-border hover:bg-accent")}>
                {dot && <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: dot }} aria-hidden="true" />}
                <span className="truncate">{loc(col.label, language)}</span>
                <Badge variant="secondary" className="font-normal">{n}</Badge>
              </button>
            );
          })}
        </div>
      )}
      <div className={cn("flex gap-3 pb-2", phone ? "touch-pan-y" : "overflow-x-auto")} role="list" aria-label={t("kanbanBoardLabel")} aria-busy={loading || undefined} data-testid="sf-kanban"
        data-layout={phone ? "single-column" : "columns"}
        onTouchStart={phone ? (e) => { const t0 = e.touches[0]; swipe.current = t0 ? { x: t0.clientX, y: t0.clientY } : null; } : undefined}
        onTouchEnd={phone ? (e) => {
          const s0 = swipe.current; swipe.current = null; const t1 = e.changedTouches[0];
          if (!s0 || !t1) return;
          const dx = t1.clientX - s0.x, dy = t1.clientY - s0.y;
          if (Math.abs(dx) < 60 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
          // swipe towards the start = the next column (reading direction)
          step((dx < 0) !== (direction === "rtl"));
        } : undefined}>
        {(phone ? columns.filter((c) => c.key === shownCol) : columns).map((col) => {
          const cards = byColumn.get(col.key) ?? [];
          const label = loc(col.label, language);
          const dot = col.indicator ? KANBAN_INDICATOR_COLORS[col.indicator] ?? col.indicator : undefined;
          return (
            <section key={col.key} role={phone ? "tabpanel" : "listitem"} id={phone ? `sf-kanban-col-${col.key}` : undefined} aria-label={label} data-column={col.key}
              className={cn("flex flex-col", phone ? "w-full min-w-0" : "w-72 shrink-0", " rounded-2xl border border-border bg-muted/40 p-2", over === col.key && "ring-2 ring-primary")}
              onDragOver={(e) => { if (dragKey.current) { e.preventDefault(); setOver(col.key); } }}
              onDragLeave={() => setOver((o) => (o === col.key ? null : o))}
              onDrop={(e) => {
                e.preventDefault(); setOver(null);
                const k = dragKey.current ?? e.dataTransfer?.getData("text/plain");
                dragKey.current = null;
                const row = rows.find((r) => rowKey(r) === k);
                if (!row) return;
                const onCard = (e.target as HTMLElement).closest?.("[data-card-key]")?.getAttribute("data-card-key");
                const idx = onCard ? cards.filter((r) => rowKey(r) !== k).findIndex((r) => rowKey(r) === onCard) : -1;
                move(row, col.key, idx >= 0 ? idx : undefined);
              }}>
              <header className="flex items-center gap-2 px-1 pb-2">
                {dot && <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: dot }} aria-hidden="true" />}
                <h3 className="truncate text-sm font-semibold">{label}</h3>
                <Badge variant="secondary" className="ms-auto font-normal" aria-label={tn("kanbanCardCount", cards.length)}>{cards.length}</Badge>
              </header>
              <ul className="flex min-h-[3rem] flex-col gap-2" aria-label={label}>
                {loading && !rows.length
                  ? [0, 1].map((i) => <li key={i}><Skeleton className="h-16 w-full rounded-xl" /></li>)
                  : cards.length === 0
                    ? <li className="px-1 py-3 text-center text-xs text-muted-foreground">{t("kanbanEmptyColumn")}</li>
                    : cards.map((row) => {
                      const key = rowKey(row);
                      const name = title(row) || key;
                      const movable = canMove(row);
                      return (
                        <li key={key} data-card-key={key} draggable={movable && !phone} aria-busy={pending[key] ? true : undefined}
                          onDragStart={(e) => { dragKey.current = key; try { e.dataTransfer?.setData("text/plain", key); } catch { /* jsdom */ } }}
                          onDragEnd={() => { dragKey.current = null; setOver(null); }}>
                          <Card className={cn("flex items-start gap-1.5 p-2.5", pending[key] && "opacity-60")}>
                            {movable && !phone && <GripVertical className="mt-0.5 h-4 w-4 shrink-0 cursor-grab text-muted-foreground" aria-hidden="true" />}
                            <button type="button" className="min-w-0 flex-1 rounded-sm text-start focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                              onClick={() => onOpen?.(row)} onKeyDown={(e) => onCardKey(e, row)} aria-keyshortcuts={movable ? "Alt+ArrowLeft Alt+ArrowRight Alt+ArrowUp Alt+ArrowDown" : undefined}>
                              <div className="truncate text-sm font-medium" title={name}>{name}</div>
                              {renderCard && <div className="mt-1 text-xs text-muted-foreground">{renderCard(row)}</div>}
                            </button>
                            {movable && targetsOf(row).length > 0 && (
                              <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                  <Button variant="ghost" size="icon" className={cn("shrink-0", phone ? "h-11 w-11" : "h-6 w-6")} aria-label={t("kanbanMoveCard").replace("{title}", name)}><ArrowRightLeft className="size-4" /></Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end">
                                  <DropdownMenuLabel>{t("kanbanMoveTo")}</DropdownMenuLabel>
                                  <DropdownMenuSeparator />
                                  {targetsOf(row).map((c) => {
                                    const no = refusal(row, c.key);
                                    return (
                                      <DropdownMenuItem key={c.key} data-move-to={c.key} disabled={no !== null} title={no || undefined} onSelect={() => move(row, c.key)}>
                                        <span className="truncate">{loc(c.label, language)}</span>
                                        {no ? <span className="ms-2 truncate text-xs text-muted-foreground">{no}</span> : null}
                                      </DropdownMenuItem>
                                    );
                                  })}
                                </DropdownMenuContent>
                              </DropdownMenu>
                            )}
                          </Card>
                        </li>
                      );
                    })}
              </ul>
              {onAddCard && (
                <Button variant="ghost" size="sm" className="mt-2 justify-start gap-1.5 text-muted-foreground" onClick={() => onAddCard(col.key)}>
                  <Plus className="h-4 w-4" /> {t("kanbanAddCard")}
                </Button>
              )}
            </section>
          );
        })}
      </div>
      <p className="sr-only" role="status" aria-live="polite" data-testid="sf-kanban-status">{announce}</p>
    </div>
  );
}
