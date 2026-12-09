/**
 * 0.12.0-record.5 (dedup rows 21 phase 1 / 22): the field designers' shared parts — one implementation for the Sayr
 * field designer (FieldDesigner / FieldInspector) and the form builder (FormBuilder / FormFieldInspector); 0.12.0 final:
 * also the wizard rows (WizardToggle, the field designer's switch, the form builder's switches) and the panel controls. Internal.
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
        <Icon className="size-3.5 text-primary" aria-hidden />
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

/**
 * A labelled control, with an optional hint under it. `tone="property"` (default): an inspector property (small muted
 * label); `tone="panel"`: a panel-level control (section / tab / step title, field set, condition — `text-xs` label,
 * optional required mark). `hintId` ids the hint (point the control's `aria-describedby` at it). 0.12.0 final: also the
 * form builder's TitleInput / TextArea / step condition and the field designer's section / tab / field-set rows.
 */
export function DesignerField({ id, label, hint, hintId, required, tone = "property", children }: {
  id?: string; label: React.ReactNode; hint?: React.ReactNode; hintId?: string; required?: boolean; tone?: "property" | "panel"; children: React.ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className={tone === "panel" ? "text-xs" : "text-[11px] text-muted-foreground"}>{label}{required ? <span className="text-destructive" aria-hidden> *</span> : null}</Label>
      {children}
      {hint && <p id={hintId} className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

/**
 * 0.12.0 final (owner item: designer wizard rows): the bordered switch row — the Wizard mode switch of TypeConfig /
 * FormBuilder (`WizardToggle`) and of the field designer, and the form builder's section / field switches. `description`
 * adds the hint under the label (the switch is described by it); `spaced` is the field designer's spacing (gap-3, the
 * hint 2 px lower); `className` extends the row (the form builder's `mb-3 last:mb-0`); `data-*` go on the row.
 */
export function DesignerSwitchRow({ id: idProp, label, description, descriptionId, spaced, checked, onCheckedChange, className, ...data }: {
  id?: string; label: React.ReactNode; description?: React.ReactNode; descriptionId?: string; spaced?: boolean;
  checked: boolean; onCheckedChange: (on: boolean) => void; className?: string;
} & Record<`data-${string}`, string | undefined>) {
  const own = React.useId();
  const id = idProp ?? own;
  const descId = descriptionId ?? `${id}-desc`;
  const described = description !== undefined;
  const labelNode = <Label htmlFor={id} className="text-xs">{label}</Label>;
  return (
    <div className={`flex items-center justify-between${spaced ? " gap-3" : ""} rounded-lg border border-border p-2.5${className ? ` ${className}` : ""}`} {...data}>
      {described ? <div className={spaced ? "space-y-0.5" : undefined}>{labelNode}<p id={descId} className="text-[11px] text-muted-foreground">{description}</p></div> : labelNode}
      <Switch id={id} aria-describedby={described ? descId : undefined} checked={checked} onCheckedChange={onCheckedChange} />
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
        {onClose ? <button type="button" className="text-muted-foreground hover:text-foreground" aria-label={closeLabel} onClick={onClose}><X className="size-4" aria-hidden /></button> : null}
      </div>
      <div className="max-h-[calc(100dvh-10rem)] overflow-y-auto p-4">{children}</div>
    </div>
  );
}
