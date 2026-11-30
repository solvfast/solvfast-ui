/** R-Y5: DateDisplayProvider / FrappeDateDisplay — date fields show the site's format without deep imports. L3. */
import { afterEach, describe, expect, it } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider, DateField, TimeField, DateTimeField, DateDisplayProvider } from "../src";
import { createFrappeClient } from "../src/frappe/client";
import { FrappeProvider } from "../src/frappe/FrappeProvider";
import { createFixtureTransport } from "../src/frappe/testing";
import { FrappeDateDisplay } from "../src/frappe/form";

afterEach(cleanup);
const noop = () => {};
const fields = (
  <>
    <DateField aria-label="d" value="2026-10-17" onChange={noop} />
    <TimeField aria-label="t" value="09:30" onChange={noop} />
    <DateTimeField aria-label="dt" value="2026-10-17T09:30" onChange={noop} />
  </>
);
const text = (name: string) => screen.getByRole("button", { name: new RegExp(`^${name}:`) }).textContent;

describe("R-Y5 date display", () => {
  it("default: the DS format", () => {
    render(<ThemeProvider storageKeys={null}>{fields}</ThemeProvider>);
    expect(text("d")).toContain("17 Oct 2026");
  });
  it("DateDisplayProvider formats every field in the subtree; a field's formatDisplay still wins", () => {
    render(<ThemeProvider storageKeys={null}><DateDisplayProvider value={{ date: (v) => `D<${v}>`, time: (v) => `T<${v}>`, dateTime: (v) => `DT<${v}>` }}>
      {fields}<DateField aria-label="own" value="2026-01-02" onChange={noop} formatDisplay={() => "mine"} />
    </DateDisplayProvider></ThemeProvider>);
    expect(text("d")).toContain("D<2026-10-17>");
    expect(text("t")).toContain("T<09:30>");
    expect(text("dt")).toContain("DT<2026-10-17T09:30>");
    expect(text("own")).toContain("mine");
  });
  it("FrappeDateDisplay uses the site's System Settings formats", () => {
    const client = createFrappeClient({ transport: createFixtureTransport({ meta: {}, docs: {} }) });
    render(<ThemeProvider storageKeys={null}><QueryClientProvider client={new QueryClient()}>
      <FrappeProvider client={client} session={{ user: "Administrator" }} formatContext={{ dateFormat: "dd-mm-yyyy", timeFormat: "HH:mm" }}>
        <FrappeDateDisplay>{fields}</FrappeDateDisplay>
      </FrappeProvider></QueryClientProvider></ThemeProvider>);
    expect(text("d")).toContain("17-10-2026");
    expect(text("t")).toContain("09:30");
    expect(text("dt")).toContain("17-10-2026 09:30");
  });
});
