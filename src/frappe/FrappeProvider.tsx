/**
 * FrappeProvider — supplies the Frappe client and, when the app has none, a React Query client.
 * - Inside an app's own `QueryClientProvider`: that client (and its cache) is used.
 * - Otherwise one is created here, with Frappe-aware retries (4xx errors such as PermissionError are not retried).
 * `FrappeListView` wraps itself in one when neither is present, so the simplest use needs no provider at all.
 *
 * 0.4.0: also what Desk has from boot and a React page must supply itself (none of it has a whitelisted 15.110
 * endpoint): the session user and roles (permissions), a translation dictionary (labels), the formatting settings
 * (dates, numbers, currency, time zones) — and the host that shows server messages (msgprint semantics).
 */
import type { FrappeBulkOptions } from "./list/FrappeBulkActions";
import * as React from "react";
import { useLocale } from "../theme/ThemeProvider";
import { announceShellAssistant, readShellAssistant } from "../lib/assistant";

let assistantAsked = false;
import { QueryClient, QueryClientContext, QueryClientProvider } from "@tanstack/react-query";
import { createFrappeClient, FrappeError, withFrappeApi, type FrappeApi, type FrappeCapabilities, type FrappeClient } from "./client";
import { frappeKeys, type FrappeMessage, type RealtimePort } from "./contract";
import { FrappeMessagesProvider } from "./feedback/messages";
import type { FrappeBoot } from "./services/boot";
import type { FormatContext } from "./services/format";
import { tracebackRoleCheck, type FrappeSession } from "./services/permissions";
import { FrappeDoctypeNames } from "./feedback/doctypeNames";
import type { TranslationDictionary } from "./services/translate";

const FrappeContext = React.createContext<FrappeClient | null>(null);
let sameOrigin: FrappeClient | null = null;

/** The provider's client, or a same-origin client with the default options. */
export function useFrappeClient(): FrappeClient {
  return React.useContext(FrappeContext) ?? (sameOrigin ??= createFrappeClient());
}

/** The provider's client with the 0.4.0 DocumentApi + RecordApi (a 0.3-style custom client is upgraded over its `call`). */
export function useFrappeApi(): FrappeApi {
  const client = useFrappeClient();
  return React.useMemo(() => withFrappeApi(client), [client]);
}

export interface FrappeSettings {
  session?: FrappeSession;
  translations?: TranslationDictionary;
  /** DocTypes whose names a Link shows translated, in the UI language (Desk `boot.translated_doctypes`: Country, …). */
  translatedDoctypes?: readonly string[];
  formatContext?: FormatContext;
  /** New-document user defaults (Desk `frappe.defaults.get_user_defaults`, from boot — `userDefaultsFromBoot`). P35:
   *  FrappeForm, FrappeQuickEntry and FrappeListView's default create apply them unless they are given their own. */
  userDefaults?: Record<string, string | string[]>;
  /** 0.11.0-rc.1 (GAP-16 / D-08): the site is in developer mode — error states offer the server traceback. Only what the
   *  host passes (`FrappeProvider developerMode`); never inferred. */
  developerMode?: boolean;
  /** 0.11.0-rc.3 (owner decision D-D2): who may see a traceback — resolved from `FrappeProvider canSeeTraceback`.
   *  A traceback shows only when this is true AND `developerMode` is on. */
  canSeeTraceback?: boolean;
  /** 0.11.0-rc.3 (P36 DS-C1): Desk's `boot.link_title_doctypes` (FrappeProvider `linkTitleDoctypes`). */
  linkTitleDoctypes?: readonly string[];
  /** 0.11.0-rc.1 (GAP-04): the provider's realtime port (`FrappeProvider realtime`), the default of every list and form
   *  below that is given none. */
  realtime?: RealtimePort;
  /** 0.11.0 (unified with dev.15/16): how controls the user is KNOWN not to be allowed to use are shown — see
   *  `FrappeProvider deniedControls`. Resolved: this provider's, else an outer provider's, else "disable". */
  deniedControls?: DeniedControls;
  /** 0.12.0-dev.3: `FrappeProvider bulkDefaults` (this provider's, else an outer provider's). */
  bulkDefaults?: FrappeBulkOptions;
  /** 0.12.0-record.3: `FrappeProvider capabilities` (else the client's — `useFrappeCapabilities`). */
  capabilities?: FrappeCapabilities;
}
/** 0.12.0-record.3: the site's declared optional features — the provider's `capabilities`, else the client's. */
export function useFrappeCapabilities(): FrappeCapabilities {
  const own = React.useContext(SettingsContext).capabilities;
  const api = useFrappeApi();
  return own ?? api.capabilities ?? {};
}
/** `"disable"`: shown disabled with the reason (dev.15/16, the default). `"hide"`: not rendered (0.11.0 final acceptance). */
export type DeniedControls = "disable" | "hide";
const SettingsContext = React.createContext<FrappeSettings>({});
const EMPTY: FormatContext = {};

/** Session, translations and format settings given to the nearest FrappeProvider (none by default). */
export function useFrappeSettings(): FrappeSettings {
  return React.useContext(SettingsContext);
}

/** The provider's `deniedControls` ("disable" unless a provider says "hide"): the one switch every built-in control the
 *  user is known not to be allowed to use follows. Rights unknown are never affected (nothing is offered then). */
export function useDeniedControls(): DeniedControls {
  return React.useContext(SettingsContext).deniedControls ?? "disable";
}

/** The FormatContext for `formatValue` from the provider (`formatContext` prop), or {} (Frappe's defaults). */
export function useFormatContext(): FormatContext {
  return React.useContext(SettingsContext).formatContext ?? EMPTY;
}

const NO_RETRY = new Set(["csrf", "session_expired", "too_large"]);
/** Retry network and server errors (twice), never client errors (permission, validation, CSRF, expired session,
 *  too large — whatever the HTTP status they arrived with). */
export const frappeRetry = (failures: number, error: unknown) =>
  !(error instanceof FrappeError && ((error.status >= 400 && error.status < 500) || NO_RETRY.has(error.kind))) && failures < 2;

export function createFrappeQueryClient(): QueryClient {
  return new QueryClient({ defaultOptions: { queries: { retry: frappeRetry, refetchOnWindowFocus: false } } });
}

export interface FrappeProviderProps {
  /** 0.13.0: when the page boot names no assistant, ask the server's `sf_assistant` method once per page and show the
   *  AssistantLauncher it answers (any installed app may answer; Frappe's override_whitelisted_methods). Default false. */
  discoverAssistant?: boolean;
  /** Default: a same-origin client (session cookie + CSRF from `window.csrf_token`). */
  client?: FrappeClient;
  /** Use this React Query client. Default: the app's, if there is one above; otherwise a new one. */
  queryClient?: QueryClient;
  /** The logged-in user and roles (Desk: `frappe.session.user`, `frappe.user_roles`). Without roles, permissions are
   *  denied (rule 9: missing information denies) from `docinfo.permissions` (see `buildDocPermissions`). */
  session?: FrappeSession;
  /** Source text → translation for the UI language (Desk: boot `__messages`). 15.110's getdoctype sends none. */
  translations?: TranslationDictionary;
  /** DocTypes whose names links show translated (Desk `boot.translated_doctypes`). Default: the boot's. */
  translatedDoctypes?: readonly string[];
  /** Date / number / currency / time-zone settings (Desk: boot `sysdefaults`, `time_zone`, `:Currency`). */
  formatContext?: FormatContext;
  /**
   * Server messages: "show" (default) shows the `_server_messages` of successful calls made through this client
   * (Desk shows them for every response — the "Saved" alert, …) and hosts `useFrappeMessages`; "host" only hosts
   * `useFrappeMessages`; false renders no host (an outer FrappeProvider's, if any, is used).
   */
  serverMessages?: "show" | "host" | false;
  /**
   * What the page's server render injected (`readFrappeBoot()`): fills `session`, `translations` and `formatContext`
   * when those props are not given, and — when no `client` is given — the default client's CSRF token and comment
   * identity. Explicit props win.
   */
  boot?: FrappeBoot;
  /** New-document user defaults for every form below (P35). Default: `boot.userDefaults` (from `readFrappeBoot()`), else
   *  an outer provider's. `false`: none (forms then use only what they are given — `newDocDefaults.userDefaults`). */
  userDefaults?: Record<string, string | string[]> | false;
  /** Route alert messages (`alert: 1`, e.g. "Saved") elsewhere, e.g. to `toast()` from "@solvfast/ui/toast". Default:
   *  the built-in alert region. */
  onAlert?: (message: FrappeMessage) => void;
  /** Run 1 (A-22): apply the session language (`boot.lang`, Desk `frappe.boot.lang`) to the ThemeProvider above —
   *  direction from Frappe's RTL list (ar, he, fa, ps), chrome Arabic for "ar*", else English. Default true when a
   *  `boot` with a language is given; `false` leaves the language to the app. */
  applyBootLanguage?: boolean;
  /**
   * Run 1 (A-61, Desk request.js:133-140, 430-438): what happens when a request made through this provider's queries or
   * mutations answers "session expired" (401 / `session_expired: 1`) — also for background requests no component shows.
   * "redirect": Desk's `/login?redirect-to=<current path>`; a function: the app's own (e.g. a login dialog). Fired once
   * per burst (several failing requests → one call). Omitted: nothing global (each error state still offers Log in).
   */
  onSessionExpired?: "redirect" | ((error: FrappeError) => void);
  /**
   * 0.11.0-rc.1 (GAP-16 / D-08), opt-in: the site is in developer mode (e.g. Desk's `frappe.boot.developer_mode`, which
   * the host reads itself). Error states then offer "Show traceback" — a dialog with the server's traceback as plain
   * text and Copy — when the server sent one (`exc`, only when System Settings allow tracebacks). Default: an outer
   * provider's, else off: normal users never see a traceback.
   */
  developerMode?: boolean;
  /**
   * 0.11.0-rc.3 (owner decision: "traceback only for authorized developers/admins, not just developer_mode"): the
   * viewer may see a server traceback. Required IN ADDITION to `developerMode` — with either missing no traceback is
   * offered. `"system-manager"`: the session user is the Administrator or has the System Manager role
   * (`session.roles`); a function decides from the session; `true` / `false` as given (the host's own role check).
   * Default: an outer provider's, else no one (a behaviour change from rc.1/rc.2, where `developerMode` alone sufficed).
   */
  canSeeTraceback?: boolean | "system-manager" | { roles: readonly string[] } | ((session: FrappeSession | undefined) => boolean);
  /**
   * 0.11.0 (unified with dev.15/16): how the built-in controls the user is KNOWN not to be allowed to use are shown —
   * `FrappeListView` Add / Import / Export (⋯ menu, Actions, selection bar), `FrappeForm` / `SayrRecordPage` Save and Edit,
   * `FrappeRecordMenu` Duplicate / Rename / Delete, `FrappeNewFamilyRecord` Create. `"disable"` (default, dev.15/16):
   * visible, disabled, with the reason. `"hide"` (0.11.0 final acceptance): not rendered. Rights unknown: never offered,
   * in either mode. A disabled control runs nothing; the server still checks every request. Default: an outer
   * provider's, else "disable".
   */
  deniedControls?: DeniedControls;
  /**
   * 0.12.0-dev.3: options every list's selection Actions below start from (`FrappeListView` / `FrappeReportView` `bulk`,
   * `FrappeBulkActions`) — the list's own `bulk` wins key by key (`labels` and `rights` entry by entry). It never turns
   * the Actions on for a list that has them off. E.g. `SAYR_BULK_DEFAULTS` (`@solvfast/ui/sayr`): Apply Assignment Rule
   * becomes Sayr's "Apply Assignment Profile". Default: an outer provider's.
   */
  bulkDefaults?: FrappeBulkOptions;
  /** 0.12.0-record.3: the site's optional features (e.g. `{ sayr: true }` on a Sayr site). Default: an outer provider's,
   *  else the client's (`createFrappeClient({ capabilities })`, or the simulator's own). */
  capabilities?: FrappeCapabilities;
  /** 0.11.0-rc.4 (DSGAPS R-L3): business names of DocTypes for error states below (`FrappeDoctypeNames`) — explicit
   *  `doctypeLabels` (internal → shown) and/or `doctypeNames` shown by their translation. Set once per app. */
  doctypeLabels?: Readonly<Record<string, string>>;
  doctypeNames?: readonly string[];
  /** 0.11.0-rc.3 (P36 DS-C1): Desk's `frappe.boot.link_title_doctypes` (boot.py `get_link_title_doctypes`) — lists show
   *  the title of a Link to these DocTypes (`FrappeListView linkTitleDoctypes` overrides). Default: an outer provider's. */
  linkTitleDoctypes?: readonly string[];
  /**
   * 0.11.0-rc.1 (GAP-04), opt-in: one realtime port for everything below — `createSocketRealtime(socket)` over the app's
   * own Socket.IO client (`connectFrappeRealtime` / `useFrappeSocketRealtime`), or `createManualRealtime()` fed by the
   * app. Lists — FrappeListView, every `useFrappeList` page and the views (`list_update` → reload; merged dev.10), forms
   * (`doc_update` → refresh a clean form / "modified after you opened it" with Reload on a dirty one), progress
   * (the message host's site-wide publish_progress dialog — dev.11 —, `useFrappeProgress`, `FrappeProgressDialog`) and the
   * bell (`useFrappeNotifications`) use it when not given their own; `useDoctypeRealtime` for an app's own list.
   * Default: none (no realtime, as before). An outer provider's is inherited.
   */
  realtime?: RealtimePort;
  children: React.ReactNode;
}

/** `canSeeTraceback` → the settings flag (an outer provider's when this one is given none). */
function resolveTracebackRight(right: FrappeProviderProps["canSeeTraceback"], who: FrappeSession | undefined, outer: boolean | undefined): { canSeeTraceback?: true } {
  const ok = right === undefined ? !!outer
    : typeof right === "function" ? !!right(who)
    // rc.4 (R-L3): "system-manager" is `tracebackRoleCheck()`; `{ roles }` is `tracebackRoleCheck(roles)`
    : right === "system-manager" ? tracebackRoleCheck()(who)
    : typeof right === "object" && right !== null ? tracebackRoleCheck(right.roles)(who)
    : !!right;
  return ok ? { canSeeTraceback: true } : {};
}

/** The `user_id` cookie Frappe sets (Guest after the session ended); false when unreadable. */
/** rc.4: the `user_id` cookie says Guest — the session-expiry check apps can share (DSGAPS sweep). */
export function guestNow(): boolean {
  try { return /(?:^|;\s*)user_id=Guest(?:;|$)/.test(typeof document !== "undefined" ? document.cookie : ""); } catch { return false; }
}

/** Boot languages already applied in this page load (A-22). */
const appliedBootLanguages = new Set<string>();
/** For tests: forget which boot languages were applied. */
export function resetBootLanguageForTests(): void { appliedBootLanguages.clear(); }

/** Desk's login redirect (desk.js `redirect_to_login`): `/login?redirect-to=<path + query>`. */
export function loginRedirectUrl(loc: Pick<Location, "pathname" | "search"> = typeof location !== "undefined" ? location : { pathname: "/", search: "" }): string {
  return `/login?redirect-to=${encodeURIComponent(loc.pathname + loc.search)}`;
}

export function FrappeProvider({ client, queryClient, session, translations, translatedDoctypes, formatContext, boot, userDefaults, serverMessages = "show", onAlert, applyBootLanguage = true, onSessionExpired, developerMode, canSeeTraceback, linkTitleDoctypes, realtime, deniedControls, bulkDefaults, capabilities, doctypeLabels, doctypeNames, discoverAssistant = false, children }: FrappeProviderProps) {
  // Run 1 A-22: the boot language reaches the ThemeProvider ONCE per page load and language (several providers, or one
  // remounted per page, never reset a language the user switched to afterwards)
  const { setLocale } = useLocale();
  const bootLang = boot?.lang;
  React.useEffect(() => {
    if (!applyBootLanguage || !bootLang || appliedBootLanguages.has(bootLang)) return;
    appliedBootLanguages.add(bootLang);
    setLocale(bootLang);
  }, [applyBootLanguage, bootLang, setLocale]);
  const existing = React.useContext(QueryClientContext);
  const [own] = React.useState(() => queryClient ?? (existing ? undefined : createFrappeQueryClient()));
  // one FrappeApi per client: hooks (useFrappeApi) and the server-message subscription then share the same object,
  // also for a 0.3-style custom client (withFrappeApi wraps it once); it still implements FrappeClient
  const value = React.useMemo(
    () => withFrappeApi(client ?? createFrappeClient(boot ? { csrfToken: boot.csrfToken, session: { user: boot.session.user, fullName: boot.session.fullName } } : {})),
    [client, boot],
  );
  // 0.13.0 (`discoverAssistant`): the site's assistant, once per page, when the page boot does not name it (AssistantLauncher v2): any installed
  // app may answer `sf_assistant` (Frappe's override_whitelisted_methods); AppShell shows the launcher once announced.
  React.useEffect(() => {
    const g = globalThis as { __sf_boot?: { assistant?: unknown } | null };
    if (!discoverAssistant || assistantAsked || (g.__sf_boot && "assistant" in g.__sf_boot)) return;
    assistantAsked = true;
    void Promise.resolve(value.call("sf_assistant", {}))
      .then((r) => announceShellAssistant(readShellAssistant(r?.message) ?? null))
      .catch(() => announceShellAssistant(null));
  }, [value, discoverAssistant]);
  const outer = React.useContext(SettingsContext);
  const settings = React.useMemo(
    () => ({
      ...resolveTracebackRight(canSeeTraceback, session ?? boot?.session ?? outer.session, outer.canSeeTraceback),
      ...((linkTitleDoctypes ?? outer.linkTitleDoctypes) ? { linkTitleDoctypes: linkTitleDoctypes ?? outer.linkTitleDoctypes } : {}),
      session: session ?? boot?.session ?? outer.session,
      translations: translations ?? boot?.translations ?? outer.translations,
      translatedDoctypes: translatedDoctypes ?? boot?.translatedDoctypes ?? outer.translatedDoctypes,
      formatContext: formatContext ?? boot?.formatContext ?? outer.formatContext,
      userDefaults: userDefaults === false ? undefined : userDefaults ?? boot?.userDefaults ?? outer.userDefaults,
      ...((developerMode ?? outer.developerMode) ? { developerMode: true } : {}),
      ...((realtime ?? outer.realtime) ? { realtime: realtime ?? outer.realtime } : {}),
      ...((deniedControls ?? outer.deniedControls) ? { deniedControls: deniedControls ?? outer.deniedControls } : {}),
      ...((bulkDefaults ?? outer.bulkDefaults) ? { bulkDefaults: bulkDefaults ?? outer.bulkDefaults } : {}),
      ...((capabilities ?? outer.capabilities) ? { capabilities: capabilities ?? outer.capabilities } : {}),
    }),
    [session, translations, translatedDoctypes, formatContext, boot, outer, userDefaults, developerMode, canSeeTraceback, linkTitleDoctypes, realtime, deniedControls, bulkDefaults, capabilities],
  );
  // Run 1 A-61: a global session-expiry handler over the active query client (queries and mutations), once per burst
  const activeQc = own ?? existing;
  const sessionUserRef = React.useRef<string | undefined>(undefined);
  sessionUserRef.current = (session ?? boot?.session ?? outer.session)?.user;
  // 0.11.0 final acceptance (owner task §5.5, caches keyed without the user): the Frappe query keys (`frappeKeys`) name
  // doctype + name only, so docs / docinfo (`docinfo.permissions`, shares) and DocPerm-bearing metas fetched for one
  // user must not serve the next. When the session user CHANGES on this query client (not on first mount, not when it
  // is merely re-supplied), every `["sf-frappe", …]` entry is reset: its data dropped, active ones refetched for the new user.
  const userNow = sessionUserRef.current;
  const cachedUserRef = React.useRef<{ qc: unknown; user: string | undefined } | undefined>(undefined);
  React.useEffect(() => {
    const prev = cachedUserRef.current;
    cachedUserRef.current = { qc: activeQc, user: userNow };
    if (!activeQc || !prev || prev.qc !== activeQc || prev.user === undefined || prev.user === userNow) return;
    // reset (not remove): mounted observers lose the old data at once and refetch for the new user; inactive entries are cleared
    void activeQc.resetQueries({ queryKey: frappeKeys.all });
  }, [activeQc, userNow]);
  const expiredRef = React.useRef(onSessionExpired);
  expiredRef.current = onSessionExpired;
  React.useEffect(() => {
    if (!onSessionExpired || !activeQc) return;
    let last = 0;
    const seen = (error: unknown) => {
      // rc.2 (D-13, Desk request.js:148-151): Frappe says `session_expired` only on the FIRST request after expiry; later
      // ones are plain 403s for Guest. A 403 while this page's user was signed in and the `user_id` cookie now says Guest
      // is the same expiry.
      if (error instanceof FrappeError && error.status === 403 && guestNow() && sessionUserRef.current && sessionUserRef.current !== "Guest") { /* expired */ }
      else if (!(error instanceof FrappeError) || error.kind !== "session_expired") return;
      const now = Date.now();
      if (now - last < 5000) return;
      last = now;
      const h = expiredRef.current;
      if (h === "redirect") { if (typeof window !== "undefined") window.location.assign(loginRedirectUrl()); }
      else h?.(error);
    };
    const offQ = activeQc.getQueryCache().subscribe((e) => { if (e.type === "updated" && e.action.type === "error") seen(e.action.error); });
    const offM = activeQc.getMutationCache().subscribe((e) => { if (e.type === "updated" && e.action.type === "error") seen(e.action.error); });
    return () => { offQ(); offM(); };
  }, [activeQc, !!onSessionExpired]); // eslint-disable-line react-hooks/exhaustive-deps
  const source = serverMessages === "show" ? value : undefined;
  // Merged rc.5 + dev.11: the message host sits INSIDE the settings and the DocType names, so its dialogs (showError,
  // Server Error) use the same names and the same traceback right as the error states; it receives the provider's
  // realtime port (site-wide publish_progress) and the resolved traceback right (developerMode AND canSeeTraceback).
  let inner: React.ReactNode = serverMessages
    ? <FrappeMessagesProvider source={source} onAlert={onAlert} realtime={settings.realtime} canSeeTraceback={!!(settings.developerMode && settings.canSeeTraceback)}>{children}</FrappeMessagesProvider>
    : children;
  if (doctypeLabels || doctypeNames) inner = <FrappeDoctypeNames labels={doctypeLabels} doctypes={doctypeNames}>{inner}</FrappeDoctypeNames>;
  inner = <SettingsContext.Provider value={settings}>{inner}</SettingsContext.Provider>;
  inner = <FrappeContext.Provider value={value}>{inner}</FrappeContext.Provider>;
  return own ? <QueryClientProvider client={own}>{inner}</QueryClientProvider> : inner;
}
