/**
 * Small pieces of the canonical Form View page: a labelled single choice and a prop toggle with 44 px targets on phones
 * and coarse pointers, the standalone-field demo under FrappeLocalForm (no server), and the host's leave prompt
 * (UnsavedChangesDialog) driven by FrappeForm's onDirtyChange. All real package components.
 */
import * as React from "react";
import { Check } from "lucide-react";
import { Toggle, ToggleGroup, ToggleGroupItem, cn } from "@ui";
import { FrappeField, FrappeLocalForm, UnsavedChangesDialog, type FrappeDocField, type LocalLinkSource } from "@ui/frappe";
import { l, useTr, type L } from "../../../i18n";

const TARGET = "max-md:min-h-11 [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11";

/** A labelled single choice (radio semantics through the DS ToggleGroup). */
export function Choice<V extends string>({ legend, value, onChange, options, testId, className }: {
  legend: L; value: V; onChange: (v: V) => void; options: { value: V; label: L }[]; testId?: string; className?: string;
}) {
  const tr = useTr();
  return (
    <div className={cn("flex min-w-0 flex-wrap items-center gap-2", className)} data-testid={testId}>
      <span className="text-xs font-medium text-muted-foreground">{tr(legend)}</span>
      <ToggleGroup type="single" value={value} onValueChange={(v) => { if (v) onChange(v as V); }} aria-label={tr(legend)} className="flex-wrap justify-start">
        {options.map((o) => <ToggleGroupItem key={o.value} value={o.value} size="sm" className={cn("px-2.5 max-md:px-3", TARGET)}>{tr(o.label)}</ToggleGroupItem>)}
      </ToggleGroup>
    </div>
  );
}

/** One boolean prop of the canonical component: a pressed / not-pressed button named after the prop. */
export function PropToggle({ prop, label, pressed, onChange, hint }: { prop: string; label?: L; pressed: boolean; onChange: (v: boolean) => void; hint?: L }) {
  const tr = useTr();
  return (
    <Toggle size="sm" variant="outline" pressed={pressed} onPressedChange={onChange} data-prop-toggle={prop} title={hint ? tr(hint) : undefined}
      className={cn("gap-1.5 px-2.5 text-xs data-[state=on]:border-primary data-[state=on]:bg-primary/10", TARGET)}>
      <Check className={cn("size-3.5", pressed ? "opacity-100" : "opacity-0")} aria-hidden />
      {label ? <span>{tr(label)}</span> : null}
      <code className="font-mono text-[11px]" dir="ltr">{prop}</code>
    </Toggle>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// FrappeLocalForm: FrappeField without a Frappe site
// ---------------------------------------------------------------------------------------------------------------------

const CONTACTS = [
  { name: "Faisal Al-Harbi", full_name: "Faisal Al-Harbi", company_name: "Najd Facilities" },
  { name: "Mona Haddad", full_name: "Mona Haddad", company_name: "Gulf Clinics" },
  { name: "شركة الريان", full_name: "شركة الريان", company_name: "الريان للتجارة" },
];
const SOURCE: LocalLinkSource = (doctype) => (doctype === "Contact"
  ? { meta: { title_field: "full_name", show_title_field_in_link: 1, search_fields: "company_name" }, rows: () => CONTACTS }
  : undefined);
const LOCAL_FIELDS: FrappeDocField[] = [
  { fieldname: "customer", fieldtype: "Link", options: "Contact", label: "Customer" },
  { fieldname: "priority", fieldtype: "Select", options: "Low\nMedium\nHigh\nUrgent", label: "Priority" },
  { fieldname: "visit_on", fieldtype: "Date", label: "Visit on" },
  { fieldname: "estimate", fieldtype: "Currency", label: "Estimate" },
];

/** FrappeField controls with host rows instead of a server: Link search / validation / titles are local. */
export function LocalFieldsDemo() {
  const tr = useTr();
  const [values, setValues] = React.useState<Record<string, unknown>>({ customer: "Mona Haddad", priority: "High", visit_on: "2026-12-10", estimate: 1250 });
  return (
    <div className="space-y-3" data-testid="ref-form-local">
      <FrappeLocalForm source={SOURCE}>
        <div className="grid gap-4 sm:grid-cols-2">
          {LOCAL_FIELDS.map((df) => (
            <FrappeField key={df.fieldname} df={df} value={values[df.fieldname] ?? null} onChange={(v) => setValues((x) => ({ ...x, [df.fieldname]: v }))} />
          ))}
        </div>
      </FrappeLocalForm>
      <pre dir="ltr" className="overflow-x-auto rounded-xl border border-border bg-muted/40 p-3 text-start font-mono text-xs" data-testid="ref-form-local-values">
        <span className="text-muted-foreground">{tr(l("Host state:", "حالة المضيف:"))} </span>{JSON.stringify(values)}
      </pre>
    </div>
  );
}

// ---------------------------------------------------------------------------------------------------------------------
// The host's leave prompt
// ---------------------------------------------------------------------------------------------------------------------

/** "Back to the list" as a host would wire it: clean → leave at once; dirty → UnsavedChangesDialog. */
export function useLeaveGuard({ dirty, save, onLeave }: { dirty: boolean; save: () => Promise<boolean>; onLeave: (how: string) => void }) {
  const [open, setOpen] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const request = () => { if (dirty) setOpen(true); else onLeave("left (no unsaved changes)"); };
  const dialog = (
    <UnsavedChangesDialog open={open} saving={saving}
      onStay={() => { setOpen(false); onLeave("stayed (Keep editing)"); }}
      onDiscard={() => { setOpen(false); onLeave("left, changes discarded"); }}
      onSave={() => {
        setSaving(true);
        void save().then((ok) => { setSaving(false); setOpen(false); onLeave(ok ? "saved, then left" : "save failed: stayed on the record"); });
      }} />
  );
  return { request, dialog };
}
