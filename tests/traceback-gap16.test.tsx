/** GAP-16 / D-08 (0.11.0-rc.1): the server traceback only in developer mode (host opt-in), plain text, copyable. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ThemeProvider } from "../src";
import { FrappeErrorState, FrappeProvider, createFrappeClient, toFrappeError, type FrappeError } from "../src/frappe";

afterEach(cleanup);
const TRACE = 'Traceback (most recent call last):\n  File "apps/frappe/frappe/app.py", line 114, in application\n<script>alert(1)</script>\nZeroDivisionError: division by zero';
const body = { exc_type: "ZeroDivisionError", exception: "ZeroDivisionError: division by zero", exc: JSON.stringify([TRACE]), _server_messages: JSON.stringify([JSON.stringify({ message: "Server error" })]) };
const client = createFrappeClient({ transport: async () => ({}) });

describe("traceback (developer mode only)", () => {
  it("TB.1 the error carries exc as plain text; without exc none", () => {
    expect(toFrappeError(500, body).traceback).toBe(TRACE);
    expect(toFrappeError(500, { exc_type: "ZeroDivisionError" }).traceback).toBeUndefined();
    expect(toFrappeError(500, { exc: JSON.stringify(["a", "b"]) }).traceback).toBe("a\n\nb");
  });

  it("TB.2 default (no developerMode): no traceback button, nothing in the DOM", () => {
    render(<ThemeProvider><FrappeProvider client={client}><FrappeErrorState error={toFrappeError(500, body)} /></FrappeProvider></ThemeProvider>);
    expect(screen.getByRole("alert").getAttribute("data-kind")).toBe("server");
    expect(document.querySelector("[data-show-traceback]")).toBeNull();
    expect(document.body.textContent).not.toContain("ZeroDivisionError: division by zero\n");
    expect(document.body.textContent).not.toContain("app.py");
  });

  it("TB.3 developerMode + a traceback → dialog with the text as plain text (no HTML), Copy writes it (ar labels)", async () => {
    const writeText = vi.fn(async () => undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    render(<ThemeProvider defaultLanguage="ar"><FrappeProvider client={client} developerMode canSeeTraceback><FrappeErrorState error={toFrappeError(500, body)} /></FrappeProvider></ThemeProvider>);
    fireEvent.click(screen.getByRole("button", { name: "عرض تتبع الخطأ" }));
    const pre = await screen.findByText((_, el) => el?.getAttribute("data-traceback") === "");
    expect(pre.textContent).toBe(TRACE);
    expect(pre.querySelector("script")).toBeNull();
    expect(screen.getByRole("dialog").textContent).toContain("وضع المطوّر");
    await act(async () => { fireEvent.click(screen.getByRole("button", { name: "نسخ" })); });
    expect(writeText).toHaveBeenCalledWith(TRACE);
    expect(screen.getByRole("button", { name: "تم النسخ" })).toBeTruthy();
  });

  it("TB.4 developerMode without a traceback from the server → no button; developerMode={false} inside a dev provider → off", () => {
    render(<ThemeProvider><FrappeProvider client={client} developerMode canSeeTraceback>
      <FrappeErrorState error={toFrappeError(417, { exc_type: "ValidationError" }) as FrappeError} />
      <FrappeProvider client={client} developerMode={false}><FrappeErrorState error={toFrappeError(500, body)} /></FrappeProvider>
    </FrappeProvider></ThemeProvider>);
    expect(document.querySelector("[data-show-traceback]")).toBeNull();
  });

  it("TB.5 rc.3 owner rule: developerMode alone shows nothing; the role check decides (system-manager / function / inherited)", () => {
    const err = toFrappeError(500, body);
    const sm = { user: "dev@x.com", roles: ["System Manager"] };
    const plain = { user: "u@x.com", roles: ["Sales User"] };
    const count = () => document.querySelectorAll("[data-show-traceback]").length;
    const { unmount } = render(<ThemeProvider><FrappeProvider client={client} developerMode><FrappeErrorState error={err} /></FrappeProvider></ThemeProvider>);
    expect(count()).toBe(0); // developer mode alone: no traceback (was shown in rc.1/rc.2)
    unmount();
    const r2 = render(<ThemeProvider><FrappeProvider client={client} developerMode session={plain} canSeeTraceback="system-manager"><FrappeErrorState error={err} /></FrappeProvider></ThemeProvider>);
    expect(count()).toBe(0);
    r2.unmount();
    const r3 = render(<ThemeProvider><FrappeProvider client={client} developerMode session={sm} canSeeTraceback="system-manager"><FrappeErrorState error={err} />
      <FrappeProvider client={client}><FrappeErrorState error={err} /></FrappeProvider></FrappeProvider></ThemeProvider>);
    expect(count()).toBe(2); // inherited by an inner provider
    r3.unmount();
    const r4 = render(<ThemeProvider><FrappeProvider client={client} developerMode session={{ user: "Administrator" }} canSeeTraceback="system-manager"><FrappeErrorState error={err} /></FrappeProvider>
      <FrappeProvider client={client} developerMode session={plain} canSeeTraceback={(s) => s?.user === "u@x.com"}><FrappeErrorState error={err} /></FrappeProvider>
      <FrappeProvider client={client} canSeeTraceback><FrappeErrorState error={err} /></FrappeProvider></ThemeProvider>);
    expect(count()).toBe(2); // Administrator; function; the right without developer mode → none
    r4.unmount();
  });
});
