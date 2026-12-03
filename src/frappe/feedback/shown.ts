/**
 * Merged 0.11.0-rc.5 + dev.11: ONE record of the errors already put in front of the user, shared by the refusal policy
 * (`createRefusalDialogs`) and the message host's `showError` — whichever shows an error first, the other does not
 * show it again (and does not close the dialog the first one opened).
 */
const shown = new WeakSet<object>();

export function markErrorShown(e: unknown): void {
  if (e && typeof e === "object") shown.add(e);
}

export function wasErrorShown(e: unknown): boolean {
  return !!e && typeof e === "object" && shown.has(e);
}
