/**
 * 0.11.0-rc.1 (GAP-04 C-10 / D-05 / D-11 / D-12, GAP-17) — realtime for apps, all opt-in. The port comes from the
 * caller or from `FrappeProvider realtime` (`createSocketRealtime(socket)` / `createManualRealtime()`); without one,
 * nothing listens and nothing changes.
 *  - `useRealtimeEvent(event, handler)`: any named server event.
 *  - `useFrappeProgress` + `FrappeProgressDialog`: `frappe.publish_progress` (realtime.py:12-20), as Desk's
 *    socketio_client.js:76-89 → `frappe.show_progress(…, hide_on_completion)`: `{ percent }` or `{ progress: [n, total] }`,
 *    title "Progress" by default, closes on completion.
 *  - `useFrappeNotifications`: the bell over Frappe's Notification Log (`get_notification_logs`, `mark_as_read`,
 *    `mark_all_as_read`, notification_log.py:166-199), re-read on the realtime `notification` event (notification_log.py:36)
 *    and, optionally, every `pollMs`. `panel` is ready for `AppShell` / `Navbar` `notifications`.
 *  - D-05 "newer version": `FrappeForm` already shows "modified after you opened it" with Reload when a `doc_update` for a
 *    newer `modified` arrives while the form is dirty (Run 1 C-79); the provider's port now reaches it by default.
 */
import * as React from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { NotificationItem, NotificationPanelProps } from "../../shell/NotificationPanel";
import type { RealtimePort } from "../contract";
import { useFrappeApi, useFrappeSettings } from "../FrappeProvider";
import { realtimeEventsOf } from "../services/realtime";
import { ProgressDialogView, useOwnProgressUi, useProgressState, type FrappeProgressState, type ProgressStateOptions } from "./progress";
import { parseFrappeTime } from "../record/timeline";
import { htmlToText } from "../feedback/ServerHtml";

/** The port to use: the one given, else the provider's. */
export function useFrappeRealtime(port?: RealtimePort): RealtimePort | undefined {
  const fromProvider = useFrappeSettings().realtime;
  return port ?? fromProvider;
}

/** Call `handler` for each `event` the port delivers (no-op without a port that carries named events). */
export function useRealtimeEvent(event: string, handler: (data: unknown) => void, port?: RealtimePort, enabled = true): void {
  const p = useFrappeRealtime(port);
  const ref = React.useRef(handler);
  ref.current = handler;
  React.useEffect(() => {
    const on = enabled ? realtimeEventsOf(p) : undefined;
    if (!on) return;
    return on(event, (d) => ref.current(d));
  }, [p, event, enabled]);
}

export { progressOf } from "./progress";
export type { FrappeProgressState } from "./progress";

export interface UseFrappeProgressOptions extends ProgressStateOptions {
  port?: RealtimePort;
}

/** The latest `progress` event for the user (or the document / task), or null. */
export function useFrappeProgress(o: UseFrappeProgressOptions = {}): FrappeProgressState | null {
  const p = useFrappeRealtime(o.port);
  return useProgressState(p, o);
}

export interface FrappeProgressDialogProps extends UseFrappeProgressOptions {
  /** Dialog title when the server sends none. Default "Progress" (translated). */
  title?: string;
}

/** Desk's progress dialog (`frappe.show_progress`): opens on a `progress` event, closes on completion. While mounted it
 *  replaces the FrappeProvider's site-wide progress dialog (one dialog per event). */
export function FrappeProgressDialog({ title, ...o }: FrappeProgressDialogProps) {
  useOwnProgressUi();
  const s = useFrappeProgress(o);
  return <ProgressDialogView state={s} title={title} />;
}

/** One Notification Log row as `get_notification_logs` returns it (fields=["*"]). */
export interface NotificationLog {
  name: string;
  subject?: string;
  email_content?: string;
  document_type?: string;
  document_name?: string;
  from_user?: string;
  for_user?: string;
  type?: string;
  read?: number | boolean;
  link?: string;
  creation?: string;
  modified?: string;
  [key: string]: unknown;
}

export const NOTIFICATION_LOGS_METHOD = "frappe.desk.doctype.notification_log.notification_log.get_notification_logs";
export const NOTIFICATION_MARK_READ_METHOD = "frappe.desk.doctype.notification_log.notification_log.mark_as_read";
export const NOTIFICATION_MARK_ALL_READ_METHOD = "frappe.desk.doctype.notification_log.notification_log.mark_all_as_read";

/** Desk's target for a notification (notifications.js `get_item_link`): its `link`, else `/app/<doctype slug>/<name>`. */
export function notificationHref(log: NotificationLog): string | undefined {
  if (log.link) return String(log.link);
  if (!log.document_type || !log.document_name) return undefined;
  return `/app/${String(log.document_type).toLowerCase().replace(/ /g, "-")}/${encodeURIComponent(String(log.document_name))}`;
}

export interface UseFrappeNotificationsOptions {
  port?: RealtimePort;
  /** Rows to read (Desk's dropdown reads 20). */
  limit?: number;
  /** Also re-read every N ms (no realtime, or as a safety net). Default: never. */
  pollMs?: number;
  /** A row was opened (after it is marked read). Default: nothing (the app navigates, e.g. with `notificationHref`). */
  onOpen?: (log: NotificationLog) => void;
  enabled?: boolean;
}

export interface FrappeNotificationsState {
  logs: NotificationLog[];
  items: NotificationItem[];
  unread: number;
  loading: boolean;
  error: unknown;
  refresh: () => Promise<unknown>;
  markRead: (name: string) => Promise<void>;
  markAllRead: () => Promise<void>;
  /** Ready for `AppShell` / `Navbar` `notifications`. */
  panel: NotificationPanelProps;
}

export function useFrappeNotifications(o: UseFrappeNotificationsOptions = {}): FrappeNotificationsState {
  const api = useFrappeApi();
  const qc = useQueryClient();
  const enabled = o.enabled !== false;
  const key = ["sf-frappe", "notification-logs", o.limit ?? 20];
  const q = useQuery({
    queryKey: key,
    enabled,
    refetchInterval: o.pollMs,
    queryFn: async () => {
      const m = (await api.call(NOTIFICATION_LOGS_METHOD, { limit: o.limit ?? 20 })).message as { notification_logs?: NotificationLog[] } | NotificationLog[] | undefined;
      return (Array.isArray(m) ? m : m?.notification_logs ?? []) as NotificationLog[];
    },
  });
  useRealtimeEvent("notification", () => { void q.refetch(); }, o.port, enabled);
  const logs = React.useMemo(() => q.data ?? [], [q.data]);
  const items: NotificationItem[] = React.useMemo(() => logs.map((l) => ({
    id: l.name, body: htmlToText(String(l.subject || l.email_content || "")) || l.name, at: parseFrappeTime(String(l.creation ?? l.modified ?? "")), read: !!Number(l.read ?? 0),
  })), [logs]);
  const setRead = (names: string[] | "all") => qc.setQueryData<NotificationLog[]>(key, (prev) => (prev ?? []).map((l) => (names === "all" || names.includes(l.name) ? { ...l, read: 1 } : l)));
  const markRead = async (name: string) => { setRead([name]); await api.call(NOTIFICATION_MARK_READ_METHOD, { docname: name }).then(() => undefined, () => { void q.refetch(); }); };
  const markAllRead = async () => { setRead("all"); await api.call(NOTIFICATION_MARK_ALL_READ_METHOD, {}).then(() => undefined, () => { void q.refetch(); }); };
  const panel: NotificationPanelProps = {
    items,
    loading: q.isLoading,
    onMarkRead: (item) => void markRead(item.id),
    onMarkAllRead: () => void markAllRead(),
    onItemClick: (item) => {
      const log = logs.find((l) => l.name === item.id);
      if (!item.read) void markRead(item.id);
      if (log) o.onOpen?.(log);
    },
  };
  return { logs, items, unread: items.filter((i) => !i.read).length, loading: q.isLoading, error: q.error, refresh: () => q.refetch(), markRead, markAllRead, panel };
}
