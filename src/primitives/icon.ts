/**
 * 0.12 icon standard — the icon size scale. Use the class (or the px value for an API that takes a number) instead of
 * ad-hoc `h-3.5 w-3.5` spellings:
 *   xs 12 — inline meta, sort carets
 *   sm 14 — rail / section headings, field status adornments, header fact icons
 *   md 16 — the default: buttons, menus, toolbars, nav, field adornments, dialog close
 *   lg 20 — phone bottom nav, empty-state inline
 *   xl 24 — record header icon, avatar glyph
 * The classes are defined in the package stylesheet (theme.css / full.css) on the CSS custom properties
 * `--sf-icon-xs` … `--sf-icon-xl`. A glyph's size never depends on the pointer or the viewport. Inside Button,
 * DropdownMenuItem and DropdownMenuSubTrigger an icon without a size class is 16 px; a size class on the icon always wins.
 * An icon-only control carries `ICON_BUTTON_CLASS` (Button `size="icon"` / `"icon-sm"` sets it): on a touch screen it keeps
 * its visible size and gets an invisible 44 × 44 px hit area.
 */
export const ICON_SIZE = { xs: 12, sm: 14, md: 16, lg: 20, xl: 24 } as const;
export type IconSize = keyof typeof ICON_SIZE;
/** Literal class names (kept literal: the stylesheet build keeps only `sf-` classes it finds in the source). */
export const ICON_CLASS: Record<IconSize, string> = {
  xs: "sf-icon-xs",
  sm: "sf-icon-sm",
  md: "sf-icon-md",
  lg: "sf-icon-lg",
  xl: "sf-icon-xl",
};
/** The hook of an icon-only control (touch: visible size kept, invisible 44 × 44 hit area, hit areas kept apart). */
export const ICON_BUTTON_CLASS = "sf-icon-button";
