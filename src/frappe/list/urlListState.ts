/**
 * The Frappe filter codec for `useUrlListState` (src/navigation/urlListState.ts): Desk's list-route format through
 * `urlFilters.ts` — read validated against the DocType's meta (unknown keys ignored, never sent), written as
 * `get_search_params` does. `useFrappeUrlListState(meta)` is the hook with this codec.
 */
import * as React from "react";
import type { FrappeListMeta } from "../meta";
import { STANDARD_FIELDNAMES, ROW_OPTIONAL_FIELDNAMES } from "../meta";
import { filtersToSearchParams, parseUrlFilters, resolveUrlKey } from "./urlFilters";
import { useUrlListState, type UrlFilterCodec, type UseUrlListStateOptions, type UrlListStateApi } from "../../navigation/urlListState";

type MetaLike = Pick<FrappeListMeta, "doctype" | "known" | "fieldtypes" | "childOf">;
const STD = new Set<string>([...STANDARD_FIELDNAMES, ...ROW_OPTIONAL_FIELDNAMES]);

export function frappeUrlFilterCodec(meta: MetaLike): UrlFilterCodec {
  return {
    isFilterKey: (key) => !!resolveUrlKey(key, meta),
    isSortField: (field) => STD.has(field) || meta.known.has(field),
    parse(params) {
      const { query, ignored } = parseUrlFilters(params, meta);
      return { query, ignored };
    },
    serialize(query) {
      const p = filtersToSearchParams(query, meta);
      return p ? [...p.entries()] : null;
    },
  };
}

/** `useUrlListState` with the Frappe codec; nothing is read or written until the meta is known. */
export function useFrappeUrlListState(meta: MetaLike | undefined, o: Omit<UseUrlListStateOptions, "codec"> = {}): UrlListStateApi {
  const codec = React.useMemo(() => (meta ? frappeUrlFilterCodec(meta) : null), [meta]);
  return useUrlListState({ ...o, codec });
}
