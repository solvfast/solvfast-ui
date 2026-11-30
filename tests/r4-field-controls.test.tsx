/** R-Y3 (DSGAPS → RESPLAYOUT): FormServices.fieldControls — a registered control replaces the built-in one for its
 *  fieldtype (value in / value out, stored format unchanged, label wiring, Read mode). jsdom, no server (L3). */
import { afterEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import { createFrappeClient } from "../src/frappe/client";
import { FrappeProvider } from "../src/frappe/FrappeProvider";
import type { FrappeDocField } from "../src/frappe/contract";
import { createFixtureTransport } from "../src/frappe/testing";
import { FrappeField, FrappeFormServices, type FrappeFieldControlProps } from "../src/frappe/form";

afterEach(cleanup);

function Code(p: FrappeFieldControlProps) {
  return <textarea data-testid="code" id={p.id} value={p.value ?? ""} readOnly={p.readOnly} data-lang={p.df.options ?? ""}
    aria-labelledby={p["aria-labelledby"]} onChange={(e) => p.onChange(e.target.value || null)} />;
}
function mount(df: FrappeDocField, value: unknown, status?: "Read" | "Write", controls: Record<string, React.ComponentType<FrappeFieldControlProps>> = { Code }) {
  const onChange = vi.fn();
  const client = createFrappeClient({ transport: createFixtureTransport({ meta: {}, docs: {} }) });
  const qc = new QueryClient();
  render(
    <ThemeProvider defaultLanguage="en" storageKeys={null}>
      <QueryClientProvider client={qc}>
        <FrappeProvider client={client} session={{ user: "Administrator" }}>
          <FrappeFormServices value={{ fieldControls: controls }}>
            <FrappeField df={df} value={value} onChange={onChange} status={status} />
          </FrappeFormServices>
        </FrappeProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  );
  return onChange;
}

describe("R-Y3 fieldControls registry", () => {
  it("a registered Code control is used, labelled by the field label, value in / out", () => {
    const onChange = mount({ fieldname: "script", fieldtype: "Code", label: "Script", options: "Python" } as FrappeDocField, "print(1)");
    const box = screen.getByTestId("code") as HTMLTextAreaElement;
    expect(box.value).toBe("print(1)");
    expect(box.getAttribute("data-lang")).toBe("Python");
    expect(document.getElementById(box.getAttribute("aria-labelledby")!)?.textContent).toContain("Script");
    fireEvent.change(box, { target: { value: "x = 2" } });
    expect(onChange).toHaveBeenCalledWith("x = 2");
    fireEvent.change(box, { target: { value: "" } });
    expect(onChange).toHaveBeenLastCalledWith("");
  });
  it("Read mode passes readOnly; non-string values arrive as JSON (stored format unchanged)", () => {
    mount({ fieldname: "geo", fieldtype: "Code", label: "Geo" } as FrappeDocField, { type: "FeatureCollection" }, "Read");
    const box = screen.getByTestId("code") as HTMLTextAreaElement;
    expect(box.readOnly).toBe(true);
    expect(box.value).toBe('{"type":"FeatureCollection"}');
  });
  it("without a registration the built-in control stays", () => {
    mount({ fieldname: "script", fieldtype: "Code", label: "Script" } as FrappeDocField, "a", "Write", {});
    expect(screen.queryByTestId("code")).toBeNull();
  });
});
