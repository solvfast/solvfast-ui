/**
 * The canonical pages' data-state selector (Normal / Loading / Empty / Error) as TRANSPORT behaviour — the same mechanism
 * as the `frappe-list-view` scenario picker (`pages/frappe/index.tsx`): a huge `latency` keeps the components loading, a
 * failing handler makes the simulated server answer an error, and an empty table makes it return no rows. Nothing is
 * hidden in page JSX: the real components meet a slow, empty or failing server and show their own states.
 */
import type { FixtureHandler } from "../../../../src/frappe/testing";
import { fail } from "../../../../playground/src/demo/sim-site";
import { l, type L } from "../../i18n";

export type DataState = "normal" | "loading" | "empty" | "error";
export const DATA_STATES: DataState[] = ["normal", "loading", "empty", "error"];
export const DATA_STATE_LABEL: Record<DataState, L> = {
  normal: l("Normal", "عادي"),
  loading: l("Loading", "جارٍ التحميل"),
  empty: l("Empty", "فارغ"),
  error: l("Error", "خطأ"),
};

/** The list reads FrappeListView / FrappeViews / get_list hooks make (fixture transport method names). */
export const LIST_METHODS = [
  "frappe.desk.reportview.get", "frappe.desk.reportview.get_count", "frappe.desk.reportview.get_list",
  "frappe.client.get_list", "frappe.client.get_count",
] as const;
/** The document read FrappeForm / record pages make. */
export const DOC_METHODS = ["frappe.desk.form.load.getdoc"] as const;

export interface DataStateConfig {
  /** Error answered in the "error" state: 500 (server error, default) or 403 (permission denied). */
  errorStatus?: 403 | 500;
  /** Which reads fail in the "error" state: the list reads (default), the document read, or both. */
  scope?: "list" | "doc" | "all";
  /** The server message of the error (default: a generic one per status). */
  message?: string;
  /** DocTypes whose rows the simulated server drops in the "empty" state (see `emptyDocTypes`). */
  doctypes?: string[];
}

/** One hour: the simulated server never answers while the reader looks (as `frappe-list-view`'s Loading scenario). */
export const LOADING_LATENCY = 3_600_000;

/**
 * The simulated-site options for a state — spread them into `createReferenceSite` / `createSimSite` / `useRefSite`
 * options: `{ latency }` for "loading", `{ handlers }` (failing reads) for "error", nothing otherwise. "empty" needs the
 * site itself (`emptyDocTypes`) — or use `useDataStateSite`, which does both.
 * Handlers replace the simulator's methods outright (they cannot fall through), so the error applies to every DocType
 * read through those methods — a server that is down or refuses the reads.
 */
export function dataStateOptions(state: DataState, cfg: DataStateConfig = {}): { latency?: number; handlers?: Record<string, FixtureHandler> } {
  if (state === "loading") return { latency: LOADING_LATENCY };
  if (state !== "error") return {};
  const status = cfg.errorStatus ?? 500;
  const message = cfg.message ?? (status === 403 ? "You do not have permission to read this document type" : "Internal Server Error: the simulated server failed");
  const handler = fail(status, status === 403 ? "PermissionError" : "Exception", message);
  const scope = cfg.scope ?? "list";
  const methods: readonly string[] = scope === "list" ? LIST_METHODS : scope === "doc" ? DOC_METHODS : [...LIST_METHODS, ...DOC_METHODS];
  return { handlers: Object.fromEntries(methods.map((m) => [m, handler])) };
}

/** A site whose fixture store can be emptied (the reference site, the sim site, the Sayr site). */
export interface StoreSite { transport: { store: { docs: Map<string, Map<string, unknown>> } } }

/** "Empty": the simulated server holds no rows of these DocTypes (its tables are cleared), so lists, counts and group-by
 *  counts come back empty through the normal methods. Returns the same site. */
export function emptyDocTypes<S extends StoreSite>(site: S, doctypes: string[]): S {
  for (const dt of doctypes) site.transport.store.docs.get(dt)?.clear();
  return site;
}

/**
 * Build a simulated site for a data state: `create` receives the state's options to spread into its own (merge `handlers`
 * with your own: `handlers: { ...mine, ...o.handlers }`), and in the
 * "empty" state the configured DocTypes are cleared afterwards. Pure — call it inside `React.useMemo` with the state in
 * the dependencies:
 *   const site = React.useMemo(() => siteForDataState((o) => createReferenceSite({ permissions, ...o }), state, { doctypes: [SR] }), [state, profile]);
 */
export function siteForDataState<S extends StoreSite>(create: (o: ReturnType<typeof dataStateOptions>) => S, state: DataState, cfg: DataStateConfig = {}): S {
  const site = create(dataStateOptions(state, cfg));
  return state === "empty" && cfg.doctypes?.length ? emptyDocTypes(site, cfg.doctypes) : site;
}

/**
 * The same states for a demo without a Frappe site (e.g. the dashboard): a simulated fetch. "loading" never resolves
 * while the reader looks, "empty" resolves `empty`, "error" rejects with an HTTP-like error, "normal" resolves `load()`
 * after `delayMs` (default 300 ms).
 */
export function simulateFetch<T>(state: DataState, load: () => T | Promise<T>, opts: { empty: T; delayMs?: number; errorStatus?: 403 | 500 }): Promise<T> {
  const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
  if (state === "loading") return new Promise<T>(() => undefined);
  const delay = opts.delayMs ?? 300;
  if (state === "error") return wait(delay).then(() => { throw Object.assign(new Error(opts.errorStatus === 403 ? "403 Forbidden (simulated)" : "500 Internal Server Error (simulated)"), { status: opts.errorStatus ?? 500 }); });
  if (state === "empty") return wait(delay).then(() => opts.empty);
  return wait(delay).then(load);
}
