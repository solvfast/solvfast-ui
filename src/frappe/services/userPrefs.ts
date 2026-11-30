/**
 * 0.11.0-rc.4 (R-DS-3, ARCH; GAP-15 E-05 / E-07; lifted from Sayr Studio `lib/userPrefs.ts` and ServeFast
 * `lib/prefs.ts`): language and theme follow the PERSON, as Desk keeps them on the User.
 *
 * Write (stock Frappe 15 methods, no new endpoint):
 *  - language → `frappe.client.set_value(User, <user>, "language", <lang>)` (Frappe shares each User with that user,
 *    write = 1);
 *  - theme → Desk's `frappe.core.doctype.user.user.switch_theme(theme)` ("Light" | "Dark" | "Automatic").
 * Read: the page boot's `lang` and `desk_theme` (the host reads its boot; the DS reads no boot key).
 * A value equal to what the User already has is not written again (the page load, which applies the boot language,
 * writes nothing); a failed write is logged and forgotten (the next switch tries again). Guests write nothing.
 *
 * Wire it to `ThemeProvider onLanguageChange` / `onThemePreferenceChange`. Theme precedence at load
 * (`bootThemePreference`): the User's "Dark" / "Automatic" win; "Light" — Frappe's default for every User — wins only
 * when this browser has no choice of its own.
 */
import type { ThemePreference } from "../../theme/ThemeProvider";
import type { FrappeTransport } from "../client";

export type DeskTheme = "Light" | "Dark" | "Automatic";

/** DS theme preference → Desk's User `desk_theme`. */
export const deskThemeOf = (theme: ThemePreference): DeskTheme => (theme === "dark" ? "Dark" : theme === "auto" ? "Automatic" : "Light");

/**
 * The theme to start with: the User's `desk_theme` against this browser's stored choice. "Dark" → dark, "Automatic" →
 * auto; "Light" → light only when the browser has no choice of its own; otherwise null (keep the browser's).
 */
export function bootThemePreference(deskTheme: string | null | undefined, stored?: string | null): ThemePreference | null {
  if (deskTheme === "Dark") return "dark";
  if (deskTheme === "Automatic") return "auto";
  if (deskTheme === "Light" && stored !== "light" && stored !== "dark" && stored !== "auto") return "light";
  return null;
}

/** The two-letter UI language of a Frappe language code ("ar", "ar-SA" → "ar"; anything else → "en"). */
export const uiLanguageOf = (lang: string | null | undefined): "ar" | "en" | undefined => (!lang ? undefined : lang.toLowerCase().startsWith("ar") ? "ar" : "en");

/** Save the language on the User (`frappe.client.set_value`). Rejects as the call does. */
export async function saveUserLanguage(call: FrappeTransport, user: string, language: string): Promise<void> {
  await call("frappe.client.set_value", { doctype: "User", name: user, fieldname: "language", value: language });
}

/** Save the theme on the User (Desk's `switch_theme`). Rejects as the call does. */
export async function saveUserTheme(call: FrappeTransport, theme: ThemePreference): Promise<void> {
  await call("frappe.core.doctype.user.user.switch_theme", { theme: deskThemeOf(theme) });
}

export interface UserPrefsInput {
  /** The client's `call` (`useFrappeClient().call`, or the app's own transport). */
  call: FrappeTransport;
  /** The signed-in user (none / "Guest" → nothing is written). A function is read at each save. */
  user: string | null | undefined | (() => string | null | undefined);
  /** The User's language as the page booted (boot `lang`). */
  language?: string | null;
  /** The User's `desk_theme` as the page booted. */
  deskTheme?: string | null;
  /** A failed write (default: `console.warn`). */
  onError?: (what: "language" | "theme", error: unknown) => void;
}

export interface UserPrefsSaver {
  saveLanguage(language: string): Promise<void>;
  saveTheme(theme: ThemePreference): Promise<void>;
}

/** Savers for `ThemeProvider onLanguageChange` / `onThemePreferenceChange` that skip writes of the current value. */
export function createUserPrefs(input: UserPrefsInput): UserPrefsSaver {
  let language = uiLanguageOf(input.language) as string | undefined;
  let theme = input.deskTheme ?? undefined;
  const who = () => (typeof input.user === "function" ? input.user() : input.user);
  const signedIn = () => { const u = who(); return !!u && u !== "Guest"; };
  const fail = input.onError ?? ((what: string, e: unknown) => console.warn(`[@solvfast/ui/frappe] the ${what} could not be saved on the user`, e));
  return {
    async saveLanguage(next) {
      if (!signedIn() || language === next) return;
      const before = language;
      language = next;
      try { await saveUserLanguage(input.call, who()!, next); } catch (e) { language = before; fail("language", e); }
    },
    async saveTheme(next) {
      const desk = deskThemeOf(next);
      if (!signedIn() || theme === desk) return;
      const before = theme;
      theme = desk;
      try { await saveUserTheme(input.call, next); } catch (e) { theme = before; fail("theme", e); }
    },
  };
}
