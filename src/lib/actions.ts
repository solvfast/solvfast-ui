/**
 * Action visibility (0.11.0 final acceptance, owner task §5.2): the one generic, framework-free filter every action
 * surface of the core package runs BEFORE it draws its container — header buttons / overflow ⋯ menus, record menus,
 * row / card menus, bulk bars, mobile sheets. The Frappe-aware layer (`@solvfast/ui/frappe` `onlyPermitted`,
 * `permitted`) decides `permitted`; this file only drops what must not be drawn.
 *
 * Rules (fail closed):
 *  - an item with `hidden: true` is dropped;
 *  - an item that carries a `permitted` key is kept only when it is exactly `true` (`false`, `null`, `undefined`,
 *    "unknown", a loading state… ⇒ dropped). An item with no `permitted` key is not permission-gated here (its host
 *    already resolved it);
 *  - a group (`items` / `children` array) is filtered recursively and dropped when nothing visible is left;
 *  - separators (`type: "separator"` or `separator: true`) are dropped at the start, at the end and when doubled;
 *    a `separatorBefore` flag on the first visible item is cleared (a separator never opens a menu);
 *  - business-prerequisite unavailability is NOT a reason to drop: `disabled` items stay (visible + disabled with
 *    their reason, owner task §5.3).
 * The input is never mutated; kept items are returned as-is unless a flag had to change.
 */

/** The fields `visibleActions` reads. Any action shape with (some of) these keys works. */
export interface ActionVisibility {
  hidden?: boolean | null;
  /** The effective permission for this action: only `true` shows it. Leave the key out when not permission-gated. */
  permitted?: boolean | null | "unknown";
  /** An explicit separator entry. */
  type?: string;
  separator?: boolean;
  /** Draw a separator before this item (HeaderAction, UserMenu style). */
  separatorBefore?: boolean;
  /** A group / submenu. */
  items?: readonly unknown[];
  children?: unknown;
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object";

/** Whether `item` is an explicit separator entry. */
export function isActionSeparator(item: unknown): boolean {
  return isObj(item) && (item.type === "separator" || item.separator === true);
}

/** Whether one item (not a separator, groups not descended) may be drawn: not hidden, and permitted when gated. */
export function isActionAllowed(item: unknown): boolean {
  if (!isObj(item)) return false;
  if (item.hidden === true) return false;
  if ("permitted" in item && item.permitted !== true) return false;
  return true;
}

const groupKey = (item: Record<string, unknown>): "items" | "children" | null =>
  Array.isArray(item.items) ? "items" : Array.isArray(item.children) ? "children" : null;

/**
 * The items that may be drawn, in order: hidden / unpermitted / unknown-permission items removed, empty groups
 * removed, separators normalised (no leading, trailing or doubled separator).
 */
export function visibleActions<T>(items: readonly T[] | null | undefined): T[] {
  if (!items?.length) return [];
  const kept: T[] = [];
  for (const raw of items) {
    if (isActionSeparator(raw)) {
      if (!isObj(raw) || raw.hidden === true) continue;
      if (kept.length && !isActionSeparator(kept[kept.length - 1])) kept.push(raw);
      continue;
    }
    if (!isActionAllowed(raw)) continue;
    const item = raw as unknown as Record<string, unknown>;
    const key = groupKey(item);
    if (key) {
      const inner = visibleActions(item[key] as readonly unknown[]);
      if (!inner.some((x) => !isActionSeparator(x))) continue;
      const same = inner.length === (item[key] as unknown[]).length && inner.every((x, i) => x === (item[key] as unknown[])[i]);
      kept.push(same ? raw : ({ ...item, [key]: inner } as unknown as T));
      continue;
    }
    kept.push(raw);
  }
  while (kept.length && isActionSeparator(kept[kept.length - 1])) kept.pop();
  const first = kept[0];
  if (isObj(first) && first.separatorBefore === true) kept[0] = { ...first, separatorBefore: false } as unknown as T;
  return kept;
}

/** Whether at least one action would be drawn — use it to decide whether a trigger / group / bar exists at all. */
export function hasVisibleActions(items: readonly unknown[] | null | undefined): boolean {
  if (!items?.length) return false;
  for (const raw of items) {
    if (isActionSeparator(raw) || !isActionAllowed(raw)) continue;
    const item = raw as Record<string, unknown>;
    const key = groupKey(item);
    if (key ? hasVisibleActions(item[key] as readonly unknown[]) : true) return true;
  }
  return false;
}
