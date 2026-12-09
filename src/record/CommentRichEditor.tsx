/**
 * Run 1 (D-28): edit an existing comment WITHOUT losing it. Desk edits a comment in its rich comment control
 * (form_timeline.js:607-675, controls/comment.js): formatting, links, images and mentions survive the edit. The
 * package's plain `CommentComposer` turned the HTML into text (`htmlToDraft`) and back into escaped HTML, silently
 * dropping all of that. This editor is the package's `RichTextEditor` with the "desk" sanitizer profile (C-29 — it keeps
 * `span.mention[data-id][data-is-group]`, images, links, lists, colours …) plus Desk's @mention picker.
 * Ctrl/⌘+Enter saves, Escape cancels (or closes the mention list first). An image-only comment can be saved.
 * Writing a NEW comment stays the plain `CommentComposer` (rich authoring is D-26, not in this change).
 */
import * as React from "react";
import { Button } from "../primitives/button";
import { RichTextEditor, htmlIsEmpty, sanitizeHtml, type RichTextEditorHandle } from "../primitives/rich-text-editor";
import { cn } from "../lib/cn";
import { useLocale } from "../theme/ThemeProvider";
import { errorText } from "./format";
import type { MentionOption } from "./types";
import type { CommentComposerLabels } from "./CommentComposer";
import { MENTION_AT_END, MentionPopover, mentionSpan, useMentionPicker } from "./mentionPicker";

export interface CommentRichEditorProps {
  /** The comment's stored HTML. */
  initialHtml: string;
  /** Receives the edited HTML (sanitized, "desk" profile). A rejection keeps the editor open with the message. */
  onSubmit: (html: string) => void | Promise<unknown>;
  onCancel: () => void;
  /** Called with the text after `@`. Omit to disable new mentions (existing ones are kept either way). */
  searchMentions?: (query: string) => Promise<MentionOption[]>;
  labels?: CommentComposerLabels;
  autoFocus?: boolean;
  className?: string;
}

export function CommentRichEditor({ initialHtml, onSubmit, onCancel, searchMentions, labels, autoFocus, className }: CommentRichEditorProps) {
  const { t } = useLocale();
  const L = { submit: labels?.submit ?? t("recCommentSubmit"), cancel: labels?.cancel ?? t("recCancel"), noMatches: labels?.noMatches ?? t("recMentionNoResults"), label: labels?.label ?? t("recCommentLabel") };
  const initial = React.useMemo(() => sanitizeHtml(initialHtml, "desk"), [initialHtml]);
  const [html, setHtml] = React.useState(initial);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState("");
  const editor = React.useRef<RichTextEditorHandle>(null);
  // the mention markup Frappe stores — the plain composer's `draftToHtml` span — then a space
  const mp = useMentionPicker(searchMentions, (o, query) => editor.current?.replaceBeforeCaret(query.length + 1, `${mentionSpan(o)} `));
  const { query, setQuery } = mp;
  React.useEffect(() => { if (autoFocus) editor.current?.focus(); }, [autoFocus]);

  const empty = htmlIsEmpty(html);
  const submit = async () => {
    if (empty || busy) return;
    setBusy(true); setError("");
    try { await onSubmit(editor.current?.getHtml() ?? html); } catch (e) { setError(errorText(e) || "Error"); } finally { setBusy(false); }
  };
  const onInputCaret = () => {
    if (!searchMentions) return;
    const sel = window.getSelection();
    const node = sel && sel.rangeCount ? sel.getRangeAt(0).startContainer : null;
    if (!node || node.nodeType !== Node.TEXT_NODE) { setQuery(null); return; }
    const before = (node.nodeValue ?? "").slice(0, sel!.getRangeAt(0).startOffset);
    const m = MENTION_AT_END.exec(before);
    setQuery(m ? m[1]! : null);
  };
  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (mp.navigate(e)) return;
    if (e.key === "Escape") { e.preventDefault(); if (query !== null) setQuery(null); else onCancel(); return; }
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void submit(); }
  };

  return (
    <div className={cn("rounded-xl border border-border bg-card p-3", className)} data-comment-editor="rich">
      <MentionPopover picker={mp} noMatches={L.noMatches}>
            <RichTextEditor
              ref={editor} value={html} onChange={(h) => { setHtml(h); setError(""); }} profile="desk" ariaLabel={L.label}
              disabled={busy} onKeyDown={onKeyDown} onInputCaret={onInputCaret} minHeight="4rem"
            />
      </MentionPopover>
      {error ? <p role="alert" className="mt-2 text-xs text-destructive">{error}</p> : null}
      <div className="mt-2 flex justify-end gap-2">
        <Button type="button" size="sm" variant="ghost" onClick={onCancel}>{L.cancel}</Button>
        <Button type="button" size="sm" disabled={empty || busy} onClick={() => void submit()}>{L.submit}</Button>
      </div>
    </div>
  );
}
