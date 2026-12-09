import * as React from "react";
import { useLocale } from "../../theme/ThemeProvider";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "../../primitives/dialog";
import { missingLineText } from "./missingLines";
import type { MandatoryLine } from "./model/mandatory";

/**
 * Desk's Missing Fields dialog (save.js:192-260, `check_mandatory`): the form's Save and the workflow actions open the
 * same one (dedup row 38). Open while `lines` is set; closing calls `onClose`.
 */
export function MissingFieldsDialog({ lines, onClose, contentProps }: {
  lines: readonly MandatoryLine[] | null | undefined;
  onClose: () => void;
  /** Extra attributes on the dialog content (the workflow actions mark theirs `data-workflow-missing`). */
  contentProps?: React.ComponentPropsWithoutRef<typeof DialogContent> & Record<`data-${string}`, string>;
}) {
  const { t } = useLocale();
  return (
    <Dialog open={!!lines} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent {...contentProps}>
        <DialogHeader>
          <DialogTitle>{t("formMissingFields")}</DialogTitle>
          <DialogDescription>{t("formMissingIntro")}</DialogDescription>
        </DialogHeader>
        <ul className="list-disc space-y-1 ps-5 text-sm">{lines?.map((l, i) => <li key={i}>{missingLineText(l, t as (key: string) => string)}</li>)}</ul>
      </DialogContent>
    </Dialog>
  );
}
