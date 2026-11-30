/**
 * @solvfast/ui/fields/code (0.11.0-rc.4) — optional entry: a CodeMirror 6 editor for Frappe's Code-like fields.
 * Optional peer dependencies: @codemirror/state, view, commands, language, autocomplete, search and the language packs
 * you use (lang-javascript, lang-python, lang-html, lang-css, lang-json, lang-markdown, lang-sql). Nothing of it is
 * reached from the core or ./frappe entries (check-boundaries).
 */
export { CodeEditor } from "./CodeEditor";
export type { CodeEditorProps } from "./CodeEditor";
export { codeLanguageOf, loadCodeLanguage } from "./languages";
export type { CodeLanguage } from "./languages";
export type { FieldControlProps } from "../controlContract";
