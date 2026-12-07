// Round 3 (Addendum B): in-app navigation, Back and URL list state — router-free contracts (docs/changes/rc4-RESPLIST.md)
export { createBrowserNavigationAdapter, createRouterNavigationAdapter, readNavDepth, resolveInAppHref, safeInAppHref, isWithinBasePath, normalizeBasePath, NAV_DEPTH_KEY, NAV_FROM_KEY } from "./adapter";
export type { NavigationAdapter, NavigationLocation, BrowserNavigationAdapterOptions, RouterNavigationAdapterOptions } from "./adapter";
export { NavigationProvider, useNavigation, useBackAction, useNavigationLocation } from "./NavigationProvider";
export type { NavigationProviderProps, BackAction } from "./NavigationProvider";
export { useUrlListState, parseUrlListState, listStateToSearch, listSignature, simpleUrlFilterCodec, URL_LIST_KEYS } from "./urlListState";
export type { UrlFilterCodec, UrlListKeys, UrlListState, UrlListStateInput, UseUrlListStateOptions, UrlListStateApi } from "./urlListState";
// 0.12.0-record.3 (D): leave guards — a dirty page asks before an adapter navigation (navigate / back)
export { addLeaveGuard, runGuarded, hasLeaveGuards } from "./leaveGuard";
export type { LeaveGuard } from "./leaveGuard";
