// Vendored from Sear (apps/sear_product, baseline 7abc895-dirty) frontend/src/sear_studio/components/DateTimeField.tsx — see VENDORED.md.
/**
 * Date / Time / DateTime fields — Sear's port of the Design System pattern.
 *
 * The DS defines ONE canonical date & time field (design_system
 * `pages/style-guide/StyleGuide.tsx` → `DateTimeInput`, and the date-picker pattern in the
 * extended-fields section): an input-family trigger with a trailing Lucide icon that opens a
 * coordinated Popover — react-day-picker calendar (keyboard + RTL) then a 12-hour time
 * selector — with temp state that only commits on Apply; Cancel / Escape / click-outside
 * discard.
 *
 * This file COMPOSES that pattern from DS primitives (Popover, Calendar, Select, Label,
 * Button) inside Sear. Nothing is added to the Design System, and no new visual language is
 * introduced — every class string here is the DS's.
 *
 * It replaces native <input type="date|time|datetime-local">, which rendered the browser's own
 * picker and icon, forced LTR, and showed English AM/PM under Arabic — violating the DS
 * Don't-list for this field: "split it into two unrelated fields, commit on click-outside,
 * hardcode one global date format, or use an emoji instead of the icon."
 *
 * Value contract is unchanged from the native inputs it replaces, so business logic is
 * untouched: "YYYY-MM-DD" (date), "HH:mm" (time), "YYYY-MM-DDTHH:mm" (datetime).
 */
import * as React from "react";
import { Calendar as CalendarIcon, Clock, CircleAlert } from "lucide-react";
import { arSA } from "date-fns/locale";

import { Calendar as CalendarUI } from "./calendar";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "./select";
import { Label } from "./label";
import { Button } from "./button";
import { cn } from "../lib/cn";
import { useLocale } from "../theme/ThemeProvider";
import {
  formatDate, formatTime, formatDateTime,
  parseDateValue, toDateValue,
  parseTimeValue, toTimeValue,
  parseDateTimeValue, toDateTimeValue,
} from "../lib/datetime";

/**
 * 0.11.0-rc.4 (R-Y5): how DateField / TimeField / DateTimeField SHOW a value, for a whole subtree — e.g. a site's
 * System Settings formats (the Frappe layer's `FrappeDateDisplay` provides them from its FormatContext). Display only:
 * values, `onChange` and the pickers are unchanged. A field's own `formatDisplay` wins. Replaces apps' deep imports of
 * the package's internal date formatter.
 */
export interface DateDisplay {
  /** "YYYY-MM-DD" → text. */
  date?: (value: string) => string;
  /** "HH:mm" → text. */
  time?: (value: string) => string;
  /** "YYYY-MM-DDTHH:mm[:ss]" → text. */
  dateTime?: (value: string) => string;
  /** First day of the week for the calendars (0 = Sunday … 6), when a field does not set `weekStartsOn`. */
  weekStartsOn?: 0 | 1 | 2 | 3 | 4 | 5 | 6;
}
const DateDisplayContext = React.createContext<DateDisplay | null>(null);
export function DateDisplayProvider({ value, children }: { value: DateDisplay; children: React.ReactNode }) {
  return <DateDisplayContext.Provider value={value}>{children}</DateDisplayContext.Provider>;
}
export const useDateDisplay = () => React.useContext(DateDisplayContext);

/** The DS trigger treatment — input-family styling + trailing icon (StyleGuide `DateTimeInput`). */
const TRIGGER =
  "sf-field-fill flex h-9 w-full items-center justify-between gap-2 rounded-md px-3 text-sm outline-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50";

type BaseProps = {
  disabled?: boolean;
  error?: string;
  className?: string;
  "aria-label"?: string;
  id?: string;
};

/** The trigger's name. Without an `aria-label`, a field with an `id` is named by its `<label htmlFor={id}>` (an
 *  aria-label would override it), and the selected value is its description (the visible value span); without either,
 *  the field names itself ("Date" / "Date: 12 Oct 2026", as before). */
function triggerA11y(id: string | undefined, ariaLabel: string | undefined, fallback: string, value: string | null) {
  if (id && ariaLabel === undefined) return { "aria-describedby": value ? `${id}-value` : undefined };
  const name = ariaLabel ?? fallback;
  return { "aria-label": value ? `${name}: ${value}` : name };
}

function FieldError({ error }: { error?: string }) {
  if (!error) return null;
  return (
    <p className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-destructive">
      <CircleAlert className="size-3.5" aria-hidden />
      {error}
    </p>
  );
}

/** Hour / minute / meridiem row — the DS time selector (three `h-8 w-16` Selects). */
function TimeSelects({
  h, m, pm, interval, onH, onM, onPM, isAr,
}: {
  h: number; m: number; pm: boolean; interval: number;
  onH: (v: number) => void; onM: (v: number) => void; onPM: (v: boolean) => void; isAr: boolean;
}) {
  const mins: number[] = [];
  for (let i = 0; i < 60; i += interval) mins.push(i);
  if (!mins.includes(m)) { mins.push(m); mins.sort((x, y) => x - y); } // C-25: an off-interval minute is kept, not rounded
  return (
    <div className="flex items-center gap-1.5">
      <Select value={String(h)} onValueChange={(v) => onH(Number(v))}>
        <SelectTrigger className=" w-16"><SelectValue /></SelectTrigger>
        <SelectContent>
          {Array.from({ length: 12 }, (_, i) => i + 1).map((x) => (
            <SelectItem key={x} value={String(x)}>{x}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      <span className="text-muted-foreground">:</span>
      <Select value={String(m)} onValueChange={(v) => onM(Number(v))}>
        <SelectTrigger className=" w-16"><SelectValue /></SelectTrigger>
        <SelectContent>
          {mins.map((x) => (
            <SelectItem key={x} value={String(x)}>{String(x).padStart(2, "0")}</SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={pm ? "pm" : "am"} onValueChange={(v) => onPM(v === "pm")}>
        <SelectTrigger className=" w-16"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="am">{isAr ? "ص" : "AM"}</SelectItem>
          <SelectItem value="pm">{isAr ? "م" : "PM"}</SelectItem>
        </SelectContent>
      </Select>
    </div>
  );
}

/* ---- DateField — replaces <input type="date"> ------------------------------------------- */

/** Calendar options carried over from PMO's DatePicker (solvfast_pmo components/ui/date-picker.tsx). */
type CalendarOptions = {
  /** "dropdown" adds month/year selects to the caption (PMO). Default: Sear's plain caption. */
  captionLayout?: "label" | "dropdown" | "dropdown-months" | "dropdown-years";
  startMonth?: Date;
  endMonth?: Date;
  /** The week's first day, 0 (Sunday) … 6 (Saturday), e.g. Frappe's First Day of the Week (0.7.0-dev.7). Default: the
   *  calendar locale's (Saturday in Arabic, Sunday in English). */
  weekStartsOn?: WeekDay;
};

type WeekDay = 0 | 1 | 2 | 3 | 4 | 5 | 6;

/** Run 1 (C-24 / C-25): opt-in editing aids. Off by default, so existing fields keep their markup and behaviour. */
type EditingAids = {
  /** A Clear button in the popover (and clicking the selected day again) empties the value: `onChange("")`. */
  clearable?: boolean;
  /** Mark the trigger invalid (`aria-invalid` + the error border) without an error text, e.g. a required empty field. */
  invalid?: boolean;
};

function AidButtons({ children }: { children: React.ReactNode }) {
  return <div className="flex items-center justify-between gap-2 border-t border-border px-3 py-2">{children}</div>;
}

export function DateField({
  value, onChange, placeholder, disabled, error, className, id, captionLayout, startMonth, endMonth, weekStartsOn, formatDisplay,
  clearable, invalid, showToday, parseDisplay, parseHint, minDate, maxDate, ...rest
}: BaseProps & CalendarOptions & EditingAids & {
  /** 0.11.0-rc.3: the earliest / latest day that may be picked or typed ("YYYY-MM-DD"); days outside are disabled. */
  minDate?: string;
  maxDate?: string;
  value: string; onChange: (v: string) => void; placeholder?: string;
  /** The text shown for a selected value ("YYYY-MM-DD" in), e.g. a site's date format so the field reads the same as its
   *  read-only display. Display only: the value, `onChange` and the calendar are unchanged. Default: the DS format. */
  formatDisplay?: (value: string) => string;
  /** A Today button in the popover (C-24). */
  showToday?: boolean;
  /** Typed entry (C-24): a text box in the popover; Enter parses the text with this function ("YYYY-MM-DD" or null). */
  parseDisplay?: (text: string) => string | null;
  /** The typed box's placeholder (e.g. the site's format "dd-mm-yyyy"). */
  parseHint?: string;
}) {
  const { isRTL, t } = useLocale();
  const [open, setOpen] = React.useState(false);
  const [typed, setTyped] = React.useState("");
  const [typedError, setTypedError] = React.useState(false);
  const display = useDateDisplay();
  weekStartsOn = weekStartsOn ?? display?.weekStartsOn;
  const selected = parseDateValue(value);
  const shown = selected ? (formatDisplay?.(toDateValue(selected)) || display?.date?.(toDateValue(selected)) || formatDate(selected, isRTL)) : null;
  const label = shown ?? (placeholder ?? (isRTL ? "اختر تاريخًا" : "Pick a date"));
  const a11y = triggerA11y(id, rest["aria-label"], isRTL ? "التاريخ" : "Date", shown);
  const bad = !!error || !!invalid;
  const commit = (v: string) => { onChange(v); setOpen(false); };
  const outOfRange = (v: string) => (!!minDate && v < minDate) || (!!maxDate && v > maxDate);
  const minD = minDate ? parseDateValue(minDate) : undefined;
  const maxD = maxDate ? parseDateValue(maxDate) : undefined;
  const disabledDays = [...(minD ? [{ before: minD }] : []), ...(maxD ? [{ after: maxD }] : [])];
  const onTypedKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    const text = typed.trim();
    if (!text) { if (clearable) commit(""); return; }
    const v = parseDisplay?.(text) ?? null;
    if (v && !outOfRange(v)) commit(v); else setTypedError(true);
  };
  const aids = clearable || showToday;

  return (
    <div className={className}>
      <Popover open={open} onOpenChange={(o) => { if (o) { setTyped(shown && parseDisplay ? shown : ""); setTypedError(false); } setOpen(o); }}>
        <PopoverTrigger asChild>
          <button
            type="button" id={id} disabled={disabled}
            {...a11y}
            aria-invalid={bad || undefined}
            className={cn(TRIGGER, bad && "!border-destructive/60")}
          >
            <span id={id ? `${id}-value` : undefined} className={selected ? "truncate text-foreground" : "text-muted-foreground"}>{label}</span>
            <CalendarIcon className={cn("size-4 shrink-0", bad ? "text-destructive" : "text-muted-foreground")} aria-hidden />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto p-0">
          {parseDisplay ? (
            <div className="border-b border-border p-2">
              <input
                type="text" value={typed} placeholder={parseHint} aria-label={t("dtTypeDate")} aria-invalid={typedError || undefined}
                aria-describedby={typedError && id ? `${id}-typed-error` : undefined}
                onChange={(e) => { setTyped(e.target.value); setTypedError(false); }} onKeyDown={onTypedKey}
                className={cn("sf-field-fill h-8 w-full rounded-md px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring", typedError && "!border-destructive/60")}
              />
              {typedError ? <p id={id ? `${id}-typed-error` : undefined} role="alert" className="mt-1 text-xs text-destructive">{t("dtInvalidDate")}</p> : null}
            </div>
          ) : null}
          <CalendarUI
            mode="single"
            selected={selected}
            defaultMonth={selected}
            onSelect={(d) => { if (d) commit(toDateValue(d)); else if (clearable) commit(""); }}
            locale={isRTL ? arSA : undefined}
            dir={isRTL ? "rtl" : "ltr"}
            captionLayout={captionLayout}
            startMonth={startMonth}
            endMonth={endMonth}
            weekStartsOn={weekStartsOn}
            {...(disabledDays.length ? { disabled: disabledDays } : {})}
          />
          {aids ? (
            <AidButtons>
              {showToday ? <Button variant="ghost" size="sm" disabled={outOfRange(toDateValue(new Date()))} onClick={() => commit(toDateValue(new Date()))}>{t("dtToday")}</Button> : <span />}
              {clearable && selected ? <Button variant="ghost" size="sm" onClick={() => commit("")}>{t("dtClear")}</Button> : null}
            </AidButtons>
          ) : null}
        </PopoverContent>
      </Popover>
      <FieldError error={error} />
    </div>
  );
}

/* ---- TimeField — replaces <input type="time"> ------------------------------------------- */

export function TimeField({
  value, onChange, interval = 5, disabled, error, className, id, ...rest
}: BaseProps & { value: string; onChange: (v: string) => void; interval?: number }) {
  const { isRTL } = useLocale();
  const [open, setOpen] = React.useState(false);
  const parsed = parseTimeValue(value);

  const [h, setH] = React.useState(parsed ? (parsed.h % 12) || 12 : 9);
  const [m, setM] = React.useState(parsed ? parsed.m - (parsed.m % interval) : 0);
  const [pm, setPM] = React.useState(parsed ? parsed.h >= 12 : false);

  // Re-seed the draft from the committed value each time the popover opens.
  const seed = () => {
    const p = parseTimeValue(value);
    if (p) { setH((p.h % 12) || 12); setM(p.m - (p.m % interval)); setPM(p.h >= 12); }
  };

  const preview = new Date(2000, 0, 1, pm ? (h % 12) + 12 : h % 12, m);
  const display = useDateDisplay();
  const label = parsed
    ? (display?.time?.(toTimeValue(parsed.h, parsed.m)) || formatTime(new Date(2000, 0, 1, parsed.h, parsed.m), isRTL))
    : (isRTL ? "اختر الوقت" : "Pick a time");
  const a11y = triggerA11y(id, rest["aria-label"], isRTL ? "الوقت" : "Time", parsed ? label : null);

  const apply = () => {
    onChange(toTimeValue(pm ? (h % 12) + 12 : h % 12, m));
    setOpen(false);
  };

  return (
    <div className={className}>
      <Popover open={open} onOpenChange={(o) => { if (o) seed(); setOpen(o); }}>
        <PopoverTrigger asChild>
          <button
            type="button" id={id} disabled={disabled}
            {...a11y}
            aria-invalid={!!error || undefined}
            className={cn(TRIGGER, error && "!border-destructive/60")}
          >
            <span id={id ? `${id}-value` : undefined} className={parsed ? "truncate text-foreground" : "text-muted-foreground"}>{label}</span>
            <Clock className={cn("size-4 shrink-0", error ? "text-destructive" : "text-muted-foreground")} aria-hidden />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto p-0">
          <div className="border-b border-border px-3 py-2 text-sm font-medium">{isRTL ? "اختر الوقت" : "Select time"}</div>
          <div className="space-y-2 p-3">
            <Label className="block text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              {isRTL ? "الوقت" : "Time"}
            </Label>
            <TimeSelects h={h} m={m} pm={pm} interval={interval} onH={setH} onM={setM} onPM={setPM} isAr={isRTL} />
            <p className="text-xs text-muted-foreground" aria-live="polite">{formatTime(preview, isRTL)}</p>
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>{isRTL ? "إلغاء" : "Cancel"}</Button>
              <Button size="sm" onClick={apply}>{isRTL ? "تطبيق" : "Apply"}</Button>
            </div>
          </div>
        </PopoverContent>
      </Popover>
      <FieldError error={error} />
    </div>
  );
}

/* ---- Uncontrolled variants --------------------------------------------------------------
 * For read-only previews (e.g. the Field Library's "how this field will look" pane) that used
 * `defaultValue` with no onChange. They hold their own state so the preview stays interactive.
 */

export function DateFieldPreview({ defaultValue = "", ...rest }: { defaultValue?: string } & Omit<BaseProps, "error">) {
  const [v, setV] = React.useState(defaultValue);
  return <DateField value={v} onChange={setV} {...rest} />;
}

export function TimeFieldPreview({ defaultValue = "", ...rest }: { defaultValue?: string } & Omit<BaseProps, "error">) {
  const [v, setV] = React.useState(defaultValue);
  return <TimeField value={v} onChange={setV} {...rest} />;
}

export function DateTimeFieldPreview({ defaultValue = "", ...rest }: { defaultValue?: string } & Omit<BaseProps, "error">) {
  const [v, setV] = React.useState(defaultValue);
  return <DateTimeField value={v} onChange={setV} {...rest} />;
}

/* ---- DateTimeField — replaces <input type="datetime-local"> ------------------------------ */

export function DateTimeField({
  value, onChange, interval = 15, disabled, error, className, id, weekStartsOn, clearable, invalid, showNow, withSeconds, ...rest
}: BaseProps & Pick<CalendarOptions, "weekStartsOn"> & EditingAids & {
  value: string; onChange: (v: string) => void; interval?: number;
  /** A Now button in the popover (C-25). */
  showNow?: boolean;
  /** The value carries seconds: "YYYY-MM-DDTHH:mm:ss" in and out (C-25). Applying without changing the time keeps the
   *  seconds; changing the hour, minute or meridiem sets them to 0. */
  withSeconds?: boolean;
}) {
  const { isRTL, t } = useLocale();
  const [open, setOpen] = React.useState(false);
  const committed = parseDateTimeValue(value);
  const committedSeconds = withSeconds ? Number(/T\d{2}:\d{2}:(\d{2})/.exec(value ?? "")?.[1] ?? 0) : 0;

  // C-25: the committed minute is kept exactly (it is added to the list when it is off the interval), never rounded down
  const [tDate, setTDate] = React.useState<Date | undefined>(committed);
  const [h, setH] = React.useState(committed ? (committed.getHours() % 12) || 12 : 10);
  const [m, setM] = React.useState(committed ? committed.getMinutes() : 30);
  const [pm, setPM] = React.useState(committed ? committed.getHours() >= 12 : false);
  const [timeTouched, setTimeTouched] = React.useState(false);
  const [dateTouched, setDateTouched] = React.useState(false);

  const seed = () => {
    const c = parseDateTimeValue(value);
    setTDate(c);
    setTimeTouched(false);
    setDateTouched(false);
    if (c) { setH((c.getHours() % 12) || 12); setM(c.getMinutes()); setPM(c.getHours() >= 12); }
  };

  const preview = tDate
    ? new Date(tDate.getFullYear(), tDate.getMonth(), tDate.getDate(), pm ? (h % 12) + 12 : h % 12, m)
    : null;
  const display = useDateDisplay();
  const label = committed ? (display?.dateTime?.(value) || formatDateTime(committed, isRTL)) : (isRTL ? "اختر التاريخ والوقت" : "Select date and time");
  const a11y = triggerA11y(id, rest["aria-label"], isRTL ? "التاريخ والوقت" : "Date and time", committed ? label : null);
  const bad = !!error || !!invalid;
  const emit = (d: Date, seconds: number) => {
    const v = toDateTimeValue(d);
    onChange(withSeconds ? `${v}:${String(seconds).padStart(2, "0")}` : v);
    setOpen(false);
  };
  // nothing changed: give back the value as it was (never rebuilt through a local Date — a wall time in the browser's
  // daylight-saving gap would move by an hour)
  const apply = () => {
    if (!preview) return;
    if (!timeTouched && !dateTouched && value) { onChange(value); setOpen(false); return; }
    emit(preview, timeTouched ? 0 : committedSeconds);
  };
  const touch = <T,>(set: (v: T) => void) => (v: T) => { setTimeTouched(true); set(v); };

  return (
    <div className={className}>
      <Popover open={open} onOpenChange={(o) => { if (o) seed(); setOpen(o); }}>
        <PopoverTrigger asChild>
          <button
            type="button" id={id} disabled={disabled}
            {...a11y}
            aria-invalid={bad || undefined}
            className={cn(TRIGGER, bad && "!border-destructive/60")}
          >
            <span id={id ? `${id}-value` : undefined} className={committed ? "truncate text-foreground" : "text-muted-foreground"}>{label}</span>
            <CalendarIcon className={cn("size-4 shrink-0", bad ? "text-destructive" : "text-muted-foreground")} aria-hidden />
          </button>
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto p-0">
          <div className="border-b border-border px-3 py-2 text-sm font-medium">
            {isRTL ? "اختر التاريخ والوقت" : "Select date & time"}
          </div>
          <CalendarUI
            mode="single" selected={tDate} onSelect={(d) => { setDateTouched(true); setTDate(d); }}
            locale={isRTL ? arSA : undefined} dir={isRTL ? "rtl" : "ltr"} weekStartsOn={weekStartsOn}
          />
          <div className="space-y-2 border-t border-border p-3">
            <Label className="block text-[11px] font-medium uppercase tracking-wide text-muted-foreground">
              {isRTL ? "الوقت" : "Time"}
            </Label>
            <TimeSelects h={h} m={m} pm={pm} interval={interval} onH={touch(setH)} onM={touch(setM)} onPM={touch(setPM)} isAr={isRTL} />
            <p className="text-xs text-muted-foreground" aria-live="polite">
              {preview ? formatDateTime(preview, isRTL) : (isRTL ? "لم يُحدَّد تاريخ" : "No date selected")}
            </p>
            <div className="flex justify-end gap-2 pt-1">
              {showNow ? <Button variant="ghost" size="sm" className="me-auto" onClick={() => { const now = new Date(); emit(now, now.getSeconds()); }}>{t("dtNow")}</Button> : null}
              {clearable && committed ? <Button variant="ghost" size="sm" onClick={() => { onChange(""); setOpen(false); }}>{t("dtClear")}</Button> : null}
              <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>{isRTL ? "إلغاء" : "Cancel"}</Button>
              <Button size="sm" onClick={apply} disabled={!preview}>{isRTL ? "تطبيق" : "Apply"}</Button>
            </div>
          </div>
        </PopoverContent>
      </Popover>
      <FieldError error={error} />
    </div>
  );
}
