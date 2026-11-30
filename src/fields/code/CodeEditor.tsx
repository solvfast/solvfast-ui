/**
 * 0.11.0-rc.4 (A-01 "Code highlighting"; owner decision: optional dependency, separate entry, lazy): a code editor for
 * Frappe's Code / JSON / HTML Editor / Markdown Editor fields — CodeMirror 6 (MIT) instead of Desk's Ace.
 *
 *   // CodeEditor comes from the @solvfast/ui/fields/code entry; optional peers @codemirror/* (docs/guides/optional-fields.md)
 *   <CodeEditor value={doc.script} onChange={(v) => set("script", v)} fieldtype="Code" options="Python" />
 *
 * Loading: the editor core and each language pack are `import()`ed when the first editor mounts (and per language),
 * so importing this entry costs ~nothing until used; until loaded, a read-only monospace view of the value shows (no
 * layout jump: same min height). Value in / out is the stored text (FieldControlProps); `onChange` runs on every
 * edit (hosts debounce, as FrappeField does for text). Always left-to-right (code), also in Arabic.
 * Accessibility: the editable region is a `role="textbox"` with `aria-multiline` (CodeMirror), named by `label` /
 * `aria-labelledby`; Tab indents, Esc then Tab moves focus on.
 */
import * as React from "react";
import { cn } from "../../lib/cn";
import type { FieldControlProps } from "../controlContract";
import { codeLanguageOf, loadCodeLanguage, type CodeLanguage } from "./languages";

type Setup = typeof import("./setup");
type View = InstanceType<Setup["EditorView"]>;

export interface CodeEditorProps extends FieldControlProps {
  /** Override the language (default: from `options`, else from `fieldtype`). */
  language?: CodeLanguage;
  /** Soft-wrap long lines. Default false (Ace's default). */
  wrap?: boolean;
  /** Minimum height (CSS). Default "8rem". */
  minHeight?: string;
  /** Maximum height before the editor scrolls (CSS). Default "24rem". */
  maxHeight?: string;
  /** The editor view once mounted (tests, advanced hosts). */
  onReady?: (view: View) => void;
}

let setupPromise: Promise<Setup> | null = null;
const loadSetup = () => (setupPromise ??= import("./setup"));

export function CodeEditor({
  id, value, onChange, onBlur, readOnly = false, fieldtype: fieldtypeProp, options: optionsProp, label: labelProp, invalid, className, df,
  language: languageProp, wrap = false, placeholder, minHeight = "8rem", maxHeight = "24rem", onReady,
  "aria-describedby": describedBy, "aria-labelledby": labelledBy,
}: CodeEditorProps) {
  // registered through FormServices.fieldControls the DocField comes as `df`
  const fieldtype = fieldtypeProp ?? df?.fieldtype;
  const options = optionsProp ?? df?.options;
  const label = labelProp ?? (labelledBy ? undefined : df?.label ?? undefined);
  const host = React.useRef<HTMLDivElement>(null);
  const viewRef = React.useRef<View | null>(null);
  const setupRef = React.useRef<Setup | null>(null);
  const compartments = React.useRef<{ language: InstanceType<Setup["Compartment"]>; editable: InstanceType<Setup["Compartment"]> } | null>(null);
  const [ready, setReady] = React.useState(false);
  const text = value ?? "";
  const latest = React.useRef({ onChange, onBlur, text });
  latest.current = { onChange, onBlur, text };
  const lang = languageProp ?? codeLanguageOf(fieldtype, options);

  // mount once (the core is loaded lazily)
  React.useEffect(() => {
    let cancelled = false;
    void loadSetup().then((s) => {
      if (cancelled || !host.current) return;
      setupRef.current = s;
      const language = new s.Compartment();
      const editable = new s.Compartment();
      compartments.current = { language, editable };
      const attrs: Record<string, string> = { "aria-multiline": "true", spellcheck: "false", autocapitalize: "off", autocorrect: "off" };
      if (id) attrs.id = id;
      if (label) attrs["aria-label"] = label;
      if (labelledBy) attrs["aria-labelledby"] = labelledBy;
      if (describedBy) attrs["aria-describedby"] = describedBy;
      if (invalid) attrs["aria-invalid"] = "true";
      const state = s.createCodeState({
        doc: latest.current.text, readOnly, wrap, placeholder, contentAttributes: attrs, language, editable,
        onDocChange: (next) => { if (next !== latest.current.text) { latest.current.text = next; latest.current.onChange(next === "" ? null : next); } },
        onBlur: () => latest.current.onBlur?.(),
      });
      const view = new s.EditorView({ state, parent: host.current });
      viewRef.current = view;
      setReady(true);
      onReady?.(view);
    });
    return () => { cancelled = true; viewRef.current?.destroy(); viewRef.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // language (lazy pack per language)
  React.useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    void loadCodeLanguage(lang).then((ext) => {
      const view = viewRef.current;
      if (cancelled || !view || !compartments.current) return;
      view.dispatch({ effects: compartments.current.language.reconfigure(ext ?? []) });
    }).catch(() => { /* a pack that cannot load leaves plain text */ });
    return () => { cancelled = true; };
  }, [ready, lang]);

  // read-only switch
  React.useEffect(() => {
    const view = viewRef.current;
    if (!ready || !view || !compartments.current || !setupRef.current) return;
    view.dispatch({ effects: compartments.current.editable.reconfigure(setupRef.current.editableExtension(readOnly)) });
  }, [ready, readOnly]);

  // a value changed from outside (another write, a reload) replaces the text
  React.useEffect(() => {
    const view = viewRef.current;
    if (!ready || !view) return;
    const current = view.state.doc.toString();
    if (current !== text) {
      latest.current.text = text;
      view.dispatch({ changes: { from: 0, to: current.length, insert: text } });
    }
  }, [ready, text]);

  return (
    <div
      dir="ltr"
      data-code-editor={lang}
      data-ready={ready || undefined}
      className={cn(
        "overflow-auto rounded-md border bg-background text-start",
        invalid ? "border-destructive" : "border-input",
        readOnly && "bg-muted/30",
        "focus-within:ring-2 focus-within:ring-ring focus-within:ring-offset-1",
        className,
      )}
      style={{ minHeight, maxHeight }}
    >
      <div ref={host} />
      {!ready ? (
        <pre aria-hidden className="m-0 whitespace-pre-wrap break-words p-2 font-mono text-xs text-muted-foreground">{text}</pre>
      ) : null}
    </div>
  );
}
