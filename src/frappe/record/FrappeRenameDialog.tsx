/**
 * 0.12.0 final (dedup "RenameDialog two entry points"): the ONE Rename controller of a Frappe document. Both entry points
 * — the ⋯ menu's Rename (FrappeRecordMenu) and the form's title (FrappeFormView, Desk toolbar.js:82-110) — open this
 * one dialog (core RenameDialog: title + name + merge). What it shows and where it sends the change is the
 * title-update policy; the defaults reproduce each entry point's record.5 behaviour:
 *  - `titleUpdate="never"` (default; the ⋯ menu): New Name (Desk's "New {label}" for an `autoname: field:x` DocType) +
 *    Merge; sent to `frappe.rename_doc` (`useDocAction().rename`, model.js:733-779); `onRenamed(server's name)`.
 *  - `titleUpdate="when-editable"` (the form's title): the title field too when `titleEditable`, the name and Merge
 *    when `allowNameChange`; everything goes to `onRenameTitle` (FrappeForm: `update_document_title`, toolbar.js:116-288).
 * The gates (write right, allow_rename, the title field's own status) stay the caller's: the menu's are formMenu's, the
 * form's are its field-status rules.
 */
import { RenameDialog } from "../../record/RenameDialog";
import { fmt } from "../../record/format";
import { useLocale } from "../../theme/ThemeProvider";
import type { DocTypeMeta, FrappeDoc } from "../contract";
import { useDocAction } from "../hooks/useDocMutations";

export type FrappeRenameTitlePolicy = "never" | "when-editable";

export interface FrappeRenameArgs { docname: string; name: string; title?: string; merge: boolean }

export interface FrappeRenameDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  doc: FrappeDoc;
  meta: DocTypeMeta;
  /** The title-update policy (see the module doc). Default "never". */
  titleUpdate?: FrappeRenameTitlePolicy;
  /** "when-editable": the title field may be changed here (the caller's gate). */
  titleEditable?: boolean;
  /** The title field's label as shown (translated). Default: the field's label, else its fieldname. */
  titleLabel?: string;
  /** The name may change (Desk `allow_rename`); false = title only. Default true. */
  allowNameChange?: boolean;
  /** The name input's label: "autoname" = Desk's "New {label}" for `autoname: field:x`; "default" = "New Name".
   *  Default: "autoname" with titleUpdate "never", "default" with "when-editable" (each entry point's former label). */
  nameLabel?: "autoname" | "default";
  /** "when-editable": performs the change (FrappeForm: `frappe.model.rename_doc.update_document_title`). Reject to show
   *  the error in the dialog. */
  onRenameTitle?: (args: FrappeRenameArgs) => Promise<unknown>;
  /** "never": the server renamed the document (its answer, else the name typed). */
  onRenamed?: (newName: string) => void;
}

export function FrappeRenameDialog(props: FrappeRenameDialogProps) {
  return (props.titleUpdate ?? "never") === "never" ? <ByRenameDoc {...props} /> : <WithTitle {...props} />;
}

function autonameLabel(meta: DocTypeMeta, t: (k: "r35New") => string): string | undefined {
  const field = typeof meta.autoname === "string" && meta.autoname.startsWith("field:") ? meta.autoname.slice(6) : "";
  const label = field ? meta.fields.find((f) => f.fieldname === field)?.label : undefined;
  return label ? fmt(t("r35New"), label) : undefined;
}

/** The ⋯ menu's Rename: name + merge through frappe.rename_doc. */
function ByRenameDoc({ open, onOpenChange, doc, meta, allowNameChange, nameLabel = "autoname", onRenamed }: FrappeRenameDialogProps) {
  const { t } = useLocale();
  const actions = useDocAction();
  return (
    <RenameDialog
      open={open} onOpenChange={onOpenChange} name={doc.name} allowNameChange={allowNameChange}
      nameLabel={nameLabel === "autoname" ? autonameLabel(meta, t) : undefined}
      onRename={async ({ newName, merge }) => {
        const next = await actions.rename.mutateAsync({ doctype: doc.doctype, name: doc.name, newName, merge });
        onRenamed?.(next || newName);
      }}
    />
  );
}

/** The form title's dialog: title (when editable) + name + merge through the host's update_document_title. */
function WithTitle({ open, onOpenChange, doc, meta, titleEditable, titleLabel, allowNameChange = true, nameLabel = "default", onRenameTitle }: FrappeRenameDialogProps) {
  const { t } = useLocale();
  const field = meta.title_field ? String(meta.title_field) : "";
  const title = titleEditable && field
    ? { value: String(doc[field] ?? ""), label: titleLabel ?? (meta.fields.find((f) => f.fieldname === field)?.label || field) }
    : undefined;
  return (
    <RenameDialog
      open={open} onOpenChange={onOpenChange} name={doc.name} allowNameChange={allowNameChange} title={title}
      nameLabel={nameLabel === "autoname" ? autonameLabel(meta, t) : undefined}
      onRename={async ({ newName, merge, title: nextTitle }) => {
        // never a fabricated success: without the host's request nothing was renamed (the dialog shows this and stays open)
        if (!onRenameTitle) throw new Error("FrappeRenameDialog: titleUpdate=\"when-editable\" needs onRenameTitle");
        await onRenameTitle({ docname: doc.name, name: allowNameChange ? newName : doc.name, title: nextTitle, merge });
      }}
    />
  );
}
