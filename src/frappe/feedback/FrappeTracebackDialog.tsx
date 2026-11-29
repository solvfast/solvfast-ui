/**
 * 0.11.0-rc.1 (GAP-16 / D-08) — the server traceback of a failed call, for developers only. Desk shows the traceback
 * of an uncaught error to developers (request.js `report_error`, 15.110); here it is opt-in twice: the host says the
 * site is in developer mode (`FrappeProvider developerMode`) AND the server sent a traceback (`exc`, only when System
 * Settings allow tracebacks). The text is rendered as plain text (a <pre>, never HTML) and can be copied.
 */
import * as React from "react";
import { Copy } from "lucide-react";
import { Button } from "../../primitives/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "../../primitives/dialog";
import { useLocale } from "../../theme/ThemeProvider";

export interface FrappeTracebackDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The traceback as plain text (`FrappeError.traceback`). */
  traceback: string;
  /** What to copy (default: the traceback). */
  copyText?: string;
}

export function FrappeTracebackDialog({ open, onOpenChange, traceback, copyText }: FrappeTracebackDialogProps) {
  const { t } = useLocale();
  const [copied, setCopied] = React.useState(false);
  React.useEffect(() => { if (!open) setCopied(false); }, [open]);
  const copy = async () => {
    try { await navigator.clipboard?.writeText(copyText ?? traceback); setCopied(true); } catch { setCopied(false); }
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl" data-traceback-dialog="">
        <DialogTitle>{t("feTracebackTitle")}</DialogTitle>
        <DialogDescription>{t("feTracebackNote")}</DialogDescription>
        <pre dir="ltr" className="max-h-[60vh] overflow-auto whitespace-pre rounded-md border border-border bg-muted/40 p-3 text-start font-mono text-xs text-foreground" data-traceback="">{traceback}</pre>
        <div className="flex justify-end">
          <Button type="button" size="sm" variant="outline" onClick={() => void copy()} data-traceback-copy="">
            <Copy aria-hidden />{copied ? t("feCopied") : t("feCopy")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
