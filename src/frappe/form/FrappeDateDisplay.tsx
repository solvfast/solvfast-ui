/**
 * 0.11.0-rc.4 (R-Y5): the site's System Settings date / time formats (the FrappeProvider's FormatContext) for every
 * DateField / TimeField / DateTimeField below it, inside Frappe forms or not — what apps reached by deep-importing the
 * package's internal date formatter. Display only (values and pickers unchanged).
 *   <FrappeProvider …><FrappeDateDisplay><App /></FrappeDateDisplay></FrappeProvider>
 */
import * as React from "react";
import { DateDisplayProvider, type DateDisplay } from "../../primitives/date-time-field";
import { useFormatContext } from "../FrappeProvider";
import { formatDate, formatDatetime, formatTime } from "../services/format";

const WEEK = [0, 1, 2, 3, 4, 5, 6] as const;

export function FrappeDateDisplay({ children }: { children: React.ReactNode }) {
  const ctx = useFormatContext();
  const value = React.useMemo<DateDisplay>(() => ({
    date: (v) => formatDate(v, ctx),
    time: (v) => formatTime(v.length === 5 ? `${v}:00` : v, ctx),
    // the field's value is the stored (system) time: formatDatetime converts to the user's zone like the read-only display
    dateTime: (v) => formatDatetime(v.replace("T", " ").length === 16 ? `${v.replace("T", " ")}:00` : v.replace("T", " "), ctx),
    weekStartsOn: ctx.firstDayOfWeek != null && WEEK.includes(ctx.firstDayOfWeek as never) ? (ctx.firstDayOfWeek as DateDisplay["weekStartsOn"]) : undefined,
  }), [ctx]);
  return <DateDisplayProvider value={value}>{children}</DateDisplayProvider>;
}
