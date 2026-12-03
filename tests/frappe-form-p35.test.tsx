/**
 * P35 "form" workstream: native mismatches F1–F8 (docs/audit/p35/C-native.md), the FrappeFormView slots, server errors on
 * fields, undo / redo, custom buttons. Test names start with the Form audit row id (docs/audit/p35/A-form.md).
 * Server interaction runs on the SIMULATED backend (`createFixtureTransport`); nothing here ran against a Frappe site.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import todoEn from "./fixtures/real-15.110/todo.en.json";
import userEn from "./fixtures/real-15.110/user.en.json";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import { createFrappeClient, linkTitlesOf, toFrappeError, type FrappeApi, type FrappeTransport, type LoadedDocWithTitles } from "../src/frappe/client";
import { FrappeProvider } from "../src/frappe/FrappeProvider";
import type { DocTypeMeta, FixtureBackend, FrappeDoc, MetaBundle } from "../src/frappe/contract";
import { createFixtureTransport, type FixtureHandler } from "../src/frappe/testing";
import type { FrappeSession } from "../src/frappe/services/permissions";
import { readFrappeBoot, userDefaultsFromBoot } from "../src/frappe/services/boot";
import { FrappeForm, FrappeFormView, FrappeFormServices, amendDoc, copyDoc, fieldErrorsFromFrappeError, useUnsavedChangesBlocker, type FormController, type FormServices, type FrappeFormViewProps } from "../src/frappe/form";

beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  const proto = Element.prototype as unknown as Record<string, unknown>;
  for (const m of ["scrollIntoView", "setPointerCapture", "releasePointerCapture"]) proto[m] ??= () => {};
  proto.hasPointerCapture ??= () => false;
});
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

export const docsOf = (x: unknown) => (x as { docs: DocTypeMeta[] }).docs;
const ALL = { read: true, write: true, create: true, submit: true, cancel: true, amend: true, delete: true };
export const allRights = { levels: [ALL], can: (p: string) => !!(ALL as Record<string, boolean>)[p], known: true };

export const MEMO: DocTypeMeta = {
  name: "Memo", autoname: "hash", title_field: "title", image_field: "image",
  fields: [
    { fieldname: "title", fieldtype: "Data", label: "Title", reqd: 1 },
    { fieldname: "image", fieldtype: "Attach Image", label: "Image", hidden: 1 },
    { fieldname: "kind", fieldtype: "Select", label: "Kind", options: "A\nB" },
    { fieldname: "sec2", fieldtype: "Section Break", label: "More" },
    { fieldname: "note", fieldtype: "Data", label: "Note" },
  ],
  permissions: [{ role: "System Manager", permlevel: 0, read: 1, write: 1, create: 1 }],
};
export const SUBM: DocTypeMeta = {
  name: "Sales Memo", is_submittable: 1, autoname: "hash", title_field: "title",
  fields: [
    { fieldname: "title", fieldtype: "Data", label: "Title", reqd: 1 },
    { fieldname: "remark", fieldtype: "Data", label: "Remark", allow_on_submit: 1 },
    { fieldname: "amended_from", fieldtype: "Link", label: "Amended From", options: "Sales Memo", read_only: 1, no_copy: 1 },
  ],
  permissions: [{ role: "System Manager", permlevel: 0, read: 1, write: 1, create: 1, submit: 1, cancel: 1, amend: 1 }],
};
export const bundleOf = (meta: DocTypeMeta, children: Record<string, DocTypeMeta> = {}): MetaBundle => ({ doctype: meta.name, meta, children });

export interface SetupOpts {
  meta?: Record<string, DocTypeMeta[]>;
  docs?: FixtureBackend["docs"];
  workflows?: FixtureBackend["workflows"];
  services?: Partial<FormServices>;
  handlers?: Record<string, FixtureHandler>;
  wrap?: (t: FrappeTransport) => FrappeTransport;
  session?: FrappeSession;
  lang?: "en" | "ar";
  strict?: boolean;
}

type Ui = React.ReactElement | ((client: FrappeApi) => React.ReactElement);
const MEMO_DOCS: FrappeDoc[] = [{ doctype: "Memo", name: "MEMO-1", title: "Hello", kind: "A", note: "n", docstatus: 0, modified: "2026-11-01 10:00:00" }];

export function setup(ui: Ui, opts: SetupOpts = {}) {
  const transport = createFixtureTransport({
    meta: { ToDo: docsOf(todoEn), User: docsOf(userEn), Memo: [MEMO], "Sales Memo": [SUBM], ...opts.meta },
    workflows: opts.workflows,
    docs: {
      User: [
        { doctype: "User", name: "ann@x.com", full_name: "Ann Xu", first_name: "Ann", email: "ann@x.com", enabled: 1 },
      ],
      ToDo: [{ doctype: "ToDo", name: "TD-1", description: "Call Ann", status: "Open", priority: "High", modified: "2026-11-01 10:00:00.000000", owner: "Administrator" }],
      Memo: MEMO_DOCS,
      ...opts.docs,
    },
  }, { handlers: opts.handlers, strict: opts.strict });
  const client = createFrappeClient({ transport: opts.wrap ? opts.wrap(transport) : transport });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const wrap = (node: React.ReactElement) => (
    <ThemeProvider defaultTheme="light" defaultLanguage={opts.lang ?? "en"} storageKeys={null}>
      <QueryClientProvider client={qc}>
        <FrappeProvider client={client} session={opts.session ?? { user: "Administrator" }}>
          {opts.services ? <FrappeFormServices value={opts.services}>{node}</FrappeFormServices> : node}
        </FrappeProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
  const node = typeof ui === "function" ? ui(client) : ui;
  const utils = render(wrap(node));
  const calls = (method?: string) => transport.store.calls.filter((c) => !method || c.method === method);
  return { transport, client, calls, rerender: (n: React.ReactElement) => utils.rerender(wrap(n)) };
}

/** A standalone FrappeFormView with every right, saving through the SIMULATED backend (savedocs). */
export function view(props: Partial<FrappeFormViewProps> & { doc: FrappeDoc; bundle?: MetaBundle }) {
  let api: FrappeApi | null = null;
  const onSave = vi.fn((d: FrappeDoc, action: "Save" | "Submit" | "Update") => (props.onSave ? props.onSave(d, action) : api!.saveDoc(d, action)));
  const el = (client: FrappeApi) => {
    api = client;
    return <FrappeFormView guardUnload={false} permissions={allRights} bundle={props.bundle ?? bundleOf(MEMO)} {...props} onSave={onSave} />;
  };
  return { el, onSave };
}
export const parsed = (v: unknown) => (typeof v === "string" ? JSON.parse(v) : v) as FrappeDoc;
export const typeInto = (el: HTMLElement, value: string) => { fireEvent.focus(el); fireEvent.change(el, { target: { value } }); fireEvent.blur(el); };
const saved: FrappeDoc = { doctype: "Memo", name: "MEMO-1", title: "Hello", kind: "A", note: "n", docstatus: 0, modified: "2026-11-01 10:00:00" };

describe("P35 FrappeFormView slots (menu, extraTabs, fieldFilter, header image, See on Website)", () => {
  it("FV.K3/K16 menu slot renders after the primary action", () => {
    const { el } = view({ doc: { ...saved, __unsaved: 1 }, menu: <button type="button">More</button> });
    setup(el);
    const buttons = screen.getAllByRole("button").map((b) => b.textContent);
    expect(buttons.indexOf("More")).toBe(buttons.indexOf("Save") + 1);
  });

  it("FV.M1 extraTabs: a form without Tab Breaks gets a Details tab plus the extra tabs; render runs only when active", () => {
    const render1 = vi.fn(() => <p>Connections body</p>);
    const { el } = view({ doc: saved, extraTabs: [{ key: "connections", label: "Connections", render: render1 }] });
    setup(el);
    const tabs = screen.getAllByRole("tab").map((t) => t.textContent);
    expect(tabs).toEqual(["Details", "Connections"]);
    expect(render1).not.toHaveBeenCalled();
    expect(screen.getByRole("textbox", { name: /Title/ })).toBeTruthy();
    fireEvent.mouseDown(screen.getByRole("tab", { name: "Connections" }), { button: 0 });
    fireEvent.click(screen.getByRole("tab", { name: "Connections" }));
    expect(screen.getByText("Connections body")).toBeTruthy();
    expect(screen.queryByRole("textbox", { name: /Title/ })).toBeNull();
    expect(render1).toHaveBeenCalled();
  });

  it("FV.M1 extraTabs are appended after the form's own tabs (keys cannot collide with Tab Break fieldnames)", () => {
    const meta: DocTypeMeta = { ...MEMO, fields: [...MEMO.fields, { fieldname: "connections", fieldtype: "Tab Break", label: "Other" }, { fieldname: "x", fieldtype: "Data", label: "X" }] };
    const { el } = view({ bundle: bundleOf(meta), doc: { ...saved, x: "1" }, extraTabs: [{ key: "connections", label: "Connections", render: () => <p>C</p> }] });
    setup(el);
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Details", "Other", "Connections"]);
  });

  it("FV.B6 fieldFilter: only accepted fields (and breaks) are laid out; hidden fields stay hidden", () => {
    const { el } = view({ doc: saved, fieldFilter: (df) => df.fieldname === "title" || df.fieldname === "note" || df.fieldname === "image" });
    setup(el);
    expect(screen.getByRole("textbox", { name: /Title/ })).toBeTruthy();
    expect(screen.getByRole("textbox", { name: /Note/ })).toBeTruthy();
    expect(screen.queryByText("Kind")).toBeNull();
    expect(screen.queryByText("More")).toBeNull(); // the Section Break was filtered: Note joins the first section
    expect(screen.queryByText("Image")).toBeNull(); // accepted but hidden: still hidden
  });

  it("FV.J9 header image from meta.image_field (initials fallback when empty)", () => {
    const { el } = view({ doc: { ...saved, image: "/files/a.png" } });
    setup(el);
    const img = document.querySelector("[data-form-image]");
    expect(img?.getAttribute("data-form-image")).toBe("/files/a.png");
    cleanup();
    setup(view({ doc: { ...saved, image: "" } }).el);
    expect(document.querySelector("[data-form-image]")).toBeNull();
    expect(screen.getByText("H")).toBeTruthy(); // initials of "Hello"
  });

  it("FV.J9 negative: a DocType without image_field shows no avatar", () => {
    setup(view({ bundle: bundleOf({ ...MEMO, image_field: undefined }), doc: saved }).el);
    expect(screen.queryByText("H")).toBeNull();
  });

  it("FV.P1-P4 See on Website: a published website generator (__onload, form.js:1149-1158) links /route in a new tab", () => {
    setup(view({ doc: { ...saved, route: "memos/hello", __onload: { is_website_generator: true, published: true } } }).el);
    const a = screen.getByRole("link", { name: /See on Website/ });
    expect(a.getAttribute("href")).toBe("/memos/hello");
    expect(a.getAttribute("target")).toBe("_blank");
  });

  it("FV.P2 See on Website is not shown when unpublished, without a route, or for a new document", () => {
    setup(view({ doc: { ...saved, route: "memos/hello", __onload: { is_website_generator: true, published: false } } }).el);
    expect(screen.queryByRole("link", { name: /See on Website/ })).toBeNull();
    cleanup();
    setup(view({ doc: { ...saved, __onload: { is_website_generator: true, published: true } } }).el);
    expect(screen.queryByRole("link", { name: /See on Website/ })).toBeNull();
    cleanup();
    setup(view({ doc: { ...saved, name: "new-memo-1", __islocal: 1, route: "x", __onload: { is_website_generator: true, published: true } } }).el);
    expect(screen.queryByRole("link", { name: /See on Website/ })).toBeNull();
  });

  it("FV.P2 See on Website without __onload: has_web_view + is_published_field + route", () => {
    const meta = { ...MEMO, has_web_view: 1, is_published_field: "published", fields: [...MEMO.fields, { fieldname: "published", fieldtype: "Check", label: "Published" }, { fieldname: "route", fieldtype: "Data", label: "Route" }] };
    setup(view({ bundle: bundleOf(meta), doc: { ...saved, published: 1, route: "m/1" } }).el);
    expect(screen.getByRole("link", { name: /See on Website/ }).getAttribute("href")).toBe("/m/1");
    cleanup();
    setup(view({ bundle: bundleOf(meta), doc: { ...saved, published: 0, route: "m/1" } }).el);
    expect(screen.queryByRole("link", { name: /See on Website/ })).toBeNull();
  });
});


const tick = (ms = 0) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const ctrlS = (target: Element | Document = document.body) => fireEvent.keyDown(target, { key: "s", ctrlKey: true });
const subDoc = (over: Partial<FrappeDoc> = {}): FrappeDoc => ({ doctype: "Sales Memo", name: "SM-1", title: "Plan", remark: "", docstatus: 0, modified: "2026-11-01 10:00:00", owner: "Administrator", ...over });
const subDocs = (over: Partial<FrappeDoc> = {}) => ({ "Sales Memo": [subDoc(over)] });

describe("F1 / H13 Ctrl+S = Desk's trigger_primary_action (desk.js:389-403)", () => {
  it("FV.H13 Ctrl+S with focus outside the form saves a dirty saved document through savedocs", async () => {
    const { el, onSave } = view({ doc: { ...MEMO_DOCS[0], note: "changed", __unsaved: 1 } });
    const { calls } = setup(el);
    expect(document.activeElement).toBe(document.body);
    ctrlS();
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    expect(onSave.mock.calls[0][1]).toBe("Save");
    await waitFor(() => expect(calls("frappe.desk.form.save.savedocs")).toHaveLength(1));
    expect(parsed(calls("frappe.desk.form.save.savedocs")[0].args.doc)).toMatchObject({ name: "MEMO-1", note: "changed" });
  });

  it("FV.H13 Ctrl+S inside a text box blurs it first: the pending edit is saved (not lost to the 500 ms debounce)", async () => {
    const { el, onSave } = view({ doc: MEMO_DOCS[0] });
    const { calls } = setup(el);
    const note = screen.getByRole("textbox", { name: /Note/ }) as HTMLInputElement;
    act(() => note.focus());
    fireEvent.change(note, { target: { value: "typed" } });
    expect(document.activeElement).toBe(note);
    ctrlS(note);
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(calls("frappe.desk.form.save.savedocs")).toHaveLength(1));
    expect(parsed(calls("frappe.desk.form.save.savedocs")[0].args.doc).note).toBe("typed");
  });

  it("FV.H13 a clean saved submittable draft: Ctrl+S runs the visible primary (Submit → its confirmation)", async () => {
    const { el, onSave } = view({ bundle: bundleOf(SUBM), doc: subDoc() });
    setup(el, { docs: subDocs() });
    expect(screen.getByRole("button", { name: "Submit" })).toBeTruthy();
    ctrlS();
    expect(await screen.findByText("Permanently Submit SM-1?")).toBeTruthy();
    expect(onSave).not.toHaveBeenCalled();
  });

  it("FV.H13 a cancelled document: Ctrl+S runs Amend (the local amendment replaces the form)", async () => {
    const onAmended = vi.fn();
    const { el } = view({ bundle: bundleOf(SUBM), doc: subDoc({ docstatus: 2 }), onAmended });
    setup(el, { docs: subDocs({ docstatus: 2 }) });
    ctrlS();
    await waitFor(() => expect(onAmended).toHaveBeenCalledTimes(1));
    expect(onAmended.mock.calls[0][0]).toMatchObject({ amended_from: "SM-1", __islocal: 1 });
  });

  it("FV.H13 negative: saveDisabled, hotkeys={false} and a form without permissions do nothing", async () => {
    for (const extra of [{ saveDisabled: true }, { hotkeys: false }, { permissions: undefined }] as Partial<FrappeFormViewProps>[]) {
      const { el, onSave } = view({ doc: { ...MEMO_DOCS[0], note: "x", __unsaved: 1 }, ...extra });
      const { calls } = setup(el);
      ctrlS();
      await tick(10);
      expect(onSave, JSON.stringify(Object.keys(extra))).not.toHaveBeenCalled();
      expect(calls("frappe.desk.form.save.savedocs")).toHaveLength(0);
      cleanup();
    }
  });

  it("FV.H13 only the topmost mounted form answers (a later form — e.g. a dialog — wins)", async () => {
    const a = view({ doc: { ...MEMO_DOCS[0], note: "a", __unsaved: 1 } });
    const b = view({ doc: { ...MEMO_DOCS[0], note: "b", __unsaved: 1 } });
    setup((c) => <>{a.el(c)}{b.el(c)}</>);
    ctrlS();
    await waitFor(() => expect(b.onSave).toHaveBeenCalledTimes(1));
    expect(a.onSave).not.toHaveBeenCalled();
  });
});

describe("F5 / H4 submitted + dirty → Update only (toolbar.js:668-689)", () => {
  it("FV.H4 editing an allow_on_submit field shows Update and no Cancel; Update sends savedocs action Update", async () => {
    const { el, onSave } = view({ bundle: bundleOf(SUBM), doc: subDoc({ docstatus: 1 }), onCancelDoc: async (d) => d });
    const { calls } = setup(el, { docs: subDocs({ docstatus: 1 }) });
    expect(screen.getByRole("button", { name: "Cancel" })).toBeTruthy(); // clean: Cancel
    typeInto(screen.getByRole("textbox", { name: /Remark/ }), "late note");
    expect(await screen.findByRole("button", { name: "Update" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Cancel" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Update" }));
    await waitFor(() => expect(calls("frappe.desk.form.save.savedocs")).toHaveLength(1));
    expect(calls("frappe.desk.form.save.savedocs")[0].args.action).toBe("Update");
    expect(parsed(calls("frappe.desk.form.save.savedocs")[0].args.doc).remark).toBe("late note");
    expect(onSave.mock.calls[0][1]).toBe("Update");
  });
});

describe("F8 / H6 Amend needs create + amend; copies start from new-doc defaults", () => {
  it("FV.H6 no Amend without the create right (form.js:1297-1298 validate_form_action('Create'))", () => {
    const noCreate = { levels: [{ ...ALL, create: false }], can: (p: string) => p !== "create" && !!(ALL as Record<string, boolean>)[p], known: true };
    setup(view({ bundle: bundleOf(SUBM), doc: subDoc({ docstatus: 2 }), permissions: noCreate }).el, { docs: subDocs({ docstatus: 2 }) });
    expect(screen.queryByRole("button", { name: "Amend" })).toBeNull();
    cleanup();
    setup(view({ bundle: bundleOf(SUBM), doc: subDoc({ docstatus: 2 }) }).el, { docs: subDocs({ docstatus: 2 }) });
    expect(screen.getByRole("button", { name: "Amend" })).toBeTruthy();
  });
});

describe("F8 / K6 copy_doc starts from get_new_doc (create_new.js:281-320)", () => {
  it("FV.K6 a Duplicate gets the no_copy field's default, __run_link_triggers, no default row for an empty required table; an amendment's rows keep _amended_from", () => {
    const child: DocTypeMeta = { name: "Memo Line", istable: 1, fields: [{ fieldname: "q", fieldtype: "Int", label: "Q", default: "1" }, { fieldname: "note", fieldtype: "Data", label: "Note", default: "dflt" }] };
    const meta: DocTypeMeta = {
      name: "Memo", fields: [
        { fieldname: "ref", fieldtype: "Data", label: "Ref", no_copy: 1, default: "X" },
        { fieldname: "title", fieldtype: "Data", label: "Title" },
        { fieldname: "lft", fieldtype: "Int", label: "Lft" },
        { fieldname: "lines", fieldtype: "Table", label: "Lines", options: "Memo Line", reqd: 1 },
        { fieldname: "extra", fieldtype: "Table", label: "Extra", options: "Memo Line" },
        { fieldname: "amended_from", fieldtype: "Link", label: "Amended From", options: "Memo", no_copy: 1 },
      ],
    };
    const b = bundleOf(meta, { "Memo Line": child });
    const src: FrappeDoc = { doctype: "Memo", name: "M-1", docstatus: 2, ref: "R-9", title: "T", lft: 4, lines: [{ doctype: "Memo Line", name: "row-a", idx: 1, q: 5, note: "" }] };
    const dup = copyDoc(b, src, { user: "u@x" });
    expect(dup).toMatchObject({ ref: "X", title: "T", __run_link_triggers: 1, owner: "u@x", modified_by: "u@x", __islocal: 1 });
    expect(dup.lft).toBeUndefined();
    expect(dup.extra).toEqual([]); // nothing to copy: no default row (get_new_doc without mandatory children)
    expect((dup.lines as FrappeDoc[])[0]).toMatchObject({ q: 5, note: "", parent: dup.name, __islocal: 1 });
    expect((dup.lines as FrappeDoc[])[0]._amended_from).toBeUndefined();
    const am = amendDoc(b, src);
    expect(am).toMatchObject({ ref: "R-9", amended_from: "M-1" }); // from_amend copies no_copy fields
    expect((am.lines as FrappeDoc[])[0]._amended_from).toBe("row-a");
  });
  it("FV.H3 frm.save('Submit') asks first (Desk savesubmit → confirm), it does not submit by itself", async () => {
    const ref = { current: null as FormController | null };
    const { el, onSave } = view({ bundle: bundleOf(SUBM), doc: subDoc(), controllerRef: ref });
    setup(el, { docs: subDocs() });
    let r: boolean | undefined;
    await act(async () => { r = await ref.current!.save("Submit"); });
    expect(r).toBe(false);
    expect(await screen.findByText("Permanently Submit SM-1?")).toBeTruthy();
    expect(onSave).not.toHaveBeenCalled();
  });
});

describe("F6 / H14 dirty state for in-app navigation", () => {
  it("FV.H14 onDirtyChange reports true on the first edit and false after the save", async () => {
    const onDirtyChange = vi.fn();
    const { el } = view({ doc: MEMO_DOCS[0], onDirtyChange });
    setup(el);
    expect(onDirtyChange).toHaveBeenLastCalledWith(false);
    typeInto(screen.getByRole("textbox", { name: /Note/ }), "edited");
    await waitFor(() => expect(onDirtyChange).toHaveBeenLastCalledWith(true));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(onDirtyChange).toHaveBeenLastCalledWith(false));
  });

  it("FV.H14 useUnsavedChangesBlocker: clean → leave; dirty → asks (the router gets the answer)", async () => {
    const asked: string[] = [];
    let guard: ReturnType<typeof useUnsavedChangesBlocker> | null = null;
    function Host() {
      const [dirty, setDirty] = React.useState(false);
      guard = useUnsavedChangesBlocker(dirty, { confirm: (m) => { asked.push(m); return false; } });
      return view({ doc: MEMO_DOCS[0], onDirtyChange: setDirty }).el(hostClient!);
    }
    let hostClient: FrappeApi | null = null;
    setup((c) => { hostClient = c; return <Host />; });
    expect(guard!.confirmLeave()).toBe(true);
    expect(asked).toEqual([]);
    typeInto(screen.getByRole("textbox", { name: /Note/ }), "edited");
    await waitFor(() => expect(guard!.dirty).toBe(true));
    expect(guard!.confirmLeave()).toBe(false);
    expect(asked).toEqual(["You have unsaved changes. Leave this page and lose them?"]);
  });
});

describe("K14 undo / redo (undo_manager.js)", () => {
  it("FV.K14 Ctrl+Z outside inputs undoes the user's last change, Ctrl+Shift+Z / Ctrl+Y redo it; the controller exposes them", async () => {
    const ref = { current: null as FormController | null };
    const note = vi.fn();
    setup(view({ doc: MEMO_DOCS[0], controllerRef: ref, events: { note } }).el);
    expect(ref.current!.canUndo).toBe(false);
    typeInto(screen.getByRole("textbox", { name: /Note/ }), "one");
    typeInto(screen.getByRole("textbox", { name: /Note/ }), "two");
    expect(ref.current!.canUndo).toBe(true);
    fireEvent.keyDown(document.body, { key: "z", ctrlKey: true });
    expect((screen.getByRole("textbox", { name: /Note/ }) as HTMLInputElement).value).toBe("one");
    fireEvent.keyDown(document.body, { key: "z", ctrlKey: true });
    expect((screen.getByRole("textbox", { name: /Note/ }) as HTMLInputElement).value).toBe("n");
    expect(ref.current!.canUndo).toBe(false);
    fireEvent.keyDown(document.body, { key: "z", ctrlKey: true, shiftKey: true });
    expect((screen.getByRole("textbox", { name: /Note/ }) as HTMLInputElement).value).toBe("one");
    fireEvent.keyDown(document.body, { key: "y", ctrlKey: true });
    expect((screen.getByRole("textbox", { name: /Note/ }) as HTMLInputElement).value).toBe("two");
    expect(ref.current!.canRedo).toBe(false);
    await waitFor(() => expect(note.mock.calls.length).toBeGreaterThanOrEqual(6)); // field events ran for every set (frm.set_value)
  });

  it("FV.K14 negative: Ctrl+Z inside a text input is the browser's; script writes are not recorded; empty → 'Nothing left to undo'", async () => {
    const ref = { current: null as FormController | null };
    setup(view({ doc: MEMO_DOCS[0], controllerRef: ref }).el);
    act(() => ref.current!.setValue("note", "by script"));
    expect(ref.current!.canUndo).toBe(false);
    typeInto(screen.getByRole("textbox", { name: /Note/ }), "typed");
    fireEvent.keyDown(screen.getByRole("textbox", { name: /Note/ }), { key: "z", ctrlKey: true });
    expect((screen.getByRole("textbox", { name: /Note/ }) as HTMLInputElement).value).toBe("typed");
    act(() => ref.current!.undo());
    act(() => ref.current!.undo());
    expect(await screen.findByText("Nothing left to undo")).toBeTruthy();
  });
});

describe("K1 / K2 custom buttons and the Create dropdown (frm.add_custom_button)", () => {
  it("FV.K1 buttons added in refresh render in the header and run their handler; K2 grouped ones form a dropdown", async () => {
    const run = vi.fn();
    const make = vi.fn();
    const events = { refresh: (frm: FormController) => { frm.addCustomButton("Notify", run); frm.addCustomButton("Task", make, "Create"); frm.addCustomButton("Event", make, "Create"); } };
    setup(view({ doc: MEMO_DOCS[0], events }).el);
    fireEvent.click(await screen.findByRole("button", { name: "Notify" }));
    expect(run).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(screen.getByRole("button", { name: "Create" }), { key: "Enter" });
    expect((await screen.findAllByRole("menuitem")).map((m) => m.textContent)).toEqual(["Task", "Event"]);
    fireEvent.click(screen.getByRole("menuitem", { name: "Event" }));
    expect(make).toHaveBeenCalledTimes(1);
  });

  it("FV.K1 buttons are cleared before every refresh (form.js:724): a button not re-added after a save is gone", async () => {
    let first = true;
    const events = { refresh: (frm: FormController) => { if (first) frm.addCustomButton("Once", () => {}); first = false; } };
    setup(view({ doc: { ...MEMO_DOCS[0], note: "x", __unsaved: 1 }, events }).el);
    expect(await screen.findByRole("button", { name: "Once" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Once" })).toBeNull());
  });
});

const FLOW: DocTypeMeta = {
  name: "Flow Memo", is_submittable: 1, autoname: "hash", title_field: "title",
  fields: [
    { fieldname: "title", fieldtype: "Data", label: "Title", reqd: 1 },
    { fieldname: "reason", fieldtype: "Data", label: "Reason", mandatory_depends_on: "eval:doc.title == 'Plan'" },
    { fieldname: "workflow_state", fieldtype: "Link", label: "Workflow State", options: "Workflow State", hidden: 1 },
  ],
  permissions: [{ role: "System Manager", permlevel: 0, read: 1, write: 1, create: 1, submit: 1, cancel: 1 }],
};
const FLOW_WF = {
  name: "Flow", document_type: "Flow Memo", workflow_state_field: "workflow_state",
  states: [{ state: "Draft", doc_status: "0", allow_edit: "System Manager" }, { state: "Approved", doc_status: "1", allow_edit: "System Manager" }],
  transitions: [{ state: "Draft", action: "Approve", next_state: "Approved", allowed: "System Manager" }],
};
const flowSetup = (over: Partial<FrappeDoc>, ui: React.ReactElement) => setup(ui, {
  meta: { "Flow Memo": [FLOW] }, workflows: { "Flow Memo": FLOW_WF as never },
  docs: { "Flow Memo": [{ doctype: "Flow Memo", name: "FM-1", title: "Plan", reason: "", docstatus: 0, workflow_state: "Draft", modified: "2026-11-01 10:00:00", owner: "Administrator", ...over }] },
});
const openActions = async () => fireEvent.keyDown(await screen.findByRole("button", { name: "Actions" }), { key: "Enter" });

describe("F2 / I1-I2 workflow action: check_mandatory → before_workflow_action → apply → after_workflow_action (form/workflow.js:96-121)", () => {
  it("FV.I2 a mandatory_depends_on field left empty blocks the transition: Missing Fields, nothing sent, no event", async () => {
    const before = vi.fn();
    const { calls } = flowSetup({}, <FrappeForm doctype="Flow Memo" name="FM-1" guardUnload={false} events={{ before_workflow_action: before }} />);
    await openActions();
    fireEvent.click(await screen.findByRole("menuitem", { name: "Approve" }));
    expect(await screen.findByRole("dialog", { name: "Missing Fields" })).toBeTruthy();
    await tick(20);
    expect(calls("frappe.model.workflow.apply_workflow")).toHaveLength(0);
    expect(before).not.toHaveBeenCalled();
  });

  it("FV.I2 with the value: before_workflow_action sees frm.selectedWorkflowAction, apply_workflow is sent, then after_workflow_action", async () => {
    const order: string[] = [];
    const events = {
      before_workflow_action: (frm: FormController) => { order.push(`before:${frm.selectedWorkflowAction}`); },
      after_workflow_action: (frm: FormController) => { order.push(`after:${frm.selectedWorkflowAction}:${String(frm.doc.workflow_state)}`); },
    };
    const { calls } = flowSetup({ reason: "budget" }, <FrappeForm doctype="Flow Memo" name="FM-1" guardUnload={false} events={events} />);
    await openActions();
    fireEvent.click(await screen.findByRole("menuitem", { name: "Approve" }));
    await waitFor(() => expect(order).toEqual(["before:Approve", "after:null:Approved"]));
    expect(calls("frappe.model.workflow.apply_workflow")).toHaveLength(1);
    expect(calls("frappe.model.workflow.apply_workflow")[0].args.action).toBe("Approve");
  });

  it("FV.I2 negative: before_workflow_action returning false stops the action (nothing sent)", async () => {
    const { calls } = flowSetup({ reason: "budget" }, <FrappeForm doctype="Flow Memo" name="FM-1" guardUnload={false} events={{ before_workflow_action: () => false }} />);
    await openActions();
    fireEvent.click(await screen.findByRole("menuitem", { name: "Approve" }));
    await tick(30);
    expect(calls("frappe.model.workflow.apply_workflow")).toHaveLength(0);
  });

  it("FV.I8 a new document of a workflow DocType starts in the default state for its docstatus (model/workflow.js:28-38)", async () => {
    const { calls } = flowSetup({}, <FrappeForm doctype="Flow Memo" guardUnload={false} />);
    typeInto(await screen.findByRole("textbox", { name: /Title/ }), "Other");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(calls("frappe.desk.form.save.savedocs")).toHaveLength(1));
    expect(parsed(calls("frappe.desk.form.save.savedocs")[0].args.doc).workflow_state).toBe("Draft");
  });
});

const VISIT: DocTypeMeta = {
  name: "Visit", autoname: "hash", title_field: "subject",
  fields: [
    { fieldname: "subject", fieldtype: "Data", label: "Subject" },
    { fieldname: "contact", fieldtype: "Link", label: "Contact", options: "Contact" },
  ],
  permissions: [{ role: "Sales User", permlevel: 0, read: 1, write: 1, create: 1 }],
};
const visitDocs = { Visit: [{ doctype: "Visit", name: "V-1", subject: "Call", contact: "C-0001", modified: "2026-11-01 10:00:00", owner: "Administrator" }] };

describe("F3 / F10 getdoc's _link_titles reach the link-title cache (load.py:62, 425-480)", () => {
  // the simulator's getdoc answers `_link_titles: {}`; a real site fills it for show_title_field_in_link targets
  // (Contact is one in 15.110: contact.en.json "show_title_field_in_link": 1) — the response is shaped here as load.py does
  const withTitles = (t: FrappeTransport): FrappeTransport => async (m, a) => {
    const r = await t(m, a);
    return m === "frappe.desk.form.load.getdoc" && a.doctype === "Visit" ? { ...r, _link_titles: { "Contact::C-0001": "Ann Contact" } } : r;
  };
  it("FV.F10 a saved form shows the title of its Link value without searching", async () => {
    const { calls } = setup(<FrappeForm doctype="Visit" name="V-1" guardUnload={false} />, { meta: { Visit: [VISIT] }, docs: visitDocs, wrap: withTitles });
    await waitFor(() => expect((screen.getByRole("combobox", { name: /Contact/ }) as HTMLInputElement).value).toBe("Ann Contact"));
    expect(calls("frappe.desk.search.search_link")).toHaveLength(0);
  });
  it("FV.F10 negative: without _link_titles the raw name is shown", async () => {
    setup(<FrappeForm doctype="Visit" name="V-1" guardUnload={false} />, { meta: { Visit: [VISIT] }, docs: visitDocs });
    await waitFor(() => expect((screen.getByRole("combobox", { name: /Contact/ }) as HTMLInputElement).value).toBe("C-0001"));
  });
  it("FV.F10 the client keeps them: getDoc → linkTitles and docinfo._link_titles", async () => {
    const t = createFixtureTransport({ meta: { Visit: [VISIT] }, docs: visitDocs });
    const api = createFrappeClient({ transport: withTitles(t) });
    const loaded = await api.getDoc("Visit", "V-1") as LoadedDocWithTitles;
    expect(loaded.linkTitles).toEqual({ "Contact::C-0001": "Ann Contact" });
    expect(loaded.docinfo._link_titles).toEqual({ "Contact::C-0001": "Ann Contact" });
    expect(linkTitlesOf({ _link_titles: { bad: "x", "A::b": "", "A::c": "C" } })).toEqual({ "A::c": "C" });
  });
});

const CONTACT_LITE: DocTypeMeta = {
  name: "Contact", autoname: "hash", quick_entry: 0, title_field: "first_name",
  fields: [{ fieldname: "first_name", fieldtype: "Data", label: "First Name", reqd: 1 }],
  permissions: [{ role: "Reader", permlevel: 0, read: 1 }, { role: "Maker", permlevel: 0, read: 1, create: 1 }],
};
const visitView = () => view({ bundle: bundleOf(VISIT), doc: visitDocs.Visit[0] as FrappeDoc });

describe("F4 / F6, F8 Link: 'Create a new X' needs the target's create right, the open link its read right (link.js:323-334)", () => {
  const focusLink = async () => {
    const box = screen.getByRole("combobox", { name: /Contact/ });
    act(() => (box as HTMLInputElement).focus());
    fireEvent.change(box, { target: { value: "An" } });
    await tick(600); // the 500 ms search debounce
    return box;
  };
  it("FV.F8 the open-record link shows for a role with read on the target, not for one without (rule 9: no roles → none)", async () => {
    for (const [roles, expected] of [[["Reader"], true], [["Nobody"], false], [undefined, false]] as const) {
      const { calls } = setup(visitView().el, { meta: { Visit: [VISIT], Contact: [CONTACT_LITE] }, docs: visitDocs, session: { user: "u@x", ...(roles ? { roles: [...roles] } : {}) } });
      if (roles) await waitFor(() => expect(calls("frappe.desk.form.load.getdoctype").some((c) => c.args.doctype === "Contact")).toBe(true));
      await tick(20);
      expect(!!document.querySelector('a[href="/app/contact/C-0001"]'), String(roles)).toBe(expected);
      if (!roles) expect(calls("frappe.desk.form.load.getdoctype")).toHaveLength(0); // nothing to evaluate: no request
      cleanup();
    }
  });
  it("FV.F6 'Create a new Contact' is offered with create + onCreateNew; not without the create right; the app's canCreate decides alone", async () => {
    const onCreateNew = vi.fn();
    const cases: Array<[string[], Partial<FormServices>, boolean]> = [
      [["Maker"], { onCreateNew }, true],
      [["Reader"], { onCreateNew }, false],
      [["Reader"], { onCreateNew, canCreate: () => true }, true],
    ];
    for (const [roles, services, expected] of cases) {
      setup(visitView().el, { meta: { Visit: [VISIT], Contact: [CONTACT_LITE] }, docs: visitDocs, session: { user: "u@x", roles }, services });
      await focusLink();
      await tick(40);
      expect(!!screen.queryByRole("option", { name: "Create a new Contact" }), `${roles} ${Object.keys(services)}`).toBe(expected);
      cleanup();
    }
    expect(onCreateNew).not.toHaveBeenCalled();
  });
  it("FV.F6 the Administrator gets 'Create a new X' without a meta request when the app handles it", async () => {
    const onCreateNew = vi.fn();
    const { calls } = setup(visitView().el, { meta: { Visit: [VISIT], Contact: [CONTACT_LITE] }, docs: visitDocs, services: { onCreateNew } });
    await focusLink();
    fireEvent.click(await screen.findByRole("option", { name: "Create a new Contact" }));
    expect(onCreateNew).toHaveBeenCalledWith(expect.objectContaining({ doctype: "Contact" }));
    expect(calls("frappe.desk.form.load.getdoctype")).toHaveLength(0);
  });
});

describe("A43 server save errors on the fields they name (base_document.py:738-776, document.py:950-982)", () => {
  it("FV.A43 LinkValidationError (strict SIMULATED save): 'Could not find Assigned By: …' marks Assigned By; editing it clears the mark", async () => {
    const ref = { current: null as FormController | null };
    const { calls } = setup(<FrappeForm doctype="ToDo" name="TD-1" guardUnload={false} controllerRef={ref} />, { strict: true });
    await screen.findByRole("combobox", { name: /Assigned By/ });
    act(() => ref.current!.setValue("assigned_by", "nobody@x.com")); // a script write: no client-side validate_link
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(calls("frappe.desk.form.save.savedocs")).toHaveLength(1));
    // Desk's message dialog says it (0.11.0-dev.11); closing it leaves the field marked
    const dialog = await screen.findByRole("dialog");
    expect(dialog.textContent).toContain("Could not find Assigned By");
    fireEvent.keyDown(dialog, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const box = await screen.findByRole("combobox", { name: /Assigned By/ });
    await waitFor(() => expect(box.getAttribute("aria-invalid")).toBe("true"));
    const msgId = box.getAttribute("aria-describedby")!;
    expect(document.getElementById(msgId)?.textContent).toBe("Could not find Assigned By: nobody@x.com");
    act(() => ref.current!.setValue("assigned_by", "ann@x.com"));
    await waitFor(() => expect(screen.getByRole("combobox", { name: /Assigned By/ }).getAttribute("aria-invalid")).toBeNull());
  });

  it("FV.A43 MandatoryError (response shaped as document.py:963 + base_document.py:758): the named field shows the server's line", async () => {
    // the client check passed (the value is set locally); the server still found it empty (e.g. only an empty tag)
    const wrap = (t: FrappeTransport): FrappeTransport => async (m, a) => {
      if (m === "frappe.desk.form.save.savedocs") throw toFrappeError(417, { exc_type: "MandatoryError", exception: "frappe.exceptions.MandatoryError: [ToDo, TD-1]: description", _server_messages: JSON.stringify([JSON.stringify({ message: "Error: Value missing for ToDo: Description" })]) });
      return t(m, a);
    };
    setup(<FrappeForm doctype="ToDo" name="TD-1" guardUnload={false} />, { wrap });
    const ed = await screen.findByRole("textbox", { name: /Description/ });
    ed.innerHTML = "<p>Edited</p>"; fireEvent.input(ed); fireEvent.blur(ed);
    fireEvent.click(await screen.findByRole("button", { name: "Save" }));
    // under the field (its message element), without the "Error:" prefix; Desk's message dialog keeps the whole server text
    const dialog = await screen.findByRole("dialog");
    expect(dialog.textContent).toContain("Error: Value missing for ToDo: Description");
    const line = await screen.findByText("Value missing for ToDo: Description", { ignore: "[role=dialog] *" } as never);
    expect(line.id).toMatch(/-msg$/);
  });

  it("FV.A43 fieldErrorsFromFrappeError: parent / child / translated labels; other errors map nothing", () => {
    const bundle = bundleOf(
      { name: "Order", fields: [{ fieldname: "customer", fieldtype: "Link", label: "Customer", options: "Customer" }, { fieldname: "items", fieldtype: "Table", label: "Items", options: "Order Item" }, { fieldname: "note", fieldtype: "Data", label: "Note", reqd: 1 }] },
      { "Order Item": { name: "Order Item", istable: 1, fields: [{ fieldname: "item", fieldtype: "Link", label: "Item", options: "Item" }, { fieldname: "qty", fieldtype: "Int", label: "Qty", reqd: 1 }] } },
    );
    const link = { excType: "LinkValidationError", messages: [{ message: "Could not find Customer: ACME, Row #2: Item: <b>X-1</b>" }] };
    expect(fieldErrorsFromFrappeError(link, bundle)).toEqual({ customer: "Could not find Customer: ACME", items: "Could not find Row #2: Item: X-1" });
    const mand = { excType: "MandatoryError", messages: [{ message: "Error: <strong>Order Item</strong> Row #1: Value missing for: Qty" }, { message: "Error: Value missing for Order: ملاحظة" }] };
    expect(fieldErrorsFromFrappeError(mand, bundle, (l) => (l === "Note" ? "ملاحظة" : l))).toEqual({ items: "Order Item Row #1: Value missing for: Qty", note: "Value missing for Order: ملاحظة" });
    expect(fieldErrorsFromFrappeError({ excType: "ValidationError", messages: [{ message: "Could not find Customer: ACME" }] }, bundle)).toEqual({});
  });
});

describe("E2 / D8 user defaults from the boot into a new document (defaults.js:4-41)", () => {
  it("FV.E2 userDefaultsFromBoot: user defaults, the is_default User Permission wins, a single allowed value counts", () => {
    const boot = readFrappeBoot({
      user: "u@x", roles: ["Sales User"],
      defaults: { company: "ACME", Territory: ["North", "South"], blank: "" },
      user_permissions: { Contact: [{ doc: "C-0002" }, { doc: "C-0001", is_default: 1 }], Region: [{ doc: "EU" }], Territory: [{ doc: "North" }, { doc: "South" }] },
    });
    expect(boot?.userDefaults).toEqual({ company: "ACME", Territory: ["North", "South"], Contact: "C-0001", Region: "EU" });
    expect(userDefaultsFromBoot({})).toBeUndefined();
  });
  it("FV.E2 FrappeForm newDocDefaults.userDefaults pre-fill a Link to that DocType (and the field default still wins)", async () => {
    const userDefaults = { Contact: "C-0001" };
    const contacts = { Contact: [{ doctype: "Contact", name: "C-0001", first_name: "Ann" }, { doctype: "Contact", name: "C-0009", first_name: "Bo" }] };
    const { calls } = setup(<FrappeForm doctype="Visit" newDocDefaults={{ userDefaults }} guardUnload={false} />, { meta: { Visit: [VISIT], Contact: [CONTACT_LITE] }, docs: contacts });
    await waitFor(() => expect(calls("frappe.client.validate_link").some((c) => c.args.docname === "C-0001")).toBe(true)); // form.js:569 link triggers
    await tick(20);
    expect((screen.getByRole("combobox", { name: /Contact/ }) as HTMLInputElement).value).toBe("C-0001");
    cleanup();
    const withDefault = { ...VISIT, fields: VISIT.fields.map((f) => (f.fieldname === "contact" ? { ...f, default: "C-0009" } : f)) };
    setup(<FrappeForm doctype="Visit" newDocDefaults={{ userDefaults }} guardUnload={false} />, { meta: { Visit: [withDefault], Contact: [CONTACT_LITE] }, docs: contacts });
    await waitFor(() => expect((screen.getByRole("combobox", { name: /Contact/ }) as HTMLInputElement).value).toBe("C-0009"));
  });
});

// ---- test-only gaps (A-form.md gap 4): behaviour implemented before P35, now exercised ----
const ITEM: DocTypeMeta = {
  name: "Order Item", istable: 1, editable_grid: 0,
  fields: [
    { fieldname: "item", fieldtype: "Data", label: "Item", in_list_view: 1 },
    { fieldname: "qty", fieldtype: "Int", label: "Qty", in_list_view: 1 },
  ],
};
const ORDER: DocTypeMeta = {
  name: "Order", autoname: "hash", title_field: "title",
  fields: [
    { fieldname: "title", fieldtype: "Data", label: "Title" },
    { fieldname: "items", fieldtype: "Table", label: "Items", options: "Order Item" },
    { fieldname: "more", fieldtype: "Section Break", label: "More", collapsible: 1 },
    { fieldname: "remarks", fieldtype: "Data", label: "Remarks" },
    { fieldname: "ghost_sec", fieldtype: "Section Break", label: "Ghost" },
    { fieldname: "ghost", fieldtype: "Data", label: "Ghost field", hidden: 1 },
  ],
};
const orderDoc = (over: Partial<FrappeDoc> = {}): FrappeDoc => ({
  doctype: "Order", name: "O-1", title: "First", remarks: "", modified: "2026-11-01 10:00:00", docstatus: 0,
  items: [
    { doctype: "Order Item", name: "r1", idx: 1, item: "Apple", qty: 1, parent: "O-1", parentfield: "items", parenttype: "Order" },
    { doctype: "Order Item", name: "r2", idx: 2, item: "Pear", qty: 2, parent: "O-1", parentfield: "items", parenttype: "Order" },
  ],
  ...over,
});
const orderView = (p: Partial<FrappeFormViewProps> = {}, meta: DocTypeMeta = ORDER, item: DocTypeMeta = ITEM) => view({ bundle: bundleOf(meta, { "Order Item": item }), doc: orderDoc(), ...p });
const orderSetup = (el: Ui) => setup(el, { meta: { Order: [ORDER, ITEM], "Order Item": [ITEM] }, docs: { Order: [orderDoc()] } });
const rowMenu = async (n: number) => fireEvent.keyDown(screen.getByRole("button", { name: `Row ${n} actions` }), { key: "Enter" });
const itemsOf = (ref: { current: FormController | null }) => (ref.current!.doc.items as FrappeDoc[]).map((r) => `${r.idx}:${String(r.item)}`);

describe("G child tables through FrappeFormView", () => {
  it("FV.G5 row form: Edit Row opens 'Editing Row #1 · Items', edits write the row, form_render + items_on_form_rendered fire; Insert Below / Delete", async () => {
    const ref = { current: null as FormController | null };
    const seen: string[] = [];
    const events = { items_on_form_rendered: (_f: FormController, _cdt?: string, cdn?: string) => { seen.push(`rendered:${cdn}`); } };
    const childEvents = { "Order Item": { form_render: (_f: FormController, cdt?: string, cdn?: string) => { seen.push(`form_render:${cdt}:${cdn}`); } } };
    orderSetup(orderView({ controllerRef: ref, events, childEvents }).el);
    await rowMenu(1);
    fireEvent.click(await screen.findByRole("menuitem", { name: "Edit Row" }));
    const dlg = await screen.findByRole("dialog", { name: "Editing Row #1 · Items" });
    await waitFor(() => expect(seen).toEqual(["form_render:Order Item:r1", "rendered:r1"]));
    const qty = within(dlg).getByRole("textbox", { name: "Qty" });
    fireEvent.focus(qty); fireEvent.change(qty, { target: { value: "9" } }); fireEvent.blur(qty);
    expect((ref.current!.doc.items as FrappeDoc[])[0].qty).toBe(9);
    fireEvent.click(within(dlg).getByRole("button", { name: "Insert Below" }));
    expect(itemsOf(ref)).toEqual(["1:Apple", "2:undefined", "3:Pear"]);
    const dlg2 = await screen.findByRole("dialog", { name: "Editing Row #2 · Items" });
    fireEvent.click(within(dlg2).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(itemsOf(ref)).toEqual(["1:Apple", "2:Pear"]));
  });

  it("FV.G4 Move Down / Move Up reorder rows (idx 1..n) and fire items_move with the moved row", async () => {
    const ref = { current: null as FormController | null };
    const moved: Array<string | undefined> = [];
    orderSetup(orderView({ controllerRef: ref, events: { items_move: (_f, _cdt, cdn) => { moved.push(cdn); } } }).el);
    await rowMenu(1);
    fireEvent.click(await screen.findByRole("menuitem", { name: "Move Down" }));
    expect(itemsOf(ref)).toEqual(["1:Pear", "2:Apple"]);
    await waitFor(() => expect(moved).toEqual(["r1"]));
    await rowMenu(1);
    expect((await screen.findByRole("menuitem", { name: "Move Up" })).getAttribute("data-disabled")).not.toBeNull(); // first row
  });

  it("FV.G13 grid flags from the meta: cannot_add_rows / cannot_delete_rows hide their controls; static_rows makes the grid read-only", async () => {
    const flag = (f: Record<string, unknown>) => ({ ...ORDER, fields: ORDER.fields.map((x) => (x.fieldname === "items" ? { ...x, ...f } : x)) });
    orderSetup(orderView({}, flag({ cannot_add_rows: 1 })).el);
    expect(screen.queryByRole("button", { name: "Add Row" })).toBeNull();
    await rowMenu(1);
    expect(screen.queryByRole("menuitem", { name: "Insert Above" })).toBeNull();
    expect(screen.getByRole("menuitem", { name: "Delete" })).toBeTruthy();
    cleanup();
    orderSetup(orderView({}, flag({ cannot_delete_rows: 1 })).el);
    expect(screen.getByRole("button", { name: "Add Row" })).toBeTruthy();
    await rowMenu(1);
    expect(screen.queryByRole("menuitem", { name: "Delete" })).toBeNull();
    cleanup();
    orderSetup(orderView({}, flag({ static_rows: 1 })).el);
    expect(screen.queryByRole("button", { name: "Add Row" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Row 1 actions" })).toBeNull();
  });

  it("FV.G14 a child field change runs childEvents[child][field] with (frm, cdt, cdn) — not the parent's handler", async () => {
    const ref = { current: null as FormController | null };
    const child = vi.fn();
    const parent = vi.fn();
    orderSetup(orderView({ controllerRef: ref, childEvents: { "Order Item": { qty: child } }, events: { qty: parent } }).el);
    act(() => ref.current!.setRowValue("items", "r2", "qty", 5));
    await waitFor(() => expect(child).toHaveBeenCalledTimes(1));
    expect(child.mock.calls[0].slice(1)).toEqual(["Order Item", "r2"]);
    expect(parent).not.toHaveBeenCalled();
  });
});

describe("H / B / J lifecycle and layout details", () => {
  it("FV.H11 a double click on Save sends one savedocs", async () => {
    const { el } = view({ doc: { ...MEMO_DOCS[0], note: "x", __unsaved: 1 } });
    const { calls } = setup(el);
    const save = screen.getByRole("button", { name: "Save" });
    fireEvent.click(save);
    fireEvent.click(save);
    await waitFor(() => expect(screen.getByRole("status").textContent).toBe("Saved"));
    expect(calls("frappe.desk.form.save.savedocs")).toHaveLength(1);
  });

  it("FV.B4 a collapsible section starts closed, toggles with aria-expanded; B8 a section whose fields are all hidden is not rendered", () => {
    orderSetup(orderView().el);
    const toggle = screen.getByRole("button", { name: "More" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("textbox", { name: "Remarks" })).toBeNull();
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("textbox", { name: "Remarks" })).toBeTruthy();
    expect(screen.queryByText("Ghost")).toBeNull();
  });

  it("FV.B4 a required field forces its section open only while it is null (section.js:150) — not for ''", () => {
    const reqd: DocTypeMeta = { ...ORDER, fields: ORDER.fields.map((f) => (f.fieldname === "remarks" ? { ...f, reqd: 1 as const } : f)) };
    orderSetup(view({ bundle: bundleOf(reqd, { "Order Item": ITEM }), doc: orderDoc({ remarks: null }) }).el);
    expect(screen.getByRole("button", { name: "More" }).getAttribute("aria-expanded")).toBe("true");
    cleanup();
    orderSetup(view({ bundle: bundleOf(reqd, { "Order Item": ITEM }), doc: orderDoc({ remarks: "" }) }).el);
    expect(screen.getByRole("button", { name: "More" }).getAttribute("aria-expanded")).toBe("false");
  });

  it("FV.D11 a tab whose fields are all permlevel 1 is hidden for a user who cannot read level 1", () => {
    const meta = { ...MEMO, fields: [...MEMO.fields, { fieldname: "audit_tab", fieldtype: "Tab Break", label: "Audit" }, { fieldname: "audit", fieldtype: "Data", label: "Audit note", permlevel: 1 }] };
    const level0 = { levels: [ALL], can: (p: string, lvl = 0) => lvl === 0 && !!(ALL as Record<string, boolean>)[p], known: true };
    setup(view({ bundle: bundleOf(meta), doc: { ...MEMO_DOCS[0], audit: "x" }, permissions: level0 }).el);
    expect(screen.queryByRole("tab", { name: "Audit" })).toBeNull();
    cleanup();
    setup(view({ bundle: bundleOf(meta), doc: { ...MEMO_DOCS[0], audit: "x" }, permissions: { ...allRights, levels: [ALL, { read: true }] } }).el);
    expect(screen.getByRole("tab", { name: "Audit" })).toBeTruthy();
  });

  it("FV.J11 the heading follows the title field as it is edited, with Not Saved", async () => {
    setup(view({ doc: MEMO_DOCS[0] }).el);
    expect(screen.getByRole("heading", { name: "Hello" })).toBeTruthy();
    typeInto(screen.getByRole("textbox", { name: /Title/ }), "Renamed");
    expect(await screen.findByRole("heading", { name: "Renamed" })).toBeTruthy();
    expect(screen.getByText("Not Saved")).toBeTruthy();
  });
});

describe("E / F Link details on the real ToDo meta (SIMULATED server)", () => {
  it("FV.E6 a Link change on a saved doc writes the fetch_from target and marks the doc Not Saved; F5 clearing empties the target", async () => {
    const ref = { current: null as FormController | null };
    const { calls } = setup(<FrappeForm doctype="ToDo" name="TD-1" guardUnload={false} controllerRef={ref} />);
    const box = await screen.findByRole("combobox", { name: /Assigned By/ });
    fireEvent.focus(box); fireEvent.change(box, { target: { value: "ann@x.com" } }); fireEvent.blur(box);
    await waitFor(() => expect(ref.current!.doc.assigned_by_full_name).toBe("Ann Xu"));
    expect(calls("frappe.client.validate_link")[0].args).toMatchObject({ doctype: "User", docname: "ann@x.com" });
    expect(screen.getByText("Not Saved")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    await waitFor(() => expect(ref.current!.doc.assigned_by).toBeNull());
    expect(ref.current!.doc.assigned_by_full_name).toBe("");
  });

  it("FV.F9 search states: 'Searching…' while pending, 'Search failed' on an error, 'No results' when empty", async () => {
    let release: () => void = () => {};
    let mode: "slow" | "fail" | "empty" = "slow";
    const wrap = (t: FrappeTransport): FrappeTransport => async (m, a) => {
      if (m === "frappe.desk.search.search_link") {
        if (mode === "slow") await new Promise<void>((r) => { release = r; });
        if (mode === "fail") throw toFrappeError(500, { exc_type: "Exception" });
        if (mode === "empty") return { message: [] };
      }
      return t(m, a);
    };
    setup(<FrappeForm doctype="ToDo" name="TD-1" guardUnload={false} />, { wrap });
    const box = await screen.findByRole("combobox", { name: /Assigned By/ });
    act(() => (box as HTMLInputElement).focus());
    fireEvent.change(box, { target: { value: "a" } });
    await tick(600);
    expect(screen.getByText("Searching…")).toBeTruthy();
    await act(async () => { release(); });
    mode = "fail";
    fireEvent.change(box, { target: { value: "an" } });
    expect(await screen.findByText("Search failed", undefined, { timeout: 2000 })).toBeTruthy();
    mode = "empty";
    fireEvent.change(box, { target: { value: "ann" } });
    expect(await screen.findByText("No results", undefined, { timeout: 2000 })).toBeTruthy();
  });
});
