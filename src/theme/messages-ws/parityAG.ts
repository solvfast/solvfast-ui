/** 0.11.0-rc.1 — Sayr UI parity A–G (opt-in features): grid bulk edit, email recipients, record rail extras, SLA
 *  countdown, realtime progress, notifications. en + ar; the ar object must have every en key. */
export const parityAGEn = {
  // A-08 grid CSV (grid.js setup_allow_bulk_edit / setup_download)
  gridDownload: "Download",
  gridUpload: "Upload",
  gridBulkTitle: "Bulk Edit {0}",
  gridCsvCase: "The CSV format is case sensitive",
  gridCsvHeaders: "Do not edit headers which are preset in the template",
  gridUpdated: "Table updated: {0} rows",
  gridTooMany: "Cannot import table with more than 5000 rows.",
  gridBadFile: "This file has no column of this table. Download the template first.",
  gridDateHint: "yyyy-mm-dd",
  // A-18 e-mail preview
  emailPreview: "Preview",
  emailBackToEdit: "Back to editing",
  emailPreviewLabel: "E-mail preview",
  emailNoSubject: "(no subject)",
  // A-01 field-type extras
  ftxEdit: "Edit",
  ftxPreview: "Preview",
  ftxBadJson: "Not valid JSON",
  ftxShowPassword: "Show password",
  ftxHidePassword: "Hide password",
};
export const parityAGAr: { [K in keyof typeof parityAGEn]: string } = {
  gridDownload: "تنزيل",
  gridUpload: "رفع",
  gridBulkTitle: "تعديل جماعي {0}",
  gridCsvCase: "تنسيق CSV حساس لحالة الأحرف",
  gridCsvHeaders: "لا تعدّل العناوين الموجودة في القالب",
  gridUpdated: "تم تحديث الجدول: {0} صفوف",
  gridTooMany: "لا يمكن استيراد جدول يزيد على 5000 صف.",
  gridBadFile: "لا يحتوي هذا الملف على أي عمود من هذا الجدول. نزّل القالب أولًا.",
  gridDateHint: "سنة-شهر-يوم (yyyy-mm-dd)",
  emailPreview: "معاينة",
  emailBackToEdit: "العودة إلى التحرير",
  emailPreviewLabel: "معاينة البريد",
  emailNoSubject: "(بلا موضوع)",
  ftxEdit: "تحرير",
  ftxPreview: "معاينة",
  ftxBadJson: "ليس JSON صالحًا",
  ftxShowPassword: "إظهار كلمة المرور",
  ftxHidePassword: "إخفاء كلمة المرور",
};
