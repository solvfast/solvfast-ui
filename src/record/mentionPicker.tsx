/**
 * 0.12.0-record.5 (dedup row 18): Desk's @mention picker — one implementation for the plain CommentComposer and the rich
 * CommentRichEditor. The text after `@` searches (`searchMentions`, debounced); arrows / Enter / Tab drive the list;
 * the list is the package's Popover anchored to the box (solid in light, glass in dark) and focus stays in the box.
 */
import * as React from "react";
import { Popover, PopoverAnchor, PopoverContent } from "../primitives/popover";
import { Skeleton } from "../primitives/skeleton";
import { cn } from "../lib/cn";
import { escapeHtml } from "./format";
import type { MentionOption } from "./types";
import { useAsyncOptions } from "./useAsyncOptions";

/** `@query` right before the caret (at the start or after white space). */
export const MENTION_AT_END = /(?:^|\s)@([^\s@]*)$/;

/** The mention markup Frappe stores (`span.mention[data-id][data-is-group]`, docs 14 A11.2). */
export const mentionSpan = (o: MentionOption) =>
  `<span class="mention" data-id="${escapeHtml(o.id)}"${o.isGroup ? ' data-is-group="true"' : ""}>@${escapeHtml(o.label)}</span>`;

export function useMentionPicker(searchMentions: ((query: string) => Promise<MentionOption[]>) | undefined, onPick: (o: MentionOption, query: string) => void) {
  const [query, setQuery] = React.useState<string | null>(null);
  const [active, setActive] = React.useState(0);
  const anchorRef = React.useRef<HTMLDivElement>(null);
  const listId = React.useId();
  const { options, loading, error } = useAsyncOptions(searchMentions, query ?? "", query !== null && !!searchMentions, 300);
  React.useEffect(() => setActive(0), [options]);
  const showList = query !== null && !!searchMentions;
  const pick = (o: MentionOption) => { onPick(o, query ?? ""); setQuery(null); };
  /** Arrows / Enter / Tab while the list is open: true when the key was the list's. */
  const navigate = (e: React.KeyboardEvent): boolean => {
    if (query !== null && (options.length > 0 || loading)) {
      if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, options.length - 1)); return true; }
      if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); return true; }
      if ((e.key === "Enter" || e.key === "Tab") && options[active] && !e.ctrlKey && !e.metaKey) { e.preventDefault(); pick(options[active]!); return true; }
    }
    return false;
  };
  return { query, setQuery, active, setActive, options, loading, error, anchorRef, listId, showList, pick, navigate };
}
export type MentionPicker = ReturnType<typeof useMentionPicker>;

/** The box (`children`) with the mention list anchored to it. */
export function MentionPopover({ picker: p, noMatches, children }: { picker: MentionPicker; noMatches: string; children: React.ReactNode }) {
  return (
    <Popover open={p.showList} onOpenChange={(o) => { if (!o) p.setQuery(null); }}>
      <PopoverAnchor asChild>
        <div ref={p.anchorRef}>{children}</div>
      </PopoverAnchor>
      <PopoverContent
        align="start" className="w-60 p-1"
        onOpenAutoFocus={(e) => e.preventDefault()} onCloseAutoFocus={(e) => e.preventDefault()}
        onInteractOutside={(e) => { if (p.anchorRef.current?.contains(e.target as Node)) e.preventDefault(); }}
      >
        <div id={p.listId} role="listbox" className="max-h-48 overflow-y-auto">
          {p.loading ? <Skeleton className="h-7 w-full" /> : null}
          {!p.loading && p.error ? <p role="alert" className="px-2 py-1.5 text-xs text-destructive">{p.error}</p> : null}
          {!p.loading && !p.error && p.options.length === 0 ? <p className="px-2 py-1.5 text-xs text-muted-foreground">{noMatches}</p> : null}
          {!p.loading && p.options.map((o, i) => (
            <div key={o.id} id={`${p.listId}-${i}`} role="option" aria-selected={i === p.active} onMouseDown={(e) => { e.preventDefault(); p.pick(o); }} onMouseEnter={() => p.setActive(i)}
              className={cn("cursor-pointer rounded-md px-2 py-1.5 text-sm", i === p.active && "bg-accent text-accent-foreground")}>@{o.label}{o.isGroup ? " ·" : ""}</div>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}
