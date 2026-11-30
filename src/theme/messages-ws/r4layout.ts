/** 0.11.0-rc.4 — R3 RESPLAYOUT (mobile layout): record details sheet, header overflow menu, collapsible search, child
 *  table cards. en + ar; the ar object must have every en key. */
export const r4layoutEn = {
  rlDetails: "Details",
  rlMoreActions: "More actions",
  rlSearchOpen: "Search",
  rlSearchClose: "Close search",
  rlEditRow: "Edit row {0}",
  rlRowN: "Row {0}",
  rlNoRows: "No rows",
  rlAddRow: "Add row",
  rlAdvancedSearch: "Advanced Search",
};
export const r4layoutAr: { [K in keyof typeof r4layoutEn]: string } = {
  rlDetails: "التفاصيل",
  rlMoreActions: "إجراءات أخرى",
  rlSearchOpen: "بحث",
  rlSearchClose: "إغلاق البحث",
  rlEditRow: "تعديل الصف {0}",
  rlRowN: "الصف {0}",
  rlNoRows: "لا توجد صفوف",
  rlAddRow: "إضافة صف",
  rlAdvancedSearch: "بحث متقدم",
};
