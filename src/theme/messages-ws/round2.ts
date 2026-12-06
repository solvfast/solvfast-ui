/** 0.11.0-rc.3 — Sayr UI parity round 2 (owner decisions of 2026-11-29 evening): bulk row guard, rail extras,
 *  connections, field types, grid paste / reorder, breadcrumbs. en + ar; the ar object must have every en key. */
export const round2En = {
  // bulk: documents left out by the host's row guard / the docstatus rule
  listBulkSkipped: "Skipped {n}: {names}",
  listBulkSkipNotDraft: "not a draft",
  listBulkSkipNotSubmitted: "not submitted",
  // A-08 grid paste / drag reorder
  gridDragRow: "Move row {n} (drag, or Alt+Arrow keys)",
  gridPasted: "Pasted {0} rows",
  // A-01 Phone country picker
  phoneCountry: "Country code",
  phoneCountryNone: "Code",
  phoneCountrySearch: "Search country",
  phoneCountryNoMatch: "No country found",
  // A-01 Barcode generator (CODE128)
  ftBarcodeText: "Barcode text",
  ftBarcodeRefused: "This text cannot be drawn as a barcode (letters, digits and common signs only).",
};
export const round2Ar: { [K in keyof typeof round2En]: string } = {
  listBulkSkipped: "تُرك {n}: {names}",
  listBulkSkipNotDraft: "ليس مسودة",
  listBulkSkipNotSubmitted: "غير مُرسَل",
  gridDragRow: "نقل الصف {n} (اسحب، أو Alt مع الأسهم)",
  gridPasted: "لُصق {0} صفوف",
  phoneCountry: "رمز الدولة",
  phoneCountryNone: "الرمز",
  phoneCountrySearch: "ابحث عن دولة",
  phoneCountryNoMatch: "لا توجد دولة مطابقة",
  ftBarcodeText: "نص الباركود",
  ftBarcodeRefused: "لا يمكن رسم هذا النص كباركود (أحرف لاتينية وأرقام ورموز شائعة فقط).",
};
