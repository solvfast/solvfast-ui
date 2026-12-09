/**
 * 0.12.0 final (dedup "Not saved badge x3"): the ONE "Not saved" chip. Every surface that says a record has unsaved
 * changes draws this: the core edit session's header pill (RecordNotSavedPill), the Frappe record header and section
 * headings (FrappeNotSavedBadge), the standalone form's toolbar (FrappeFormView) and the family "new record" header.
 * The look is a parameter whose defaults reproduce each former call site byte for byte (record.5 visuals frozen):
 *  - `look="badge"` (default): the Frappe chip — Badge warning (rounded-md, semibold, no dot); `size="sm"` is the
 *    section heading's compact size; `colour` paints it with a Desk colour through the themed palette (the form toolbar's
 *    orange) and writes `data-color`.
 *  - `look="pill"`: the core record header's StatusBadge pill (rounded-full, dot, medium).
 * Internal (not exported from the package root); the public names stay RecordNotSavedPill / FrappeNotSavedBadge.
 */
import * as React from "react";
import { Badge } from "../primitives/badge";
import { statusColorStyles } from "../primitives/status-dot";
import { StatusBadge } from "./StatusBadge";

export type NotSavedChipProps = {
  label: React.ReactNode;
  look?: "badge" | "pill";
  /** Badge look: the section heading's compact size. */
  size?: "sm";
  /** Badge look: a Desk colour name (e.g. "orange") painted through the themed palette; also written as `data-color`. */
  colour?: string;
  className?: string;
} & Record<`data-${string}`, string | undefined>;

const SM = "h-5 px-1.5 text-[10px]";

export function NotSavedChip({ label, look = "badge", size, colour, className, ...data }: NotSavedChipProps) {
  if (look === "pill") return <StatusBadge tone="warning" label={label} className={className} />;
  const cls = size === "sm" ? (className ? `${SM} ${className}` : SM) : className;
  const style = colour ? statusColorStyles(colour)?.pill : undefined;
  return <Badge variant="warning" className={cls} style={style} {...(colour ? { "data-color": colour } : {})} {...data}>{label}</Badge>;
}
