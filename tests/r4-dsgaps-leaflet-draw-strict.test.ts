// @vitest-environment jsdom
/**
 * R4I.5 — leaflet-draw 1.0.4 under STRICT mode (as inside an ES-module bundle): it loads, and every draw handler the
 * GeolocationMap enables (area readout OFF on polygon / rectangle) builds its tooltip without throwing; the area
 * readout itself throws (`type` is assigned undeclared, leaflet.draw-src.js:3161) — which is why it is off.
 */
import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";

describe("R4I.5 leaflet-draw in strict mode", () => {
  it("loads; polygon / rectangle (showArea off), circle, polyline tooltips work; readableArea throws", async () => {
    const S = (globalThis as unknown as { SVGSVGElement: { prototype: Record<string, unknown> } }).SVGSVGElement;
    S.prototype.createSVGRect ??= () => ({});
    const mod = await import("leaflet");
    const L = ((mod as unknown as { default?: unknown }).default ?? { ...mod }) as Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
    const g = globalThis as unknown as { L?: unknown };
    const before = g.L;
    g.L = L;
    try {
      const src = fs.readFileSync(path.resolve(__dirname, "../node_modules/leaflet-draw/dist/leaflet.draw-src.js"), "utf8");
      new Function(`"use strict";\n${src}`).call(globalThis);
      expect(L.Control.Draw).toBeTruthy();
      const el = document.createElement("div");
      document.body.appendChild(el);
      const map = L.map(el, { center: [24, 46], zoom: 10 });
      const tooltip = (Ctor: any, opts: object, setup?: (h: any) => void) => { // eslint-disable-line @typescript-eslint/no-explicit-any
        const h = new Ctor(map, opts); h.enable();
        setup?.(h);
        h._getTooltipText();
        h.disable();
      };
      const shape = (h: { _shape?: unknown; _markers?: unknown[]; _poly?: unknown; _currentLatLng?: unknown }) => {
        h._shape = L.rectangle([[24, 46], [24.1, 46.1]]);
        h._markers = [L.marker([24, 46]), L.marker([24.1, 46.1]), L.marker([24.2, 46])];
        h._poly = L.polygon([[24, 46], [24.1, 46.1], [24.2, 46]]);
        h._currentLatLng = L.latLng(24.2, 46.2);
      };
      expect(() => tooltip(L.Draw.Polygon, { showArea: false }, shape)).not.toThrow();
      expect(() => tooltip(L.Draw.Rectangle, { showArea: false }, shape)).not.toThrow();
      expect(() => tooltip(L.Draw.Circle, {}, shape)).not.toThrow();
      expect(() => tooltip(L.Draw.Polyline, {}, shape)).not.toThrow();
      expect(() => L.GeometryUtil.readableArea(1000, true)).toThrow(/type is not defined/);
      map.remove();
    } finally {
      g.L = before;
    }
  });
});
