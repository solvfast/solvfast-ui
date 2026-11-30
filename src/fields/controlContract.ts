/**
 * 0.11.0-rc.4 (A-01, R-Y3): the value-in / value-out contract of a pluggable field control — what the optional entries
 * `@solvfast/ui/fields/code` (CodeEditor) and `@solvfast/ui/fields/map` (GeolocationMap) implement, so a form layer can
 * register them for a fieldtype (FrappeField's registry, a form-layer follow-up) without knowing their internals.
 * The stored format never changes: Code / JSON / HTML Editor / Markdown Editor store text, Geolocation stores the
 * GeoJSON FeatureCollection as a JSON string (Frappe 15 `geolocation.js`).
 */
export interface FieldControlProps {
  /** The input's id (the label's `htmlFor`). */
  id?: string;
  /** The stored value (null / undefined / "" = empty). */
  value: string | null | undefined;
  /** A new stored value (null = cleared). */
  onChange: (value: string | null) => void;
  /** Focus left the control (Desk writes text-like fields on blur too). */
  onBlur?: () => void;
  /** Read status: shows the value, no editing. */
  readOnly?: boolean;
  /** The DocField's fieldtype ("Code", "JSON", "Geolocation", …). */
  fieldtype?: string;
  /** The DocField's `options` (for Code: the language, e.g. "Python", "JSON", "HTML"). */
  options?: string | null;
  /** Accessible name when no `<label htmlFor>` points at the control. */
  label?: string;
  invalid?: boolean;
  "aria-describedby"?: string;
  "aria-labelledby"?: string;
  className?: string;
  /** The DocField as the form layer passes it (`FormServices.fieldControls`, R-Y3): `fieldtype` / `options` / `label`
   *  are read from here when the flat props are not given, so a control registers as is. */
  df?: { fieldtype?: string; options?: string | null; label?: string | null; fieldname?: string };
  placeholder?: string;
}
