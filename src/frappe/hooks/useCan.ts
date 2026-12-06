import { useMetaBundle } from "./useDoc";
import { usePermissions } from "./usePermissions";
import { useFrappeSettings } from "../FrappeProvider";
import { canExport, canImport } from "../services/permissions";
import type { PermType } from "../contract";

export interface CanResult {
  /** The DocType's meta loaded and the session's roles known (or the Administrator). Until then nothing is refused. */
  known: boolean;
  loading: boolean;
  /** The user's DocType-level right (level 0), as Desk's `frappe.model.can_*`: roles × the DocType's permissions; Export
   *  and Import as `canExport` / `canImport` (System Manager, `allow_import`). */
  can: (ptype: PermType) => boolean;
  /** For `<Denied reason={…}>` / `ListView permissions`: the reason when the right is KNOWN to be missing, else undefined
   *  (unknown rights refuse nothing — the server decides). */
  denied: (ptype: PermType, reason: string) => string | undefined;
}

/**
 * What the session user may do on a DocType — for an app's own buttons (New, Save, Export, Delete …): pass
 * `denied("create", t(…))` to `<Denied>` so the control is shown disabled with the reason. Needs `session.roles`
 * on the FrappeProvider (or `boot`); without roles `known` stays false and nothing is refused.
 */
export function useCan(doctype?: string): CanResult {
  const { session } = useFrappeSettings();
  const bundle = useMetaBundle(doctype);
  const perms = usePermissions(bundle.data);
  const known = !!bundle.data && perms.known;
  const can = (ptype: PermType) =>
    ptype === "export" ? canExport(session, perms.levels[0])
      : ptype === "import" ? canImport(bundle.data?.meta, session, perms.levels[0])
        : perms.can(ptype);
  return { known, loading: !!doctype && bundle.isLoading, can, denied: (ptype, reason) => (known && !can(ptype) ? reason : undefined) };
}
