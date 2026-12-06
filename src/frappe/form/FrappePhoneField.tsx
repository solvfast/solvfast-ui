/**
 * FrappePhoneField — 0.11.0-rc.3 (A-01 FT-27, opt-in `fieldTypeParity`): Desk's Phone control (Frappe 15.110
 * `form/controls/phone.js`): a country picker before the number, stored as `"<isd>-<number>"` (e.g. `"+966-501234567"`,
 * phone.js:66-67, 163-187).
 *
 * - Countries: `frappe.geo.country_info.get_country_timezone_info` (whitelisted, allow_guest — geo/country_info.py:32-38),
 *   the same list Desk loads (phone.js:13-23); read once per page and kept in memory. Names are shown in the UI language
 *   (`Intl.DisplayNames` over the ISO code), else the server's English name.
 * - No flags: Desk loads them from flagcdn.com (phone.js:193-197) — an outside request this package does not make.
 * - Picking a country with a number typed rewrites the prefix; clearing the number clears the value (Desk's Backspace on
 *   an empty box resets the picker, :34-40). A value without a "-" shows as typed (Desk keeps it too).
 * - Default country: `defaultCountry` (Desk: `sys_defaults.country`, :26-31) — none unless the host gives one.
 */
import * as React from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "../../lib/cn";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "../../primitives/command";
import { Input } from "../../primitives/input";
import { Popover, PopoverContent, PopoverTrigger } from "../../primitives/popover";
import { useLocale } from "../../theme/ThemeProvider";
import { useFrappeApi } from "../FrappeProvider";

export const COUNTRY_INFO_METHOD = "frappe.geo.country_info.get_country_timezone_info";

export interface PhoneCountry { name: string; code: string; isd: string }

let cache: Promise<PhoneCountry[]> | null = null;
/** For tests: forget the country list. */
export function resetPhoneCountriesForTests(): void { cache = null; }

/** The server's `country_info` map → countries with an ISD code, by name. */
export function phoneCountries(countryInfo: unknown): PhoneCountry[] {
  const out: PhoneCountry[] = [];
  if (!countryInfo || typeof countryInfo !== "object") return out;
  for (const [name, v] of Object.entries(countryInfo as Record<string, { code?: unknown; isd?: unknown }>)) {
    const isd = typeof v?.isd === "string" ? v.isd.trim() : "";
    const code = typeof v?.code === "string" ? v.code : "";
    if (isd) out.push({ name, code, isd: isd.startsWith("+") ? isd : `+${isd}` });
  }
  return out.sort((a, b) => a.name.localeCompare(b.name));
}

/** `"+966-501234567"` → `{ isd: "+966", number: "501234567" }`; anything else → `{ number: value }`. */
export function splitPhone(value: string): { isd?: string; number: string } {
  const parts = value.split("-");
  return parts.length === 2 && /^\+\d+$/.test(parts[0]!) ? { isd: parts[0], number: parts[1]! } : { number: value };
}

export interface FrappePhoneFieldProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "defaultValue"> {
  value: string;
  onChange: (value: string) => void;
  invalid?: boolean;
  /** The country picked for an empty value (a name from the country list, e.g. the site's `country`). */
  defaultCountry?: string;
}

export function FrappePhoneField({ value, onChange, invalid, defaultCountry, className, disabled, readOnly, ...input }: FrappePhoneFieldProps) {
  const { t, language } = useLocale();
  const api = useFrappeApi();
  const [countries, setCountries] = React.useState<PhoneCountry[]>([]);
  const [open, setOpen] = React.useState(false);
  React.useEffect(() => {
    let live = true;
    cache ??= api.call(COUNTRY_INFO_METHOD, {}).then((r) => phoneCountries((r.message as { country_info?: unknown } | undefined)?.country_info), (e) => { cache = null; throw e; });
    cache.then((c) => { if (live) setCountries(c); }, () => {});
    return () => { live = false; };
  }, [api]);
  const names = React.useMemo(() => {
    try { return new Intl.DisplayNames([language], { type: "region" }); } catch { return null; }
  }, [language]);
  const display = (c: PhoneCountry) => { try { return (c.code && names?.of(c.code.toUpperCase())) || c.name; } catch { return c.name; } };
  const parsed = splitPhone(value ?? "");
  const [picked, setPicked] = React.useState<string | undefined>(undefined);
  const fallbackIsd = defaultCountry ? countries.find((c) => c.name === defaultCountry)?.isd : undefined;
  const isd = parsed.isd ?? picked ?? fallbackIsd;
  const write = (nextIsd: string | undefined, number: string) => onChange(!number ? "" : nextIsd ? `${nextIsd}-${number}` : number);
  const editable = !disabled && !readOnly;
  return (
    <div className={cn("flex items-stretch gap-1", className)} dir="ltr" data-phone-field="">
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild disabled={!editable}>
          <button type="button" aria-label={t("phoneCountry")} data-phone-isd={isd ?? ""}
            className="inline-flex h-9 shrink-0 items-center gap-1 rounded-md border border-input bg-background px-2 text-sm tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50">
            {isd ?? <span className="text-muted-foreground">{t("phoneCountryNone")}</span>}
            <ChevronDown className="h-3.5 w-3.5 text-muted-foreground" aria-hidden />
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-72 p-0" align="start">
          <Command>
            <CommandInput placeholder={t("phoneCountrySearch")} />
            <CommandList>
              <CommandEmpty>{t("phoneCountryNoMatch")}</CommandEmpty>
              {countries.map((c) => (
                <CommandItem key={c.name} value={`${display(c)} ${c.name} ${c.isd}`} data-phone-country={c.name}
                  onSelect={() => { setPicked(c.isd); setOpen(false); write(c.isd, parsed.number); }}>
                  <span className="flex-1 truncate">{display(c)}</span>
                  <span className="text-xs tabular-nums text-muted-foreground">{c.isd}</span>
                </CommandItem>
              ))}
            </CommandList>
          </Command>
        </PopoverContent>
      </Popover>
      <Input {...input} type="tel" autoComplete="off" disabled={disabled} readOnly={readOnly} value={parsed.number}
        onChange={(e) => write(isd, e.target.value.trim())} aria-invalid={invalid || undefined} className={cn("min-w-0 flex-1", invalid && "border-destructive")} />
    </div>
  );
}
