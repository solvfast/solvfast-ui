export { Timeline, filterItems, sortItems, renderIsolated } from "./Timeline";
export type { TimelineProps, TimelineLabels, TimelineFilter } from "./Timeline";
export { CommentComposer, draftToHtml, htmlToDraft } from "./CommentComposer";
export type { CommentComposerProps, CommentComposerLabels, CommentDraft } from "./CommentComposer";
export { CommentRichEditor } from "./CommentRichEditor";
export type { CommentRichEditorProps } from "./CommentRichEditor";
export { AssigneeGroup, AssignPicker } from "./AssigneeGroup";
export { AssignDialog } from "./AssignDialog";
export type { AssignDialogProps, AssignDialogLabels } from "./AssignDialog";
export type { AssigneeGroupProps, AssignPickerProps, AssignLabels } from "./AssigneeGroup";
export { LifecycleRail } from "./LifecycleRail";
export { LifecycleActions } from "./LifecycleActions";
export type { LifecycleActionsProps, LifecycleActionsItem } from "./LifecycleActions";
export { lifecycleTone, lifecycleRoots, lifecyclePath, lifecycleTransitionsFrom, lifecycleNext, lifecycleGraph } from "./lifecycle";
export type { LifecycleDefinition, LifecycleStateDef, LifecycleTransitionDef, LifecycleNextItem, LifecycleGraph } from "./lifecycle";
export { RecordHeaderCard, RecordHeaderIcon } from "./RecordHeaderCard";
// RecordPage — the CRM record page layout (toolbar, 3 + 1 grid) and its header quick actions. docs/components/record.md §11
export { RecordPage, RecordQuickAction, RecordQuickActionMenu, RecordTabs, recordRailCustomizeOptions } from "./RecordPage";
export type { RecordPageRail } from "./RecordPage";
export type { RecordPageProps, RecordPageSurface, RecordQuickActionProps, RecordQuickActionMenuProps, RecordQuickActionMenuItem, RecordTab, RecordTabsProps } from "./RecordPage";
export { RecordEditSession, RecordEditableCard, RecordNotSavedPill, RecordSaveButton, useRecordEditSession } from "./RecordEditSession";
export type { RecordEditSessionProps, RecordEditSessionApi, RecordEditSessionLabels, RecordSaveRegion, RecordEditableCardProps, RecordUnsavedDialogProps } from "./RecordEditSession";
export { RecordSectionCard, RecordInfoTile, RecordInfoRow, RecordScoreRing, RecordFieldList, RecordInsightCard, RecordClosedNotice, RecordInteractions, RecordField, RecordFieldGrid } from "./RecordAbout";
export type { RecordSectionCardProps, RecordInfoTileProps, RecordInfoRowProps, RecordScoreRingProps, RecordFieldListItem, RecordInsightCardProps, RecordInteraction, RecordInteractionsProps } from "./RecordAbout";
export { FieldPreview, previewKind } from "./FieldPreview";
export type { FieldPreviewProps } from "./FieldPreview";
export type { RecordHeaderCardProps, RecordHeaderCardVariant, RecordHeaderFact } from "./RecordHeaderCard";
export type { LifecycleRailProps, LifecycleRailStep, LifecycleRailNext, LifecycleRailLabels } from "./LifecycleRail";
export { LifecycleDiagramDialog, LifecycleDiagramLegend, LifecycleStateCard, LifecycleEdgeLabel, LIFECYCLE_DIAGRAM_COLORS } from "./LifecycleDiagram";
export { LifecycleGraphView, layoutLifecycle, type LifecycleGraphViewProps, type LifecycleLayout, type LifecycleLayoutNode, type LifecycleLayoutEdge } from "./LifecycleGraphView";
export type {
  LifecycleDiagramDialogProps, LifecycleDiagramLegendLabels, LifecycleStateCardProps, LifecycleNodeKind, LifecyclePhase,
} from "./LifecycleDiagram";
export { LifecycleStepDot } from "./lifecycle-parts";
// Families — the Records | Types tabs. docs/components/family.md
export { FamilyTabs } from "./FamilyTabs";
export type { FamilyTabsProps, FamilyTab, FamilyTabProps } from "./FamilyTabs";
// Families — a type's Form section (placement only). docs/components/family.md §7
export { FieldDesigner } from "./FieldDesigner";
export type { FieldDesignerProps, FieldDesignerAdapter, DesignerState, DesignerFieldSet, DesignerSetField, DesignerRemoval, DesignerPending } from "./FieldDesigner";
export { FieldInspector } from "./FieldInspector";
export type { FieldInspectorProps, LinkTargetOption, LinkTargetField } from "./FieldInspector";
export { INSPECTED_PROPERTIES, LINK_OPERATORS, keyFromLabel, deriveKey, ownKeys, retype, definitionProblem } from "./fieldDefinition";
export type { FieldDefinition, FieldLinkFilter, FieldTypeProperty, FieldTypeInfo, FieldTypeRegistry } from "./fieldDefinition";
export { toLayout, fromLayout, insertItem, moveItem, moveTab, stepItem, locateField, insertSectionAfter, appendTab, removeSection, removeTab, previousId, kindOfFieldtype } from "./fieldLayout";
export type { DesignerItem, DesignerKind, DropSlot, LayoutTab, LayoutSection, LayoutColumn } from "./fieldLayout";
// RecordRail — the CRM record page's right rail (docs/components/record.md §10)
export { RecordRail, RecordRailCard, RecordRailSection, RecordRailRow, RecordRailCustomize, RecordRailCustomizeList, RecordRailCustomizeDialog, RecordRailFooter, RecordRailAssignment, RecordRailLinkedRecord, RecordRailTasks, RecordRailArticles, RecordRailArticleReader, recordRailCardClass, RECORD_RAIL_DEFAULT_ACCENT } from "./RecordRail";
// 0.12.0: the rail's hidden-set (kept unknown ids, late sections visible) and the section composition of record pages
export { useRecordRailHidden, recordRailStorageName, composeRecordSections } from "./RecordRail";
// 0.12.0-record.5: the rail's order (Customize sections reorder) and its one customization controller
export { useRecordRailOrder, useRecordRailPreferences, applyRecordRailOrder, recordRailOrderStorageName, moveRecordRailId } from "./RecordRail";
export type { RecordRailOrderState, RecordRailPreferences, RecordRailLook } from "./RecordRail";
export type { RecordRailHiddenState, RecordSectionsOptions } from "./RecordRail";
export type {
  RecordRailProps, RecordRailSectionDef, RecordRailCardProps, RecordRailDragHandle, RecordRailSectionProps, RecordRailSectionSpec, RecordRailSectionLabels, RecordRailSectionIcons, RecordRailRowProps, RecordRailCustomizeProps, RecordRailCustomizeDialogProps, RecordRailCustomizeOption, RecordRailFooterProps, RecordRailFooterLine, RecordRailAssignmentProps, RecordRailLinkedRecordProps, RecordRailTasksProps, RecordRailTask, RecordRailArticlesProps, RecordRailArticle, RecordRailArticleReaderProps,
} from "./RecordRail";
export { ActionBar } from "./ActionBar";
export type { ActionBarProps, ActionBarLabels } from "./ActionBar";
export { StatusBadge } from "./StatusBadge";
export { LikeToggle } from "./LikeToggle";
export type { LikeToggleProps } from "./LikeToggle";
export type { StatusBadgeProps } from "./StatusBadge";
export { sanitizeCommentHtml, htmlToText } from "./sanitize";
export type {
  Tone, RecordUser, TimelineKind, TimelineChange, TimelineItem, Assignee, AssignDetails, MentionOption, UserOption, LifecycleStateItem, LifecycleActionItem,
} from "./types";
// P35 record
export { RecordMenu, groupMenuItems, parseShortcut, shortcutMatches } from "./RecordMenu";
export type { RecordMenuProps, RecordMenuItem, RecordMenuConfirm, RecordMenuLabels, ParsedShortcut } from "./RecordMenu";
export { RenameDialog } from "./RenameDialog";
export type { RenameDialogProps } from "./RenameDialog";
export { PrintPreviewFrame, printSrcDoc } from "./PrintPreviewFrame";
export type { PrintPreviewFrameProps } from "./PrintPreviewFrame";
export { ConnectionsPanel } from "./ConnectionsPanel";
export type { ConnectionsPanelProps, ConnectionGroup, ConnectionItem } from "./ConnectionsPanel";
export { EmailComposer, isValidEmail } from "./EmailComposer";
export type { EmailComposerProps, EmailDraft, EmailAttachmentOption } from "./EmailComposer";
export { ReminderDialog, toFrappeDatetime, remindAtFor, reminderSetText } from "./ReminderDialog";
export type { ReminderDialogProps, RemindIn } from "./ReminderDialog";

// P35 core
export type { LifecycleStep } from "./types";
// P36b social
export { ShareDialog, SharedAvatars, SHARE_RIGHTS } from "./ShareDialog";
export type { ShareDialogProps, ShareDialogLabels, SharedAvatarsProps, ShareEntry, ShareRight, ShareRights } from "./ShareDialog";
export { LikedBy } from "./LikedBy";
export type { LikedByProps, LikedByUser } from "./LikedBy";

// P36b sidebar
export { FormSidebar, FORM_SIDEBAR_SECTIONS } from "./FormSidebar";
export type { FormSidebarProps, FormSidebarSectionId, FormSidebarUserAction, FormSidebarStamp } from "./FormSidebar";
export { SidebarSection } from "./SidebarSection";
export type { SidebarSectionProps, SidebarSectionAction } from "./SidebarSection";
export { AttachmentList } from "./AttachmentList";
export type { AttachmentListProps, AttachmentItem, AttachmentListLabels } from "./AttachmentList";
export { AttachDialog } from "./AttachDialog";
export type { AttachDialogProps, LibraryFile } from "./AttachDialog";
export { TagList } from "./TagList";
export type { TagListProps } from "./TagList";

// P36c usergroup — "Assign To User Group" source of AssignDialog
export { uniqueMembers } from "./AssignDialog";
export type { AssignGroupSource } from "./AssignDialog";

// P36d history — Timeline entry extras (avatar, cards), Desk relative times (pretty_date.js), absolute time
export { deskRelativeTime, absoluteTime } from "./Timeline";
export type { TimelineEntry, TimelineItemExtras, TimelineTimeFormat } from "./Timeline";
// P36e print
export {
  PRINT_PAGE_SIZES, PRINT_PAGE_SIZE_MM, NO_LETTERHEAD, MAX_PRINT_LIMIT, PRINT_DOC_CLASS,
  pageDimensionsMm, isValidPrintPage, pageCss, escapeHtml, composePrintDocument,
} from "./printDocument";
export type { PrintPageSpec, PrintOrientation, ComposePrintOptions } from "./printDocument";
export { printHtmlDocument, PRINT_FRAME_ATTR } from "./browserPrint";
export type { PrintHtmlOptions } from "./browserPrint";
// 0.8.0-dev.9 (L-05): a clean list printout
export { printListDocument, printList } from "./printList";
export type { PrintListOptions, PrintListColumn } from "./printList";
export { PrintDocumentsDialog, printPageOf, BACKGROUND_PRINT_ID } from "./PrintDocumentsDialog";
export type { PrintDocumentsDialogProps, PrintDocumentsValue, PrintOption } from "./PrintDocumentsDialog";
export { PrintView, PrintViewDialog } from "./PrintView";
export type { PrintViewProps, PrintViewDialogProps } from "./PrintView";
// P36e submit — Frappe's docstatus rules (submit / cancel / amend / update after submit / delete) as pure functions
export {
  DOCSTATUS, SUBMIT_MESSAGE_TEXT, DOCSTATUS_LABEL_KEY, DOCSTATUS_TONE, DOCSTATUS_DESCRIPTION_KEY,
  fillArgs, docMessage, formatDocMessage, toDocStatus, docstatusTransition, workflowDocAction, validateWorkflowDocstatus,
  stateDocStatus, hasMandatoryValue, missingMandatory, isEditableAtDocstatus, updateAfterSubmitViolations, deleteRefusal,
  amendedName, amendRefusal, linkedDeleteRefusal,
} from "./docstatus";
export type {
  DocStatus, DocMessage, SubmitMessageKey, DocstatusAction, DocstatusResult, WorkflowDocAction, WorkflowDocResult,
  WorkflowStateDoc, WorkflowTransitionDoc, DocstatusField,
} from "./docstatus";
// Type configuration page (Lead Type, Deal Type, Task Type…): page parts, field library picker, import planner, label
// conflicts, save rules. docs/components/type-config.md
export {
  TypeConfigPage, TypeConfigSection, TypeAppearanceSection, TypeSettingsGrid, TypeSettingField, TypeConfigFooter,
  TypeWizardToggle, TypeFormIssues, TypeFieldPicker, TypeFormSection, useFieldImportSummary,
} from "./TypeConfig";
export type {
  TypeConfigPageProps, TypeConfigSectionProps, TypeAppearanceSectionProps, TypeSettingFieldProps, TypeConfigFooterProps,
  TypeWizardToggleProps, TypeFormIssuesProps, TypeFieldPickerProps, TypeFieldGroup, TypeFieldOption, TypeFieldImport,
  TypeFormSectionProps, TypeConfigLabels,
} from "./TypeConfig";
export {
  planFieldImport, appendImportedSections, fieldImportStatus, typeFormConflicts, typeFormReservedWarnings, typeFormFields,
  typeSaveBlock, normLabel,
} from "./typeConfigRules";
export type {
  TypeFormFieldLike, TypeFormSectionLike, TypeFormStepLike, TypeFormLike, ReservedLabel, FieldImportMode, FieldImportStatus,
  FieldImportPlan, PlanFieldImportArgs, TypeFieldConflict, TypeSaveBlock, TypeSaveState,
} from "./typeConfigRules";
// Form builder (steps → sections → fields, field types, field properties) — docs/components/form-builder.md
export * from "./form-builder";
// 0.11.0-rc.4 (R3): the record rail on phones (Details button + bottom sheet)
export { RecordAsideButton, RecordAsideSheet, RecordToolbar } from "./RecordPage";
export type { RecordToolbarProps } from "./RecordPage";
export { visitedLifecyclePath } from "./lifecycle";
