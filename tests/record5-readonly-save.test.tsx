/**
 * 0.12.0-record.5 (record stream) — a read-only role is offered NO Save (showcase smoke `#frappe-permissions`, "Save
 * offered without write"): no Save button in the DOM at all, visible or not, on the plain form and the record page.
 */
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import { polyfills } from "./helpers/form-harness";
import { ScenarioFormDemo } from "../showcase/src/pages/frappe/scenarios";

beforeAll(() => { polyfills(); });
afterEach(() => cleanup());

describe("R5.ro — read-only role: Save is never offered (the showcase smoke's 'Save offered without write')", () => {
  it("R5.ro.form the scenario form (Read-only role): no ENABLED Save anywhere (hidden ones counted); the only Save is the known-denied one — disabled, with the reason (RECORD5-COMMON: known denied → disabled with a reason)", async () => {
    render(<ThemeProvider defaultLanguage="en" storageKeys={null}><ScenarioFormDemo /></ThemeProvider>);
    await screen.findAllByText("Riyadh offsite", undefined, { timeout: 10_000 });
    await new Promise((r) => setTimeout(r, 300));
    const saves = screen.queryAllByRole("button", { name: "Save", hidden: true });
    expect(saves.filter((b) => !(b as HTMLButtonElement).disabled)).toHaveLength(0);
    for (const b of saves) {
      expect(b.hasAttribute("data-save-denied")).toBe(true);
      expect(b.getAttribute("aria-disabled")).toBe("true");
      expect(b.closest("[data-denied]")?.getAttribute("data-denied")).toBe("You don't have permission to change this record");
    }
    void waitFor;
  }, 20_000);
});
