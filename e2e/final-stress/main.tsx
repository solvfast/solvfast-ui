/* 0.11.0 final acceptance (CORE) — stress page: CORE components under long EN/AR text, long URLs / emails, large numbers,
 * empty / error / loading states, read-only and unauthorized-action variants. ?lang=ar&theme=dark. Every block is a
 * `.p-6` section with a data-stress id, so e2e/final-stress.mjs checks all of its controls under the coarse rule. */
import * as React from "react";
import { createRoot } from "react-dom/client";
import "./index.css";
import "../../styles/glass.css";
import { Bar, BarChart, CartesianGrid, XAxis } from "recharts";
import { BarChart3, Plus, Share2, Trash2 } from "lucide-react";
import {
  Alert, AlertDescription, AlertTitle, AttachInput, Badge, Button, DataGrid, DateField, DateTimeField, DurationInput, EmptyState,
  FileDropzone, IconStatCard, Input, Label, LinkInput, NumberInput, PageHeader, ReadOnlyValue, RichTextEditor, SchedulingCalendar,
  Skeleton, StatCard, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, Tabs, TabsContent, TabsList, TabsTrigger,
  TagInput, Textarea, ThemeProvider, TimeInput, useLocale, type HeaderAction,
} from "@ui";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@ui/chart";
import { Toaster, toast } from "@ui/toast";

const q = new URLSearchParams(location.search);
const LANG = (q.get("lang") === "ar" ? "ar" : "en") as "en" | "ar";
const THEME = q.get("theme") === "dark" ? "dark" : "light";

const URL_LONG = "https://example.com/very/long/path/that/keeps/going/and/going/without/any/break/at/all/document-attachment-final-version-2026-12-03.pdf?download=1&token=abcdefghijklmnopqrstuvwxyz0123456789";
const EMAIL_LONG = "abdulrahman.alqahtani.customer.success.department@very-long-subdomain.example-company.com.sa";
const T = (en: string, ar: string) => (LANG === "ar" ? ar : en);
const TITLE = T("Quarterly maintenance agreement for the northern region distribution centres and all associated facilities",
  "اتفاقية الصيانة الربعية لمراكز التوزيع في المنطقة الشمالية وجميع المرافق المرتبطة بها والملحقات التابعة لها");
const noop = () => {};

function Block({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-card" data-stress={id} id={`stress-${id}`}>
      <h2 className="border-b border-border px-4 py-2 text-sm font-semibold">{title}</h2>
      <div className="p-6 space-y-4">{children}</div>
    </section>
  );
}

const chartConfig = { a: { label: T("Opened", "مفتوحة"), color: "hsl(var(--primary))" }, b: { label: T("Closed", "مغلقة"), color: "hsl(var(--brand-sky))" } } satisfies ChartConfig;
const chartData = [{ m: "Jan", a: 1823456, b: 912345 }, { m: "Feb", a: 3012345, b: 2112345 }, { m: "Mar", a: 2312345, b: 1412345 }];

function Page() {
  const { t } = useLocale();
  const [tags, setTags] = React.useState([EMAIL_LONG, "khaled@example.com", T("A very long tag label that keeps going", "وسم طويل جدًا يستمر بلا توقف")]);
  const [num, setNum] = React.useState<number | null>(123456789012.45);
  const [date, setDate] = React.useState("2026-12-03");
  const [dt, setDt] = React.useState("2026-12-03T09:30");
  const [time, setTime] = React.useState<string | null>("09:30:00");
  const [dur, setDur] = React.useState<number | null>(93784);
  const [link, setLink] = React.useState<string | null>(EMAIL_LONG);
  const [html, setHtml] = React.useState(`<p>${T("See", "انظر")} <a href="${URL_LONG}">${URL_LONG}</a></p>`);
  const [rows, setRows] = React.useState([{ id: "1", v: URL_LONG, w: EMAIL_LONG }, { id: "2", v: TITLE, w: "9,999,999,999.99" }]);
  React.useEffect(() => { toast(T("Saved: ", "تم الحفظ: ") + TITLE + " " + URL_LONG, { duration: Infinity }); }, []);
  const denied: HeaderAction[] = [{ id: "del", label: T("Delete", "حذف"), icon: Trash2, onSelect: noop, permitted: false }, { id: "share", label: T("Share", "مشاركة"), icon: Share2, onSelect: noop, permitted: false }];
  const allowed: HeaderAction[] = [{ id: "share", label: T("Share", "مشاركة"), icon: Share2, onSelect: noop, permitted: true }, { id: "dup", label: T("Duplicate", "تكرار"), onSelect: noop }, ...denied];
  const cols = [
    { key: "v", label: T("A long column label for the value", "عنوان عمود طويل للقيمة"), renderCell: (r: { v: string }) => r.v, renderEditor: (r: { id: string; v: string }) => <Input defaultValue={r.v} aria-label="v" /> },
    { key: "w", label: T("Email / amount", "البريد / المبلغ"), renderCell: (r: { w: string }) => r.w },
  ];
  return (
    <div className="mx-auto max-w-6xl space-y-6 p-3 md:p-6">
      <Block id="header-denied" title="PageHeader — every action unauthorized (zero authorized actions)">
        <div data-sf-stress-header=""><PageHeader title={TITLE} back={{ fallbackHref: "#" }} primaryAction={{ label: T("Save", "حفظ"), onSelect: noop, permitted: false }} secondaryActions={denied} meta={<Badge>{T("Status: Open", "الحالة: مفتوحة")}</Badge>} /></div>
      </Block>
      <Block id="header-mixed" title="PageHeader — some actions authorized">
        <PageHeader title={TITLE} back={{ fallbackHref: "#" }} primaryAction={{ label: T("New", "جديد"), icon: Plus, onSelect: noop, permitted: true }} secondaryActions={allowed} meta={<div className="flex flex-wrap gap-1"><Badge>{T("Phase: Review", "المرحلة: مراجعة")}</Badge><Badge variant="secondary">{T("Priority: Urgent", "الأولوية: عاجلة")}</Badge><Badge variant="outline">{EMAIL_LONG}</Badge></div>} />
      </Block>
      <Block id="tabs" title="Tabs — long labels">
        <Tabs defaultValue="a">
          <TabsList>{["a", "b", "c", "d", "e"].map((k) => <TabsTrigger key={k} value={k}>{T(`Long tab label number ${k}`, `عنوان تبويب طويل رقم ${k}`)}</TabsTrigger>)}</TabsList>
          {["a", "b", "c", "d", "e"].map((k) => <TabsContent key={k} value={k}>{TITLE}</TabsContent>)}
        </Tabs>
      </Block>
      <Block id="fields" title="Field controls — long labels and values">
        <div className="grid gap-4 md:grid-cols-2">
          <div className="grid gap-1.5"><Label htmlFor="s-url">{T("Website address of the customer's main office and regional branches", "عنوان الموقع الإلكتروني للمكتب الرئيسي للعميل وفروعه الإقليمية")}</Label><Input id="s-url" defaultValue={URL_LONG} /></div>
          <div className="grid gap-1.5"><Label htmlFor="s-email">Email</Label><Input id="s-email" type="email" defaultValue={EMAIL_LONG} /></div>
          <div className="grid gap-1.5"><Label htmlFor="s-num">{T("Amount", "المبلغ")}</Label><NumberInput id="s-num" value={num} onChange={setNum} /></div>
          <div className="grid gap-1.5"><Label htmlFor="s-date">{T("Date", "التاريخ")}</Label><DateField id="s-date" value={date} onChange={setDate} /></div>
          <div className="grid gap-1.5"><Label htmlFor="s-dt">{T("Date and time", "التاريخ والوقت")}</Label><DateTimeField id="s-dt" value={dt} onChange={setDt} /></div>
          <div className="grid gap-1.5"><Label htmlFor="s-time">{T("Time", "الوقت")}</Label><TimeInput id="s-time" value={time} onChange={setTime} /></div>
          <div className="grid gap-1.5"><Label htmlFor="s-dur">{T("Duration", "المدة")}</Label><DurationInput id="s-dur" value={dur} onChange={setDur} /></div>
          <div className="grid gap-1.5"><Label htmlFor="s-link">{T("Contact", "جهة الاتصال")}</Label><LinkInput id="s-link" value={link} onChange={(v) => setLink(v)} search={async () => [{ value: EMAIL_LONG, label: EMAIL_LONG, description: URL_LONG }]} /></div>
          <div className="grid gap-1.5 md:col-span-2"><Label>{T("Assigned to", "مسند إلى")}</Label><TagInput value={tags} onChange={setTags} itemHref={(v) => `#${v}`} /></div>
          <div className="grid gap-1.5 md:col-span-2"><Label htmlFor="s-ta">{T("Notes", "ملاحظات")}</Label><Textarea id="s-ta" defaultValue={URL_LONG + " " + TITLE} /></div>
          <div className="grid gap-1.5 md:col-span-2"><Label>{T("Read-only link", "رابط للقراءة فقط")}</Label><ReadOnlyValue value={URL_LONG} href={URL_LONG} /></div>
          <div className="grid gap-1.5 md:col-span-2"><Label>{T("Attachment", "المرفق")}</Label><AttachInput value={URL_LONG} onAttach={noop} onClear={noop} onReload={noop} /></div>
          <div className="grid gap-1.5 md:col-span-2"><Label>{T("Upload", "رفع")}</Label><FileDropzone multiple /></div>
        </div>
      </Block>
      <Block id="rte" title="Rich text editor — long URL">
        <RichTextEditor value={html} onChange={setHtml} />
      </Block>
      <Block id="grid" title="DataGrid — long values, editable and read-only">
        <DataGrid rows={rows} getRowKey={(r) => r.id} columns={cols} label="g1" onAddRow={() => setRows((r) => [...r, { id: String(r.length + 1), v: "", w: "" }])} onDeleteRows={noop} onInsertRow={noop} onMoveRow={noop} />
        <DataGrid rows={rows} getRowKey={(r) => r.id} columns={cols} label="g2" editable={false} onAddRow={noop} onDeleteRows={noop} />
      </Block>
      <Block id="table" title="Table — many columns (internal scroll)">
        <div className="overflow-x-auto"><Table><TableHeader><TableRow>{Array.from({ length: 9 }, (_, i) => <TableHead key={i}>{T(`Column ${i + 1}`, `العمود ${i + 1}`)}</TableHead>)}</TableRow></TableHeader>
          <TableBody>{[0, 1].map((r) => <TableRow key={r}>{Array.from({ length: 9 }, (_, i) => <TableCell key={i}>{i === 0 ? EMAIL_LONG : "9,999,999.99"}</TableCell>)}</TableRow>)}</TableBody></Table></div>
      </Block>
      <Block id="stats" title="Stat cards — large numbers and states">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
          <IconStatCard label={{ en: "Outstanding receivables across all regional branches", ar: "الذمم المدينة المستحقة في جميع الفروع الإقليمية" }} value={"SAR 12,345,678,901.99"} icon={BarChart3} trend={{ value: "+1,234.5%", direction: "up" }} />
          <StatCard label={{ en: "Open", ar: "مفتوحة" }} value={9876543210} trend={{ value: "-12%", direction: "down" }} />
          <StatCard label={{ en: "Loading", ar: "تحميل" }} value={0} state="loading" />
          <StatCard label={{ en: "Empty", ar: "فارغة" }} value={0} state="empty" />
          <StatCard label={{ en: "Error", ar: "خطأ" }} value={0} state="error" />
        </div>
        <ChartContainer config={chartConfig} className="h-64 w-full">
          <BarChart data={chartData} accessibilityLayer><CartesianGrid vertical={false} /><XAxis dataKey="m" tickLine={false} axisLine={false} />
            <ChartTooltip content={<ChartTooltipContent />} /><Bar dataKey="a" fill="var(--color-a)" radius={4} /><Bar dataKey="b" fill="var(--color-b)" radius={4} /></BarChart>
        </ChartContainer>
      </Block>
      <Block id="states" title="Empty / error / loading">
        <EmptyState title={{ en: "No records match these filters and this very long explanation", ar: "لا توجد سجلات تطابق عوامل التصفية هذه وهذا الشرح الطويل جدًا" }} description={URL_LONG} />
        <Alert variant="destructive"><AlertTitle>{T("Could not load", "تعذّر التحميل")}</AlertTitle><AlertDescription>{URL_LONG}</AlertDescription></Alert>
        <div className="space-y-2"><Skeleton className="h-6 w-full" /><Skeleton className="h-6 w-2/3" /></div>
        <Button onClick={() => toast(TITLE)}>{t("close")}</Button>
      </Block>
      <Block id="schedule" title="SchedulingCalendar">
        <SchedulingCalendar guests={[{ key: "a", label: EMAIL_LONG, color: "#512195" }, { key: "b", label: T("Khaled", "خالد"), color: "#0ea5e9" }]}
          events={[{ id: "1", guestKey: "a", start: "2026-12-03 09:00", end: "2026-12-03 10:30", title: TITLE }, { id: "2", guestKey: "b", start: "2026-12-04 13:00", end: "2026-12-04 14:00" }]}
          proposal={{ start: new Date(2026, 11, 3, 11, 0), end: new Date(2026, 11, 3, 12, 0) }} onProposalChange={noop} date={new Date(2026, 11, 3)} />
      </Block>
    </div>
  );
}

createRoot(document.getElementById("root")!).render(
  <ThemeProvider storageKeys={null} defaultTheme={THEME} defaultLanguage={LANG}>
    <Page />
    <Toaster />
  </ThemeProvider>,
);
