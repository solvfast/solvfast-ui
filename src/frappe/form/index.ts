/**
 * Frappe forms (0.4.0, A3): FrappeForm and its parts, the field dispatcher, Link / Dynamic Link, child tables, Table
 * MultiSelect, formEvents (D-24) and the behaviour engine (model/, D-23). The Lead re-exports this barrel from
 * src/frappe/index.ts.
 */
export { FrappeForm } from "./FrappeForm";
export type { FrappeFormProps, FrappeFormMenuOptions, FrappeFormConnectionsOptions } from "./FrappeForm";
export { FrappeFormView } from "./FrappeFormView";
export type { FrappeFormViewProps, FrappeFormMenuContext, FrappeFormHeaderContext, FormPermissions, LinkedDoc, SaveAction as FormSaveAction } from "./FrappeFormView";
export { FrappeField, dataOptionInvalid } from "./FrappeField";
export type { FrappeFieldProps } from "./FrappeField";
export { FrappeLinkField, FrappeDynamicLinkField, parseLinkFilters, mergeLinkFilters } from "./FrappeLinkField";
export { linkTitleCache, useLinkTitles } from "./linkTitles";
export type { LinkTitleCache } from "./linkTitles";
export type { FrappeLinkFieldProps, FrappeDynamicLinkFieldProps } from "./FrappeLinkField";
export { FrappeChildTable, gridColumns, useLocalTableController } from "./FrappeChildTable";
export type { FrappeChildTableProps, TableController } from "./FrappeChildTable";
export { FrappeTableMultiSelect } from "./FrappeTableMultiSelect";
export type { FrappeTableMultiSelectProps } from "./FrappeTableMultiSelect";
export { FrappeFormServices, useFormServices } from "./services";
export type { FormServices, CreateNewRequest } from "./services";
export { runEvent, resolveLinkQuery } from "./events";
export type { CustomButton, FormController, FormEventHandler, FormEvents, FormEventsConfig, LinkQuery, ResolvedLinkQuery } from "./events";
export * from "./model";
// P35 form
export { FrappeQuickEntry, useQuickEntryHost } from "./FrappeQuickEntry";
export type { FrappeQuickEntryProps } from "./FrappeQuickEntry";
export { useUnsavedChangesBlocker, useUnsavedChangesDialog } from "./unsavedChanges";
export { UnsavedChangesDialog, type UnsavedChangesDialogProps } from "./UnsavedChangesDialog";
export type { UnsavedChangesBlocker, UnsavedChangesBlockerOptions, UnsavedChangesDialogApi, UnsavedChangesDialogOptions } from "./unsavedChanges";
export { defaultLinkHref } from "./services";
// P36b attachimage — Desk's Attach / Attach Image controls (attach.js, attach_image.js) and the image_field menu (user_image.js)
export { FrappeAttachField, useFrappeAttach, attachUploadOptions, fileIdForUrl, MAX_FILE_SIZE_METHOD, ATTACH_FIELD_FOLDER } from "./FrappeAttachField";
export type { FrappeAttachFieldProps, UseFrappeAttachOptions } from "./FrappeAttachField";
export { FrappeAttachHost, useAttachHost, attachSaveAction } from "./attachHost";
export type { FrappeAttachHostValue } from "./attachHost";
export { FrappeFormImage } from "./FrappeFormImage";
export type { FrappeFormImageProps } from "./FrappeFormImage";
// P36d fields — Desk's split_emails (utils.js:839-853), used with dataOptionInvalid by apps that check addresses
export { splitEmails } from "./FrappeField";
// P36e ftypes — Desk's Icon control over Frappe's sprite (icon.js), and the supported-but-partial fieldtypes
export { FrappeIconField, FrappeIconGlyph, FRAPPE_ICON_NAMES, deskIconNames, hasFrappeIcon } from "./FrappeIconField";
export type { FrappeIconFieldProps } from "./FrappeIconField";
export { PARTIAL_FIELDTYPES } from "./model/fieldtypes";
// P36e mock — FrappeField without a Frappe server: local Link services over host rows, a no-server client, capabilities
export {
  FrappeLocalForm, createLocalFormServices, localSearchLink, localValidateLink, localLinkTitle, createNoServerClient, noServerClient,
  localModeError, useFormCapabilities, SERVER_CAPABILITIES, LOCAL_CAPABILITIES,
} from "./localServices";
export type { FrappeLocalFormProps, LocalFormServicesOptions, LocalLinkSource, LocalLinkTarget, LocalRow, LocalTargetMeta, FormCapabilities } from "./localServices";
// 0.11.0-rc.4 (R-Y3) field-control registry contract
export type { FrappeFieldControlProps } from "./services";
// 0.11.0-rc.4 (R-Y5) site date formats for DateField / TimeField / DateTimeField
export { FrappeDateDisplay } from "./FrappeDateDisplay";
