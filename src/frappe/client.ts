/**
 * Frappe client — stock whitelisted APIs only, no per-app backend (verified against Frappe 15.110 source):
 *   frappe.desk.form.load.getdoctype   DocType meta (returned in `docs`, not `message`)
 *   frappe.client.get_list             rows: fields, filters, or_filters, order_by, limit_start, limit_page_length
 *   frappe.desk.reportview.get_count   total for the SAME filters + or_filters (frappe.client.get_count has no
 *                                      `or_filters` parameter, and Frappe drops undeclared arguments — Sear's count
 *                                      ignored OR filters)
 *   frappe.desk.search.search_link     link-field options (the Desk's own link search: search fields, permissions)
 * 0.4.0 adds the methods Desk itself uses for documents and records (docs 10, 11, 14 — Frappe 15.110):
 *   frappe.desk.form.load.getdoctype / getdoc / get_docinfo, frappe.desk.form.save.savedocs / cancel,
 *   frappe.client.delete, frappe.rename_doc, frappe.client.validate_link, run_doc_method,
 *   frappe.model.workflow.get_transitions / apply_workflow (the Workflow itself comes in getdoctype `__workflow_docs`),
 *   frappe.desk.form.assign_to.add / remove, frappe.desk.form.utils.add_comment / update_comment.
 *   Objects and lists are sent as JSON strings, as Desk does (request.js prepare; savedocs json.loads its `doc`).
 * v0.1 auth: the page is served by Frappe (same origin), the session cookie authenticates, and every POST carries
 * `X-Frappe-CSRF-Token`. Another auth scheme plugs in as a custom `transport`.
 */
import { workflowFromMeta as recordWorkflowFromMeta } from "./record/workflow";
import type {
  AssignmentInfo, CommentInfo, DocInfo, DocTypeMeta, DocumentApi, FrappeDoc, FrappeErrorInfo, FrappeErrorKind, FrappeMessage,
  LoadedDoc, MetaBundle, RecordApi, SearchLinkOptions, SearchResult, ValidateLinkResult, WorkflowInfo,
  WorkflowTransition,
} from "./contract";
import type { FrappeFilter } from "./query";

/** One call to a whitelisted method; resolves to Frappe's full JSON response (`{ message }`, `{ docs }`, …). */
export type FrappeTransport = (method: string, args: Record<string, unknown>) => Promise<FrappeResponse>;
export type FrappeResponse = { message?: unknown; docs?: unknown[]; [key: string]: unknown };

/**
 * A failed call. `status` / `excType` as in 0.3; 0.4.0 adds `kind`, `messages` and `exception` (FrappeErrorInfo).
 * The constructor is unchanged (`new FrappeError(message, status, excType)`); the 4th argument is optional and `kind`
 * defaults to the mapping in contract.ts (`frappeErrorKind`).
 */
export class FrappeError extends Error implements FrappeErrorInfo {
  /** HTTP status (0 = network failure). 401 also when the body said `session_expired: 1` (any HTTP status). */
  readonly status: number;
  /** Frappe's exception class, e.g. "PermissionError", "CSRFTokenError", "ValidationError". */
  readonly excType?: string;
  readonly kind: FrappeErrorKind;
  /** `_server_messages`, parsed, in order (may contain HTML — sanitize before rendering). */
  readonly messages: FrappeMessage[];
  /** Last line of the server traceback (only when the site allows tracebacks). */
  readonly exception?: string;
  /** 0.11.0-rc.1: the full traceback(s) from `exc` (only when the site allows tracebacks). Plain text, never HTML. */
  readonly traceback?: string;
  /** 0.11.0-rc.2: an error the PACKAGE raises (not the server) names its chrome message, so it reads in the UI language
   *  (`FrappeErrorState`); `message` stays English for logs. `{0}`… are `messageArgs`. */
  readonly messageKey?: string;
  readonly messageArgs?: string[];
  /** 0.11.0-dev.11: Desk's "Possible source of error" (`_exc_source`). */
  readonly excSource?: string;
  constructor(message: string, status: number, excType?: string, info: { kind?: FrappeErrorKind; messages?: FrappeMessage[]; exception?: string; traceback?: string; excSource?: string; messageKey?: string; messageArgs?: string[] } = {}) {
    super(message);
    this.name = "FrappeError";
    this.status = status;
    this.excType = excType;
    this.kind = info.kind ?? frappeErrorKind(status, excType);
    this.messages = info.messages ?? [];
    this.exception = info.exception;
    this.traceback = info.traceback;
    this.messageKey = info.messageKey;
    this.messageArgs = info.messageArgs;
    this.excSource = info.excSource;
  }
}

// contract.ts mapping (frappe/exceptions.py, 15.110). Subclasses listed explicitly: the client only sees the class name.
const KIND_BY_EXC: Record<string, FrappeErrorKind> = {
  PermissionError: "permission",
  DoesNotExistError: "not_found", PageDoesNotExistError: "not_found",
  DuplicateEntryError: "duplicate", UniqueValidationError: "duplicate",
  TimestampMismatchError: "timestamp",
  MandatoryError: "mandatory",
  LinkValidationError: "link", CancelledLinkError: "link", LinkExistsError: "link",
  NameError: "validation", // exceptions.py:50 (409); its subclass DuplicateEntryError is listed above
  LinkExpired: "not_found", // exceptions.py:301 (410)
  TooManyRequestsError: "rate_limited", RateLimitExceededError: "rate_limited", // 429 (the latter a ValidationError subclass)
  InReadOnlyMode: "unavailable", QueueOverloaded: "unavailable", SessionStopped: "unavailable", // 503
  // CSRFTokenError and its subclasses (exceptions.py:273-283, bad Authorization headers) — all HTTP 400
  CSRFTokenError: "csrf", InvalidAuthorizationHeader: "csrf", InvalidAuthorizationPrefix: "csrf", InvalidAuthorizationToken: "csrf",
};

/**
 * The contract's classification. Exception class first; then the status: 0 network · 401 session_expired · 403
 * permission · 404 / 410 not_found · 409 validation (NameError family; DuplicateEntryError is matched by class) ·
 * 413 too_large (Werkzeug's HTML page, no exc_type) · 417 validation (every other ValidationError subclass, and
 * FrappeTypeError) · 429 rate_limited · 503 unavailable · anything else (5xx, unparseable) server.
 */
export function frappeErrorKind(status: number, excType?: string, body?: Record<string, unknown>): FrappeErrorKind {
  if (body?.session_expired) return "session_expired";
  const byExc = excType ? KIND_BY_EXC[excType] : undefined;
  if (byExc) return byExc;
  switch (status) {
    case 0: return "network";
    case 401: return "session_expired";
    case 403: return "permission";
    case 404: case 410: return "not_found";
    case 409: return "validation";
    case 413: return "too_large";
    case 417: return "validation";
    case 429: return "rate_limited";
    case 503: return "unavailable";
    default: return "server";
  }
}

const asText = (v: unknown): string => (typeof v === "string" ? v : Array.isArray(v) ? v.map(asText).join("\n") : v == null ? "" : String(v));

/** One `msgprint` dict (frappe/__init__.py msgprint) → FrappeMessage. A plain string becomes `{ message }`. */
export function toFrappeMessage(item: unknown): FrappeMessage {
  let o: unknown = item;
  if (typeof item === "string") { try { o = JSON.parse(item); } catch { o = item; } }
  if (!o || typeof o !== "object" || Array.isArray(o)) return { message: asText(o) };
  const r = o as Record<string, unknown>;
  const m: FrappeMessage = { message: asText(r.message) };
  if (typeof r.title === "string" && r.title) m.title = r.title;
  if (typeof r.indicator === "string" && r.indicator) m.indicator = r.indicator;
  if (r.raise_exception) m.raiseException = true;
  // Desk routes `alert` and `toast` to show_alert (messages.js:174-176)
  if (r.alert || r.toast) m.alert = true;
  return m;
}

/** `_server_messages` is a JSON list of JSON strings (utils/response.py `_make_logs_v1`). Accepts the string or a list. */
export function parseServerMessages(raw: unknown): FrappeMessage[] {
  let list: unknown = raw;
  if (typeof raw === "string") { try { list = JSON.parse(raw); } catch { return raw.trim() ? [{ message: raw }] : []; } }
  return Array.isArray(list) ? list.map(toFrappeMessage).filter((m) => m.message !== "") : [];
}

/** Desk's msgprint array rule (messages.js:151-172): when any message has `raise_exception`, only those are shown. */
export function visibleMessages(messages: FrappeMessage[]): FrappeMessage[] {
  return messages.some((m) => m.raiseException) ? messages.filter((m) => m.raiseException) : messages;
}

const plain = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ").trim();

/**
 * Error body → FrappeError. Readable message, in the order of docs 10 §C1.10: `_server_messages` (the raise_exception
 * ones when present), `_error_message`, `exception`, `message`, `exc_type`, "HTTP <status>". On 403 Desk shows
 * `_error_message` instead of the server messages (request.js 403 handler), so it comes first there.
 */
export function toFrappeError(status: number, data: Record<string, unknown>): FrappeError {
  const sessionExpired = !!data.session_expired;
  const excType = typeof data.exc_type === "string" ? data.exc_type : undefined;
  const messages = parseServerMessages(data._server_messages);
  const fromMessages = plain(visibleMessages(messages).map((m) => m.message).join(" ")) || undefined;
  const errorMessage = typeof data._error_message === "string" ? plain(data._error_message) || undefined : undefined;
  const exceptionLine = typeof data.exception === "string" ? data.exception.split("\n").filter(Boolean).pop() : undefined;
  const fromException = exceptionLine?.replace(/^[\w.]+:\s*/, "") || undefined;
  const fromMessage = typeof data.message === "string" ? data.message : undefined;
  const message = (status === 403 ? errorMessage ?? fromMessages : fromMessages ?? errorMessage) ?? fromException ?? fromMessage ?? excType ?? `HTTP ${status}`;
  // `session_expired: 1` means "log in again" whatever the HTTP status (request.js cleanup checks it first)
  return new FrappeError(message, sessionExpired ? 401 : status, excType, {
    kind: frappeErrorKind(status, excType, data), messages, exception: exceptionLine,
    traceback: tracebackOf(data.exc), excSource: typeof data._exc_source === "string" && data._exc_source ? data._exc_source : undefined,
  });
}

/** `exc` is a JSON list of traceback strings (utils/response.py `_make_logs_v1`); a plain string is kept as is. */
function tracebackOf(exc: unknown): string | undefined {
  if (exc == null || exc === "") return undefined;
  let v: unknown = exc;
  if (typeof exc === "string") { try { v = JSON.parse(exc); } catch { v = exc; } }
  const text = Array.isArray(v) ? v.map((x) => (typeof x === "string" ? x : JSON.stringify(x))).join("\n\n") : typeof v === "string" ? v : JSON.stringify(v);
  return text.trim() || undefined;
}

export interface FrappeClientOptions {
  /** Origin of the Frappe site. Default "" (same origin — the page is served by Frappe). */
  baseUrl?: string;
  /** CSRF token or a function returning it. Default: `window.csrf_token`, then `window.frappe.csrf_token`. */
  csrfToken?: string | (() => string | undefined);
  /** Default "same-origin". */
  credentials?: RequestCredentials;
  /** Replace the HTTP transport (tests, another auth scheme). */
  transport?: FrappeTransport;
  /** Custom fetch (default: the global one). */
  fetch?: typeof fetch;
  /**
   * The logged-in user, sent by `addComment` as `comment_email` / `comment_by` (Frappe takes both from the client,
   * docs 14 §A11). Default: `window.frappe.session.user` / `user_fullname` when the page has them; otherwise empty
   * strings are sent and the server's Comment.validate fills `comment_email` from the session (`comment_by` stays empty).
   */
  session?: SessionUser | (() => SessionUser | undefined);
  /** Replace the binary transport (`download` / `uploadFile`) — tests, another auth scheme. Default: fetch, like `transport`. */
  files?: FrappeFilesTransport;
  /**
   * 0.11.0-rc.1 (GAP-03): query parameters added to every request URL of the default transports (JSON calls,
   * downloads, uploads) — e.g. `() => ({ _lang: currentLanguage() })`, so the server answers in the language on
   * screen. Read on every request when a function. Never put in the body: Frappe's list methods pass body keys on to the
   * query. With it a host keeps the package's own transport (FrappeError with `exc_type`, `_server_messages`,
   * `_error_message`, session expiry) instead of injecting a `transport` of its own.
   */
  searchParams?: Record<string, string> | (() => Record<string, string> | undefined);
  /** 0.12.0-record.3: what the site offers beyond Frappe (e.g. `{ sayr: true }`). Default: the transport's own
   *  `capabilities` (the simulator advertises what its handlers answer), else none. */
  capabilities?: FrappeCapabilities;
}

/**
 * 0.12.0-record.3: optional server features a site DECLARES (never probed without it): `sayr` — Sayr's record methods
 * (`record_page`, `execute_transition`, `open_checklist`, `tick_step`); with it FrappeRecordPage adds Sayr's Lifecycle, SLA
 * and Playbook cards for a DocType Sayr knows. `{ recordPageMethod }`: the site's own wrapper of `record_page`.
 */
export interface FrappeCapabilities {
  sayr?: boolean | { recordPageMethod?: string };
}

/** `/api/method/<method>` with the client's `searchParams` (0.11.0-rc.1). */
function methodUrl(opts: FrappeClientOptions, method: string): string {
  const extra = typeof opts.searchParams === "function" ? opts.searchParams() : opts.searchParams;
  const q = extra ? new URLSearchParams(Object.entries(extra).filter(([, v]) => v != null && v !== "")).toString() : "";
  return `${opts.baseUrl ?? ""}/api/method/${method}${q ? `?${q}` : ""}`;
}

/**
 * 0.11.0-rc.1 (GAP-03): the package's failure rule for one HTTP answer, for a host that keeps its own `fetch` (a
 * custom `transport`) but wants the package's error semantics. Returns the `FrappeError` the default transport would
 * throw — when the status is not 2xx, the body names an `exc_type`, or it says `session_expired` — else `null`.
 * `body` is the parsed JSON (`{}` when empty; `{ message: text }` when the answer was not JSON).
 *
 *   const res = await fetch(url, init); const body = await res.json().catch(() => ({}));
 *   const err = frappeResponseError(res.status, body); if (err) throw err; return body;
 */
export function frappeResponseError(status: number, body: Record<string, unknown> | null | undefined): FrappeError | null {
  const data = body ?? {};
  const ok = status >= 200 && status < 300;
  return !ok || typeof data.exc_type === "string" || data.session_expired ? toFrappeError(status, data) : null;
}

export interface SessionUser { user: string; fullName?: string }

/** A file the server answered with (`frappe.response["type"] = "binary"`, desk/utils.py:60-66). */
export interface DownloadedFile { blob: Blob; filename: string; contentType: string }
export interface UploadFileOptions {
  /** Attach to a document (`attached_to_doctype` / `attached_to_name` / `attached_to_field`); the server checks WRITE on it (handler.py:220). */
  doctype?: string; docname?: string; fieldname?: string;
  isPrivate?: boolean; folder?: string;
  /** A whitelisted method the server hands the file to instead of creating a File (handler.py:162-165). */
  method?: string;
  /** Desk's "Optimize" (FileUploader.vue:693-695): the server shrinks an image with `optimize_image` (handler.py:225-233,
   *  utils/image.py:45-72). */
  optimize?: boolean;
  /** Bounds for the optimized image (FileUploader.vue:697-700, `attach_doc_image`; handler.py:228-231). */
  maxWidth?: number;
  maxHeight?: number;
}
export interface FrappeFilesTransport {
  /** POST `method` with form fields; resolves to the file the server streamed back. Errors are JSON and become FrappeError. */
  download(method: string, args: Record<string, unknown>): Promise<DownloadedFile>;
  /** POST multipart to `/api/method/upload_file` (FileUploader.vue:656-698). Resolves to the created File document. */
  upload(file: Blob, filename: string, opts: UploadFileOptions): Promise<FrappeDoc>;
}

export interface DocField {
  fieldname: string;
  label?: string;
  fieldtype: string;
  options?: string;
  in_list_view?: number;
  in_standard_filter?: number;
  hidden?: number;
  reqd?: number;
}
export interface DocMeta {
  name: string;
  fields: DocField[];
  title_field?: string;
  search_fields?: string;
  sort_field?: string;
  sort_order?: string;
}

export interface GetListArgs {
  fields: string[];
  filters?: FrappeFilter[];
  or_filters?: FrappeFilter[];
  order_by?: string;
  limit_start?: number;
  limit_page_length?: number;
}

export interface FrappeClient {
  /** Any whitelisted method; resolves to the full response. */
  call: FrappeTransport;
  getMeta(doctype: string): Promise<DocMeta>;
  getList<T = Record<string, unknown>>(doctype: string, args: GetListArgs): Promise<T[]>;
  getCount(doctype: string, args: { filters?: FrappeFilter[]; or_filters?: FrappeFilter[] }): Promise<number>;
  /** `frappe.desk.search.search_link`. 0.4.0: also `filters`, `query`, `searchfield`, `ignoreUserPermissions`. */
  searchLink(doctype: string, txt: string, opts?: SearchLinkOptions): Promise<SearchResult[]>;
}

/** Listener for the messages of SUCCESSFUL responses (`_server_messages`: the "Saved" alert, validate_link's "Cannot
 *  Fetch Values", assign_to's "Already in … ToDo list" …). Errors carry theirs in `FrappeError.messages`. */
export type ServerMessagesListener = (messages: FrappeMessage[], method: string) => void;
/** Listener for failed calls (the message host shows Desk's "Server Error" dialog for a 500 with a traceback). */
export type ServerErrorListener = (error: FrappeError, method: string) => void;

/** What `createFrappeClient` returns: the 0.3 client + the 0.4.0 DocumentApi and RecordApi (contract.ts). */
export interface FrappeApi extends FrappeClient, DocumentApi, RecordApi {
  /** Cancel; `workflow` sets the state field first, as Desk does for a workflow doctype (save.py cancel). */
  cancelDoc(doctype: string, name: string, opts?: { workflowStateField?: string; workflowState?: string }): Promise<FrappeDoc>;
  subscribeMessages(listener: ServerMessagesListener): () => void;
  /** Failed calls made through this client. */
  subscribeErrors(listener: ServerErrorListener): () => void;
  /** 0.12.0-record.3: the site's declared optional features (`createFrappeClient({ capabilities })` or the transport's). */
  capabilities?: FrappeCapabilities;
  /** A whitelisted method that answers with a file (Data Export template, print PDF …): Desk's `open_url_post`, without
   *  leaving the page. The server authorises; a refusal arrives as a FrappeError like any call. */
  download(method: string, args: Record<string, unknown>): Promise<DownloadedFile>;
  /** `upload_file`: multipart, same fields as Desk's FileUploader. Throws FrappeError on refusal (write on the target doc). */
  uploadFile(file: Blob, filename: string, opts?: UploadFileOptions): Promise<FrappeDoc>;
}

/** `window.csrf_token`, then `window.frappe.csrf_token`. "None" (what a page rendered without a session token prints)
 *  and "" count as missing: no header is sent, which Frappe accepts when the session has no stored token. */
function defaultCsrf(): string | undefined {
  const w = globalThis as unknown as { csrf_token?: unknown; frappe?: { csrf_token?: unknown } };
  const usable = (t: unknown) => (typeof t === "string" && t.trim() && t.trim() !== "None" ? t : undefined);
  return usable(w.csrf_token) ?? usable(w.frappe?.csrf_token);
}

function fetchTransport(opts: FrappeClientOptions): FrappeTransport {
  return async (method, args) => {
    const token = typeof opts.csrfToken === "function" ? opts.csrfToken() : opts.csrfToken ?? defaultCsrf();
    const headers: Record<string, string> = { "Content-Type": "application/json", Accept: "application/json" };
    if (token) headers["X-Frappe-CSRF-Token"] = token;
    let res: Response;
    try {
      res = await (opts.fetch ?? fetch)(methodUrl(opts, method), {
        method: "POST", credentials: opts.credentials ?? "same-origin", headers, body: JSON.stringify(args),
      });
    } catch (e) {
      throw new FrappeError(e instanceof Error ? e.message : "Network error", 0);
    }
    const text = await res.text();
    let data: Record<string, unknown> = {};
    try { data = text ? (JSON.parse(text) as Record<string, unknown>) : {}; } catch { data = { message: text.slice(0, 200) }; }
    const failed = frappeResponseError(res.status, data);
    if (failed) throw failed;
    return data as FrappeResponse;
  };
}

/** The default binary transport: `fetch` POSTs with the CSRF header; a non-file answer (JSON error) becomes a FrappeError. */
function fetchFilesTransport(opts: FrappeClientOptions): FrappeFilesTransport {
  const token = () => (typeof opts.csrfToken === "function" ? opts.csrfToken() : opts.csrfToken ?? defaultCsrf());
  const doFetch = opts.fetch ?? fetch;
  const failed = async (res: Response): Promise<never> => {
    const text = await res.text();
    let data: Record<string, unknown> = {};
    try { data = text ? (JSON.parse(text) as Record<string, unknown>) : {}; } catch { data = { message: text.slice(0, 200) }; }
    throw toFrappeError(res.status, data);
  };
  const filenameOf = (res: Response, fallback: string) => {
    const cd = res.headers.get("content-disposition") ?? "";
    const star = /filename\*=(?:UTF-8'')?([^;]+)/i.exec(cd); if (star) { try { return decodeURIComponent(star[1].trim().replace(/^"|"$/g, "")); } catch { /* fall through */ } }
    const plain = /filename="?([^";]+)"?/i.exec(cd); return plain ? plain[1] : fallback;
  };
  const network = (e: unknown) => new FrappeError(e instanceof Error ? e.message : "Network error", 0);
  return {
    async download(method, args) {
      const headers: Record<string, string> = { "Content-Type": "application/json", Accept: "*/*" };
      const t = token(); if (t) headers["X-Frappe-CSRF-Token"] = t;
      let res: Response;
      try { res = await doFetch(methodUrl(opts, method), { method: "POST", credentials: opts.credentials ?? "same-origin", headers, body: JSON.stringify(args) }); } catch (e) { throw network(e); }
      const type = res.headers.get("content-type") ?? "";
      if (!res.ok || type.includes("application/json")) return failed(res);
      return { blob: await res.blob(), filename: filenameOf(res, method.split(".").pop() ?? "download"), contentType: type };
    },
    async upload(file, filename, o) {
      const form = new FormData();
      form.append("file", file, filename);
      form.append("is_private", o.isPrivate ? "1" : "0");
      form.append("folder", o.folder ?? "Home");
      if (o.doctype) form.append("doctype", o.doctype);
      if (o.docname) form.append("docname", o.docname);
      if (o.fieldname) form.append("fieldname", o.fieldname);
      if (o.method) form.append("method", o.method);
      if (o.optimize) form.append("optimize", "true");
      if (o.maxWidth != null) form.append("max_width", String(o.maxWidth));
      if (o.maxHeight != null) form.append("max_height", String(o.maxHeight));
      const headers: Record<string, string> = { Accept: "application/json" };
      const t = token(); if (t) headers["X-Frappe-CSRF-Token"] = t;
      let res: Response;
      try { res = await doFetch(methodUrl(opts, "upload_file"), { method: "POST", credentials: opts.credentials ?? "same-origin", headers, body: form }); } catch (e) { throw network(e); }
      const text = await res.text();
      let data: Record<string, unknown> = {};
      try { data = text ? (JSON.parse(text) as Record<string, unknown>) : {}; } catch { data = { message: text.slice(0, 200) }; }
      if (!res.ok || typeof data.exc_type === "string" || data.session_expired) throw toFrappeError(res.status, data);
      return (data.message ?? {}) as FrappeDoc;
    },
  };
}

const json = (v: unknown) => JSON.stringify(v);
const arr = <T,>(v: unknown): T[] => (Array.isArray(v) ? (v as T[]) : []);
const asJson = (v: unknown) => (typeof v === "string" ? v : json(v));

function defaultSession(): SessionUser | undefined {
  const s = (globalThis as unknown as { frappe?: { session?: { user?: unknown; user_fullname?: unknown } } }).frappe?.session;
  return typeof s?.user === "string" && s.user ? { user: s.user, fullName: typeof s.user_fullname === "string" ? s.user_fullname : undefined } : undefined;
}

/** getdoctype `docs` → MetaBundle: the DocType itself, then its child-table DocTypes (load.py:89-96). A top-level
 *  `__messages` in the response (request.js merges it into Desk's dictionary) is folded into `meta.__messages`. */
export function toMetaBundle(doctype: string, res: FrappeResponse): MetaBundle {
  const docs = arr<DocTypeMeta>(res.docs).filter((d) => d && typeof d.name === "string");
  const meta = docs.find((d) => d.name === doctype);
  if (!meta) throw new FrappeError(`No metadata for "${doctype}"`, 404, "DoesNotExistError", { messageKey: "feNoMetadata", messageArgs: [doctype] });
  const children: Record<string, DocTypeMeta> = {};
  for (const d of docs) if (d !== meta) children[d.name] = d;
  const top = res.__messages && typeof res.__messages === "object" ? (res.__messages as Record<string, string>) : undefined;
  const merged = top || meta.__messages ? { ...(top ?? {}), ...(meta.__messages ?? {}) } : undefined;
  return { doctype, meta: merged ? { ...meta, __messages: merged } : meta, children };
}

/** getdoc with the response's `_link_titles` (P35 F3). */
export interface LoadedDocWithTitles extends LoadedDoc {
  /** `_link_titles` of the response, "DocType::name" → title (absent when the server sent none). */
  linkTitles?: Record<string, string>;
}

/** A response's `_link_titles` (load.py `send_link_titles`), non-empty string titles only; undefined when none. */
export function linkTitlesOf(res: Record<string, unknown> | undefined): Record<string, string> | undefined {
  const raw = res?._link_titles;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return undefined;
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) if (typeof v === "string" && v && k.includes("::")) out[k] = v;
  return Object.keys(out).length ? out : undefined;
}

/** docinfo with every list the contract types as required present (a key the server left out becomes []). */
export function normalizeDocInfo(raw: unknown): DocInfo {
  const d = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  return {
    ...d,
    attachments: arr(d.attachments), communications: arr(d.communications), comments: arr(d.comments), versions: arr(d.versions),
    assignments: arr(d.assignments), assignment_logs: arr(d.assignment_logs), shared: arr(d.shared), views: arr(d.views),
    permissions: (d.permissions && typeof d.permissions === "object" ? d.permissions : {}) as DocInfo["permissions"],
    user_info: (d.user_info && typeof d.user_info === "object" ? d.user_info : {}) as DocInfo["user_info"],
  };
}

/**
 * The active Workflow of a DocType from its getdoctype meta: `__workflow_docs` = [Workflow, …its Workflow State docs]
 * (desk/form/meta.py load_workflows; Desk reads it in model/workflow.js `setup`). States get the Workflow State's
 * `style` (indicator colour). Null when the DocType has no active workflow.
 */
export function workflowFromMeta(meta: DocTypeMeta | undefined): WorkflowInfo | null {
  // dedup row 99: one parser (record/workflow.ts); this public shape is its normalised values over the raw rows, so every
  // key the server sent is still there (is_active, idx, …) and the normalised ones (doc_status as a string, style from
  // the Workflow State, override_status / avoid_status_override as 0 | 1) are the same as the record page reads.
  const rec = meta ? recordWorkflowFromMeta(meta) : null;
  if (!rec) return null;
  const wf = arr<Record<string, unknown>>(meta?.__workflow_docs).find((d) => d?.doctype === "Workflow")!;
  const rawStates = arr<Record<string, unknown>>(wf.states);
  const rawTransitions = arr<Record<string, unknown>>(wf.transitions);
  return {
    ...wf, ...definedOnly(rec),
    states: rec.states.map((s, i) => ({ ...rawStates[i], ...definedOnly(s) })),
    transitions: rec.transitions.map((t, i) => ({ ...rawTransitions[i], ...definedOnly(t) })),
  } as WorkflowInfo;
}
const definedOnly = <T extends object>(o: T): Partial<T> => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Partial<T>;

function savedDoc(res: FrappeResponse, fallback: FrappeDoc, method: string): FrappeDoc {
  const doc = arr<FrappeDoc>(res.docs)[0] ?? (res.message && typeof res.message === "object" && !Array.isArray(res.message) ? (res.message as FrappeDoc) : undefined);
  if (doc) return doc;
  // UNVERIFIED (not exercised on a site): Submit of a `queue_in_background` DocType returns nothing (save.py:34-36,
  // workflow.py apply_workflow) — the submission was queued. We return the sent document flagged `__queued: 1`.
  void method;
  return { ...fallback, __queued: 1 };
}

/** @internal The stock `getWorkflow`s: `workflowFromMeta(getMetaBundle(doctype).meta)` — a caller holding that DocType's
 *  meta bundle (the query cache) may derive the same answer from it instead of reading getdoctype again. */
const metaDerivedWorkflow = new WeakSet<object>();
/** @internal True when `fn` is a stock client's `getWorkflow` (derived from the getdoctype meta bundle). */
export function isMetaDerivedWorkflow(fn: unknown): boolean {
  return typeof fn === "function" && metaDerivedWorkflow.has(fn);
}

/** The 0.4.0 DocumentApi + RecordApi over any transport. */
export function createDocumentApis(call: FrappeTransport, session: FrappeClientOptions["session"] = defaultSession): DocumentApi & RecordApi & Pick<FrappeApi, "cancelDoc"> {
  const getMetaBundle = async (doctype: string) => toMetaBundle(doctype, await call("frappe.desk.form.load.getdoctype", { doctype }));
  const getWorkflow = async (doctype: string) => workflowFromMeta((await getMetaBundle(doctype)).meta);
  metaDerivedWorkflow.add(getWorkflow);
  return {
    getMetaBundle,
    async getDoc(doctype, name) {
      const res = await call("frappe.desk.form.load.getdoc", { doctype, name });
      const doc = arr<FrappeDoc>(res.docs)[0];
      // A missing document is NOT an HTTP error in Frappe: getdoc answers 200 `{docs: []}` (load.py:33-38).
      if (!doc) throw new FrappeError(`${doctype} ${name} not found`, 404, "DoesNotExistError", { kind: "not_found" });
      // P35 F3: getdoc also answers `_link_titles` {"DocType::name": title} for the Link / Dynamic Link / child-table link
      // values whose target shows its title (desk/form/load.py:62, 425-480; Desk merges them, request.js:295). They are
      // returned as `linkTitles` and kept on the docinfo (`docinfo._link_titles`), which `useDoc` hands to the form.
      const linkTitles = linkTitlesOf(res);
      const docinfo = normalizeDocInfo(res.docinfo);
      if (linkTitles) docinfo._link_titles = linkTitles;
      return { doc, docinfo, ...(linkTitles ? { linkTitles } : {}) } satisfies LoadedDocWithTitles;
    },
    async getDocInfo(doctype, name) {
      const res = await call("frappe.desk.form.load.get_docinfo", { doctype, name });
      return normalizeDocInfo(res.docinfo);
    },
    async saveDoc(doc, action) {
      return savedDoc(await call("frappe.desk.form.save.savedocs", { doc: json(doc), action }), doc, "savedocs");
    },
    async cancelDoc(doctype: string, name: string, opts: { workflowStateField?: string; workflowState?: string } = {}) {
      const res = await call("frappe.desk.form.save.cancel", {
        doctype, name, ...(opts.workflowStateField && opts.workflowState ? { workflow_state_fieldname: opts.workflowStateField, workflow_state: opts.workflowState } : {}),
      });
      return savedDoc(res, { doctype, name }, "cancel");
    },
    async deleteDoc(doctype, name) {
      await call("frappe.client.delete", { doctype, name });
    },
    async renameDoc(doctype, oldName, newName, opts = {}) {
      const res = await call("frappe.rename_doc", { doctype, old: oldName, new: newName, merge: !!opts.merge });
      return typeof res.message === "string" ? res.message : newName;
    },
    async validateLink(doctype, value, fetchFields) {
      const res = await call("frappe.client.validate_link", { doctype, docname: value, ...(fetchFields?.length ? { fields: json(fetchFields) } : {}) });
      const { name, ...values } = (res.message && typeof res.message === "object" ? res.message : {}) as Record<string, unknown>;
      return { name: typeof name === "string" && name ? name : null, values } satisfies ValidateLinkResult;
    },
    async runDocMethod(doc, method, args) {
      const res = await call("run_doc_method", { docs: json(doc), method, ...(args !== undefined ? { args: json(args) } : {}) });
      return { doc: arr<FrappeDoc>(res.docs)[0], message: res.message };
    },

    getWorkflow,
    async getWorkflowTransitions(doc) {
      const res = await call("frappe.model.workflow.get_transitions", { doc: json(doc) });
      return arr<WorkflowTransition>(res.message);
    },
    async applyWorkflow(doc, action) {
      return savedDoc(await call("frappe.model.workflow.apply_workflow", { doc: json(doc), action }), doc, "apply_workflow");
    },
    async addAssignment(doctype, name, users, opts = {}) {
      const res = await call("frappe.desk.form.assign_to.add", {
        doctype, name, assign_to: json(users),
        ...(opts.description !== undefined ? { description: opts.description } : {}),
        ...(opts.date ? { date: opts.date } : {}),
        ...(opts.priority ? { priority: opts.priority } : {}),
      });
      // Frappe returns at most 5 open assignments (assign_to.py get, LIMIT 5); docinfo.assignments is uncapped.
      return arr<AssignmentInfo>(res.message);
    },
    async removeAssignment(doctype, name, user) {
      return arr<AssignmentInfo>((await call("frappe.desk.form.assign_to.remove", { doctype, name, assign_to: user })).message);
    },
    async addComment(doctype, name, content) {
      const who = (typeof session === "function" ? session() : session) ?? undefined;
      const res = await call("frappe.desk.form.utils.add_comment", {
        reference_doctype: doctype, reference_name: name, content, comment_email: who?.user ?? "", comment_by: who?.fullName ?? who?.user ?? "",
      });
      const c = (res.message ?? {}) as Record<string, unknown>;
      return { ...c, name: String(c.name ?? ""), content: String(c.content ?? content), owner: String(c.owner ?? who?.user ?? ""), creation: String(c.creation ?? ""), comment_type: (c.comment_type as string | undefined) ?? "Comment" } as CommentInfo;
    },
    async updateComment(commentName, content) {
      await call("frappe.desk.form.utils.update_comment", { name: commentName, content });
    },
    async deleteComment(commentName) {
      await call("frappe.client.delete", { doctype: "Comment", name: commentName });
    },
  };
}

export function createFrappeClient(opts: FrappeClientOptions = {}): FrappeApi {
  const transport = opts.transport ?? fetchTransport(opts);
  const files = opts.files ?? (opts.transport
    ? { download: async () => { throw new FrappeError("This client has no file transport (createFrappeClient({ files }))", 0, undefined, { messageKey: "feNoFileTransport" }); }, upload: async () => { throw new FrappeError("This client has no file transport (createFrappeClient({ files }))", 0, undefined, { messageKey: "feNoFileTransport" }); } }
    : fetchFilesTransport(opts));
  const listeners = new Set<ServerMessagesListener>();
  const errorListeners = new Set<ServerErrorListener>();
  const call: FrappeTransport = async (method, args) => {
    let res: FrappeResponse;
    try {
      res = await transport(method, args);
    } catch (e) {
      if (e instanceof FrappeError) for (const l of [...errorListeners]) l(e, method);
      throw e;
    }
    if (listeners.size && res && res._server_messages) {
      const messages = parseServerMessages(res._server_messages);
      if (messages.length) for (const l of [...listeners]) l(messages, method);
    }
    return res;
  };
  return {
    call,
    async getMeta(doctype) {
      const res = await call("frappe.desk.form.load.getdoctype", { doctype });
      const docs = (res.docs ?? []) as DocMeta[];
      const meta = docs.find((d) => d?.name === doctype);
      if (!meta) throw new FrappeError(`No metadata for "${doctype}"`, 404, "DoesNotExistError", { messageKey: "feNoMetadata", messageArgs: [doctype] });
      return meta;
    },
    async getList(doctype, a) {
      const res = await call("frappe.client.get_list", {
        doctype, fields: json(a.fields), filters: json(a.filters ?? []), or_filters: json(a.or_filters ?? []),
        order_by: a.order_by, limit_start: a.limit_start ?? 0, limit_page_length: a.limit_page_length ?? 20,
      });
      return (res.message ?? []) as never[];
    },
    async getCount(doctype, a) {
      const res = await call("frappe.desk.reportview.get_count", { doctype, filters: json(a.filters ?? []), or_filters: json(a.or_filters ?? []) });
      return Number(res.message) || 0;
    },
    async searchLink(doctype, txt, o = {}) {
      // extra get_query keys first (link.js `$.extend(args, q)`), the standard ones after so they always win
      const extra = Object.fromEntries(Object.entries(o.args ?? {}).filter(([, v]) => v !== undefined).map(([k, v]) => [k, v !== null && typeof v === "object" ? json(v) : v]));
      const res = await call("frappe.desk.search.search_link", {
        ...extra,
        doctype, txt, page_length: o.pageLength ?? 10, ...(o.referenceDoctype ? { reference_doctype: o.referenceDoctype } : {}),
        ...(o.filters !== undefined ? { filters: asJson(o.filters) } : {}),
        ...(o.query ? { query: o.query } : {}),
        ...(o.searchfield ? { searchfield: o.searchfield } : {}),
        ...(o.ignoreUserPermissions ? { ignore_user_permissions: 1 } : {}),
      });
      return arr<SearchResult>(res.message);
    },
    ...createDocumentApis(call, opts.session ?? defaultSession),
    subscribeMessages(listener) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    subscribeErrors(listener) {
      errorListeners.add(listener);
      return () => { errorListeners.delete(listener); };
    },
    capabilities: opts.capabilities ?? (transport as FrappeTransport & { capabilities?: FrappeCapabilities }).capabilities,
    download: (method, args) => files.download(method, args),
    uploadFile: (file, filename, o = {}) => files.upload(file, filename, o),
  };
}

/**
 * Any FrappeClient (e.g. a 0.3-style custom one) → FrappeApi. A client from `createFrappeClient` is returned as is;
 * otherwise its own 0.3 methods are kept and the 0.4.0 methods are built over its `call`.
 */
export function withFrappeApi(client: FrappeClient): FrappeApi {
  const c = client as Partial<FrappeApi>;
  if (typeof c.getMetaBundle === "function" && typeof c.addComment === "function" && typeof c.subscribeMessages === "function") return client as FrappeApi;
  const full = createFrappeClient({ transport: client.call });
  return {
    ...full,
    call: client.call,
    getMeta: client.getMeta.bind(client),
    getList: client.getList.bind(client) as FrappeClient["getList"],
    getCount: client.getCount.bind(client),
    searchLink: client.searchLink.bind(client),
  };
}
