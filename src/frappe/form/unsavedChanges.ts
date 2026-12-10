/**
 * In-app navigation with unsaved edits (P35 F6). Desk keeps a dirty document in `locals` across route changes and only
 * guards a full unload (`beforeunload`, form.js:1351-1356). Here the edits live in the form component: unmounting it
 * (a route change) loses them, so the HOST ROUTER must ask first. The package has no router; this helper is
 * router-agnostic:
 *
 *   const [dirty, setDirty] = React.useState(false);
 *   const guard = useUnsavedChangesBlocker(dirty);
 *   <FrappeForm doctype="ToDo" name={name} onDirtyChange={setDirty} />
 *   // react-router 6.4+:   useBlocker(() => guard.dirty && !guard.confirmLeave())
 *   // a custom router:     if (!guard.confirmLeave()) return;  navigate(to);
 *
 * `confirmLeave()` answers true when nothing is unsaved or the user confirms (default `window.confirm` with the
 * translated "You have unsaved changes…" text; pass `confirm` for an in-app dialog that answers synchronously, or use
 * `dirty` to drive an async dialog yourself). `beforeUnload` (default false — FrappeFormView already registers it unless
 * `guardUnload={false}`) adds the browser's own prompt for reloads / tab closes.
 */
import { useBeforeUnload } from "../../record/LeaveDialog";
import * as React from "react";
import { useLocale } from "../../theme/ThemeProvider";
import { addLeaveGuard, commitEditing } from "../../navigation/leaveGuard";

export interface UnsavedChangesBlockerOptions {
  /** The prompt (default: the translated `formLeaveUnsaved`). */
  message?: string;
  /** Ask the user; true = leave. Default `window.confirm`. */
  confirm?: (message: string) => boolean;
  /** Also register `beforeunload` while dirty. Default false. */
  beforeUnload?: boolean;
}

export interface UnsavedChangesBlocker {
  /** Something would be lost by leaving now. */
  dirty: boolean;
  /** True when leaving is fine (clean, or the user confirmed). */
  confirmLeave: () => boolean;
  message: string;
}

export function useUnsavedChangesBlocker(dirty: boolean, opts: UnsavedChangesBlockerOptions = {}): UnsavedChangesBlocker {
  const { t } = useLocale();
  const message = opts.message ?? t("formLeaveUnsaved");
  const ask = opts.confirm;
  useBeforeUnload(!!opts.beforeUnload && dirty);
  const confirmLeave = React.useCallback(() => {
    if (!dirty) return true;
    if (ask) return ask(message);
    return typeof window !== "undefined" && typeof window.confirm === "function" ? window.confirm(message) : false;
  }, [dirty, ask, message]);
  return { dirty, confirmLeave, message };
}

export interface UnsavedChangesDialogOptions {
  /** "Save and leave": save, resolve true when it succeeded (the page then leaves). Without it the dialog offers Keep
   *  editing / Discard only. */
  onSave?: () => Promise<boolean>;
  /** Ask before a navigation through the package's NavigationAdapter (`useNavigation()`, `useBackAction()`, the shell)
   *  while dirty. Default true. */
  guardNavigation?: boolean;
  /** 0.12.0-rc.1 (acceptance D2): a live check (e.g. the form controller's `isDirty`) for an edit the `dirty` state has not
   *  caught up with yet — a field committed by the blur that the navigation itself caused. With it the guard stays
   *  registered while mounted and asks when this or `dirty` says something would be lost. */
  isDirty?: () => boolean;
}

export interface UnsavedChangesDialogApi {
  dirty: boolean;
  /** Leave (`proceed`) now when nothing is unsaved, else after the user answers the DS dialog (Discard, or a successful
   *  Save and leave). */
  requestLeave: (proceed: () => void) => void;
  /** The dialog's props: render `<UnsavedChangesDialog {...dialogProps} />` (open only while asking). */
  dialogProps: { open: boolean; saving: boolean; onSave: () => void; onDiscard: () => void; onStay: () => void; canSave: boolean };
}

/**
 * 0.12.0-record.3 (D): leaving a dirty page with the DS-styled `UnsavedChangesDialog` (Keep editing / Discard / Save and
 * leave) instead of the native confirm — for the page's own Back (`requestLeave`) and, while dirty, every navigation
 * through the NavigationAdapter (a leave guard). The browser's reload / tab close keeps its native prompt (beforeunload:
 * browsers allow nothing else). Async, so a router's synchronous blocker uses `useUnsavedChangesBlocker` instead.
 */
export function useUnsavedChangesDialog(dirty: boolean, opts: UnsavedChangesDialogOptions = {}): UnsavedChangesDialogApi {
  const [pending, setPending] = React.useState<(() => void) | null>(null);
  const [saving, setSaving] = React.useState(false);
  const dirtyRef = React.useRef(dirty);
  dirtyRef.current = dirty;
  const onSaveRef = React.useRef(opts.onSave);
  onSaveRef.current = opts.onSave;
  const isDirtyRef = React.useRef(opts.isDirty);
  isDirtyRef.current = opts.isDirty;
  // the user chose to leave (Discard / a saved Save and leave): no second question on the way out
  const released = React.useRef(false);
  React.useEffect(() => { if (dirty) released.current = false; }, [dirty]);
  // 0.12.0 final: the field still being typed in is committed first (no gap between the first keystroke and the guard)
  const wouldLose = () => {
    if (released.current) return false;
    commitEditing();
    return dirtyRef.current || !!isDirtyRef.current?.();
  };
  const requestLeave = React.useCallback((proceed: () => void) => {
    if (!wouldLose()) { proceed(); return; }
    setPending(() => proceed);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const guard = opts.guardNavigation !== false;
  const live = !!opts.isDirty;
  React.useEffect(() => {
    if (!guard || (!dirty && !live)) return;
    return addLeaveGuard((proceed) => {
      if (!wouldLose()) return true;
      setPending(() => proceed);
      return false;
    });
  }, [guard, dirty, live]); // eslint-disable-line react-hooks/exhaustive-deps
  // (for the navigation under way only: a page still shown a moment later — the host did not leave — asks again)
  const leave = (go: (() => void) | null) => {
    setPending(null);
    if (go) { released.current = true; setTimeout(() => { released.current = false; }, 1500); }
    go?.();
  };
  return {
    dirty,
    requestLeave,
    dialogProps: {
      open: pending !== null,
      saving,
      canSave: !!opts.onSave,
      onStay: () => setPending(null),
      onDiscard: () => { dirtyRef.current = false; leave(pending); },
      onSave: () => {
        const save = onSaveRef.current;
        if (!save) return;
        const go = pending;
        setSaving(true);
        void save().then((ok) => {
          setSaving(false);
          if (ok) { dirtyRef.current = false; leave(go); } else setPending(null);
        }, () => { setSaving(false); setPending(null); });
      },
    },
  };
}
