// Vendored from @solvfast/design-system v0.3.0 (92fc1cd) frontend/src/components/ui/toggle-group.tsx — see VENDORED.md.
"use client"

import * as React from "react"
import * as ToggleGroupPrimitive from "@radix-ui/react-toggle-group"
import { type VariantProps } from "class-variance-authority"

import { cn } from "../lib/cn"
import { toggleVariants } from "./toggle"

type ToggleGroupCtx = VariantProps<typeof toggleVariants> & {
  /** 0.12.0-record.5: the single-choice group's current value (roving tab stop), undefined for `type="multiple"`. */
  single?: { value: string; explicitDir?: "ltr" | "rtl" }
}
const ToggleGroupContext = React.createContext<ToggleGroupCtx>({
  size: "default",
  variant: "default",
})

type ToggleGroupProps = React.ComponentPropsWithoutRef<typeof ToggleGroupPrimitive.Root> & VariantProps<typeof toggleVariants>

/**
 * 0.12.0-record.5 (dedup): `type="single"` is a proper radio group — role radiogroup / radio with aria-checked (Radix),
 * the CHECKED item is the tab stop (roving tabindex), and the arrow keys move AND select, synchronously, wrapping, mirrored
 * in RTL (Left = next), as a native radio group does. Before, the arrows only moved focus (a timer later) and an app had
 * to build its own radios. `type="multiple"` is unchanged. No class or markup change beyond tabindex.
 */
const ToggleGroup = React.forwardRef<React.ElementRef<typeof ToggleGroupPrimitive.Root>, ToggleGroupProps>(
  ({ className, variant, size, children, ...props }, ref) => {
    const single = props.type === "single" ? (props as { value?: string; defaultValue?: string; onValueChange?: (v: string) => void }) : null
    const [inner, setInner] = React.useState<string>(single?.defaultValue ?? "")
    const current = single ? (single.value !== undefined ? single.value : inner) : ""
    const rootProps = single
      ? { ...props, onValueChange: (v: string) => { setInner(v); single.onValueChange?.(v) } } as ToggleGroupProps
      : props
    return (
      <ToggleGroupPrimitive.Root
        ref={ref}
        className={cn("flex items-center justify-center gap-1", className)}
        {...rootProps}
      >
        <ToggleGroupContext.Provider value={{ variant, size, single: single ? { value: current, explicitDir: props.dir } : undefined }}>
          {children}
        </ToggleGroupContext.Provider>
      </ToggleGroupPrimitive.Root>
    )
  },
)

ToggleGroup.displayName = ToggleGroupPrimitive.Root.displayName

const STEP: Record<string, 1 | -1 | "first" | "last"> = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1, Home: "first", End: "last" }

/** Arrow / Home / End in a single-choice group: focus the target radio and select it (before Radix's focus-only move). */
function moveAndSelect(e: React.KeyboardEvent<HTMLElement>, explicitDir?: "ltr" | "rtl") {
  const item = e.currentTarget
  if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || item.getAttribute("role") !== "radio") return
  const group = item.closest<HTMLElement>("[role=radiogroup]")
  if (!group) return
  const orientation = group.getAttribute("aria-orientation") ?? group.getAttribute("data-orientation")
  if ((orientation === "vertical" && (e.key === "ArrowLeft" || e.key === "ArrowRight")) || (orientation === "horizontal" && (e.key === "ArrowUp" || e.key === "ArrowDown"))) return
  let step = STEP[e.key]
  if (step === undefined) return
  const rtl = explicitDir ? explicitDir === "rtl" : group.getAttribute("dir") === "rtl" || (typeof document !== "undefined" && document.documentElement.dir === "rtl")
  if (rtl && (e.key === "ArrowLeft" || e.key === "ArrowRight")) step = step === 1 ? -1 : 1
  const radios = [...group.querySelectorAll<HTMLElement>("[role=radio]")].filter((r) => r.closest("[role=radiogroup]") === group && !(r as HTMLButtonElement).disabled)
  if (!radios.length) return
  e.preventDefault() // Radix's roving handler stands down (composeEventHandlers checks defaultPrevented)
  const i = radios.indexOf(item)
  const next = step === "first" ? radios[0] : step === "last" ? radios[radios.length - 1] : radios[(i + step + radios.length) % radios.length]
  next.focus()
  if (next.getAttribute("aria-checked") !== "true") next.click()
}

const ToggleGroupItem = React.forwardRef<
  React.ElementRef<typeof ToggleGroupPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof ToggleGroupPrimitive.Item> &
    VariantProps<typeof toggleVariants>
>(({ className, children, variant, size, onKeyDown, tabIndex, ...props }, ref) => {
  const context = React.useContext(ToggleGroupContext)
  const single = context.single
  // roving tab stop on the checked radio (nothing checked: Radix's own tab stop)
  const tab = tabIndex ?? (single && single.value ? (single.value === props.value ? 0 : -1) : undefined)

  return (
    <ToggleGroupPrimitive.Item
      ref={ref}
      className={cn(
        toggleVariants({
          variant: context.variant || variant,
          size: context.size || size,
        }),
        className
      )}
      {...props}
      {...(tab !== undefined ? { tabIndex: tab } : {})}
      onKeyDown={(e) => { onKeyDown?.(e); if (single) moveAndSelect(e, single.explicitDir) }}
    >
      {children}
    </ToggleGroupPrimitive.Item>
  )
})

ToggleGroupItem.displayName = ToggleGroupPrimitive.Item.displayName

export { ToggleGroup, ToggleGroupItem }
