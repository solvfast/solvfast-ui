// Vendored from @solvfast/design-system v0.3.0 (92fc1cd) frontend/src/components/ui/button.tsx — see VENDORED.md.
import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"
import { Loader2 } from "lucide-react"

import { cn } from "../lib/cn"
import { useAgentActionRef, useComposedRefs } from "../agent/hooks"

/**
 * SOLV FAST premium Button — enterprise-grade (Linear/Stripe/Vercel quality).
 * Package subset: only the variants and sizes Sear uses (VENDORED.md).
 * Motion: hover 180ms (lift 1px + ~5% brightness + elevation), pressed 120ms (scale 0.98, no shadow),
 * focus 2px offset ring. All colors via semantic tokens; light/dark aware. RTL-safe (logical gap).
 * Package: `sf-button` marks every button built from these variants so the glass variants keep 180/120 ms over the
 * glass engine's own timings (styles/src/sf-fixes.css).
 * 0.12 icon standard: a glyph inside a Button defaults to 16 px through a ZERO-specificity rule (`:where(.…) svg`), so an
 * icon's own size class (`size-3.5`, `sf-icon-sm`, `h-5 w-5` …) always wins — until 0.11 `[&_svg]:size-4` (0,1,1)
 * overrode it.
 */
const buttonVariants = cva(
  "sf-button group relative inline-flex select-none items-center justify-center gap-2 whitespace-nowrap font-semibold transition-all duration-180 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 disabled:shadow-none disabled:!translate-y-0 active:duration-120 [&_svg]:pointer-events-none [:where(&)_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        // Colour-cast LIQUID glass — the glass borrows the semantic hue (DS .glass--action/etc).
        // Text is an accent+ink mix (never white on tinted glass — DS contrast rule).
        // Primary — solid brand fill: shade-700 background + shade-50 text (Violet in Light, Flame in Dark)
        // via theme-aware --btn-primary-* tokens. Keeps glass--interactive for the hover-lift / press-compress.
        default:
          "sf-glass sf-glass--interactive !bg-[--btn-primary-bg] !text-[--btn-primary-fg]",
        // Tonal/outlined — derives from the active theme primary (Violet in Light, Flame in Dark).
        // Surface stays neutral so it never competes with the filled primary.
        // Surface buttons — liquid Glass DS material (.glass = 8-layer bevel + backdrop).
        // .glass--interactive handles hover-lift + press-compress; text stays readable.
        secondary:
          "sf-glass sf-glass--interactive text-[hsl(var(--primary))]",
        outline:
          "sf-glass sf-glass--interactive text-foreground",
        ghost: "sf-glass sf-glass--interactive sf-glass--clear text-foreground",
        // AI-only: animated brand-gradient outline. Reserve for AI actions (generate, assistant, enhance).
        "ai-outline":
          "sf-btn-ai-outline hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98]",
        // Text-only action — used internally by Calendar's day buttons (calendar.tsx), so it stays.
        text: "text-foreground hover:text-primary active:scale-[0.98]",
        // Destructive — solid red-700 fill + white text (one shared variant; matches the Danger swatch).
        destructive:
          "sf-glass sf-glass--interactive !bg-[#b91c1c] !text-white",
      },
      size: {
        xs: "h-7 gap-1.5 px-2.5 text-xs",
        sm: "h-8 px-3 text-sm",
        default: "h-10 px-4 text-sm",
        icon: "size-10",
        "icon-sm": "size-8",
      },
      shape: {
        square: "rounded-full",
      },
      fullWidth: { true: "w-full", false: "" },
    },
    // 0.12 icon standard: `sf-icon-button` marks an icon-only button (the stable hook). On a coarse pointer it keeps its
    // visible size and gets an invisible 44 × 44 hit area plus the spacing that keeps hit areas apart
    // (styles/src/sf-components.css). Give the same class to any other icon-only control. Not on `text`: that variant
    // is Calendar's day cell (a date, sized by the grid's --cell-size), not an icon button.
    compoundVariants: [
      { size: ["icon", "icon-sm"], variant: ["default", "secondary", "outline", "ghost", "ai-outline", "destructive"], className: "sf-icon-button" },
    ],
    defaultVariants: {
      variant: "default",
      size: "default",
      shape: "square",
      fullWidth: false,
    },
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
  loading?: boolean
  /** 0.13.0 AI Copilot layer: registers the button under this id, so the assistant's `click_action` may press it
   *  (`data-agent-id` too). Without it the agent can never press the button. */
  agentAction?: string
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, shape, fullWidth, asChild = false, loading = false, disabled, children, agentAction, ...props }, ref) => {
    const Comp = asChild ? Slot : "button"
    const agentRef = useAgentActionRef(agentAction)
    const merged = useComposedRefs(ref, agentRef as React.Ref<HTMLButtonElement>)
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, shape, fullWidth, className }))}
        ref={merged}
        data-agent-id={agentAction}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        {...props}
      >
        {asChild ? (
          children
        ) : (
          <>
            {loading && variant !== "ai-outline" && <Loader2 className="animate-spin" aria-hidden />}
            {children}
          </>
        )}
      </Comp>
    )
  }
)
Button.displayName = "Button"

export { Button, buttonVariants }
