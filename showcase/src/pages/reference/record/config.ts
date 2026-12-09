/**
 * record.5 (§5): the Record Page configuration as ONE serialisable object, so a deep link (an old Showcase address, see
 * doc/compat.json) or the Tablet / Phone frames (an iframe of this page, same storage) open the page in exactly the
 * same configuration. Stored under `RECORD_CONFIG_KEY`; the binding also stays under the record.4 key
 * `sfui-showcase-record-variant` (the `#record-page-generic / -frappe / -sayr` aliases write it).
 * The page re-reads the object on `hashchange` and on `PRESET_EVENT` (App.tsx `aliasOf` fires it after a redirect
 * wrote a preset), as `useCanonicalProfile` does for the profile.
 */
import * as React from "react";
import type { FrappeRecordChoice, RecordVariant, SayrStateKey, SlaScenario, WorkflowStateKey } from "./sites";
import type { GenericStage } from "./GenericRecordDemo";

// kept equal to sites.ts VARIANTS / VARIANT_STORAGE_KEY (not imported: App.tsx reads this module, and sites.ts pulls in
// the simulated sites)
const VARIANTS: RecordVariant[] = ["generic", "frappe", "sayr"];
const VARIANT_STORAGE_KEY = "sfui-showcase-record-variant";
export const RECORD_CONFIG_KEY = "sfui-showcase-record-config";
/** Fired on `window` by App.tsx after a compat redirect stored a preset (the target page re-reads its storage). */
export const PRESET_EVENT = "sfui-showcase-preset";

/** known = the profile's rights; unknown = nothing reported (fail closed); denied = a user with no role on the DocType. */
export type RecordRights = "known" | "unknown" | "denied";
export type OnOff = "on" | "off";

export interface RecordConfig {
  binding: RecordVariant;
  rights: RecordRights;
  /** The "Lifecycle" control, per binding. Generic: a LifecycleDefinition passed or not (default on). */
  genLifecycle: OnOff;
  /** Frappe: the Frappe Workflow on the DocType (default off: a plain draft / submit document). Sayr: always on. */
  workflow: OnOff;
  /** Frappe with the Workflow: the record's workflow state on the simulated server. */
  wfState: WorkflowStateKey;
  /** Frappe: the DocType's `is_submittable` (Service Request is submittable; "no" serves it with is_submittable 0). */
  submittable: "yes" | "no";
  genRecord: "new" | "saved";
  stage: GenericStage;
  frappeRecord: FrappeRecordChoice;
  sayrRecord: "new" | "saved";
  sayrStatus: SayrStateKey;
  sla: SlaScenario;
  /** Generic: RecordPage `surface` (Sayr has its own `surface` prop below the scenario). */
  surface: "glass" | "plain";
}

export const DEFAULT_RECORD_CONFIG: RecordConfig = {
  binding: "frappe", rights: "known", genLifecycle: "on", workflow: "off", wfState: "Draft", submittable: "yes",
  genRecord: "saved", stage: "negotiation", frappeRecord: "SR-0001", sayrRecord: "saved", sayrStatus: "In Progress", sla: "at-risk", surface: "glass",
};

/** The stored configuration (defaults for anything missing or invalid). */
export function readRecordConfig(): RecordConfig {
  let stored: Partial<RecordConfig> = {};
  let binding: RecordVariant | null = null;
  try {
    stored = JSON.parse(localStorage.getItem(RECORD_CONFIG_KEY) ?? "{}") as Partial<RecordConfig>;
    const v = localStorage.getItem(VARIANT_STORAGE_KEY) as RecordVariant | null;
    if (v && VARIANTS.includes(v)) binding = v;
  } catch { /* storage blocked or bad JSON */ }
  const cfg = { ...DEFAULT_RECORD_CONFIG, ...(stored && typeof stored === "object" ? stored : {}) };
  if (binding) cfg.binding = binding;
  if (!VARIANTS.includes(cfg.binding)) cfg.binding = DEFAULT_RECORD_CONFIG.binding;
  return cfg;
}

/** Merge `patch` into the stored configuration (the binding also under the record.4 key). */
export function storeRecordConfig(patch: Partial<RecordConfig>): RecordConfig {
  const next = { ...readRecordConfig(), ...patch };
  try {
    localStorage.setItem(RECORD_CONFIG_KEY, JSON.stringify(next));
    localStorage.setItem(VARIANT_STORAGE_KEY, next.binding);
  } catch { /* storage blocked */ }
  return next;
}

/** The page's configuration: stored on every change, re-read when an address presets it. */
export function useRecordConfig(): [RecordConfig, (patch: Partial<RecordConfig>) => void] {
  const [cfg, setCfg] = React.useState<RecordConfig>(readRecordConfig);
  React.useEffect(() => {
    const on = () => setCfg(readRecordConfig());
    window.addEventListener(PRESET_EVENT, on);
    window.addEventListener("hashchange", on);
    return () => { window.removeEventListener(PRESET_EVENT, on); window.removeEventListener("hashchange", on); };
  }, []);
  const set = React.useCallback((patch: Partial<RecordConfig>) => setCfg(storeRecordConfig(patch)), []);
  return [cfg, set];
}
