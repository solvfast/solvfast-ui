/**
 * The seam to the foundation (A1): the provider's API, its translated meta, docinfo, and `useDocAction` for every write (it applies the
 * contract's invalidation rules in one place - this layer never touches the query cache itself).
 */
import type { UseQueryResult } from "@tanstack/react-query";
import type { FrappeError } from "../client";
import type { DocInfo, DocTypeMeta, FrappeDoc, MetaBundle } from "../contract";
import { htmlToText } from "../../record/sanitize";
import { useFrappeApi } from "../FrappeProvider";
import { useDocInfo, useMetaBundle } from "../hooks";

export type RecordApiClient = ReturnType<typeof useFrappeApi>;
/** Back-compat alias used by the public prop types. */
export type RecordClient = RecordApiClient;

export function useRecordApi(): RecordApiClient { return useFrappeApi(); }

/** `docinfo` from the page when it has it, else `useDocInfo`. */
export function useRecordDocInfo(doctype?: string, name?: string, provided?: DocInfo): { data?: DocInfo; isLoading: boolean; error: FrappeError | null } {
  const q: UseQueryResult<DocInfo, FrappeError> = useDocInfo(provided ? undefined : doctype, provided ? undefined : name);
  return provided ? { data: provided, isLoading: false, error: null } : { data: q.data, isLoading: q.isLoading, error: q.error };
}

export function useRecordMeta(doctype?: string, provided?: MetaBundle): { data?: MetaBundle; isLoading: boolean; error: FrappeError | null } {
  const q = useMetaBundle(provided ? undefined : doctype);
  return provided ? { data: provided, isLoading: false, error: null } : { data: q.data, isLoading: q.isLoading, error: q.error };
}

/** 0.12.0-record.5 (dedup #44): a document name that is not saved yet (none, or Desk's local `new-…`). */
/**
 * A saved record's title as Desk's toolbar shows it (toolbar.js:44-67): the title field's value with its HTML stripped
 * (a Text Editor title reads as text), else the name. The one rule for FrappeFormView's title block, the record
 * page's header and the rail (dedup row 32).
 */
export function frappeDocTitle(doc: FrappeDoc, meta: Pick<DocTypeMeta, "title_field"> | undefined): string {
  const field = meta?.title_field;
  return htmlToText(String((field && doc[field]) || "")) || doc.name;
}

export const isNewName = (name?: string): boolean => !name || name.startsWith("new-");
