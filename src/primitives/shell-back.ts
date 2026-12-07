/**
 * 0.12.0-record.3 (L) — one Back on phones. A page that draws its own Back (the record page toolbar's: it is the one that
 * asks before leaving unsaved changes) says so here; a shell that also has a phone Back (AppShell's top bar) reads it and
 * leaves its own out while such a page is mounted. Decision: the PAGE's Back wins — it knows the record's list and guards
 * the unsaved edits; the shell yields. The page root also carries `data-record-back` for CSS / tests.
 * Nothing happens outside a shell that provides the context.
 */
import * as React from "react";

export interface ShellOwnBackApi {
  claim: (id: string) => void;
  release: (id: string) => void;
}

/** Provided by a shell; a page claims while it draws its own Back. */
export const ShellOwnBackContext = React.createContext<ShellOwnBackApi | null>(null);

/** For a shell: whether a mounted page draws its own Back, and the API to put in `ShellOwnBackContext`. */
export function useShellOwnBackHost(): [boolean, ShellOwnBackApi] {
  const [ids, setIds] = React.useState<readonly string[]>([]);
  const api = React.useMemo<ShellOwnBackApi>(() => ({
    claim: (id) => setIds((s) => (s.includes(id) ? s : [...s, id])),
    release: (id) => setIds((s) => (s.includes(id) ? s.filter((x) => x !== id) : s)),
  }), []);
  return [ids.length > 0, api];
}

/** A page draws its own Back (`active`): the shell's phone Back yields while it is mounted. */
export function useShellOwnBack(active: boolean) {
  const host = React.useContext(ShellOwnBackContext);
  const id = React.useId();
  React.useEffect(() => {
    if (!host || !active) return;
    host.claim(id);
    return () => host.release(id);
  }, [host, id, active]);
}
