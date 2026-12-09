/**
 * 0.12.0 final (SIDEBAR stream, Task B): characterization tests for the record-side dedup groups consolidated in this round
 * (docs/record5/dedup-inventory.tsv; ledger docs/final/ledger-sidebar.tsv).
 */
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createFixtureTransport } from "../src/frappe/testing";
import { createFrappeClient } from "../src/frappe/client";
import { FrappeProvider } from "../src/frappe/FrappeProvider";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import type { DocTypeMeta, FrappeDoc } from "../src/frappe/contract";
import { FrappeComments } from "../src/frappe/record/FrappeComments";
import { polyfills } from "./helpers/form-harness";

beforeAll(() => { polyfills(); });
afterEach(cleanup);

const T = "2026-11-10 09:00:00.000000";
const META: DocTypeMeta = { name: "Note", autoname: "hash", permissions: [{ role: "System Manager", permlevel: 0, read: 1, write: 1, create: 1, delete: 1 }], fields: [{ fieldname: "title", fieldtype: "Data", label: "Title" }] };

describe("FD.comments — FrappeComments is FrappeTimeline filtered to comments (dedup: FrappeComments re-implements FrappeTimeline wiring)", () => {
  it("FD.comments.1 only the comments are listed: no communications, no document e-mail line, no get_communications paging; the box with known read", async () => {
    const t = createFixtureTransport({ meta: { Note: [META] }, docs: { Note: [{ doctype: "Note", name: "N-1", owner: "Administrator", creation: T, modified: T, title: "x" } as FrappeDoc] } });
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const docinfo = {
      comments: [{ name: "C-1", content: "<p>a comment</p>", owner: "Administrator", creation: T, comment_type: "Comment" }],
      communications: [{ name: "COM-1", communication_type: "Communication", communication_medium: "Email", subject: "an e-mail subject", content: "mail body", sender: "x@y.z", creation: T, communication_date: T }],
      document_email: "note+n-1@example.com", attachments: [], assignments: [], versions: [], views: [], shared: [], tags: "", user_info: {},
      permissions: { read: 1, write: 1 },
    };
    const { container } = render(
      <ThemeProvider defaultLanguage="en" storageKeys={null}>
        <QueryClientProvider client={qc}>
          <FrappeProvider client={createFrappeClient({ transport: t })} queryClient={qc} session={{ user: "Administrator", roles: ["System Manager"] }}>
            <FrappeComments doctype="Note" name="N-1" docinfo={docinfo as never} className="my-comments" />
          </FrappeProvider>
        </QueryClientProvider>
      </ThemeProvider>,
    );
    await waitFor(() => expect(screen.getByText("a comment")).toBeTruthy());
    const root = container.querySelector("[data-sf-comments]") as HTMLElement;
    expect(root.className).toBe("space-y-3 my-comments");
    expect(container.querySelectorAll('[data-kind="comment"]')).toHaveLength(1);
    expect(container.textContent).not.toContain("an e-mail subject");
    expect(container.textContent).not.toContain("note+n-1@example.com");
    expect(container.querySelector("[data-document-email]")).toBeNull();
    await waitFor(() => expect(root.querySelector("[data-sf-comment-box]")).toBeTruthy());
    expect(t.store.calls.filter((c) => c.method === "frappe.desk.form.load.get_communications")).toHaveLength(0);
  });
});
