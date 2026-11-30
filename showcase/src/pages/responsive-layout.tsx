/**
 * R3 RESPLAYOUT (TASK-2026-03241) — phone layouts of the real exported components, for the responsive matrix
 * (e2e/responsive-matrix.mjs) and for review at 360–430 px. Open the page at a phone width (or the browser's device mode):
 * every component switches at 768 px (lib/breakpoints.ts), exactly where Tailwind's `md:` does.
 * Sections: headers (Back · title · primary · ⋯), overlays (bottom sheets, full screen, opt-out, pickers, menus, selects),
 * dashboard (stat cards + charts). The record page and child tables are the existing #record-page-crm / #frappe-forms
 * demos — their components carry the phone layout themselves. No backend.
 */
import * as React from "react";
import { BarChart3, CalendarPlus, Download, FileText, MoreHorizontal, Paperclip, Pencil, PhoneCall, Plus, Save, Share2, StickyNote, Trash2, Users } from "lucide-react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger, Button, DateField, DateTimeField, Dialog, DialogClose, DialogContent,
  DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger, DropdownMenu, DropdownMenuContent, DropdownMenuItem,
  DropdownMenuTrigger, IconStatCard, Input, Label, PageHeader, RecordHeaderCard, RecordQuickAction, RecordQuickActionMenu, RecordToolbar, StatusBadge, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Sheet,
  SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle, SheetTrigger, Textarea, type HeaderAction,
} from "@ui";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@ui/chart";
import { Bar, BarChart, CartesianGrid, XAxis } from "recharts";
import { Example, Section } from "../doc/Doc";
import { l, useTr } from "../i18n";

/* ── Headers ─────────────────────────────────────────────────────────────────────────────────────────────────────── */

export function ResponsiveHeadersPage() {
  const tr = useTr();
  const [last, setLast] = React.useState("—");
  const act = (label: string): HeaderAction["onSelect"] => () => setLast(label);
  const secondary: HeaderAction[] = [
    { id: "share", label: tr(l("Share", "مشاركة")), icon: Share2, onSelect: act("share") },
    { id: "export", label: tr(l("Export", "تصدير")), icon: Download, onSelect: act("export") },
    { id: "delete", label: tr(l("Delete", "حذف")), icon: Trash2, destructive: true, separatorBefore: true, onSelect: act("delete") },
  ];
  return (
    <div className="space-y-12">
      <Section title={l("Page header on a phone", "رأس الصفحة على الهاتف")}
        description={l("One line below 768 px: Back (only when there is somewhere to go back to — a fallbackHref here), the title truncated with the full title as its tooltip and accessible name, the primary action kept visible, the other actions in ⋯. From 768 px: the rc.3 layout, the secondary actions as buttons.",
          "سطر واحد تحت 768 بكسل: رجوع (فقط عند وجود وجهة — fallbackHref هنا)، والعنوان مختصرًا مع العنوان الكامل تلميحًا واسمًا مقروءًا، والإجراء الرئيسي ظاهرًا، وبقية الإجراءات في ⋯. من 768 بكسل: تخطيط rc.3 والإجراءات الثانوية أزرارًا.")}>
        <Example code={`<PageHeader title="Quarterly vendor onboarding review — Riyadh" back={{ fallbackHref: "#overview" }}
  primaryAction={{ label: "New", icon: Plus, onSelect }}
  secondaryActions={[{ label: "Share", icon: Share2, onSelect }, { label: "Delete", destructive: true, onSelect }]} />`}>
          <div data-testid="resp-page-header" className="-m-6">
            <PageHeader title={l("Quarterly vendor onboarding review — Riyadh region", "مراجعة تأهيل الموردين الفصلية — منطقة الرياض")}
              subtitle={tr(l("Procurement · 14 open items", "المشتريات · 14 عنصرًا مفتوحًا"))}
              back={{ fallbackHref: "#overview" }}
              primaryAction={{ id: "new", label: tr(l("New item", "عنصر جديد")), icon: Plus, onSelect: act("new") }}
              secondaryActions={secondary} />
          </div>
          <p className="mt-4 text-xs text-muted-foreground" data-testid="resp-last-action">{tr(l("Last action:", "آخر إجراء:"))} {last}</p>
        </Example>
        <Example title={l("A record toolbar (an app's own record layout)", "شريط أدوات السجل (تخطيط سجل خاص بالتطبيق)")}
          code={`<RecordToolbar back={{ label: "Back to Leads", onClick }} actions={<><Button>Save</Button><StatusBadge … /><Button aria-label="More">⋯</Button></>} />`}>
          {/* The CRM Lead page's case (COMPAT, rc4-int 5ad9d6f): a long Back label + Save + a status chip, in Arabic at 390 px */}
          <div className="-m-6 p-3" data-testid="resp-record-toolbar">
            <RecordToolbar back={{ label: tr(l("Back to Leads", "العودة إلى العملاء المحتملين")), onClick: () => setLast("back") }}
              actions={<>
                <Button size="sm"><Save className="h-4 w-4" aria-hidden />{tr(l("Save", "حفظ"))}</Button>
                <StatusBadge label={tr(l("Phase: Open", "المرحلة: مفتوحة"))} tone="info" />
                <Button size="icon-sm" variant="outline" aria-label={tr(l("More", "المزيد"))}><MoreHorizontal className="h-4 w-4" aria-hidden /></Button>
              </>} />
          </div>
        </Example>
        <Example title={l("Record header with quick actions", "رأس السجل مع الإجراءات السريعة")}
          code={`<RecordHeaderCard title="…" name="CONT-00001" actions={<><RecordQuickAction … /><RecordQuickActionMenu … /><RecordQuickAction … /><RecordQuickActionMenu variant="more" … /></>} />`}>
          {/* ServeFast's Contact record (COMPAT int-r3, 390 px): Meeting / Note / More were cut at the card's edge */}
          <div className="-m-6 space-y-4 p-3" data-testid="resp-record-header">
            {(["default", "page"] as const).map((variant) => (
              <RecordHeaderCard key={variant} variant={variant} avatar={<FileText className="h-6 w-6" />} name="CONT-00001"
                title={tr(l("Fatima Al-Juhani — Riyadh Hospitality Group", "فاطمة الجهني — مجموعة الرياض للضيافة"))}
                facts={[{ text: tr(l("Head of Accounts", "مديرة الحسابات الرئيسية")) }]}
                actions={<>
                  <RecordQuickAction icon={PhoneCall} label={tr(l("Log Call", "تسجيل مكالمة"))} onClick={() => setLast("call")} />
                  <RecordQuickActionMenu icon={CalendarPlus} label={tr(l("Meeting", "اجتماع"))} items={[{ label: tr(l("Schedule meeting", "جدولة اجتماع")), onSelect: () => setLast("meeting") }]} />
                  <RecordQuickAction icon={StickyNote} label={tr(l("Note", "ملاحظة"))} onClick={() => setLast("note")} />
                  <RecordQuickActionMenu variant="more" label={tr(l("More", "المزيد"))} items={[{ label: tr(l("Attachment", "رفع ملف")), icon: Paperclip, onSelect: () => setLast("attach") }]} />
                </>} />
            ))}
          </div>
        </Example>
        <Example title={l("A header with a plain actions node (rc.3 API)", "رأس بعقدة إجراءات عادية (واجهة rc.3)")} code={`<PageHeader title="Contacts" actions={<><Button>…</Button><Button>…</Button></>} />`}>
          <div className="-m-6">
            <PageHeader title={l("Contacts", "جهات الاتصال")} onBack={() => setLast("back")}
              actions={<><Button size="sm" variant="outline"><Users className="h-4 w-4" />{tr(l("Team", "الفريق"))}</Button><Button size="sm"><Plus className="h-4 w-4" />{tr(l("New", "جديد"))}</Button></>} />
          </div>
        </Example>
      </Section>
    </div>
  );
}

/* ── Overlays ────────────────────────────────────────────────────────────────────────────────────────────────────── */

function DialogDemo({ phone, label, testid, tall }: { phone?: "sheet" | "fullscreen" | "dialog"; label: string; testid: string; tall?: boolean }) {
  const tr = useTr();
  return (
    <Dialog>
      <DialogTrigger asChild><Button variant="outline" data-testid={testid}>{label}</Button></DialogTrigger>
      <DialogContent phone={phone} className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{tr(l("Edit contact", "تعديل جهة الاتصال"))}</DialogTitle>
          <DialogDescription>{tr(l("Changes are saved when you press Save.", "تُحفظ التغييرات عند الضغط على حفظ."))}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3">
          {(tall ? ["name", "email", "phone", "company", "city", "notes1", "notes2", "notes3"] : ["name", "email"]).map((f) => (
            <div key={f} className="grid gap-1.5"><Label htmlFor={`${testid}-${f}`}>{f}</Label><Input id={`${testid}-${f}`} /></div>
          ))}
        </div>
        <DialogFooter className="gap-2">
          <DialogClose asChild><Button variant="outline">{tr(l("Cancel", "إلغاء"))}</Button></DialogClose>
          <DialogClose asChild><Button>{tr(l("Save", "حفظ"))}</Button></DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function ResponsiveOverlaysPage() {
  const tr = useTr();
  const [date, setDate] = React.useState("2026-10-17");
  const [dt, setDt] = React.useState("2026-10-17T09:30");
  return (
    <div className="space-y-12">
      <Section title={l("Dialogs on a phone", "الحوارات على الهاتف")}
        description={l("Below 768 px a dialog is a bottom sheet: drag handle, rounded top, safe-area padding, its own scroll, above the virtual keyboard; drag it down to close. `phone=\"fullscreen\"` takes the screen; `phone=\"dialog\"` keeps the centred dialog. Focus is trapped and returns to the opener; Escape and the 44 px × close it.",
          "تحت 768 بكسل يصبح الحوار لوحة سفلية: مقبض سحب وزوايا علوية مستديرة وهامش المنطقة الآمنة وتمرير داخلي وفوق لوحة المفاتيح؛ اسحبه للأسفل لإغلاقه. ‏phone=\"fullscreen\" يملأ الشاشة؛ ‏phone=\"dialog\" يُبقي الحوار في الوسط. يبقى التركيز داخله ويعود إلى الزر الذي فتحه؛ Escape وزر × بحجم 44 بكسل يغلقانه.")}>
        <Example center code={`<DialogContent>…</DialogContent>                 // phone: bottom sheet (default)
<DialogContent phone="fullscreen">…</DialogContent>
<DialogContent phone="dialog">…</DialogContent>    // rc.3 centred dialog`}>
          <DialogDemo label={tr(l("Bottom sheet", "لوحة سفلية"))} testid="resp-dialog-sheet" />
          <DialogDemo label={tr(l("Tall form", "نموذج طويل"))} testid="resp-dialog-tall" tall />
          <DialogDemo label={tr(l("Full screen", "ملء الشاشة"))} testid="resp-dialog-full" phone="fullscreen" tall />
          <DialogDemo label={tr(l("Centred (opt-out)", "في الوسط (استثناء)"))} testid="resp-dialog-centred" phone="dialog" />
          <AlertDialog>
            <AlertDialogTrigger asChild><Button variant="destructive" data-testid="resp-alert"><Trash2 className="h-4 w-4" />{tr(l("Delete", "حذف"))}</Button></AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>{tr(l("Delete this contact?", "حذف جهة الاتصال هذه؟"))}</AlertDialogTitle>
                <AlertDialogDescription>{tr(l("This cannot be undone.", "لا يمكن التراجع عن ذلك."))}</AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>{tr(l("Cancel", "إلغاء"))}</AlertDialogCancel>
                <AlertDialogAction>{tr(l("Delete", "حذف"))}</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </Example>
      </Section>

      <Section title={l("Side panel → bottom sheet", "اللوحة الجانبية ← لوحة سفلية")}
        description={l("`side=\"right\" phoneSide=\"bottom\"`: a side panel on tablet / desktop, a bottom sheet on a phone (e.g. list filters). Type in the note: the sheet stays above the keyboard.",
          "‏side=\"right\" phoneSide=\"bottom\": لوحة جانبية على الجهاز اللوحي وسطح المكتب، ولوحة سفلية على الهاتف (مثل عوامل تصفية القائمة). اكتب في الملاحظة: تبقى اللوحة فوق لوحة المفاتيح.")}>
        <Example center code={`<SheetContent side="right" phoneSide="bottom">…</SheetContent>`}>
          <Sheet>
            <SheetTrigger asChild><Button variant="outline" data-testid="resp-sheet">{tr(l("Filters", "عوامل التصفية"))}</Button></SheetTrigger>
            <SheetContent side="right" phoneSide="bottom">
              <SheetHeader>
                <SheetTitle>{tr(l("Filters", "عوامل التصفية"))}</SheetTitle>
                <SheetDescription>{tr(l("Narrow the list.", "ضيّق القائمة."))}</SheetDescription>
              </SheetHeader>
              <div className="grid gap-3 py-4">
                <div className="grid gap-1.5"><Label htmlFor="resp-sheet-owner">{tr(l("Owner", "المالك"))}</Label><Input id="resp-sheet-owner" /></div>
                <div className="grid gap-1.5"><Label htmlFor="resp-sheet-note">{tr(l("Note", "ملاحظة"))}</Label><Textarea id="resp-sheet-note" rows={3} /></div>
              </div>
              <SheetFooter><Button>{tr(l("Apply", "تطبيق"))}</Button></SheetFooter>
            </SheetContent>
          </Sheet>
        </Example>
      </Section>

      <Section title={l("Pickers, menus and selects", "المنتقيات والقوائم والقوائم المنسدلة")}
        description={l("On a touch screen every option, day and item is at least 44 × 44 px; menus keep 8 px from the screen edge and are never wider than the screen.",
          "على شاشة اللمس لا يقل أي خيار أو يوم أو عنصر عن 44 × 44 بكسل؛ تبقى القوائم على بعد 8 بكسل من حافة الشاشة ولا تتجاوز عرضها.")}>
        <Example code={`<DateField value={date} onChange={setDate} />  <Select>…</Select>  <DropdownMenu>…</DropdownMenu>`}>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid gap-1.5"><Label htmlFor="resp-date">{tr(l("Due date", "تاريخ الاستحقاق"))}</Label><DateField id="resp-date" value={date} onChange={setDate} /></div>
            <div className="grid gap-1.5"><Label htmlFor="resp-dt">{tr(l("Visit", "الزيارة"))}</Label><DateTimeField id="resp-dt" value={dt} onChange={setDt} /></div>
            <div className="grid gap-1.5">
              <Label htmlFor="resp-select">{tr(l("Priority", "الأولوية"))}</Label>
              <Select defaultValue="medium">
                <SelectTrigger id="resp-select" data-testid="resp-select"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {["low", "medium", "high", "urgent"].map((v) => <SelectItem key={v} value={v}>{v}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-end justify-end">
              <DropdownMenu>
                <DropdownMenuTrigger asChild><Button variant="outline" data-testid="resp-menu"><Pencil className="h-4 w-4" />{tr(l("Edit", "تعديل"))}</Button></DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem>{tr(l("Rename", "إعادة التسمية"))}</DropdownMenuItem>
                  <DropdownMenuItem>{tr(l("Duplicate", "تكرار"))}</DropdownMenuItem>
                  <DropdownMenuItem className="text-destructive">{tr(l("Delete", "حذف"))}</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </Example>
      </Section>
    </div>
  );
}

/* ── Dashboard ───────────────────────────────────────────────────────────────────────────────────────────────────── */

const chartConfig = { opened: { label: "Opened", color: "hsl(var(--primary))" }, closed: { label: "Closed", color: "hsl(var(--brand-sky))" } } satisfies ChartConfig;
const chartData = [{ m: "Jan", opened: 18, closed: 9 }, { m: "Feb", opened: 30, closed: 21 }, { m: "Mar", opened: 23, closed: 14 }, { m: "Apr", opened: 11, closed: 20 }, { m: "May", opened: 26, closed: 17 }, { m: "Jun", opened: 31, closed: 28 }];

export function ResponsiveDashboardPage() {
  const tr = useTr();
  return (
    <div className="space-y-12">
      <Section title={l("Workspace on a phone", "مساحة العمل على الهاتف")}
        description={l("Cards stack (one column on a phone, two on a tablet, four on desktop); charts fit their card; metrics stay readable.",
          "تتراص البطاقات (عمود على الهاتف، عمودان على الجهاز اللوحي، أربعة على سطح المكتب)؛ وتتسع الرسوم لبطاقاتها؛ وتبقى الأرقام مقروءة.")}>
        <Example code={`<div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4"><IconStatCard … /></div>
<ChartContainer config={config} className="h-64 w-full">…</ChartContainer>`}>
          <div className="space-y-6" data-testid="resp-dashboard">
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
              <IconStatCard label={tr(l("Open tickets", "التذاكر المفتوحة"))} value={128} icon={BarChart3} />
              <IconStatCard label={tr(l("Due today", "مستحقة اليوم"))} value={14} icon={BarChart3} />
              <IconStatCard label={tr(l("At risk", "معرّضة للخطر"))} value={6} icon={BarChart3} />
              <IconStatCard label={tr(l("Closed this week", "أُغلقت هذا الأسبوع"))} value={73} icon={BarChart3} />
            </div>
            <ChartContainer config={chartConfig} className="h-64 w-full">
              <BarChart data={chartData} accessibilityLayer>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="m" tickLine={false} axisLine={false} />
                <ChartTooltip content={<ChartTooltipContent />} />
                <Bar dataKey="opened" fill="var(--color-opened)" radius={4} />
                <Bar dataKey="closed" fill="var(--color-closed)" radius={4} />
              </BarChart>
            </ChartContainer>
          </div>
        </Example>
      </Section>
    </div>
  );
}
