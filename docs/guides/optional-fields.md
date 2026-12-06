# Optional field controls: Code editor and Geolocation map (0.11.0-rc.4)

Two controls ship as **separate, optional entries**. Their libraries are optional peer dependencies: install them only
if you import the entry. Neither the core entry (`@solvfast/ui`) nor `@solvfast/ui/frappe` reaches them
(`scripts/check-boundaries.mjs` fails the build if they do).

| Entry | Component | Library (licence) | Measured cost (min + gzip) |
|---|---|---|---|
| `@solvfast/ui/fields/code` | `CodeEditor` | CodeMirror 6 (MIT) | editor core ≈ 105 KB on first mount; language packs on first use: JSON ≈ 2 KB, CSS ≈ 13 KB, SQL ≈ 13 KB, Python ≈ 19 KB, JavaScript ≈ 34 KB, HTML ≈ 55 KB (includes CSS + JS), Markdown ≈ 71 KB |
| `@solvfast/ui/fields/map` | `GeolocationMap` | Leaflet 1.9.4 (BSD-2-Clause) + leaflet-draw 1.0.4 (MIT) | ≈ 57 KB on first mount |

Sizes were measured with esbuild (minified, then gzip) on 2026-11-30, with the shared CodeMirror packages counted once
in the core. Everything is loaded with `import()` when the first control mounts. Importing the entry itself costs
almost nothing.

Both controls follow the value-in / value-out contract `FieldControlProps` (`src/fields/controlContract.ts`, also
exported from `@solvfast/ui`): `value`, `onChange(value | null)`, `onBlur`, `readOnly`, `fieldtype`, `options`,
`label`, `invalid` and the ARIA ids. The stored format is Frappe's own, so a value written here reads the same in Desk.

## Install
```sh
# Code editor (pick the language packs you need; the editor falls back to plain text without one)
npm i @codemirror/state@6.7.6 @codemirror/view@6.43.15 @codemirror/commands@6.11.1 @codemirror/language@6.13.1 \
      @codemirror/autocomplete@6.20.4 @codemirror/search@6.7.2 \
      @codemirror/lang-javascript@6.2.5 @codemirror/lang-python@6.2.1 @codemirror/lang-json@6.0.2 \
      @codemirror/lang-html@6.4.12 @codemirror/lang-css@6.3.1 @codemirror/lang-markdown@6.5.2 @codemirror/lang-sql@6.10.0
# Geolocation map
npm i leaflet@1.9.4 leaflet-draw@1.0.4
```
**"Optional" is per entry, not per package inside an entry.** The built entry keeps bare `import()`s of all seven
language packs and of `leaflet-draw`, so a bundler that builds an app importing `@solvfast/ui/fields/code` must resolve
every pack (install them, or alias the ones you leave out to an empty module); `@solvfast/ui/fields/map` needs `leaflet`
and `leaflet-draw` installed even with `draw={false}`. TypeScript users of the map entry also want `@types/leaflet`
(1.9.22) and `@types/leaflet-draw` (1.0.13) as devDependencies.

## CodeEditor
```tsx
import { CodeEditor } from "@solvfast/ui/fields/code";

<CodeEditor value={doc.script} onChange={(v) => set("script", v)} fieldtype="Code" options="Python" label="Script" />
```
- **Language:** taken from `options` first, as on a Frappe Code field (`Javascript`/`JS`, `Python`/`PythonExpression`,
  `HTML`/`Jinja`, `CSS`/`SCSS`, `JSON`, `Markdown`, `SQL`). Otherwise the fieldtype decides (`JSON`, `HTML Editor`,
  `Markdown Editor`), and anything else is plain text. `language` overrides both. The mapping is exported as
  `codeLanguageOf`.
- **Editing:** line numbers, undo history, bracket matching and closing, and search (Ctrl/⌘+F). Tab indents; press Esc
  then Tab to move focus on. `wrap` turns on soft wrap. `minHeight` and `maxHeight` default to 8rem and 24rem.
- **Value:** `onChange` runs on every edit, with null when the text is emptied. Debounce in the host, as FrappeField does
  for text. A new `value` from outside replaces the text without echoing it back.
- **Display:** always left-to-right, Arabic pages included. Colours come from the design tokens, so light, dark and brand
  themes apply. Until the core loads, a read-only monospace view of the value is shown.
- **Accessibility:** the editable region is CodeMirror's `role="textbox"` with `aria-multiline`, named by `label` or
  `aria-labelledby`, with `aria-describedby` and `aria-invalid` passed through.
- Tests: `tests/r4-dsgaps-m3.test.tsx` R4I.1–R4I.2 (jsdom, real CodeMirror; evidence level L3).

## GeolocationMap
```tsx
import "leaflet/dist/leaflet.css";
import "leaflet-draw/dist/leaflet.draw.css";
import { GeolocationMap } from "@solvfast/ui/fields/map";

<GeolocationMap value={doc.location} onChange={(v) => set("location", v)}
  tileUrl="https://tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="© OpenStreetMap contributors" />
```
- **Stored value:** a GeoJSON FeatureCollection as a JSON string, the same as Frappe 15 `geolocation.js`. A circle or
  circle marker is a Point with `properties.point_type` (`"circle"` / `"circlemarker"`) and `radius` in metres. An empty
  map writes `null`.
- **Tiles:** there is no default tile server. `tileUrl` and `attribution` are required props, so follow your tile
  provider's usage policy. OpenStreetMap's public tiles are only an example.
- **Editing:** leaflet-draw lets the user draw, edit and delete markers, lines, polygons, rectangles and circles. The
  **area readout is off**, because leaflet-draw's `readableArea` assigns an undeclared variable and throws under
  strict-mode (ES module) bundling. `tests/r4-dsgaps-leaflet-draw-strict.test.ts` R4I.5 runs leaflet-draw in strict mode
  to confirm the throw and that every handler works with the readout off. If leaflet-draw cannot load (or with
  `draw={false}`), the map falls back to plain point editing: click to add a marker, click a marker to remove it. That
  mode is marked with `data-draw="fallback"`.
- **Locate:** `locate` (default true) adds a "My location" button that uses `navigator.geolocation`. If the position is
  unavailable, a message says so.
- **Read status (`readOnly`):** the features are shown, with no editing.
- **Invalid value:** a value that is not GeoJSON is reported and kept. It is overwritten only when the user edits.
- **View:** `center`, `zoom` and `height` set the start view and size. The map fits to the features when there are any.
- Labels are inline English and Arabic, and `labels` overrides them.
- Tests: R4I.3–R4I.5 (jsdom, real Leaflet and leaflet-draw, no tiles fetched; evidence level L3).

## Using them in Frappe forms (`FormServices.fieldControls`, rc.4)
`FrappeField` uses a control the app registers for a fieldtype before its built-in one (in Read and Write). The
registry lives on `FrappeFormServices`, so the core and `./frappe` never import the optional entries — the app does:
```tsx
import { FrappeFormServices, type FrappeFieldControlProps } from "@solvfast/ui/frappe";
import { CodeEditor } from "@solvfast/ui/fields/code";
import { GeolocationMap } from "@solvfast/ui/fields/map";

const MapControl = (p: FrappeFieldControlProps) => (
  <GeolocationMap {...p} tileUrl={TILE_URL} attribution={TILE_ATTRIBUTION} />
);
const FIELD_CONTROLS = { Code: CodeEditor, JSON: CodeEditor, "HTML Editor": CodeEditor, Geolocation: MapControl };

<FrappeFormServices value={{ fieldControls: FIELD_CONTROLS }}>
  <FrappeForm doctype="Web Page" name={name} />
</FrappeFormServices>
```
- Define `FIELD_CONTROLS` (and `MapControl`) once at module level, not inside a render, so the controls keep their
  identity (a new component per render would remount the editor / map).
- The form passes `{ id, value, onChange, readOnly, df: { fieldtype, options, label, fieldname }, invalid, placeholder,
  aria-* }`; both controls read the language / label from `df` when the flat props are absent, so `CodeEditor` registers
  as is. `value` arrives as text (a non-string stored value as JSON); `onChange(null)` clears the field.
- Lazy loading is kept: the CodeMirror core / Leaflet load when the first such field mounts. To keep even the entry out
  of a page's first chunk, register a `React.lazy` wrapper instead.
- Tests: `tests/r4-dsgaps-registry.test.tsx` R4J.1 (Code with `options: "Python"` → the Python pack, labelled by the
  field label, edits written; JSON → JSON text and pack; Geolocation → the map with the stored value, nothing written on
  load). The registry itself: `tests/r4-field-controls.test.tsx` (RESPLAYOUT).
