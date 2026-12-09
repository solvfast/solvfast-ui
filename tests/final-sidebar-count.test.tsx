/** 0.12.0-rc.1 (lead, consumer-compat finding): Desk's stats row keeps the comment count when the host leaves the comments
 *  part out (`sections` with "stats", without "comments") — as record.5's Desk sidebar did. SIMULATED backend. */
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import * as React from "react";
import { cleanup, render, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import { createFrappeClient } from "../src/frappe/client";
import { FrappeProvider } from "../src/frappe/FrappeProvider";
import type { DocPerm, DocTypeMeta, FrappeDoc } from "../src/frappe/contract";
import { createFixtureTransport } from "../src/frappe/testing";
import { FrappeFormSidebar } from "../src/frappe/record";
import { FormSidebar, formSidebarRailPlan } from "../src/record/FormSidebar";
import { polyfills } from "./helpers/form-harness";

beforeAll(() => { polyfills(); });
afterEach(() => { cleanup(); window.localStorage.clear(); });
const T = "2026-11-10 09:00:00.000000";
const PERMS: DocPerm[] = [{ role: "System Manager", permlevel: 0, read: 1, write: 1, create: 1, delete: 1, share: 1, email: 1 }];
const META: DocTypeMeta = { name: "Support Case", autoname: "hash", title_field: "subject", permissions: PERMS, fields: [{ fieldname: "subject", fieldtype: "Data", label: "Subject" }] };
const DOC = { doctype: "Support Case", name: "SC-1", owner: "omar@x.test", creation: T, modified: T, modified_by: "Administrator", docstatus: 0, subject: "Printer jams" } as FrappeDoc;
const comment = (name: string) => ({ doctype: "Comment", name, comment_type: "Comment", reference_doctype: "Support Case", reference_name: "SC-1", content: `<p>${name}</p>`, owner: "omar@x.test", comment_email: "omar@x.test", creation: T, modified: T });
function mount(ui: React.ReactElement) {
  const t = createFixtureTransport({ meta: { "Support Case": [META] }, docs: { "Support Case": [DOC] } }, { permissions: { user: "Administrator", roles: ["System Manager"] } });
  for (const c of [comment("c1"), comment("c2")]) t.store.comments.set(c.name, c as never);
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<ThemeProvider defaultLanguage="en" storageKeys={null}><QueryClientProvider client={qc}>
    <FrappeProvider client={createFrappeClient({ transport: t })} queryClient={qc} session={{ user: "Administrator", roles: ["System Manager"] }}>{ui}</FrappeProvider>
  </QueryClientProvider></ThemeProvider>);
  return t;
}
const notes = () => document.querySelector<HTMLElement>("[data-rail-card='notes']");

describe("FINAL.side.count — the comment count without the comments part", () => {
  it("FINAL.side.count.1 plan: stats without comments keeps the Comments card (count only) at the stats position", () => {
    expect(formSidebarRailPlan(["assign", "stats", "meta"])).toMatchObject({ ids: ["assignment", "likes", "notes"], count: true, countOnly: true });
    expect(formSidebarRailPlan(["assign", "stats", "comments"])).toMatchObject({ ids: ["assignment", "likes", "notes"], countOnly: false });
    expect(formSidebarRailPlan(["assign", "comments"])).toMatchObject({ count: false, countOnly: false });
  });
  it("FINAL.side.count.2 FrappeFormSidebar sections={assign, stats, meta}: the Comments card shows the count (2), no composer", async () => {
    mount(<FrappeFormSidebar doctype="Support Case" name="SC-1" sections={["assign", "stats", "meta"]} />);
    await waitFor(() => expect(notes()?.textContent ?? "").toMatch(/\(2\)/));
    expect(notes()!.querySelector("[data-sf-comment-box]")).toBeNull();
    expect(notes()!.querySelector("[data-rail-comments]")).toBeNull();
  });
  it("FINAL.side.count.3 core FormSidebar: sections without comments + commentCount → the count card", () => {
    render(<ThemeProvider defaultLanguage="en" storageKeys={null}><FormSidebar sections={["assign", "stats"]} assign={<span>a</span>} commentCount={3} /></ThemeProvider>);
    expect(notes()?.textContent ?? "").toMatch(/\(3\)/);
  });
});
