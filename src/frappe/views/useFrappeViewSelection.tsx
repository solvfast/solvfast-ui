/**
 * record.5 (dedup "Image/Report view selection + export wiring"): the Report and Image views' Desk Actions, one
 * implementation — rights from getdoctype (`usePermissions`), List View Settings `allow_edit` (base_list.js:72-78; the
 * shared `useListViewSettings` entry, only asked when the actions are on), `useFrappeSelectionActions`, and Export
 * through the exporter dialog on the checked names. FrappeListView keeps its own (approved) wiring.
 */
import * as React from "react";
import { useLocale } from "../../theme/ThemeProvider";
import { withFrappeApi } from "../client";
import { useFrappeSettings } from "../FrappeProvider";
import { usePermissions } from "../hooks/usePermissions";
import { canExport } from "../services/permissions";
import type { FrappeBulkOptions } from "../list/FrappeBulkActions";
import { FrappeExportDialog } from "../list/FrappeExportDialog";
import { useFrappeSelectionActions, type FrappeSelectionActionsInput } from "../list/useFrappeSelectionActions";
import { useListViewSettings } from "../useFrappeList";
import type { useFrappeViewList } from "./useFrappeViewList";

type Row = Record<string, unknown>;

export function useFrappeViewSelection(v: ReturnType<typeof useFrappeViewList>, doctype: string, bulk: FrappeBulkOptions | undefined, host: FrappeSelectionActionsInput<Row>["host"]) {
  const { t } = useLocale();
  const perms = usePermissions(v.bundle);
  const { session } = useFrappeSettings();
  const listSettings = useListViewSettings(v.client, doctype, { enabled: !!bulk });
  const api = React.useMemo(() => withFrappeApi(v.client), [v.client]);
  const [exporting, setExporting] = React.useState<{ names?: string[]; allMatching?: boolean } | null>(null);
  const sa = useFrappeSelectionActions<Row>({
    client: v.client, doctype, meta: v.meta, bundle: v.bundle, perms, allowEdit: !!listSettings.data?.allow_edit, rows: v.rows, rowKey: v.listProps.rowKey, bulk,
    // Desk's Actions → Export (list_view.js:2075-2092 → bulk_operations.js:463-474): the data exporter on the checked names
    exportAction: bulk && v.bundle && (canExport(session, perms.levels[0]) || bulk.exportNeedsRight === false) ? { label: t("listBulkExport"), open: setExporting } : undefined,
    host,
  });
  const exportDialog = bulk && v.bundle && exporting ? (
    <FrappeExportDialog api={api} bundle={v.bundle} open onOpenChange={(o) => !o && setExporting(null)} selectedNames={exporting.names} defaultRecords={exporting.allMatching ? "by_filter" : undefined}
      filters={v.request?.filters} levels={perms.known ? perms.levels : undefined} />
  ) : null;
  return { perms, sa, exportDialog };
}
