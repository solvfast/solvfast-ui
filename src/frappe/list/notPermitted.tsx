/**
 * record.5: the list's "not permitted" state for a SELECT-only user. Frappe answers a list request of a user whose roles
 * grant `select` but not `read` with names only (`only_has_select_perm`, frappe/__init__.py:1016-1025 → the permitted
 * fields are the search fields, model/__init__.py:216-261), so the list would show IDs with empty columns. Desk does not
 * open such a list at all (list_view.js:38-52: `has_perm(doctype, 0, "read")` or "Not permitted to view {0}").
 * Only when the rights are KNOWN: unknown rights keep failing closed as before (nothing here changes them).
 */
import { Lock } from "lucide-react";
import { EmptyState } from "../../primitives/empty-state";
import { useLocale } from "../../theme/ThemeProvider";

/** Known rights, `select` granted, `read` refused (role rights at level 0, as Frappe's `only_has_select_perm`). */
export function isSelectOnly(perms: { known: boolean; can: (ptype: "read" | "select") => boolean }): boolean {
  return perms.known && !perms.can("read") && perms.can("select");
}

export function FrappeListNotPermitted({ doctypeLabel, toolbar }: { doctypeLabel: string; toolbar?: React.ReactNode }) {
  const { t } = useLocale();
  return (
    <div data-testid="sf-list-not-permitted" className="space-y-3">
      {toolbar ? <div className="flex items-center gap-2">{toolbar}</div> : null}
      <EmptyState icon={Lock} headingLevel={2} title={t("listNotPermittedView").replace("{doctype}", doctypeLabel)} description={t("listNotPermittedSelectOnly")} />
    </div>
  );
}
