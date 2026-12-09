/**
 * 0.12.0-record.5 — the ONE "unsaved changes" leave prompt (Frappe-free) and the ONE `beforeunload` guard.
 *
 * `RecordLeaveDialog`: Keep editing / Discard / Save and leave, as an alert dialog (a decision the user must take).
 * Used by RecordEditSession's default prompt and by the Frappe `UnsavedChangesDialog` (record pages' Back / navigation
 * guard) — before record.5 they were two dialogs (a Dialog and an AlertDialog) with different button orders.
 * `useBeforeUnload(active)`: the browser's own "Leave site?" while `active` — before record.5 registered in three places.
 */
import * as React from "react";
import { Button } from "../primitives/button";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "../primitives/alert-dialog";

export interface RecordLeaveDialogProps {
  open: boolean;
  title: React.ReactNode;
  body: React.ReactNode;
  stayLabel: string;
  discardLabel: string;
  /** The save button's label; no save button when `onSave` is omitted or `canSave` is false. */
  saveLabel?: string;
  onStay: () => void;
  onDiscard: () => void;
  onSave?: () => void;
  canSave?: boolean;
  /** A save is running: every button waits (the save button shows it). */
  saving?: boolean;
  dir?: "ltr" | "rtl";
  /** Extra attributes on the dialog (host markers such as `data-unsaved-dialog`). */
  contentProps?: Record<string, string | undefined>;
}

export function RecordLeaveDialog({ open, title, body, stayLabel, discardLabel, saveLabel, onStay, onDiscard, onSave, canSave = true, saving, dir, contentProps }: RecordLeaveDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={(o) => { if (!o && !saving) onStay(); }}>
      <AlertDialogContent className="max-w-md" dir={dir} data-unsaved-dialog="" {...contentProps}
        onEscapeKeyDown={(e) => { if (saving) e.preventDefault(); }}>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{body}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="gap-2">
          {/* the alert dialog's Cancel (Radix focuses it on open: the safe answer); closing calls onStay */}
          <AlertDialogCancel asChild><Button type="button" variant="ghost" disabled={saving} data-unsaved-stay="">{stayLabel}</Button></AlertDialogCancel>
          <Button type="button" variant="outline" disabled={saving} onClick={onDiscard} data-unsaved-discard="">{discardLabel}</Button>
          {onSave && canSave ? <Button type="button" loading={saving} onClick={onSave} data-unsaved-save="">{saveLabel}</Button> : null}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** The browser's "Leave site?" prompt while `active` (a reload, a closed tab, an address typed). */
export function useBeforeUnload(active: boolean): void {
  React.useEffect(() => {
    if (!active || typeof window === "undefined") return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [active]);
}
