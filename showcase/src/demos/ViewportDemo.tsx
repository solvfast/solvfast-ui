/**
 * The viewport switcher (`#/viewport/<section>?w=390`): the same Showcase page in an iframe at a phone, tablet or desktop
 * width, so a developer can inspect every example at 360 / 375 / 390 / 414 / 430 / 768 px and desktop. The frame is this
 * very build (relative URL, same storage): it follows the theme and language set here (it reloads when they change).
 * Inside a frame the switcher button is hidden. "Open in a window" is the fallback where a host forbids self-framing.
 */
import * as React from "react";
import { ArrowLeft, ExternalLink, Languages, Monitor, Smartphone, Tablet } from "lucide-react";
import { Button, ToggleGroup, ToggleGroupItem, useLocale, useTheme } from "@ui";
import { PAGES } from "../routes";
import { useTr } from "../i18n";
import { readProfile } from "../../../playground/src/demo/permission-profiles";
import { PAGE_ALIASES, RECORD_BINDING_ALIASES, RECORD_BINDING_STORAGE_KEY } from "../doc/anchor-map";
import { applyPreset, compatOf } from "../doc/compat";

export const VIEWPORT_WIDTHS = [360, 375, 390, 414, 430, 768, 1280] as const;
const HEIGHT: Record<number, number> = { 360: 780, 375: 812, 390: 844, 414: 896, 430: 932, 768: 1024, 1280: 900 };

/** `#/viewport/<section>?w=390` or the plain-hash form `#vp390-<section>` (hosts that pass only `#name`). */
const parse = () => {
  const plain = /^#vp(\d{3,4})-(.+)$/.exec(decodeURIComponent(location.hash));
  const raw = plain ? `${plain[2]}?w=${plain[1]}` : decodeURIComponent(location.hash.replace(/^#\/?viewport\/?/, ""));
  const [typed = "", query = ""] = raw.split("?");
  // record.5: a merged page's former address (doc/compat.json) opens its page now, preset, and the frame keeps the
  // former address (the frame's own App resolves it to the anchor and the configuration)
  const moved = compatOf(typed);
  if (moved) applyPreset(moved);
  const section = moved ? moved.page : Object.prototype.hasOwnProperty.call(PAGE_ALIASES, typed) ? PAGE_ALIASES[typed] : typed;
  if (Object.prototype.hasOwnProperty.call(RECORD_BINDING_ALIASES, typed)) {
    try { localStorage.setItem(RECORD_BINDING_STORAGE_KEY, RECORD_BINDING_ALIASES[typed]); } catch { /* storage blocked */ }
  }
  const w = Number(new URLSearchParams(query).get("w"));
  const known = PAGES.some((p) => p.id === section);
  return { section: known ? section : "ref-list", frame: moved && known ? typed : undefined, width: (VIEWPORT_WIDTHS as readonly number[]).includes(w) ? w : 390 };
};

export default function ViewportDemo() {
  const tr = useTr();
  const { theme, toggleTheme } = useTheme();
  const { language, toggleLanguage } = useLocale();
  const [{ section, frame, width }, setState] = React.useState(parse);
  React.useEffect(() => { const on = () => setState(parse()); window.addEventListener("hashchange", on); return () => window.removeEventListener("hashchange", on); }, []);
  const go = (s: string, w: number) => { history.replaceState(null, "", `#vp${w}-${s}`); setState({ section: s, frame: undefined, width: w }); };
  // the Permissions Playground carries the chosen profile into the frame (works without storage)
  const src = `${location.pathname}${location.search}#${section === "ref-permissions" ? `perm-${readProfile()}` : frame ?? section}`;
  const h = HEIGHT[width] ?? 900;
  return (
    <div className="sf-app min-h-screen bg-background text-foreground" data-testid="viewport-demo">
      <div className="sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b border-border bg-background/90 px-4 py-2 backdrop-blur">
        <a href={`#${section}`} className="inline-flex items-center gap-1.5 text-sm font-medium text-primary hover:underline">
          <ArrowLeft className="size-4 rtl:rotate-180" aria-hidden />{tr({ en: "Back to the Showcase", ar: "العودة إلى العرض" })}
        </a>
        <label className="ms-2 flex items-center gap-1.5 text-xs text-muted-foreground">
          {tr({ en: "Section", ar: "القسم" })}
          <select value={section} onChange={(e) => go(e.target.value, width)} className="h-8 max-w-[14rem] rounded-md border border-border bg-background px-2 text-xs text-foreground" data-testid="viewport-section">
            {PAGES.map((p) => <option key={p.id} value={p.id}>{tr(p.title)}</option>)}
          </select>
        </label>
        <ToggleGroup type="single" value={String(width)} onValueChange={(v) => { if (v) go(section, Number(v)); }}
          aria-label={tr({ en: "Viewport width", ar: "عرض الشاشة" })} className="flex flex-wrap justify-start gap-1">
          {VIEWPORT_WIDTHS.map((w) => {
            const Icon = w < 768 ? Smartphone : w < 1024 ? Tablet : Monitor;
            return (
              <ToggleGroupItem key={w} value={String(w)}
                className="h-8 min-w-0 gap-1 rounded-md border border-border px-2 font-mono text-xs font-normal text-muted-foreground hover:bg-accent data-[state=on]:border-primary data-[state=on]:bg-primary data-[state=on]:text-primary-foreground [&_svg]:size-3.5">
                <Icon className="size-3.5" aria-hidden />{w === 1280 ? tr({ en: "Desktop", ar: "سطح المكتب" }) : w}
              </ToggleGroupItem>
            );
          })}
        </ToggleGroup>
        <div className="ms-auto flex items-center gap-1.5">
          <Button size="sm" variant="outline" onClick={toggleLanguage} aria-label={tr({ en: "Switch language", ar: "تبديل اللغة" })}><Languages className="size-4" />{language === "ar" ? "EN" : "ع"}</Button>
          <Button size="sm" variant="outline" onClick={toggleTheme}>{theme === "dark" ? tr({ en: "Light", ar: "فاتح" }) : tr({ en: "Dark", ar: "داكن" })}</Button>
          <Button size="sm" variant="outline" className="gap-1.5" onClick={() => window.open(src, "sfui-viewport", `width=${width},height=${h}`)}>
            <ExternalLink className="size-4" aria-hidden />{tr({ en: "Open in a window", ar: "فتح في نافذة" })}
          </Button>
        </div>
      </div>
      <div className="overflow-x-auto px-4 py-6">
        <div className="mx-auto w-fit">
          <p className="mb-2 text-center font-mono text-[11px] text-muted-foreground" dir="ltr">{width} × {h} · #{section}</p>
          <iframe key={`${section}-${width}-${theme}-${language}`} title={tr({ en: `Showcase at ${width} px`, ar: `العرض بعرض ${width} بكسل` })} src={src}
            data-testid="viewport-frame" style={{ width, height: h }} className="block rounded-[28px] border-[10px] border-foreground/80 bg-background shadow-xl" />
        </div>
      </div>
    </div>
  );
}
