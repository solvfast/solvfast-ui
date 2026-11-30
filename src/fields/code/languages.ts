/**
 * Frappe's Code field languages (Frappe 15 `form/controls/code.js` `get_language` / the DocField `options`) → a
 * CodeMirror 6 language pack, loaded with `import()` only when first needed (each pack is its own chunk).
 * Field types imply a language: JSON → json, HTML Editor → html, Markdown Editor → markdown.
 * Unknown / empty → plain text (no pack loaded).
 */
import type { Extension } from "@codemirror/state";

export type CodeLanguage = "javascript" | "python" | "html" | "css" | "json" | "markdown" | "sql" | "text";

const BY_OPTION: Record<string, CodeLanguage> = {
  javascript: "javascript", js: "javascript", typescript: "javascript",
  python: "python", pythonexpression: "python", py: "python",
  html: "html", jinja: "html", htmlmixed: "html",
  css: "css", scss: "css", less: "css",
  json: "json",
  markdown: "markdown", md: "markdown",
  sql: "sql", mysql: "sql", mariadb: "sql",
  text: "text", plain: "text", "": "text",
};

/** The language for a DocField: its `options` first, else what its fieldtype implies, else plain text. */
export function codeLanguageOf(fieldtype?: string | null, options?: string | null): CodeLanguage {
  const opt = String(options ?? "").trim().toLowerCase().replace(/\s+/g, "");
  if (opt && BY_OPTION[opt]) return BY_OPTION[opt];
  if (fieldtype === "JSON") return "json";
  if (fieldtype === "HTML Editor") return "html";
  if (fieldtype === "Markdown Editor") return "markdown";
  return "text";
}

/** The language pack (lazy). Plain text → no extension. */
export async function loadCodeLanguage(lang: CodeLanguage): Promise<Extension | null> {
  switch (lang) {
    case "javascript": return (await import("@codemirror/lang-javascript")).javascript();
    case "python": return (await import("@codemirror/lang-python")).python();
    case "html": return (await import("@codemirror/lang-html")).html();
    case "css": return (await import("@codemirror/lang-css")).css();
    case "json": return (await import("@codemirror/lang-json")).json();
    case "markdown": return (await import("@codemirror/lang-markdown")).markdown();
    case "sql": return (await import("@codemirror/lang-sql")).sql();
    default: return null;
  }
}
