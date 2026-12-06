import type { ProfileId } from "../../../demos/canonical";

/**
 * The accessible names (EN and AR, as the DS labels them) this LIST really offers under each profile — in the toolbar
 * (+ Add), the ⋯ menu and the selection's Actions menu (or bar, or the phone sheet) — for `PermissionScope.present`.
 * Derived from what the simulated server grants each profile (PLAYGROUND_SR DocPerms × the profile's roles; System
 * Manager-only ⋯ entries for admin / developer), as observed on this page; the profile's `absent` list is untouched.
 * Not listed: per-record outcomes (mixed records: the server decides at run time) and the developer traceback (no error
 * panel in a healthy list).
 */
const N = {
  add: ["Add Service Request", "إضافة Service Request"], edit: ["Edit", "تعديل"], exportAll: ["Export", "تصدير"],
  reportExport: ["Export as report", "تصدير كتقرير"], import: ["Import", "استيراد"], assign: ["Assign to", "إسناد إلى"],
  tags: ["Add Tags", "إضافة وسوم"], print: ["Print", "طباعة"], submit: ["Submit", "إرسال"], del: ["Delete", "حذف"],
  userPerms: ["User Permissions", "أذونات المستخدم"], rolePerms: ["Role Permissions Manager", "مدير أذونات الأدوار"],
  customize: ["Customize", "تخصيص"], listSettings: ["List Settings", "إعدادات القائمة"],
} as const;
const names = (...keys: (keyof typeof N)[]) => keys.flatMap((k) => N[k]);
const WRITER = ["add", "edit", "assign", "tags", "print"] as const;
const FULL = [...WRITER, "exportAll", "reportExport", "import", "submit", "del"] as const;
const ADMIN = [...FULL, "userPerms", "rolePerms", "customize", "listSettings"] as const;
export const LIST_PRESENT: Record<ProfileId, string[]> = {
  full: names(...FULL),
  "read-only": names("print"),
  "restricted-actions": names(...WRITER),
  "zero-transitions": names(...WRITER, "exportAll", "reportExport", "del"),
  "limited-fields": names(...FULL),
  "mixed-records": names(...WRITER),
  admin: names(...ADMIN),
  developer: names(...ADMIN),
};
