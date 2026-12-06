/**
 * 0.11.0-rc.4 (R-DS-1, ARCH; lifted from the identical connector of Sayr Studio and ServeFast `lib/realtime.ts`):
 * connect a page to its Frappe site's realtime service and hand the result to `FrappeProvider realtime`.
 *
 * No npm package: Frappe's realtime service is a socket.io 4 server (frappe/realtime/index.js) created without
 * `serveClient: false`, so it serves its own client at `/socket.io/socket.io.js`, and the bench's nginx sends
 * `/socket.io` to it — the same origin as the page. On the dev server (no nginx) it is `:<socketio_port>` of the same
 * host, as Desk's socketio_client.js `get_host` does. The script is loaded lazily, once per page, and the namespace is
 * `/<sitename>` with the session cookie (`withCredentials`), exactly what Desk connects to.
 *
 * Fail soft: the hub is handed over only once the socket has CONNECTED, and withdrawn (`onHub(undefined)`) when
 * reconnection gives up — so a site whose realtime service is down behaves exactly as without realtime. Nothing is
 * tried without a site name (a guest page / a boot without it).
 *
 * What the host supplies (from its page boot — the DS reads no boot key itself): `sitename` (Desk
 * `frappe.boot.sitename`), `socketioPort` (`frappe.boot.socketio_port`, dev server only) and `devServer` (Desk
 * `frappe.boot.developer_mode` && no nginx; the apps' `runtime.dev_server`). Evidence: code-read of Frappe 15 and the
 * apps' fake-`io` tests (level 3); never connected to a real site from the DS.
 */
import * as React from "react";
import { createSocketRealtime, type RealtimeHub, type SocketLike } from "./realtime";

export interface FrappeRealtimeOptions {
  /** The site name (`frappe.boot.sitename`); the socket namespace is `/<sitename>`. Without it nothing is tried. */
  sitename?: string | null;
  /** `frappe.boot.socketio_port` — used on the dev server only. Default 9000. */
  socketioPort?: number | string | null;
  /** The page is served by `bench start` (no nginx): connect to `:<socketioPort>` of the same host. Default false. */
  devServer?: boolean;
  /** The realtime origin, overriding the rule above (e.g. a separate realtime host). */
  origin?: string;
  /** How the served client script is loaded (tests, CSP nonces). Default: a `<script async>` in `<head>`. */
  loadScript?: (src: string) => Promise<void>;
  /** Where the loaded script puts `io` (tests). Default `window.io`. */
  getIo?: () => FrappeIoFactory | undefined;
  /** Reconnection attempts before giving up (then the hub is withdrawn). Default 3. */
  reconnectionAttempts?: number;
}

/** A socket.io client as the served script makes it (`io(url, opts)`); its manager emits `reconnect_failed`. */
export type FrappeIoSocket = SocketLike & { disconnect?: () => unknown; io?: { on: (event: string, l: (...a: unknown[]) => void) => unknown } };
export type FrappeIoFactory = (url: string, opts: Record<string, unknown>) => FrappeIoSocket;

/** Desk's `get_host` (socketio_client.js:116-126): same origin behind nginx, `:<socketio_port>` on the dev server. */
export function frappeRealtimeOrigin(opts: Pick<FrappeRealtimeOptions, "devServer" | "socketioPort" | "origin">, loc: Pick<Location, "origin" | "protocol" | "hostname"> = window.location): string {
  if (opts.origin) return opts.origin;
  if (!opts.devServer) return loc.origin;
  return `${loc.protocol}//${loc.hostname}:${opts.socketioPort || 9000}`;
}

function defaultLoadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const el = document.createElement("script");
    el.src = src;
    el.async = true;
    el.onload = () => resolve();
    el.onerror = () => reject(new Error(`could not load ${src}`));
    document.head.appendChild(el);
  });
}
const defaultIo = (): FrappeIoFactory | undefined => (typeof window !== "undefined" ? (window as unknown as { io?: FrappeIoFactory }).io : undefined);

/** One load of the served client per origin and page. */
const loading = new Map<string, Promise<FrappeIoFactory | undefined>>();

function loadIo(origin: string, opts: FrappeRealtimeOptions): Promise<FrappeIoFactory | undefined> {
  const getIo = opts.getIo ?? defaultIo;
  const ready = getIo();
  if (ready) return Promise.resolve(ready);
  let p = loading.get(origin);
  if (!p) {
    p = (opts.loadScript ?? defaultLoadScript)(`${origin}/socket.io/socket.io.js`).then(() => getIo(), () => undefined);
    loading.set(origin, p);
  }
  return p;
}

/**
 * Connect to the site's realtime service. `onHub(hub)` once the socket connects, `onHub(undefined)` when reconnection
 * gives up. Returns a stop function (disconnects, disposes the hub). Does nothing without `sitename`.
 */
export function connectFrappeRealtime(opts: FrappeRealtimeOptions, onHub: (hub: RealtimeHub | undefined) => void): () => void {
  if (!opts.sitename) return () => {};
  let stopped = false;
  let socket: FrappeIoSocket | undefined;
  let hub: (RealtimeHub & { dispose(): void }) | undefined;
  const origin = frappeRealtimeOrigin(opts);
  void loadIo(origin, opts).then((io) => {
    if (stopped || !io) return;
    try {
      socket = io(`${origin}/${opts.sitename}`, { withCredentials: true, reconnectionAttempts: opts.reconnectionAttempts ?? 3 });
    } catch {
      return;
    }
    const s = socket;
    s.on("connect", () => {
      if (stopped || hub) return;
      hub = createSocketRealtime(s);
      onHub(hub);
    });
    s.io?.on("reconnect_failed", () => {
      if (!hub) return;
      hub.dispose();
      hub = undefined;
      onHub(undefined);
    });
  });
  return () => {
    stopped = true;
    hub?.dispose();
    hub = undefined;
    socket?.disconnect?.();
  };
}

/** The provider's realtime port: undefined until (and unless) the site's realtime service is connected. `null` options → none. */
export function useFrappeSocketRealtime(opts: FrappeRealtimeOptions | null | undefined): RealtimeHub | undefined {
  const [hub, setHub] = React.useState<RealtimeHub | undefined>(undefined);
  const optsRef = React.useRef(opts);
  optsRef.current = opts;
  React.useEffect(() => {
    if (!optsRef.current) return;
    return connectFrappeRealtime(optsRef.current, setHub);
  }, [opts?.sitename, opts?.devServer, opts?.socketioPort, opts?.origin]); // eslint-disable-line react-hooks/exhaustive-deps
  return hub;
}

/** Tests: forget the loaded client scripts. */
export function resetFrappeRealtimeForTests(): void {
  loading.clear();
}
