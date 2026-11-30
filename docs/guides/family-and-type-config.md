# Guide: families, type forms and field designers

Status: 0.11.0-rc.4 (in progress). Evidence is unit tests and the simulated backend. Not verified on a real site.
This guide is short on purpose. The full reference is docs/components/family.md and docs/components/type-config.md.

## Purpose
A **family** is Sayr's inheritance: a **parent** DocType (one row per record, e.g. `SRF Ticket`), a **registry**
(one row per type, e.g. `SRF Ticket Type`) and one **type DocType** per type, where that type's records live. The
server does all the family work: creating a type's DocType, copying parent fields, writing the parent row, deploying a
type's Configuration. The DS only provides the screens (`src/frappe/family/family.ts`).

| Piece | What | Entry | Source |
|---|---|---|---|
| `FamilyDescriptor` | The field names of one family, stated once. | `@solvfast/ui/frappe` | `src/frappe/family/family.ts` |
| `FrappeNewFamilyRecord` | Pick a type, then fill that type's form, then Create. | `@solvfast/ui/frappe` | `src/frappe/family/FrappeNewFamilyRecord.tsx` |
| `FrappeFamilyRecord` | Open a record from its parent row name. | `@solvfast/ui/frappe` | `src/frappe/family/FrappeFamilyRecord.tsx` |
| `FrappeTypeForm` | A type's settings: the registry's own form, plus an optional designer. | `@solvfast/ui/frappe` | `src/frappe/family/FrappeTypeForm.tsx` |
| `useFamilyTypes`, `useFamilyRecord`, `fetchFamilyTypes`, `fetchFamilyRecord` | Data helpers. | `@solvfast/ui/frappe` | `src/frappe/family/family.ts` |
| `FamilyTabs`, `FieldDesigner` | Records / Types tabs; generic form designer over an adapter. | `@solvfast/ui` | `src/record/FieldDesigner.tsx` |
| `TypeConfigPage` and parts | Type settings page for apps that keep types themselves (no Frappe registry). | `@solvfast/ui` | `src/record/TypeConfig.tsx` |
| `SayrFieldDesigner`, `createSayrFieldDesignerAdapter` | `FieldDesigner` over Sayr's Field Library. | `@solvfast/ui/sayr` | `src/sayr/SayrFieldDesigner.tsx`, `src/sayr/fieldDesignerAdapter.ts` |

Choose: a registry DocType on Frappe → `FrappeTypeForm` (+ `SayrFieldDesigner` on Sayr). Types kept by the app
itself → `TypeConfigPage` parts (docs/components/type-config.md).

## Import
```ts
import { FrappeNewFamilyRecord, FrappeFamilyRecord, FrappeTypeForm, type FamilyDescriptor } from "@solvfast/ui/frappe";
import { SayrFieldDesigner } from "@solvfast/ui/sayr";
```

## Minimal example
```tsx
const TICKETS: FamilyDescriptor = { parent: "SRF Ticket", registry: "SRF Ticket Type" }; // Sayr defaults for the rest

<FrappeNewFamilyRecord family={TICKETS} onCreated={(doc) => navigate(`/tickets/${encodeURIComponent(String(doc.name))}`)} onCancel={() => navigate("/tickets")} />

<FrappeFamilyRecord family={TICKETS} name="TKT-00042" menu={{ onDeleted: () => navigate("/tickets") }} />

<FrappeTypeForm
  family={TICKETS}
  name={typeName}
  designer={(doctype, ctx) => (
    <SayrFieldDesigner doctype={doctype} newType={ctx.newType} wizard={ctx.wizard} onPendingChange={ctx.onPendingChange} />
  )}
/>
```
One Save on the type form saves the type first, then the designer's pending changes (`ctx.onPendingChange`).

## Props that matter

| Component / prop | Type | Default | Meaning |
|---|---|---|---|
| `FamilyDescriptor.parent` / `.registry` | `string` | required | Parent and registry DocTypes. |
| `.typeDoctypeField` | `string` | `"type_doctype"` | Registry Link to DocType naming the type's DocType. |
| `.labelField` / `.labelArField` | `string` | row name / none | English and Arabic type names. |
| `.enabledField` | `string \| null` | `"enabled"` | Only ticked types are offered. `null` offers all. |
| `.wizardField` | `string \| null` | `"wizard_mode"` | New record walks the type's tabs as steps. |
| `.recordDoctypeField` / `.recordField` / `.typeField` | `string` | `inheritance_doctype` / `inheritance_record` / `inheritance_type` | Parent-row fields. |
| `.configurationFields` | `string[]` | `SAYR_CONFIGURATION_FIELDS` | Fields hidden by `FrappeTypeForm configuration={false}`. |
| `FrappeNewFamilyRecord onCreated` | `(doc, type) => void` | required | The record was created in its type's DocType. |
| `FrappeNewFamilyRecord defaultType`, `labels`, `layout`, `typeHelp`, `formProps` | various | none | Preselect a type, replace strings, record-page layout, a type finder, per-type `events` / `renderField`. |
| `FrappeFamilyRecord name` | `string` | required | Parent row name. Other `FrappeForm` props pass through. |
| `FrappeTypeForm configuration` | `boolean` | true | Show Linked Lifecycle / SLA Policy / Assignment Profile. |
| `FrappeTypeForm designer` | `(typeDoctype \| null, ctx) => ReactNode` | none | A new type passes `null` and `ctx.newType`. |
| `FrappeTypeForm defaults` | `Record<string, unknown>` | none | Values a new type starts with. |
| `FrappeTypeForm appearancePicker` | `boolean` | true | Icon + colour picker for the registry's icon field. |
| `SayrFieldDesigner doctype` / `newType` | `string \| null` / `SayrNewType` | required / none | The type DocType whose form is designed. |

## Required DocType metadata
- Registry: a Link to DocType field (`typeDoctypeField`), optional `description`, `icon`, `color`, `enabled`,
  `wizard_mode`; Sayr registries also carry `lifecycle`, `sla_policy`, `assignment_profile`
  (`SAYR_CONFIGURATION_FIELDS`). A column the registry lacks is skipped.
- Parent: Link to DocType + Dynamic Link naming the record, Link to the registry.
- The type DocType: normal form metadata (see [form.md](./form.md)).

## Permissions (client mirrors, server enforces)
The forms are `FrappeForm`, so field and button rights follow [form.md](./form.md). Creating a type's DocType,
writing the parent row and deploying Configuration happen on the server; the DS never does them.

## Callbacks / events
`onCreated`, `onCancel` (new record); `FrappeForm` callbacks (`onSaved`, `menu`, …) on `FrappeFamilyRecord` and
`FrappeTypeForm`; `FieldDesigner onSaved`, `onPendingChange`, `wizard.onChange`.

## Backend endpoints / whitelisted methods
- Core and `./frappe` (stock only): `frappe.desk.form.load.getdoctype` and `frappe.client.get_list` through
  `api.getMeta` / `api.getList` (`src/frappe/family/family.ts`, `src/frappe/family/FrappeTypeForm.tsx`), plus what
  `FrappeForm` calls.
- `./sayr` only (`src/sayr/fieldDesignerAdapter.ts`):
  - `sear_product.apis.field_library.deployments.doctype_deployment`
  - `sear_product.apis.field_library.deployments.new_type_deployment`
  - `sear_product.apis.field_library.deployments.withdraw_deployment`
  - `sear_product.apis.field_library.deployments.save_field_order`
  - `sear_product.apis.field_library.deployments.deployment_removal_impact`
  - `sear_product.apis.field_library.field_sets.field_type_registry`
  - `sear_product.apis.field_library.field_sets.link_target_doctypes`
  - `sear_product.apis.field_library.field_sets.link_target_fields`
  - `frappe.client.get`, `frappe.client.save`, `frappe.client.insert` on `Sear Field Deployment`

## Arabic / RTL and mobile
Type names show `labelArField` in Arabic when filled. `SayrFieldDesigner` passes the `ThemeProvider` language to the
adapter (`{ language }`). Layout rules are those of `FrappeForm`.

## Tests / evidence level
`tests/family.test.tsx`, `tests/designer.test.tsx`, `tests/type-config.test.tsx` on the simulated backend (level 3).
family.md says the Sayr adapter's reads were checked against Sayr's `doctype_deployment` answer for shape only.

## Links
- docs/components/family.md (descriptor, every component, wizard mode, appearance)
- docs/components/type-config.md, docs/components/form-builder.md
- [form.md](./form.md), [sayr-record-page.md](./sayr-record-page.md)
