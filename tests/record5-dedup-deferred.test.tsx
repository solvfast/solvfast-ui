/**
 * 0.12.0-record.5 (record stream, second pass) — the dedup rows deferred in the first pass, consolidated. Each test is a
 * characterization: the frozen former copy (verbatim from the commit before the consolidation) against the one
 * implementation that replaced it. Where the markup is byte-identical the rendered result is identical by construction
 * (the same markup under the same stylesheet in every viewport, theme and direction); where it is not, the visual
 * rows say what differs and why, and a visible difference left for the owner is recorded in docs/record5/ledger-record.tsv.
 */
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { cn } from "../src/lib/cn";
import { Avatar, AvatarFallback, AvatarImage } from "../src/primitives/avatar";
import { initials } from "../src/record/format";

const html = (n: React.ReactElement) => renderToStaticMarkup(n);

describe("R5.dd — deferred dedup rows, consolidated", () => {
  it("R5.dd.4 UserAvatar: one implementation for ShareDialog, AssignDialog (h-6) and AssigneeGroup (h-7), same markup", async () => {
    const { UserAvatar } = await import("../src/record/UserAvatar");
    // frozen copy (ShareDialog.tsx:87 / AssignDialog.tsx:102 = h-6; AssigneeGroup.tsx:38 = h-7)
    const Old = ({ name, image, className, h }: { name: string; image?: string | null; className?: string; h: 6 | 7 }) => (
      <Avatar aria-hidden className={cn(h === 7 ? "h-7 w-7 text-[10px]" : "h-6 w-6 text-[10px]", className)}>
        {image ? <AvatarImage src={image} alt="" /> : null}
        <AvatarFallback>{initials(name)}</AvatarFallback>
      </Avatar>
    );
    for (const h of [6, 7] as const)
      for (const image of [undefined, null, "/files/a.png"])
        for (const className of [undefined, "h-5 w-5", "ring-2 ring-background", "h-5 w-5 shrink-0"])
          for (const name of ["Ada Lovelace", "سارة أحمد", "x"])
            expect(html(<UserAvatar name={name} image={image} className={className} {...(h === 7 ? { size: 7 as const } : {})} />)).toBe(html(<Old name={name} image={image} className={className} h={h} />));
  });

  it("R5.dd.99 workflowFromMeta: the client's public shape is the record parser over the raw rows — old keys kept, values the same", async () => {
    const { workflowFromMeta: clientWf } = await import("../src/frappe/client");
    const { workflowFromMeta: recordWf } = await import("../src/frappe/record/workflow");
    const arr = (v: unknown) => (Array.isArray(v) ? v : []) as Record<string, unknown>[];
    // frozen copy of the former client.ts:451 implementation
    const Old = (meta: { __workflow_docs?: unknown } | undefined) => {
      const docs = arr(meta?.__workflow_docs);
      const wf = docs.find((d) => d?.doctype === "Workflow");
      if (!wf) return null;
      const styles = new Map(docs.filter((d) => d?.doctype === "Workflow State").map((d) => [String(d.name), d.style as string | undefined]));
      const states = arr(wf.states).map((s) => (s.style || !styles.get(s.state as string) ? s : { ...s, style: styles.get(s.state as string) }));
      return { ...wf, name: String(wf.name), document_type: String(wf.document_type), workflow_state_field: String(wf.workflow_state_field), states, transitions: arr(wf.transitions) };
    };
    const metas = [
      { name: "Deal Note", fields: [], __workflow_docs: [
        { doctype: "Workflow", name: "Deal Approval", document_type: "Deal Note", workflow_state_field: "workflow_state", is_active: 1, override_status: 0,
          states: [{ idx: 1, state: "Draft", doc_status: "0", allow_edit: "Sales User" }, { idx: 2, state: "Approved", doc_status: "1", allow_edit: "Sales Manager", style: "", avoid_status_override: 1 }],
          transitions: [{ idx: 1, state: "Draft", action: "Approve", next_state: "Approved", allowed: "Sales Manager", allow_self_approval: 1, condition: "" }] },
        { doctype: "Workflow State", name: "Draft", style: "" }, { doctype: "Workflow State", name: "Approved", style: "Success", icon: "ok" },
      ] },
      { name: "Plain", fields: [], __workflow_docs: [] },
      { name: "None", fields: [] },
    ];
    for (const meta of metas) {
      const now = clientWf(meta as never) as Record<string, unknown> | null;
      const old = Old(meta);
      if (!old) { expect(now).toBeNull(); expect(recordWf(meta)).toBeNull(); continue; }
      const rec = recordWf(meta)!;
      // every former key keeps its value, except the documented normalisations (an empty string stays as sent)
      expect(now).toMatchObject({ ...old, states: (old.states as object[]).map((s) => expect.objectContaining(s)), transitions: (old.transitions as object[]).map((t) => expect.objectContaining(t)) });
      // and the values the record page reads are exactly the record parser's
      expect(now).toMatchObject({ name: rec.name, document_type: rec.document_type, workflow_state_field: rec.workflow_state_field, override_status: rec.override_status });
      (now!.states as Record<string, unknown>[]).forEach((s, i) => expect(s).toMatchObject(Object.fromEntries(Object.entries(rec.states[i]).filter(([, v]) => v !== undefined))));
      (now!.transitions as Record<string, unknown>[]).forEach((t, i) => expect(t).toMatchObject(Object.fromEntries(Object.entries(rec.transitions[i]).filter(([, v]) => v !== undefined))));
    }
    expect(clientWf(undefined)).toBeNull();
  });

  it("R5.dd.49 the Frappe date / time strings: one formatter each in lib/datetime; the defaults and reminder names give the same strings", async () => {
    const { todayString, nowTimeString, nowDatetimeString } = await import("../src/frappe/form/model/defaults");
    const { toFrappeDatetime } = await import("../src/record/ReminderDialog");
    const lib = await import("../src/lib/datetime");
    const pad = (n: number) => String(n).padStart(2, "0"); // frozen former copies (defaults.ts:36-39, ReminderDialog.tsx:26-29, :34)
    const oldDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const oldTime = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    const oldLocalInput = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    for (const d of [new Date(2026, 0, 5, 3, 4, 5), new Date(1999, 11, 31, 23, 59, 59), new Date(2024, 1, 29, 0, 0, 0), new Date(987, 6, 1, 12, 30, 9)]) {
      expect(todayString(d)).toBe(oldDay(d));
      expect(nowTimeString(d)).toBe(oldTime(d));
      expect(nowDatetimeString(d)).toBe(`${oldDay(d)} ${oldTime(d)}`);
      expect(toFrappeDatetime(d)).toBe(`${oldDay(d)} ${oldTime(d)}`);
      expect(lib.toDateTimeValue(d)).toBe(oldLocalInput(d)); // the reminder's custom datetime-local value
    }
    expect(toFrappeDatetime).toBe(lib.toFrappeDatetime);
  });

  it("R5.dd.38 Missing Fields: one dialog for the form's Save and the workflow actions — the same DOM as both former copies", async () => {
    const { render, cleanup } = await import("@testing-library/react");
    const { ThemeProvider, useLocale } = await import("../src/theme/ThemeProvider");
    const { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } = await import("../src/primitives/dialog");
    const { missingLineText } = await import("../src/frappe/form/missingLines");
    const { MissingFieldsDialog } = await import("../src/frappe/form/MissingFieldsDialog");
    const lines = [{ kind: "field", label: "Customer" }, { kind: "rows", table: "Items", label: "Qty", ranges: ["1", "3-4"], single: false }, { kind: "count", table: "Taxes", label: "Rate", count: 2 }] as never[];
    // frozen former copy (FrappeWorkflowActions.tsx:246 had data-workflow-missing; FrappeFormView.tsx:1416 had none)
    const Old = ({ mark }: { mark: boolean }) => {
      const { t } = useLocale();
      return (
        <Dialog open onOpenChange={() => {}}>
          <DialogContent {...(mark ? { "data-workflow-missing": "" } : {})}>
            <DialogHeader><DialogTitle>{t("formMissingFields")}</DialogTitle><DialogDescription>{t("formMissingIntro")}</DialogDescription></DialogHeader>
            <ul className="list-disc space-y-1 ps-5 text-sm">{lines.map((l, i) => <li key={i}>{missingLineText(l, t as (key: string) => string)}</li>)}</ul>
          </DialogContent>
        </Dialog>
      );
    };
    const body = (n: React.ReactElement, lang: "en" | "ar") => {
      render(<ThemeProvider defaultLanguage={lang} storageKeys={null}>{n}</ThemeProvider>);
      const out = document.body.innerHTML.replace(/radix-[^"]+/g, "radix-id");
      cleanup();
      return out;
    };
    for (const lang of ["en", "ar"] as const)
      for (const mark of [false, true]) {
        const now = body(<MissingFieldsDialog lines={lines} onClose={() => {}} contentProps={mark ? { "data-workflow-missing": "" } : undefined} />, lang);
        expect(now).toBe(body(<Old mark={mark} />, lang));
        expect(now).toContain("Customer");
      }
  });

  it("R5.dd.33 See on Website: one rule (websiteRoute) and one link for the form's title block and the record header — same markup", async () => {
    const { ThemeProvider } = await import("../src/theme/ThemeProvider");
    const { ExternalLink } = await import("lucide-react");
    const { FrappeWebsiteLink, websiteRoute } = await import("../src/frappe/record/followSeen");
    // frozen former rule (FrappeFormView.tsx:999-1005)
    const oldRoute = (doc: Record<string, unknown>, meta: Record<string, unknown>) => {
      const onload = (doc.__onload ?? {}) as { is_website_generator?: unknown; published?: unknown };
      const route = typeof doc.route === "string" ? doc.route.replace(/^\/+/, "") : "";
      const published = onload.is_website_generator ? !!onload.published : !!meta.has_web_view && !!meta.is_published_field && !!Number(doc[String(meta.is_published_field)] ?? 0);
      return !doc.__islocal && route && published ? `/${route}` : null;
    };
    const metas = [{ name: "Blog", fields: [], has_web_view: 1, is_published_field: "published" }, { name: "X", fields: [] }];
    const docs = [{ route: "/blog/a", published: 1 }, { route: "blog/a", published: 0 }, { route: "", published: 1 }, { route: "b", __onload: { is_website_generator: 1, published: 1 } },
      { route: "b", __onload: { is_website_generator: 1, published: 0 } }, { route: "c", published: "1", __islocal: 1 }, { published: 1 }];
    for (const meta of metas) for (const doc of docs) expect(websiteRoute({ doctype: "Blog", name: "B", ...doc } as never, meta as never)).toBe(oldRoute(doc, meta));
    for (const lang of ["en", "ar"] as const) {
      const wrap = (n: React.ReactElement) => html(<ThemeProvider defaultLanguage={lang} storageKeys={null}>{n}</ThemeProvider>);
      const label = lang === "en" ? "See on Website" : "عرض على الموقع";
      // FrappeFormView.tsx:1271 (data-sf-touch) and FrappeRecordPage.tsx:433 (none)
      // the only difference: the form's copy wrote `data-web-link` as a boolean prop ("true"); every reader selects
      // [data-web-link] (no CSS, test or smoke reads the value), so the one link writes "" in both places
      expect(wrap(<FrappeWebsiteLink route="/blog/a" touch />)).toBe(wrap(<a href="/blog/a" target="_blank" rel="noopener noreferrer" data-web-link data-sf-touch="" className="inline-flex items-center gap-1 text-xs text-primary underline-offset-2 hover:underline">{label}<ExternalLink className="size-3" aria-hidden /></a>).replace('data-web-link="true"', 'data-web-link=""'));
      expect(wrap(<FrappeWebsiteLink route="/blog/a" />)).toBe(wrap(<a href="/blog/a" target="_blank" rel="noopener noreferrer" data-web-link="" className="inline-flex items-center gap-1 text-xs text-primary underline-offset-2 hover:underline">{label}<ExternalLink className="size-3" aria-hidden /></a>));
    }
  });

  it("R5.dd.34/37 the Frappe Not Saved chip and the status words: one implementation each, same markup / words as the former copies (Enabled / Disabled documented)", async () => {
    const { ThemeProvider, useLocale } = await import("../src/theme/ThemeProvider");
    const { Badge } = await import("../src/primitives/badge");
    const { FrappeNotSavedBadge, indicatorText } = await import("../src/frappe/record/FrappeStatusIndicator");
    for (const lang of ["en", "ar"] as const) {
      const wrap = (n: React.ReactElement) => html(<ThemeProvider defaultLanguage={lang} storageKeys={null}>{n}</ThemeProvider>);
      const Old = ({ sm }: { sm?: boolean }) => {
        const { t } = useLocale();
        // FrappeRecordPage.tsx:431 and FrappeFormView.tsx:1090 (section heading)
        return sm ? <Badge variant="warning" className="h-5 px-1.5 text-[10px]" data-section-not-saved="s1">{t("formNotSaved")}</Badge>
          : <Badge variant="warning" data-form-indicator="" data-not-saved="">{t("formNotSaved")}</Badge>;
      };
      expect(wrap(<FrappeNotSavedBadge data-form-indicator="" data-not-saved="" />)).toBe(wrap(<Old />));
      expect(wrap(<FrappeNotSavedBadge size="sm" data-section-not-saved="s1" />)).toBe(wrap(<Old sm />));
      // the words: FrappeFormView's former BUILTIN map (form* keys) gives the same text as the chip's rec* keys
      const Words = () => {
        const { t } = useLocale();
        const old: Record<string, string> = { notSaved: t("formNotSaved"), draft: t("formDraft"), cancelled: t("formCancelled"), submitted: t("formSubmitted") };
        return <>{(["notSaved", "draft", "cancelled", "submitted"] as const).map((b) => `${old[b]}=${indicatorText({ label: "x", builtin: b }, t as never, (x) => x)}|`)}{indicatorText({ label: "Open" }, t as never, (x) => `tr:${x}`)}</>;
      };
      const out = wrap(<Words />);
      for (const pair of out.replace(/<[^>]+>/g, "").split("|").slice(0, 4)) { const [a, b] = pair.split("="); expect(b).toBe(a); }
      expect(out).toContain("tr:Open");
      // documented change: Enabled / Disabled (a DocType with an `enabled` / `disabled` field) were the server's translation
      // in the standalone form (its map had four words); they are now the package's words, as the status chip always said
      const EnDis = () => { const { t } = useLocale(); return <>{indicatorText({ label: "Enabled", builtin: "enabled" }, t as never, (x) => `tr:${x}`)}|{indicatorText({ label: "Disabled", builtin: "disabled" }, t as never, (x) => `tr:${x}`)}</>; };
      expect(wrap(<EnDis />).replace(/<[^>]+>/g, "")).toBe(lang === "en" ? "Enabled|Disabled" : "مفعّل|معطّل");
    }
  });

  it("R5.dd.32 the record title: one rule (frappeDocTitle) for the form's title block, the record header and the rail — same text, two documented differences", async () => {
    const { frappeDocTitle } = await import("../src/frappe/record/data");
    const { htmlToText: sanitizeText } = await import("../src/record/sanitize");
    const { htmlToText: serverText } = await import("../src/frappe/feedback/ServerHtml");
    const meta = { title_field: "subject" };
    const doc = (subject: unknown) => ({ doctype: "Issue", name: "ISS-1", subject }) as never;
    // the record page and the rail (frozen: record/sanitize) — identical
    const oldRecord = (v: unknown) => sanitizeText(String(v || "")) || "ISS-1";
    // the form's title block (frozen: ServerHtml regex) — identical once rendered: an h2 collapses white space
    const oldForm = (v: unknown) => serverText(String(v || "")) || "ISS-1";
    const shown = (x: string) => x.replace(/\s+/g, " ").trim();
    for (const v of ["Login fails", "", null, undefined, 0, "<p>Login <b>fails</b></p>", "<p>A</p><p>B</p>", "A<br>B", "Tom &amp; Jerry", "x &lt;y&gt;", "  padded  ", "تذكرة <i>مهمة</i>"]) {
      expect(frappeDocTitle(doc(v), meta)).toBe(oldRecord(v));
      expect(shown(frappeDocTitle(doc(v), meta))).toBe(shown(oldForm(v)));
    }
    expect(frappeDocTitle(doc("T"), undefined)).toBe("ISS-1");
    // documented differences for the standalone form (now the record page's rule): a tag inside a word no longer becomes
    // a space ("a<b>b</b>c" read "a b c", now "abc", as the record header always showed it); without a DOM (server
    // rendering) the record rule strips tags but leaves entities as written
    expect(oldForm("a<b>b</b>c")).toBe("a b c");
    expect(frappeDocTitle(doc("a<b>b</b>c"), meta)).toBe("abc");
  });

  it("R5.dd.43 the sidebar leaves' inline load errors never print a raw server failure (safeErrorText); a server-chosen message still shows", async () => {
    const { render, cleanup, waitFor } = await import("@testing-library/react");
    const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
    const { ThemeProvider } = await import("../src/theme/ThemeProvider");
    const { FrappeProvider } = await import("../src/frappe/FrappeProvider");
    const { createFrappeClient, FrappeError } = await import("../src/frappe/client");
    const { FrappeAssignTo } = await import("../src/frappe/record/FrappeAssignTo");
    const { FrappeSidebarShare } = await import("../src/frappe/record/FrappeSidebarShare");
    const { FrappeSidebarLikes } = await import("../src/frappe/record/FrappeSidebarLikes");
    const { FrappeComments } = await import("../src/frappe/record/FrappeComments");
    const RAW = "pymysql.err.OperationalError: (1054, \"Unknown column 'secret_col'\")";
    const raw = () => new FrappeError(RAW, 500, "OperationalError", { kind: "server" });
    const chosen = () => new FrappeError("Not permitted to read this note", 403, "PermissionError", { messages: [{ message: "Not permitted to read this note" }] as never });
    const doc = { doctype: "Note", name: "N-1", owner: "a@x.test", docstatus: 0 } as never;
    const leaves = [
      <FrappeAssignTo doc={doc} user="a@x.test" />,
      <FrappeSidebarShare doctype="Note" name="N-1" />,
      <FrappeSidebarLikes doctype="Note" name="N-1" />,
      <FrappeComments doctype="Note" name="N-1" />,
    ];
    for (const make of [raw, chosen])
      for (const leaf of leaves) {
        const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
        const client = createFrappeClient({ transport: async () => { throw make(); } });
        render(<QueryClientProvider client={qc}><FrappeProvider client={client} queryClient={qc} session={{ user: "a@x.test", roles: ["System Manager"] }}><ThemeProvider defaultLanguage="en" storageKeys={null}>{leaf}</ThemeProvider></FrappeProvider></QueryClientProvider>);
        const alert = await waitFor(() => { const a = document.querySelector("[role=alert]"); expect(a).toBeTruthy(); return a!; });
        // 0.12.0 final (dedup "FrappeComments re-implements FrappeTimeline wiring"): the comments list is FrappeTimeline —
        // its load error is the canonical FrappeErrorState (the safe sentence + Retry), still never the raw failure
        if (make === raw && leaf.type === FrappeComments) { expect(alert.textContent).not.toContain("secret_col"); expect(alert.textContent).toContain("Something went wrong on the server"); expect(alert.querySelector("button")?.textContent).toContain("Retry"); }
        else if (make === raw) { expect(alert.textContent).not.toContain("secret_col"); expect(alert.textContent).toBe("The sidebar could not be loaded."); }
        else expect(alert.textContent).toContain("Not permitted to read this note");
        cleanup();
      }
  });

  it("R5.dd.89 Back: the record toolbar's phone Back is the primitives BackButton — same markup as its former copy (plus type=button); PageHeader's unchanged", async () => {
    const { ThemeProvider, useLocale } = await import("../src/theme/ThemeProvider");
    const { Button } = await import("../src/primitives/button");
    const { BackButton } = await import("../src/primitives/header-actions");
    const { ArrowLeft, ArrowRight, Undo2 } = await import("lucide-react");
    // frozen former copy (RecordPage.tsx RecordToolbar, phone branch)
    const Old = ({ label, icon }: { label: React.ReactNode; icon?: typeof Undo2 }) => {
      const { isRTL } = useLocale();
      const BackIcon = icon ?? (isRTL ? ArrowRight : ArrowLeft);
      const backName = typeof label === "string" ? label : undefined;
      return (
        <Button variant="ghost" size="icon-sm" className="shrink-0 text-muted-foreground" onClick={() => {}} aria-label={backName} title={backName} data-header-back="">
          <BackIcon className="h-4 w-4" aria-hidden />{backName ? null : <span className="sr-only">{label}</span>}
        </Button>
      );
    };
    // frozen former BackButton (PageHeader / Navbar)
    const OldPrim = ({ label }: { label?: string }) => {
      const { t, isRTL } = useLocale();
      const Icon = isRTL ? ArrowRight : ArrowLeft;
      const name = label ?? t("back");
      return <Button type="button" variant="ghost" size="icon-sm" className="shrink-0" onClick={() => {}} aria-label={name} title={name} data-header-back=""><Icon className="h-4 w-4" aria-hidden /></Button>;
    };
    for (const lang of ["en", "ar"] as const) {
      const wrap = (n: React.ReactElement) => html(<ThemeProvider defaultLanguage={lang} storageKeys={null}>{n}</ThemeProvider>);
      for (const [label, icon] of [["Back to Cases", undefined], [<b>Cases</b>, undefined], ["Back", Undo2]] as const) {
        const now = wrap(<BackButton onClick={() => {}} label={label} icon={icon} className="text-muted-foreground" />);
        expect(now).toContain(' type="button"'); // the former copy had no type (a submit button inside a form)
        expect(now.replace(' type="button"', "")).toBe(wrap(<Old label={label} icon={icon} />));
      }
      for (const label of [undefined, "Back to list"]) expect(wrap(<BackButton onClick={() => {}} label={label} />)).toBe(wrap(<OldPrim label={label} />));
    }
  });

  it("R5.dd.17 upload / Library: one path for the sidebar's Attachments and the Attach field — the same requests, each with its own folder", async () => {
    const m = await import("../src/frappe/record/useFormSidebarActions");
    const { ATTACHMENTS_FOLDER, UPLOAD_FILE_METHOD, FILE_SEARCH_METHOD } = await import("../src/frappe/record/attachments");
    const { ATTACH_FIELD_FOLDER, MAX_FILE_SIZE_METHOD } = await import("../src/frappe/form/FrappeAttachField");
    const sent: unknown[] = [];
    const api = {
      call: async (method: string, args: Record<string, unknown>) => { sent.push([method, args]);
        return { message: method === FILE_SEARCH_METHOD ? [{ name: "F1", file_name: "", file_url: "/files/a.png" }, { name: "F2", file_name: "b.pdf", file_url: "/files/b.pdf" }] : method === MAX_FILE_SIZE_METHOD ? 1024 : { name: "F9", file_url: "/files/x" } }; },
      uploadFile: async (_f: Blob, filename: string, o: Record<string, unknown>) => { sent.push(["uploadFile", filename, o]); return { name: "F9", file_url: "/files/x" }; },
    } as never;
    const file = new Blob(["x"]);
    const sidebar = { target: { doctype: "Note", docname: "N-1" }, folder: ATTACHMENTS_FOLDER };
    const field = { target: { doctype: "Note", docname: "N-1", fieldname: "image" }, folder: ATTACH_FIELD_FOLDER };
    await m.uploadAttachmentFile(api, file, "a.png", { ...sidebar, isPrivate: true, optimize: true });
    await m.uploadAttachmentFile(api, file, "a.png", { target: field.target, isPrivate: false });
    await m.attachExistingFile(api, "F2", sidebar);
    await m.attachExistingFile(api, "F2", field);
    await m.attachFileLink(api, "https://x.test/a", sidebar);
    await m.attachFileLink(api, "https://x.test/a", { folder: ATTACH_FIELD_FOLDER });
    expect(await m.librarySearch(api)("a")).toEqual([{ id: "F1", fileName: "/files/a.png", fileUrl: "/files/a.png" }, { id: "F2", fileName: "b.pdf", fileUrl: "/files/b.pdf" }]);
    expect(await m.librarySearch(api)("  ")).toEqual([]);
    expect(await m.fetchMaxFileSize(api)).toBe(1024);
    // frozen: the former requests (useFormSidebarActions.ts:48-58, FrappeAttachField.tsx:126-131, :137)
    expect(sent).toEqual([
      ["uploadFile", "a.png", { doctype: "Note", docname: "N-1", isPrivate: true, folder: "Home/Attachments", optimize: true }],
      ["uploadFile", "a.png", { doctype: "Note", docname: "N-1", fieldname: "image", isPrivate: false }], // the field: no folder
      [UPLOAD_FILE_METHOD, { library_file_name: "F2", folder: "Home/Attachments", doctype: "Note", docname: "N-1" }],
      [UPLOAD_FILE_METHOD, { library_file_name: "F2", folder: "Home", doctype: "Note", docname: "N-1", fieldname: "image" }],
      [UPLOAD_FILE_METHOD, { file_url: "https://x.test/a", is_private: 0, folder: "Home/Attachments", doctype: "Note", docname: "N-1" }],
      [UPLOAD_FILE_METHOD, { file_url: "https://x.test/a", is_private: 0, folder: "Home" }], // a field outside a document
      [FILE_SEARCH_METHOD, { text: "a" }],
      [MAX_FILE_SIZE_METHOD, {}],
    ]);
  });

  it("R5.dd.6 the assignment priority select: one implementation for AssignDialog and AssigneeGroup — same trigger, same choices", async () => {
    const { render, cleanup, fireEvent, screen } = await import("@testing-library/react");
    const { ThemeProvider } = await import("../src/theme/ThemeProvider");
    const { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } = await import("../src/primitives/select");
    const { AssignPrioritySelect, DEFAULT_PRIORITY } = await import("../src/record/AssignDialog");
    const proto = Element.prototype as unknown as Record<string, unknown>;
    for (const m of ["scrollIntoView", "setPointerCapture", "releasePointerCapture"]) proto[m] ??= () => {};
    proto.hasPointerCapture ??= () => false;
    globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
    const L = { priorityDefault: "Default", low: "Low", medium: "Medium", high: "High" };
    // frozen former copies (AssigneeGroup.tsx:156-165 h-8 text-xs + hint; AssignDialog.tsx:253-261 h-9, threePriorities)
    const Old = ({ value, three, group }: { value?: "Low" | "Medium" | "High"; three?: boolean; group?: boolean }) => (
      <Select value={value ?? (three ? "Medium" : DEFAULT_PRIORITY)} onValueChange={() => {}}>
        {group ? <SelectTrigger id="p" className="h-8 text-xs" aria-describedby="p-hint"><SelectValue /></SelectTrigger> : <SelectTrigger id="p" className="h-9"><SelectValue /></SelectTrigger>}
        <SelectContent>
          {three ? null : <SelectItem value={DEFAULT_PRIORITY}>{L.priorityDefault}</SelectItem>}
          <SelectItem value="Low">{L.low}</SelectItem><SelectItem value="Medium">{L.medium}</SelectItem><SelectItem value="High">{L.high}</SelectItem>
        </SelectContent>
      </Select>
    );
    const dom = (n: React.ReactElement, open: boolean) => {
      render(<ThemeProvider defaultLanguage="en" storageKeys={null}>{n}</ThemeProvider>);
      if (open) fireEvent.keyDown(screen.getByRole("combobox"), { key: "Enter" });
      const out = [document.body.innerHTML.replace(/radix-[^"]+/g, "r"), screen.queryAllByRole("option").map((o) => o.textContent).join("|")];
      cleanup();
      return out;
    };
    for (const value of [undefined, "High"] as const)
      for (const [three, group] of [[false, true], [false, false], [true, false]] as const)
        for (const open of [false, true]) {
          const now = dom(<AssignPrioritySelect id="p" value={value} threePriorities={three} triggerClassName={group ? "h-8 text-xs" : "h-9"} describedBy={group ? "p-hint" : undefined} L={L} onChange={() => {}} />, open);
          expect(now).toEqual(dom(<Old value={value} three={three} group={group} />, open));
          if (open) expect(now[1]).toBe(three ? "Low|Medium|High" : "Default|Low|Medium|High");
        }
  });

  it("R5.dd.18 @mentions: the plain composer and the rich editor open the same list (options, group mark, keyboard) and store the same span", async () => {
    const { render, cleanup, fireEvent, screen, waitFor } = await import("@testing-library/react");
    const { ThemeProvider } = await import("../src/theme/ThemeProvider");
    const { CommentComposer, draftToHtml } = await import("../src/record/CommentComposer");
    const { CommentRichEditor } = await import("../src/record/CommentRichEditor");
    const opts = [{ id: "ann@x", label: "Ann" }, { id: "sales-team", label: "Sales & Co", isGroup: true }];
    const listOf = async () => {
      await screen.findByRole("option", { name: "@Ann" });
      const lb = screen.getByRole("listbox");
      return lb.outerHTML.replace(/id="[^"]*"/g, "").replace(/aria-controls="[^"]*"/g, "");
    };
    render(<ThemeProvider defaultLanguage="en" storageKeys={null}><CommentComposer onSubmit={async () => {}} searchMentions={async () => opts} /></ThemeProvider>);
    const ta = screen.getByRole("textbox");
    fireEvent.change(ta, { target: { value: "hey @A" } });
    const plain = await listOf();
    fireEvent.keyDown(ta, { key: "ArrowDown" });
    const plainMoved = screen.getAllByRole("option").map((o) => o.getAttribute("aria-selected")).join();
    cleanup();
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    render(<ThemeProvider defaultLanguage="en" storageKeys={null}><CommentRichEditor initialHtml="<p>hi</p>" onSubmit={onSubmit} onCancel={() => {}} searchMentions={async () => opts} /></ThemeProvider>);
    const box = screen.getByRole("textbox");
    const text = box.querySelector("p")!.firstChild as Text;
    text.nodeValue = "hi @A";
    const sel = window.getSelection()!; const r = document.createRange(); r.setStart(text, 5); r.collapse(true); sel.removeAllRanges(); sel.addRange(r);
    fireEvent.input(box);
    const rich = await listOf();
    fireEvent.keyDown(box, { key: "ArrowDown" });
    const richMoved = screen.getAllByRole("option").map((o) => o.getAttribute("aria-selected")).join();
    expect(rich).toBe(plain);
    expect(plain).toContain("@Sales &amp; Co ·");
    expect(richMoved).toBe(plainMoved);
    expect(richMoved).toBe("false,true");
    fireEvent.keyDown(box, { key: "Enter" });
    fireEvent.click(screen.getByRole("button", { name: "Comment" }));
    await waitFor(() => expect(onSubmit).toHaveBeenCalled());
    // the rich editor inserts exactly the span the plain composer stores
    const span = draftToHtml({ text: "@Sales & Co", mentions: [opts[1]] });
    expect(String(onSubmit.mock.calls[0][0])).toContain(span);
  });
});

