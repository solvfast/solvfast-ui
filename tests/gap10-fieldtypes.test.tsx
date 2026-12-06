/** GAP-10 / A-01 (0.11.0-rc.1, opt-in `fieldTypeParity`): Copy, JSON validity, Markdown / HTML preview, Password
 *  Show / Hide; and the dependency-free Markdown renderer. Default rendering is unchanged (G10F.1). */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, screen } from "@testing-library/react";
import { FrappeFormView } from "../src/frappe/form";
import { markdownToHtml } from "../src/lib/markdown";
import type { DocTypeMeta, FrappeDoc } from "../src/frappe/contract";
import { allRights, bundleOf, harness, polyfills } from "./helpers/form-harness";

beforeAll(polyfills);
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const NOTE: DocTypeMeta = {
  name: "Note Box", autoname: "hash",
  fields: [
    { fieldname: "md", fieldtype: "Markdown Editor", label: "Body" },
    { fieldname: "html", fieldtype: "HTML Editor", label: "Snippet" },
    { fieldname: "cfg", fieldtype: "JSON", label: "Config" },
    { fieldname: "code", fieldtype: "Code", label: "Script", options: "Python" },
    { fieldname: "secret", fieldtype: "Password", label: "Secret" },
  ],
  permissions: [{ role: "System Manager", permlevel: 0, read: 1, write: 1, create: 1 }],
};
const doc: FrappeDoc = {
  doctype: "Note Box", name: "N-1", docstatus: 0, modified: "2026-11-01 10:00:00",
  md: "# Title\n\nSome **bold** and [a link](https://example.com) <script>x</script>", html: '<p onclick="x()">Hi <b>there</b></p><script>alert(1)</script>',
  cfg: '{"a": 1', code: "print(1)", secret: "s3cret",
};
const view = (extra: Record<string, unknown> = {}) => (
  <FrappeFormView guardUnload={false} permissions={allRights} bundle={bundleOf(NOTE)} doc={doc} onSave={async (d) => ({ doc: d } as never)} {...extra} />
);

describe("A-01 field-type parity (opt-in)", () => {
  it("G10F.1 default: no extras (no Copy, no Preview, no JSON flag, Password stays masked with no toggle)", () => {
    harness(view(), { meta: { "Note Box": [NOTE] } });
    expect(document.querySelector("[data-field-extras]")).toBeNull();
    expect(document.querySelector("[data-json-invalid]")).toBeNull();
    expect(screen.queryByRole("button", { name: "Show password" })).toBeNull();
  });

  it("G10F.2 Markdown Editor preview renders the Markdown, sanitized (raw HTML as text); HTML Editor preview drops script / handlers", () => {
    harness(view({ fieldTypeParity: true }), { meta: { "Note Box": [NOTE] } });
    const md = document.querySelector('[data-field-extras="Markdown Editor"]') as HTMLElement;
    fireEvent.click(md.querySelector('[role="tab"]:nth-child(2)')!);
    const p = md.querySelector("[data-field-preview]")!;
    expect(p.querySelector("h1")?.textContent).toBe("Title");
    expect(p.querySelector("strong")?.textContent).toBe("bold");
    expect(p.querySelector("a")?.getAttribute("href")).toBe("https://example.com");
    expect(p.querySelector("script")).toBeNull();
    expect(p.textContent).toContain("<script>x</script>");
    const html = document.querySelector('[data-field-extras="HTML Editor"]') as HTMLElement;
    fireEvent.click(html.querySelector('[role="tab"]:nth-child(2)')!);
    const hp = html.querySelector("[data-field-preview]")!;
    expect(hp.querySelector("b")?.textContent).toBe("there");
    expect(hp.querySelector("script")).toBeNull();
    expect(hp.querySelector("p")?.getAttribute("onclick")).toBeNull();
    fireEvent.click(html.querySelector('[role="tab"]')!); // back to Edit
    expect(html.querySelector("textarea")).toBeTruthy();
  });

  it("G10F.3 JSON that does not parse is flagged (value kept); valid JSON clears it; Copy writes the text", async () => {
    const writeText = vi.fn(async () => undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    harness(view({ fieldTypeParity: true }), { meta: { "Note Box": [NOTE] } });
    expect(screen.getByText("Not valid JSON")).toBeTruthy();
    const area = screen.getByRole("textbox", { name: "Config" });
    expect(area.getAttribute("aria-invalid")).toBe("true");
    fireEvent.focus(area); fireEvent.change(area, { target: { value: '{"a": 1}' } }); fireEvent.blur(area);
    expect(screen.queryByText("Not valid JSON")).toBeNull();
    const code = document.querySelector('[data-field-extras="Code"]') as HTMLElement;
    await act(async () => { fireEvent.click(code.querySelector("[data-field-copy]")!); });
    expect(writeText).toHaveBeenCalledWith("print(1)");
  });

  it("G10F.4 Password Show / Hide (ar labels)", () => {
    harness(view({ fieldTypeParity: true }), { meta: { "Note Box": [NOTE] }, lang: "ar" });
    const input = document.querySelector('[data-field-extras="Password"] input') as HTMLInputElement;
    expect(input.type).toBe("password");
    fireEvent.click(screen.getByRole("button", { name: "إظهار كلمة المرور" }));
    expect(input.type).toBe("text");
    fireEvent.click(screen.getByRole("button", { name: "إخفاء كلمة المرور" }));
    expect(input.type).toBe("password");
  });

  it("G10F.5 markdownToHtml: lists, code, quotes, rules; unsafe link targets dropped", () => {
    expect(markdownToHtml("- a\n- b\n\n1. x\n2. y")).toBe("<ul><li>a</li><li>b</li></ul><ol><li>x</li><li>y</li></ol>");
    expect(markdownToHtml("```\n<b>x</b>\n```")).toBe("<pre><code>&lt;b&gt;x&lt;/b&gt;</code></pre>");
    expect(markdownToHtml("use `a*b*c` here")).toBe("<p>use <code>a*b*c</code> here</p>");
    expect(markdownToHtml("> quoted *it*")).toBe("<blockquote><p>quoted <em>it</em></p></blockquote>");
    expect(markdownToHtml("---")).toBe("<hr>");
    expect(markdownToHtml("[x](javascript:alert(1))")).not.toContain("href");
    expect(markdownToHtml("line1\nline2")).toBe("<p>line1<br>line2</p>");
  });
});
