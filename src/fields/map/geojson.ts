/**
 * Frappe 15 Geolocation's stored format (`form/controls/geolocation.js`): `JSON.stringify(editableLayers.toGeoJSON())`
 * — a GeoJSON FeatureCollection; a circle / circle marker is a Point with `properties.point_type` = "circle" /
 * "circlemarker" and `properties.radius` in metres (:117-139). Pure helpers (no Leaflet), shared by GeolocationMap and
 * its tests.
 */
export interface GeoFeature {
  type: "Feature";
  properties: Record<string, unknown>;
  geometry: { type: string; coordinates: unknown };
}
export interface GeoFeatureCollection { type: "FeatureCollection"; features: GeoFeature[] }

/** The stored value → a FeatureCollection (empty when blank or not GeoJSON; never throws). A lone Feature / geometry is wrapped. */
export function parseGeolocation(value: string | null | undefined): { collection: GeoFeatureCollection; invalid: boolean } {
  const empty: GeoFeatureCollection = { type: "FeatureCollection", features: [] };
  if (!value || !String(value).trim()) return { collection: empty, invalid: false };
  try {
    const v = JSON.parse(String(value)) as Record<string, unknown>;
    if (v?.type === "FeatureCollection" && Array.isArray(v.features)) return { collection: { type: "FeatureCollection", features: v.features as GeoFeature[] }, invalid: false };
    if (v?.type === "Feature") return { collection: { type: "FeatureCollection", features: [v as unknown as GeoFeature] }, invalid: false };
    if (typeof v?.type === "string" && "coordinates" in v) return { collection: { type: "FeatureCollection", features: [{ type: "Feature", properties: {}, geometry: v as unknown as GeoFeature["geometry"] }] }, invalid: false };
    return { collection: empty, invalid: true };
  } catch {
    return { collection: empty, invalid: true };
  }
}

/** A FeatureCollection → the stored value (null when it has no features, as an empty Desk map leaves the field empty). */
export function serializeGeolocation(c: GeoFeatureCollection): string | null {
  return c.features.length ? JSON.stringify(c) : null;
}

/** A point feature at lat / lng (GeoJSON order is [lng, lat]). */
export function pointFeature(lat: number, lng: number): GeoFeature {
  return { type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [lng, lat] } };
}
