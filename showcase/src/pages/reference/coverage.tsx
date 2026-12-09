/** Build an app → Coverage map: the 89 parity items → DS component, import path, Showcase section, docs (coverage.json). */
import * as React from "react";
import { Badge, Input } from "@ui";
import data from "./coverage.json";
import { Section } from "../../doc/Doc";
import { l, useTr, type L } from "../../i18n";
import { Picker } from "../frappe/shared";
import { PAGES } from "../../routes";
import { COMPAT } from "../../doc/compat";

interface Row { id: string; item: string; kind: string; ds: string[]; demo: string[]; docs: string[]; app?: string; sayr?: string; gap?: string }
const ROWS = (data as { rows: Row[] }).rows;
const KIND: Record<string, { label: L; variant: "success" | "warning" | "info" | "outline" | "destructive" }> = {
  ds: { label: l("DS", "نظام التصميم"), variant: "success" },
  "ds-partial": { label: l("DS (partial)", "نظام التصميم (جزئي)"), variant: "warning" },
  "app-only": { label: l("App-only", "في التطبيق فقط"), variant: "info" },
  "sayr-business": { label: l("Sayr business", "منطق أعمال صاير"), variant: "outline" },
  "not-built": { label: l("Not built", "غير منفّذ"), variant: "destructive" },
};
const entryOf = (file: string) =>
  file.startsWith("src/frappe/") ? "@solvfast/ui/frappe" : file.startsWith("src/sayr/") ? "@solvfast/ui/sayr" : file.startsWith("src/toast/") ? "@solvfast/ui/toast"
    : file.startsWith("src/fields/code/") ? "@solvfast/ui/fields/code" : file.startsWith("src/fields/map/") ? "@solvfast/ui/fields/map" : "@solvfast/ui";

export function RefCoveragePage() {
  const tr = useTr();
  // record.5: a former page merged into another (doc/compat.json) still links — its address opens the configuration it showed
  const ids = React.useMemo(() => new Set([...PAGES.map((p) => p.id), ...Object.keys(COMPAT)]), []);
  const [kind, setKind] = React.useState<"all" | "ds" | "sayr-business" | "gap">("all");
  const [q, setQ] = React.useState("");
  const rows = ROWS.filter((r) => (kind === "all" || (kind === "ds" ? r.kind.startsWith("ds") : kind === "gap" ? !!r.gap : r.kind === kind))
    && (!q || `${r.id} ${r.item} ${r.ds.join(" ")}`.toLowerCase().includes(q.toLowerCase())));
  const count = (f: (r: Row) => boolean) => ROWS.filter(f).length;
  return (
    <div className="space-y-8">
      <Section title={l("Where each requirement lives", "أين يقع كل متطلب")} description={l(
        "The 89 Sayr UI parity items: the DS component and file, the import path, the Showcase section that demonstrates it (click to open), the docs with a usage example, and what stays in the apps. Sayr business engines are not DS components and are not counted as missing.",
        "بنود التكافؤ الـ89: مكوّن نظام التصميم وملفه، ومسار الاستيراد، وقسم العرض الذي يوضّحه، والتوثيق، وما يبقى في التطبيقات. محرّكات أعمال صاير ليست مكوّنات في نظام التصميم ولا تُعدّ ناقصة.")}>
        <div className="flex flex-wrap gap-2 text-xs">
          <Badge variant="success">{tr(l("DS", "نظام التصميم"))}: {count((r) => r.kind.startsWith("ds"))}</Badge>
          <Badge variant="info">{tr(l("Demonstrated", "معروض"))}: {count((r) => r.kind.startsWith("ds") && r.demo.some((d) => ids.has(d)))}</Badge>
          <Badge variant="outline">{tr(l("Sayr business", "أعمال صاير"))}: {count((r) => r.kind === "sayr-business")}</Badge>
          <Badge variant="info">{tr(l("App-only", "تطبيق فقط"))}: {count((r) => r.kind === "app-only")}</Badge>
          <Badge variant="destructive">{tr(l("Not built", "غير منفّذ"))}: {count((r) => r.kind === "not-built")}</Badge>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Picker legend={l("Show", "عرض")} value={kind} onChange={setKind} options={[
            { value: "all", label: l("All", "الكل") }, { value: "ds", label: l("DS", "نظام التصميم") },
            { value: "sayr-business", label: l("Sayr business", "أعمال صاير") }, { value: "gap", label: l("DS gaps", "فجوات") },
          ]} />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr(l("Filter by ID, item or component…", "تصفية بالمعرّف أو البند أو المكوّن…"))} aria-label={tr(l("Filter the coverage map", "تصفية خريطة التغطية"))} className="h-9 max-w-xs" />
        </div>
        <ul className="divide-y divide-border rounded-2xl border border-border" data-testid="coverage-rows">
          {rows.map((r) => (
            <li key={r.id} className="grid gap-2 p-3 text-sm md:grid-cols-[5rem_1fr_1fr]">
              <div className="flex items-start gap-2 md:flex-col">
                <span className="font-mono text-xs font-semibold text-foreground" dir="ltr">{r.id}</span>
                <Badge variant={KIND[r.kind].variant} className="w-fit">{tr(KIND[r.kind].label)}</Badge>
              </div>
              <div className="min-w-0 space-y-1">
                <p className="font-medium text-foreground" dir="ltr">{r.item}</p>
                {r.ds.length > 0 && (
                  <p className="break-words font-mono text-[11px] text-muted-foreground" dir="ltr">
                    {r.ds.map((s) => { const [sym, file] = s.split("@"); return `${sym} — ${entryOf(file)} (${file})`; }).join(" · ")}
                  </p>
                )}
                {(r.app || r.sayr) && <p className="text-xs text-muted-foreground" dir="ltr">{r.app ?? r.sayr}</p>}
                {r.gap && <p className="text-xs text-warning" dir="ltr">Gap: {r.gap}</p>}
              </div>
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap gap-1.5">
                  {r.demo.filter((d) => ids.has(d)).map((d) => <a key={d} href={`#${d}`} className="rounded-md border border-border px-1.5 py-0.5 font-mono text-[11px] text-primary hover:bg-accent" dir="ltr">#{d}</a>)}
                  {!r.demo.some((d) => ids.has(d)) && <span className="text-xs text-muted-foreground">{tr(l("No Showcase section", "لا يوجد قسم عرض"))}</span>}
                </div>
                {r.docs.length > 0 && <p className="break-words font-mono text-[11px] text-muted-foreground" dir="ltr">{r.docs.join(" · ")}</p>}
              </div>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}
