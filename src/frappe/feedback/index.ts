/** Foundation feedback (contract §2-3). The Lead re-exports these from src/frappe/index.ts. */
export { FrappeErrorState, describeError } from "./FrappeErrorState";
export { isRawServerFailure, safeErrorText } from "./FrappeErrorState";
export type { FrappeErrorStateProps } from "./FrappeErrorState";
export { FrappeTracebackDialog } from "./FrappeTracebackDialog";
export type { FrappeTracebackDialogProps } from "./FrappeTracebackDialog";
export { FrappeMessagesProvider, useFrappeMessages } from "./messages";
export type { FrappeMessagesApi, FrappeMessagesProviderProps } from "./messages";
export { ServerHtml, htmlToText } from "./ServerHtml";
export { indicatorTone } from "./tone";
// 0.11.0-rc.4 (DSGAPS) — business DocType names in error states / dialogs (GAP-24), the refusal-dialog policy (R-DS-2)
export { FrappeDoctypeNames, useDoctypeLabels, useDoctypeNameSwap, translateDoctypeNames, createDoctypeNameSwap } from "./doctypeNames";
export type { FrappeDoctypeNamesProps } from "./doctypeNames";
export { createRefusalDialogs, DEFAULT_BLOCKING_KINDS, keepsFormDetail } from "./refusal";
export type { RefusalDialogs, RefusalDialogsOptions, RefusalCallOptions } from "./refusal";
