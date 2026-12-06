/**
 * The CodeMirror 6 editor core for CodeEditor — imported with `import()` by CodeEditor, so neither the main bundle
 * nor a page that only imports `@solvfast/ui/fields/code` pays for it before an editor mounts.
 * Ace parity (Desk's Code control): line numbers, undo history, bracket matching / closing, search (Ctrl/⌘+F), Tab
 * indents (Esc then Tab leaves the editor — CodeMirror's documented escape for keyboard users), soft wrap optional.
 * Colours come from the design tokens (`--background`, `--foreground`, `--muted`, `--border`, `--primary`), so light,
 * dark and brand themes follow without a CodeMirror theme per mode.
 */
import { EditorState, Compartment, type Extension } from "@codemirror/state";
import { EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter, drawSelection, placeholder as placeholderExt } from "@codemirror/view";
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { bracketMatching, defaultHighlightStyle, indentOnInput, syntaxHighlighting } from "@codemirror/language";
import { closeBrackets, closeBracketsKeymap } from "@codemirror/autocomplete";
import { searchKeymap, highlightSelectionMatches } from "@codemirror/search";

export { EditorState, EditorView, Compartment };

const theme = EditorView.theme({
  "&": { backgroundColor: "hsl(var(--background))", color: "hsl(var(--foreground))", fontSize: "12px" },
  ".cm-content": { fontFamily: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace", caretColor: "hsl(var(--foreground))" },
  ".cm-gutters": { backgroundColor: "hsl(var(--muted) / 0.4)", color: "hsl(var(--muted-foreground))", borderInlineEnd: "1px solid hsl(var(--border))" },
  ".cm-activeLine": { backgroundColor: "hsl(var(--muted) / 0.35)" },
  ".cm-activeLineGutter": { backgroundColor: "hsl(var(--muted) / 0.6)" },
  "&.cm-focused": { outline: "none" },
  ".cm-selectionBackground, &.cm-focused .cm-selectionBackground, ::selection": { backgroundColor: "hsl(var(--primary) / 0.25) !important" },
  ".cm-placeholder": { color: "hsl(var(--muted-foreground))" },
});

export interface CodeSetupOptions {
  doc: string;
  readOnly: boolean;
  wrap: boolean;
  placeholder?: string;
  contentAttributes: Record<string, string>;
  onDocChange: (text: string) => void;
  onBlur: () => void;
  /** Compartment holding the language extension (swapped when the language changes). */
  language: Compartment;
  /** Compartment holding read-only / editable. */
  editable: Compartment;
}

export function editableExtension(readOnly: boolean): Extension {
  return [EditorState.readOnly.of(readOnly), EditorView.editable.of(!readOnly)];
}

export function createCodeState(o: CodeSetupOptions): EditorState {
  return EditorState.create({
    doc: o.doc,
    extensions: [
      lineNumbers(), highlightActiveLineGutter(), highlightActiveLine(), drawSelection(), history(), indentOnInput(),
      bracketMatching(), closeBrackets(), highlightSelectionMatches(),
      syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
      keymap.of([...closeBracketsKeymap, ...defaultKeymap, ...searchKeymap, ...historyKeymap, indentWithTab]),
      o.wrap ? EditorView.lineWrapping : [],
      o.placeholder ? placeholderExt(o.placeholder) : [],
      EditorView.contentAttributes.of(o.contentAttributes),
      theme,
      o.language.of([]),
      o.editable.of(editableExtension(o.readOnly)),
      EditorView.updateListener.of((u) => { if (u.docChanged) o.onDocChange(u.state.doc.toString()); }),
      EditorView.domEventHandlers({ blur: () => { o.onBlur(); return false; } }),
    ],
  });
}
