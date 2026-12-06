/**
 * FrappeExportDialog — Desk's "Export Data" dialog (`data_exporter.js:12-102`): file type (Excel / CSV), export type
 * (All / Filtered / 5 records / Blank template), one field group per DocType and child table with Select All /
 * Select Mandatory / Unselect All, Export disabled without a parent field. The file comes from `download_template`
 * through `api.download` and is handed to the browser (`saveFile`). A refusal is shown as `FrappeErrorState`; there is
 * never a success toast and never a client-built file.
 *
 * Package differences (documented in docs/release/LISTVIEW-FRAPPE-PARITY.md): the field groups are restricted to the
 * permlevels the user may read when `levels` is given; "Filtered Records" uses the filters the host passes (the list's
 * current ones, or `[doctype, "name", "in", selected]` for a selection — `bulk_operations.js:463-474`) instead of an
 * in-dialog FilterGroup; no record-count message (`frappe.db.count`, data_exporter.js:209-238).
 */
import * as React from "react";
import { useFrappeTranslate } from "../services/useTranslate";
import type { DownloadedFile, FrappeApi } from "../client";
import type { DocPermissions, MetaBundle } from "../contract";
import { FrappeErrorState } from "../feedback/FrappeErrorState";
import type { FrappeFilter } from "../query";
import { ExportDialog, EXPORT_DIALOG_LABELS_EN, type ExportDialogLabels } from "../../list/io/ExportDialog";
import { downloadExportTemplate, exportPickerGroups, saveFile, selectedNamesFilter, type ImportType } from "./export";

/** The labels (Core `ExportDialogLabels`); defaults come from the message catalogue (en / ar). */
export { EXPORT_DIALOG_LABELS_EN };
export type { ExportDialogLabels };

export interface FrappeExportDialogProps {
  api: Pick<FrappeApi, "download">;
  bundle: MetaBundle;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Checked rows: the dialog opens on "Selected Records" (= `by_filter` on their names). */
  selectedNames?: string[];
  /** The list's current filters, offered as "Filtered Records" when nothing is selected. */
  filters?: FrappeFilter[];
  /** The user's rights per permlevel (`usePermissions().levels`); restricts the fields offered. Unknown → permlevel-0 fields only (0.11.0 final acceptance, fail closed). */
  levels?: DocPermissions;
  /** Desk's `exporting_for`: the list opens the exporter for "Insert New Records" (bulk_operations.js:465-468). */
  importType?: ImportType;
  /** After the server answered with a file (already handed to the browser when possible). */
  onDone?: (file: DownloadedFile) => void;
  labels?: Partial<ExportDialogLabels>;
  /** 0.11.0-rc.3 (G-13): `false` = field labels only, no technical names (Core `ExportDialog showFieldnames`). Default true. */
  showFieldnames?: boolean;
  /** Pre-selected Export Type (e.g. "by_filter" for the list's "all matching records" selection). Default: Desk's. */
  defaultRecords?: "all" | "by_filter" | "5_records" | "blank_template";
}

export function FrappeExportDialog({ api, bundle, open, onOpenChange, selectedNames, filters, levels, importType = "Insert New Records", onDone, labels, defaultRecords: preset, showFieldnames }: FrappeExportDialogProps) {
  const doctype = bundle.meta.name;
  // Run 1 B-39: the DocType, group and field labels in the session language (provider translations / __messages)
  const tr = useFrappeTranslate(bundle);
  const translate = React.useCallback((text: string, context?: string) => (context ? tr(text, context) : tr(text, null)), [tr]);
  const groups = React.useMemo(() => exportPickerGroups(bundle, { importType, levels, translate }), [bundle, importType, levels, translate]);
  const hasSelection = !!selectedNames?.length;
  // Desk: `blank_template` when exporting for an insert, else `all`; the list's Actions → Export presets `by_filter`
  const defaultRecords = preset ?? (hasSelection ? "by_filter" : importType === "Insert New Records" ? "blank_template" : "all");
  // Run 1 B-39: Desk's record count after "All Records" / "Filtered Records" (data_exporter.js:209-232, frappe.db.count)
  const [counts, setCounts] = React.useState<{ all?: number; by_filter?: number }>({});
  const filterKey = JSON.stringify(filters ?? []);
  React.useEffect(() => {
    if (!open || typeof (api as { getCount?: unknown }).getCount !== "function") return;
    let live = true;
    const withCount = api as unknown as { getCount: (dt: string, a: { filters?: FrappeFilter[] }) => Promise<number> };
    const count = (dt: string, a: { filters?: FrappeFilter[] }) => withCount.getCount(dt, a);
    void Promise.all([count(doctype, {}).catch(() => undefined), filters?.length ? count(doctype, { filters }).catch(() => undefined) : Promise.resolve(undefined)])
      .then(([all, byFilter]) => { if (live) setCounts({ all, by_filter: filters?.length ? byFilter : all }); });
    return () => { live = false; };
  }, [open, api, doctype, filterKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const unselectKeeps = React.useMemo(
    () => Object.fromEntries(groups.map((g) => [g.key, importType === "Update Existing Records" && g.fields.some((f) => f.fieldname === "name") ? ["name"] : []])),
    [groups, importType],
  );

  return (
    <ExportDialog
      open={open}
      onOpenChange={onOpenChange}
      groups={groups}
      description={translate(doctype)}
      selectedCount={hasSelection ? selectedNames!.length : undefined}
      counts={counts}
      defaultRecords={defaultRecords}
      showSelectMandatory={importType === "Insert New Records"}
      unselectKeeps={unselectKeeps}
      renderError={(e) => <FrappeErrorState error={e} compact />}
      labels={labels}
      showFieldnames={showFieldnames}
      onExport={async ({ fileType, records, fields }) => {
        const exportFilters = records === "by_filter" ? (hasSelection ? selectedNamesFilter(doctype, selectedNames!) : (filters ?? [])) : null;
        const file = await downloadExportTemplate(api, { doctype, fileType, exportRecords: records, exportFields: fields, exportFilters });
        saveFile(file);
        onDone?.(file);
      }}
    />
  );
}
