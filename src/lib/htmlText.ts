/**
 * 0.12.0 final consolidation (dedup "htmlToText x3"): the one HTML → plain-text utility. Was three functions named
 * `htmlToText` (record/sanitize.ts, frappe/feedback/ServerHtml.tsx, list/parts/ListTable.tsx) with three different text
 * policies. Each policy is kept EXACTLY (characterized against the old copies: tests/final-html-text.test.ts) and is
 * picked by `mode`:
 *
 * - `"block"` (record/sanitize.ts — comments, timeline summaries, task / assignment descriptions): `<br>` and the end
 *   of every `p` / `div` / `li` become a newline, parsed inside `<body>` by an inert DOMParser (entities decoded,
 *   script/style TEXT kept as text), trailing newlines dropped. Without a DOM parser (SSR): tags removed, nothing else.
 * - `"server"` (frappe/feedback/ServerHtml.tsx — `msgprint` bodies, notifications, ToDo descriptions): pure regex, no
 *   DOM: `<br>` → newline, every other tag → one space, only `&nbsp; &lt; &gt; &quot; &#39; &amp;` decoded (`&amp;`
 *   last, so `&amp;lt;` → `&lt;`), runs of spaces/tabs squashed, spaces around newlines removed, trimmed.
 * - `"cell"` (list/parts/ListTable.tsx — one-line list cells and their tooltips): the raw string parsed by DOMParser
 *   (no `<body>` wrapper: a leading `<style>` / `<title>` goes to `<head>` and is not text), every whitespace run → one
 *   space, trimmed. Without a DOM parser: every tag → one space, then the same squash.
 * Framework-free (src/lib).
 */

export type HtmlTextMode = "block" | "server" | "cell";

export interface HtmlTextOptions {
  /** The text policy (see the module doc). */
  mode: HtmlTextMode;
}

const hasDomParser = () => typeof DOMParser !== "undefined";

function blockText(html: string): string {
  if (!hasDomParser()) return html.replace(/<[^>]*>/g, "");
  const doc = new DOMParser().parseFromString(`<body>${html.replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|li)>/gi, "\n")}</body>`, "text/html");
  return (doc.body.textContent ?? "").replace(/\n+$/, "");
}

function serverText(html: string): string {
  return html.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/[ \t]+/g, " ").replace(/ *\n */g, "\n").trim();
}

function cellText(html: string): string {
  return (hasDomParser() ? new DOMParser().parseFromString(html, "text/html").body.textContent ?? "" : html.replace(/<[^>]*>/g, " "))
    .replace(/\s+/g, " ").trim();
}

/** Plain text of an HTML fragment under one of the package's three text policies. */
export function htmlText(html: string, { mode }: HtmlTextOptions): string {
  return mode === "server" ? serverText(html) : mode === "cell" ? cellText(html) : blockText(html);
}
