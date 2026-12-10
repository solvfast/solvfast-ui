import { initials as initialsOf } from "../lib/initials";
import { fillPositional } from "../lib/positional";

/** `fmt("{0} changed {1}", a, b)` — positional placeholders for the message catalogue. */
export const fmt = (template: string, ...args: Array<string | number>): string => fillPositional(template, args); // lib/positional.ts

/** Record avatars / header tile: one word → its first two letters ("Ali" → "AL"), several → first + last word's first
 *  letters; "?" for none. 0.12.0 final: delegates to the one lib/initials.ts (`pick: "first-last"`). */
export const initials = (name: string): string => initialsOf(name, { pick: "first-last" });

/** Error | string → text ("" otherwise; `{ stringify: true }` → String(e)). 0.12.0 final: lives in lib/errorText.ts. */
export { errorText } from "../lib/errorText";

/** 0.12.0-record.5 (dedup #13): the one HTML escaper (printDocument's), same output. */
export { escapeHtml } from "./printDocument";

/** First-strong isolate (U+2068 ... U+2069): the token takes its own direction and cannot reorder the surrounding sentence. */
export const isolate = (s: string): string => (s ? `\u2068${s}\u2069` : s);

const ISOLATES = /[\u2068\u2069]/g;
/** Plain text of a string that may carry bidi isolates (aria-label, title, copy, search, exports). */
export const stripIsolates = (s: string): string => s.replace(ISOLATES, "");
