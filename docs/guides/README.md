# Consumer guides — @solvfast/ui 0.11.0-rc.4

These guides are short. Each one is for an app developer who is building a new app on the design system with a Frappe
backend. Each guide uses the same sections:

1. Purpose
2. Import
3. Minimal example
4. Props that matter
5. Required DocType metadata
6. Permissions
7. Callbacks / events
8. Backend methods
9. Arabic/RTL + mobile
10. Tests / evidence level
11. Links

Each claim cites a file under `src/`. The deep reference docs are in `docs/components/`, and the guides link to them.

Nothing in rc.4 is deployed or verified on a real Frappe site. The evidence is unit tests and the in-package simulated
backend. See [LIMITATIONS.md](../LIMITATIONS.md).

Start with [new-app.md](./new-app.md).

Record pages (0.12.0, owner-approved): generic data → `RecordPage` + `RecordRail`; a Frappe document →
`FrappeRecordPage`; a Sayr lifecycle record → `SayrRecordPage` / `SayrNewRecordPage`. `FrappeForm` +
`FrappeFormSidebar` is the specialised Desk-style form. Showcase: `#ref-record` (record page), `#desk-form` (Desk-style
form).

| Guide | Components | Entry point |
|---|---|---|
| [new-app.md](./new-app.md) | Step-by-step for a new app: install, boot, providers, shell, list, record, permissions, i18n, mobile, testing, what stays out of the DS | all |
| [frappe-provider.md](./frappe-provider.md) | `FrappeProvider`, `readFrappeBoot`, `tracebackRoleCheck` / `DEFAULT_TRACEBACK_ROLES`, `useFrappeSocketRealtime`, `createUserPrefs` | `@solvfast/ui/frappe` |
| [list-view.md](./list-view.md) | `FrappeListView`, `FrappeViews` (Report / Kanban / Calendar / Image), `FrappeGroupBySidebar`, `quickEntryFields`, core `ListView` | `@solvfast/ui/frappe`, `@solvfast/ui` |
| [form.md](./form.md) | `FrappeForm`, `FrappeFormView`, `FrappeField`, `FrappeQuickEntry`, `FrappeFormServices` (the form engine; alone, the specialised Desk-style form) | `@solvfast/ui/frappe` |
| [record-page.md](./record-page.md) | **The record page:** `RecordPage`, `RecordRail`, `RecordHeaderCard`, `RecordTabs`, `RecordEditSession` (core, generic data); `FrappeRecordPage`, `useFrappeRecordHeader`, `useFrappeRecordSections` (Frappe); the Frappe pieces `FrappeRecordMenu`, `FrappeFormSidebar`, `FrappeTimeline`, `FrappeComments`, `FrappeAssignTo`, `FrappeAttachments`, `FrappeDocTags`, `FrappeSidebarShare`, `FrappeSidebarLikes`, `FrappeConnections`, `FrappeEmailComposer`, `FrappeFormPrint`, `FrappeReminder`, `FrappeWorkflowActions` | `@solvfast/ui`, `@solvfast/ui/frappe` |
| [errors-and-feedback.md](./errors-and-feedback.md) | `FrappeError` kinds, `FrappeErrorState`, `FrappeDoctypeNames`, `FrappeMessagesProvider` / `useFrappeMessages`, `FrappeTracebackDialog`, `createRefusalDialogs`; dialog vs toast | `@solvfast/ui/frappe`, `@solvfast/ui/toast` |
| [sayr-record-page.md](./sayr-record-page.md) | `SayrRecordPage`, `SayrNewRecordPage`, `SayrTypeFinder`, `LifecycleGraphDialog`, rail extras, `RecordPageData` | `@solvfast/ui/sayr` |
| [family-and-type-config.md](./family-and-type-config.md) | `FrappeNewFamilyRecord`, `FrappeFamilyRecord`, `FrappeTypeForm`, `TypeConfigPage`, `FieldDesigner`, `SayrFieldDesigner` | `@solvfast/ui/frappe`, `@solvfast/ui`, `@solvfast/ui/sayr` |
| [search-and-shell.md](./search-and-shell.md) | `AppShell`, `Sidebar`, `Navbar`, `UserMenu`, `MobileNav`, `GlobalSearchBar`, `useFrappeGlobalSearch`, `useFrappeNotifications`, `ThemeProvider` | `@solvfast/ui`, `@solvfast/ui/frappe` |
| [ai-copilot.md](./ai-copilot.md) | 0.13.0 AI Copilot layer: `AgentProvider`, the `context_v1` snapshot, UI tools, `useAgentContext` / `useAgentAction` / `useAgentElement`, `agentAction`, the assistant panel bridge | `@solvfast/ui` |
| [optional-fields.md](./optional-fields.md) | `CodeEditor` (CodeMirror 6), `GeolocationMap` (Leaflet + leaflet-draw), `FieldControlProps` | `@solvfast/ui/fields/code`, `@solvfast/ui/fields/map` |

## Deep docs
- [CONSUMING.md](../CONSUMING.md): install, CSS paths, ThemeProvider and shell. Its version pins are old.
- [FRAPPE.md](../FRAPPE.md): overview of the Frappe layer.
- `docs/components/`:
  - [list.md](../components/list.md)
  - [views.md](../components/views.md)
  - [forms.md](../components/forms.md)
  - [frappe-field-types.md](../components/frappe-field-types.md)
  - [record.md](../components/record.md)
  - [foundation.md](../components/foundation.md)
  - [family.md](../components/family.md)
  - [type-config.md](../components/type-config.md)
  - [form-builder.md](../components/form-builder.md)
  - [search.md](../components/search.md)
  - [p35-core.md](../components/p35-core.md)
  - [scheduling-calendar.md](../components/scheduling-calendar.md)
- [CHANGELOG.md](../../CHANGELOG.md): 0.11.0-rc.1 to rc.3.
- [CHANGELOG.md](../../CHANGELOG.md) (0.11.0-rc.4 section): what rc.4 adds.

When a deep doc and the source disagree, trust the source.
