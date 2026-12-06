/**
 * 0.11.0-rc.1 (GAP-10 / A-01), opt-in (`FrappeFormView fieldTypeParity` / `FormServices.fieldTypeParity`): closer Desk
 * parity for the text-like field types, without new dependencies (no Ace, no Quill):
 *  - Code / JSON / HTML Editor / Markdown Editor: a **Copy** button (code.js:12-38);
 *  - JSON: "Not valid JSON" is flagged while the text does not parse (json.js is a Code control in JSON mode; the
 *    server json.dumps a dict, base_document.py:400) — the value is kept, as Desk's soft checks;
 *  - Markdown Editor / HTML Editor: **Edit / Preview** (markdown_editor.js, html_editor.js) — the preview goes through
 *    the comment sanitizer (Markdown first through the package's small renderer, raw HTML in Markdown shown as text);
 *  - Password: **Show / Hide** (password.js:36-53).
 * Read-only rendering is unchanged.
 */
import * as React from "react";
import { Copy, Eye, EyeOff } from "lucide-react";
import { Button } from "../../primitives/button";
import { cn } from "../../lib/cn";
import { markdownToHtml } from "../../lib/markdown";
import { sanitizeCommentHtml } from "../../record/sanitize";
import { useLocale } from "../../theme/ThemeProvider";

export const CODE_LIKE = new Set(["Code", "JSON", "HTML Editor", "Markdown Editor"]);

/** True when `text` is empty or parses as JSON. */
export function isValidJson(text: string): boolean {
  if (!text.trim()) return true;
  try { JSON.parse(text); return true; } catch { return false; }
}

export function CodeLikeExtras({ fieldtype, value, children }: { fieldtype: string; value: string; children: React.ReactNode }) {
  const { t } = useLocale();
  const [mode, setMode] = React.useState<"edit" | "preview">("edit");
  const [copied, setCopied] = React.useState(false);
  const previewable = fieldtype === "Markdown Editor" || fieldtype === "HTML Editor";
  const badJson = fieldtype === "JSON" && !isValidJson(value);
  const copy = async () => { try { await navigator.clipboard?.writeText(value); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* no clipboard */ } };
  const html = previewable && mode === "preview" ? sanitizeCommentHtml(fieldtype === "Markdown Editor" ? markdownToHtml(value) : value) : "";
  return (
    <div className="space-y-1.5" data-field-extras={fieldtype}>
      <div className="flex flex-wrap items-center justify-end gap-1">
        {previewable ? (
          <div role="tablist" className="me-auto inline-flex rounded-md border border-border p-0.5 text-xs">
            {(["edit", "preview"] as const).map((m) => (
              <button key={m} type="button" role="tab" aria-selected={mode === m} onClick={() => setMode(m)}
                className={cn("rounded px-2 py-0.5", mode === m ? "bg-muted font-medium text-foreground" : "text-muted-foreground")}>
                {m === "edit" ? t("ftxEdit") : t("ftxPreview")}
              </button>
            ))}
          </div>
        ) : null}
        <Button type="button" variant="ghost" size="sm" className="h-7 gap-1 px-2 text-xs" onClick={() => void copy()} data-field-copy="">
          <Copy className="h-3.5 w-3.5" aria-hidden />{copied ? t("feCopied") : t("feCopy")}
        </Button>
      </div>
      {mode === "preview" ? (
        <div className="prose-sm min-h-[6rem] break-words rounded-md border border-border bg-background/60 p-3 text-sm [&_a]:text-primary [&_a]:underline [&_blockquote]:border-s-2 [&_blockquote]:ps-2 [&_pre]:overflow-auto [&_pre]:rounded [&_pre]:bg-muted [&_pre]:p-2"
          data-field-preview="" dangerouslySetInnerHTML={{ __html: html }} />
      ) : children}
      {badJson ? <p role="status" className="text-xs text-destructive" data-json-invalid="">{t("ftxBadJson")}</p> : null}
    </div>
  );
}

/** Password with Show / Hide. `render(type)` draws the input with that type. */
export function PasswordExtras({ render }: { render: (type: "password" | "text") => React.ReactNode }) {
  const { t } = useLocale();
  const [shown, setShown] = React.useState(false);
  return (
    <div className="relative" data-field-extras="Password">
      {render(shown ? "text" : "password")}
      <Button type="button" variant="ghost" size="icon-sm" className="absolute end-1 top-1/2 -translate-y-1/2" aria-pressed={shown}
        aria-label={shown ? t("ftxHidePassword") : t("ftxShowPassword")} onClick={() => setShown((v) => !v)}>
        {shown ? <EyeOff className="h-4 w-4" aria-hidden /> : <Eye className="h-4 w-4" aria-hidden />}
      </Button>
    </div>
  );
}
