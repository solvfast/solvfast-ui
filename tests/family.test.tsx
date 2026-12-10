/**
 * Families — FamilyTabs (Core) and the Frappe family screens (FrappeNewFamilyRecord, FrappeFamilyRecord, FrappeTypeForm,
 * fetchFamilyTypes / fetchFamilyRecord) on the in-package SIMULATOR (`createFixtureTransport`): a parent "Ticket", a
 * registry "Ticket Type" laid out as a Sayr registry, and two type DocTypes. SIMULATED, never a real site.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { act, cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import { createFrappeClient } from "../src/frappe/client";
import { FrappeProvider } from "../src/frappe/FrappeProvider";
import type { DocPerm, DocTypeMeta, FrappeDoc } from "../src/frappe/contract";
import { createFixtureTransport } from "../src/frappe/testing";
import * as core from "../src";
import { FamilyTabs } from "../src/record";
import {
  FrappeFamilyRecord, FrappeNewFamilyRecord, FrappeTypeForm, fetchFamilyRecord, fetchFamilyTypes, type FamilyDescriptor,
  type TypeDesignerContext,
} from "../src/frappe";

beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  const proto = Element.prototype as unknown as Record<string, unknown>;
  for (const m of ["scrollIntoView", "setPointerCapture", "releasePointerCapture"]) proto[m] ??= () => {};
  proto.hasPointerCapture ??= () => false;
});
afterEach(() => cleanup());

const T = "2026-11-10 09:00:00.000000";
const ALL: DocPerm[] = [{ role: "System Manager", permlevel: 0, read: 1, write: 1, create: 1, delete: 1 }, { role: "Agent", permlevel: 0, read: 1 }];
const REGISTRY: DocTypeMeta = {
  name: "Ticket Type", autoname: "field:type_name", title_field: "type_name", permissions: ALL,
  fields: [
    { fieldname: "type_name", fieldtype: "Data", label: "Name", reqd: 1 },
    { fieldname: "type_name_ar", fieldtype: "Data", label: "Arabic Name" },
    { fieldname: "description", fieldtype: "Small Text", label: "Description" },
    { fieldname: "type_doctype", fieldtype: "Link", label: "Records DocType", options: "DocType", read_only: 1 },
    { fieldname: "enabled", fieldtype: "Check", label: "Enabled", default: "1" },
    { fieldname: "configuration_section", fieldtype: "Section Break", label: "Configuration" },
    { fieldname: "lifecycle", fieldtype: "Link", label: "Linked Lifecycle", options: "Sear Lifecycle" },
    { fieldname: "sla_policy", fieldtype: "Link", label: "SLA Policy", options: "Sear SLA Policy" },
    { fieldname: "configuration_column", fieldtype: "Column Break" },
    { fieldname: "assignment_profile", fieldtype: "Link", label: "Assignment Profile", options: "Sear Assignment Profile" },
    { fieldname: "wizard_mode", fieldtype: "Check", label: "Wizard Mode" },
  ],
};
const PARENT: DocTypeMeta = {
  name: "Ticket", autoname: "TKT-.#####", permissions: ALL,
  fields: [
    { fieldname: "title", fieldtype: "Data", label: "Title" },
    { fieldname: "inheritance_type", fieldtype: "Link", label: "Type", options: "Ticket Type", read_only: 1 },
    { fieldname: "inheritance_doctype", fieldtype: "Link", label: "Record Type", options: "DocType", read_only: 1 },
    { fieldname: "inheritance_record", fieldtype: "Dynamic Link", label: "Record", options: "inheritance_doctype", read_only: 1 },
  ],
};
const typeDoctype = (name: string): DocTypeMeta => ({
  name, autoname: "hash", permissions: ALL,
  fields: [
    { fieldname: "title", fieldtype: "Data", label: "Title" },
    { fieldname: "own_tab", fieldtype: "Tab Break", label: "Refund Details" },
    { fieldname: "booking", fieldtype: "Data", label: "Booking Reference" },
  ],
});
const row = (doctype: string, name: string, extra: Record<string, unknown>) => ({ doctype, name, owner: "Administrator", creation: T, modified: T, docstatus: 0, ...extra }) as FrappeDoc;
const FAMILY: FamilyDescriptor = { parent: "Ticket", registry: "Ticket Type", labelField: "type_name", labelArField: "type_name_ar" };

function site(registry: DocTypeMeta = REGISTRY) {
  const t = createFixtureTransport({
    meta: { "Ticket Type": [registry], Ticket: [PARENT], "Ticket Refund Request": [typeDoctype("Ticket Refund Request")], "Ticket Complaint": [typeDoctype("Ticket Complaint")] },
    docs: {
      "Ticket Type": [
        row("Ticket Type", "Refund Request", { type_name: "Refund Request", type_name_ar: "طلب استرداد", type_doctype: "Ticket Refund Request", enabled: 1, description: "Money back" }),
        row("Ticket Type", "Complaint", { type_name: "Complaint", type_doctype: "Ticket Complaint", enabled: 1, wizard_mode: 1 }),
        row("Ticket Type", "Retired", { type_name: "Retired", type_doctype: "Ticket Complaint", enabled: 0 }),
        row("Ticket Type", "Unmade", { type_name: "Unmade", enabled: 1 }),
      ],
      Ticket: [row("Ticket", "TKT-00042", { title: "Refund for 5521", inheritance_type: "Refund Request", inheritance_doctype: "Ticket Refund Request", inheritance_record: "TKT-00042" })],
      "Ticket Refund Request": [row("Ticket Refund Request", "TKT-00042", { title: "Refund for 5521", booking: "BK-5521" })],
    },
  });
  return { t, client: createFrappeClient({ transport: t }) };
}
type Site = ReturnType<typeof site>;
function mount(s: Site, ui: React.ReactElement, language: "en" | "ar" = "en", session: { user: string; roles?: string[] } = { user: "Administrator", roles: ["System Manager"] }) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <FrappeProvider client={s.client} queryClient={qc} session={session}>
        <ThemeProvider defaultLanguage={language} storageKeys={null}>{ui}</ThemeProvider>
      </FrappeProvider>
    </QueryClientProvider>,
  );
}

describe("FAM.tabs — FamilyTabs (Core)", () => {
  it("FAM.tabs.1 is the core entry's export and shows Records | Types; a click asks the app to route", () => {
    expect(core.FamilyTabs).toBe(FamilyTabs);
    const onChange = vi.fn();
    render(<ThemeProvider storageKeys={null}><FamilyTabs active="records" onChange={onChange} types={{ label: { en: "Ticket Types", ar: "أنواع التذاكر" } }} /></ThemeProvider>);
    expect(screen.getByRole("tab", { name: "Records" })).toBeTruthy();
    const types = screen.getByRole("tab", { name: "Ticket Types" });
    fireEvent.mouseDown(types);
    expect(onChange).toHaveBeenCalledWith("types");
  });

  it("FAM.tabs.2 records={false} leaves Types alone; Arabic labels", () => {
    render(<ThemeProvider defaultLanguage="ar" storageKeys={null}><FamilyTabs active="types" onChange={() => {}} records={false} /></ThemeProvider>);
    expect(screen.queryByRole("tab", { name: "السجلات" })).toBeNull();
    expect(screen.getByRole("tab", { name: "الأنواع" })).toBeTruthy();
  });
});

describe("FAM.data — fetchFamilyTypes / fetchFamilyRecord (SIMULATED)", () => {
  it("FAM.data.1 offers only enabled types that have a DocType, with both names; a field the registry lacks is not asked for", async () => {
    const s = site();
    const types = await fetchFamilyTypes(s.client as never, FAMILY);
    expect(types.map((x) => x.name)).toEqual(["Complaint", "Refund Request"]);
    expect(types[1]).toMatchObject({ doctype: "Ticket Refund Request", label: { en: "Refund Request", ar: "طلب استرداد" }, description: "Money back" });
    expect(types[0].label).toEqual({ en: "Complaint", ar: "Complaint" });
    expect(types.map((x) => x.wizard)).toEqual([true, false]);
    const asked = s.t.store.calls.find((c) => c.method === "frappe.client.get_list")!.args.fields as string;
    expect(asked).not.toContain("color");
  });

  it("FAM.data.2 a parent row names its record; a missing row is not-found", async () => {
    const s = site();
    expect(await fetchFamilyRecord(s.client as never, FAMILY, "TKT-00042")).toEqual({ doctype: "Ticket Refund Request", name: "TKT-00042", type: "Refund Request" });
    await expect(fetchFamilyRecord(s.client as never, FAMILY, "TKT-99999")).rejects.toThrow("not-found");
  });
});

describe("FAM.screens — the Frappe family screens (SIMULATED)", () => {
  it("FAM.screens.1 FrappeFamilyRecord opens the record in its type's DocType", async () => {
    mount(site(), <FrappeFamilyRecord family={FAMILY} name="TKT-00042" />);
    expect(await screen.findByDisplayValue("Refund for 5521", {}, { timeout: 3000 })).toBeTruthy();
  });

  it("FAM.screens.2 FrappeFamilyRecord says when the parent row is missing (Arabic)", async () => {
    mount(site(), <FrappeFamilyRecord family={FAMILY} name="TKT-99999" />, "ar");
    expect(await screen.findByText("لم يُعثر على هذا السجل.")).toBeTruthy();
  });

  it("FAM.screens.3 FrappeNewFamilyRecord shows the chosen type's fields in one list and creates the record there", async () => {
    const s = site();
    const onCreated = vi.fn();
    mount(s, <FrappeNewFamilyRecord family={FAMILY} defaultType="Refund Request" onCreated={onCreated} />);
    const booking = await screen.findByRole("textbox", { name: /Booking Reference/ }, { timeout: 3000 });
    expect(screen.queryByRole("tab", { name: "Refund Details" })).toBeNull();
    // The form commits a typed value on blur, as Desk does.
    fireEvent.focus(booking);
    fireEvent.change(booking, { target: { value: "BK-7000" } });
    fireEvent.blur(booking);
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => expect(onCreated).toHaveBeenCalled());
    const [doc, type] = onCreated.mock.calls[0];
    expect(doc).toMatchObject({ doctype: "Ticket Refund Request", booking: "BK-7000" });
    expect(type.name).toBe("Refund Request");
  });

  it("FAM.screens.4 FrappeNewFamilyRecord without a type asks for one; Create waits", async () => {
    mount(site(), <FrappeNewFamilyRecord family={FAMILY} onCreated={() => {}} onCancel={() => {}} />);
    expect(await screen.findByText("Choose a type to see its fields")).toBeTruthy();
    // 0.11.0 final: Create appears once the per-type create rights are known (fail closed before)
    expect(((await screen.findByRole("button", { name: "Create" }, { timeout: 3000 })) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole("button", { name: "Cancel" })).toBeTruthy();
  });

  it("FAM.screens.4b (0.11.0 final) per-type create right: types the user may not create are not offered; none creatable → no Create button", async () => {
    const { unmount } = mount(site(), <FrappeNewFamilyRecord family={FAMILY} onCreated={() => {}} canCreate={(x) => x.name === "Refund Request"} />);
    const box = await screen.findByRole("combobox", { name: /Type/ }, { timeout: 3000 });
    fireEvent.focus(box);
    fireEvent.change(box, { target: { value: "" } });
    await waitFor(() => expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["Refund Request"]));
    unmount();
    mount(site(), <FrappeNewFamilyRecord family={FAMILY} onCreated={() => {}} onCancel={() => {}} canCreate={() => false} />);
    await screen.findByRole("button", { name: "Cancel" }, { timeout: 3000 });
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByRole("button", { name: "Create" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Next" })).toBeNull();
  });

  it("FAM.screens.4c (0.11.0 final) a defaultType the user may not create is not opened", async () => {
    mount(site(), <FrappeNewFamilyRecord family={FAMILY} defaultType="Refund Request" onCreated={() => {}} canCreate={() => undefined} />);
    expect(await screen.findByText("Choose a type to see its fields")).toBeTruthy();
    expect(screen.queryByRole("textbox", { name: /Booking Reference/ })).toBeNull();
  });

  it("FAM.screens.4d (dev.16, unified) the host offers a type whose DocType refuses create → Create shown disabled with the reason", async () => {
    const onCreated = vi.fn();
    mount(site(), <FrappeNewFamilyRecord family={FAMILY} defaultType="Refund Request" onCreated={onCreated} canCreate={() => true} />, "en", { user: "agent@x.org", roles: ["Agent"] });
    await waitFor(() => expect(screen.getByRole("button", { name: "Create" }).closest("[data-denied]")).not.toBeNull(), { timeout: 3000 });
    const b = screen.getByRole("button", { name: "Create" }) as HTMLButtonElement;
    expect(b.disabled).toBe(true);
    expect(b.closest("[data-denied]")!.getAttribute("title")).toBe("You don't have permission to create Refund Request");
    fireEvent.click(b);
    expect(onCreated).not.toHaveBeenCalled();
  });

  it("FAM.screens.10 the type is a link field: typing searches the types (either language), picking chooses, clearing empties", async () => {
    mount(site(), <FrappeNewFamilyRecord family={FAMILY} onCreated={() => {}} />);
    const box = await screen.findByRole("combobox", { name: /Type/ }, { timeout: 3000 });
    fireEvent.focus(box);
    fireEvent.change(box, { target: { value: "استرداد" } });
    await waitFor(() => expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["Refund Request"]));
    fireEvent.click(screen.getByRole("option", { name: "Refund Request" }));
    await screen.findByRole("textbox", { name: /Booking Reference/ }, { timeout: 3000 });
    expect((box as HTMLInputElement).value).toBe("Refund Request");
    fireEvent.click(screen.getByRole("button", { name: /Clear/ }));
    expect(await screen.findByText("Choose a type to see its fields")).toBeTruthy();
    expect((box as HTMLInputElement).value).toBe("");
    expect((screen.getByRole("button", { name: "Create" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("FAM.screens.11 clearing the type after filling fields asks first; Keep keeps the type", async () => {
    mount(site(), <FrappeNewFamilyRecord family={FAMILY} defaultType="Refund Request" onCreated={() => {}} />);
    const booking = await screen.findByRole("textbox", { name: /Booking Reference/ }, { timeout: 3000 });
    fireEvent.focus(booking); fireEvent.change(booking, { target: { value: "BK-1" } }); fireEvent.blur(booking);
    await waitFor(() => fireEvent.click(screen.getByRole("button", { name: /Clear/ })));
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(screen.getByRole("textbox", { name: /Booking Reference/ })).toBeTruthy();
  });

  it("FAM.screens.12 extraFields reach FamilyType.row; formProps gives the chosen type's form its events and drawn fields", async () => {
    const family: FamilyDescriptor = { ...FAMILY, extraFields: ["type_name_ar", "no_such_column"] };
    mount(site(), <FrappeNewFamilyRecord family={family} defaultType="Refund Request" onCreated={() => {}}
      formProps={(type) => ({
        events: { refresh: (frm) => { if (frm.isNew && !frm.doc.booking) frm.setValue("booking", String(type.row.type_name_ar)); } },
        renderField: (df) => (df.fieldname === "title" ? <p data-drawn-title="">Drawn by the app</p> : undefined),
      })} />);
    const booking = await screen.findByRole("textbox", { name: /Booking Reference/ }, { timeout: 3000 });
    await waitFor(() => expect((booking as HTMLInputElement).value).toBe("طلب استرداد"));
    expect(document.querySelector("[data-drawn-title]")?.textContent).toBe("Drawn by the app");
  });

  it("FAM.screens.7 a wizard type walks its tabs as steps: Next, Back, and Create on the last step", async () => {
    const s = site();
    const onCreated = vi.fn();
    mount(s, <FrappeNewFamilyRecord family={FAMILY} defaultType="Complaint" onCreated={onCreated} />);
    const title = await screen.findByRole("textbox", { name: /Title/ }, { timeout: 3000 });
    await waitFor(() => expect((screen.getByRole("button", { name: "Next" }) as HTMLButtonElement).disabled).toBe(false));
    expect(document.querySelector("[data-step-of]")?.textContent).toBe("Step 1 of 2");
    expect(screen.queryByRole("textbox", { name: /Booking Reference/ })).toBeNull();
    expect(screen.queryByRole("tab")).toBeNull();
    expect(screen.queryByRole("button", { name: "Create" })).toBeNull();
    fireEvent.focus(title); fireEvent.change(title, { target: { value: "Late reply" } }); fireEvent.blur(title);
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    const booking = await screen.findByRole("textbox", { name: /Booking Reference/ });
    expect(document.querySelector("[data-step-of]")?.textContent).toBe("Step 2 of 2");
    fireEvent.focus(booking); fireEvent.change(booking, { target: { value: "BK-1" } }); fireEvent.blur(booking);
    expect(screen.getByRole("button", { name: "Back" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => expect(onCreated).toHaveBeenCalled());
    expect(onCreated.mock.calls[0][0]).toMatchObject({ doctype: "Ticket Complaint", title: "Late reply", booking: "BK-1" });
  });

  it("FAM.screens.8 Wizard mode is the designer's switch and the designer's changes are the type's: one Save saves both; a new type starts with the defaults", async () => {
    const s = site();
    let ctx: TypeDesignerContext | null = null;
    const designerSave = vi.fn(async () => {});
    const first = mount(s, <FrappeTypeForm family={FAMILY} name="Refund Request" designer={(_dt, c) => { ctx = c; return <p>designer</p>; }} />);
    await screen.findByText("designer");
    expect(screen.queryByText("Wizard Mode")).toBeNull();
    expect(ctx!.wizard?.on).toBe(false);
    act(() => ctx!.wizard!.onChange(true));
    expect(s.t.store.calls.some((c) => c.method === "frappe.client.set_value")).toBe(false);
    await waitFor(() => expect(ctx!.wizard?.on).toBe(true));
    act(() => ctx!.onPendingChange({ dirty: true, save: designerSave }));
    fireEvent.click(await screen.findByRole("button", { name: "Save" }));
    await waitFor(() => expect(designerSave).toHaveBeenCalled());
    const saved = s.t.store.calls.filter((c) => /save/.test(c.method) && c.method !== "frappe.client.set_value");
    expect(JSON.parse(String(saved[0]?.args.doc)).wizard_mode).toBe(1);
    first.unmount();

    const only = site();
    const alone = vi.fn(async () => {});
    mount(only, <FrappeTypeForm family={FAMILY} name="Refund Request" designer={(_dt, c) => { ctx = c; return <p>designer</p>; }} />);
    await screen.findByText("designer");
    act(() => ctx!.onPendingChange({ dirty: true, save: alone }));
    expect(await screen.findByText("Not Saved")).toBeTruthy();
    const before = only.t.store.calls.length;
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(alone).toHaveBeenCalled());
    expect(only.t.store.calls.slice(before).some((c) => /savedocs|client\.save/.test(c.method))).toBe(false);
    cleanup();

    mount(site(), <FrappeTypeForm family={FAMILY} defaults={{ description: "Starts here" }} />);
    expect(await screen.findByDisplayValue("Starts here", {}, { timeout: 3000 })).toBeTruthy();
  });

  it("FAM.screens.9 the Appearance section is one icon + colour picker; picking an icon also picks the first colour", async () => {
    const withLook: DocTypeMeta = { ...REGISTRY, fields: [
      { fieldname: "appearance_section", fieldtype: "Section Break", label: "Appearance" },
      { fieldname: "icon", fieldtype: "Data", label: "Icon" },
      { fieldname: "appearance_column", fieldtype: "Column Break" },
      { fieldname: "color", fieldtype: "Color", label: "Color" },
      ...REGISTRY.fields,
    ] };
    const s = site(withLook);
    const onSaved = vi.fn();
    mount(s, <FrappeTypeForm family={FAMILY} onSaved={onSaved} />);
    fireEvent.click(await screen.findByRole("radio", { name: "Users" }, { timeout: 3000 }));
    expect(screen.getByText("Icon & color preview")).toBeTruthy();
    expect(screen.getByRole("radio", { name: "#F26B1D" }).getAttribute("aria-checked")).toBe("true");
    fireEvent.click(screen.getByRole("radio", { name: "#22c55e" }));
    const name = screen.getByRole("textbox", { name: /^Name/ });
    fireEvent.focus(name); fireEvent.change(name, { target: { value: "Looks" } }); fireEvent.blur(name);
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(onSaved.mock.calls[0][0]).toMatchObject({ icon: "Users", color: "#22c55e" });
  });

  it("FAM.screens.5 FrappeTypeForm shows Configuration by default and hides it with configuration={false}", async () => {
    const first = mount(site(), <FrappeTypeForm family={FAMILY} name="Refund Request" />);
    expect(await screen.findByText("Linked Lifecycle")).toBeTruthy();
    first.unmount();
    mount(site(), <FrappeTypeForm family={FAMILY} name="Refund Request" configuration={false} />);
    expect(await screen.findByText("Records DocType")).toBeTruthy();
    expect(screen.queryByText("Linked Lifecycle")).toBeNull();
    expect(screen.queryByText("Assignment Profile")).toBeNull();
  });

  it("FAM.screens.6 FrappeTypeForm hands a saved type's DocType to `designer`; a new type gets its family's parent to design from", async () => {
    const designer = vi.fn((doctype: string | null, ctx: TypeDesignerContext) =>
      <p>{doctype ? `designer for ${doctype}` : `new type of ${ctx.newType?.parent}`}</p>);
    const saved = mount(site(), <FrappeTypeForm family={FAMILY} name="Refund Request" designer={designer} />);
    expect(await screen.findByText("designer for Ticket Refund Request")).toBeTruthy();
    expect(designer.mock.calls.at(-1)?.[1].newType).toBeUndefined();
    saved.unmount();
    designer.mockClear();
    mount(site(), <FrappeTypeForm family={FAMILY} designer={designer} />);
    expect(await screen.findByText(`new type of ${FAMILY.parent}`, {}, { timeout: 3000 })).toBeTruthy();
  });
});

describe("FAM.record — FrappeNewFamilyRecord layout=\"record\" (CL-r1-11, SIMULATED)", () => {
  it("FAM.record.1 a record page: Back (onCancel) and Create in the one toolbar, the header card holding the title, Not Saved and the type picker, the type's rail beside the form; Create inserts in the type's DocType", async () => {
    const s = site();
    const onCreated = vi.fn();
    const onCancel = vi.fn();
    const aside = vi.fn((type?: { name: string }) => <div data-test-aside="">{type ? `Rail for ${type.name}` : "Pick a type"}</div>);
    mount(s, <FrappeNewFamilyRecord family={FAMILY} layout="record" defaultType="Refund Request" onCreated={onCreated} onCancel={onCancel}
      backLabel="Tickets" aside={aside} labels={{ title: { en: "New Ticket", ar: "تذكرة جديدة" } }} />);
    const page = await waitFor(() => { const p = document.querySelector<HTMLElement>("[data-record-page][data-new-record-page]"); if (!p) throw new Error("no record page"); return p; });
    // the header card: title, Not Saved, the type picker inside it
    const header = page.querySelector<HTMLElement>("[data-record-header]")!;
    expect(header.textContent).toContain("New Ticket");
    expect(header.textContent).toContain("Not Saved");
    const picker = await waitFor(() => { const e = page.querySelector("#sf-family-type"); if (!e) throw new Error("no picker"); return e; });
    expect(header.contains(picker)).toBe(true);
    // the one toolbar: Back (the host's label → onCancel) and Create
    const toolbar = page.querySelector<HTMLElement>("[data-record-toolbar]")!;
    const back = Array.from(toolbar.querySelectorAll("button")).find((b) => b.textContent?.includes("Tickets"))!;
    fireEvent.click(back);
    expect(onCancel).toHaveBeenCalledTimes(1);
    const create = Array.from(toolbar.querySelectorAll("button")).find((b) => b.textContent === "Create")!;
    expect(create).toBeTruthy();
    // the type's rail (aside) beside the form, for the chosen type
    await waitFor(() => expect(page.querySelector("[data-test-aside]")?.textContent).toBe("Rail for Refund Request"));
    // the form, then Create inserts in the type's DocType
    const booking = await screen.findByRole("textbox", { name: /Booking Reference/ }, { timeout: 3000 });
    fireEvent.focus(booking); fireEvent.change(booking, { target: { value: "BK-7100" } }); fireEvent.blur(booking);
    fireEvent.click(create);
    await waitFor(() => expect(onCreated).toHaveBeenCalled());
    expect(onCreated.mock.calls[0][0]).toMatchObject({ doctype: "Ticket Refund Request", booking: "BK-7100" });
  });
  it("FAM.record.2 the default layout is not a record page (no frame, Cancel / Create at the bottom)", async () => {
    mount(site(), <FrappeNewFamilyRecord family={FAMILY} defaultType="Refund Request" onCreated={() => {}} onCancel={() => {}} />);
    await screen.findByRole("textbox", { name: /Booking Reference/ }, { timeout: 3000 });
    expect(document.querySelector("[data-record-page]")).toBeNull();
    expect(document.querySelector("[data-record-toolbar]")).toBeNull();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeTruthy();
  });
});
