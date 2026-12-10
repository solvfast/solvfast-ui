// 0.12.0 final consolidation (dedup "htmlToText x3"): one utility (src/lib/htmlText.ts), three exact text policies.
// The OLD implementations are copied here verbatim as the reference; the new utility (and the public wrappers) must give
// the identical result — or throw the same way — for every input, with and without a DOM parser.
import { afterEach, describe, expect, it, vi } from "vitest";
import * as fs from "node:fs";
import * as path from "node:path";
import { htmlText, type HtmlTextMode } from "../src/lib/htmlText";
import { htmlToText as sanitizeHtmlToText } from "../src/record/sanitize";
import { htmlToText as serverHtmlToText } from "../src/frappe/feedback/ServerHtml";

// ---- reference copies (as of 95618c9) ----
// src/record/sanitize.ts:39
function oldBlock(html: string): string {
  if (typeof DOMParser === "undefined") return html.replace(/<[^>]*>/g, "");
  const doc = new DOMParser().parseFromString(`<body>${html.replace(/<br\s*\/?>/gi, "\n").replace(/<\/(p|div|li)>/gi, "\n")}</body>`, "text/html");
  return (doc.body.textContent ?? "").replace(/\n+$/, "");
}
// src/frappe/feedback/ServerHtml.tsx:11
function oldServer(html: string): string {
  return html.replace(/<br\s*\/?>/gi, "\n").replace(/<[^>]*>/g, " ").replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, "&").replace(/[ \t]+/g, " ").replace(/ *\n */g, "\n").trim();
}
// src/list/parts/ListTable.tsx:56
const oldCell = (html: string) =>
  (typeof DOMParser === "undefined" ? html.replace(/<[^>]*>/g, " ") : new DOMParser().parseFromString(html, "text/html").body.textContent ?? "")
    .replace(/\s+/g, " ").trim();

const OLD: Record<HtmlTextMode, (html: string) => string> = { block: oldBlock, server: oldServer, cell: oldCell };

const CORPUS: unknown[] = [
  "", " ", "\n\n", "plain text", "  padded  ", "a\tb\t\tc",
  "<p>One</p><p>Two</p>", "<div><div>nested <b>bold</b></div><p>para <i>it</i></p></div>", "<ul><li>a</li><li>b<ul><li>c</li></ul></li></ul>",
  "line<br>break<br/>again<br />x<BR>y<br class=x>z", "</P>upper<P>case</P>", "<p>trailing</p>\n\n", "<div>a</div>\n<div>b</div>\n",
  "&amp; &lt;b&gt; &quot;q&quot; &#39;s&#39; &nbsp;nb", "&amp;lt;double&amp;gt;", "caf&eacute; &copy; &#169; &#x41; &hellip;",
  "<script>alert(1)</script>after", "<style>.x{color:red}</style><p>styled</p>", "<title>T</title>body", "<head><title>H</title></head><body>B</body>",
  "<p>x</p><script>var a = '<p>';</script><p>y</p>", "<a title=\"a>b\" href=\"#\">link</a>", "<a href='x'>a</a> <b>b</b>",
  "<table><tr><td>c1</td><td>c2</td></tr>stray</table>", "<pre>\nleading newline\n  kept  </pre>", "<span class=\"mention\" data-id=\"u1\">@Ann</span> hi",
  "<img src=x onerror=alert(1)>img", "<!-- comment -->text<!-- x -->", "<p>  spaced   words  </p>", "<b>a</b>\n\n<b>b</b>", "unclosed <b>bold",
  "a < b > c", "1 &lt 2", "<p>مرحبا <b>بالعالم</b></p>", "<li>no list</li>", "<div>\t\ttabs\t</div>", "x<br>\n<br>\ny", " <br> ", "<p></p><div></div>",
  "<svg><text>svg text</text></svg>", "<textarea><b>raw</b></textarea>", "<noscript>ns</noscript>", "&nbsp;&nbsp;", " nbsp char ",
  null, undefined,
];

function outcome(fn: (html: string) => string, input: unknown): { ok: string } | { threw: string } {
  try { return { ok: fn(input as string) }; } catch (e) { return { threw: (e as Error).constructor.name }; }
}

function compareAll() {
  for (const mode of ["block", "server", "cell"] as const) {
    for (const input of CORPUS) {
      expect(outcome((h) => htmlText(h, { mode }), input), `${mode}: ${JSON.stringify(input)}`).toEqual(outcome(OLD[mode], input));
    }
  }
}

describe("htmlText: each mode equals the implementation it replaced", () => {
  afterEach(() => vi.unstubAllGlobals());
  it("with a DOM parser (jsdom)", () => {
    expect(typeof DOMParser).toBe("function");
    compareAll();
  });
  it("without a DOM parser (SSR fallback)", () => {
    vi.stubGlobal("DOMParser", undefined);
    expect(typeof DOMParser).toBe("undefined");
    compareAll();
  });
  it("the public htmlToText exports keep their policies (record = block, ServerHtml = server)", () => {
    for (const input of CORPUS) {
      expect(outcome(sanitizeHtmlToText, input)).toEqual(outcome(oldBlock, input));
      expect(outcome(serverHtmlToText, input)).toEqual(outcome(oldServer, input));
    }
  });
  it("the modes really differ (the corpus exercises each policy)", () => {
    const html = "<style>s</style><p>a &eacute;</p><p>b</p>";
    expect(new Set([htmlText(html, { mode: "block" }), htmlText(html, { mode: "server" }), htmlText(html, { mode: "cell" })]).size).toBe(3);
  });
});

function sources(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
    const p = path.join(dir, d.name);
    return d.isDirectory() ? sources(p) : /\.(ts|tsx)$/.test(d.name) ? [p] : [];
  });
}

describe("guard: one HTML → text implementation (lib/htmlText)", () => {
  const SRC = sources("src");
  const CANON = path.join("src", "lib", "htmlText.ts");
  it("no htmlToText body outside lib/htmlText: the remaining exports only delegate", () => {
    const defining = SRC.filter((f) => /(function htmlToText\b|const htmlToText\s*=)/.test(fs.readFileSync(f, "utf8")));
    for (const f of defining) {
      const s = fs.readFileSync(f, "utf8");
      expect(s, f).toMatch(/function htmlToText\(html: string\): string \{ return htmlText\(html, \{ mode: "(block|server|cell)" \}\); \}/);
    }
  });
  it("the <br> → newline rule and the textContent squash live only in lib/htmlText", () => {
    const hits = SRC.filter((f) => f !== CANON).filter((f) => {
      const s = fs.readFileSync(f, "utf8");
      return s.includes(String.raw`.replace(/<br\s*\/?>/gi`) || /parseFromString\(html, "text\/html"\)\.body\.textContent/.test(s);
    });
    expect(hits).toEqual([]);
  });
});
