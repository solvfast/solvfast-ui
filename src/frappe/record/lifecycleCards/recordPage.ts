// What SayrRecordPage reads from Sayr (sear_product): one aggregate call for the header and the side cards, the
// transition, and the playbook checklist of the record's status.
export const RECORD_PAGE_METHOD = "sear_product.apis.tickets.tickets.record_page";
export const TRANSITION_METHOD = "sear_product.apis.tickets.tickets.execute_transition";
export const OPEN_CHECKLIST_METHOD = "sear_product.apis.sear_playbook_checklist.sear_playbook_checklist.open_checklist";
export const TICK_STEP_METHOD = "sear_product.apis.sear_playbook_checklist.sear_playbook_checklist.tick_step";

/**
 * Sayr Studio's lifecycle builder (sear_product's `/sayr-framework` app).
 * @deprecated since 0.10.0 — "View full lifecycle" opens the lifecycle diagram in place (`LifecycleGraphDialog`). Kept
 * for 0.9.x hosts that pass it to `lifecycleHref`; removed in 0.12.0 (kept through 0.11.x).
 */
export const defaultLifecycleHref = (lifecycle: string) =>
  `/sayr-framework/workspace/build/sear_studio/life_cycles/${encodeURIComponent(lifecycle)}`;

/** A lifecycle's whole diagram (View full lifecycle): every state, the first one, every transition. */
export interface LifecycleGraphData {
  states: { state_key: string; name_en: string; name_ar: string | null; phase: string }[];
  initial_state?: string | null;
  transitions?: { transition_key: string; from_state: string; to_state: string; action_en: string; action_ar: string | null }[];
}

export interface SlaTargetClock {
  due: string | null; met_on: string | null; breached: boolean;
  /** 0.11.0-rc.4 (R-DS-4): the server's own "at risk" verdict for this target (Sayr's SLA engine decides it; the DS
   *  only shows it). Absent on older servers — the record page then falls back to its wall-clock ratio. */
  at_risk?: boolean;
  /** 0.11.0-rc.4 (R-DS-4): share of the target already used, 0–100, as the server computed it (business hours,
   *  pauses). Absent on older servers. */
  used_percent?: number;
}

export interface RecordPageData {
  header: {
    owner: string; owner_name: string | null; creation: string;
    modified_by: string; modified_by_name: string | null; modified: string;
  };
  lifecycle_deployed: boolean;
  lifecycle: null | {
    lifecycle: string; title: string | null; status: string | null; phase: string | null;
    status_label_en: string | null; status_label_ar: string | null; playbook: string | null;
    states: { state_key: string; name_en: string; name_ar: string | null; phase: string; color: string | null; is_current: boolean }[];
    actions: { transition_key: string; action_en: string; action_ar: string | null; to_state: string; to_phase: string | null }[];
    initial_state?: string | null;
    transitions?: LifecycleGraphData["transitions"];
  };
  sla: { deployed: false } | {
    deployed: true; policy: string; policy_name: string; level: string | null; calendar_name: string | null;
    /** 0.12.0-record.4 (optional): the level's display name as the server gives it (`level_label`, else `level_title`);
     *  shown through the site's translations. Without one: the package's words for Service / Customer / Corporate, else
     *  the level humanised ("gold_plus" → "Gold Plus"). */
    level_label?: string | null; level_title?: string | null;
    priority: string | null; targets: { first_response: number; resolution: number } | null;
    clock: null | { status: "Running" | "Paused" | "Fulfilled"; first_response: SlaTargetClock; resolution: SlaTargetClock };
  };
  assignment: { todo_description: string | null };
  tasks: {
    name: string; allocated_to: string; allocated_to_name: string | null; status: string; priority: string | null;
    date: string | null; description: string | null;
  }[];
}

export interface ChecklistData {
  name: string; playbook_title: string | null; checks_done: number; checks_total: number; can_tick: boolean;
  steps: { name: string; step_title: string | null; instruction: string | null; done_check: boolean; done: boolean; done_by: string | null }[];
}

export const TYPE_PREVIEW_METHOD = "sear_product.apis.tickets.tickets.type_preview";

/** What a new record of a DocType will get from its deployments. */
export interface TypePreviewData {
  lifecycle: null | {
    lifecycle: string; title: string | null; states_count: number;
    initial: { state_key: string; name_en: string; name_ar: string | null; phase: string } | null;
  } & Partial<LifecycleGraphData>;
  sla: { deployed: false } | {
    deployed: true; policy: string; policy_name: string; level: string | null; calendar_name: string | null;
    /** 0.12.0-record.4 (optional): the level's display name (see RecordPageData `sla.level_label`). */
    level_label?: string | null; level_title?: string | null;
    targets: { priority: "urgent" | "high" | "medium" | "low"; first_response: number; resolution: number }[];
  };
  assignment: { profile: string; profile_name: string; strategy: string }[];
}

export const WALK_TREE_METHOD = "sear_product.apis.routing.routing.decision_tree_walk";

/** One step of a decision-tree walk (Sayr's `decision_tree_walk`): a question, the outcome, or why it stopped. */
export type TreeStep =
  | { kind: "question"; question_en?: string | null; question_ar?: string | null; options: { option_id: string; label_en?: string | null; label_ar?: string | null }[] }
  | { kind: "outcome"; registry_doctype: string; type: string; description?: string | null }
  | { kind: "error"; code: string; message: string };
