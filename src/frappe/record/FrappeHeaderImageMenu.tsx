/**
 * The record header image's Change (Upload) / Remove, saved at once with `frappe.client.set_value` (FrappeFormImage's menu,
 * the existing attach / upload flow `useFrappeAttach`). Shown by the host only with an `image_field` and the `write` right;
 * disable it while the form has unsaved edits (the value is saved outside the form). 0.12.0-record.3: moved from
 * sayr/railExtras (HeaderImageMenu there is this component) so FrappeRecordPage's header has it too (FV-145).
 */
import { ChevronDown } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../../primitives/dropdown-menu";
import { useLocale } from "../../theme/ThemeProvider";
import type { DocInfo, FrappeDoc, MetaBundle } from "../contract";
import { useFrappeApi } from "../FrappeProvider";
import { useFrappeAttach } from "../form/FrappeAttachField";

/** The header image's Change (Upload) / Remove, saved at once with `frappe.client.set_value` (FrappeFormImage's menu). */
export function FrappeHeaderImageMenu({ bundle, doc, docinfo, disabled, onChanged }: { bundle: MetaBundle; doc: FrappeDoc; docinfo?: DocInfo; disabled?: boolean; onChanged: () => void }) {
  const { t } = useLocale();
  const api = useFrappeApi();
  const field = String(bundle.meta.image_field ?? "");
  const value = String(doc[field] ?? "");
  const df = bundle.meta.fields?.find((f) => f.fieldname === field) ?? { fieldname: field, fieldtype: "Attach Image" };
  const set = async (url: string) => {
    await api.call("frappe.client.set_value", { doctype: doc.doctype, name: doc.name, fieldname: field, value: url });
    onChanged();
  };
  const a = useFrappeAttach({ df, bundle, doctype: bundle.meta.name, docname: doc.name, imageOnly: true, getDocInfo: () => docinfo, onUploaded: (url) => void set(url) });
  if (Number(df.read_only ?? 0)) return null;
  return (
    <span className="inline-flex items-center gap-1" data-header-image-menu="">
      <DropdownMenu>
        <DropdownMenuTrigger disabled={disabled} className="inline-flex items-center gap-0.5 rounded-md px-1 text-xs text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50">
          {t("formImageChange")}<ChevronDown className="size-3" aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuItem onSelect={() => a.open()}>{t("formImageUpload")}</DropdownMenuItem>
          {value ? <DropdownMenuItem onSelect={() => void (async () => { a.setFailure(null); if (await a.removeByUrl(value)) await set(""); })()}>{t("formImageRemove")}</DropdownMenuItem> : null}
        </DropdownMenuContent>
      </DropdownMenu>
      {a.failure ? <span role="alert" className="text-xs text-destructive">{a.failure}</span> : null}
      {a.dialog}
    </span>
  );
}

