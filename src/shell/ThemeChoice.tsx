/**
 * The shell's Light / Dark / Auto theme choice as dropdown radio items — one implementation for the Navbar's theme menu
 * (`showThemeToggle="with-auto"`) and the App Switcher's theme entry (0.11.0 final acceptance, DEDUP L5: the switcher's
 * own on/off toggle duplicated it). Internal to the shell.
 */
import { Monitor, Moon, Sun } from "lucide-react";
import { DropdownMenuRadioGroup, DropdownMenuRadioItem } from "../primitives/dropdown-menu";
import { useLocale, useTheme, type ThemePreference } from "../theme/ThemeProvider";

export function ThemeChoiceItems() {
  const { t } = useLocale();
  const { themePreference, setThemePreference } = useTheme();
  return (
    <DropdownMenuRadioGroup value={themePreference} onValueChange={(v) => setThemePreference(v as ThemePreference)}>
      <DropdownMenuRadioItem value="light" data-theme-choice="light"><Sun className="me-2 h-4 w-4" aria-hidden />{t("themeLight")}</DropdownMenuRadioItem>
      <DropdownMenuRadioItem value="dark" data-theme-choice="dark"><Moon className="me-2 h-4 w-4" aria-hidden />{t("themeDark")}</DropdownMenuRadioItem>
      <DropdownMenuRadioItem value="auto" data-theme-choice="auto"><Monitor className="me-2 h-4 w-4" aria-hidden />{t("themeAuto")}</DropdownMenuRadioItem>
    </DropdownMenuRadioGroup>
  );
}
