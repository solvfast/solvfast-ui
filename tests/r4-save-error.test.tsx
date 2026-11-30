/** R-Y1 (DSGAPS → RESPLAYOUT): FrappeFormView/FrappeForm `onSaveError` — true = the host showed the error, no inline copy. L3. */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { cleanup, fireEvent, screen, waitFor } from "@testing-library/react";
import { FrappeFormView } from "../src/frappe/form";
import type { DocTypeMeta, FrappeDoc } from "../src/frappe/contract";
import { allRights, bundleOf, harness, polyfills } from "./helpers/form-harness";

beforeAll(polyfills);
afterEach(cleanup);

const NOTE: DocTypeMeta = { name: "Note", autoname: "hash", fields: [{ fieldname: "title", fieldtype: "Data", label: "Title" }], permissions: [{ role: "System Manager", permlevel: 0, read: 1, write: 1, create: 1 }] };
const doc: FrappeDoc = { doctype: "Note", name: "N-1", title: "A", docstatus: 0, modified: "2026-11-01 10:00:00" };
const fail = async () => { throw new Error("Server says no"); };
const mount = (onSaveError?: (e: unknown) => boolean | void) =>
  harness(<FrappeFormView guardUnload={false} permissions={allRights} bundle={bundleOf(NOTE)} doc={doc} onSave={fail} onSaveError={onSaveError} />);
async function save() {
  const box = screen.getByLabelText("Title");
  fireEvent.change(box, { target: { value: "B" } });
  fireEvent.blur(box);
  await waitFor(() => expect(document.body.textContent).toContain("Not Saved"));
  fireEvent.click(screen.getByRole("button", { name: /^Save/ }));
}

describe("R-Y1 onSaveError", () => {
  it("default: the error shows inline", async () => {
    mount();
    await save();
    await waitFor(() => expect(document.body.textContent).toContain("Server says no"));
  });
  it("host returns true: called with the error, no inline copy", async () => {
    const spy = vi.fn(() => true);
    mount(spy);
    await save();
    await waitFor(() => expect(spy).toHaveBeenCalledTimes(1));
    expect((spy.mock.calls[0] as unknown[])[0]).toBeInstanceOf(Error);
    expect(document.body.textContent).not.toContain("Server says no");
  });
  it("host returns nothing: inline copy stays", async () => {
    const spy = vi.fn();
    mount(spy);
    await save();
    await waitFor(() => expect(document.body.textContent).toContain("Server says no"));
    expect(spy).toHaveBeenCalled();
  });
});
