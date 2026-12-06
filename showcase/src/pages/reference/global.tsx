/**
 * Build an app → Global UI (E-02..E-07, D-11): the top bar (Navbar) with the awesome bar (useFrappeGlobalSearch), the
 * notification bell (useFrappeNotifications over the simulated Notification Log), language and Light / Dark / Auto
 * theme, the user menu; Breadcrumbs; and the site's number / currency / date formats (FormatContext) — SIMULATED site.
 */
import * as React from "react";
import { Bell, Settings, SunMoon } from "lucide-react";
import { Breadcrumbs, Button, GlobalSearchBar, Navbar, useLocale, useTheme } from "@ui";
import { formatValue, useFrappeGlobalSearch, useFrappeNotifications, type DeskSearchBoot, type FormatContext, type FrappeDocField } from "@ui/frappe";
import { SR } from "../../../../playground/src/demo/reference-site";
import { Example, Section } from "../../doc/Doc";
import { l, useTr } from "../../i18n";
import { Picker, Readout } from "../frappe/shared";
import { Covers, RefProvider, SimulatedBackend, useLog, useRefSite } from "./shared";

const BOOT: DeskSearchBoot = { can_read: [SR, "Contact", "ToDo"], can_create: [SR, "Contact"], can_search: [SR, "Contact", "ToDo"], can_get_report: [SR] };

function TopBar({ onLog }: { onLog: (s: string) => void }) {
  const search = useFrappeGlobalSearch({ boot: BOOT, onNavigate: (url) => onLog(`search → ${url}`) });
  const n = useFrappeNotifications({ onOpen: (log) => onLog(`notification → /app/service-request/${String(log.document_name ?? "")}`) });
  return (
    <div className="rounded-xl border border-border" data-testid="ref-navbar">
      <Navbar title="Service Desk" showLanguageToggle showThemeToggle="with-auto"
        search={{ slot: <GlobalSearchBar {...search} /> }}
        notifications={n.panel}
        user={{
          name: "Administrator", fullName: "Administrator",
          onProfile: () => onLog("My Profile"), onLogout: () => onLog("Log out (the app calls /api/method/logout)"),
          menuItems: [
            { id: "settings", label: { en: "My Settings", ar: "إعداداتي" }, icon: Settings, onSelect: () => onLog("My Settings (language, theme, time zone on the User)") },
            { id: "theme", label: { en: "Toggle theme", ar: "تبديل السمة" }, icon: SunMoon, onSelect: () => onLog("theme menu entry") },
          ],
        }} />
      <p className="flex items-center gap-1.5 border-t border-border px-3 py-1.5 text-[11px] text-muted-foreground" data-testid="unread"><Bell className="size-3" aria-hidden />unread: {n.unread}</p>
    </div>
  );
}

const SAMPLES: [FrappeDocField, unknown][] = [
  [{ fieldname: "estimated_cost", fieldtype: "Currency", label: "Currency (SAR)", options: "currency" }, 12500.5],
  [{ fieldname: "usd_cost", fieldtype: "Currency", label: "Currency (doc in USD)", options: "doc_currency" }, 980],
  [{ fieldname: "estimated_hours", fieldtype: "Float", label: "Float", precision: "2" }, 1234567.891],
  [{ fieldname: "visits", fieldtype: "Int", label: "Int" }, 4200],
  [{ fieldname: "discount", fieldtype: "Percent", label: "Percent" }, 12.5],
  [{ fieldname: "request_date", fieldtype: "Date", label: "Date" }, "2026-11-30"],
  [{ fieldname: "due_by", fieldtype: "Datetime", label: "Datetime" }, "2026-12-01 17:05:00"],
  [{ fieldname: "preferred_time", fieldtype: "Time", label: "Time" }, "10:30:00"],
  [{ fieldname: "duration", fieldtype: "Duration", label: "Duration" }, 93784],
];
const CURRENCIES = { SAR: { symbol: "ر.س", symbol_on_right: 1 as const, number_format: "#,###.##" }, USD: { symbol: "$", symbol_on_right: 0 as const, number_format: "#,###.##" }, EUR: { symbol: "€", symbol_on_right: 1 as const, number_format: "#.###,##" } };
const CONTEXTS: Record<"sa" | "eu" | "us", FormatContext> = {
  sa: { currency: "SAR", currencies: CURRENCIES, numberFormat: "#,###.##", dateFormat: "dd-mm-yyyy", timeFormat: "HH:mm", currencyPrecision: 2 },
  eu: { currency: "EUR", currencies: CURRENCIES, numberFormat: "#.###,##", dateFormat: "dd.mm.yyyy", timeFormat: "HH:mm:ss" },
  us: { currency: "USD", currencies: CURRENCIES, numberFormat: "#,###.##", dateFormat: "mm-dd-yyyy", timeFormat: "HH:mm", currencyPrecision: 0 },
};

function Formats() {
  const tr = useTr();
  const [k, setK] = React.useState<keyof typeof CONTEXTS>("sa");
  const ctx = CONTEXTS[k];
  const doc = { doctype: SR, name: "SR-0001", currency: ctx.currency, doc_currency: "USD" };
  return (
    <div className="space-y-3">
      <Picker legend={l("Site settings", "إعدادات الموقع")} value={k} onChange={setK} options={[
        { value: "sa", label: l("Saudi Arabia (SAR, dd-mm-yyyy)", "السعودية (ر.س، يوم-شهر-سنة)") }, { value: "eu", label: l("Europe (EUR, #.###,##)", "أوروبا (يورو)") }, { value: "us", label: l("US (USD, precision 0)", "أمريكا (دولار، دقة 0)") },
      ]} />
      <div className="overflow-x-auto rounded-xl border border-border">
        <table className="w-full text-sm" data-testid="format-table">
          <thead className="bg-muted/40 text-xs text-muted-foreground"><tr><th className="px-3 py-2 text-start">{tr(l("Field type", "نوع الحقل"))}</th><th className="px-3 py-2 text-start">{tr(l("Stored", "المخزّن"))}</th><th className="px-3 py-2 text-start">{tr(l("Shown", "المعروض"))}</th></tr></thead>
          <tbody>
            {SAMPLES.map(([df, v]) => (
              <tr key={df.fieldname} className="border-t border-border">
                <td className="px-3 py-1.5 font-mono text-xs" dir="ltr">{df.label}</td>
                <td className="px-3 py-1.5 font-mono text-xs text-muted-foreground" dir="ltr">{String(v)}</td>
                <td className="px-3 py-1.5" dir="ltr" data-field={df.fieldname}>{formatValue(v, df, doc, ctx)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function RefGlobalPage() {
  const tr = useTr();
  const site = useRefSite({}, []);
  const { log, push } = useLog();
  const { themePreference, theme } = useTheme();
  const { language, direction: dir } = useLocale();
  return (
    <div className="space-y-10">
      <SimulatedBackend />
      <Covers items={[
        ["E-02", l("Awesome bar: type \"chiller\", \"new serv\" or \"serv\" (Ctrl/⌘+G)", "شريط البحث: اكتب chiller أو new serv")],
        ["D-11", l("Bell: unread count from Notification Log; open one, Mark all as read; \"Push a notification\" (realtime)", "الجرس: غير المقروء؛ افتح إشعاراً؛ وسم الكل كمقروء")],
        ["E-03", l("User menu: My Profile, app entries (My Settings), Log out — no Desk-only admin entries", "قائمة المستخدم: ملفي، إعداداتي، الخروج")],
        ["E-04", l("Breadcrumbs: app › list › record with real links; collapse with maxItems", "مسار التنقّل")],
        ["E-05 / E-07", l("Language EN/AR (RTL/LTR) and Light / Dark / Auto in the bar", "اللغة والسمة (فاتح/داكن/تلقائي)")],
        ["E-06", l("Currency symbol / position / precision and number / date formats from the site's settings (FormatContext)", "رمز العملة وموضعها ودقتها وتنسيق الأرقام والتواريخ")],
      ]} />
      <RefProvider site={site}>
        <Section id="ref-global-topbar" title={l("Top bar: search, notifications, language, theme, user menu", "الشريط العلوي: البحث والإشعارات واللغة والسمة والمستخدم")}>
          <Example code={`const search = useFrappeGlobalSearch({ boot, onNavigate: router.push });
const notifications = useFrappeNotifications({ onOpen: (log) => router.push(notificationHref(log)) });
<Navbar title="Service Desk" search={{ slot: <GlobalSearchBar {...search} /> }} notifications={notifications.panel}
  showLanguageToggle showThemeToggle="with-auto" user={{ name, fullName, onProfile, onLogout, menuItems }} />
// AppShell takes the same props; realtime "notification" events re-read the bell`}>
            <div className="space-y-3">
              <TopBar onLog={push} />
              <div className="flex flex-wrap items-center gap-2">
                <Button size="sm" variant="outline" onClick={() => { site.notify("<b>Omar Q</b> commented on SR-0004"); site.realtime.emit("notification", {}); push("realtime notification → the bell re-reads"); }}>{tr(l("Push a notification", "أرسل إشعاراً"))}</Button>
                <span className="font-mono text-[11px] text-muted-foreground" dir="ltr" data-testid="theme-state">theme={themePreference} ({theme}) · lang={language} · dir={dir}</span>
              </div>
            </div>
          </Example>
        </Section>
      </RefProvider>
      <Section id="ref-global-breadcrumbs" title={l("Breadcrumbs", "مسار التنقّل")}>
        <Example code={`<Breadcrumbs items={[{ label: "Service Desk", href: "/desk" }, { label: "Service Requests", href: "/desk/requests" }, { label: "SR-0001" }]} onNavigate={(item, e) => { e?.preventDefault(); router.push(item.href) }} />`}>
          <Breadcrumbs items={[{ label: tr(l("Service Desk", "مكتب الخدمة")), href: "#ref-global" }, { label: tr(l("Service Requests", "طلبات الخدمة")), href: "#ref-list" }, { label: "SR-0001" }]}
            onNavigate={(item, e) => { e?.preventDefault(); push(`breadcrumb → ${String(item.href)}`); }} />
        </Example>
      </Section>
      <Section id="ref-global-formats" title={l("Numbers, currency and dates", "الأرقام والعملة والتواريخ")}
        description={l("formatValue with the site's FormatContext (from the boot: sysdefaults + enabled Currency records). Pass it once as FrappeProvider formatContext and every list, form and report formats the same way — no hard-coded SAR.", "formatValue مع FormatContext الخاص بالموقع (من الإقلاع). مرّره مرة واحدة إلى FrappeProvider فتتنسّق كل القوائم والنماذج بالطريقة نفسها — دون عملة ثابتة.")}>
        <Example code={`<FrappeProvider formatContext={{ currency: "SAR", currencies: boot.currencies, numberFormat: "#,###.##", dateFormat: "dd-mm-yyyy" }}>
formatValue(12500.5, { fieldtype: "Currency", options: "currency" }, doc, ctx)   // "12,500.50 ر.س"`}>
          <Formats />
        </Example>
      </Section>
      <Readout label={tr(l("Host callbacks:", "استدعاءات المضيف:"))}>{log.length ? log.join("\n") : "—"}</Readout>
    </div>
  );
}
