/**
 * @solvfast/ui/fields/map (0.11.0-rc.4) — optional entry: Frappe's Geolocation field on a Leaflet map.
 * Optional peer dependencies: leaflet (BSD-2-Clause) and leaflet-draw (MIT); the host imports their CSS and supplies
 * the tile URL + attribution. Nothing of it is reached from the core or ./frappe entries (check-boundaries).
 */
export { GeolocationMap } from "./GeolocationMap";
export type { GeolocationMapProps, GeolocationMapLabels } from "./GeolocationMap";
export { parseGeolocation, serializeGeolocation, pointFeature } from "./geojson";
export type { GeoFeature, GeoFeatureCollection } from "./geojson";
export type { FieldControlProps } from "../controlContract";
