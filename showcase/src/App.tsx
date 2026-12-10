/** One long page, as on the Design System site: the overview as the hero, then every other section collapsed under its
 *  heading; the sidebar follows the section in view (scroll-spy). `#<section>` opens and scrolls to a section (`#/<section>`,
 *  the earlier per-page form, still works); `#/demo/app-shell` is the app-shell demo, full screen; `#/viewport/<section>?w=390`
 *  shows a section in a frame at a phone / tablet / desktop width. */
import * as React from "react";
import { Skeleton } from "@ui";
import { PAGES } from "./routes";
import { Layout } from "./layout/Layout";
import { DocSection } from "./doc/Doc";
import { PROFILE_ORDER, storeProfile, type ProfileId } from "../../playground/src/demo/permission-profiles";
import { PAGE_ALIASES, RECORD_BINDING_ALIASES, RECORD_BINDING_STORAGE_KEY } from "./doc/anchor-map";
import { COMPAT, applyPreset, compatOf } from "./doc/compat";

const AppShellDemo = React.lazy(() => import("./demos/AppShellDemo"));
const PermAppDemo = React.lazy(() => import("./demos/PermAppDemo"));
const ViewportDemo = React.lazy(() => import("./demos/ViewportDemo"));

/** The assistant's own page as the AppShell demo's AssistantLauncher frames it (`#/demo/assistant-panel`): it closes the
 *  panel with the launcher's message protocol. */
function AssistantPanelDemo() {
  const ar = document.documentElement.lang === "ar" || localStorage.getItem("sfui-showcase-lang") === "ar";
  return (
    <div className="flex h-dvh flex-col gap-3 p-4 text-sm" dir={ar ? "rtl" : "ltr"} data-assistant-demo="">
      <p className="font-medium">{ar ? "صفحة المساعد (تجريبية)" : "The assistant's page (demo)"}</p>
      <p className="text-muted-foreground">{ar ? "يعرض AssistantLauncher صفحة المساعد في إطار؛ تغلقه الصفحة برسالة." : "AssistantLauncher shows the assistant's own page in a frame; the page closes it with a message."}</p>
      <button type="button" className="self-start rounded-md border border-border px-3 py-1.5" onClick={() => window.parent.postMessage({ source: "sf-assistant", action: "close" }, location.origin)}>
        {ar ? "إغلاق" : "Close"}
      </button>
    </div>
  );
}
const HERO = "overview";
const IDS = new Set(PAGES.map((p) => p.id));
const VP_WIDTHS = ["360", "375", "390", "414", "430", "768", "1280"];
const PERM_PROFILES = new Set<string>(PROFILE_ORDER);

/**
 * Plain-hash aliases (a host that passes only `#name` — no `#/…` routes, no `?` parameters):
 *  - `#vp390-<page>` → the viewport switcher at 390 px on <page> (= `#/viewport/<page>?w=390`; widths 360 … 768, 1280);
 *  - `#perm-<profile>` → the Permissions Playground (`#ref-permissions`) with that simulated profile selected;
 *  - `#demo-app-shell`, `#demo-app-shell-breadcrumbs`, `#demo-perm-app` → the full-screen demos;
 *  - `#list-view-canonical`, `#form-view`, `#record-page`, `#build-app-shell` → the canonical pages (doc/anchor-map.ts);
 *  - `#record-page-generic` / `-frappe` / `-sayr` → the Record Page in that binding; `#desk-style-form` → `#desk-form`;
 *  - record.5: a former address of a merged page or section (doc/compat.json, e.g. `#p36b-bulk`, `#ref-sayr`,
 *    `#list-states`) → its page now, with its configuration preselected (stored, then PRESET_EVENT) and its anchor;
 *  - `#<inner-section-id>` (e.g. `#ref-feedback-traceback`) → opens the page whose id is its longest prefix and scrolls
 *    to the inner section once it has rendered.
 * The `#/…` forms keep working.
 */
export function aliasOf(raw: string): string {
  const vp = /^vp(\d{3,4})-(.+)$/.exec(raw);
  if (vp && VP_WIDTHS.includes(vp[1])) return `viewport/${vp[2]}?w=${vp[1]}`;
  const perm = /^perm-([a-z-]+)$/.exec(raw);
  if (perm && PERM_PROFILES.has(perm[1])) { storeProfile(perm[1] as ProfileId); return "ref-permissions"; }
  if (raw === "demo-app-shell") return "demo/app-shell";
  if (raw === "demo-app-shell-breadcrumbs") return "demo/app-shell/breadcrumbs";
  if (raw === "demo-app-shell-page-header") return "demo/app-shell/page-header";
  if (raw === "demo-perm-app") return "demo/perm-app";
  // the playground's frame carries its profile in the address (works without storage)
  const app = /^demo-perm-app-([a-z-]+)$/.exec(raw);
  if (app && PERM_PROFILES.has(app[1])) { storeProfile(app[1] as ProfileId); return "demo/perm-app"; }
  if (raw === "demo-assistant-panel") return "demo/assistant-panel";
  // 0.12.0 (P2): #record-page-generic / -frappe / -sayr open the Record Page in that binding (stored first)
  if (Object.prototype.hasOwnProperty.call(RECORD_BINDING_ALIASES, raw)) {
    try { localStorage.setItem(RECORD_BINDING_STORAGE_KEY, RECORD_BINDING_ALIASES[raw]); } catch { /* storage blocked */ }
  }
  // record.5: merged pages and sections (doc/compat.json) → the page that shows them now, configuration preselected
  const moved = compatOf(raw);
  if (moved) { applyPreset(moved); return moved.inner ?? moved.page; }
  // descriptive aliases of the canonical pages; checked before pageOf (whose prefix match would open e.g. #form for #form-view)
  if (Object.prototype.hasOwnProperty.call(PAGE_ALIASES, raw)) return PAGE_ALIASES[raw];
  return raw;
}
const readHash = () => aliasOf(decodeURIComponent(location.hash.replace(/^#\/?/, "")).split("?")[0]);
/** A plain inner-section id → [page id, inner id] (the longest page id that prefixes it). */
/** Inner sections whose page id is not their prefix. */
const INNER: Record<string, string> = {
  "ref-code-editor": "ref-optional-fields", "ref-geolocation-map": "ref-optional-fields",
  "form-builder": "type-config", "type-field-picker": "type-config",
};
function pageOf(id: string): [string, string | null] | null {
  if (IDS.has(id)) return [id, null];
  if (INNER[id] && IDS.has(INNER[id])) return [INNER[id], id];
  // record.5: a merged section's former id, now an anchor inside its new page (doc/compat.json)
  const moved = Object.prototype.hasOwnProperty.call(COMPAT, id) ? COMPAT[id] : undefined;
  if (moved?.inner === id && IDS.has(moved.page)) return [moved.page, id];
  let best = "";
  for (const p of IDS) if (id.startsWith(`${p}-`) && p.length > best.length) best = p;
  return best ? [best, id] : null;
}

/** record.5: where an address opens — [page id, inner anchor | null], or null (no content). The same resolution as a
 *  typed `#address` (aliases, compat redirects with their presets, inner anchors). */
export function resolveAddress(raw: string): [string, string | null] | null {
  return pageOf(aliasOf(raw));
}

/** Scroll to a section and keep it in place while the content above it loads (sections render lazily), for up to
 *  3.5 s or until the reader scrolls, types, touches or clicks. final: pointerdown stops it too — a click (open a menu,
 *  tick a row) used to be followed by a re-scroll to the anchor while the page was still loading (the Showcase smoke's
 *  dark-ar "mixed records — bulk Delete" timeout under load: the Actions menu scrolled away from under the pointer). */
const PIN_STOP = ["wheel", "touchstart", "keydown", "pointerdown"] as const;
let unpin = () => {};
export function pin(id: string) {
  unpin();
  const scroll = () => document.getElementById(id)?.scrollIntoView({ block: "start" });
  const ro = new ResizeObserver(scroll);
  const stop = () => {
    ro.disconnect(); clearTimeout(timer);
    for (const e of PIN_STOP) window.removeEventListener(e, stop);
  };
  const timer = setTimeout(stop, 3500);
  for (const e of PIN_STOP) window.addEventListener(e, stop, { passive: true });
  ro.observe(document.body);
  requestAnimationFrame(scroll);
  unpin = stop;
}

function Loading() {
  return <div className="space-y-4"><Skeleton className="h-8 w-64" /><Skeleton className="h-48 w-full" /></div>;
}

export function App() {
  const [hash, setHash] = React.useState(readHash);
  React.useEffect(() => {
    const on = () => setHash(readHash());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  if (hash.startsWith("demo/assistant-panel")) return <AssistantPanelDemo />;
  if (hash.startsWith("demo/perm-app")) return <React.Suspense fallback={null}><PermAppDemo /></React.Suspense>;
  if (hash.startsWith("demo/app-shell")) return <React.Suspense fallback={null}><AppShellDemo /></React.Suspense>;
  if (hash.startsWith("viewport") || /^vp\d/.test(location.hash.slice(1))) return <React.Suspense fallback={null}><ViewportDemo /></React.Suspense>;
  return <DocPage hash={hash} />;
}

function DocPage({ hash }: { hash: string }) {
  const first = pageOf(hash)?.[0];
  const [open, setOpen] = React.useState<Set<string>>(() => new Set(first ? [first] : []));
  const [active, setActive] = React.useState(first ?? HERO);
  const hero = PAGES.find((p) => p.id === HERO)!;
  // Link-only pages (routes.ts navHidden) render once their #id is opened, then stay (collapsing keeps them mounted).
  const [revealed, setRevealed] = React.useState<Set<string>>(() => new Set(first ? [first] : []));

  const show = React.useCallback((target: string) => {
    const hit = pageOf(target);
    if (!hit) return;
    const [id, inner] = hit;
    setOpen((s) => (s.has(id) ? s : new Set(s).add(id)));
    setRevealed((s) => (s.has(id) ? s : new Set(s).add(id)));
    setActive(id);
    // keep an inner-section or alias address as typed (a plain #name stays shareable)
    if (!inner && location.hash !== `#${id}` && !/^#perm-/.test(location.hash)) history.replaceState(null, "", `#${id}`);
    pin(inner ?? id);
  }, []);
  React.useEffect(() => { if (hash) show(hash); }, [hash, show]);

  // Scroll-spy: the section crossing a band a quarter of the way down the viewport (as on the DS site).
  React.useEffect(() => {
    const els = PAGES.map((p) => document.getElementById(p.id)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver((entries) => {
      const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (vis[0]) setActive(vis[0].target.id);
    }, { rootMargin: "-25% 0px -65% 0px", threshold: 0 });
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  const toggle = (id: string) => setOpen((s) => { const n = new Set(s); n.has(id) ? n.delete(id) : n.add(id); return n; });

  return (
    <Layout active={active} onNavigate={show}>
      <div className="space-y-8 pt-8">
        <section id={HERO} className="scroll-mt-32 lg:scroll-mt-24">
          <React.Suspense fallback={<Loading />}><hero.Component /></React.Suspense>
        </section>
        {PAGES.filter((p) => p.id !== HERO && (!(p.navHidden || p.group.navHidden) || revealed.has(p.id))).map((p) => (
          <DocSection key={p.id} id={p.id} title={p.title} description={p.description} open={open.has(p.id)} onToggle={() => toggle(p.id)}>
            <React.Suspense fallback={<Loading />}><p.Component /></React.Suspense>
          </DocSection>
        ))}
      </div>
    </Layout>
  );
}
