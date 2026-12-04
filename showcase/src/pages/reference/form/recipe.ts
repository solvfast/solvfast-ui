/**
 * The canonical Form View's recipe: the import, the provider, the minimal and the complete example, and the live
 * configuration code that follows the page's toggles (each toggle is a FrappeForm prop, shown here as written).
 * Import paths are the package's `exports` (package.json): `@solvfast/ui`, `@solvfast/ui/frappe`, `@solvfast/ui/form`,
 * `@solvfast/ui/fields/code`, `@solvfast/ui/fields/map`.
 */

export const IMPORT_LINE = `import { FrappeProvider, FrappeFormServices, FrappeForm } from "@solvfast/ui/frappe";
// optional entries, only if you register them as field controls (peer deps: CodeMirror 6 / Leaflet + leaflet-draw)
import { CodeEditor } from "@solvfast/ui/fields/code";
import { GeolocationMap } from "@solvfast/ui/fields/map";`;

export const PROVIDER = `import { ThemeProvider } from "@solvfast/ui";
import { FrappeProvider, readFrappeBoot, tracebackRoleCheck } from "@solvfast/ui/frappe";

// ThemeProvider above FrappeProvider (the provider applies boot.lang through useLocale()).
// Without a session (boot or session prop) every rights check denies: the form is read-only.
<ThemeProvider>
  <FrappeProvider boot={readFrappeBoot()} canSeeTraceback={tracebackRoleCheck()} onSessionExpired="redirect">
    {/* The three opt-ins the apps (Sayr, ServeFast) switch on for every form, once for the app: */}
    <FrappeFormServices value={{ gridBulkEdit: true, gridParity: true, fieldTypeParity: true }}>
      <App />
    </FrappeFormServices>
  </FrappeProvider>
</ThemeProvider>`;

export const MINIMAL = `// A saved document: meta, document, docinfo and rights are loaded for you; Save / Submit / Cancel / Amend,
// the ⋯ menu and the Connections tab are wired. Omit \`name\` for a new document with Desk defaults.
<FrappeForm doctype="Service Request" name="SR-0001" />`;

export const COMPLETE = `function CodeControl(p: FrappeFieldControlProps) {
  return <CodeEditor id={p.id} value={p.value} onChange={p.onChange} readOnly={p.readOnly} fieldtype={p.df.fieldtype} options={p.df.options} invalid={p.invalid} />;
}
function MapControl(p: FrappeFieldControlProps) {
  return <GeolocationMap id={p.id} value={p.value} onChange={p.onChange} readOnly={p.readOnly} tileUrl={TILE_URL} />;
}
const FIELD_CONTROLS = { Code: CodeControl, JSON: CodeControl, "Markdown Editor": CodeControl, Geolocation: MapControl };

export function ServiceRequestPage({ name }: { name?: string }) {
  const navigate = useNavigate();                 // your router: FrappeForm never routes by itself
  const [dirty, setDirty] = React.useState(false);
  useUnsavedChangesBlocker(dirty);                // in-app navigation; guardUnload (default true) covers tab close
  return (
    <FrappeFormServices value={{ fieldControls: FIELD_CONTROLS, gridBulkEdit: true, gridParity: true, fieldTypeParity: true }}>
      <FrappeForm
        doctype="Service Request" name={name}
        liveCollapsible                           // collapsible_depends_on re-evaluated while editing
        sectionEdit editScope="section"           // read-first record: each section reads until Edit (optional)
        events={{ run_diagnostics: (frm) => runDiagnostics(frm.doc) }}   // Button fields and Client-Script events (frm)
        toolbarExtra={<CreateMenu />}             // custom buttons next to the primary action
        menu={{ onOpened: (d) => navigate(\`/service-request/\${d.name}\`), onRenamed: (n) => navigate(\`/service-request/\${n}\`), onDeleted: () => navigate("/service-request") }}
        connections={{ hideWhenEmpty: true, canRead, canCreate, onOpenList: (dt, f) => navigate(listUrl(dt, f)) }}
        onSaved={(doc, action) => { if (doc.name !== name) navigate(\`/service-request/\${doc.name}\`); }}
        onAmended={(doc) => navigate(\`/service-request/\${doc.name}\`)}
        onDirtyChange={setDirty}
      />
    </FrappeFormServices>
  );
}`;

/** The page's toggles, as FrappeForm props. */
export interface FormConfig {
  name?: string;
  viewOnly: boolean;
  editing: "desk" | "section" | "record";
  gridBulkEdit: boolean;
  gridParity: boolean;
  fieldTypeParity: boolean;
  liveCollapsible: boolean;
  fieldControls: boolean;
  alsoSave?: boolean;
  guardUnload?: boolean;
}

/** The JSX of the form exactly as configured by the page's toggles. */
export function configCode(c: FormConfig): string {
  const flags = (["gridBulkEdit", "gridParity", "fieldTypeParity", "liveCollapsible", "viewOnly"] as const).filter((k) => c[k]);
  const lines = [
    `<FrappeForm doctype="Service Request"${c.name ? ` name="${c.name}"` : ""}`,
    flags.length ? `  ${flags.join(" ")}` : "",
    c.editing === "section" ? `  sectionEdit editScope="section"` : c.editing === "record" ? `  sectionEdit editScope="record"` : "",
    c.alsoSave ? `  alsoSave={{ dirty: hostDirty, save: saveHostValue }}` : "",
    c.guardUnload === false ? `  guardUnload={false}` : "",
    `  events={{ run_diagnostics: onRunDiagnostics }}`,
    `  toolbarExtra={<CustomActions />} menu={{ … }} connections={{ hideWhenEmpty: true, canRead, canCreate }}`,
    `/>`,
  ].filter(Boolean);
  const form = lines.join("\n");
  return c.fieldControls
    ? `<FrappeFormServices value={{ fieldControls: { Code: CodeControl, JSON: CodeControl, "Markdown Editor": CodeControl, Geolocation: MapControl } }}>\n${form.replace(/^/gm, "  ")}\n</FrappeFormServices>`
    : `${form}\n// no fieldControls: Code / JSON / Markdown are monospace textareas and Geolocation is a feature list (what the apps run today)`;
}

export const LOCAL_CODE = `import { FrappeLocalForm, FrappeField, type LocalLinkSource } from "@solvfast/ui/frappe";

// No Frappe site: Link search, validation and titles run over your own rows; every server call is refused.
const source: LocalLinkSource = (doctype) => doctype === "Contact" ? { meta: { title_field: "full_name", show_title_field_in_link: 1 }, rows: () => contacts } : undefined;

<FrappeLocalForm source={source}>
  <FrappeField df={{ fieldname: "customer", fieldtype: "Link", options: "Contact", label: "Customer" }} value={v} onChange={setV} />
</FrappeLocalForm>`;

export const GENERIC_FORM_CODE = `import { useForm } from "react-hook-form";
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage } from "@solvfast/ui/form";
import { Input } from "@solvfast/ui";

// Not Frappe: react-hook-form bindings (optional peer react-hook-form ^7.50). No meta, no save, no permissions.
const form = useForm({ defaultValues: { email: "" } });
<Form {...form}><form onSubmit={form.handleSubmit(onSubmit)}>
  <FormField control={form.control} name="email" render={({ field }) => (
    <FormItem><FormLabel>Email</FormLabel><FormControl><Input {...field} /></FormControl><FormMessage /></FormItem>
  )} />
</form></Form>`;

export const VIEW_CODE = `import { FrappeFormView, useMetaBundle } from "@solvfast/ui/frappe";

// The engine without fetching — only when YOU own the data (a wizard over a draft, a sandbox).
// Pass \`permissions\`: without it the view is read-only with a "Read only" notice (rule 9).
<FrappeFormView bundle={bundle} doc={draft} permissions={{ levels }} onSave={async (doc) => saveSomewhere(doc)} />`;
