// Vendored from @solvfast/design-system v0.3.0 (92fc1cd) frontend/src/components/ui/badge.tsx — see VENDORED.md.
import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "../lib/cn"

const badgeVariants = cva(
  "inline-flex max-w-full shrink-0 items-center rounded-md border [overflow-wrap:anywhere] [td_&]:[overflow-wrap:break-word] px-2.5 py-0.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2",
  {
    variants: {
      variant: {
        default:
          "border-transparent bg-primary text-primary-foreground shadow hover:bg-primary/80",
        secondary:
          "sf-glass sf-glass--sm text-secondary-foreground",
        destructive:
          "border-transparent bg-destructive text-destructive-foreground shadow hover:bg-destructive/80",
        outline: "sf-glass sf-glass--sm text-foreground",
        brand: "border-transparent bg-primary/12 text-primary",
        success: "border-transparent bg-success/15 text-[color-mix(in_oklab,hsl(var(--success))_45%,hsl(var(--foreground)))]", // Run 1 D-64: ≥ 4.5:1 on the tint
        warning: "border-transparent bg-warning/15 text-[color-mix(in_oklab,hsl(var(--warning))_45%,hsl(var(--foreground)))]", // Run 1 D-64: ≥ 4.5:1 on the tint
        info: "border-transparent bg-info/15 text-[color-mix(in_oklab,hsl(var(--info))_45%,hsl(var(--foreground)))]", // Run 1 D-64: ≥ 4.5:1 on the tint
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  )
}

export { Badge, badgeVariants }
