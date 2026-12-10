# AI Copilot layer (0.13.0)

The assistant sees what the person is doing (page, form, filled and missing fields, lists, tabs, dialogs), takes them to
the right page, highlights the field they need, fills forms in front of them and asks before anything that saves or
deletes. It is built once in the package: an app gets it by wrapping itself in `AgentProvider`.

Source: SRS "AI Copilot Layer in the SolvFast Design System" v0.1 (2026-12-10).

## 1. Turn it on

```tsx
import { AgentProvider, AppShell } from "@solvfast/ui";

<AgentProvider
  appId="servefast"
  navigate={(route) => router.navigate(route)}     // no page reload: the conversation is kept
  siteMap={siteMap}                                 // pages and settings, for find_page
  recordRoute={(doctype, name) => `/tickets/${name}`}
  newRecordRoute={(doctype) => `/tickets/new`}
  confirmPolicy={{ always: ["assign_ticket"] }}     // save / submit / cancel / delete always ask anyway
  enabled={user.hasAgentAccess}
  onAudit={(entry) => api.post("my_app.api.agent_audit", entry)}
>
  <AppShell …>{routes}</AppShell>
</AgentProvider>
```

With nothing else, `FrappeForm` / `FrappeFormView`, `FrappeListView` / `ListView`, `Tabs`, `Dialog`, `AlertDialog` and
`Sheet` register themselves: the assistant knows the page, the form, its filled, missing and invalid fields, the
lists' filters and selection, the open tab and the open dialog.

The assistant itself is the site's panel in `AssistantLauncher` (AppShell shows it). The panel reads the snapshot and
runs tools through the launcher's bridge (§6). Any other caller can use `getActiveAgent()`.

## 2. What the assistant receives: `context_v1`

```json
{
  "v": "context_v1", "app": "servefast", "route": "/tickets/TCK-1024",
  "page": { "kind": "form", "title": "Ticket TCK-1024" },
  "form": { "id": "ticket", "entity": "Ticket", "record": "TCK-1024", "is_new": false, "unsaved": true,
            "status": "Open", "active_tab": "Details",
            "filled": { "Customer": "Al Nour Co.", "Priority": "High" },
            "missing_required": ["Category"], "errors": [], "focused": "ticket.category",
            "tables": [{ "id": "ticket.items", "label": "Items", "rows": 3 }] },
  "lists": [], "dialog": null, "extra": { "ticket": { "sla_due": "2026-12-10T14:00" } },
  "events": ["route: /tickets/TCK-1024", "changed: ticket.priority"], "tools": ["assign_ticket"]
}
```

Rules (enforced by `agent-core`, tested):
- Text is cut at 120 characters with `…`. Rich text and attachments are described (`[rich text, 2400 chars]`), child
  tables give their row count only (rows through `get_table_rows`).
- **Secrets never leave the page.** Password fields, fields named like `password`, `api_key`, `token`, `secret`, and
  any field marked sensitive are `***`; `get_form_values` cannot read them; `set_values` refuses them.
- `filled` holds only non-empty, visible fields; `missing_required` counts visible fields only.
- The Event Log keeps the last 20 events.
- A snapshot is held under **1,000 tokens**: `filled` is dropped first, then old events, then extras, and
  `"truncated": true` is set. After the first message of a screen only what changed is sent
  (`snapshotForMessage()`); `debug` warns in the console when a snapshot was trimmed.

## 3. Tools

Every tool answers `{ ok: true, data }` or `{ ok: false, error: { code, message } }`, codes `not_found`, `not_visible`,
`permission_denied`, `validation_failed`, `user_rejected`, `timeout`, `not_supported`, `invalid_params`, `failed`.
`catalog()` lists only the tools the current screen allows (no `set_values` without a form, …).

| Read | Navigate and guide | Act |
|---|---|---|
| `get_page_context`, `get_form_values`, `get_field_info`, `get_table_rows`, `find_page`, `get_element_text` | `navigate`, `open_record`, `new_record` (with `defaults`), `highlight` (waits up to 5 s, opens the field's tab / section first), `start_tour`, `toast` | `set_values` (through the form's own state: validation, fetch_from and dependencies run as for typing; the changed fields flash), `add_row`, `remove_row`, `switch_tab`, `scroll_to`, `set_list_filters`, `select_rows`, `click_action`, **`save` / `submit` / `cancel` / `delete`** |

`save`, `submit`, `cancel` and `delete` always show the confirmation card first (action, record, values); `delete`
can never be turned off. `navigate` asks before leaving unsaved changes unless the form guards that itself
(FrappeFormView does). The agent works with the person's own permissions: it only does what the page lets them do.

## 4. Screen-specific context and tools

```tsx
useAgentContext("ticket", { id, status, sla_due });          // → extra.ticket (redacted)

useAgentAction({                                             // registered while mounted
  name: "assign_ticket",
  description: "Assign the current ticket to an employee",   // at most two lines
  params: { type: "object", properties: { user: { type: "string" } }, required: ["user"] },
  confirm: true,                                             // REQUIRED for anything that changes data
  handler: async ({ user }) => assign(ticketId, user),
});

const agentProps = useAgentElement({ id: "map.picker", label: "Location picker", kind: "custom" });
<div {...agentProps}>…</div>                                 // highlight / scroll_to / get_element_text
```

## 5. Props on components

| Prop | On | Effect |
|---|---|---|
| `agentId` | `FrappeFormView` / `FrappeForm` (`false` = leave out), `ListView` / `FrappeListView`, `Tabs` | The id (default: the DocType as `sales_invoice`; fields are `<formId>.<fieldname>`) |
| `agentEntity` | `ListView` | The DocType the list shows (FrappeListView sets it) |
| `agentDescription` | `FrappeFormView` / `FrappeForm` | Extra words that help the assistant |
| `agentDelete` | `FrappeFormView` / `FrappeForm` | What `delete` runs (FrappeForm: `frappe.client.delete` when the person may delete) |
| `agentAction` | `Button` | Registers it for `click_action` (only registered ids can be pressed; no selectors) |
| `agentId` | `FieldShell` | `data-agent-id` on a custom form's field |
| `<AgentIgnore>` | any subtree | Nothing inside registers; `get_element_text` refuses it |

Keep ids stable across releases: site maps and tours refer to them.

## 6. The assistant panel's bridge (AssistantLauncher protocol v3)

The panel is a same-origin frame. Messages carry `source: "sf-assistant"` (panel → page) or
`source: "sf-assistant-host"` (page → panel).

| Panel sends | Page answers |
|---|---|
| `{ action: "agent_snapshot", id, full? }` | `{ action: "agent_snapshot", id, snapshot, tools }`: the full snapshot the first time (or with `full`), then the diff (`null` = nothing changed); `tools` is the catalog |
| `{ action: "agent_call", id, tool, params }` | `{ action: "agent_result", id, result }` (after the person confirmed, for tools that ask) |
| `{ action: "agent_stop" }` | closes the highlight / tour; a waiting confirmation is refused |

v2 messages (`ready`, `context`, `visibility`, `prompt`, `close`, `open`, `navigate`, `unread`) are unchanged.
Without an `AgentProvider` on the page, `snapshot` is `null` and every call answers `not_supported`.

Finding the assistant: `assistant` prop → `boot.assistant` → with `FrappeProvider discoverAssistant`, the server's `sf_assistant` method once
per page (any installed app may answer it) and announces the result (`announceShellAssistant`). Pages tell the panel
which record they show with `AppShell assistantContext` or `setAssistantRecord({ doctype, name, title })`.

## 7. Site Map

```ts
type SiteMapEntry = { route: string; title: string; description?: string; keywords?: string[];
                      fields?: { agentId: string; label: string; hint?: string }[] };
```

`find_page` matches words and prefixes in titles, keywords, descriptions and field labels; Arabic letter forms are
folded (أ/إ/آ, ة/ه, ى/ي, the article ال). Put both languages in `keywords`.

## 8. Non-React hosts (Frappe Desk)

`createAgentRegistry({ appId, navigate })` + `setActiveAgent(registry)` + `registry.registerForm({ id, getState,
setValues, reveal, runAction, … })` gives the same snapshot and tools without React (e.g. an adapter over `cur_frm`).
`registry.setUi(...)` supplies the highlight / confirmation UI; without one, tools that must confirm are refused.

## 9. Not in 0.13.0

- The react-hook-form `Form` (`@solvfast/ui/form`) and plain core fields do not register their values; use
  `FieldShell agentId` for highlight and `useAgentContext` / `useAgentAction` for state and actions.
- Undo of agent actions (FR-ACT-07), `screenshot`, automatic Site Map generation and a metrics dashboard are later
  releases.
