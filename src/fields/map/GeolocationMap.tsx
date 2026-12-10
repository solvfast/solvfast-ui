/**
 * 0.11.0-rc.4 (A-01 "Geolocation map"; owner decision: optional dependency, separate entry, lazy): Frappe's
 * Geolocation control as a map — Leaflet 1.9 (BSD-2-Clause) + leaflet-draw 1.0 (MIT), the libraries Desk's
 * `geolocation.js` uses, so the stored GeoJSON matches Desk exactly (circles as Points with `point_type` + `radius`).
 *
 *   // the host loads leaflet/dist/leaflet.css and leaflet-draw/dist/leaflet.draw.css; GeolocationMap comes from the
 *   // @solvfast/ui/fields/map entry
 *   <GeolocationMap value={doc.location} onChange={(v) => set("location", v)}
 *     tileUrl="https://tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="© OpenStreetMap contributors" />
 *
 * Nothing external is hard-coded: the tile server and its attribution are host props (mind the tile provider's usage
 * policy). Leaflet and leaflet-draw are `import()`ed when the map mounts. Editing (draw / edit / delete markers,
 * lines, polygons, rectangles, circles) uses leaflet-draw with the area readout OFF — its `readableArea` assigns an
 * undeclared variable and throws under strict-mode (ESM) bundling (leaflet.draw-src.js:3161). Should leaflet-draw
 * still fail to load, the map falls back to plain point editing (click the map to add a marker, click a marker to
 * remove it) and says so (`data-draw="fallback"`). Read status shows the features only. "My location" (optional)
 * adds the browser's position as a point. An invalid stored value is reported, kept as is and never overwritten
 * until the user edits.
 */
import * as React from "react";
import { Crosshair } from "lucide-react";
import { cn } from "../../lib/cn";
import { loc, type Localized } from "../../lib/localized";
import { useLocale } from "../../theme/ThemeProvider";
import type { FieldControlProps } from "../controlContract";
import { parseGeolocation, pointFeature, serializeGeolocation, type GeoFeature, type GeoFeatureCollection } from "./geojson";
import { markerIcon } from "./marker-icon";

type LeafletNS = typeof import("leaflet");
type AnyLayer = import("leaflet").Layer & { toGeoJSON?: () => GeoFeature; getRadius?: () => number; feature?: GeoFeature };

const DEFAULT_LABELS = {
  invalid: { en: "The stored location is not valid GeoJSON; it is kept until you change it.", ar: "الموقع المحفوظ ليس GeoJSON صالحًا؛ سيبقى كما هو حتى تغيّره." },
  locate: { en: "My location", ar: "موقعي" },
  locateFailed: { en: "Your location is not available.", ar: "موقعك غير متاح." },
  fallback: { en: "Click the map to add a point; click a point to remove it.", ar: "انقر على الخريطة لإضافة نقطة، وانقر على نقطة لإزالتها." },
  map: { en: "Map", ar: "خريطة" },
} satisfies Record<string, Localized>;
export type GeolocationMapLabels = Partial<Record<keyof typeof DEFAULT_LABELS, Localized>>;

export interface GeolocationMapProps extends FieldControlProps {
  /** Tile URL template (`{z}/{x}/{y}`, optional `{s}`). Required: nothing is hard-coded. */
  tileUrl: string;
  /** The tile provider's attribution (shown on the map; required by most providers). */
  attribution: string;
  /** Start view when the value has no features. Default [0, 0] zoom 2. */
  center?: [number, number];
  zoom?: number;
  /** Map height (CSS). Default "20rem". */
  height?: string;
  /** Offer "My location" (navigator.geolocation) while editing. Default true. */
  locate?: boolean;
  /** Use leaflet-draw for editing. Default true; false = plain point editing. */
  draw?: boolean;
  labels?: GeolocationMapLabels;
  /** The Leaflet map once created (tests, advanced hosts). */
  onReady?: (map: import("leaflet").Map, mode: "draw" | "fallback" | "read") => void;
}

interface Loaded { L: LeafletNS; draw: boolean }
let loading: Promise<Loaded> | null = null;
async function loadLeaflet(wantDraw: boolean): Promise<Loaded> {
  const mod = (await import("leaflet")) as unknown as LeafletNS & { default?: LeafletNS };
  // a mutable namespace: leaflet-draw is a classic plugin that extends the global `L`
  const L = (mod.default ?? { ...mod }) as LeafletNS;
  if (!wantDraw) return { L, draw: false };
  loading ??= (async () => {
    const g = globalThis as unknown as { L?: LeafletNS };
    g.L ??= L;
    try { await import("leaflet-draw"); return { L: g.L, draw: !!(g.L as unknown as { Control: { Draw?: unknown } }).Control.Draw }; }
    catch (e) { console.warn("[@solvfast/ui/fields/map] leaflet-draw could not load; plain point editing is used", e); return { L: g.L, draw: false }; }
  })();
  return loading;
}

/** Desk's serialisation (geolocation.js:117-139): every layer's GeoJSON; circles keep `point_type` + `radius`. */
function collect(L: LeafletNS, group: import("leaflet").FeatureGroup): GeoFeatureCollection {
  const features: GeoFeature[] = [];
  group.eachLayer((layer) => {
    const l = layer as AnyLayer;
    const f = l.toGeoJSON?.();
    if (!f) return;
    const props = { ...(f.properties ?? {}) };
    if (layer instanceof L.Circle) { props.point_type = "circle"; props.radius = l.getRadius?.(); }
    else if (layer instanceof L.CircleMarker) { props.point_type = "circlemarker"; props.radius = l.getRadius?.(); }
    features.push({ ...f, properties: props });
  });
  return { type: "FeatureCollection", features };
}

/** Desk's `point_to_layer` (geolocation.js:84-93). */
function toLayers(L: LeafletNS, c: GeoFeatureCollection, group: import("leaflet").FeatureGroup) {
  const geo = L.geoJSON(c as never, {
    pointToLayer: (feature, latlng) => {
      const p = (feature?.properties ?? {}) as { point_type?: string; radius?: number };
      if (p.point_type === "circle") return L.circle(latlng, { radius: Number(p.radius) || 0 });
      if (p.point_type === "circlemarker") return L.circleMarker(latlng, { radius: Number(p.radius) || 10 });
      return L.marker(latlng, { icon: markerIcon(L) });
    },
  });
  // flatten into the editable group (leaflet-draw edits the group's direct layers)
  geo.eachLayer((layer) => group.addLayer(layer));
}

export function GeolocationMap({
  id, value, onChange, readOnly = false, label: labelProp, df, invalid: invalidProp, className, tileUrl, attribution, center = [0, 0], zoom = 2,
  height = "20rem", locate = true, draw = true, labels, onReady, "aria-describedby": describedBy, "aria-labelledby": labelledBy,
}: GeolocationMapProps) {
  const { language } = useLocale();
  const label = labelProp ?? (labelledBy ? undefined : df?.label ?? undefined);
  const L_ = (k: keyof typeof DEFAULT_LABELS) => loc(labels?.[k] ?? DEFAULT_LABELS[k], language);
  const host = React.useRef<HTMLDivElement>(null);
  const state = React.useRef<{ L: LeafletNS; map: import("leaflet").Map; group: import("leaflet").FeatureGroup; mode: "draw" | "fallback" | "read" } | null>(null);
  const lastWritten = React.useRef<string | null | undefined>(undefined);
  const latest = React.useRef({ onChange, value });
  latest.current = { onChange, value };
  const [mode, setMode] = React.useState<"loading" | "draw" | "fallback" | "read">("loading");
  const [note, setNote] = React.useState<string | null>(null);
  const parsed = React.useMemo(() => parseGeolocation(value), [value]);

  const write = React.useCallback(() => {
    const s = state.current;
    if (!s) return;
    const next = serializeGeolocation(collect(s.L, s.group));
    lastWritten.current = next;
    latest.current.onChange(next);
  }, []);

  // create the map (once per read / write status)
  React.useEffect(() => {
    let cancelled = false;
    void loadLeaflet(!readOnly && draw).then(({ L, draw: hasDraw }) => {
      if (cancelled || !host.current) return;
      const map = L.map(host.current, { center, zoom, attributionControl: true });
      L.tileLayer(tileUrl, { attribution, maxZoom: 19 }).addTo(map);
      const group = new L.FeatureGroup().addTo(map);
      const m: "draw" | "fallback" | "read" = readOnly ? "read" : hasDraw ? "draw" : "fallback";
      state.current = { L, map, group, mode: m };
      // the value as it is NOW (it may have changed while Leaflet loaded)
      toLayers(L, parseGeolocation(latest.current.value).collection, group);
      lastWritten.current = latest.current.value ?? null;
      if (group.getLayers().length) { try { map.fitBounds(group.getBounds(), { maxZoom: 16 }); } catch { /* a zero-size container (tests) */ } }
      if (m === "draw") {
        const Ld = L as unknown as { Control: { Draw: new (o: unknown) => import("leaflet").Control }; Draw: { Event: Record<string, string> } };
        const control = new Ld.Control.Draw({
          edit: { featureGroup: group },
          draw: { polygon: { showArea: false }, rectangle: { showArea: false }, polyline: {}, circle: {}, marker: { icon: markerIcon(L) }, circlemarker: {} },
        });
        map.addControl(control);
        map.on(Ld.Draw.Event.CREATED, (e) => { group.addLayer((e as unknown as { layer: import("leaflet").Layer }).layer); write(); });
        map.on(Ld.Draw.Event.EDITED, write);
        map.on(Ld.Draw.Event.DELETED, write);
      } else if (m === "fallback") {
        map.on("click", (e) => { const ll = (e as import("leaflet").LeafletMouseEvent).latlng; group.addLayer(L.marker(ll, { icon: markerIcon(L) })); write(); });
        group.on("click", (e) => { group.removeLayer((e as unknown as { layer: import("leaflet").Layer }).layer); write(); });
      }
      setMode(m);
      onReady?.(map, m);
    });
    return () => { cancelled = true; try { state.current?.map.remove(); } catch { /* a renderer already gone */ } state.current = null; };
  }, [readOnly, draw, tileUrl, attribution]); // eslint-disable-line react-hooks/exhaustive-deps

  // a value changed from outside → redraw
  React.useEffect(() => {
    const s = state.current;
    if (!s || (value ?? null) === (lastWritten.current ?? null)) return;
    s.group.clearLayers();
    toLayers(s.L, parsed.collection, s.group);
    lastWritten.current = value ?? null;
  }, [value, parsed]);

  const addMyLocation = () => {
    setNote(null);
    const geo = typeof navigator !== "undefined" ? navigator.geolocation : undefined;
    if (!geo) { setNote(L_("locateFailed")); return; }
    geo.getCurrentPosition((pos) => {
      const s = state.current;
      if (!s) return;
      const f = pointFeature(pos.coords.latitude, pos.coords.longitude);
      toLayers(s.L, { type: "FeatureCollection", features: [f] }, s.group);
      s.map.setView([pos.coords.latitude, pos.coords.longitude], Math.max(s.map.getZoom(), 15));
      write();
    }, () => setNote(L_("locateFailed")), { enableHighAccuracy: true, timeout: 10000 });
  };

  const invalid = invalidProp || parsed.invalid;
  return (
    <div className={cn("space-y-1.5", className)} data-geolocation-map={mode}>
      <div
        ref={host} id={id} role="application" aria-roledescription={L_("map")} aria-label={label} aria-labelledby={labelledBy} aria-describedby={describedBy}
        aria-invalid={invalid || undefined} data-draw={mode === "draw" ? "draw" : mode === "fallback" ? "fallback" : undefined}
        className={cn("relative z-0 w-full overflow-hidden rounded-md border", invalid ? "border-destructive" : "border-input")}
        style={{ height }}
      />
      {!readOnly && (locate || mode === "fallback" || parsed.invalid || note) ? (
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {locate && mode !== "read" && mode !== "loading" ? (
            <button type="button" onClick={addMyLocation} data-geo-locate=""
              className="inline-flex items-center gap-1 rounded-md border border-input px-2 py-1 text-foreground hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <Crosshair className="size-3.5" aria-hidden />{L_("locate")}
            </button>
          ) : null}
          {mode === "fallback" ? <span>{L_("fallback")}</span> : null}
          {parsed.invalid ? <span role="alert" className="text-destructive">{L_("invalid")}</span> : null}
          {note ? <span role="status">{note}</span> : null}
        </div>
      ) : parsed.invalid ? <p role="alert" className="text-xs text-destructive">{L_("invalid")}</p> : null}
    </div>
  );
}
