/**
 * rc.4 DSGAPS milestone 3 — the optional entries (L1 + L3 jsdom; real CodeMirror 6 / Leaflet 1.9.4 / leaflet-draw 1.0.4
 * modules, no browser layout, no tiles fetched — the tile URL points nowhere):
 *  R4I.1 codeLanguageOf: Frappe Code options / fieldtypes → language
 *  R4I.2 CodeEditor: lazy mount, edits → onChange (null when emptied), outside value replaces, read-only, JSON pack
 *  R4I.3 Geolocation GeoJSON helpers (Desk's stored format)
 *  R4I.4 GeolocationMap: draws Desk's value (circle → point_type + radius), leaflet-draw CREATED/DELETED → onChange,
 *        fallback point editing, read status
 */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { language } from "@codemirror/language";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import { CodeEditor, codeLanguageOf } from "../src/fields/code";
import { GeolocationMap, parseGeolocation, serializeGeolocation, pointFeature } from "../src/fields/map";

beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  const rect = { x: 0, y: 0, top: 0, left: 0, bottom: 0, right: 0, width: 0, height: 0, toJSON() { return {}; } };
  const R = Range.prototype as unknown as Record<string, unknown>;
  R.getClientRects ??= () => ({ length: 0, item: () => null, [Symbol.iterator]: [][Symbol.iterator] });
  R.getBoundingClientRect ??= () => rect;
  // jsdom has no SVG geometry: Leaflet's vector renderer needs createSVGRect to detect SVG support (Browser.svg)
  const S = (globalThis as unknown as { SVGSVGElement?: { prototype: Record<string, unknown> } }).SVGSVGElement;
  if (S) S.prototype.createSVGRect ??= () => ({ x: 0, y: 0, width: 0, height: 0 });
});
afterEach(cleanup);

describe("R4I.1 codeLanguageOf", () => {
  it("options first, then the fieldtype, else plain text", () => {
    expect(codeLanguageOf("Code", "Python")).toBe("python");
    expect(codeLanguageOf("Code", "PythonExpression")).toBe("python");
    expect(codeLanguageOf("Code", "Javascript")).toBe("javascript");
    expect(codeLanguageOf("Code", "Jinja")).toBe("html");
    expect(codeLanguageOf("Code", "SCSS")).toBe("css");
    expect(codeLanguageOf("JSON", null)).toBe("json");
    expect(codeLanguageOf("HTML Editor", "")).toBe("html");
    expect(codeLanguageOf("Markdown Editor")).toBe("markdown");
    expect(codeLanguageOf("Code", "Golang")).toBe("text");
    expect(codeLanguageOf("Code")).toBe("text");
  });
});

describe("R4I.2 CodeEditor", () => {
  it("mounts lazily, reports edits, follows an outside value, switches to read-only, loads the JSON pack", { timeout: 30000 }, async () => {
    const onChange = vi.fn();
    let view: { state: { doc: { toString(): string } }; dispatch(t: unknown): void; contentDOM: HTMLElement } | null = null;
    const ui = (value: string | null, readOnly = false) => (
      <ThemeProvider><CodeEditor value={value} onChange={onChange} fieldtype="JSON" label="Payload" readOnly={readOnly} onReady={(v) => { view = v as never; }} /></ThemeProvider>
    );
    const r = render(ui('{"a": 1}'));
    await waitFor(() => expect(document.querySelector("[data-code-editor][data-ready]")).toBeTruthy(), { timeout: 10000 });
    expect(document.querySelector("[data-code-editor]")?.getAttribute("data-code-editor")).toBe("json");
    expect(document.querySelector("[data-code-editor]")?.getAttribute("dir")).toBe("ltr");
    expect(view!.state.doc.toString()).toBe('{"a": 1}');
    expect(view!.contentDOM.getAttribute("aria-label")).toBe("Payload");
    act(() => view!.dispatch({ changes: { from: 0, to: view!.state.doc.toString().length, insert: '{"a": 2}' } }));
    expect(onChange).toHaveBeenLastCalledWith('{"a": 2}');
    act(() => view!.dispatch({ changes: { from: 0, to: view!.state.doc.toString().length, insert: "" } }));
    expect(onChange).toHaveBeenLastCalledWith(null);
    onChange.mockClear();
    r.rerender(ui('{"b": true}'));
    await waitFor(() => expect(view!.state.doc.toString()).toBe('{"b": true}'));
    expect(onChange).not.toHaveBeenCalled(); // an outside value is not echoed back
    r.rerender(ui('{"b": true}', true));
    await waitFor(() => expect(view!.contentDOM.getAttribute("contenteditable")).toBe("false"));
    // the JSON pack's highlighter attached (a language facet is present once loaded)
    await waitFor(() => expect((view as unknown as { state: { facet(f: unknown): { name?: string } | null } }).state.facet(language)?.name).toBe("json"));
  });
});

describe("R4I.3 Geolocation GeoJSON (Desk's stored format)", () => {
  it("parses collections, wraps a feature, reports invalid values, serialises empty as null", () => {
    expect(parseGeolocation("").collection.features).toEqual([]);
    expect(parseGeolocation("not json").invalid).toBe(true);
    expect(parseGeolocation(JSON.stringify(pointFeature(24.7, 46.6))).collection.features[0].geometry.coordinates).toEqual([46.6, 24.7]);
    expect(serializeGeolocation({ type: "FeatureCollection", features: [] })).toBeNull();
    const c = { type: "FeatureCollection" as const, features: [pointFeature(1, 2)] };
    expect(JSON.parse(serializeGeolocation(c)!)).toEqual(c);
  });
});

describe("R4I.4 GeolocationMap", () => {
  const value = JSON.stringify({ type: "FeatureCollection", features: [
    pointFeature(24.7, 46.6),
    { type: "Feature", properties: { point_type: "circle", radius: 500 }, geometry: { type: "Point", coordinates: [46.7, 24.8] } },
  ] });
  type LMap = import("leaflet").Map;
  it("draws the stored value; leaflet-draw CREATED writes Desk's GeoJSON (circle → point_type + radius)", { timeout: 30000 }, async () => {
    const onChange = vi.fn();
    let map: LMap | null = null; let mode = "";
    render(<ThemeProvider><GeolocationMap value={value} onChange={onChange} tileUrl="about:blank#{z}/{x}/{y}" attribution="test tiles" locate={false} onReady={(m, md) => { map = m; mode = md; }} /></ThemeProvider>);
    await waitFor(() => expect(map).toBeTruthy(), { timeout: 10000 });
    expect(mode).toBe("draw"); // leaflet-draw loaded (area readout off)
    expect(document.querySelector("[data-draw=draw]")).toBeTruthy();
    expect(document.body.textContent).toContain("test tiles");
    const L = (globalThis as unknown as { L: typeof import("leaflet") & { Draw: { Event: Record<string, string> } } }).L;
    const added = L.circle([25, 47], { radius: 120 });
    act(() => { map!.fire(L.Draw.Event.CREATED, { layer: added, layerType: "circle" }); });
    const written = JSON.parse(onChange.mock.calls.at(-1)![0]);
    expect(written.type).toBe("FeatureCollection");
    expect(written.features).toHaveLength(3);
    expect(written.features[1].properties).toEqual({ point_type: "circle", radius: 500 });
    expect(written.features[2]).toMatchObject({ geometry: { type: "Point", coordinates: [47, 25] }, properties: { point_type: "circle", radius: 120 } });
  });
  it("fallback point editing without leaflet-draw: click adds a point", { timeout: 30000 }, async () => {
    const onChange = vi.fn();
    let map: LMap | null = null; let mode = "";
    render(<ThemeProvider><GeolocationMap value={null} onChange={onChange} draw={false} tileUrl="about:blank#{z}/{x}/{y}" attribution="t" onReady={(m, md) => { map = m; mode = md; }} /></ThemeProvider>);
    await waitFor(() => expect(map).toBeTruthy(), { timeout: 10000 });
    expect(mode).toBe("fallback");
    const L = await import("leaflet");
    act(() => { map!.fire("click", { latlng: L.latLng(10, 20) }); });
    expect(JSON.parse(onChange.mock.calls.at(-1)![0]).features[0].geometry).toEqual({ type: "Point", coordinates: [20, 10] });
  });
  it("read status: no editing, an invalid value is reported and never overwritten", { timeout: 30000 }, async () => {
    const onChange = vi.fn();
    let mode = "";
    render(<ThemeProvider><GeolocationMap value="{oops" onChange={onChange} readOnly tileUrl="about:blank#{z}/{x}/{y}" attribution="t" onReady={(_m, md) => { mode = md; }} /></ThemeProvider>);
    await waitFor(() => expect(mode).toBe("read"), { timeout: 10000 });
    expect(document.querySelector("[role=alert]")?.textContent).toMatch(/not valid GeoJSON/);
    expect(onChange).not.toHaveBeenCalled();
  });
  it("a value that arrives while Leaflet loads is the one drawn (and edited on)", { timeout: 30000 }, async () => {
    const onChange = vi.fn();
    let map: LMap | null = null;
    const ui = (v: string | null) => <ThemeProvider><GeolocationMap value={v} onChange={onChange} draw={false} tileUrl="about:blank#{z}/{x}/{y}" attribution="t" locate={false} onReady={(m) => { map = m; }} /></ThemeProvider>;
    const r = render(ui(null));
    r.rerender(ui(JSON.stringify({ type: "FeatureCollection", features: [pointFeature(5, 6)] })));
    await waitFor(() => expect(map).toBeTruthy(), { timeout: 10000 });
    const L = await import("leaflet");
    act(() => { map!.fire("click", { latlng: L.latLng(7, 8) }); });
    const written = JSON.parse(onChange.mock.calls.at(-1)![0]);
    expect(written.features.map((f: { geometry: { coordinates: number[] } }) => f.geometry.coordinates)).toEqual([[6, 5], [8, 7]]);
  });
});
