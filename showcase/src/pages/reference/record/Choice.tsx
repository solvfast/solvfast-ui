/**
 * Record Page: the labelled choices of the page's own toggles, on the DS ToggleGroup (radio / checkbox semantics, arrow
 * keys), with the canonical bar's 44 px targets on phones and coarse pointers. (The kit's own `Choice` is not exported.)
 * Option labels never use an action's name (Edit, Save, Delete …): the permission harness reads button names.
 */
import * as React from "react";
import { ToggleGroup, ToggleGroupItem, cn } from "@ui";
import { useTr, type L } from "../../../i18n";

const ITEM = "gap-1.5 px-2.5 max-md:min-h-11 max-md:px-3 [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11";

export interface ChoiceOption<V extends string> { value: V; label: L }

export function Choice<V extends string>({ legend, value, onChange, options, testId, className }: {
  legend: L; value: V; onChange: (v: V) => void; options: ChoiceOption<V>[]; testId?: string; className?: string;
}) {
  const tr = useTr();
  return (
    <div className={cn("flex min-w-0 flex-wrap items-center gap-2", className)} data-testid={testId}>
      <span className="text-xs font-medium text-muted-foreground">{tr(legend)}</span>
      <ToggleGroup type="single" value={value} onValueChange={(v) => { if (v) onChange(v as V); }} aria-label={tr(legend)} className="flex-wrap justify-start">
        {options.map((o) => <ToggleGroupItem key={o.value} value={o.value} size="sm" data-value={o.value} className={ITEM}>{tr(o.label)}</ToggleGroupItem>)}
      </ToggleGroup>
    </div>
  );
}

/** Several on / off options at once (e.g. the sidebar's sections). */
export function MultiChoice<V extends string>({ legend, value, onChange, options, testId, className }: {
  legend: L; value: readonly V[]; onChange: (v: V[]) => void; options: ChoiceOption<V>[]; testId?: string; className?: string;
}) {
  const tr = useTr();
  return (
    <div className={cn("flex min-w-0 flex-wrap items-center gap-2", className)} data-testid={testId}>
      <span className="text-xs font-medium text-muted-foreground">{tr(legend)}</span>
      <ToggleGroup type="multiple" value={[...value]} onValueChange={(v) => onChange(options.map((o) => o.value).filter((x) => v.includes(x)))} aria-label={tr(legend)} className="flex-wrap justify-start">
        {options.map((o) => <ToggleGroupItem key={o.value} value={o.value} size="sm" data-value={o.value} className={ITEM}>{tr(o.label)}</ToggleGroupItem>)}
      </ToggleGroup>
    </div>
  );
}

/** A choice kept in localStorage (the variant: the viewport frames open the page in an iframe of the same origin). */
export function useStoredChoice<V extends string>(key: string, allowed: readonly V[], fallback: V): [V, (v: V) => void] {
  const [v, setV] = React.useState<V>(() => {
    try { const s = localStorage.getItem(key) as V | null; if (s && allowed.includes(s)) return s; } catch { /* storage blocked */ }
    return fallback;
  });
  const choose = React.useCallback((n: V) => { try { localStorage.setItem(key, n); } catch { /* storage blocked */ } setV(n); }, [key]);
  return [v, choose];
}
