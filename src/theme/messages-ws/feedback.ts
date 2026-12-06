/** Desk's feedback dialogs (feShowTraceback / feCopied: defined once, in theme/messages.ts, rc.1's wording) (error, Server Error with traceback, progress, alerts); en + ar — the ar object must have every en key. */
export const feedbackEn = {
  feError: "Error",
  feServerError: "Server Error",
  feErrorSource: "Possible source of error: {0}",
  feCopyError: "Copy error to clipboard",
  feProgress: "Progress",
  feCancelled: "Cancelled",
};

export const feedbackAr: Record<keyof typeof feedbackEn, string> = {
  feError: "خطأ",
  feServerError: "خطأ في الخادم",
  feErrorSource: "المصدر المحتمل للخطأ: {0}",
  feCopyError: "نسخ الخطأ",
  feProgress: "التقدم",
  feCancelled: "تم الإلغاء",
};
