/**
 * The error text rule (record.5 DEDUP.error, moved to src/lib in 0.12.0 final so primitives and fields can use it too):
 * an Error → its message, a string → itself, anything else → "" (default) or, with `{ stringify: true }`, `String(e)` —
 * the leaf components' old inline `e instanceof Error ? e.message : String(e)`, byte for byte. Framework-free (src/lib).
 */
export function errorText(e: unknown, options: { stringify?: boolean } = {}): string {
  if (e instanceof Error) return e.message;
  if (typeof e === "string") return e;
  return options.stringify ? String(e) : "";
}
