// @vitest-environment node
/**
 * 0.12.0-record.5 (visual) — dedup rows 21 phase 1 / 22: the field designers' shared parts (src/record/designer-parts)
 * render exactly as the four former copies. Frozen copies of the old FieldInspector Section / Toggle / Field,
 * FormFieldInspector PropSection / ToggleRow / Field, FieldDesigner Panel and FormBuilder PanelShell are drawn beside
 * the shared parts under the package CSS in Chromium, at 1440 and 390 px, light and dark, LTR (en) and RTL (ar): every
 * element's box and computed style must be equal. (The markup differs only in attributes: aria-controls / id, aria-hidden
 * on the icons, the panel's region role and its title as h3.)
 */
import { describe, expect, it } from "vitest";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ChevronDown, Settings2, X, type LucideIcon } from "lucide-react";
import { Label } from "../src/primitives/label";
import { Switch } from "../src/primitives/switch";
import { Input } from "../src/primitives/input";
import { cn } from "../src/lib/cn";
import { DesignerField, DesignerPanel, DesignerSection, DesignerToggle } from "../src/record/designer-parts";
import { buildPackageCss, hasChrome, inChromium } from "./helpers/browser-css";

// ---- frozen former copies ------------------------------------------------------------------------------------------
function OldSection({ title, icon: Icon, open: initial, missing, children }: { title: string; icon: LucideIcon; open?: boolean; missing?: boolean; children: React.ReactNode }) {
  const [open] = React.useState(!!initial || !!missing);
  return (
    <div className="border-t border-border/50 pt-2 first:border-t-0 first:pt-0">
      <button type="button" aria-expanded={open} className="flex w-full items-center gap-2 py-1 text-start">
        <Icon className="h-3.5 w-3.5 text-primary" />
        <span className="flex-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{title}{missing && <span className="ms-0.5 text-destructive">*</span>}</span>
        <ChevronDown className={cn("h-3.5 w-3.5 text-muted-foreground transition-transform", open && "rotate-180")} />
      </button>
      {open && <div className="space-y-3 pb-1 pt-2.5">{children}</div>}
    </div>
  );
}
const OldToggle = ({ id, label }: { id: string; label: string }) => (
  <div className="flex items-center justify-between gap-2"><Label htmlFor={id} className="text-xs font-normal">{label}</Label><Switch id={id} checked onCheckedChange={() => {}} /></div>
);
const OldField = ({ id, label, children, hint }: { id?: string; label: string; children: React.ReactNode; hint?: string }) => (
  <div className="space-y-1.5"><Label htmlFor={id} className="text-[11px] text-muted-foreground">{label}</Label>{children}{hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}</div>
);
function OldPropSection({ title, icon: Icon, defaultOpen, children }: { title: string; icon: LucideIcon; defaultOpen?: boolean; children: React.ReactNode }) {
  const [open] = React.useState(!!defaultOpen);
  const id = React.useId();
  return (
    <div className="border-t border-border/40 pt-2 first:border-t-0 first:pt-0" data-fb-prop-section={title}>
      <button type="button" aria-expanded={open} aria-controls={id} className="flex items-center gap-2 w-full text-start py-1">
        <Icon className="h-3.5 w-3.5 text-primary" aria-hidden />
        <span className="text-[11px] uppercase tracking-wide font-semibold text-muted-foreground flex-1">{title}</span>
        <ChevronDown className={cn("h-3.5 w-3.5 text-muted-foreground transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      {open ? <div id={id} className="pt-2.5 pb-1 space-y-3">{children}</div> : null}
    </div>
  );
}
const OldToggleRow = ({ label }: { label: string }) => {
  const id = React.useId();
  return <div className="flex items-center justify-between gap-2"><Label htmlFor={id} className="text-xs text-foreground font-normal">{label}</Label><Switch id={id} checked onCheckedChange={() => {}} /></div>;
};
const OldFbField = ({ label, children }: { label: React.ReactNode; children: React.ReactNode }) => (
  <div className="space-y-1.5"><Label className="text-[11px] text-muted-foreground">{label}</Label>{children}</div>
);
const OldPanel = ({ title, closeLabel, children }: { title: React.ReactNode; closeLabel: string; children: React.ReactNode }) => (
  <div>
    <div className="flex items-center gap-2 border-b border-border px-4 py-3"><div className="min-w-0 flex-1 text-sm font-semibold">{title}</div>
      <button type="button" className="text-muted-foreground hover:text-foreground" aria-label={closeLabel}><X className="h-4 w-4" /></button></div>
    <div className="max-h-[calc(100dvh-10rem)] overflow-y-auto p-4">{children}</div>
  </div>
);
const OldPanelShell = ({ title, closeLabel, children }: { title: React.ReactNode; closeLabel: string; children: React.ReactNode }) => (
  <div role="region" aria-label={typeof title === "string" ? title : undefined}>
    <div className="flex items-center gap-2 px-4 py-3 border-b border-border"><h3 className="text-sm font-semibold flex-1 min-w-0">{title}</h3>
      <button type="button" className="text-muted-foreground hover:text-foreground" aria-label={closeLabel}><X className="h-4 w-4" aria-hidden /></button></div>
    <div className="p-4 max-h-[calc(100dvh-10rem)] overflow-y-auto">{children}</div>
  </div>
);

const T = { en: { s: "Basics", l: "Label", h: "Shown under the field", r: "Required", p: "Field" }, ar: { s: "الأساسيات", l: "التسمية", h: "يظهر تحت الحقل", r: "إلزامي", p: "حقل" } };
const side = (lang: "en" | "ar", which: "old" | "new") => {
  const w = T[lang];
  const close = () => {};
  return which === "old" ? (
    <div data-side="old" className="w-80 space-y-4">
      <OldPanel title={w.p} closeLabel="x">
        <OldSection title={w.s} icon={Settings2} open><OldField id="o1" label={w.l} hint={w.h}><Input id="o1" defaultValue="Subject" /></OldField><OldToggle id="o2" label={w.r} /></OldSection>
        <OldSection title={w.s} icon={Settings2} missing><span>x</span></OldSection>
      </OldPanel>
      <OldPanelShell title={w.p} closeLabel="x">
        <OldPropSection title={w.s} icon={Settings2} defaultOpen><OldFbField label={w.l}><Input defaultValue="Subject" /></OldFbField><OldToggleRow label={w.r} /></OldPropSection>
        <OldPropSection title={w.s} icon={Settings2}><span>x</span></OldPropSection>
      </OldPanelShell>
    </div>
  ) : (
    <div data-side="new" className="w-80 space-y-4">
      <DesignerPanel title={w.p} closeLabel="x" onClose={close}>
        <DesignerSection className="border-border/50" title={w.s} icon={Settings2} open><DesignerField id="n1" label={w.l} hint={w.h}><Input id="n1" defaultValue="Subject" /></DesignerField><DesignerToggle id="n2" label={w.r} checked onChange={() => {}} /></DesignerSection>
        <DesignerSection className="border-border/50" title={w.s} icon={Settings2} missing><span>x</span></DesignerSection>
      </DesignerPanel>
      <DesignerPanel title={w.p} closeLabel="x" onClose={close}>
        <DesignerSection dataAttr="data-fb-prop-section" title={w.s} icon={Settings2} open><DesignerField label={w.l}><Input defaultValue="Subject" /></DesignerField><DesignerToggle label={w.r} checked onChange={() => {}} /></DesignerSection>
        <DesignerSection dataAttr="data-fb-prop-section" title={w.s} icon={Settings2}><span>x</span></DesignerSection>
      </DesignerPanel>
    </div>
  );
};
const FRAMES = [["light", "en", "ltr"], ["dark", "en", "ltr"], ["light", "ar", "rtl"], ["dark", "ar", "rtl"]] as const;
const html = FRAMES.map(([theme, lang, dir]) => renderToStaticMarkup(
  <div className={theme === "dark" ? "sf-theme dark" : "sf-theme"} dir={dir} lang={lang} data-frame={`${theme}-${lang}`}>
    <div className="flex gap-8 p-4 text-foreground bg-background">{side(lang, "old")}{side(lang, "new")}</div>
  </div>,
)).join("");

function probe() {
  const PROPS = ["color", "background-color", "border-top-color", "border-top-width", "border-bottom-color", "border-bottom-width", "font-size", "font-weight", "line-height", "letter-spacing", "text-transform",
    "margin-top", "margin-bottom", "margin-inline-start", "padding-top", "padding-bottom", "padding-inline-start", "padding-inline-end", "display", "gap", "justify-content", "align-items", "transform", "opacity"];
  const out: Record<string, { diffs: string[]; count: number }> = {};
  for (const f of Array.from(document.querySelectorAll<HTMLElement>("[data-frame]"))) {
    const o = Array.from(f.querySelectorAll<HTMLElement>('[data-side="old"] *')), n = Array.from(f.querySelectorAll<HTMLElement>('[data-side="new"] *'));
    const diffs: string[] = [];
    if (o.length !== n.length) diffs.push(`count ${o.length} vs ${n.length}`);
    const ob = f.querySelector<HTMLElement>('[data-side="old"]')!.getBoundingClientRect(), nb = f.querySelector<HTMLElement>('[data-side="new"]')!.getBoundingClientRect();
    o.forEach((a, i) => {
      const b = n[i]; if (!b) return;
      const ca = getComputedStyle(a), cb = getComputedStyle(b);
      for (const p of PROPS) if (ca.getPropertyValue(p) !== cb.getPropertyValue(p)) diffs.push(`${i} ${a.tagName}/${b.tagName} ${p}: ${ca.getPropertyValue(p)} vs ${cb.getPropertyValue(p)}`);
      const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
      const box = (r: DOMRect, base: DOMRect) => [r.left - base.left, r.top - base.top, r.width, r.height].map((x) => Math.round(x * 10) / 10).join(",");
      if (box(ra, ob) !== box(rb, nb)) diffs.push(`${i} ${a.tagName} box ${box(ra, ob)} vs ${box(rb, nb)}`);
    });
    out[f.dataset.frame!] = { diffs, count: o.length };
  }
  return out;
}

describe.skipIf(!hasChrome)("R5.vis.designer — the designers' shared parts render as the former copies (Chromium)", () => {
  it("R5.vis.designer.1 same boxes and computed styles at 1440 / 390, light / dark, en / ar", async () => {
    const css = await buildPackageCss(html);
    const res = await inChromium(html, css, [{ width: 1440, touch: false }, { width: 390, height: 844, touch: true }], probe);
    for (const vp of res) for (const [frame, r] of Object.entries(vp)) {
      expect(r.count, frame).toBeGreaterThan(20);
      expect(r.diffs, frame).toEqual([]);
    }
  }, 60_000);
});
