/**
 * FrappeRecordMenu — Desk's form "⋯" menu for a Frappe document: `formMenuItems` (formMenu.ts, toolbar.js rules)
 * rendered by the Core `RecordMenu`, wired to the server through the package's own hooks:
 *  - Duplicate → `copyDoc(bundle, doc)` (form/model/copy.ts, Desk create_new.js copy_doc) → `onDuplicate(copy)`;
 *    nothing is saved until the host saves the copy.
 *  - Copy to Clipboard → `JSON.stringify(doc)` (toolbar.js:424-431).
 *  - Rename → Core `RenameDialog` → `useDocAction().rename` (`frappe.rename_doc(doctype, old, new, merge)`, model.js:733-779)
 *    → `onRenamed(newName)`.
 *  - Delete → confirm "Permanently delete {title}?" (model.js:703-729) → `useDocAction().remove` (`frappe.client.delete`)
 *    → `onDeleted()`. A refusal (no delete right, submitted) is shown under the menu.
 *  - Reload → `onReload()` (asks first when `dirty`). New → `onNew()`. Links → `onShowConnections()`.
 *  - Print / Email / Remind Me → the package's FrappeFormPrint / FrappeEmailComposer / FrappeReminder dialogs, unless
 *    the host passes `onPrint` / `onEmail` / `onRemind`.
 *  - Customize → `onCustomize(href)` (default: navigate to the Desk URL), System Manager / Administrator only.
 *  - Undo / Redo → the host's `undo` state and callbacks.
 * `exclude` drops entries by id; `extra` appends the host's own items (Core `RecordMenuItem`).
 * Rights: `permissions.can` (default `usePermissions(bundle, doc, docinfo)`) — a client mirror; the server decides.
 */
import * as React from "react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "../../primitives/alert-dialog";
import { RecordMenu, type RecordMenuItem } from "../../record/RecordMenu";
import { RenameDialog } from "../../record/RenameDialog";
import { fmt } from "../../record/format";
import { useLocale } from "../../theme/ThemeProvider";
import type { Messages } from "../../theme/messages";
import type { DocInfo, FrappeDoc, MetaBundle, PermType } from "../contract";
import { useDeniedControls, useFrappeSettings } from "../FrappeProvider";
import { useFrappeMessages } from "../feedback/messages";
import { isBlockingRefusalError } from "../feedback/refusalModel";
import { copyDoc } from "../form/model/copy";
import { useDocAction } from "../hooks/useDocMutations";
import { usePermissions } from "../hooks/usePermissions";
import type { PrintSettingsInput } from "../list/print";
import { useFrappeTranslate } from "../services/useTranslate";
import { useRecordDocInfo } from "./data";
import { customizeHref, formMenuItems, resolveMenuTarget, type FormMenuId, type MenuTarget } from "./formMenu";
import { FrappeEmailComposer, type FrappeEmailComposerProps } from "./FrappeEmailComposer";
import { FrappeFormPrint, type FrappeFormPrintProps } from "./FrappeFormPrint";
import { FrappeReminder } from "./FrappeReminder";

export interface FrappeRecordMenuProps {
  bundle: MetaBundle;
  /** The document as the form holds it (Copy to Clipboard / Duplicate use it; Delete / Rename use its name). */
  doc: FrappeDoc;
  docinfo?: DocInfo;
  /** The form has unsaved changes (Reload asks first; Print warns). */
  dirty?: boolean;
  /** Rights. Default: `usePermissions(bundle, doc, docinfo)`. */
  permissions?: { can(ptype: PermType): boolean; /** true: entries the user may not use show disabled (default: left out). */ known?: boolean };
  printSettings?: PrintSettingsInput;
  onDuplicate?: (copy: FrappeDoc) => void;
  onRenamed?: (newName: string) => void;
  onDeleted?: () => void;
  onReload?: () => unknown;
  onNew?: () => void;
  /** Jump to the Connections tab. Without it "Links" is not offered. */
  onShowConnections?: () => void;
  /** Replace the built-in dialogs. */
  onPrint?: () => void;
  onEmail?: () => void;
  onRemind?: () => void;
  /** Customize target (Desk URL, see `customizeHref`). Default: `window.location.assign(deskUrl + href)`. */
  onCustomize?: (href: string) => void;
  /** 0.11.0-rc.3 (D-C3), opt-in strict targets: with `menuTargets`, Customize is offered only when the user may (System
   *  Manager / Administrator, as before) AND `menuTargets.customize` gives a destination (`MenuTarget`); otherwise it is
   *  hidden — no Desk link a business user cannot open. Without `menuTargets`: Desk's URL as before. */
  menuTargets?: { customize?: MenuTarget };
  /** Desk origin for Customize and the print links. Default "". */
  deskUrl?: string;
  undo?: { canUndo: boolean; canRedo: boolean; onUndo: () => void; onRedo: () => void };
  exclude?: FormMenuId[] | string[];
  extra?: RecordMenuItem[];
  /** After Copy to Clipboard. */
  onCopied?: (text: string) => void;
  /** Clipboard writer (default `navigator.clipboard.writeText`). */
  writeClipboard?: (text: string) => Promise<void>;
  /** Passed to the built-in print dialog. */
  printProps?: Partial<Pick<FrappeFormPrintProps, "pdf" | "dir" | "baseUrl">>;
  /** Passed to the built-in e-mail composer. */
  emailProps?: Partial<Pick<FrappeEmailComposerProps, "templates" | "searchRecipients" | "initial" | "onSent" | "preview">>;
  /** 0.12.0-record.4: the user's rights are not known (a record page's fail-closed rights): entries that need a right
   *  the menu cannot confirm — also Remind Me (a reminder of one's own, which Frappe allows with read) — are left out. */
  rightsUnknown?: boolean;
  /** After a reminder was created. */
  onReminderCreated?: (r: { remindAt: string; name?: string }) => void;
  /** Run 1 (C-81…C-84, Desk form.js:166-171, 1286-1295, toolbar.js:412-471): bind the menu's shortcuts — Ctrl/⌘+P Print,
   *  Ctrl/⌘+E Email, Shift+D Duplicate, Shift+Ctrl/⌘+D Delete (asks first) — while this is the topmost such menu, outside
   *  text fields and dialogs, only for the entries offered and enabled. Default false (a host with its own menu binds its
   *  own keys); `FrappeForm` turns it on unless `hotkeys={false}`. */
  shortcuts?: boolean;
  /**
   * 0.11.0-rc.4 (GAP-29, app request): an entry that fails while running from the menu (Delete refused, Copy to
   * Clipboard failed, a host callback that throws) is offered here first — not the Rename dialog, which shows its own
   * refusal inside the dialog. Return
   * `true` to claim it — the host showed it (e.g. its refusal dialog) and nothing is printed under the trigger; return
   * `false` / nothing to keep the built-in line under the menu. Also called for the Shift+Ctrl/⌘+D delete shortcut.
   * Default: none (the error is printed under the trigger, as before).
   */
  onError?: (error: unknown, item: { id: string }) => boolean | void;
  className?: string;
}

/** Mounted menus with shortcuts, in mount order: only the last (topmost) answers. */
const shortcutStack: object[] = [];
const inTextField = (el: EventTarget | null) => {
  const n = el as HTMLElement | null;
  return !!n && (n.tagName === "INPUT" || n.tagName === "TEXTAREA" || n.tagName === "SELECT" || n.isContentEditable);
};

const LABEL: Record<FormMenuId, keyof Messages> = {
  print: "r35Print", email: "r35Email", links: "r35Links", duplicate: "r35Duplicate", copy: "r35CopyToClipboard", rename: "r35Rename",
  reload: "r35Reload", delete: "r35Delete", remind: "r35RemindMe", undo: "r35Undo", redo: "r35Redo", customize: "r35Customize", new: "r35New",
};

export function FrappeRecordMenu(props: FrappeRecordMenuProps) {
  const { bundle, doc, dirty, printSettings, exclude, extra, className } = props;
  const { t } = useLocale();
  const tr = useFrappeTranslate(bundle);
  const meta = bundle.meta;
  const { session } = useFrappeSettings();
  const actions = useDocAction();
  const info = useRecordDocInfo(doc.__islocal ? undefined : doc.doctype, doc.name, props.docinfo);
  const own = usePermissions(bundle, doc, info.data);
  // 0.11.0 (§5.5, fail closed): a saved document's rights need its docinfo (ownership, user permissions, sharing) — while
  // it loads or after it failed, the role rows alone grant nothing here
  const docinfoKnown = !!doc.__islocal || !!info.data;
  const can = props.permissions?.can ?? ((p: PermType, level?: number) => docinfoKnown && own.can(p, level));
  // dev.16: rights KNOWN ⇒ an entry the user may not use is shown disabled with the reason; unknown (no roles, or the
  // docinfo still loading / failed) ⇒ left out, as before. A host's `permissions` says so with `known: true`.
  // the provider's `deniedControls: "hide"` keeps them left out (0.11.0 final acceptance)
  const deniedShown = useDeniedControls() === "disable";
  const known = deniedShown && (props.permissions ? props.permissions.known === true : own.known && docinfoKnown);
  const [dialog, setDialog] = React.useState<null | "rename" | "print" | "email" | "remind">(null);
  const [notice, setNotice] = React.useState("");
  const messages = useFrappeMessages();
  const roles = session?.user === "Administrator" ? [...(session.roles ?? []), "Administrator"] : session?.roles;

  const customizeTarget = props.menuTargets ? resolveMenuTarget(props.menuTargets.customize, meta.name) : null;
  const entries = formMenuItems({
    meta, doc, can, dirty, printSettings, roles, exclude, known,
    undo: props.undo ? { canUndo: props.undo.canUndo, canRedo: props.undo.canRedo } : undefined,
    has: { links: !!props.onShowConnections, duplicate: !!props.onDuplicate, reload: !!props.onReload, new: !!props.onNew, customize: !props.menuTargets || !!customizeTarget, ...(props.rightsUnknown ? { remind: false } : {}) },
  });

  const titleValue = meta.title_field ? doc[meta.title_field] : undefined;
  const deleteTitle = meta.autoname === "hash" && titleValue ? `${String(titleValue)} (${doc.name})` : doc.name;
  const writeClipboard = props.writeClipboard ?? ((text: string) => navigator.clipboard.writeText(text));

  // rc.4: an error the host claims (`onError` → true) is not printed under the trigger
  const onErrorRef = React.useRef(props.onError);
  onErrorRef.current = props.onError;
  const claimed = (id: string, action: () => void | Promise<unknown>): void | Promise<unknown> => {
    // 0.11.0 (canonical routing): a blocking refusal from a menu action (Delete refused: 403 / LinkExistsError …) opens the
    // one refusal dialog — as the Delete shortcut already did — unless the host claimed it; anything else stays the
    // menu's own line under the trigger
    const claim = (err: unknown) => {
      if (onErrorRef.current?.(err, { id }) === true) return;
      if (messages.showError && isBlockingRefusalError(err)) { messages.showError(err); return; }
      throw err;
    };
    let result: void | Promise<unknown>;
    try { result = action(); } catch (err) { claim(err); return; }
    return result && typeof (result as Promise<unknown>).then === "function" ? (result as Promise<unknown>).catch(claim) : result;
  };

  const run: Record<FormMenuId, () => unknown> = {
    print: () => (props.onPrint ? props.onPrint() : setDialog("print")),
    email: () => (props.onEmail ? props.onEmail() : setDialog("email")),
    links: () => props.onShowConnections?.(),
    duplicate: () => props.onDuplicate?.(copyDoc(bundle, doc, { user: session?.user })),
    copy: async () => {
      const text = JSON.stringify(doc);
      try { await writeClipboard(text); } catch { throw new Error(t("r35CopyFailed")); }
      setNotice(t("r35Copied")); props.onCopied?.(text);
    },
    rename: () => setDialog("rename"),
    reload: () => props.onReload?.(),
    delete: async () => {
      await actions.remove.mutateAsync({ doctype: doc.doctype, name: doc.name });
      setNotice(fmt(t("r35Deleted"), doc.name)); props.onDeleted?.();
    },
    remind: () => (props.onRemind ? props.onRemind() : setDialog("remind")),
    undo: () => props.undo?.onUndo(),
    redo: () => props.undo?.onRedo(),
    customize: () => {
      if (customizeTarget) {
        if (customizeTarget.onSelect) return customizeTarget.onSelect();
        if (props.onCustomize) return props.onCustomize(customizeTarget.href!);
        return window.location.assign(customizeTarget.href!);
      }
      const href = customizeHref(meta);
      if (props.onCustomize) props.onCustomize(href); else window.location.assign(`${props.deskUrl ?? ""}${href}`);
    },
    new: () => props.onNew?.(),
  };

  const items: RecordMenuItem[] = [
    ...entries.map((e): RecordMenuItem => ({
      id: e.id, group: e.group, shortcut: e.shortcut, destructive: e.destructive, disabled: e.disabled,
      // rc.4 (app request): the DocType's name in the UI language (the provider's translations), as the Export dialog does
      denied: !!e.deniedRight,
      disabledReason: e.deniedRight === "delete" ? t("rpNoDeleteRight") : e.deniedRight === "create" ? t("listNoCreateRight").replace("{doctype}", tr(meta.name, null)) : e.deniedRight ? t("rpNoWriteRight") : undefined,
      label: e.id === "new" ? fmt(t("r35New"), tr(meta.name, null)) : t(LABEL[e.id]),
      confirm: !e.confirm ? undefined
        : e.id === "delete" ? { title: fmt(t("r35DeleteConfirm"), deleteTitle), body: t("r35ConfirmBody"), confirmLabel: t("r35Delete") }
        : e.id === "reload" ? { body: t("r35ReloadDirty"), confirmLabel: t("r35Reload") } : true,
      onSelect: () => { setNotice(""); return claimed(e.id, () => run[e.id]() as void | Promise<unknown>); },
    })),
    ...(extra ?? []).map((x) => ({ group: "extra", ...x })),
  ];

  // Run 1 C-81…C-84: the menu's shortcuts (topmost menu only; not while typing or while a dialog is open)
  const [askDelete, setAskDelete] = React.useState(false);
  const latest = React.useRef({ entries, run });
  latest.current = { entries, run };
  React.useEffect(() => {
    if (!props.shortcuts) return;
    const token = {};
    shortcutStack.push(token);
    const onKey = (e: KeyboardEvent) => {
      if (shortcutStack[shortcutStack.length - 1] !== token || e.defaultPrevented || inTextField(e.target)) return;
      if (document.querySelector('[role="dialog"],[role="alertdialog"],[role="menu"]')) return;
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      const id: FormMenuId | null = mod && !e.shiftKey && !e.altKey && k === "p" ? "print"
        : mod && !e.shiftKey && !e.altKey && k === "e" ? "email"
        : e.shiftKey && !mod && !e.altKey && k === "d" ? "duplicate"
        : e.shiftKey && mod && !e.altKey && k === "d" ? "delete" : null;
      if (!id) return;
      const entry = latest.current.entries.find((x) => x.id === id);
      if (!entry || entry.disabled) return;
      e.preventDefault();
      if (id === "delete") setAskDelete(true);
      else void latest.current.run[id]();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      const i = shortcutStack.indexOf(token);
      if (i >= 0) shortcutStack.splice(i, 1);
    };
  }, [props.shortcuts]);

  const autonameField = typeof meta.autoname === "string" && meta.autoname.startsWith("field:") ? meta.autoname.slice(6) : "";
  const autonameLabel = autonameField ? meta.fields.find((f) => f.fieldname === autonameField)?.label : undefined;

  return (
    <div className={className}>
      <div className="flex items-center gap-2">
        {notice && <span role="status" className="text-xs text-muted-foreground">{notice}</span>}
        <RecordMenu items={items} />
      </div>
      <RenameDialog
        open={dialog === "rename"} onOpenChange={(o) => setDialog(o ? "rename" : null)} name={doc.name}
        nameLabel={autonameLabel ? fmt(t("r35New"), autonameLabel) : undefined}
        onRename={async ({ newName, merge }) => {
          const next = await actions.rename.mutateAsync({ doctype: doc.doctype, name: doc.name, newName, merge });
          setNotice(fmt(t("r35Renamed"), next || newName)); props.onRenamed?.(next || newName);
        }}
      />
      {dialog === "print" && (
        <FrappeFormPrint doc={doc} meta={meta} open onOpenChange={(o) => setDialog(o ? "print" : null)} settings={printSettings} dirty={dirty}
          canPrint={can("print")} baseUrl={props.printProps?.baseUrl ?? props.deskUrl} pdf={props.printProps?.pdf} dir={props.printProps?.dir} />
      )}
      {dialog === "email" && (
        <FrappeEmailComposer doc={doc} meta={meta} docinfo={info.data} open onOpenChange={(o) => setDialog(o ? "email" : null)} canEmail={can("email")}
          printSettings={printSettings} {...props.emailProps} />
      )}
      {askDelete && (
        <AlertDialog open onOpenChange={(o) => { if (!o) setAskDelete(false); }}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{fmt(t("r35DeleteConfirm"), deleteTitle)}</AlertDialogTitle>
              <AlertDialogDescription>{t("r35ConfirmBody")}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{t("recCancel")}</AlertDialogCancel>
              <AlertDialogAction className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                onClick={() => { setAskDelete(false); setNotice(""); void Promise.resolve(claimed("delete", () => run.delete() as Promise<unknown>)).catch((err) => { if (messages.showError && isBlockingRefusalError(err)) messages.showError(err); else setNotice(err instanceof Error ? err.message : String(err)); }); }}>
                {t("r35Delete")}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
      {dialog === "remind" && (
        <FrappeReminder doc={doc} open onOpenChange={(o) => setDialog(o ? "remind" : null)} onCreated={(r) => { setNotice(fmt(t("r35ReminderSet"), r.remindAt)); props.onReminderCreated?.(r); }} />
      )}
    </div>
  );
}
