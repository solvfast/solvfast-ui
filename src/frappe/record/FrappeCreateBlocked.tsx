import { interpolate } from "../../fields/FieldShell";
import { useLocale } from "../../theme/ThemeProvider";

/** Why a new record cannot be made here: the session's rights are not known yet, or known without `create`. */
export type CreateBlockedState = "unknown" | "denied";

/**
 * The DS create-blocked note (0.12.0-record.5): a new record fails closed — no blank form, no Create — and the page says
 * why. The one implementation for FrappeRecordPage (a new document) and FrappeNewFamilyRecord / SayrNewRecordPage (no
 * creatable type). `doctype` is the label the user reads (already translated).
 */
export function FrappeCreateBlockedNote({ state, doctype }: { state: CreateBlockedState; doctype: string }) {
  const { t } = useLocale();
  return (
    <div role="note" data-record-create-blocked={state} data-permissions={state} className="rounded-xl border border-border bg-card p-6 text-sm text-muted-foreground">
      {interpolate(t(state === "unknown" ? "rpCreateUnknown" : "rpCreateDenied"), { doctype })}
    </div>
  );
}
