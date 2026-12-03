/**
 * RealtimePort over an app-injected Socket.IO client (docs 10 §C7). Matches Frappe 15.117's room protocol; the
 * package's own tests run it over a fake socket only. 0.11.0-rc.1 adds named events, task rooms and a host-fed hub
 * (`createManualRealtime`); 0.11.0-dev.10's `subscribeEvent` is the same named-event channel (one relay per event).
 *
 * The package does not depend on socket.io-client: the app creates the socket (same origin, namespace `/<site>`,
 * `withCredentials: true` — the Node service authenticates with the `sid` cookie) and passes it in. This adapter only
 * speaks Frappe's room protocol (realtime/handlers/frappe_handlers.js):
 *   doc_subscribe(doctype, name) / doc_unsubscribe  → events `doc_update` {doctype, name, modified}, `docinfo_update`
 *   doctype_subscribe(doctype) / doctype_unsubscribe → event `list_update` {doctype, name, user}
 * Rooms are reference-counted so two subscribers of the same document share one subscription. Events of other
 * documents are filtered out. Apply the cache rules with `applyRealtimeEvent` (services/cache.ts).
 * UNVERIFIED: reconnect behaviour (Desk re-subscribes on `connect`; done here too) and payload details beyond the
 * emitters cited in docs 10 §C7.
 */
import type { RealtimeEvent, RealtimePort } from "../contract";

/** The part of a Socket.IO client this adapter uses. */
export interface SocketLike {
  emit(event: string, ...args: unknown[]): unknown;
  on(event: string, listener: (...args: unknown[]) => void): unknown;
  off(event: string, listener: (...args: unknown[]) => void): unknown;
}

type Listener = (e: RealtimeEvent) => void;

/**
 * 0.11.0-rc.1 (GAP-04 / GAP-17): any server event by name — `progress` (frappe.publish_progress, realtime.py:12-20:
 * `{ percent, title, description }`, or Desk's `{ progress: [n, total] }`), `notification` (a new Notification Log for
 * the user, notification_log.py:36 — no payload), `msgprint`, `task_progress`, `list_update`, `doc_update`, … The user's
 * own room is joined by the server; a document's room (`subscribeDoc`) also receives that document's `progress`.
 * Optional on purpose: `RealtimePort` (subscribeDoc / subscribeDoctype) stays as it was.
 */
export interface RealtimeEventsPort {
  on(event: string, listener: (data: unknown) => void): () => void;
  /** Join a background task's room (Desk `task_subscribe`, socketio_client.js:135) — its `task_progress` / `progress`. */
  subscribeTask?(taskId: string): () => void;
}

/** A RealtimePort that may also deliver named events. */
export type RealtimeHub = RealtimePort & RealtimeEventsPort;

/** Whether a port also delivers named events (`createSocketRealtime`, `createManualRealtime`). */
export const hasRealtimeEvents = (port: RealtimePort | undefined): port is RealtimeHub =>
  !!port && typeof (port as Partial<RealtimeEventsPort>).on === "function";

/**
 * The one way the package listens to a named event (merged 0.11.0-rc.5 + dev.10): a hub's `on`, else a port's
 * contract-level `subscribeEvent` (an app's own port may carry only that). Undefined: the port has no named events.
 */
export function realtimeEventsOf(port: RealtimePort | undefined): ((event: string, listener: (data: unknown) => void) => () => void) | undefined {
  if (!port) return undefined;
  if (hasRealtimeEvents(port)) return (event, listener) => port.on(event, listener);
  if (typeof port.subscribeEvent === "function") return (event, listener) => port.subscribeEvent!(event, listener);
  return undefined;
}

export function createSocketRealtime(socket: SocketLike): RealtimeHub & { dispose(): void } {
  const docRooms = new Map<string, { doctype: string; name: string; listeners: Set<Listener> }>();
  const doctypeRooms = new Map<string, Set<Listener>>();
  const docKey = (doctype: string, name: string) => `${doctype}\u0000${name}`;

  const onDoc = (event: "doc_update" | "docinfo_update") => (data: unknown) => {
    const d = (data ?? {}) as { doctype?: string; name?: string; doc?: { doctype?: string; name?: string; reference_doctype?: string; reference_name?: string } };
    // docinfo_update carries {doc, key, action}; the doc is a Comment/Communication referencing the record
    const doctype = d.doctype ?? d.doc?.reference_doctype ?? d.doc?.doctype;
    const name = d.name ?? d.doc?.reference_name ?? d.doc?.name;
    if (!doctype || !name) return;
    const room = docRooms.get(docKey(doctype, name));
    if (room) for (const l of [...room.listeners]) l({ event, doctype, name, data });
  };
  const onList = (data: unknown) => {
    const d = (data ?? {}) as { doctype?: string; name?: string };
    if (!d.doctype) return;
    for (const l of [...(doctypeRooms.get(d.doctype) ?? [])]) l({ event: "list_update", doctype: d.doctype, name: d.name, data });
  };
  const tasks = new Map<string, number>();
  const named = new Map<string, { set: Set<(data: unknown) => void>; relay: (data: unknown) => void }>();
  const onNamed = (event: string, listener: (data: unknown) => void): (() => void) => {
    let entry = named.get(event);
    if (!entry) {
      const set = new Set<(data: unknown) => void>();
      const relay = (data: unknown) => { for (const l of [...set]) l(data); };
      entry = { set, relay };
      named.set(event, entry);
      socket.on(event, relay);
    }
    entry.set.add(listener);
    return () => {
      const e = named.get(event);
      if (!e) return;
      e.set.delete(listener);
      if (!e.set.size) { named.delete(event); socket.off(event, e.relay); }
    };
  };
  const resubscribe = () => {
    for (const r of docRooms.values()) socket.emit("doc_subscribe", r.doctype, r.name);
    for (const dt of doctypeRooms.keys()) socket.emit("doctype_subscribe", dt);
    for (const id of tasks.keys()) socket.emit("task_subscribe", id);
  };
  const docUpdate = onDoc("doc_update");
  const docinfoUpdate = onDoc("docinfo_update");
  socket.on("doc_update", docUpdate);
  socket.on("docinfo_update", docinfoUpdate);
  socket.on("list_update", onList);
  socket.on("connect", resubscribe);

  return {
    subscribeDoc(doctype, name, onEvent) {
      const key = docKey(doctype, name);
      let room = docRooms.get(key);
      if (!room) { room = { doctype, name, listeners: new Set() }; docRooms.set(key, room); socket.emit("doc_subscribe", doctype, name); }
      room.listeners.add(onEvent);
      return () => {
        const r = docRooms.get(key);
        if (!r) return;
        r.listeners.delete(onEvent);
        if (!r.listeners.size) { docRooms.delete(key); socket.emit("doc_unsubscribe", doctype, name); }
      };
    },
    subscribeDoctype(doctype, onEvent) {
      let set = doctypeRooms.get(doctype);
      if (!set) { set = new Set(); doctypeRooms.set(doctype, set); socket.emit("doctype_subscribe", doctype); }
      set.add(onEvent);
      return () => {
        const s = doctypeRooms.get(doctype);
        if (!s) return;
        s.delete(onEvent);
        if (!s.size) { doctypeRooms.delete(doctype); socket.emit("doctype_unsubscribe", doctype); }
      };
    },
    on: onNamed,
    subscribeTask(taskId) {
      const n = tasks.get(taskId) ?? 0;
      tasks.set(taskId, n + 1);
      if (!n) socket.emit("task_subscribe", taskId);
      return () => {
        const left = (tasks.get(taskId) ?? 1) - 1;
        if (left > 0) { tasks.set(taskId, left); return; }
        tasks.delete(taskId);
        socket.emit("task_unsubscribe", taskId);
      };
    },
    // 0.11.0-dev.10 (merged): the contract's optional `subscribeEvent` — the same ref-counted relay as `on`
    subscribeEvent(event, onEvent) {
      return onNamed(event, onEvent);
    },
    dispose() {
      for (const [event, e] of named) socket.off(event, e.relay);
      named.clear();
      tasks.clear();
      socket.off("doc_update", docUpdate);
      socket.off("docinfo_update", docinfoUpdate);
      socket.off("list_update", onList);
      socket.off("connect", resubscribe);
      docRooms.clear();
      doctypeRooms.clear();
    },
  };
}

/**
 * 0.11.0-rc.1 (GAP-04): a realtime hub fed by the HOST instead of a socket — for an app without socket.io-client (the
 * package never depends on it), a polling or SSE relay, a test, or a socket the app already listens to. Same contract
 * as `createSocketRealtime`: `subscribeDoc` / `subscribeDoctype` filter by document / DocType, `on(event)` gets every
 * named event. The host calls `emit(event, data)`:
 *   hub.emit("list_update", { doctype: "Ticket", name: "T-1" });
 *   hub.emit("doc_update", { doctype: "Ticket", name: "T-1", modified: "2026-11-29 10:00:00.000000" });
 *   hub.emit("progress", { percent: 40, title: "Importing" });
 *   hub.emit("notification", {});
 * Or connect it to a socket-like source with `createSocketRealtime(createManualRealtime().socket)` semantics — the hub
 * IS such a socket (`hub.socket`), so the same room protocol is exercised.
 */
export function createManualRealtime(): RealtimeHub & { emit(event: string, data?: unknown): void; socket: SocketLike & { emitted: Array<[string, ...unknown[]]> }; dispose(): void } {
  const handlers = new Map<string, Set<(...args: unknown[]) => void>>();
  const emitted: Array<[string, ...unknown[]]> = [];
  const socket = {
    emitted,
    emit(event: string, ...args: unknown[]) { emitted.push([event, ...args]); },
    on(event: string, l: (...args: unknown[]) => void) { (handlers.get(event) ?? handlers.set(event, new Set()).get(event)!).add(l); },
    off(event: string, l: (...args: unknown[]) => void) { handlers.get(event)?.delete(l); },
  };
  const hub = createSocketRealtime(socket);
  return {
    ...hub,
    socket,
    emit(event, data) { for (const l of [...(handlers.get(event) ?? [])]) l(data); },
  };
}
