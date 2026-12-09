/**
 * record.5 (§5): the compatibility map of the consolidated Showcase — every former address whose page or section was
 * merged into another (doc/compat.json: old `#address` → the page that shows it now, the anchor inside it, and the
 * configuration to preselect). One file, read by App.tsx (`aliasOf` / `pageOf`), the viewport switcher, the deep-link e2e
 * (e2e/deeplinks.mjs) and tests/showcase-map.test.ts. Addresses that still are page ids or PAGE_ALIASES are not here.
 */
import COMPAT_JSON from "./compat.json";
import type { RecordConfig } from "../pages/reference/record/config";

export interface CompatEntry {
  /** The page (route id) that shows it now. */
  page: string;
  /** The anchor inside that page to scroll to (kept as typed in the address bar). */
  inner?: string;
  /** Record Page configuration to preselect (merged into the stored configuration). */
  record?: Partial<RecordConfig>;
  /** The scenario of the page's "Scenarios on other data" to open (`sfui-showcase-scenario:<page>`). */
  scenario?: string;
  note: string;
}

export const COMPAT: Record<string, CompatEntry> = COMPAT_JSON as Record<string, CompatEntry>;
export const PRESET_EVENT = "sfui-showcase-preset";
const RECORD_CONFIG_KEY = "sfui-showcase-record-config";
const VARIANT_KEY = "sfui-showcase-record-variant";

/** Store the entry's preset (record configuration, scenario) and tell an open page to re-read it. */
export function applyPreset(e: CompatEntry): void {
  try {
    if (e.record) {
      const cur = JSON.parse(localStorage.getItem(RECORD_CONFIG_KEY) ?? "{}") as Record<string, unknown>;
      localStorage.setItem(RECORD_CONFIG_KEY, JSON.stringify({ ...cur, ...e.record }));
      if (e.record.binding) localStorage.setItem(VARIANT_KEY, e.record.binding);
    }
    if (e.scenario) sessionStorage.setItem(`sfui-showcase-scenario:${e.page}`, e.scenario);
  } catch { /* storage blocked */ }
  if (typeof window !== "undefined") setTimeout(() => window.dispatchEvent(new Event(PRESET_EVENT)), 0);
}

export function compatOf(raw: string): CompatEntry | undefined {
  return Object.prototype.hasOwnProperty.call(COMPAT, raw) ? COMPAT[raw] : undefined;
}
