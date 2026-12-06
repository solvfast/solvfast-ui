/**
 * 0.11.0-rc.1 (GAP-10 / A-01): a small, dependency-free Markdown → HTML for previews (Frappe's Markdown Editor preview,
 * markdown_editor.js; Desk renders with `frappe.markdown` / showdown). Covers the common subset: ATX headings, fenced
 * and inline code, bold / italic, links, unordered / ordered lists, blockquotes, horizontal rules, paragraphs and line
 * breaks. The source is HTML-escaped FIRST (raw HTML in the Markdown is shown as text), links keep only http(s), mailto
 * and site-relative targets — and the caller still passes the result through a sanitizer before rendering.
 */
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const SAFE = /^(https?:\/\/|mailto:|\/(?!\/)|#)/i;

function inline(text: string): string {
  // code spans first; their contents are not formatted further
  const codes: string[] = [];
  let s = text.replace(/`([^`]+)`/g, (_, c: string) => { codes.push(c); return `\u0000${codes.length - 1}\u0000`; });
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, label: string, url: string) => (SAFE.test(url.replace(/&amp;/g, "&")) ? `<a href="${url}">${label}</a>` : label));
  s = s.replace(/\*\*([^*]+)\*\*|__([^_]+)__/g, (_, a?: string, b?: string) => `<strong>${a ?? b}</strong>`);
  s = s.replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>").replace(/(^|[^\w_])_([^_\s][^_]*)_(?![\w])/g, "$1<em>$2</em>");
  return s.replace(/\u0000(\d+)\u0000/g, (_, i: string) => `<code>${codes[Number(i)]}</code>`);
}

export function markdownToHtml(src: string): string {
  const lines = esc(src.replace(/\r\n?/g, "\n")).split("\n");
  const out: string[] = [];
  let para: string[] = [];
  let list: { tag: "ul" | "ol"; items: string[] } | null = null;
  let quote: string[] = [];
  const flushPara = () => { if (para.length) { out.push(`<p>${para.map(inline).join("<br>")}</p>`); para = []; } };
  const flushList = () => { if (list) { out.push(`<${list.tag}>${list.items.map((i) => `<li>${inline(i)}</li>`).join("")}</${list.tag}>`); list = null; } };
  const flushQuote = () => { if (quote.length) { out.push(`<blockquote>${markdownToHtmlEscaped(quote.join("\n"))}</blockquote>`); quote = []; } };
  const flush = () => { flushPara(); flushList(); flushQuote(); };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    const fence = /^```/.exec(line);
    if (fence) {
      flush();
      const body: string[] = [];
      for (i++; i < lines.length && !/^```/.test(lines[i]!); i++) body.push(lines[i]!);
      out.push(`<pre><code>${body.join("\n")}</code></pre>`);
      continue;
    }
    if (/^\s*$/.test(line)) { flush(); continue; }
    const q = /^&gt;\s?(.*)$/.exec(line);
    if (q) { flushPara(); flushList(); quote.push(q[1]!); continue; }
    flushQuote();
    const h = /^(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
    if (h) { flush(); out.push(`<h${h[1]!.length}>${inline(h[2]!)}</h${h[1]!.length}>`); continue; }
    if (/^(\*\s*){3,}$|^(-\s*){3,}$|^(_\s*){3,}$/.test(line.trim())) { flush(); out.push("<hr>"); continue; }
    const ul = /^\s*[-*+]\s+(.*)$/.exec(line);
    const ol = /^\s*\d+[.)]\s+(.*)$/.exec(line);
    if (ul || ol) {
      flushPara();
      const tag = ul ? "ul" : "ol";
      if (list && list.tag !== tag) flushList();
      list ??= { tag, items: [] };
      list.items.push((ul ?? ol)![1]!);
      continue;
    }
    flushList();
    para.push(line);
  }
  flush();
  return out.join("");
}

/** The same on text that is already escaped (blockquote bodies). */
function markdownToHtmlEscaped(escaped: string): string {
  const unesc = escaped.replace(/&quot;/g, '"').replace(/&gt;/g, ">").replace(/&lt;/g, "<").replace(/&amp;/g, "&");
  return markdownToHtml(unesc);
}
