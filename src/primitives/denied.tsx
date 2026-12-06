import * as React from "react";
import { cn } from "../lib/cn";

/**
 * A control the user may not use, shown disabled with the reason. A disabled `Button` has `pointer-events: none`, so
 * its own `title` never shows: this wrapper carries the reason (hover `title`, focusable, `aria-label`-free so the
 * child's label stays) and disables the child element. `reason` falsy = the child as it is.
 */
export function Denied({ reason, children, className }: { reason?: string | false | null; children: React.ReactNode; className?: string }) {
  if (!reason) return <>{children}</>;
  const child = React.isValidElement<{ disabled?: boolean; "aria-disabled"?: boolean; onClick?: unknown }>(children)
    ? React.cloneElement(children, { disabled: true, "aria-disabled": true, onClick: undefined })
    : children;
  return (
    <span className={cn("inline-flex cursor-not-allowed", className)} title={reason} tabIndex={0} data-denied={reason}>
      {child}
    </span>
  );
}
