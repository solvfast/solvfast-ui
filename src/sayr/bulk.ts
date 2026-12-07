import type { FrappeBulkOptions } from "../frappe/list/FrappeBulkActions";

/** Sayr's bulk assignment: each record through the assignment profile deployed on its own type, oldest first; a type
 *  with none is left alone. Same arguments as Frappe's `assignment_rule.bulk_apply` (`doctype`, `docnames`). */
export const SAYR_ASSIGNMENT_METHOD = "sear_product.apis.assignment_profile.assignment_profile.apply_assignment_profiles";

/**
 * 0.12.0-dev.3: `FrappeProvider bulkDefaults` for an app on a Sayr site — the selection's Apply Assignment Rule becomes
 * "Apply Assignment Profile" on `SAYR_ASSIGNMENT_METHOD`, offered with the `write` right (the method checks it on each
 * record's type). A list's own `bulk` still wins key by key.
 */
export const SAYR_BULK_DEFAULTS: FrappeBulkOptions = {
  assignmentRuleMethod: SAYR_ASSIGNMENT_METHOD,
  labels: { assignment_rule: { en: "Apply Assignment Profile", ar: "تطبيق ملف الإسناد" } },
  rights: { assignment_rule: "write" },
};
