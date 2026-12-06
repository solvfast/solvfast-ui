/**
 * R4K — createRefusalDialogs covers Sayr Studio's lib/serverRefusal.ts (COMPAT request): a per-call title (Studio's
 * toast-title rule), "Not permitted" for any HTTP 403 with a fallback body when the server sent none, an external
 * message host (`show` / `setShow`) instead of the bridge, `refusalTexts`, duck-typed kinds. L1 / L3 (jsdom).
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import { FrappeError } from "../src/frappe/client";
import { FrappeProvider } from "../src/frappe/FrappeProvider";
import { createRefusalDialogs } from "../src/frappe";
import type { FrappeMessage } from "../src/frappe/contract";

afterEach(cleanup);

const validation = (msg = "Email is not valid") => new FrappeError(msg, 417, "ValidationError", { messages: [{ message: msg }] });

describe("R4K createRefusalDialogs — Studio parity", () => {
  it("an external host (`show`) works without a bridge; setShow swaps it; null restores the option", () => {
    const a = vi.fn<(m: FrappeMessage[]) => void>();
    const b = vi.fn<(m: FrappeMessage[]) => void>();
    const r = createRefusalDialogs({ show: a, isRTL: () => false });
    expect(r.refusalDialog(validation())).toBe(true);
    expect(a).toHaveBeenCalledTimes(1);
    r.setShow(b);
    expect(r.refusalDialog(validation("Other"))).toBe(true);
    expect(b).toHaveBeenCalledTimes(1);
    r.setShow(null);
    r.refusalDialog(validation("Third"));
    expect(a).toHaveBeenCalledTimes(2);
    expect(createRefusalDialogs().refusalDialog(validation())).toBe(false); // no host at all → the caller's fallback
  });
  it("a mounted bridge takes over while mounted, then the external host again", async () => {
    const ext = vi.fn();
    const r = createRefusalDialogs({ show: ext });
    const view = render(<FrappeProvider><ThemeProvider><r.RefusalBridge /></ThemeProvider></FrappeProvider>);
    act(() => { r.refusalDialog(validation("Shown by the bridge")); });
    expect((await screen.findByRole("dialog")).textContent).toContain("Shown by the bridge");
    expect(ext).not.toHaveBeenCalled();
    view.unmount();
    r.refusalDialog(validation("Back to the host"));
    expect(ext).toHaveBeenCalledTimes(1);
  });
  it("per-call title: used when the server gave none and it does not repeat the error's text; the server's title wins", () => {
    const r = createRefusalDialogs({ isRTL: () => false });
    const plain = new FrappeError("Could not save", 417, "ValidationError");
    expect(r.refusalMessages(plain, { title: "Save failed" })[0].title).toBe("Save failed");
    expect(r.refusalMessages(plain, { title: "Could not  save" })[0].title).toBeUndefined(); // repeats the text
    const titled = new FrappeError("x", 417, "ValidationError", { messages: [{ message: "Bad", title: "Server title" }] });
    expect(r.refusalMessages(titled, { title: "Mine" })[0].title).toBe("Server title");
    const shows: FrappeMessage[][] = [];
    const s = createRefusalDialogs({ show: (m) => shows.push(m) });
    s.notify(validation("Value missing"), () => {}, { title: "Cannot create" });
    expect(shows[0][0].title).toBe("Cannot create");
  });
  it("any HTTP 403 is 'Not permitted'; without a server sentence the fallback body; options override both", () => {
    const r = createRefusalDialogs({ isRTL: () => false });
    const bare = new FrappeError("", 403, undefined, { kind: "permission" });
    expect(r.refusalMessages(bare)).toEqual([{ title: "Not permitted", indicator: "red", message: "You are not permitted to do this." }]);
    expect(r.refusalMessages(bare, { rtl: true })[0]).toMatchObject({ title: "غير مسموح", message: "غير مسموح لك بهذا الإجراء." });
    const csrf403 = new FrappeError("Invalid Request", 403, "CSRFTokenError");
    expect(r.refusalMessages(csrf403)[0].title).toBe("Not permitted");
    const custom = createRefusalDialogs({ notPermittedTitle: (rtl) => (rtl ? "ممنوع" : "Forbidden"), notPermittedMessage: "Ask your administrator." });
    expect(custom.refusalMessages(bare, false)).toEqual([{ title: "Forbidden", indicator: "red", message: "Ask your administrator." }]);
  });
  it("refusalTexts: plain sentences (HTML stripped, squashed); a 403 reads its message; duck-typed kinds count", () => {
    const r = createRefusalDialogs();
    expect(r.refusalTexts(new FrappeError("x", 417, "LinkExistsError", { messages: [{ message: "Cannot delete <a href='/x'>ORG-1</a>\n because   linked" }] })))
      .toEqual(["Cannot delete ORG-1 because linked"]);
    expect(r.refusalTexts(new FrappeError("No permission for Note", 403, "PermissionError"))).toEqual(["No permission for Note"]);
    expect(r.isBlockingRefusal({ kind: "validation", status: 417, message: "x", messages: [] })).toBe(true);
    expect(r.isBlockingRefusal({ kind: "network" })).toBe(false);
  });
});
