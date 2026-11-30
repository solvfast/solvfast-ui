/**
 * R4J.1 — the real optional controls registered through FormServices.fieldControls (R-Y3): CodeEditor for Code / JSON
 * and GeolocationMap for Geolocation render inside FrappeField, read the DocField from `df`, and write the stored format.
 * jsdom with real CodeMirror / Leaflet modules, no server, no tiles (L3).
 */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { language } from "@codemirror/language";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import { createFrappeClient } from "../src/frappe/client";
import { FrappeProvider } from "../src/frappe/FrappeProvider";
import type { FrappeDocField } from "../src/frappe/contract";
import { createFixtureTransport } from "../src/frappe/testing";
import { FrappeField, FrappeFormServices, type FrappeFieldControlProps } from "../src/frappe/form";
import { CodeEditor } from "../src/fields/code";
import { GeolocationMap, pointFeature } from "../src/fields/map";

beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  const rect = { x: 0, y: 0, top: 0, left: 0, bottom: 0, right: 0, width: 0, height: 0, toJSON() { return {}; } };
  const R = Range.prototype as unknown as Record<string, unknown>;
  R.getClientRects ??= () => ({ length: 0, item: () => null, [Symbol.iterator]: [][Symbol.iterator] });
  R.getBoundingClientRect ??= () => rect;
  const S = (globalThis as unknown as { SVGSVGElement?: { prototype: Record<string, unknown> } }).SVGSVGElement;
  if (S) S.prototype.createSVGRect ??= () => ({ x: 0, y: 0, width: 0, height: 0 });
});
afterEach(cleanup);

// How an app registers them (docs/guides/optional-fields.md): the core never imports the optional entries.
const MapControl = (p: FrappeFieldControlProps) => <GeolocationMap {...p} tileUrl="about:blank#{z}/{x}/{y}" attribution="test tiles" locate={false} draw={false} />;
const controls = { Code: CodeEditor, JSON: CodeEditor, Geolocation: MapControl };

function mount(df: FrappeDocField, value: unknown, onChange = vi.fn()) {
  const t = createFixtureTransport({ meta: {}, docs: {} });
  const client = createFrappeClient({ transport: t });
  const qc = new QueryClient();
  render(
    <ThemeProvider defaultLanguage="en" storageKeys={null}>
      <QueryClientProvider client={qc}>
        <FrappeProvider client={client} session={{ user: "Administrator" }}>
          <FrappeFormServices value={{ fieldControls: controls }}>
            <FrappeField df={df} value={value} onChange={onChange} />
          </FrappeFormServices>
        </FrappeProvider>
      </QueryClientProvider>
    </ThemeProvider>,
  );
  return onChange;
}

describe("R4J.1 optional controls through FormServices.fieldControls", () => {
  it("Code: CodeEditor in the form, language from df.options, labelled by the field label, edits written", { timeout: 30000 }, async () => {
    let view: { state: { doc: { toString(): string }; facet(f: unknown): { name?: string } | null }; dispatch(t: unknown): void; contentDOM: HTMLElement } | null = null;
    const Ready = (p: FrappeFieldControlProps) => <CodeEditor {...p} onReady={(v) => { view = v as never; }} />;
    const t = createFixtureTransport({ meta: {}, docs: {} });
    const onChange = vi.fn();
    render(
      <ThemeProvider defaultLanguage="en" storageKeys={null}>
        <QueryClientProvider client={new QueryClient()}>
          <FrappeProvider client={createFrappeClient({ transport: t })} session={{ user: "Administrator" }}>
            <FrappeFormServices value={{ fieldControls: { Code: Ready } }}>
              <FrappeField df={{ fieldname: "script", fieldtype: "Code", label: "Script", options: "Python" } as FrappeDocField} value="print(1)" onChange={onChange} />
            </FrappeFormServices>
          </FrappeProvider>
        </QueryClientProvider>
      </ThemeProvider>,
    );
    await waitFor(() => expect(view).toBeTruthy(), { timeout: 10000 });
    expect(document.querySelector("[data-code-editor]")?.getAttribute("data-code-editor")).toBe("python");
    await waitFor(() => expect(view!.state.facet(language)?.name).toBe("python"));
    const labelId = view!.contentDOM.getAttribute("aria-labelledby");
    expect(labelId && document.getElementById(labelId)?.textContent).toContain("Script");
    act(() => view!.dispatch({ changes: { from: 0, to: 8, insert: "x = 2" } }));
    expect(onChange).toHaveBeenLastCalledWith("x = 2");
  });
  it("JSON: a non-string stored value arrives as JSON text; the JSON pack is chosen from the fieldtype", { timeout: 30000 }, async () => {
    mount({ fieldname: "payload", fieldtype: "JSON", label: "Payload" } as FrappeDocField, { a: 1 });
    await waitFor(() => expect(document.querySelector("[data-code-editor][data-ready]")).toBeTruthy(), { timeout: 10000 });
    expect(document.querySelector("[data-code-editor]")?.getAttribute("data-code-editor")).toBe("json");
    expect(document.querySelector(".cm-content")?.textContent).toBe('{"a":1}');
  });
  it("Geolocation: GeolocationMap renders in the form with the stored value; nothing is written on load", { timeout: 30000 }, async () => {
    const value = JSON.stringify({ type: "FeatureCollection", features: [pointFeature(24.7, 46.6)] });
    const onChange = mount({ fieldname: "location", fieldtype: "Geolocation", label: "Location" } as FrappeDocField, value);
    await waitFor(() => expect(document.querySelector("[data-geolocation-map=fallback]")).toBeTruthy(), { timeout: 10000 });
    expect(document.body.textContent).toContain("test tiles");
    expect(document.querySelector("[data-geolocation-map]")).toBeTruthy();
    expect(onChange).not.toHaveBeenCalled();
  });
});
