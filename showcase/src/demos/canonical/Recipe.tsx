/**
 * The recipe block of a canonical page: the import line, the provider, a minimal example and the complete example, as
 * code blocks in the Showcase's own code style (the `Example` code view). The complete example opens on demand.
 */
import * as React from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "@ui";
import { Example, Section } from "../../doc/Doc";
import { l, useTr, type L } from "../../i18n";

/** One labelled code block with a Copy button (the same `pre` styling as `Example`'s code view). */
export function CodeBlock({ label, code }: { label: L; code: string }) {
  const tr = useTr();
  const [copied, setCopied] = React.useState(false);
  const copy = () => {
    try { void navigator.clipboard?.writeText(code.trim()); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* no clipboard */ }
  };
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card/60">
      <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-1.5">
        <span className="text-xs font-medium text-muted-foreground">{tr(label)}</span>
        <Button variant="ghost" size="xs" className="gap-1.5 max-md:min-h-11 [@media(pointer:coarse)]:min-h-11" onClick={copy} aria-label={tr(l(`Copy: ${label.en}`, `نسخ: ${label.ar}`))}>
          {copied ? <Check className="h-3.5 w-3.5" aria-hidden /> : <Copy className="h-3.5 w-3.5" aria-hidden />}
          {copied ? tr(l("Copied", "نُسخ")) : tr(l("Copy", "نسخ"))}
        </Button>
      </div>
      <pre dir="ltr" className="overflow-x-auto bg-muted/50 p-4 text-start font-mono text-xs leading-relaxed text-foreground"><code>{code.trim()}</code></pre>
    </div>
  );
}

export interface RecipeProps {
  /** An inner id for the block (e.g. `ref-list-recipe`). */
  id?: string;
  title?: L;
  description?: L;
  /** The import line(s): `import { FrappeViews } from "@solvfast/ui/frappe";`. */
  importLine: string;
  /** The provider set-up (ThemeProvider / FrappeProvider …). */
  provider?: string;
  /** The smallest working use. */
  minimal: string;
  /** The complete example (what the page above renders), shown on demand. */
  complete?: string;
}

export function Recipe({ id, title = l("Recipe", "الوصفة"), description, importLine, provider, minimal, complete }: RecipeProps) {
  return (
    <Section id={id} title={title} description={description ?? l("Copy these into your app: the import, the provider, then the minimal or the complete example.", "انسخ هذه إلى تطبيقك: الاستيراد ثم المزوّد ثم المثال المختصر أو الكامل.")}>
      <div className="grid gap-3 lg:grid-cols-2" data-testid="recipe">
        <CodeBlock label={l("Import", "الاستيراد")} code={importLine} />
        {provider && <CodeBlock label={l("Provider", "المزوّد")} code={provider} />}
      </div>
      <CodeBlock label={l("Minimal example", "مثال مختصر")} code={minimal} />
      {complete && (
        <Example title={l("Complete example", "المثال الكامل")} code={complete} className="p-4 text-sm text-muted-foreground">
          <CompleteHint />
        </Example>
      )}
    </Section>
  );
}

function CompleteHint() {
  const tr = useTr();
  return <p>{tr(l("The full code of the page above — \"Show code\" opens it.", "الشيفرة الكاملة للصفحة أعلاه — «عرض الشيفرة» يفتحها."))}</p>;
}
