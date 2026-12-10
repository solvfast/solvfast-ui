/**
 * @solvfast/ui — core entry. Explicit, intentional exports only.
 * This entry must never import the Frappe layer or @tanstack/* (enforced by scripts/check-boundaries.mjs).
 */

// Theme
export { ThemeProvider, useTheme, useLocale, usePortalContainer, isRtlLanguage, RTL_LANGUAGES } from "./theme/ThemeProvider";
export type { Theme, ThemePreference, Direction, StorageKeys, ThemeProviderProps } from "./theme/ThemeProvider";
export { defaultMessages } from "./theme/messages";
export type { Language, Messages } from "./theme/messages";
// Brand colours and the workspace background (0.7.0-dev.7)
export { applyBrandTheme, brandTokens, hexToHsl, DEFAULT_BRAND_COLORS } from "./theme/brand";
export type { BrandColors } from "./theme/brand";
export { BrandTheme } from "./theme/BrandTheme";
export type { BrandThemeProps } from "./theme/BrandTheme";
export {
  colorBackground, imageLayerStyle, imageOverlayStyle, isImageBackground, presetBackground,
  BACKGROUND_PRESETS, BACKGROUND_INTENSITY_CAP, BACKGROUND_MAX_COLORS, DEFAULT_WORKSPACE_BACKGROUND,
} from "./theme/workspaceBackground";
export type { WorkspaceBackground, WorkspaceBackgroundMode, WorkspaceBackgroundStyle, BackgroundPreset } from "./theme/workspaceBackground";
export { WorkspaceBackdrop } from "./theme/WorkspaceBackdrop";
export type { WorkspaceBackdropProps } from "./theme/WorkspaceBackdrop";

// Utilities
export { cn } from "./lib/cn";

// Primitives (vendored from DS v0.3.0 with Sear's effective look — VENDORED.md)
export { Button, buttonVariants } from "./primitives/button";
export { ICON_SIZE, ICON_CLASS, ICON_BUTTON_CLASS } from "./primitives/icon";
export type { IconSize } from "./primitives/icon";
export type { ButtonProps } from "./primitives/button";
export { Denied } from "./primitives/denied";
export { Input } from "./primitives/input";
export { Textarea } from "./primitives/textarea";
export { Label } from "./primitives/label";
export { Badge, badgeVariants } from "./primitives/badge";
export type { BadgeProps } from "./primitives/badge";
export { Card, CardHeader, CardFooter, CardTitle, CardDescription, CardContent } from "./primitives/card";
export {
  Select, SelectGroup, SelectValue, SelectTrigger, SelectContent, SelectLabel, SelectItem, SelectSeparator,
  SelectScrollUpButton, SelectScrollDownButton,
} from "./primitives/select";
export { Checkbox } from "./primitives/checkbox";
export { Switch } from "./primitives/switch";
export { Tabs, TabsList, TabsTrigger, TabsContent } from "./primitives/tabs";
export { Separator } from "./primitives/separator";
export { Avatar, AvatarImage, AvatarFallback } from "./primitives/avatar";
export { Skeleton } from "./primitives/skeleton";
export { ScrollArea, ScrollBar } from "./primitives/scroll-area";
export { Tooltip, TooltipTrigger, TooltipContent, TooltipProvider } from "./primitives/tooltip";
export { Popover, PopoverTrigger, PopoverContent, PopoverAnchor } from "./primitives/popover";
export {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem, DropdownMenuCheckboxItem,
  DropdownMenuRadioItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuShortcut, DropdownMenuGroup,
  DropdownMenuPortal, DropdownMenuSub, DropdownMenuSubContent, DropdownMenuSubTrigger, DropdownMenuRadioGroup,
} from "./primitives/dropdown-menu";
export {
  Command, CommandDialog, CommandInput, CommandList, CommandEmpty, CommandGroup, CommandItem, CommandShortcut,
  CommandSeparator,
} from "./primitives/command";
export {
  Dialog, DialogPortal, DialogOverlay, DialogTrigger, DialogClose, DialogContent, DialogHeader, DialogFooter,
  DialogTitle, DialogDescription,
} from "./primitives/dialog";
export {
  AlertDialog, AlertDialogPortal, AlertDialogOverlay, AlertDialogTrigger, AlertDialogContent, AlertDialogHeader,
  AlertDialogFooter, AlertDialogTitle, AlertDialogDescription, AlertDialogAction, AlertDialogCancel,
} from "./primitives/alert-dialog";
export {
  Sheet, SheetPortal, SheetOverlay, SheetTrigger, SheetClose, SheetContent, SheetHeader, SheetFooter, SheetTitle,
  SheetDescription,
} from "./primitives/sheet";
export { Table, TableHeader, TableBody, TableFooter, TableHead, TableRow, TableCell, TableCaption } from "./primitives/table";
export { RadioGroup, RadioGroupItem } from "./primitives/radio-group";
export { Stepper } from "./primitives/stepper";
export type { StepperStep, StepState } from "./primitives/stepper";
export { Calendar } from "./primitives/calendar";
export { DateField, TimeField, DateTimeField } from "./primitives/date-time-field";

// Merged components (0.3.0): the rest of PMO's components/ui — DS v0.3.0 primitives and PMO's own pieces (VENDORED.md).
// Charts and forms are separate entries: @solvfast/ui/chart (recharts) and @solvfast/ui/form (react-hook-form).
export { Alert, AlertTitle, AlertDescription } from "./primitives/alert";
export { Progress } from "./primitives/progress";
export { Toggle, toggleVariants } from "./primitives/toggle";
export { ToggleGroup, ToggleGroupItem } from "./primitives/toggle-group";
export { StatusDot } from "./primitives/status-dot";
export { Pill } from "./primitives/pill";
export { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from "./primitives/accordion";
export { Collapsible, CollapsibleTrigger, CollapsibleContent } from "./primitives/collapsible";
export {
  Breadcrumb, BreadcrumbList, BreadcrumbItem, BreadcrumbLink, BreadcrumbPage, BreadcrumbSeparator, BreadcrumbEllipsis,
} from "./primitives/breadcrumb";
export {
  Pagination, PaginationContent, PaginationLink, PaginationItem, PaginationPrevious, PaginationNext, PaginationEllipsis,
} from "./primitives/pagination";
export { Slider } from "./primitives/slider";
export { AspectRatio } from "./primitives/aspect-ratio";
export { HoverCard, HoverCardTrigger, HoverCardContent } from "./primitives/hover-card";
export {
  ContextMenu, ContextMenuTrigger, ContextMenuContent, ContextMenuItem, ContextMenuCheckboxItem, ContextMenuRadioItem,
  ContextMenuLabel, ContextMenuSeparator, ContextMenuShortcut, ContextMenuGroup, ContextMenuPortal, ContextMenuSub,
  ContextMenuSubContent, ContextMenuSubTrigger, ContextMenuRadioGroup,
} from "./primitives/context-menu";
export {
  Menubar, MenubarMenu, MenubarTrigger, MenubarContent, MenubarItem, MenubarSeparator, MenubarLabel, MenubarCheckboxItem,
  MenubarRadioGroup, MenubarRadioItem, MenubarPortal, MenubarSubContent, MenubarSubTrigger, MenubarGroup, MenubarSub,
  MenubarShortcut,
} from "./primitives/menubar";
export {
  navigationMenuTriggerStyle, NavigationMenu, NavigationMenuList, NavigationMenuItem, NavigationMenuContent,
  NavigationMenuTrigger, NavigationMenuLink, NavigationMenuIndicator, NavigationMenuViewport,
} from "./primitives/navigation-menu";
export { SearchCombobox } from "./primitives/search-combobox";
export type { ComboOption, SearchComboboxProps } from "./primitives/search-combobox";
export { RichText, RichTextEditor, sanitizeHtml, htmlIsEmpty, type SanitizeProfile } from "./primitives/rich-text-editor";
export type { RichTextProps, RichTextEditorProps } from "./primitives/rich-text-editor";
export { PageHeader } from "./primitives/page-header";
export type { PageHeaderProps } from "./primitives/page-header";
export { EditableTitle } from "./primitives/editable-title";
export type { EditableTitleProps } from "./primitives/editable-title";

// Number cards: the Design System's stat card and Sear Studio's overview card
export { StatCard, IconStatCard } from "./cards/StatCard";
export type { StatCardProps, IconStatCardProps } from "./cards/StatCard";

// App shell (Sear's StudioShell, made configurable — increment 5.2)
export { AppShell } from "./shell/AppShell";
export type { AppShellProps } from "./shell/AppShell";
export { useShellCrumb, ShellCrumbContext, useShellCrumbHost } from "./primitives/shell-crumb";
// 0.12.0-record.3 (L): a page with its own Back makes the shell's phone Back yield (one Back)
export { useShellOwnBack, useShellOwnBackHost, ShellOwnBackContext } from "./primitives/shell-back";
export type { ShellOwnBackApi } from "./primitives/shell-back";
export { AssistantLauncher, readShellAssistant, useShellAssistant, announceShellAssistant, setAssistantRecord } from "./shell/AssistantLauncher";
export type { AssistantLauncherProps, ShellAssistant, AssistantRecord, AssistantContext } from "./shell/AssistantLauncher";
// 0.13.0: AI Copilot layer (agent-core + AgentProvider + hooks; docs/guides/ai-copilot.md)
export * from "./agent";
export { Navbar } from "./shell/Navbar";
export type { NavbarProps, NavbarSearch } from "./shell/Navbar";
export { Sidebar } from "./shell/Sidebar";
export type { SidebarProps, ShellBrand } from "./shell/Sidebar";
export { MobileNav } from "./shell/MobileNav";
export type { MobileNavProps } from "./shell/MobileNav";
export { Breadcrumbs } from "./shell/Breadcrumbs";
export type { BreadcrumbsProps, BreadcrumbsItem } from "./shell/Breadcrumbs";
export { AppSwitcher } from "./shell/AppSwitcher";
export type { AppSwitcherProps, SwitcherApp, SwitcherSection } from "./shell/AppSwitcher";
export { NotificationPanel } from "./shell/NotificationPanel";
export type { NotificationPanelProps, NotificationItem } from "./shell/NotificationPanel";
export { UserMenu, userInitials } from "./shell/UserMenu";
export type { UserMenuProps, ShellUser, ShellUserMenuItem } from "./shell/UserMenu";
export { CompanyLogo } from "./shell/CompanyLogo";
export type { CompanyLogoProps } from "./shell/CompanyLogo";
export { defaultIsActive, pathMatches, deepestActive, loc } from "./shell/nav";
export type { NavItem, Localized, IsActive } from "./shell/nav";
export { relativeTime, timeGroup } from "./lib/relative-time";
export type { TimeGroup } from "./lib/relative-time";

// List View (Sear's DataGrid look + PMO's list features — increment 5.3)
export { ListView } from "./list/ListView";
export type { ListViewProps, ListViewControls, RowAction } from "./list/ListView";
export { useListState } from "./list/useListState";
export type { UseListStateOptions, ListQueryState, ListState } from "./list/useListState";
export { ListTable, GroupedListTable, DefaultCell } from "./list/parts/ListTable";
export type { ListTableProps, ListLikeConfig, ListActivity } from "./list/parts/ListTable";
export { FilterBuilder, FilterValueInput } from "./list/parts/FilterBuilder";
export type { FilterBuilderProps, LoadOptions } from "./list/parts/FilterBuilder";
export { SavedFilters, ColumnManager, QuickFilters, SortMenu, GroupByMenu } from "./list/parts/Toolbar";
export { ListPagination, BulkActionBar, ListActionsMenu, useBulkActionRunner, resolveBulkActions } from "./list/parts/ListFooter";
export type { BulkAction, BulkActionContext, BulkActionConfirm } from "./list/parts/ListFooter";
export {
  applyFilterQuery, activeConditionCount, newCondition, OPERATORS_BY_TYPE, EMPTY_QUERY, getQuickValue, setQuickValue,
  operatorsFor, defaultOperator, operatorLabelKey, TIMESPANS, timespanRange, splitRange, joinRange,
} from "./list/model/filters";
export type { FilterField, FilterQuery, FilterCondition, Operator, FieldType, FiscalYear, Timespan } from "./list/model/filters";
export { mergeColumns, filterFieldsFromColumns } from "./list/model/columns";
export type { ColumnDef } from "./list/model/columns";
export { compareValues, sortRows } from "./list/model/sort";
export type { SortState } from "./list/model/sort";
export { groupRows } from "./list/model/group";
export type { GroupByOption, RowGroup } from "./list/model/group";
export { createLocalStorageAdapter } from "./list/model/storage";
export type { ListPrefs, ListPrefsStorage, SavedFilter, SavedFiltersStorage } from "./list/model/storage";

// 0.4.0 — generic record pieces (Frappe-free). docs/CONTRACT-0.4.md §1
export { Timeline, filterItems, sortItems, CommentComposer, CommentRichEditor, draftToHtml, htmlToDraft, AssigneeGroup, AssignPicker, AssignDialog, ActionBar, StatusBadge, LikeToggle } from "./record";
export type {
  TimelineProps, TimelineLabels, TimelineFilter, CommentComposerProps, CommentComposerLabels, CommentDraft, CommentRichEditorProps, AssigneeGroupProps, AssignPickerProps,
  AssignLabels, AssignDialogProps, AssignDialogLabels, ActionBarProps, ActionBarLabels, StatusBadgeProps, LikeToggleProps, Tone, RecordUser, TimelineKind, TimelineChange, TimelineItem,
  Assignee, AssignDetails, MentionOption, UserOption, LifecycleStateItem, LifecycleActionItem,
} from "./record";

// 0.4.0 — generic field controls (Frappe-free). docs/CONTRACT-0.4.md §1
export * from "./fields";

// 0.4.0 — list actions context (A2)
export { ListActionsContext, useListActions } from "./list/ListActionsContext";
// Plain-text use of timeline summaries (aria-label, copy, export): strip the bidi isolates.
export { stripIsolates } from "./record/format";
// 0.4.0 — nested-set filter operators (Frappe filter.js:32-36)
export { NESTED_SET_OPERATORS, NESTED_SET_LABEL, isNestedSetOperator, operatorLabel } from "./list/model/filters";
export type { NestedSetOperator } from "./list/model/filters";

// 0.6.0 — Core Export / Import (the Design System's Export Data dialog and Data Import tool, without a backend)
export { ExportDialog, useExportDialogLabels } from "./list/io/ExportDialog";
export type { ExportDialogProps, ExportDialogLabels } from "./list/io/ExportDialog";
export { mandatorySelection, orderedSelection, buildCsv, parseCsv, saveBlob } from "./list/io/export";
export type { ExportFileType, ExportRecords, ExportField, ExportGroup, ExportRequest } from "./list/io/export";
export { ListPrintDialog, listCellText, LIST_PRINT_CAP } from "./list/io/ListPrintDialog";
export type { ListPrintDialogProps, ListPrintScope, ListPrintScopeKind, ListPrintSource } from "./list/io/ListPrintDialog";
export { DataImportDialog } from "./list/io/DataImportDialog";
export type { DataImportDialogProps, DataImportAdapter, ImportRunInput, ImportRunResult } from "./list/io/DataImportDialog";
export { ImportPreviewTable, ImportWarningsPanel, ColumnMappingForm, DONT_IMPORT, useDataImportLabels, useImportDialogLabels } from "./list/io/ImportParts";
export type { ImportPreviewTableProps, ImportWarningsPanelProps, ColumnMappingFormProps, ImportColumnView, GroupedImportWarnings, ImportFieldOption } from "./list/io/ImportParts";
export { autoMapColumns, mapRow, validateImport, isMandatoryFor, importableRows, importPreviewColumns, normalizeHeader } from "./list/io/importModel";
export type { ImportField, ImportType, ParsedImportFile, ColumnMap, ImportDuplicateCheck, ImportRowCheck, ImportValidation } from "./list/io/importModel";
export {
  DATA_IMPORT_LABELS_EN, DATA_IMPORT_LABELS_AR, IMPORT_DIALOG_LABELS_EN, IMPORT_DIALOG_LABELS_AR, fmt as formatImportMessage,
  importStatusLabel, importStatusTone, importResultHeadline,
} from "./list/io/importLabels";
export type { DataImportLabels, ImportDialogExtraLabels, ImportDialogLabels } from "./list/io/importLabels";

// P35 record — generic record menu, connections, e-mail composer, print preview, rename and reminder dialogs (Frappe-free)
export {
  RecordMenu, groupMenuItems, RenameDialog, PrintPreviewFrame, printSrcDoc, ConnectionsPanel, EmailComposer, isValidEmail, ReminderDialog, toFrappeDatetime,
  remindAtFor, reminderSetText,
} from "./record";
export type {
  RecordMenuProps, RecordMenuItem, RecordMenuConfirm, RecordMenuLabels, RenameDialogProps, PrintPreviewFrameProps, ConnectionsPanelProps, ConnectionGroup,
  ConnectionItem, EmailComposerProps, EmailDraft, EmailAttachmentOption, ReminderDialogProps, RemindIn,
} from "./record";

// P35 core — generic capabilities the CRM audit found missing (docs/components/p35-core.md)
export { STATUS_PALETTE, resolveStatusColor, statusColorStyles } from "./primitives/status-dot";
export type { LifecycleStep } from "./record";
// Lifecycle — the shared record lifecycle rail + diagram look (CRM, Tickets). docs/components/record.md §9
export { RecordHeaderCard, RecordHeaderIcon, FieldPreview, previewKind } from "./record";
// RecordPage — the CRM record page layout and header quick actions (0.8.0-dev.2). docs/components/record.md §11
export { RecordPage, RecordQuickAction, RecordQuickActionMenu, RecordTabs, recordRailCustomizeOptions } from "./record";
export type { RecordPageRail } from "./record";
export type { RecordPageProps, RecordPageSurface, RecordQuickActionProps, RecordQuickActionMenuProps, RecordQuickActionMenuItem, RecordTab, RecordTabsProps } from "./record";
// The record page's edit session and About cards (0.8.0-dev.2). docs/components/record.md §11
export { RecordEditSession, RecordEditableCard, RecordNotSavedPill, RecordSaveButton, useRecordEditSession, RecordInfoTile, RecordInfoRow, RecordScoreRing, RecordFieldList, RecordInsightCard, RecordClosedNotice, RecordInteractions, RecordField, RecordFieldGrid, RecordSectionCard } from "./record";
export type { RecordEditSessionProps, RecordEditSessionApi, RecordEditSessionLabels, RecordSaveRegion, RecordEditableCardProps, RecordUnsavedDialogProps, RecordInfoTileProps, RecordInfoRowProps, RecordScoreRingProps, RecordFieldListItem, RecordInsightCardProps, RecordInteraction, RecordInteractionsProps, RecordSectionCardProps } from "./record";
export type { RecordHeaderCardProps, RecordHeaderCardVariant, RecordHeaderFact, FieldPreviewProps } from "./record";
export { LifecycleRail, LifecycleDiagramDialog, LifecycleDiagramLegend, LifecycleStateCard, LifecycleEdgeLabel, LifecycleStepDot, LIFECYCLE_DIAGRAM_COLORS } from "./record";
export { LifecycleActions, lifecycleTone, lifecycleRoots, lifecyclePath, lifecycleTransitionsFrom, lifecycleNext, lifecycleGraph } from "./record";
export type { LifecycleActionsProps, LifecycleActionsItem, LifecycleDefinition, LifecycleStateDef, LifecycleTransitionDef, LifecycleNextItem, LifecycleGraph } from "./record";
export { LifecycleGraphView, layoutLifecycle, type LifecycleGraphViewProps, type LifecycleLayout, type LifecycleLayoutNode, type LifecycleLayoutEdge } from "./record";
export type {
  LifecycleRailProps, LifecycleRailStep, LifecycleRailNext, LifecycleRailLabels, LifecycleDiagramDialogProps, LifecycleDiagramLegendLabels,
  LifecycleStateCardProps, LifecycleNodeKind, LifecyclePhase,
} from "./record";
// Families — the Records | Types tabs; the Frappe screens are in ./frappe. docs/components/family.md
export { FamilyTabs } from "./record";
export { IconColorPicker, APPEARANCE_ICONS, APPEARANCE_ICON_NAMES, APPEARANCE_COLORS } from "./fields";
export type { IconColorPickerProps } from "./fields";
export type { FamilyTabsProps, FamilyTab, FamilyTabProps } from "./record";
export { FieldDesigner, toLayout as designerLayout, fromLayout as designerItems, previousId as designerPreviousId, kindOfFieldtype } from "./record";
export type { FieldDesignerProps, FieldDesignerAdapter, DesignerState, DesignerFieldSet, DesignerSetField, DesignerRemoval, DesignerPending, DesignerItem, DesignerKind } from "./record";
export { FieldInspector, INSPECTED_PROPERTIES, ownKeys as designerKeys } from "./record";
export type { FieldInspectorProps, FieldDefinition, FieldLinkFilter, FieldTypeProperty, FieldTypeInfo, FieldTypeRegistry } from "./record";
// Form builder (steps → sections → fields, the field types, field properties) — docs/components/form-builder.md
export * from "./record/form-builder";
// Type configuration page (Lead Type, Deal Type, Task Type…) — docs/components/type-config.md
export {
  TypeConfigPage, TypeConfigSection, TypeAppearanceSection, TypeSettingsGrid, TypeSettingField, TypeConfigFooter,
  TypeWizardToggle, TypeFormIssues, TypeFieldPicker, TypeFormSection, useFieldImportSummary,
  planFieldImport, appendImportedSections, fieldImportStatus, typeFormConflicts, typeFormReservedWarnings, typeFormFields,
  typeSaveBlock, normLabel,
} from "./record";
export type {
  TypeConfigPageProps, TypeConfigSectionProps, TypeAppearanceSectionProps, TypeSettingFieldProps, TypeConfigFooterProps,
  TypeWizardToggleProps, TypeFormIssuesProps, TypeFieldPickerProps, TypeFieldGroup, TypeFieldOption, TypeFieldImport,
  TypeFormSectionProps, TypeConfigLabels,
  TypeFormFieldLike, TypeFormSectionLike, TypeFormStepLike, TypeFormLike, ReservedLabel, FieldImportMode, FieldImportStatus,
  FieldImportPlan, PlanFieldImportArgs, TypeFieldConflict, TypeSaveBlock, TypeSaveState,
} from "./record";
export { EmptyState } from "./primitives/empty-state";
export type { EmptyStateProps } from "./primitives/empty-state";
export type { RichTextEditorHandle } from "./primitives/rich-text-editor";
// RecordRail — the CRM record page's right rail (Customize sections, cards, Assignment / Organization / Tasks / Articles
// modules, footer). 0.12.0 final: the ONE visual record sidebar — FormSidebar / FrappeFormSidebar are thin adapters that
// draw it. docs/components/record.md §10
export { RecordRail, RecordRailCard, RecordRailSection, RecordRailRow, RecordRailCustomize, RecordRailCustomizeList, RecordRailCustomizeDialog, RecordRailFooter, RecordRailAssignment, RecordRailLinkedRecord, RecordRailTasks, RecordRailArticles, RecordRailArticleReader, recordRailCardClass, RECORD_RAIL_DEFAULT_ACCENT } from "./record";
// 0.12.0: the rail's hidden-set (kept unknown ids, late sections visible) and the section composition of record pages
export { useRecordRailHidden, recordRailStorageName, composeRecordSections } from "./record";
// 0.12.0-record.5: the rail's order (Customize sections reorder) and its one customization controller
export { useRecordRailOrder, useRecordRailPreferences, applyRecordRailOrder, recordRailOrderStorageName, moveRecordRailId } from "./record";
export type { RecordRailOrderState, RecordRailPreferences, RecordRailLook } from "./record";
export type { RecordRailHiddenState, RecordSectionsOptions } from "./record";
export type {
  RecordRailProps, RecordRailSectionDef, RecordRailCardProps, RecordRailDragHandle, RecordRailSectionProps, RecordRailSectionSpec, RecordRailSectionLabels, RecordRailSectionIcons, RecordRailRowProps, RecordRailCustomizeProps, RecordRailCustomizeDialogProps, RecordRailCustomizeOption, RecordRailFooterProps, RecordRailFooterLine, RecordRailAssignmentProps, RecordRailLinkedRecordProps, RecordRailTasksProps, RecordRailTask, RecordRailArticlesProps, RecordRailArticle, RecordRailArticleReaderProps,
} from "./record";

// P35 views — Core list views (Frappe-free): view switcher, Image, Kanban, Calendar
export {
  LIST_VIEW_TYPES, IMPLEMENTED_VIEWS, isImplementedView, switcherOptions, ViewSwitcher, VIEW_ICONS, useViewLabel, useViewReason, ViewToolbar,
  ImageGrid, initialsOf, ImageView, KanbanBoard, KANBAN_INDICATOR_COLORS, CalendarMonth, monthGrid, eventsOn, addMonths, monthStart, dayOf,
} from "./list/views";
export type {
  ListViewType, ViewOption, ViewUnavailableReason, ViewSwitcherProps, ViewToolbarProps, ViewToolbarControls, ImageGridProps, ImageViewProps,
  KanbanBoardProps, KanbanColumn, KanbanMove, CalendarMonthProps, CalendarEvent,
} from "./list/views";

// Scheduling — several people's events on one grid, and a new meeting's time picked on it. docs/components/scheduling-calendar.md
export { SchedulingCalendar, toLocalDate, slotFromDrag, moveSlot, resizeSlot, shiftSlot, slotOnDay } from "./calendar";
export type { SchedulingCalendarProps, SchedulingCalendarLabels, ScheduleGuest, ScheduleEvent, ScheduleSlot, ScheduleView } from "./calendar";

// P35 list
export { GroupBySidebar } from "./list/parts/GroupBySidebar";
export type { GroupBySidebarProps, GroupBySidebarSection, GroupBySidebarItem } from "./list/parts/GroupBySidebar";
export type { GroupBucket } from "./list/model/group";
export type { SaveFilterOptions } from "./list/model/storage";
export type { SelectionMatching } from "./list/parts/ListTable";
export type { ListActions } from "./list/ListActionsContext";

// P36b social — Desk's Share dialog / shared-with avatars and the liked-by heart + list (Frappe-free)
export { ShareDialog, SharedAvatars, SHARE_RIGHTS, LikedBy } from "./record";
export type { ShareDialogProps, ShareDialogLabels, SharedAvatarsProps, ShareEntry, ShareRight, ShareRights, LikedByProps, LikedByUser } from "./record";

// P36b sidebar — Form Sidebar layout and its Core parts (docs/components/record.md "Form Sidebar")
export { FormSidebar, FORM_SIDEBAR_SECTIONS, SidebarSection, AttachmentList, AttachDialog, TagList } from "./record";
export type {
  FormSidebarProps, FormSidebarSectionId, FormSidebarUserAction, FormSidebarStamp, SidebarSectionProps, SidebarSectionAction, AttachmentListProps, AttachmentItem,
  AttachmentListLabels, AttachDialogProps, LibraryFile, TagListProps,
} from "./record";

// P36b search — the header's global search (Desk awesome bar + Global Search dialog), Core (docs/components/search.md)
export * from "./shell/search";
export type { NavbarSearchSlot } from "./shell/Navbar";

// P36c usergroup — AssignDialog's "Assign To User Group" source (docs/components/record.md, Assign)
export { uniqueMembers } from "./record";
export type { AssignGroupSource } from "./record";

// P36d history — Timeline: entry extras (avatars, communication cards), Desk relative times, absolute time (docs/components/record.md)
export { deskRelativeTime, absoluteTime } from "./record";
export type { TimelineEntry, TimelineItemExtras, TimelineTimeFormat } from "./record";

// P36e ftypes — Core controls for Frappe's Signature, Icon, Barcode (display) and Geolocation (summary) field types
// (also reached through `export * from "./fields"`; listed here so the block shows what P36e added)
export { SignatureInput, isSignatureDataUrl, IconInput, BarcodeInput, parseBarcodeValue, GeolocationInput, parseGeolocation, sanitizeSvg } from "./fields";
export type {
  SignatureInputProps, SignatureInputLabels, IconInputProps, IconInputLabels, BarcodeInputProps, BarcodeInputLabels, ParsedBarcode,
  GeolocationInputProps, GeoFeatureKind, GeoFeatureSummary, ParsedGeolocation,
} from "./fields";

// P36e print — Core print presentation and browser printing (docs in src/record/printDocument.ts): Desk's print page
// (PrintView / PrintViewDialog) and list "Print Documents" dialog as Frappe-free components, plus the composer and the
// helper that print a host-rendered document through the browser (preview and printout are the same document)
export {
  PRINT_PAGE_SIZES, PRINT_PAGE_SIZE_MM, NO_LETTERHEAD, MAX_PRINT_LIMIT, PRINT_DOC_CLASS, pageDimensionsMm, isValidPrintPage, pageCss, escapeHtml,
  composePrintDocument, printHtmlDocument, PRINT_FRAME_ATTR, PrintDocumentsDialog, printPageOf, BACKGROUND_PRINT_ID, PrintView, PrintViewDialog,
} from "./record";
export type {
  PrintPageSpec, PrintOrientation, ComposePrintOptions, PrintHtmlOptions, PrintDocumentsDialogProps, PrintDocumentsValue, PrintOption,
  PrintViewProps, PrintViewDialogProps,
} from "./record";

// P36e submit — Frappe's docstatus rules as Frappe-free pure functions (src/record/docstatus.ts): check_docstatus_transition,
// apply_workflow's docstatus step, Workflow.validate_docstatus, mandatory / update-after-submit checks, delete refusal,
// amended names, and the indicator tooltip keys — for hosts that keep their own records (mock stores)
export {
  DOCSTATUS, SUBMIT_MESSAGE_TEXT, DOCSTATUS_LABEL_KEY, DOCSTATUS_TONE, DOCSTATUS_DESCRIPTION_KEY,
  fillArgs, docMessage, formatDocMessage, toDocStatus, docstatusTransition, workflowDocAction, validateWorkflowDocstatus,
  stateDocStatus, hasMandatoryValue, missingMandatory, isEditableAtDocstatus, updateAfterSubmitViolations, deleteRefusal,
  amendedName, amendRefusal, linkedDeleteRefusal,
} from "./record";
export type {
  DocStatus, DocMessage, SubmitMessageKey, DocstatusAction, DocstatusResult, WorkflowDocAction, WorkflowDocResult,
  WorkflowStateDoc, WorkflowTransitionDoc, DocstatusField,
} from "./record";

// 0.8.0-dev.9 — Phase 4 (CRM parity proposals; docs/components/list.md §Bulk edit / tags, record.md, search.md)
// L-01 / L-03: Core bulk edit and bulk tags dialogs; L-02: BulkAction.preflight (type below)
export { BulkEditDialog, BulkEditValueInput, bulkEditTypedValue } from "./list/bulk/BulkEditDialog";
export type { BulkEditDialogProps, BulkEditField, BulkEditFieldType, BulkEditLabelKey } from "./list/bulk/BulkEditDialog";
export { BulkTagsDialog, countTags } from "./list/bulk/BulkTagsDialog";
export type { BulkTagsDialogProps, BulkTagCount, BulkTagsLabelKey } from "./list/bulk/BulkTagsDialog";
export type { BulkActionPreflight } from "./list/parts/ListFooter";
// L-05: the list printout (a complete HTML document) and its browser print
export { printListDocument, printList } from "./record";
export type { PrintListOptions, PrintListColumn } from "./record";
// L-06 / L-07: a dependency-free XLSX writer / reader, and the import file hint from `accept`
export { buildXlsx, buildXlsxBytes, parseXlsx, xlsxParts, xlsxColumnName, xlsxSheetName, zipStored, readZipEntries, crc32 } from "./list/io/xlsx";
export type { BuildXlsxOptions, XlsxCell, ZipEntryInput, ZipEntry } from "./list/io/xlsx";
export { importFileHint, DEFAULT_IMPORT_ACCEPT } from "./list/io/importLabels";
// M-07: RecordMenu bindShortcuts (prop) and its shortcut parser
export { parseShortcut, shortcutMatches } from "./record";
export type { ParsedShortcut } from "./record";
// S-07: Desk's fuzzy ranking and a framework-free route history (the Frappe entry re-exports the same fuzzy functions)
export { fuzzyMatch, fuzzySearch, fillTemplate } from "./lib/fuzzy";
/** 0.12.0 final: the UI language → an Intl locale tag (numerals "arab" | "latn"). */
export { intlLocale } from "./lib/intlLocale";
export type { IntlLocaleOptions, NumeralSystem } from "./lib/intlLocale";
export type { FuzzyHit } from "./lib/fuzzy";
export { createRouteHistory } from "./lib/routeHistory";
export type { RouteHistory, RouteHistoryOptions, RouteHistoryStorage } from "./lib/routeHistory";
export { pluralCategory, pluralMessage } from "./lib/plural";
export type { PluralCategory } from "./lib/plural";
// 0.11.0-rc.4 (round 3, RESPLIST M1): NavigationAdapter, Back and URL list state (src/navigation)
export * from "./navigation";

// 0.11.0-rc.4 (R3 RESPLAYOUT): breakpoints (one set for the package) and the phone presentation of dialogs / sheets
export { BREAKPOINTS, MEDIA_QUERIES, PHONE_QUERY, BELOW_DESKTOP_QUERY, matchesMedia, subscribeMedia, breakpointForWidth, currentBreakpoint } from "./lib/breakpoints";
export type { Breakpoint } from "./lib/breakpoints";
export { useMediaQuery, useBreakpoint, useIsPhone, useIsCoarsePointer } from "./theme/breakpoints";
export { trackVisualViewport } from "./primitives/phone-sheet";
export type { PhonePresentation } from "./primitives/phone-sheet";
// 0.11.0-rc.4 (R-Y5): subtree-wide display formats for the date / time fields
export { DateDisplayProvider, useDateDisplay } from "./primitives/date-time-field";
export type { DateDisplay } from "./primitives/date-time-field";
// 0.11.0-rc.4 (R3 RESPLAYOUT): phone headers — Back through the navigation contract, primary + overflow actions
export { BackButton, HeaderIconButton, HeaderOverflowMenu, HeaderPrimaryButton, HeaderSecondaryButtons, useHeaderBack } from "./primitives/header-actions";
export type { HeaderAction, HeaderBack } from "./primitives/header-actions";
export { RecordAsideButton, RecordAsideSheet, RecordToolbar } from "./record";
export type { RecordToolbarProps } from "./record";
// 0.11.0 final acceptance (CORE M1): generic action visibility — drop hidden / unpermitted / unknown-permission items,
// empty groups and stray separators before drawing any action container.
export { visibleActions, hasVisibleActions, isActionAllowed, isActionSeparator } from "./lib/actions";
export type { ActionVisibility } from "./lib/actions";
export { visitedLifecyclePath } from "./record";
