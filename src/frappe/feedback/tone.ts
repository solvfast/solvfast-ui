import { feedbackTone } from "../services/indicator";
import { STATUS_DOT_TONE } from "../../primitives/status-dot";
/** msgprint `indicator` colours (docs 14 §B3) → design-system tones. Default blue = informational. */
export type Tone = "info" | "success" | "warning" | "destructive" | "default";
/** Thin alias of the single colour→tone map (`services/indicator.ts`). */
export function indicatorTone(indicator?: string): Tone { return feedbackTone(indicator); }
/** 0.12.0-record.5 (dedup): the status-dot classes (primitives/status-dot.tsx), not a copy. */
export const TONE_DOT: Readonly<Record<Tone, string>> = STATUS_DOT_TONE;
