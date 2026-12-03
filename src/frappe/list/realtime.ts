/**
 * Realtime refresh of lists through the contract's `RealtimePort` (docs 13 §2.7), Desk's list_view.js:1476-1600: on
 * `list_update` for the DocType the list reloads after a quiet 2 s (15 s for large tables). Ignored while rows are
 * selected or a bulk operation runs (Desk: `$checks.length`, `disable_list_update`); no catch-up afterwards (Desk has
 * none). Desk re-requests only the changed names; here the list's query and count are refetched (the contract's
 * `list_update` rule), which also covers Sayr's events that carry no record name.
 *
 * The port is the hook's `port`, else the nearest FrappeProvider's `realtime`; `false` turns it off.
 */
import * as React from "react";
import { useQueryClient } from "@tanstack/react-query";
import type { RealtimePort } from "../contract";
import { useFrappeSettings } from "../FrappeProvider";
import { invalidateFrappeList } from "../useFrappeList";

export const REALTIME_DEBOUNCE_MS = 2000;
export const REALTIME_DEBOUNCE_LARGE_MS = 15000;

export interface DoctypeRealtimeOptions {
  /** Default: the nearest FrappeProvider's `realtime`. `false`: off. */
  port?: RealtimePort | false;
  /** Records of these DocTypes being saved calls `onChange` once things are quiet. */
  doctypes: string | readonly string[];
  onChange: () => void;
  enabled?: boolean;
  /** Changes arriving now are dropped (rows selected, a bulk operation running). A ref when it is known only later. */
  suppressed?: boolean | React.RefObject<boolean>;
  /** Quiet period before `onChange` (ms). Default 2000. */
  debounceMs?: number;
}

/** Calls `onChange` when another session (or this one) saves a record of one of `doctypes` — for an app's own list. */
export function useDoctypeRealtime(o: DoctypeRealtimeOptions) {
  const settings = useFrappeSettings();
  const port = o.port === false ? undefined : o.port ?? settings.realtime;
  const latest = React.useRef(o);
  latest.current = o;
  const key = (typeof o.doctypes === "string" ? [o.doctypes] : [...o.doctypes]).filter(Boolean).join("\u0000");
  const ms = o.debounceMs ?? REALTIME_DEBOUNCE_MS;
  React.useEffect(() => {
    if (!port || o.enabled === false || !key) return;
    const isSuppressed = () => {
      const s = latest.current.suppressed;
      return typeof s === "object" && s !== null ? !!s.current : !!s;
    };
    let timer: ReturnType<typeof setTimeout> | undefined;
    const offs = key.split("\u0000").map((doctype) => port.subscribeDoctype(doctype, (e) => {
      if (e.event !== "list_update" || (e.doctype && e.doctype !== doctype) || isSuppressed()) return;
      clearTimeout(timer);
      timer = setTimeout(() => { if (!isSuppressed()) latest.current.onChange(); }, ms);
    }));
    return () => { clearTimeout(timer); offs.forEach((off) => off()); };
  }, [port, key, o.enabled, ms]);
}

/** The package's lists (`useFrappeList`, FrappeListView, the views): their list and count queries are refetched. */
export function useListRealtime(o: {
  port?: RealtimePort | false; doctype: string; enabled?: boolean; isLargeTable?: boolean;
  /** Rows are selected, or a bulk operation is running. */
  suppressed?: boolean | React.RefObject<boolean>; debounceMs?: number;
}) {
  const qc = useQueryClient();
  useDoctypeRealtime({
    port: o.port, doctypes: o.doctype, enabled: o.enabled, suppressed: o.suppressed,
    debounceMs: o.debounceMs ?? (o.isLargeTable ? REALTIME_DEBOUNCE_LARGE_MS : REALTIME_DEBOUNCE_MS),
    onChange: () => void invalidateFrappeList(qc, o.doctype),
  });
}
