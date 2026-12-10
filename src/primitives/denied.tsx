import * as React from "react";
import { cn } from "../lib/cn";

/**
 * A control the user may not use, shown disabled with the reason. A disabled `Button` has `pointer-events: none`, so
 * its own `title` never shows: this wrapper carries the reason (hover `title`, focusable, `aria-label`-free so the
 * child's label stays) and disables the child element. `reason` falsy = the child as it is.
 * 0.12.0-rc.1 (acceptance A1): a `title` is not exposed reliably to assistive technology, so the reason is also a
 * visually hidden text that is the disabled child's accessible description (`aria-describedby`) — nothing visible changes.
 */
export function Denied({ reason, children, className }: { reason?: string | false | null; children: React.ReactNode; className?: string }) {
  const id = React.useId();
  if (!reason) return <>{children}</>;
  const reasonId = `${id}-reason`;
  const child = React.isValidElement<{ disabled?: boolean; "aria-disabled"?: boolean; "aria-describedby"?: string; onClick?: unknown }>(children)
    ? React.cloneElement(children, {
      disabled: true, "aria-disabled": true, onClick: undefined,
      "aria-describedby": [children.props["aria-describedby"], reasonId].filter(Boolean).join(" "),
    })
    : children;
  return (
    <span className={cn("inline-flex cursor-not-allowed", className)} title={reason} tabIndex={0} data-denied={reason}>
      {child}
      <span id={reasonId} className="sr-only" data-denied-reason="">{reason}</span>
    </span>
  );
}
