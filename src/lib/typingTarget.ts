/**
 * 0.12.0-record.5 (dedup): "is the user typing here?" — the one check a keyboard shortcut makes before it acts (Desk's
 * keyboard.js:43-47 skips inputs). An input / textarea / select, a contenteditable element, or ANY node inside a
 * contenteditable editor (a <b> inside a rich-text field: jsdom and some browsers leave `isContentEditable` unset there).
 * Was three copies: shell/search/parts.tsx isEditableTarget (no ancestor check), record/RecordMenu.tsx typingIn (this
 * rule), frappe/record/FrappeRecordMenu.tsx inTextField (no ancestor check). Framework-free (src/lib).
 */
export function isTypingTarget(target: EventTarget | null | undefined): boolean {
  const el = target as HTMLElement | null | undefined;
  if (!el || !el.tagName) return false;
  const tag = el.tagName.toUpperCase();
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || el.isContentEditable) return true;
  return typeof el.closest === "function" && !!el.closest('[contenteditable=""],[contenteditable="true"],[contenteditable="plaintext-only"]');
}
