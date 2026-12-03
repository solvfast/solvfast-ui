/** Foundation services (pure functions). The Lead re-exports these from src/frappe/index.ts. */
export { formatValue, numberFormatPrecision, formatNumber, formatCurrency, formatDate, formatDatetime, formatTime, formatDuration, secondsToDuration, roundNumber, fieldCurrency, convertZone, defaultFormatContext, parseUserDate, datetimeToUserInput, datetimeFromUserInput, systemTimeToEpoch, currencyInfoFromRecord, withCurrencyRecords, currencySymbolOf } from "./format";
export type { FormatContext, CurrencyInfo, RoundingMethod } from "./format";
export { translateLabel, translateText, withTranslations } from "./translate";
export type { TranslationDictionary } from "./translate";
export { buildDocPermissions, rolePermissions, readOnlyPermissions, isWorkflowReadOnly, fieldDisplayStatus, controlDisplayStatus, isFetchLocked, isNullValue, PERM_TYPES, canImport, canExport, readableFields, permissionsKnown, isAdministrator } from "./permissions";
export type { FrappeSession, BuildPermissionsInput, Level0Rights, RolesOrSession } from "./permissions";
export { applySavedDoc, applyDeletedDoc, applyRenamedDoc, applyDocInfoChange, applyRealtimeEvent, seedDocInfo } from "./cache";
export { createSocketRealtime, createManualRealtime, hasRealtimeEvents } from "./realtime";
export type { SocketLike, RealtimeEventsPort, RealtimeHub } from "./realtime";
export { resolveIndicator, colourTone, styleColour, styleTone, feedbackTone, toListTone, STYLE_COLOUR } from "./indicator";
export type { IndicatorInput as ResolveIndicatorInput, IndicatorResult, IndicatorSource as ResolvedIndicatorSource, IndicatorToneName, IndicatorWord } from "./indicator";
export { readFrappeBoot, formatContextFromBoot } from "./boot";
export type { FrappeBoot, FrappeBootPayload } from "./boot";
export { useFrappeTranslate, type FrappeTranslate } from "./useTranslate";
// 0.11.0-rc.4 (DSGAPS) — traceback role contract (GAP-16), the site's realtime connector (R-DS-1), prefs on the User (R-DS-3)
export { DEFAULT_TRACEBACK_ROLES, tracebackRoleCheck } from "./permissions";
export { connectFrappeRealtime, useFrappeSocketRealtime, frappeRealtimeOrigin, resetFrappeRealtimeForTests } from "./socket";
export type { FrappeRealtimeOptions, FrappeIoSocket, FrappeIoFactory } from "./socket";
export { saveUserLanguage, saveUserTheme, createUserPrefs, bootThemePreference, deskThemeOf, uiLanguageOf } from "./userPrefs";
export type { DeskTheme, UserPrefsInput, UserPrefsSaver } from "./userPrefs";
// 0.11.0 final acceptance (owner task §5) — the canonical fail-closed action contract (delegates to src/lib/actions.ts)
export { permitted, onlyPermitted, hasPermittedActions } from "./permissions";
export type { RightsInput, PermissionGatedAction } from "./permissions";
