import * as React from "react";
import { DirectionProvider } from "@radix-ui/react-direction";
import { defaultMessages, type Language, type Messages } from "./messages";
import { pluralCategory, pluralMessage } from "../lib/plural";
import { matchesMedia, subscribeMedia } from "../lib/breakpoints";

export type Theme = "light" | "dark";
/** 0.11.0-rc.1 (GAP-15 / E-07): what the user chose — a theme, or "auto" (follow the operating system, also when it
 *  changes later). `theme` stays the resolved light / dark everywhere. */
export type ThemePreference = Theme | "auto";
export type Direction = "ltr" | "rtl";

/** localStorage keys, read in order (first hit wins) and all written on change. */
export interface StorageKeys {
  theme?: string | string[];
  language?: string | string[];
}

export interface ThemeProviderProps {
  children: React.ReactNode;
  /** Initial theme when nothing is stored. Default: the OS `prefers-color-scheme` (read once). 0.11.0-rc.1: "auto"
   *  follows the OS while nothing else is chosen. */
  defaultTheme?: ThemePreference;
  /** Initial language when nothing is stored. Default: "en". */
  defaultLanguage?: Language;
  /** Controlled theme / language (pair with the change callbacks). */
  theme?: ThemePreference;
  onThemeChange?: (theme: Theme) => void;
  /** 0.11.0-rc.1: called with the user's choice, "auto" included (e.g. to save it on the user). `onThemeChange` still
   *  gets the resolved light / dark. */
  onThemePreferenceChange?: (preference: ThemePreference) => void;
  language?: Language;
  onLanguageChange?: (language: Language) => void;
  /** Persistence keys. Default `{ theme: "sf-theme", language: "sf-lang" }`; pass `null` to disable. */
  storageKeys?: StorageKeys | null;
  /**
   * "document" (default): classes and attributes go on <html>, so every portal inherits the tokens.
   * "element": they go on a wrapper <div> instead, and popups render into a portal host inside it.
   */
  scope?: "document" | "element";
  /** Extra class names for the element-scope wrapper. */
  className?: string;
  /** Override or extend the package's chrome strings (merged per language). */
  messages?: { [L in Language]?: Partial<Messages> };
  /** Run 1 (A-22): the user's language code as the site knows it (e.g. Frappe boot `lang`: "he", "fa", "ar-SA"). It
   *  sets the reading direction (Frappe's RTL languages: ar, he, fa, ps — jinja_globals.py:141-146) and the `lang`
   *  attribute; the chrome strings stay en / ar (Arabic for an "ar*" code unless `language` is given). */
  locale?: string;
}

/** Frappe's right-to-left languages (frappe/utils/jinja_globals.py:141-146 `is_rtl`). */
export const RTL_LANGUAGES: readonly string[] = ["ar", "he", "fa", "ps"];
/** Run 1 (A-22): whether a language code reads right-to-left ("he", "fa-IR", "ar_SA" …). */
export const isRtlLanguage = (code: string | null | undefined): boolean =>
  !!code && RTL_LANGUAGES.includes(code.toLowerCase().split(/[-_]/)[0]!);

interface ThemeContextValue {
  theme: Theme;
  setTheme: (t: Theme) => void;
  /** 0.11.0-rc.1: the choice ("auto" = follow the OS) and its setter. */
  themePreference: ThemePreference;
  setThemePreference: (p: ThemePreference) => void;
  toggleTheme: () => void;
  language: Language;
  direction: Direction;
  isRTL: boolean;
  setLanguage: (l: Language) => void;
  toggleLanguage: () => void;
  t: (key: keyof Messages) => string;
  /** 0.11.0-rc.4 (R-Y2): the message in the plural form for `n` (`key_one`, `key_two`, `key_few`, `key_many`,
   *  `key_other`, else `key`), `{n}` filled — e.g. `tn("listItemsSelected", 2)` → "عنصران محددان".
   *  0.12.0-record.5: `shown` = the text put for `{n}` (e.g. "1,234"); the form is still chosen by `n`. */
  tn: (key: keyof Messages, n: number, shown?: string) => string;
  /** Run 1 (A-22): the user's language code (`locale`), or the chrome language when none is set. */
  locale: string;
  /** Run 1 (A-22): set the user's language code (direction from Frappe's RTL list; chrome Arabic for "ar*", else
   *  English) — e.g. FrappeProvider applies boot `lang`. */
  setLocale: (code: string) => void;
}

const ThemeContext = React.createContext<ThemeContextValue | null>(null);
const PortalContainerContext = React.createContext<HTMLElement | null>(null);

const DEFAULT_KEYS = { theme: "sf-theme", language: "sf-lang" };
const asList = (k?: string | string[]) => (k == null ? [] : Array.isArray(k) ? k : [k]);
const store = {
  read(keys: string[]): string | null {
    try {
      for (const k of keys) {
        const v = localStorage.getItem(k);
        if (v != null) return v;
      }
    } catch {
      /* storage unavailable (private mode, sandbox) */
    }
    return null;
  },
  write(keys: string[], value: string) {
    try {
      for (const k of keys) localStorage.setItem(k, value);
    } catch {
      /* ignore */
    }
  },
};

/** 0.12.0-record.5 (dedup): the OS scheme through the package's shared media store (lib/breakpoints) — one
 *  `matchMedia` listener per query for the page, Safari < 14 handled there — instead of an own listener here. */
const DARK_SCHEME_QUERY = "(prefers-color-scheme: dark)";
function systemTheme(): Theme {
  return matchesMedia(DARK_SCHEME_QUERY) ? "dark" : "light";
}

const isPreference = (v: unknown): v is ThemePreference => v === "light" || v === "dark" || v === "auto";

/** The OS theme, followed while `enabled` (a `prefers-color-scheme` change listener). */
function useSystemTheme(enabled: boolean): Theme {
  const subscribe = React.useCallback((notify: () => void) => (enabled ? subscribeMedia(DARK_SCHEME_QUERY, notify) : () => {}), [enabled]);
  const dark = React.useSyncExternalStore(subscribe, () => enabled && matchesMedia(DARK_SCHEME_QUERY), () => false);
  const sys: Theme = dark ? "dark" : "light";
  return sys;
}

export function ThemeProvider({
  children,
  defaultTheme,
  defaultLanguage = "en",
  theme: themeProp,
  onThemeChange,
  onThemePreferenceChange,
  language: languageProp,
  onLanguageChange,
  storageKeys = DEFAULT_KEYS,
  scope = "document",
  className,
  messages,
  locale: localeProp,
}: ThemeProviderProps) {
  const themeKeys = storageKeys ? asList(storageKeys.theme ?? DEFAULT_KEYS.theme) : [];
  const langKeys = storageKeys ? asList(storageKeys.language ?? DEFAULT_KEYS.language) : [];

  // The stored choice wins; "auto" is honoured only when stored or asked for (0.10.0 hosts never store it).
  const [themeState, setThemeState] = React.useState<ThemePreference>(() => {
    const v = store.read(themeKeys);
    return isPreference(v) ? v : defaultTheme ?? systemTheme();
  });
  const [langState, setLangState] = React.useState<Language>(() => {
    const v = store.read(langKeys);
    return v === "ar" || v === "en" ? v : defaultLanguage;
  });
  const [localeState, setLocaleState] = React.useState<string | undefined>(undefined);
  const themePreference: ThemePreference = themeProp ?? themeState;
  const sys = useSystemTheme(themePreference === "auto");
  const theme: Theme = themePreference === "auto" ? sys : themePreference;
  const language = languageProp ?? (localeProp ? (localeProp.toLowerCase().startsWith("ar") ? "ar" : "en") : langState);
  const locale = localeProp ?? localeState ?? language;
  // Run 1 A-22: the direction follows Frappe's RTL list (he / fa / ps users read right-to-left with English chrome)
  const direction: Direction = isRtlLanguage(locale) ? "rtl" : "ltr";

  const setThemePreference = React.useCallback(
    (p: ThemePreference) => {
      if (themeProp === undefined) setThemeState(p);
      store.write(themeKeys, p);
      onThemeChange?.(p === "auto" ? systemTheme() : p);
      onThemePreferenceChange?.(p);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [themeProp, onThemeChange, onThemePreferenceChange, themeKeys.join("|")],
  );
  const setTheme = React.useCallback((t: Theme) => setThemePreference(t), [setThemePreference]);
  const applyLanguage = React.useCallback(
    (l: Language) => {
      if (languageProp === undefined) setLangState(l);
      store.write(langKeys, l);
      onLanguageChange?.(l);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [languageProp, onLanguageChange, langKeys.join("|")],
  );
  // choosing a chrome language (the toggle) drops a site locale set earlier: the direction follows the choice again
  const setLanguage = React.useCallback((l: Language) => { setLocaleState(undefined); applyLanguage(l); }, [applyLanguage]);
  const setLocale = React.useCallback((code: string) => {
    setLocaleState(code);
    applyLanguage(code.toLowerCase().startsWith("ar") ? "ar" : "en");
  }, [applyLanguage]);

  // document scope: apply to <html> (and undo on unmount so the page is left as it was found)
  React.useLayoutEffect(() => {
    if (scope !== "document") return;
    const html = document.documentElement;
    const prev = { cls: html.className, theme: html.getAttribute("data-theme"), lang: html.getAttribute("lang"), dir: html.getAttribute("dir") };
    html.classList.add("sf-theme");
    html.classList.toggle("dark", theme === "dark");
    html.setAttribute("data-theme", theme);
    html.setAttribute("lang", locale);
    html.setAttribute("dir", direction);
    return () => {
      html.className = prev.cls;
      for (const [attr, v] of [["data-theme", prev.theme], ["lang", prev.lang], ["dir", prev.dir]] as const) {
        if (v == null) html.removeAttribute(attr);
        else html.setAttribute(attr, v);
      }
    };
  }, [scope, theme, locale, direction]);

  const merged = React.useMemo(() => ({ ...defaultMessages[language], ...(messages?.[language] ?? {}) }), [language, messages]);
  const value = React.useMemo<ThemeContextValue>(
    () => ({
      theme,
      setTheme,
      themePreference,
      setThemePreference,
      toggleTheme: () => setTheme(theme === "dark" ? "light" : "dark"),
      language,
      direction,
      isRTL: direction === "rtl",
      setLanguage,
      toggleLanguage: () => setLanguage(language === "ar" ? "en" : "ar"),
      t: (key) => merged[key] ?? String(key),
      tn: (key, n, shown) => counted(merged as Record<string, string | undefined>, String(key), n, language, shown),
      locale,
      setLocale,
    }),
    [theme, setTheme, themePreference, setThemePreference, language, direction, setLanguage, merged, locale, setLocale],
  );

  const [portalHost, setPortalHost] = React.useState<HTMLElement | null>(null);
  const content = <DirectionProvider dir={direction}>{children}</DirectionProvider>;

  if (scope === "element") {
    return (
      <ThemeContext.Provider value={value}>
        <div className={["sf-theme", theme === "dark" ? "dark" : "", className ?? ""].join(" ").trim()} data-theme={theme} lang={locale} dir={direction}>
          <PortalContainerContext.Provider value={portalHost}>{content}</PortalContainerContext.Provider>
          <div ref={setPortalHost} data-sf-portal-host="" />
        </div>
      </ThemeContext.Provider>
    );
  }
  return <ThemeContext.Provider value={value}>{content}</ThemeContext.Provider>;
}

/** Fallback used when a component renders outside <ThemeProvider>: reads <html> and never throws. */
function fallback(): ThemeContextValue {
  const html = typeof document !== "undefined" ? document.documentElement : null;
  const lang = html?.getAttribute("lang") ?? "en";
  const language: Language = lang.toLowerCase().startsWith("ar") ? "ar" : "en";
  const theme: Theme = html?.classList.contains("dark") ? "dark" : "light";
  const direction: Direction = isRtlLanguage(lang) ? "rtl" : "ltr";
  const noop = () => {};
  return {
    theme, setTheme: noop, toggleTheme: noop, locale: lang, setLocale: noop, themePreference: theme, setThemePreference: noop,
    language, direction, isRTL: direction === "rtl", setLanguage: noop, toggleLanguage: noop,
    t: (key) => defaultMessages[language][key] ?? String(key),
    tn: (key, n, shown) => counted(defaultMessages[language] as Record<string, string | undefined>, String(key), n, language, shown),
  };
}

/** `pluralMessage`, with `{n}` shown as `shown` when given (record.5: replaces the list's `pluralText`). */
function counted(messages: Record<string, string | undefined>, key: string, n: number, language: string, shown?: string): string {
  if (shown === undefined) return pluralMessage(messages, key, n, language);
  return (messages[`${key}_${pluralCategory(n, language)}`] ?? messages[key] ?? key).replace(/\{n\}/g, shown);
}

function useThemeContext(): ThemeContextValue {
  return React.useContext(ThemeContext) ?? fallback();
}

/** Theme state and setters. Safe outside a provider (read-only fallback). */
export function useTheme() {
  const { theme, setTheme, toggleTheme, themePreference, setThemePreference } = useThemeContext();
  return { theme, setTheme, toggleTheme, isDark: theme === "dark", themePreference, setThemePreference };
}

/** Language, direction and the package's translated chrome strings. Safe outside a provider. */
export function useLocale() {
  const { language, direction, isRTL, setLanguage, toggleLanguage, t, tn, locale, setLocale } = useThemeContext();
  return { language, direction, isRTL, setLanguage, toggleLanguage, t, tn, locale, setLocale };
}

/** Where popups should portal to: the element-scope host, or undefined (document.body). */
export function usePortalContainer(): HTMLElement | undefined {
  return React.useContext(PortalContainerContext) ?? undefined;
}
