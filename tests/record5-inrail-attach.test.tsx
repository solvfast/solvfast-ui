/**
 * 0.12.0-record.5 — in-rail evidence for the Attach atoms (#23–34 of sidebar-parity-record5.tsv): FrappeRecordPage is
 * mounted on the SIMULATOR (createFixtureTransport + withSimulatedSidebar — never a real site) and every outcome is read
 * through the rail's attachments card ([data-rail-card="attachments"]): the request sent (store.calls / the files
 * transport), the data shown, the gate applied. Ported from the sidebar / leaf tests the ledger names
 * (form-sidebar-p36b P36B.sidebar.9/10/12/14/15/16/23, attach-image-p36b P36B.attachimage.5/30/35/36).
 */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import { createFrappeClient, FrappeError } from "../src/frappe/client";
import { FrappeProvider } from "../src/frappe/FrappeProvider";
import { FrappeRecordPage } from "../src/frappe";
import type { DocPerm, DocTypeMeta, FrappeDoc } from "../src/frappe/contract";
import type { FrappeRecordSectionsOptions } from "../src/frappe/record/recordSections";
import { createFixtureTransport, simScenario, type FixtureTransport, type SimulatedPermissions } from "../src/frappe/testing";
import { withSimulatedSidebar } from "../src/frappe/testing/handlers/sidebar";
import { polyfills } from "./helpers/form-harness";

beforeAll(() => { polyfills(); });
afterEach(() => { cleanup(); window.localStorage.clear(); });

const T = "2026-11-02 09:00:00.000000";
const ALL = { read: 1, write: 1, create: 1, delete: 1, submit: 1, cancel: 1, amend: 1, share: 1 } as const;
const PERMS: DocPerm[] = [
  { role: "System Manager", permlevel: 0, ...ALL },
  { role: "Note Writer", permlevel: 0, read: 1, write: 1, create: 1, delete: 1, submit: 1, cancel: 1 },
  { role: "Note Reader", permlevel: 0, read: 1 },
];
const VISIT: DocTypeMeta = { name: "Site Visit", autoname: "hash", title_field: "subject", permissions: PERMS, fields: [{ fieldname: "subject", fieldtype: "Data", label: "Subject" }] };
const users = ["sara@example.com", "lina@example.com"].map((u) => ({ doctype: "User", name: u, email: u, full_name: `${u.split("@")[0]} Q`, enabled: 1, user_type: "System User", modified: T, creation: T })) as FrappeDoc[];
const WRITER = simScenario.fullAccess("sara@example.com", ["Note Writer"], { fullName: "Sara Q", users: { "lina@example.com": { roles: ["Note Reader"] } } });
const READER = simScenario.readOnly("lina@example.com", ["Note Reader"], { fullName: "Lina Q" });

type Site = { t: FixtureTransport; client: ReturnType<typeof createFrappeClient> };
function site(o: { permissions?: SimulatedPermissions; meta?: Partial<DocTypeMeta>; files?: Partial<FrappeDoc>[]; handlers?: Record<string, never> } = {}): Site {
  const base = createFixtureTransport({
    meta: { "Site Visit": [{ ...VISIT, ...o.meta } as DocTypeMeta] },
    docs: {
      User: users,
      "Site Visit": [{ doctype: "Site Visit", name: "SV-1", subject: "Riyadh depot", owner: "lina@example.com", modified_by: "sara@example.com", creation: T, modified: T, docstatus: 0 } as FrappeDoc],
      File: (o.files ?? []).map((f, i) => ({ doctype: "File", name: `F-${i + 1}`, file_name: `f${i + 1}.pdf`, file_url: `/private/files/f${i + 1}.pdf`, is_private: 1, attached_to_doctype: "Site Visit", attached_to_name: "SV-1", owner: "Administrator", modified: T, creation: T, ...f })) as FrappeDoc[],
    },
  }, { permissions: o.permissions ?? WRITER, handlers: o.handlers });
  const t = withSimulatedSidebar(base);
  return { t, client: createFrappeClient({ transport: t, files: t.files }) };
}
function mount(s: Site, sections?: FrappeRecordSectionsOptions) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const ses = s.t.store.session!;
  return render(
    <ThemeProvider defaultTheme="light" defaultLanguage="en" storageKeys={null}>
      <QueryClientProvider client={qc}>
        <FrappeProvider client={s.client} queryClient={qc} session={{ user: ses.user, fullName: ses.fullName, roles: ses.roles }}>
          <FrappeRecordPage doctype="Site Visit" name="SV-1" onBack={() => {}} sections={sections} />
        </FrappeProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  );
}
/** The rail's attachments card, once its body has drawn. */
const rail = () => waitFor(() => {
  const c = document.querySelector<HTMLElement>('[data-record-rail] [data-rail-card="attachments"] [data-sidebar-section="attachments"]');
  if (!c) throw new Error("no attachments card in the rail");
  if (c.getAttribute("aria-busy")) throw new Error("still loading");
  return c;
});
const calls = (t: FixtureTransport, method: string) => t.store.calls.filter((c) => c.method === method);
const pickFiles = (dlg: HTMLElement, files: File[]) => fireEvent.change(dlg.querySelector('input[type="file"]')!, { target: { files } });
const openUploader = async () => { fireEvent.click(within(await rail()).getByRole("button", { name: "Attach a file" })); return screen.findByRole("dialog"); };
const uploadAndClose = async (dlg: HTMLElement) => { fireEvent.click(within(dlg).getByRole("button", { name: "Upload" })); await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull()); };
type Seen = { file: Blob; filename: string; opts: Record<string, unknown> };
function recordUploads(s: Site): Seen[] {
  const seen: Seen[] = [];
  const inner = s.t.files.upload.bind(s.t.files);
  s.t.files.upload = async (file, filename, opts) => { seen.push({ file: file as Blob, filename, opts: { ...opts } }); return inner(file, filename, opts); };
  return seen;
}
const rows = (c: HTMLElement) => within(c).queryAllByRole("listitem").map((li) => li.textContent ?? "");

describe("R5.inrail.attach — the rail's attachments card (FrappeRecordPage, simulator)", () => {
  it("R5.inrail.#23 list docinfo.attachments: one row per file name, newest (File modified desc, reversed as attachments.js:156-158) drawn last", async () => {
    const s = site({ files: [
      { file_name: "old.pdf", creation: "2026-11-01 08:00:00.000000", modified: "2026-11-01 08:00:00.000000" },
      { file_name: "dup.pdf", file_url: "/private/files/dup.pdf", creation: "2026-11-01 09:00:00.000000", modified: "2026-11-01 09:00:00.000000" },
      { file_name: "dup.pdf", file_url: "/private/files/dup2.pdf", creation: "2026-11-01 09:30:00.000000", modified: "2026-11-01 09:30:00.000000" },
      { file_name: "new.pdf", creation: "2026-11-01 10:00:00.000000", modified: "2026-11-01 10:00:00.000000" },
    ] });
    mount(s);
    const c = await rail();
    await waitFor(() => expect(within(c).getByText("new.pdf")).toBeTruthy());
    expect(within(c).getAllByText("dup.pdf")).toHaveLength(1);
    const shown = rows(c);
    expect(shown).toHaveLength(3);
    expect(shown.at(-1)).toContain("new.pdf");
    expect(shown[0]).toContain("old.pdf");
  });

  it("R5.inrail.#24 'Show All' after 10 rows: the last 10 until clicked, then every row", async () => {
    mount(site({ files: Array.from({ length: 12 }, () => ({})) }));
    const c = await rail();
    await waitFor(() => expect(rows(c)).toHaveLength(10));
    fireEvent.click(within(c).getByRole("button", { name: "Show All" }));
    expect(rows(c)).toHaveLength(12);
  });

  it("R5.inrail.#25 the section label opens the File list filtered on this document (sections.attachmentsProps.onOpenFileList)", async () => {
    const onOpenFileList = vi.fn();
    mount(site({ files: [{}] }), { attachmentsProps: { onOpenFileList } });
    const c = await rail();
    await waitFor(() => expect(within(c).getByText("f1.pdf")).toBeTruthy());
    fireEvent.click(within(c).getByRole("button", { name: "Attachments" }));
    expect(onOpenFileList).toHaveBeenCalledWith({ attached_to_doctype: "Site Visit", attached_to_name: "SV-1" });
    cleanup();
    // without the host's handler the label is plain text (nothing to open)
    mount(site({ files: [{}] }));
    const c2 = await rail();
    await waitFor(() => expect(within(c2).getByText("f1.pdf")).toBeTruthy());
    expect(within(c2).queryByRole("button", { name: "Attachments" })).toBeNull();
  });

  it("R5.inrail.#26 a row links to its File record (lock icon) and says private / public", async () => {
    mount(site({ files: [{ file_name: "secret.pdf" }, { file_name: "open.pdf", file_url: "/files/open.pdf", is_private: 0 }] }));
    const c = await rail();
    await waitFor(() => expect(within(c).getByText("open.pdf")).toBeTruthy());
    const priv = within(within(c).getByText("secret.pdf").closest("li")!).getByRole("link", { name: /Private · Open the File record of secret.pdf/ });
    expect(priv.getAttribute("href")).toBe("/app/file/F-1");
    const pub = within(within(c).getByText("open.pdf").closest("li")!).getByRole("link", { name: /Public · Open the File record of open.pdf/ });
    expect(pub.getAttribute("href")).toBe("/app/file/F-2");
  });

  it("R5.inrail.#27 upload from device: upload_file per file in order, each row's status, the dialog closes when all succeeded, the card re-reads; a reader gets no Attach", async () => {
    const s = site();
    mount(s);
    expect(within(await rail()).getByText("No attachments")).toBeTruthy();
    const dlg = await openUploader();
    pickFiles(dlg, [new File(["a"], "plan.pdf", { type: "application/pdf" }), new File(["b"], "notes.txt", { type: "text/plain" })]);
    await uploadAndClose(dlg);
    expect(calls(s.t, "upload_file").map((c) => c.args.file_name)).toEqual(["plan.pdf", "notes.txt"]);
    expect(calls(s.t, "upload_file")[0]!.args).toEqual(expect.objectContaining({ folder: "Home/Attachments", doctype: "Site Visit", docname: "SV-1" }));
    await waitFor(async () => expect(within(await rail()).getByText("notes.txt")).toBeTruthy());
    cleanup();
    // a refusal keeps the dialog open with the server's message (never reported as a success)
    const refusing = site({ handlers: { upload_file: (() => { throw new FrappeError("Not permitted. Size exceeds the maximum allowed file size.", 417); }) as never } });
    mount(refusing);
    const d2 = await openUploader();
    pickFiles(d2, [new File(["a"], "big.zip")]);
    fireEvent.click(within(d2).getByRole("button", { name: "Upload" }));
    await waitFor(() => expect(within(d2).getByRole("alert").textContent).toContain("Size exceeds"));
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(within(await rail()).getByText("No attachments")).toBeTruthy();
    cleanup();
    // gate: a reader sees the files, no Attach "+"
    mount(site({ permissions: READER, files: [{}] }));
    const c3 = await rail();
    await waitFor(() => expect(within(c3).getByText("f1.pdf")).toBeTruthy());
    expect(within(c3).queryByRole("button", { name: "Attach a file" })).toBeNull();
  });

  it("R5.inrail.#28 private by default (make_attachments_public flips it); the per-file switch and 'Set all public' are what is sent", async () => {
    const s = site();
    mount(s);
    let dlg = await openUploader();
    pickFiles(dlg, [new File(["a"], "plan.pdf"), new File(["b"], "photo.png", { type: "image/png" })]);
    fireEvent.click(within(dlg).getByRole("button", { name: "photo.png: Private" }));
    await uploadAndClose(dlg);
    expect(calls(s.t, "upload_file").map((c) => [c.args.file_name, c.args.is_private])).toEqual([["plan.pdf", 1], ["photo.png", 0]]);
    dlg = await openUploader();
    pickFiles(dlg, [new File(["c"], "c.pdf"), new File(["d"], "d.pdf")]);
    fireEvent.click(within(dlg).getByRole("button", { name: "Set all public" }));
    await uploadAndClose(dlg);
    expect(calls(s.t, "upload_file").slice(2).map((c) => [c.args.file_name, c.args.is_private])).toEqual([["c.pdf", 0], ["d.pdf", 0]]);
    cleanup();
    const pub = site({ meta: { make_attachments_public: 1 } as never });
    mount(pub);
    const d3 = await openUploader();
    pickFiles(d3, [new File(["e"], "e.pdf")]);
    await uploadAndClose(d3);
    expect(calls(pub.t, "upload_file")[0]!.args.is_private).toBe(0);
  });

  it("R5.inrail.#29 'Optimize' per image: on above 200 KB and sent; off for a small image and not sent", async () => {
    const s = site();
    const seen = recordUploads(s);
    mount(s);
    const dlg = await openUploader();
    pickFiles(dlg, [new File([new Uint8Array(300 * 1024)], "big.png", { type: "image/png" }), new File([new Uint8Array(10)], "small.png", { type: "image/png" })]);
    expect((within(dlg).getByRole("checkbox", { name: "big.png: Optimize" }) as HTMLInputElement).checked).toBe(true);
    expect((within(dlg).getByRole("checkbox", { name: "small.png: Optimize" }) as HTMLInputElement).checked).toBe(false);
    await uploadAndClose(dlg);
    expect(seen.map((x) => [x.filename, x.opts.optimize])).toEqual([["big.png", true], ["small.png", undefined]]);
    expect(seen[0]!.opts).toMatchObject({ doctype: "Site Visit", docname: "SV-1" });
  });

  it("R5.inrail.#30 Crop (PNG): the cropped file is what is uploaded; Camera: offered where getUserMedia exists and opens the camera", async () => {
    const drawn: number[][] = [];
    const proto = HTMLCanvasElement.prototype as unknown as Record<string, unknown>;
    const saved = { getContext: proto.getContext, toBlob: proto.toBlob };
    const nav = navigator as unknown as { mediaDevices?: unknown };
    const savedMedia = nav.mediaDevices;
    const savedPlay = HTMLMediaElement.prototype.play;
    const getUserMedia = vi.fn(async () => ({ getTracks: () => [{ stop: () => {} }] }));
    proto.getContext = function () { return { drawImage: (...a: unknown[]) => drawn.push(a.slice(1).map(Number)) }; };
    proto.toBlob = function (this: HTMLCanvasElement, cb: (b: Blob) => void, type: string) { cb(new Blob([new Uint8Array(this.width * this.height % 997 + 1)], { type })); };
    Object.defineProperty(navigator, "mediaDevices", { value: { getUserMedia }, configurable: true });
    HTMLMediaElement.prototype.play = () => Promise.resolve();
    try {
      const s = site();
      const seen = recordUploads(s);
      mount(s);
      let dlg = await openUploader();
      pickFiles(dlg, [new File([new Uint8Array(50)], "front.png", { type: "image/png" })]);
      fireEvent.click(within(dlg).getByRole("button", { name: "Crop front.png" }));
      const img = await waitFor(() => { const i = dlg.querySelector<HTMLImageElement>("[data-image-cropper] img"); if (!i) throw new Error("no cropper"); return i; });
      Object.defineProperty(img, "naturalWidth", { value: 1000 }); Object.defineProperty(img, "naturalHeight", { value: 500 });
      fireEvent.load(img);
      await within(dlg).findByRole("group", { name: "Crop area" });
      fireEvent.click(within(dlg).getByRole("button", { name: "1:1" }));
      fireEvent.click(within(dlg).getByRole("button", { name: "Crop" }));
      expect(drawn[0]).toEqual([300, 50, 400, 400, 0, 0, 400, 400]);
      await uploadAndClose(dlg);
      expect(seen).toHaveLength(1);
      expect(seen[0]!.filename).toBe("front.png");
      expect(seen[0]!.file.size).toBe(400 * 400 % 997 + 1); // the cropped blob, not the original 50 bytes
      dlg = await openUploader();
      fireEvent.mouseDown(within(dlg).getByRole("tab", { name: "Camera" }), { button: 0 });
      await waitFor(() => expect(getUserMedia).toHaveBeenCalledWith({ video: { facingMode: "environment" } }));
      expect(await within(dlg).findByRole("button", { name: "Take Photo" })).toBeTruthy();
    } finally {
      proto.getContext = saved.getContext; proto.toBlob = saved.toBlob;
      Object.defineProperty(navigator, "mediaDevices", { value: savedMedia, configurable: true });
      HTMLMediaElement.prototype.play = savedPlay;
    }
  });

  it("R5.inrail.#31 from Library: get_files_by_search_text, then upload_file { library_file_name } on this document; the row appears", async () => {
    const s = site();
    if (!s.t.store.docs.has("File")) s.t.store.docs.set("File", new Map());
    s.t.store.docs.get("File")!.set("LIB-1", { doctype: "File", name: "LIB-1", file_name: "policy.pdf", file_url: "/files/policy.pdf", is_private: 0, owner: "Administrator", modified: T, creation: T } as FrappeDoc);
    mount(s);
    const dlg = await openUploader();
    fireEvent.mouseDown(within(dlg).getByRole("tab", { name: "Library" }));
    fireEvent.click(within(dlg).getByRole("tab", { name: "Library" }));
    fireEvent.change(await within(dlg).findByRole("textbox", { name: "Search files" }), { target: { value: "poli" } });
    fireEvent.click(await within(dlg).findByRole("option", { name: /policy.pdf/ }, { timeout: 2000 }));
    await uploadAndClose(dlg);
    expect(calls(s.t, "frappe.core.api.file.get_files_by_search_text").at(-1)?.args).toEqual({ text: "poli" });
    expect(calls(s.t, "upload_file")[0]!.args).toEqual({ library_file_name: "LIB-1", folder: "Home/Attachments", doctype: "Site Visit", docname: "SV-1" });
    await waitFor(async () => expect(within(await rail()).getByText("policy.pdf")).toBeTruthy());
  });

  it("R5.inrail.#32 from URL: an invalid link is refused on screen (nothing sent); a valid one → upload_file { file_url }; the row appears", async () => {
    const s = site();
    mount(s);
    const dlg = await openUploader();
    fireEvent.mouseDown(within(dlg).getByRole("tab", { name: "Link" }));
    fireEvent.click(within(dlg).getByRole("tab", { name: "Link" }));
    const url = await within(dlg).findByLabelText("Web link (URL)");
    fireEvent.change(url, { target: { value: "not a url" } });
    fireEvent.click(within(dlg).getByRole("button", { name: "Upload" }));
    expect(within(dlg).getByRole("alert").textContent).toBe("Invalid URL");
    expect(calls(s.t, "upload_file")).toHaveLength(0);
    fireEvent.change(url, { target: { value: "https://example.com/brief.pdf" } });
    await uploadAndClose(dlg);
    expect(calls(s.t, "upload_file")[0]!.args).toEqual({ file_url: "https://example.com/brief.pdf", is_private: 0, folder: "Home/Attachments", doctype: "Site Visit", docname: "SV-1" });
    await waitFor(async () => expect(within(await rail()).getByText("brief.pdf")).toBeTruthy());
  });

  it("R5.inrail.#33 max_attachments: the uploader takes only the remaining count; at the limit the '+' is hidden with the limit note", async () => {
    const s = site({ meta: { max_attachments: 2 } as never, files: [{}] });
    mount(s);
    await waitFor(async () => expect(within(await rail()).getByText("f1.pdf")).toBeTruthy());
    const dlg = await openUploader();
    expect(dlg.textContent).toContain("1 more file(s) can be attached.");
    pickFiles(dlg, [new File(["a"], "a.txt"), new File(["b"], "b.txt")]);
    expect(within(dlg).getAllByText(/\.txt$/)).toHaveLength(1);
    await uploadAndClose(dlg);
    expect(calls(s.t, "upload_file")).toHaveLength(1);
    await waitFor(async () => expect(within(await rail()).queryByRole("button", { name: "Attach a file" })).toBeNull());
    expect((await rail()).textContent).toContain("Maximum attachment limit of 2 has been reached.");
  });

  it("R5.inrail.#34 delete: confirmation, then remove_attach for EVERY file with that name; the row goes; a reader gets no remove", async () => {
    const s = site({ files: [{ file_name: "dup.pdf" }, { file_name: "dup.pdf", file_url: "/private/files/dup2.pdf" }, { file_name: "keep.pdf" }] });
    mount(s);
    const c = await rail();
    await waitFor(() => expect(within(c).getByText("keep.pdf")).toBeTruthy());
    fireEvent.click(within(c).getByRole("button", { name: "Remove dup.pdf" }));
    const confirm = await screen.findByRole("alertdialog");
    expect(confirm.textContent).toContain("Are you sure you want to delete the attachment?");
    fireEvent.click(within(confirm).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(calls(s.t, "frappe.desk.form.utils.remove_attach")).toHaveLength(2));
    expect(calls(s.t, "frappe.desk.form.utils.remove_attach").map((x) => x.args.fid).sort()).toEqual(["F-1", "F-2"]);
    await waitFor(async () => expect(within(await rail()).queryByText("dup.pdf")).toBeNull());
    expect(within(await rail()).getByText("keep.pdf")).toBeTruthy();
    cleanup();
    mount(site({ permissions: READER, files: [{}] }));
    const c2 = await rail();
    await waitFor(() => expect(within(c2).getByText("f1.pdf")).toBeTruthy());
    expect(within(c2).queryByRole("button", { name: /Remove/ })).toBeNull();
  });
});
