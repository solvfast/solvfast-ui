/** Desk's feedback dialogs (error, Server Error with traceback, progress, alerts); en + ar — the ar object must have every en key. */
export const feedbackEn = {
  feError: "Error",
  feServerError: "Server Error",
  feErrorSource: "Possible source of error: {0}",
  feShowTraceback: "Show traceback",
  feCopyError: "Copy error to clipboard",
  feCopied: "Copied",
  feProgress: "Progress",
  feCancelled: "Cancelled",
};

export const feedbackAr: Record<keyof typeof feedbackEn, string> = {
  feError: "خطأ",
  feServerError: "خطأ في الخادم",
  feErrorSource: "المصدر المحتمل للخطأ: {0}",
  feShowTraceback: "عرض تفاصيل الخطأ",
  feCopyError: "نسخ الخطأ",
  feCopied: "تم النسخ",
  feProgress: "التقدم",
  feCancelled: "تم الإلغاء",
};
