import { NotSavedChip } from "../../record/NotSavedChip";
import { StatusBadge } from "../../record/StatusBadge";
import { DESK_INDICATOR_COLOURS } from "../../primitives/status-dot";
import { useLocale } from "../../theme/ThemeProvider";
import { useFrappeTranslate } from "../services/useTranslate";
import type { FrappeDoc, MetaBundle } from "../contract";
import { useRecordMeta } from "./data";
import { indicatorFor, type Indicator } from "./indicator";
import { useWorkflowDefinition } from "./useWorkflow";
import type { RecordWorkflow } from "./workflow";

/** Desk's colour name when the themed palette has it (light-blue ≠ blue ≠ cyan), else undefined (the tone paints). */
export const deskColour = (c?: string) => (c && DESK_INDICATOR_COLOURS.includes(c.toLowerCase()) ? c.toLowerCase() : undefined);

const BUILTIN_KEY = { notSaved: "recNotSaved", draft: "recDraft", cancelled: "recCancelledStatus", submitted: "recSubmittedStatus", enabled: "recEnabled", disabled: "recDisabled" } as const;
/**
 * An indicator's words: a built-in one (Not Saved, Draft, …) from the package catalogue, else the server label through
 * `translate`. The one label rule for the status chip and FrappeFormView's header indicator (dedup row 37).
 */
export function indicatorText(ind: Pick<Indicator, "label" | "builtin">, t: (key: (typeof BUILTIN_KEY)[keyof typeof BUILTIN_KEY]) => string, translate: (text: string) => string): string {
  return ind.builtin ? t(BUILTIN_KEY[ind.builtin]) : translate(ind.label);
}

export interface FrappeStatusIndicatorProps {
  doc: FrappeDoc;
  /** Meta of the DocType; loaded through the client when omitted. */
  bundle?: MetaBundle;
  /** Pass the definition when the page already has it; otherwise it is loaded. */
  workflow?: RecordWorkflow | null;
  /** Server labels → the session language. Default (Run 1 D-54): the provider's translations (Desk `__(state)`). */
  translate?: (text: string) => string;
  variant?: "pill" | "dot";
  className?: string;
  /** 0.12.0 final: `data-*` attributes written on the chip (FrappeFormView's `data-form-indicator`). */
  [data: `data-${string}`]: string | undefined;
}

/** The record’s status chip: `frappe.get_indicator` precedence (workflow state → Draft / Cancelled → meta.states → Submitted → status → enabled). */
export function FrappeStatusIndicator({ doc, bundle, workflow, translate: translateProp, variant, className, ...data }: FrappeStatusIndicatorProps) {
  const { t } = useLocale();
  const tr = useFrappeTranslate(bundle);
  const translate = translateProp ?? ((s: string) => tr(s, null));
  const meta = useRecordMeta(doc.doctype, bundle);
  const def = useWorkflowDefinition(doc.doctype, workflow === undefined);
  const wf = workflow === undefined ? def.workflow : workflow;
  if (!meta.data) return null;
  const ind: Indicator | null = indicatorFor({ doc, meta: { ...meta.data.meta, states: (meta.data.meta.states as Array<{ title: string; color?: string }> | undefined) }, workflow: wf });
  if (!ind) return null;
  const label = indicatorText(ind, t, translate);
  // Run 1 D-64: Desk's colour (light-blue ≠ blue ≠ cyan) through the themed palette; the tone stays the data-tone
  return <StatusBadge {...data} label={label} tone={ind.tone} color={deskColour(ind.color)} variant={variant} className={className} />;
}

/**
 * The Frappe form's "Not Saved" chip (Badge, warning): the record page's header, the form's section headings
 * (`size="sm"`), the standalone form's toolbar (`colour`: Desk's orange through the themed palette) and the family "new
 * record" header draw this one. 0.12.0 final: it is the core NotSavedChip (badge look) — the one "Not saved" chip,
 * also the core RecordNotSavedPill's (pill look).
 */
export function FrappeNotSavedBadge({ size, className, colour, ...rest }: { size?: "sm"; className?: string; /** A Desk colour name painting the chip (and `data-color`). */ colour?: string } & Record<`data-${string}`, string | undefined>) {
  const { t } = useLocale();
  return <NotSavedChip label={t("formNotSaved")} size={size} className={className} colour={colour} {...rest} />;
}
