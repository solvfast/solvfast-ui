/**
 * Desk's row furniture for a CLIENT-mode `ListView` whose rows are documents of one DocType (an app that loads its rows
 * from its own endpoint): the heart, each row's last modified and comment count, the header count and the row checkboxes
 * with Desk's Actions — what `FrappeListView` draws itself. One `frappe.desk.reportview.get` for the names on the list
 * (`_liked_by`, the comment count, `modified`) runs beside the app's rows, so its endpoint needs no extra fields.
 * Spread `listProps` into the `ListView` and render `dialogs` next to it.
 */
import * as React from "react";
import { useQuery } from "@tanstack/react-query";
import type { ListViewProps } from "../../list/ListView";
import type { FrappeClient } from "../client";
import { useFormatContext, useFrappeClient, useFrappeSettings } from "../FrappeProvider";
import { usePermissions } from "../hooks/usePermissions";
import { useFrappeMeta } from "../useFrappeList";
import { datetimeEpoch } from "../services/format";
import type { FrappeBulkOptions } from "./FrappeBulkActions";
import { RowActivity } from "./cells";
import { likedByOf, toggleLikeArgs, TOGGLE_LIKE_METHOD } from "../record/like";
import { commentCount, reportviewGet } from "./reportview";
import { useFrappeSelectionActions } from "./useFrappeSelectionActions";

type Row = Record<string, unknown>;

export interface FrappeClientListInput<T> {
  doctype: string;
  rows: readonly T[];
  rowKey: (row: T) => string;
  /** The row's document name. Default: `rowKey`. */
  nameOf?: (row: T) => string;
  /** After a like or a bulk action: reload the app's rows. */
  onChanged?: () => void;
  /** Desk's Actions on the checked rows (`FrappeListView`'s `bulk`). Default `{}`; `false` = no checkboxes. */
  bulk?: FrappeBulkOptions | false;
  client?: FrappeClient;
}

export interface FrappeClientList<T> {
  listProps: Pick<ListViewProps<T>, "like" | "activity" | "count" | "selectable" | "onSelectionChange" | "renderBulkActions" | "bulkActions" | "renderActionsMenu" | "onActionsOpenChange">;
  dialogs: React.ReactNode;
}

// record.5 dedup: the one `_liked_by` parser (like.ts likedByOf; an array value now counts too)
const likedBy = (v: unknown): string[] => likedByOf({ _liked_by: v });

export function useFrappeClientList<T>(o: FrappeClientListInput<T>): FrappeClientList<T> {
  const fallback = useFrappeClient();
  const client = o.client ?? fallback;
  const { session } = useFrappeSettings();
  const formatCtx = useFormatContext();
  const nameOf = o.nameOf ?? o.rowKey;
  const names = React.useMemo(() => o.rows.map(nameOf), [o.rows, nameOf]);
  const user = session?.user && session.user !== "Guest" ? session.user : undefined;

  const meta = useQuery({
    queryKey: ["sf-frappe", "row-meta", o.doctype, names],
    enabled: names.length > 0,
    queryFn: async () => {
      const res = await reportviewGet<Row>(client, o.doctype, {
        fields: ["name", "modified", "_comments", "_liked_by"], filters: [["name", "in", names]], limit_page_length: names.length,
      });
      return new Map(res.rows.map((r) => [String(r.name), r]));
    },
  });
  const byName = meta.data;
  const { onChanged } = o;
  const refetch = meta.refetch;

  const m = useFrappeMeta(o.doctype, { client });
  const perms = usePermissions(m.bundle);
  const bulk = React.useMemo<FrappeBulkOptions | undefined>(() => {
    if (o.bulk === false) return undefined;
    const own = o.bulk ?? {};
    return { ...own, onDone: (...args) => { own.onDone?.(...args); onChanged?.(); void refetch(); } };
  }, [o.bulk, onChanged, refetch]);
  const sa = useFrappeSelectionActions<T>({
    client, doctype: o.doctype, meta: m.meta, bundle: m.bundle, perms, allowEdit: false, rows: o.rows, rowKey: o.rowKey, bulk, host: {},
  });

  const like = React.useMemo<ListViewProps<T>["like"]>(() => (user ? {
    isLiked: (row) => likedBy(byName?.get(nameOf(row))?._liked_by).includes(user),
    likedByTitle: (row) => likedBy(byName?.get(nameOf(row))?._liked_by).join(", ") || undefined,
    onToggle: async (row, next) => {
      await client.call(TOGGLE_LIKE_METHOD, toggleLikeArgs(o.doctype, nameOf(row), next));
      await refetch();
    },
  } : undefined), [user, byName, nameOf, client, o.doctype, refetch]);

  const activity = React.useMemo<ListViewProps<T>["activity"]>(() => ({
    row: (row) => {
      const doc = byName?.get(nameOf(row));
      return <RowActivity at={datetimeEpoch(doc?.modified ?? (row as Row).modified, formatCtx)} comments={doc ? commentCount(doc) : undefined} />;
    },
  }), [byName, nameOf, formatCtx]);

  return {
    listProps: { like, activity, count: true, ...(bulk ? { selectable: true, ...sa.listProps } : {}) },
    dialogs: bulk ? <>{sa.dialogs}{sa.message && <p className="mt-2 text-sm text-muted-foreground" role="status">{sa.message}</p>}</> : null,
  };
}
