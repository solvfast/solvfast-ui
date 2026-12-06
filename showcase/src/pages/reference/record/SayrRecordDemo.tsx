/**
 * The SayrRecordPage composition of `#ref-sayr` (Repair Ticket RT-0001 on the fixed clock, every rail extra, SLA
 * countdown At Risk from 80 %), shared by `#ref-sayr` (unchanged output) and the Record Page's Sayr variant
 * (`#ref-record`), which overrides props from its toggles. Render it inside a FrappeProvider over a Sayr site.
 * (A page module may export only page components, so the composition lives here and pages/reference/sayr.tsx imports it.)
 */
import * as React from "react";
import type { FrappeDoc } from "@ui/frappe";
import { SayrRecordPage, type SayrRecordPageProps } from "../../../../../src/sayr";
import { REPAIR, SAYR_NOW } from "../../../../../playground/src/demo/sayr-site";
import { l, useTr } from "../../../i18n";

/** Every rail extra on (the `#ref-sayr` default). */
export const SAYR_RAIL_EXTRAS = { followers: true, seenBy: true, website: true, tags: true, share: true, likes: true, headerImage: true } as const;

/** The badge of the fake engine (as `#ref-sayr`'s "Simulated backend" strip). */
export const SAYR_ENGINE = l("Sayr engine simulated (fake lifecycle / SLA / playbook / routing)", "محرّك صاير محاكى (دورة حياة وSLA وكتيّب وتوجيه وهمية)");

export function SayrRecordDemo({ push, ...props }: { push: (line: string) => void } & Partial<SayrRecordPageProps>) {
  const tr = useTr();
  const now = React.useCallback(() => SAYR_NOW, []);
  return (
    <SayrRecordPage doctype={REPAIR} name="RT-0001" typeLabel="Repair" guardUnload={false} railStorageKey="sfui-showcase-sayr-rail"
      onBack={() => push("onBack → the tickets list")} backLabel={tr(l("Tickets", "التذاكر"))}
      slaCountdown={{ atRiskRatio: 0.8, now, tickMs: 60_000 }}
      railExtras={SAYR_RAIL_EXTRAS}
      notify={(m) => push(`notify: ${m}`)} onSaved={(d: FrappeDoc, a) => push(`onSaved ${a} → ${d.name}`)} {...props} />
  );
}
