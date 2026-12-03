/** The App shell page's live demo, full screen (#/demo/app-shell): Sear's shell configuration (the playground's
 *  demo/sear-demo.ts) through the package's AppShell. Navigation inside Sear Studio changes the page; anything that
 *  would leave the app is shown instead of followed. `#/demo/app-shell/page-header` adds a PageHeader to the page:
 *  its title becomes the top bar's title (0.3.0). `#/demo/app-shell/breadcrumbs` (0.11.0, merged dev.7 + dev.13) turns
 *  on the shell's breadcrumbs — the menu path before the title, and a record's own title as the last step through
 *  `useShellCrumb` — and the site's assistant (`AssistantLauncher`, a same-origin panel page: `#/demo/assistant-panel`).
 *  On a phone the bar stays one line: no trail, and Back goes to the trail's last step. */
import * as React from "react";
import { ArrowLeft } from "lucide-react";
import { AppShell, Button, PageHeader, StatusDot, useLocale, useShellCrumb } from "@ui";
import { BASE, BRAND, NAV_ITEMS, SWITCHER_SECTIONS, seedNotifications, workspaceLogo } from "../../../playground/src/demo/sear-demo";
import { ShellPage } from "../../../playground/src/showcase/ShellPage";

/** A record page publishing its own title as the trail's last step. */
function DemoRecord({ isRTL, onClose }: { isRTL: boolean; onClose: () => void }) {
  const title = isRTL ? "ساعات رمضان" : "Ramadan hours";
  useShellCrumb(title);
  return (
    <div className="space-y-2 px-6 py-4 md:px-8" data-demo-record="">
      <p className="text-sm">{isRTL ? "سجل: يظهر عنوانه آخر خطوة في مسار التنقّل." : "A record: its title is the trail's last step."}</p>
      <Button size="sm" variant="outline" onClick={onClose}>{isRTL ? "إغلاق السجل" : "Close the record"}</Button>
    </div>
  );
}

export default function AppShellDemo() {
  const { isRTL } = useLocale();
  const crumbs = location.hash.includes("breadcrumbs");
  // `…/breadcrumbs/nested` opens on a nested page (full screen / the smoke test). Embedded, it opens on Overview: the
  // sidebar scrolls a nested active item into view, which would scroll the showcase page around the frame.
  const [path, setPath] = React.useState(location.hash.includes("breadcrumbs/nested") ? `${BASE}/calendars/working_hours` : `${BASE}/overview`);
  const [record, setRecord] = React.useState(false);
  const [left, setLeft] = React.useState("");
  const [items, setItems] = React.useState(() => seedNotifications());
  const navigate = (href: string) => (href.startsWith(BASE) ? (setPath(href), setLeft(""), setRecord(false)) : setLeft(href));
  const withHeader = location.hash.includes("page-header");
  return (
    <AppShell
      brand={BRAND}
      items={NAV_ITEMS}
      currentPath={path}
      onNavigate={navigate}
      switcher={{ sections: SWITCHER_SECTIONS, currentAppId: "sear-studio", home: { href: "/workspace" }, exit: { href: "/workspace", iconSrc: workspaceLogo } }}
      notifications={{
        items,
        onItemClick: (n) => setItems((xs) => xs.map((x) => (x.id === n.id ? { ...x, read: true } : x))),
        onMarkAllRead: () => setItems((xs) => xs.map((x) => ({ ...x, read: true }))),
      }}
      mobile={{ exit: { href: "/workspace" } }}
      collapsedStorageKey={null}
      {...(crumbs ? {
        breadcrumbs: true,
        assistant: { url: `${location.pathname}#/demo/assistant-panel`, label: { en: "Assistant (demo)", ar: "المساعد (تجريبي)" } },
      } : {})}
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-border px-6 py-2 text-xs text-muted-foreground md:px-8">
        <a href="#app-shell" target="_top" className="inline-flex items-center gap-1.5 font-medium text-primary hover:underline">
          <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />{isRTL ? "العودة إلى المكوّنات" : "Back to the components"}
        </a>
        <span dir="ltr" className="font-mono">currentPath: {path}</span>
        {left && <span dir="ltr" className="font-mono">onNavigate("{left}") — {isRTL ? "يغادر التطبيق؛ يقرّر التطبيق المضيف" : "leaves the app; the host app decides"}</span>}
      </div>
      {withHeader && (
        <PageHeader
          title={{ en: "Website redesign", ar: "إعادة تصميم الموقع" }}
          subtitle="PRJ-0042"
          meta={<StatusDot tone="success" label={isRTL ? "على المسار" : "On track"} />}
          actions={<Button size="sm" variant="outline">{isRTL ? "مشاركة" : "Share"}</Button>}
          onBack={() => navigate(`${BASE}/overview`)}
        />
      )}
      {crumbs && (record
        ? <DemoRecord isRTL={isRTL} onClose={() => setRecord(false)} />
        : (
          <div className="px-6 py-4 md:px-8">
            <Button size="sm" variant="outline" onClick={() => setRecord(true)} data-demo-open-record="">{isRTL ? "فتح سجل" : "Open a record"}</Button>
          </div>
        ))}
      <ShellPage isAr={isRTL} />
    </AppShell>
  );
}
