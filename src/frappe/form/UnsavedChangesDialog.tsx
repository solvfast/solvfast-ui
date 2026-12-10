/**
 * Leaving a page with unsaved changes: Save and leave / Discard / Keep editing. The host decides when it opens (e.g.
 * react-router's `useBlocker` while the form is dirty) and what each answer does; `saving` keeps it open while the save
 * runs. Escape or closing it is Keep editing.
 */
import { RecordLeaveDialog } from "../../record/LeaveDialog";
import { useLocale } from "../../theme/ThemeProvider";

export interface UnsavedChangesDialogProps {
  open: boolean;
  /** Save, then leave (the host leaves only when the save succeeded). */
  onSave: () => void;
  /** Leave and lose the changes. */
  onDiscard: () => void;
  /** Stay on the page. */
  onStay: () => void;
  saving?: boolean;
  /** 0.12.0-record.3: false → no "Save and leave" (nothing can save from here). Default true. */
  canSave?: boolean;
}

/** 0.12.0-record.5: Frappe's labels on the one core leave prompt (`RecordLeaveDialog`). */
export function UnsavedChangesDialog({ open, onSave, onDiscard, onStay, saving, canSave = true }: UnsavedChangesDialogProps) {
  const { t } = useLocale();
  return (
    <RecordLeaveDialog open={open} title={t("formLeaveTitle")} body={t("formLeaveBody")} stayLabel={t("formKeepEditing")} discardLabel={t("formDiscard")}
      saveLabel={t("formSaveAndLeave")} onStay={onStay} onDiscard={onDiscard} onSave={onSave} canSave={canSave} saving={saving} />
  );
}
