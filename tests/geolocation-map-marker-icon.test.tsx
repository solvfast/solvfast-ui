/**
 * 0.12.0 final pass — GeolocationMap's markers carry an EXPLICIT icon: Leaflet's own default marker images inlined as
 * data: URLs with L.Icon.Default's exact geometry. L.Icon.Default locates its images by parsing leaflet.css's
 * .leaflet-default-icon-path url(); a bundler that fingerprints marker-icon.png breaks that, and every marker then
 * requests ./marker-icon.png (+ -2x, shadow) from the page URL → 404. These tests prove no marker relies on it:
 * stored points, fallback click points and the leaflet-draw marker tool all use the inlined icon, and the images are
 * byte-identical to leaflet/dist/images (so the marker looks exactly the same).
 */
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { act, cleanup, render, waitFor } from "@testing-library/react";
import { ThemeProvider } from "../src/theme/ThemeProvider";
import { GeolocationMap, pointFeature } from "../src/fields/map";
import { MARKER_ICON_OPTIONS, MARKER_ICON_RETINA_URL, MARKER_ICON_URL, MARKER_SHADOW_URL } from "../src/fields/map/marker-icon";

beforeAll(() => {
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  const S = (globalThis as unknown as { SVGSVGElement?: { prototype: Record<string, unknown> } }).SVGSVGElement;
  if (S) S.prototype.createSVGRect ??= () => ({ x: 0, y: 0, width: 0, height: 0 });
});
afterEach(cleanup);

const images = path.resolve(__dirname, "../node_modules/leaflet/dist/images");
const dataOf = (file: string) => `data:image/png;base64,${fs.readFileSync(path.join(images, file)).toString("base64")}`;
type LMap = import("leaflet").Map;
type LMarker = import("leaflet").Marker;

function markers(map: LMap, L: typeof import("leaflet")): LMarker[] {
  const out: LMarker[] = [];
  map.eachLayer((layer) => { if (layer instanceof L.Marker) out.push(layer); });
  return out;
}
function expectInlinedIcon(m: LMarker) {
  const o = m.options.icon!.options;
  expect(o.iconUrl).toBe(MARKER_ICON_URL);
  expect(o.iconRetinaUrl).toBe(MARKER_ICON_RETINA_URL);
  expect(o.shadowUrl).toBe(MARKER_SHADOW_URL);
  expect((o as { imagePath?: string }).imagePath).toBeUndefined();
  // the rendered <img> elements use the data: URLs (jsdom: not retina → iconUrl); nothing points at marker-icon.png
  const icon = (m as unknown as { _icon: HTMLImageElement })._icon;
  const shadow = (m as unknown as { _shadow: HTMLImageElement })._shadow;
  expect(icon.getAttribute("src")).toBe(MARKER_ICON_URL);
  expect(shadow.getAttribute("src")).toBe(MARKER_SHADOW_URL);
}

describe("GeolocationMap marker icon", () => {
  it("the inlined images are Leaflet's own default marker, with L.Icon.Default's geometry", async () => {
    expect(MARKER_ICON_URL).toBe(dataOf("marker-icon.png"));
    expect(MARKER_ICON_RETINA_URL).toBe(dataOf("marker-icon-2x.png"));
    expect(MARKER_SHADOW_URL).toBe(dataOf("marker-shadow.png"));
    const L = await import("leaflet");
    const d = L.Icon.Default.prototype.options;
    for (const k of ["iconSize", "iconAnchor", "popupAnchor", "tooltipAnchor", "shadowSize"] as const) expect(MARKER_ICON_OPTIONS[k]).toEqual(d[k]);
    expect(MARKER_ICON_OPTIONS.iconSize).toEqual([25, 41]);
    expect(MARKER_ICON_OPTIONS.iconAnchor).toEqual([12, 41]);
  });

  it("stored points and fallback click points use the inlined icon (never L.Icon.Default)", { timeout: 30000 }, async () => {
    const onChange = vi.fn();
    let map: LMap | null = null;
    const value = JSON.stringify({ type: "FeatureCollection", features: [pointFeature(24.7, 46.6)] });
    render(<ThemeProvider><GeolocationMap value={value} onChange={onChange} draw={false} locate={false} tileUrl="about:blank#{z}/{x}/{y}" attribution="t" onReady={(m) => { map = m; }} /></ThemeProvider>);
    await waitFor(() => expect(map).toBeTruthy(), { timeout: 10000 });
    const L = await import("leaflet");
    act(() => { map!.fire("click", { latlng: L.latLng(10, 20) }); });
    const ms = markers(map!, L);
    expect(ms).toHaveLength(2);
    for (const m of ms) { expect(m.options.icon).not.toBeInstanceOf(L.Icon.Default); expectInlinedIcon(m); }
    expect(document.querySelector('img[src*="marker-icon"], img[src*="marker-shadow"]')).toBeNull();
  });

  it("leaflet-draw's marker tool is given the inlined icon, and stored points in draw mode use it", { timeout: 30000 }, async () => {
    // load Leaflet + leaflet-draw on the global L exactly as GeolocationMap does, then capture the Draw control's options
    const mod = (await import("leaflet")) as unknown as { default: typeof import("leaflet") };
    const g = globalThis as unknown as { L?: typeof import("leaflet") };
    g.L ??= mod.default;
    await import("leaflet-draw");
    type DrawCtor = { new (o: unknown): import("leaflet").Control; extend: (p: object) => DrawCtor; prototype: { initialize: (o: unknown) => void } };
    const C = (g.L as unknown as { Control: { Draw: DrawCtor } }).Control;
    const Orig = C.Draw;
    let captured: { draw?: { marker?: { icon?: import("leaflet").Icon } } } | undefined;
    C.Draw = Orig.extend({ initialize(this: unknown, o: typeof captured) { captured = o; Orig.prototype.initialize.call(this, o); } });
    try {
      let map: LMap | null = null; let mode = "";
      const value = JSON.stringify({ type: "FeatureCollection", features: [pointFeature(1, 2)] });
      render(<ThemeProvider><GeolocationMap value={value} onChange={vi.fn()} locate={false} tileUrl="about:blank#{z}/{x}/{y}" attribution="t" onReady={(m, md) => { map = m; mode = md; }} /></ThemeProvider>);
      await waitFor(() => expect(map).toBeTruthy(), { timeout: 10000 });
      expect(mode).toBe("draw");
      expect(captured?.draw?.marker?.icon?.options.iconUrl).toBe(MARKER_ICON_URL);
      expect(captured?.draw?.marker?.icon?.options.shadowUrl).toBe(MARKER_SHADOW_URL);
      const ms = markers(map!, g.L!);
      expect(ms).toHaveLength(1);
      expectInlinedIcon(ms[0]);
    } finally { C.Draw = Orig; }
  });
});
