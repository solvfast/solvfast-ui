// Vendored from @solvfast/design-system v0.3.0 (92fc1cd) frontend/src/components/ui/sheet.tsx — see VENDORED.md.
"use client"

import * as React from "react"
import { useReturnFocus, type ReturnFocusTarget } from "./focus-return"
import * as SheetPrimitive from "@radix-ui/react-dialog"
import { cva, type VariantProps } from "class-variance-authority"
import { X } from "lucide-react"

import { cn } from "../lib/cn"
import { useAgentSurface, useComposedRefs } from "../agent/hooks"
import { useLocale, usePortalContainer } from "../theme/ThemeProvider"
import { useIsPhone } from "../theme/breakpoints"
import { compose, usePhoneSheet } from "./phone-sheet"

const Sheet = SheetPrimitive.Root

const SheetTrigger = SheetPrimitive.Trigger

const SheetClose = SheetPrimitive.Close

const SheetPortal = (props: React.ComponentPropsWithoutRef<typeof SheetPrimitive.Portal>) => (
  <SheetPrimitive.Portal container={usePortalContainer()} {...props} />
)

const SheetOverlay = React.forwardRef<
  React.ElementRef<typeof SheetPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof SheetPrimitive.Overlay>
>(({ className, ...props }, ref) => (
  <SheetPrimitive.Overlay
    className={cn(
      "fixed inset-0 z-50 sf-glass-overlay  data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
      className
    )}
    {...props}
    ref={ref}
  />
))
SheetOverlay.displayName = SheetPrimitive.Overlay.displayName

const sheetVariants = cva(
  "!fixed z-50 gap-4 sf-glass-pane sf-glass-pane--airy rounded-[20px] p-6 transition ease-in-out data-[state=closed]:duration-300 data-[state=open]:duration-500 data-[state=open]:animate-in data-[state=closed]:animate-out",
  {
    variants: {
      side: {
        top: "inset-x-0 top-0 border-b data-[state=closed]:slide-out-to-top data-[state=open]:slide-in-from-top",
        // 0.11.0-rc.4 (R3): a real bottom sheet — drag handle, rounded top only, safe-area padding, height capped to the
        // visible viewport (above the virtual keyboard), scrolls inside (`sf-bottom-sheet`, sf-components.css)
        bottom:
          "sf-bottom-sheet inset-x-0 bottom-0 border-t data-[state=closed]:slide-out-to-bottom data-[state=open]:slide-in-from-bottom",
        // 0.11.0-rc.4 (R3): `start`/`end` anchoring already followed the direction; the slide now does too (RTL)
        left: "inset-y-0 start-0 h-full w-3/4 border-e data-[state=closed]:slide-out-to-left data-[state=open]:slide-in-from-left rtl:data-[state=closed]:slide-out-to-right rtl:data-[state=open]:slide-in-from-right sm:max-w-sm",
        right:
          "inset-y-0 end-0 h-full w-3/4 border-s data-[state=closed]:slide-out-to-right data-[state=open]:slide-in-from-right rtl:data-[state=closed]:slide-out-to-left rtl:data-[state=open]:slide-in-from-left sm:max-w-sm",
      },
    },
    defaultVariants: {
      side: "right",
    },
  }
)

interface SheetContentProps
  extends React.ComponentPropsWithoutRef<typeof SheetPrimitive.Content>,
    VariantProps<typeof sheetVariants> {
  /** Where focus goes when the sheet closes (Run 1 B-42). Default: the element that opened it. */
  returnFocus?: ReturnFocusTarget
  /** 0.11.0-rc.4 (R3): the side used below 768 px (e.g. a desktop side panel that becomes a bottom sheet on phones:
   *  `side="right" phoneSide="bottom"`). Default: `side` at every width. */
  phoneSide?: "top" | "bottom" | "left" | "right"
}

const SheetContent = React.forwardRef<
  React.ElementRef<typeof SheetPrimitive.Content>,
  SheetContentProps
>(({ side = "right", phoneSide, className, children, returnFocus, onOpenAutoFocus, onCloseAutoFocus, onPointerDown, onPointerMove, onPointerUp, onPointerCancel, onFocus, ...props }, ref) => {
  const focus = useReturnFocus({ returnFocus, onOpenAutoFocus, onCloseAutoFocus })
  const { t } = useLocale()
  const isPhone = useIsPhone()
  const effective = (isPhone && phoneSide) || side || "right"
  const bottom = effective === "bottom"
  const sheet = usePhoneSheet({ presentation: bottom ? "sheet" : "dialog" })
  const agentMerged = useComposedRefs(ref, useAgentSurface("drawer") as React.Ref<HTMLDivElement>)
  return (
  <SheetPortal>
    <SheetOverlay />
    <SheetPrimitive.Content
      ref={agentMerged}
      className={cn(sheetVariants({ side: effective }), className)}
      data-side={phoneSide ? effective : undefined}
      onPointerDown={compose(onPointerDown, sheet.onPointerDown)}
      onPointerMove={compose(onPointerMove, sheet.onPointerMove)}
      onPointerUp={compose(onPointerUp, sheet.onPointerUp)}
      onPointerCancel={compose(onPointerCancel, sheet.onPointerCancel)}
      onFocus={compose(onFocus, sheet.onFocus)}
      {...focus}
      {...props}
    >
      <SheetPrimitive.Close className="sf-dialog-close absolute end-4 top-4 rounded-sm opacity-70 ring-offset-background transition-opacity hover:opacity-100 focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 disabled:pointer-events-none data-[state=open]:bg-secondary">
        <X className="h-4 w-4" />
        <span className="sr-only">{t("close")}</span>
      </SheetPrimitive.Close>
      {children}
    </SheetPrimitive.Content>
  </SheetPortal>
  )
})
SheetContent.displayName = SheetPrimitive.Content.displayName

const SheetHeader = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn(
      "flex flex-col space-y-2 text-center sm:text-start",
      className
    )}
    {...props}
  />
)
SheetHeader.displayName = "SheetHeader"

const SheetFooter = ({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) => (
  <div
    className={cn(
      "flex flex-col-reverse sm:flex-row sm:justify-end sm:space-x-2 rtl:sm:space-x-reverse",
      className
    )}
    {...props}
  />
)
SheetFooter.displayName = "SheetFooter"

const SheetTitle = React.forwardRef<
  React.ElementRef<typeof SheetPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof SheetPrimitive.Title>
>(({ className, ...props }, ref) => (
  <SheetPrimitive.Title
    ref={ref}
    className={cn("text-lg font-semibold text-foreground", className)}
    {...props}
  />
))
SheetTitle.displayName = SheetPrimitive.Title.displayName

const SheetDescription = React.forwardRef<
  React.ElementRef<typeof SheetPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof SheetPrimitive.Description>
>(({ className, ...props }, ref) => (
  <SheetPrimitive.Description
    ref={ref}
    className={cn("text-sm text-muted-foreground", className)}
    {...props}
  />
))
SheetDescription.displayName = SheetPrimitive.Description.displayName

export {
  Sheet,
  SheetPortal,
  SheetOverlay,
  SheetTrigger,
  SheetClose,
  SheetContent,
  SheetHeader,
  SheetFooter,
  SheetTitle,
  SheetDescription,
}
