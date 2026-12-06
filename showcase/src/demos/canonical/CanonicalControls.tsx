/**
 * The control bar of the three canonical pages (List View, Form View, Record Page) and the dashboard: the simulated
 * profile, the data state, the viewport, language and theme, plus a slot for page-specific feature toggles.
 * Sticky below the Showcase header from 1024 px; on phones and tablets it stays in the flow (it wraps to several rows
 * there). Its targets are 44 px high on phones and on any coarse pointer.
 *
 * Every control drives a real input, never page JSX:
 *  - profile → the 8 Playground profiles (`PROFILES` / `PROFILE_ORDER`), stored with `readProfile` / `storeProfile`
 *    (the same storage as `#ref-permissions` and `#perm-<profile>`); the page applies `PROFILES[id].permissions` to its
 *    simulated site's session and DocPerms, and wraps the demo in `PermissionScope`;
 *  - data state → `siteForDataState` / `dataStateOptions` (transport latency, failing handlers, emptied tables);
 *  - language / theme → the Showcase's ThemeProvider (`useLocale().setLanguage`, `useTheme().setTheme`), as the header;
 *  - viewport → links to the viewport switcher (`#vp768-<id>`, `#vp390-<id>`); hidden inside the switcher's own frame.
 */
import * as React from "react";
import { Monitor, Smartphone, Tablet } from "lucide-react";
import { Button, ToggleGroup, ToggleGroupItem, cn, useLocale, useTheme } from "@ui";
import { PROFILE_ORDER, PROFILES, readProfile, storeProfile, type PlaygroundProfile, type ProfileId } from "../../../../playground/src/demo/permission-profiles";
import { l, useTr, type L } from "../../i18n";
import { ProfileSwitch } from "./ProfileSwitch";
import { DATA_STATES, DATA_STATE_LABEL, type DataState } from "./dataState";

/** The stored simulated profile, kept in step with `#perm-<profile>` addresses; `choose` stores it. */
export function useCanonicalProfile(): [ProfileId, (id: ProfileId) => void, PlaygroundProfile] {
  const [id, setId] = React.useState<ProfileId>(readProfile);
  React.useEffect(() => {
    const on = () => setId(readProfile());
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  const choose = React.useCallback((v: ProfileId) => { storeProfile(v); setId(v); }, []);
  return [id, choose, PROFILES[id]];
}

/** A labelled single-choice group on the DS ToggleGroup (radio semantics, arrow keys); 44 px targets on phones. */
function Choice<V extends string>({ legend, value, onChange, options, testId }: {
  legend: L; value: V; onChange: (v: V) => void; options: { value: V; label: L; icon?: React.ReactNode }[]; testId?: string;
}) {
  const tr = useTr();
  return (
    <div className="flex min-w-0 flex-wrap items-center gap-2" data-testid={testId}>
      <span className="text-xs font-medium text-muted-foreground">{tr(legend)}</span>
      <ToggleGroup type="single" value={value} onValueChange={(v) => { if (v) onChange(v as V); }} aria-label={tr(legend)} className="flex-wrap justify-start">
        {options.map((o) => (
          <ToggleGroupItem key={o.value} value={o.value} size="sm" className="gap-1.5 px-2.5 max-md:min-h-11 max-md:px-3 [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11">{o.icon}{tr(o.label)}</ToggleGroupItem>
        ))}
      </ToggleGroup>
    </div>
  );
}

export interface CanonicalControlsProps {
  /** The page's route id (`ref-list`, `ref-form`, `ref-record`, `dashboard` …): the viewport links point at it. */
  pageId: string;
  /** The simulated profile (controlled; see `useCanonicalProfile`). Omit both to hide the profile switch. */
  profile?: ProfileId;
  onProfileChange?: (id: ProfileId) => void;
  /** The data state (controlled). Omit both to hide the selector. */
  dataState?: DataState;
  onDataStateChange?: (s: DataState) => void;
  /** The states offered (default all four). */
  dataStates?: DataState[];
  /** Show the viewport links (default true; always hidden inside the viewport switcher's frame). */
  viewports?: boolean;
  /** Show the language and theme choices (default true). */
  appearance?: boolean;
  /** Page-specific feature toggles, rendered at the end of the bar. */
  children?: React.ReactNode;
  /** Stick below the Showcase header from 1024 px (default false: the canonical components have their own sticky
   *  toolbars, tab bars and rails at the same offset, which a sticky bar would cover while scrolling). */
  sticky?: boolean;
  className?: string;
}

/** The page control bar. Render it once, at the top of the page body (inside `#<id>-content`). */
export function CanonicalControls({ pageId, profile, onProfileChange, dataState, onDataStateChange, dataStates = DATA_STATES, viewports = true, appearance = true, children, sticky = false, className }: CanonicalControlsProps) {
  const tr = useTr();
  const { language, setLanguage } = useLocale();
  const { theme, setTheme } = useTheme();
  const framed = typeof window !== "undefined" && window.self !== window.top;
  const showProfile = profile !== undefined && onProfileChange !== undefined;
  const showState = dataState !== undefined && onDataStateChange !== undefined;
  const vp: { href: string; label: L; Icon: typeof Monitor; current?: boolean }[] = [
    { href: `#${pageId}`, label: l("Desktop", "سطح المكتب"), Icon: Monitor, current: true },
    { href: `#vp768-${pageId}`, label: l("Tablet", "جهاز لوحي"), Icon: Tablet },
    { href: `#vp390-${pageId}`, label: l("Phone", "هاتف"), Icon: Smartphone },
  ];
  return (
    <div role="region" aria-label={tr(l("Page controls", "عناصر التحكم في الصفحة"))} data-canonical-controls={pageId}
      className={cn("z-20 space-y-3 rounded-2xl border border-border bg-background/85 p-3 shadow-sm backdrop-blur-md", sticky && "lg:sticky lg:top-24", className)}>
      {showProfile && (
        <div className="flex min-w-0 flex-wrap items-center gap-2 max-md:[&_[role=radio]]:min-h-11 [@media(pointer:coarse)]:[&_[role=radio]]:min-h-11" data-testid="canonical-profile">
          <span className="text-xs font-medium text-muted-foreground">{tr(l("Simulated profile", "الملف المحاكى"))}</span>
          <ProfileSwitch value={profile} onChange={onProfileChange} />
        </div>
      )}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        {showState && (
          <Choice testId="canonical-data-state" legend={l("Data", "البيانات")} value={dataState} onChange={onDataStateChange}
            options={dataStates.map((s) => ({ value: s, label: DATA_STATE_LABEL[s] }))} />
        )}
        {viewports && !framed && (
          <div role="group" aria-label={tr(l("Viewport", "حجم الشاشة"))} className="flex flex-wrap items-center gap-2" data-testid="canonical-viewports">
            <span className="text-xs font-medium text-muted-foreground">{tr(l("Viewport", "حجم الشاشة"))}</span>
            {vp.map(({ href, label, Icon, current }) => (
              <Button key={href} asChild size="sm" variant={current ? "secondary" : "outline"} className="gap-1.5 max-md:min-h-11 [@media(pointer:coarse)]:min-h-11">
                <a href={href} aria-current={current ? "page" : undefined}><Icon className="size-4" aria-hidden />{tr(label)}</a>
              </Button>
            ))}
          </div>
        )}
        {appearance && (
          <>
            <Choice testId="canonical-language" legend={l("Language", "اللغة")} value={language} onChange={(v) => setLanguage(v)}
              options={[{ value: "en", label: l("English", "English") }, { value: "ar", label: l("العربية", "العربية") }]} />
            <Choice testId="canonical-theme" legend={l("Theme", "السمة")} value={theme === "dark" ? "dark" : "light"} onChange={(v) => setTheme(v)}
              options={[{ value: "light", label: l("Light", "فاتح") }, { value: "dark", label: l("Dark", "داكن") }]} />
          </>
        )}
        {children && <div className="flex min-w-0 flex-wrap items-center gap-3" data-testid="canonical-page-controls">{children}</div>}
      </div>
    </div>
  );
}

/** The profile ids in the Playground's order (re-exported for page code that lists them). */
export { PROFILE_ORDER, PROFILES };
export type { ProfileId, PlaygroundProfile };
