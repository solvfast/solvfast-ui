/** R3 RESPLAYOUT — child tables as cards on phones (FrappeChildTable via FrappeFormView), row editor in a sheet (L3). */
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { FrappeFormView } from "../src/frappe/form";
import type { DocTypeMeta, FrappeDoc } from "../src/frappe/contract";
import { allRights, bundleOf, harness, polyfills } from "./helpers/form-harness";

const real = window.matchMedia;
function viewport(width: number) {
  window.matchMedia = ((q: string) => {
    const m = /(not all and )?\(min-width: (\d+)px\)/.exec(q);
    const hit = m ? width >= Number(m[2]) : false;
    return { media: q, matches: m ? (m[1] ? !hit : hit) : false, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false };
  }) as unknown as typeof window.matchMedia;
}
beforeAll(polyfills);
afterEach(() => { cleanup(); window.matchMedia = real; });

const T: DocTypeMeta = { name: "Ticket", autoname: "hash", permissions: [{ role: "System Manager", permlevel: 0, read: 1, write: 1, create: 1 }],
  fields: [{ fieldname: "subject", fieldtype: "Data", label: "Subject" }, { fieldname: "items", fieldtype: "Table", label: "Items", options: "Ticket Item" }] };
const I: DocTypeMeta = { name: "Ticket Item", istable: 1, editable_grid: 1,
  fields: [{ fieldname: "item", fieldtype: "Data", label: "Item", in_list_view: 1, reqd: 1 }, { fieldname: "qty", fieldtype: "Int", label: "Qty", in_list_view: 1 }] };
const doc: FrappeDoc = { doctype: "Ticket", name: "T-1", subject: "S", docstatus: 0, modified: "2026-11-01 10:00:00",
  items: [{ doctype: "Ticket Item", name: "r1", idx: 1, parent: "T-1", parentfield: "items", parenttype: "Ticket", item: "Cable", qty: 2 }] };
const view = () => <FrappeFormView guardUnload={false} permissions={allRights} bundle={bundleOf(T, { "Ticket Item": I })} doc={doc} onSave={async (d) => ({ ...d })} />;

describe("child table on a phone", () => {
  it("rows are cards (label / value); a tap opens the row editor; Add row adds and opens one", async () => {
    viewport(390);
    harness(view());
    const list = await screen.findByRole("list", { name: "Items" });
    const card = within(list).getByRole("button", { name: "Edit row 1" });
    expect(card.textContent).toContain("Cable");
    expect(card.textContent).toContain("Qty");
    expect(document.querySelector("table")).toBeNull();
    fireEvent.click(card);
    const editor = await screen.findByRole("dialog");
    expect((within(editor).getByLabelText(/^Item/) as HTMLInputElement).value).toBe("Cable");
    fireEvent.keyDown(editor, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    fireEvent.click(screen.getByRole("button", { name: "Add row" }));
    await screen.findByRole("dialog");
    expect(list.querySelectorAll("[role=listitem]")).toHaveLength(2); // the page behind the open sheet is aria-hidden
  });
  it("tablet / desktop keep the grid", async () => {
    viewport(1024);
    harness(view());
    await waitFor(() => expect(document.querySelector("[data-grid-cards]")).toBeNull());
    expect(await screen.findByText("Cable")).toBeTruthy();
  });
});
