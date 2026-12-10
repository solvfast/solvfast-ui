/**
 * The AI Copilot layer's contracts (SRS "AI Copilot Layer in the SolvFast Design System" v0.1, §5 and §7).
 * `context_v1` is the one snapshot shape every app sends; a breaking change ships as `context_v2`.
 */

/** One field of a registered form, as the form knows it (before redaction and trimming). */
export interface AgentFieldState {
  /** Field name inside its form (`customer`). The element id is `<formId>.<name>`. */
  name: string;
  label: string;
  /** The field's type (Frappe fieldtype or a generic one: "Data", "Select", "Password", "Text Editor", "Table"…). */
  type: string;
  value: unknown;
  required?: boolean;
  /** Shown on screen now (depends_on, permissions). Hidden fields never reach the snapshot. */
  visible?: boolean;
  readOnly?: boolean;
  error?: string | null;
  /** Never sent: the value becomes `***` (password-like names are caught without it). */
  sensitive?: boolean;
  /** Select options, Link target… — returned by `get_field_info` only. */
  options?: unknown;
  description?: string;
  /** Child table: its row count (rows come through `get_table_rows`). */
  rows?: number;
  /** The tab the field is on (for `highlight` / `switch_tab`). */
  tab?: string;
}

export interface AgentFormState {
  title?: string;
  /** The entity (Frappe DocType) the form edits. */
  entity?: string;
  record?: string | null;
  isNew?: boolean;
  unsaved?: boolean;
  status?: string | null;
  activeTab?: string | null;
  /** Labels of the form's tabs, in order. */
  tabs?: string[];
  fields: AgentFieldState[];
  /** Field name with the keyboard focus. */
  focused?: string | null;
  description?: string;
}

/** What a form lets the agent do. Every method is optional: a missing one answers `not_supported`. */
export interface AgentFormAdapter {
  /** Stable id (`ticket`); field ids are `<id>.<fieldname>`. */
  id: string;
  getState(): AgentFormState;
  /** Fill fields through the form's own state (validation, fetch_from and dependencies run as for typing). Returns
   *  the names written and, per refused name, why. */
  setValues?(values: Record<string, unknown>): { applied: string[]; refused: Record<string, string> };
  addRow?(table: string, values?: Record<string, unknown>): { row: string } | void;
  removeRow?(table: string, row: string | number): boolean | void;
  getRows?(table: string, from: number, to: number, fields?: string[]): Record<string, unknown>[];
  switchTab?(label: string): boolean;
  /** Bring a field into view: open its tab and collapsed section. */
  reveal?(fieldname: string): void;
  /** Run a document action. The registry has already asked the person; the form must not ask again. */
  runAction?(action: "save" | "submit" | "cancel" | "delete"): Promise<{ ok: boolean; message?: string }>;
}

export interface AgentListState {
  entity?: string;
  title?: string;
  filters: { field: string; operator: string; value: unknown }[];
  sort?: { field: string; dir: "asc" | "desc" } | null;
  rowCount: number;
  total?: number;
  selected: string[];
}
export interface AgentListAdapter {
  id: string;
  getState(): AgentListState;
  setFilters?(filters: { field: string; operator?: string; value?: unknown }[]): { applied: number; refused: string[] };
  selectRows?(ids: string[], on?: boolean): number;
  getRows?(from: number, to: number, fields?: string[]): Record<string, unknown>[];
}

/** A tab bar or an open dialog / drawer. */
export interface AgentTabsAdapter { id: string; getState(): { tabs: string[]; active: string | null }; select(label: string): boolean }
export interface AgentDialogAdapter { id: string; getState(): { title: string; kind: "dialog" | "drawer" | "alert" } }

/** A custom element the agent may point to (`useAgentElement`). */
export interface AgentElementInfo { id: string; label: string; kind?: string; description?: string }

/** A JSON Schema subset (type, properties, required, enum, items, minimum, maximum, minLength, maxLength). */
export interface JsonSchema {
  type?: "object" | "array" | "string" | "number" | "integer" | "boolean" | "null" | (string & {});
  properties?: Record<string, JsonSchema>;
  required?: string[];
  enum?: unknown[];
  items?: JsonSchema;
  minimum?: number;
  maximum?: number;
  minLength?: number;
  maxLength?: number;
  description?: string;
  additionalProperties?: boolean;
}

export type AgentErrorCode =
  | "not_found" | "not_visible" | "permission_denied" | "validation_failed" | "user_rejected" | "timeout"
  | "not_supported" | "invalid_params" | "failed";
export type AgentToolResult<T = unknown> = { ok: true; data?: T } | { ok: false; error: { code: AgentErrorCode; message: string } };

/** A tool the agent can call in the browser. */
export interface AgentToolSpec<P = Record<string, unknown>> {
  name: string;
  /** At most two lines: it is sent to the model with every message. */
  description: string;
  params?: JsonSchema;
  /** Ask the person first (a confirmation card with the action, record and values). Data-changing tools: true. */
  confirm?: boolean;
  /** Describes the change for the confirmation card. */
  summarize?: (params: P) => string;
  handler: (params: P) => unknown | Promise<unknown>;
}

export interface SiteMapEntry {
  route: string;
  title: string;
  description?: string;
  keywords?: string[];
  fields?: { agentId: string; label: string; hint?: string }[];
}

/** SRS §5.1. */
export interface ContextSnapshotV1 {
  v: "context_v1";
  app: string;
  route: string;
  locale?: string;
  page: { kind: "form" | "list" | "page"; title: string };
  form: null | {
    id: string; entity?: string; record?: string | null; is_new: boolean; unsaved: boolean; status?: string | null;
    active_tab?: string | null; filled: Record<string, string>; missing_required: string[]; errors: string[];
    focused?: string | null; tables: { id: string; label: string; rows: number }[];
  };
  lists: { id: string; entity?: string; filters: string[]; sort?: string | null; rows: number; total?: number; selected: number }[];
  dialog: null | { title: string; kind: string };
  tabs?: { id: string; active: string | null; tabs: string[] }[];
  extra: Record<string, unknown>;
  events: string[];
  tools: string[];
  truncated?: boolean;
}

/** What the person is asked before a confirmed tool runs. */
export interface AgentConfirmRequest {
  tool: string;
  title: string;
  record?: string | null;
  /** label → new value (already redacted). */
  changes?: Record<string, string>;
  summary?: string;
}

export interface AgentConfirmPolicy {
  /** Tool names that always ask (delete is always added and cannot be removed). */
  always?: string[];
}
