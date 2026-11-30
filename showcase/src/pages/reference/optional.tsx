/**
 * Build an app → Optional field entries (rc.4): `@solvfast/ui/fields/code` (CodeEditor, CodeMirror 6) and
 * `@solvfast/ui/fields/map` (GeolocationMap, Leaflet + leaflet-draw). Both are value-in / value-out controls with the stored
 * format Frappe uses (text; a GeoJSON FeatureCollection string). No backend here at all.
 * The map uses a LOCAL tile (an SVG grid as a data: URL, bundled with the Showcase): the published artifact's CSP blocks
 * external tile servers, so no map host is contacted — an app passes its own tile server's URL + attribution.
 */
import * as React from "react";
import "leaflet/dist/leaflet.css";
import "leaflet-draw/dist/leaflet.draw.css";
import { CodeEditor } from "../../../../src/fields/code";
import { GeolocationMap } from "../../../../src/fields/map";
import { Example, Props, Section } from "../../doc/Doc";
import { l, useTr } from "../../i18n";
import { Picker, Readout } from "../frappe/shared";

/** One 256×256 grid tile, the same for every z/x/y — a stand-in for a tile server (no network). */
const GRID_TILE = `data:image/svg+xml;utf8,${encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#eef2f6"/>'
  + '<path d="M0 0H256V256" fill="none" stroke="#b8c4d2" stroke-width="2"/><path d="M0 128H256M128 0V256" fill="none" stroke="#d5dde6" stroke-width="1"/>'
  + '<text x="8" y="20" font-family="sans-serif" font-size="11" fill="#8a97a6">local tile</text></svg>',
)}`;

const SAMPLES: Record<"python" | "javascript" | "json" | "sql", { text: string; fieldtype: string; options: string }> = {
  python: { fieldtype: "Code", options: "Python", text: "def validate(doc):\n    if doc.estimated_cost > 10000:\n        frappe.throw(_(\"Needs approval\"))\n" },
  javascript: { fieldtype: "Code", options: "JavaScript", text: "frappe.ui.form.on(\"Service Request\", {\n  refresh(frm) {\n    frm.add_custom_button(__(\"Schedule visit\"), () => {});\n  },\n});\n" },
  json: { fieldtype: "JSON", options: "", text: "{\n  \"model\": \"CH-300\",\n  \"setpoint\": 7.5\n}\n" },
  sql: { fieldtype: "Code", options: "SQL", text: "select name, subject from `tabService Request`\nwhere status = 'Open' order by modified desc;\n" },
};

export function RefOptionalFieldsPage() {
  const tr = useTr();
  const [lang, setLang] = React.useState<keyof typeof SAMPLES>("python");
  const [code, setCode] = React.useState<Record<string, string | null>>(() => Object.fromEntries(Object.entries(SAMPLES).map(([k, v]) => [k, v.text])));
  const [ro, setRo] = React.useState<"edit" | "read">("edit");
  const [geo, setGeo] = React.useState<string | null>(JSON.stringify({ type: "FeatureCollection", features: [{ type: "Feature", properties: {}, geometry: { type: "Point", coordinates: [46.6753, 24.7136] } }] }));
  const s = SAMPLES[lang];
  return (
    <div className="space-y-10">
      <div role="note" className="rounded-xl border border-border bg-card/60 px-3 py-2 text-xs text-muted-foreground" data-testid="optional-note">
        {tr(l("Optional entries: install the peer packages only if you use them (CodeMirror 6 — MIT; Leaflet — BSD-2-Clause, leaflet-draw — MIT). No backend on this page. The map shows a local grid tile bundled with the Showcase — no external map host is contacted (the published Showcase's CSP blocks them); your app passes its own tileUrl and attribution.",
          "مداخل اختيارية: ثبّت الحزم المرافقة فقط عند استخدامها (CodeMirror 6 — MIT؛ Leaflet — BSD-2-Clause؛ leaflet-draw — MIT). لا خادم في هذه الصفحة. تعرض الخريطة مربعاً شبكياً محلياً مضمّناً — لا يُتّصل بأي خادم خرائط خارجي؛ يمرّر تطبيقك tileUrl والإسناد الخاصين به."))}
      </div>
      <Section id="ref-code-editor" title={l("CodeEditor — @solvfast/ui/fields/code", "CodeEditor — @solvfast/ui/fields/code")}
        description={l("Frappe's Code / JSON / HTML Editor / Markdown Editor fields with syntax highlighting; the language comes from the DocField (options or fieldtype) and its pack loads on first use. Stores plain text.", "حقول Code و JSON و HTML و Markdown مع تلوين الصياغة؛ تأتي اللغة من الحقل وتُحمّل حزمتها عند أول استخدام. يخزّن نصاً عادياً.")}>
        <div className="flex flex-wrap gap-4">
          <Picker legend={l("Field", "الحقل")} value={lang} onChange={setLang} options={[
            { value: "python", label: l("Code (Python)", "كود (Python)") }, { value: "javascript", label: l("Code (JavaScript)", "كود (JavaScript)") },
            { value: "json", label: l("JSON", "JSON") }, { value: "sql", label: l("Code (SQL)", "كود (SQL)") },
          ]} />
          <Picker legend={l("Mode", "الوضع")} value={ro} onChange={setRo} options={[{ value: "edit", label: l("Edit", "تعديل") }, { value: "read", label: l("Read only", "قراءة فقط") }]} />
        </div>
        <Example code={`import { CodeEditor } from "@solvfast/ui/fields/code";

<CodeEditor value={doc.script} onChange={(v) => setValue("script", v)} fieldtype="Code" options="Python" label="Diagnostic script" />`}>
          <div data-testid="code-editor" dir="ltr">
            <CodeEditor key={lang} value={code[lang]} onChange={(v) => setCode((c) => ({ ...c, [lang]: v }))} fieldtype={s.fieldtype} options={s.options}
              readOnly={ro === "read"} label={tr(l("Code", "الكود"))} />
          </div>
          <Readout label="onChange →">{`${(code[lang] ?? "").length} characters`}</Readout>
        </Example>
      </Section>
      <Section id="ref-geolocation-map" title={l("GeolocationMap — @solvfast/ui/fields/map", "GeolocationMap — @solvfast/ui/fields/map")}
        description={l("Frappe's Geolocation field: draw points, lines and areas (leaflet-draw), or click to add / remove points without it. Stores the GeoJSON FeatureCollection as a JSON string, like Frappe 15.", "حقل الموقع الجغرافي: ارسم نقاطاً وخطوطاً ومساحات، أو انقر للإضافة والإزالة. يخزّن GeoJSON كنص JSON مثل فرابيه 15.")}>
        <Example code={`import "leaflet/dist/leaflet.css"; import "leaflet-draw/dist/leaflet.draw.css";
import { GeolocationMap } from "@solvfast/ui/fields/map";

<GeolocationMap value={doc.location} onChange={(v) => setValue("location", v)}
  tileUrl="https://tiles.example.com/{z}/{x}/{y}.png" attribution="© your tile provider" center={[24.71, 46.67]} zoom={11} />`}>
          <div data-testid="geo-map">
            <GeolocationMap value={geo} onChange={setGeo} tileUrl={GRID_TILE} attribution={tr(l("Local grid tile (Showcase) — no map host", "مربع شبكي محلي (العرض) — دون خادم خرائط"))}
              center={[24.7136, 46.6753]} zoom={11} height="320px" label={tr(l("Site location", "موقع الموقع"))} />
          </div>
          <Readout label="value (GeoJSON) →">{geo ?? "null"}</Readout>
        </Example>
        <Props rows={[
          ["tileUrl · attribution", "string", l("Your tile server (required): the DS ships no map host.", "خادم المربعات الخاص بك (مطلوب).")],
          ["center · zoom · height", "[lat, lng] · number · string", l("Initial view when the value is empty.", "العرض الأولي عند خلوّ القيمة.")],
          ["draw · locate", "boolean", l("leaflet-draw toolbar (else click-to-add points) and the My location button.", "شريط الرسم وزر «موقعي».")],
        ]} />
      </Section>
    </div>
  );
}
