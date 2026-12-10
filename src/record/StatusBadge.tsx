import * as React from "react";
import { cn } from "../lib/cn";
import { STATUS_DOT_TONE, resolveStatusColor, statusColorStyles } from "../primitives/status-dot";

/** Dot classes: the status-dot tones (STATUS_DOT_TONE) in the record's vocabulary, plus brand. 0.12.0 final (dedup). */
const DOT: Record<string, string> = {
  neutral: STATUS_DOT_TONE.default, success: STATUS_DOT_TONE.success, warning: STATUS_DOT_TONE.warning,
  danger: STATUS_DOT_TONE.destructive, info: STATUS_DOT_TONE.info, brand: "bg-primary",
};
/** Run 1 (D-64): the tinted pills' text is the tone mixed with the foreground (as a configured colour's), so it reads at
 *  ≥ 4.5:1 on its tint in light and dark (was 1.7–3.4:1 for success / warning / info / danger in light). The ONE tone →
 *  tinted-pill map: Timeline status entries use it too (0.12 final, dedup "Status pill classes"). Module-internal export. */
export const PILL: Record<string, string> = {
  neutral: "bg-muted text-muted-foreground",
  success: "bg-success/15 text-[color-mix(in_oklab,hsl(var(--success))_45%,hsl(var(--foreground)))]",
  warning: "bg-warning/15 text-[color-mix(in_oklab,hsl(var(--warning))_45%,hsl(var(--foreground)))]",
  danger: "bg-destructive/15 text-[color-mix(in_oklab,hsl(var(--destructive))_45%,hsl(var(--foreground)))]",
  info: "bg-info/15 text-[color-mix(in_oklab,hsl(var(--info))_45%,hsl(var(--foreground)))]",
  // 0.12.0 final: `bg-primary/12` is not on Tailwind's opacity scale and generated no rule (the brand pill had no tint);
  // the arbitrary `/[0.12]` modifier generates the intended 12% brand tint.
  brand: "bg-primary/[0.12] text-[color-mix(in_oklab,hsl(var(--primary))_45%,hsl(var(--foreground)))]",
};

export interface StatusBadgeProps {
  label: React.ReactNode;
  tone?: import("./types").Tone;
  /**
   * P35 (G17): a configured colour that overrides `tone` — any CSS colour (`#3b82f6`, `rgb(…)`, `var(--x)`) or a
   * palette token (`STATUS_PALETTE`: `violet`, `teal`, `sky`, `success`, …). The pill text is the colour mixed with the
   * theme's foreground, so it stays readable in light and dark. `tone` still sets `data-tone`.
   */
  color?: string | null;
  /** "pill" (default) = tinted chip with a dot; "dot" = dot + plain label. */
  variant?: "pill" | "dot";
  className?: string;
  title?: string;
  /** 0.12.0 final: `data-*` attributes are written on the chip (e.g. the form's `data-form-indicator`). */
  [data: `data-${string}`]: string | undefined;
}

/** Status chip. The colour is a semantic tone or a configured colour (never the only carrier: the label is always shown). */
export function StatusBadge({ label, tone = "neutral", color, variant = "pill", className, title, ...data }: StatusBadgeProps) {
  const custom = statusColorStyles(color);
  return (
    <span
      {...data}
      title={title}
      data-tone={tone}
      data-color={custom ? resolveStatusColor(color) : undefined}
      style={custom && variant === "pill" ? custom.pill : undefined}
      className={cn("inline-flex max-w-full items-center gap-1.5 text-xs font-medium",
        variant === "pill" ? cn("rounded-full px-2.5 py-0.5", !custom && PILL[tone]) : "text-foreground", className)}
    >
      <span aria-hidden className={cn("h-1.5 w-1.5 shrink-0 rounded-full", !custom && DOT[tone])} style={custom?.dot} />
      <span className="truncate">{label}</span>
    </span>
  );
}
