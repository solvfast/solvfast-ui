/**
 * 0.12.0 (P1 record foundation) — the core rail's hidden set (`useRecordRailHidden`, RecordRail `hidden`) and the
 * section composition (`composeRecordSections`), Frappe-free.
 */
import * as React from "react";
import { afterEach, describe, expect, it } from "vitest";
import { act, cleanup, fireEvent, render, renderHook, screen, waitFor } from "@testing-library/react";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import { RecordRail, composeRecordSections, recordRailStorageName, useRecordRailHidden, type RecordRailSectionDef } from "../src";

afterEach(() => { cleanup(); window.localStorage.clear(); });

const sec = (id: string, pinned = false): RecordRailSectionDef => ({ id, label: id, pinned, render: () => <p data-sec={id}>{id}</p> });

describe("RRF.hidden — useRecordRailHidden", () => {
  it("RRF.hidden.1 reads the stored JSON array, keeps unknown ids through a toggle, writes the whole set", () => {
    const key = recordRailStorageName("Deal");
    expect(key).toBe("sf-record-rail:Deal");
    window.localStorage.setItem(key, JSON.stringify(["gone", "notes"]));
    const { result } = renderHook(() => useRecordRailHidden(key));
    expect([...result.current.hidden].sort()).toEqual(["gone", "notes"]);
    act(() => result.current.toggle("notes"));
    act(() => result.current.toggle("tasks"));
    expect(new Set(JSON.parse(window.localStorage.getItem(key)!))).toEqual(new Set(["gone", "tasks"]));
  });
  it("RRF.hidden.2 a new key is read again; no key: the mount only; initialHidden when nothing is stored; bad JSON → initial", () => {
    window.localStorage.setItem("a", JSON.stringify(["x"]));
    window.localStorage.setItem("b", JSON.stringify(["y"]));
    window.localStorage.setItem("bad", "{not json");
    const { result, rerender } = renderHook(({ k }: { k?: string }) => useRecordRailHidden(k, () => ["init"]), { initialProps: { k: "a" as string | undefined } });
    expect([...result.current.hidden]).toEqual(["x"]);
    rerender({ k: "b" });
    expect([...result.current.hidden]).toEqual(["y"]);
    rerender({ k: "none" });
    expect([...result.current.hidden]).toEqual(["init"]);
    rerender({ k: "bad" });
    expect([...result.current.hidden]).toEqual(["init"]);
    rerender({ k: undefined });
    act(() => result.current.toggle("z"));
    expect(result.current.hidden.has("z")).toBe(true);
    expect(window.localStorage.length).toBe(3);
  });
});

describe("RRF.rail — RecordRail with a controlled hidden set", () => {
  function Rail({ sections, storage }: { sections: RecordRailSectionDef[]; storage: string }) {
    const h = useRecordRailHidden(storage);
    return <ThemeProvider storageKeys={null}><RecordRail sections={sections} hidden={h.hidden} onHiddenChange={h.setHidden} ariaLabel="Rail" /></ThemeProvider>;
  }
  it("RRF.rail.1 a hidden id is not drawn; pinned always; a late section (never hidden) shows; unknown ids survive a toggle", async () => {
    window.localStorage.setItem("k", JSON.stringify(["b", "later-hidden", "unknown"]));
    const { container, rerender } = render(<Rail storage="k" sections={[sec("pin", true), sec("a"), sec("b")]} />);
    const drawn = () => [...container.querySelectorAll("[data-sec]")].map((e) => e.getAttribute("data-sec"));
    expect(drawn()).toEqual(["pin", "a"]);
    expect(container.querySelector("aside")?.getAttribute("aria-label")).toBe("Rail");
    rerender(<Rail storage="k" sections={[sec("pin", true), sec("a"), sec("b"), sec("late"), sec("later-hidden")]} />);
    expect(drawn()).toEqual(["pin", "a", "late"]);
    fireEvent.click(screen.getByRole("button", { name: /customi[sz]e/i }));
    fireEvent.click(await waitFor(() => { const el = document.querySelector("[data-rail-toggle='a']") as HTMLElement; expect(el).toBeTruthy(); return el; }));
    expect(new Set(JSON.parse(window.localStorage.getItem("k")!))).toEqual(new Set(["a", "b", "later-hidden", "unknown"]));
  });
});

describe("RRF.compose — composeRecordSections", () => {
  const base = [sec("lifecycle", true), sec("assignment"), sec("notes"), sec("attachments")];
  const ids = (l: RecordRailSectionDef[]) => l.map((s) => s.id);
  it("RRF.compose.1 include / exclude / order; pinned stays first", () => {
    expect(ids(composeRecordSections(base, { exclude: ["notes"] }))).toEqual(["lifecycle", "assignment", "attachments"]);
    expect(ids(composeRecordSections(base, { include: ["attachments", "lifecycle"] }))).toEqual(["lifecycle", "attachments"]);
    expect(ids(composeRecordSections(base, { order: ["attachments", "lifecycle"] }))).toEqual(["lifecycle", "attachments", "assignment", "notes"]);
  });
  it("RRF.compose.2 replace (object or function) in place; extra appended, after an id in the given order, or replacing a built-in", () => {
    const out = composeRecordSections(base, {
      replace: { notes: (b) => ({ ...b, label: "Pinned notes" }) },
      extra: [{ ...sec("contact"), after: "assignment" }, { ...sec("org"), after: "assignment" }, sec("app"), { ...sec("attachments"), label: "Files" }],
    });
    expect(ids(out)).toEqual(["lifecycle", "assignment", "contact", "org", "notes", "attachments", "app"]);
    expect(out.find((s) => s.id === "notes")!.label).toBe("Pinned notes");
    expect(out.find((s) => s.id === "attachments")!.label).toBe("Files");
  });
});
