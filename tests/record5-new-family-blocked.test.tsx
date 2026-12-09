/**
 * 0.12.0-record.5 — SayrNewRecordPage / FrappeNewFamilyRecord: when no type can be created (rights unknown, or `create`
 * known refused on every type), the page shows the DS create-blocked note — the same component, attributes and message
 * keys as FrappeRecordPage's new record — instead of an empty type picker. No Create button either way.
 */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import { createFrappeClient } from "../src/frappe/client";
import { FrappeProvider } from "../src/frappe/FrappeProvider";
import type { DocPerm, DocTypeMeta, FrappeDoc } from "../src/frappe/contract";
import { createFixtureTransport } from "../src/frappe/testing";
import type { FamilyDescriptor } from "../src/frappe";
import { SayrNewRecordPage, TYPE_PREVIEW_METHOD } from "../src/sayr";

beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  const proto = Element.prototype as unknown as Record<string, unknown>;
  for (const m of ["scrollIntoView", "setPointerCapture", "releasePointerCapture"]) proto[m] ??= () => {};
  proto.hasPointerCapture ??= () => false;
});
afterEach(() => { cleanup(); window.localStorage.clear(); vi.restoreAllMocks(); });

const T = "2026-11-10 09:00:00.000000";
const ALL: DocPerm[] = [{ role: "System Manager", permlevel: 0, read: 1, write: 1, create: 1, delete: 1 }];
const READ_ONLY: DocPerm[] = [...ALL, { role: "Reader", permlevel: 0, read: 1 }];
const REGISTRY: DocTypeMeta = {
  name: "Ticket Type", autoname: "field:type_name", title_field: "type_name", permissions: READ_ONLY,
  fields: [{ fieldname: "type_name", fieldtype: "Data", label: "Name" }, { fieldname: "type_doctype", fieldtype: "Link", label: "Records DocType", options: "DocType" }, { fieldname: "enabled", fieldtype: "Check", label: "Enabled" }],
};
const BUG: DocTypeMeta = { name: "Ticket Bug", autoname: "hash", title_field: "title", permissions: READ_ONLY, fields: [{ fieldname: "title", fieldtype: "Data", label: "Title" }] };
const FAMILY: FamilyDescriptor = { parent: "Ticket", registry: "Ticket Type", labelField: "type_name" };

function mount(session: { user: string; roles?: string[] }, lang: "en" | "ar" = "en", canCreate?: (x: { doctype: string }) => boolean | undefined) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const t = createFixtureTransport(
    { meta: { "Ticket Type": [REGISTRY], "Ticket Bug": [BUG] },
      docs: { "Ticket Type": [{ doctype: "Ticket Type", name: "Bug", type_name: "Bug", type_doctype: "Ticket Bug", enabled: 1, owner: "Administrator", creation: T, modified: T, docstatus: 0 } as FrappeDoc] } },
    { handlers: { [TYPE_PREVIEW_METHOD]: () => ({ message: { lifecycle: null, sla: { deployed: false }, assignment: [] } }) } },
  );
  render(
    <QueryClientProvider client={qc}>
      <FrappeProvider client={createFrappeClient({ transport: t })} queryClient={qc} session={session}>
        <ThemeProvider defaultLanguage={lang} storageKeys={null}>
          <SayrNewRecordPage family={FAMILY} onCreated={() => {}} onCancel={() => {}} canCreate={canCreate} labels={{ title: { en: "New Ticket", ar: "تذكرة جديدة" } }} />
        </ThemeProvider>
      </FrappeProvider>
    </QueryClientProvider>,
  );
  return t;
}
const note = (state: string) => waitFor(() => { const n = document.querySelector(`[data-new-record-page] [data-record-create-blocked='${state}']`); expect(n).toBeTruthy(); return n!; });

describe("R5.newfam — no creatable type: the DS create-blocked note", () => {
  it("R5.newfam.unknown rights unknown (no roles): the 'unknown' note, no picker, no Create", async () => {
    mount({ user: "someone@x.test" });
    const n = await note("unknown");
    expect(n.getAttribute("data-permissions")).toBe("unknown");
    expect(n.getAttribute("role")).toBe("note");
    expect(n.textContent).toBe("A new Ticket can't be created here yet: your rights are not known.");
    expect(document.querySelector("#sf-family-type")).toBeNull();
    expect(screen.queryByText(/There are no types yet/)).toBeNull();
    expect(screen.queryByRole("button", { name: /^Create/ })).toBeNull();
    // nothing is being made: no "Not Saved", no type-preview rail
    expect(screen.queryByText("Not Saved")).toBeNull();
    expect(document.querySelector("[data-rail-card]")).toBeNull();
  });
  it("R5.newfam.unknownHost a host canCreate answering undefined is unknown too; Arabic words", async () => {
    mount({ user: "a@x.test", roles: ["System Manager"] }, "ar", () => undefined);
    const n = await note("unknown");
    expect(n.textContent).toContain("صلاحياتك غير معروفة");
  });
  it("R5.newfam.denied create known refused on every type: the 'denied' note, no picker, no Create", async () => {
    mount({ user: "r@x.test", roles: ["Reader"] });
    const n = await note("denied");
    expect(n.textContent).toBe("You don't have permission to create a Ticket.");
    expect(document.querySelector("#sf-family-type")).toBeNull();
    expect(screen.queryByRole("button", { name: /^Create/ })).toBeNull();
  });
  it("R5.newfam.same the note is FrappeRecordPage's component: same markup for the same state and label", async () => {
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { FrappeCreateBlockedNote } = await import("../src/frappe/record/FrappeCreateBlocked");
    mount({ user: "r@x.test", roles: ["Reader"] });
    const n = await note("denied");
    const host = document.createElement("div");
    host.innerHTML = renderToStaticMarkup(<ThemeProvider defaultLanguage="en" storageKeys={null}><FrappeCreateBlockedNote state="denied" doctype="Ticket" /></ThemeProvider>);
    expect(n.outerHTML).toBe(host.querySelector("[data-record-create-blocked]")!.outerHTML);
  });
  it("R5.newfam.allowed create known allowed: the picker, no note (unchanged)", async () => {
    mount({ user: "Administrator", roles: ["System Manager"] });
    await waitFor(() => expect(document.querySelector("#sf-family-type")).toBeTruthy());
    expect(document.querySelector("[data-record-create-blocked]")).toBeNull();
    expect(screen.getByText("Not Saved")).toBeTruthy();
    await waitFor(() => expect(document.querySelector("[data-rail-card]")).toBeTruthy());
  });
});
