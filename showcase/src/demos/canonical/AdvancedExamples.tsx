/**
 * "Scenarios that need their own setup": the links at the bottom of each canonical page to the Showcase sections that
 * demonstrate a feature the canonical page cannot (another DocType, a standalone component, a server scenario …).
 * Links are plain `#<id>` addresses (sidebar ids, inner ids and aliases all work).
 */
import { ArrowRight } from "lucide-react";
import { Section } from "../../doc/Doc";
import { l, useTr, type L } from "../../i18n";

export interface AdvancedExample {
  /** The section id (or inner id / alias) the link opens: `#<id>`. */
  id: string;
  /** The link text (usually the section's sidebar title). */
  title: L;
  /** What that section shows that this page does not. */
  what: L;
}

export function AdvancedExamples({ items, id, title = l("Scenarios that need their own setup", "سيناريوهات تحتاج إعداداً خاصاً"), description }: {
  items: AdvancedExample[];
  /** An inner id for the block (e.g. `ref-list-advanced`). */
  id?: string;
  title?: L;
  description?: L;
}) {
  const tr = useTr();
  return (
    <Section id={id} title={title} description={description ?? l(
      "Each of these needs its own data, DocType or server scenario, so it has its own section. Everything else is on this page.",
      "يحتاج كلٌّ منها بياناته أو نوع مستنده أو سيناريو خادمه، فله قسم خاص. وكل ما عداها في هذه الصفحة.")}>
      <ul className="grid gap-2 md:grid-cols-2" data-testid="advanced-examples">
        {items.map((it) => (
          <li key={it.id}>
            <a href={`#${it.id}`} data-advanced-id={it.id}
              className="group flex min-h-11 items-start gap-3 rounded-xl border border-border bg-card/60 px-4 py-3 text-sm transition-colors hover:bg-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <span className="min-w-0 flex-1">
                <span className="block font-medium text-foreground">{tr(it.title)}</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">{tr(it.what)}</span>
                <span className="mt-1 block font-mono text-[11px] text-muted-foreground" dir="ltr">#{it.id}</span>
              </span>
              <ArrowRight className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5" aria-hidden />
            </a>
          </li>
        ))}
      </ul>
    </Section>
  );
}
