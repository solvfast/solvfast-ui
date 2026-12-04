/**
 * Record Page, "Sayr record" variant: SayrRecordPage (`@solvfast/ui/sayr`) — the #ref-sayr composition (`SayrRecordDemo`)
 * over the FAKE Sayr engine, under the page's profile, data state and scenario. Each toggle is a SayrRecordPage prop.
 */
import { Building2, MessageSquareText, Phone } from "lucide-react";
import { Button } from "@ui";
import { FrappeProvider, type FrappeDoc } from "@ui/frappe";
import type { RecordPageTab, RecordRailExtraCard, SayrRecordPageProps } from "../../../../../src/sayr";
import type { SayrSite } from "../../../../../playground/src/demo/sayr-site";
import { l, useTr } from "../../../i18n";
import { SayrRecordDemo } from "./SayrRecordDemo";
import type { EditMode } from "./FrappeRecordDemo";

export interface SayrRecordOptions {
  editMode: EditMode;
  /** `railExtras` all on (Tags, Shared With, Followed By, Seen By, Likes, See on Website, header image) or none. */
  railExtras: boolean;
  /** `pageTabs`: About · History · an app tab. */
  pageTabs: boolean;
  /** `extraCards`: one app card after Playbook. */
  extraCards: boolean;
  /** `headerLine` + `headerActions`. */
  headerSlots: boolean;
  oneForm: boolean;
  /** `stateInHeader`: undefined = automatic (in the header for a Sayr lifecycle), false = in the toolbar. */
  stateInHeader: "auto" | "toolbar";
  surface: "plain" | "glass";
}

/** The props the options give SayrRecordPage (also printed in the Recipe). */
export function sayrProps(o: SayrRecordOptions, tr: (x: { en: string; ar: string }) => string, push: (line: string) => void): Partial<SayrRecordPageProps> {
  const tabs: RecordPageTab[] = [{
    id: "notes", label: tr(l("Customer notes", "ملاحظات العميل")), icon: MessageSquareText,
    render: (doc) => <p className="p-4 text-sm text-muted-foreground" data-testid="sayr-app-tab">{tr(l("An app tab: the host renders it for the record as loaded —", "تبويب التطبيق: يرسمه المضيف للسجل كما حُمّل —"))} <span dir="auto">{String(doc?.description ?? "")}</span></p>,
  }];
  const cards: RecordRailExtraCard[] = [{
    id: "customer", label: tr(l("Customer", "العميل")), icon: Building2,
    render: (doc) => <p className="text-sm" data-testid="sayr-extra-card" dir="auto">{String(doc?.customer ?? "—")}</p>,
  }];
  return {
    viewFirst: o.editMode !== "always",
    editScope: o.editMode === "record" ? "record" : undefined,
    railExtras: o.railExtras ? undefined : {},
    pageTabs: o.pageTabs ? tabs : undefined,
    extraCards: o.extraCards ? cards : undefined,
    headerLine: o.headerSlots ? (doc: FrappeDoc) => <span data-testid="sayr-header-line" dir="auto">{String(doc.customer ?? "")} · <span dir="ltr">{String(doc.asset_tag ?? "")}</span></span> : undefined,
    headerActions: o.headerSlots ? <Button size="sm" variant="outline" className="gap-1.5 max-md:min-h-11" data-testid="sayr-header-action" onClick={() => push("headerActions → call the customer")}><Phone className="size-4" aria-hidden />{tr(l("Call customer", "اتصل بالعميل"))}</Button> : undefined,
    oneForm: o.oneForm || undefined,
    stateInHeader: o.stateInHeader === "toolbar" ? false : undefined,
    surface: o.surface === "glass" ? "glass" : undefined,
  };
}

export function SayrRecordVariant({ site, options, push }: { site: SayrSite; options: SayrRecordOptions; push: (line: string) => void }) {
  const tr = useTr();
  const s = site.transport.store.session;
  const props = sayrProps(options, tr, push);
  // railExtras: undefined keeps SayrRecordDemo's default (all on); {} turns every extra off
  const { railExtras, ...rest } = props;
  return (
    <FrappeProvider client={site.client} queryClient={site.qc} session={{ user: s?.user ?? "Administrator", fullName: s?.fullName ?? "Administrator", roles: s?.roles ?? ["System Manager", "All"] }}>
      <div data-testid="ref-record-sayr" data-record-variant="sayr">
        <SayrRecordDemo push={push} railStorageKey="sfui-showcase-record-sayr-rail" {...rest} {...(railExtras ? { railExtras } : {})} />
      </div>
    </FrappeProvider>
  );
}
