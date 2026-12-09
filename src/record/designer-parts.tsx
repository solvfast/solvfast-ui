/**
 * 0.12.0-record.5 (dedup rows 21 phase 1 / 22): the field designers' shared parts — one implementation for the Sayr
 * field designer (FieldDesigner / FieldInspector) and the form builder (FormBuilder / FormFieldInspector). Internal.
 */
import * as React from "react";
import { ChevronDown, X, type LucideIcon } from "lucide-react";
import { Label } from "../primitives/label";
import { Switch } from "../primitives/switch";
import { cn } from "../lib/cn";

/** A collapsible group of properties. `missing` marks a required group (and opens it); `className` adjusts the divider. */
export function DesignerSection({ title, icon: Icon, open: initial, missing, className, dataAttr, children }: {
  title: string; icon: LucideIcon; open?: boolean; missing?: boolean; className?: string;
  /** The form builder marks its groups `data-fb-prop-section`. */
  dataAttr?: string;
  children: React.ReactNode;
}) {
  const [open, setOpen] = React.useState(!!initial || !!missing);
  const id = React.useId();
  return (
    <div className={cn("border-t border-border/40 pt-2 first:border-t-0 first:pt-0", className)} {...(dataAttr ? { [dataAttr]: title } : {})}>
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-controls={id} className="flex w-full items-center gap-2 py-1 text-start">
        <Icon className="h-3.5 w-3.5 text-primary" aria-hidden />
        <span className="flex-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
          {title}{missing && <span className="ms-0.5 text-destructive">*</span>}
        </span>
        <ChevronDown className={cn("h-3.5 w-3.5 text-muted-foreground transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      {open ? <div id={id} className="space-y-3 pb-1 pt-2.5">{children}</div> : null}
    </div>
  );
}

/** A property switch: label at the start, the switch at the end. */
export function DesignerToggle({ id: idProp, label, checked, onChange }: { id?: string; label: string; checked?: boolean; onChange: (v: boolean) => void }) {
  const own = React.useId();
  const id = idProp ?? own;
  return (
    <div className="flex items-center justify-between gap-2">
      <Label htmlFor={id} className="text-xs font-normal">{label}</Label>
      <Switch id={id} checked={!!checked} onCheckedChange={onChange} />
    </div>
  );
}

/** A labelled property control, with an optional hint under it. */
export function DesignerField({ id, label, hint, children }: { id?: string; label: React.ReactNode; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className="text-[11px] text-muted-foreground">{label}</Label>
      {children}
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

/** The side panel: a titled region with an optional action and ✕, its body scrolling under the header. */
export function DesignerPanel({ title, onClose, closeLabel, action, children }: { title: React.ReactNode; onClose?: () => void; closeLabel: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div role="region" aria-label={typeof title === "string" ? title : undefined}>
      <div className="flex items-center gap-2 border-b border-border px-4 py-3">
        <h3 className="min-w-0 flex-1 text-sm font-semibold">{title}</h3>
        {action}
        {onClose ? <button type="button" className="text-muted-foreground hover:text-foreground" aria-label={closeLabel} onClick={onClose}><X className="h-4 w-4" aria-hidden /></button> : null}
      </div>
      <div className="max-h-[calc(100dvh-10rem)] overflow-y-auto p-4">{children}</div>
    </div>
  );
}
