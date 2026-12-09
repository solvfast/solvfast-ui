import { safeErrorText } from "../frappe/feedback/FrappeErrorState";
import * as React from "react";
/**
 * SayrNewRecordPage — a new family record laid out like SayrRecordPage: Back and Create on top, a header card holding the
 * type picker, the type's tabs as a full-width bar, and a rail. Once a type is chosen the rail previews what its
 * DocType's deployments bring (Sayr's `type_preview`): the lifecycle and the status a record starts in, the SLA policy
 * and its targets, the assignment profiles. Playbook, Tasks, Pinned Notes and Attachments wait for the record.
 */
import { CheckSquare, GitBranch, ListChecks, Paperclip, ShieldCheck, StickyNote, Timer } from "lucide-react";
import { Badge } from "../primitives/badge";
import { LifecycleRail } from "../record/LifecycleRail";
import { fmt } from "../record/format";
import { useLocale } from "../theme/ThemeProvider";
import type { FamilyType } from "../frappe/family/family";
import { FrappeNewFamilyRecord, type FrappeNewFamilyRecordProps } from "../frappe/family/FrappeNewFamilyRecord";
import { TYPE_PREVIEW_METHOD, type TypePreviewData } from "./recordPage";
import { LifecycleGraphDialog } from "./LifecycleGraphDialog";
import { openLifecycleHref, warnLifecycleHrefDeprecated } from "./lifecycleModel";
import { useSayrCall } from "./SayrRecordPage";
import { slaLevelLabel } from "./railCards";
import { useFrappeTranslate } from "../frappe/services/useTranslate";
import { SayrTypeFinder } from "./SayrTypeFinder";
import {
  Empty, PHASE_VARIANT, railLabel, railOrder, duration, railStorageKeyOf,
  type RecordRailExtraCard, type SayrRailCardId, type T,
} from "./rail";
import { RecordRail, RecordRailCard, useRecordRailPreferences } from "../record/RecordRail";

/** The canonical rail card with the Sayr card's props (`id` → `data-rail-card`); its look follows the rail's `look`. */
function RailCard({ id, icon, title, action, children }: { id: string; icon: React.ComponentType<{ className?: string }>; title: React.ReactNode; action?: React.ReactNode; children?: React.ReactNode }) {
  return <RecordRailCard cardId={id} icon={icon} title={title} action={action}>{children}</RecordRailCard>;
}
import { Skeleton } from "../primitives/skeleton";

export interface SayrNewRecordPageProps extends Omit<FrappeNewFamilyRecordProps, "layout" | "aside" | "typeHelp"> {
  /** Where "View full lifecycle" opens, in a new tab (0.9.0's behaviour). Without it the type's lifecycle diagram opens
   *  in place (`LifecycleGraphDialog`).
   *  @deprecated since 0.10.0 — removed in 0.12.0 (kept through 0.11.x). The first use warns once in development. */
  lifecycleHref?: (lifecycle: string) => string;
  /** A decision tree (Sayr Studio › Routing) behind "Not sure? Find the right type" under the type picker. None: no link. */
  decisionTree?: string | null;
  /** The app's own rail cards, as on SayrRecordPage; here they wait for the record. */
  extraCards?: readonly RecordRailExtraCard[];
  /** 0.12.0 (D3): the rail's look, as SayrRecordPage — `"crm"` (default, the canonical rail cards and Customize) or
   *  `"sayr"` (the 0.11 Sayr cards, kept for one release). Same cards, ids and saved hidden cards either way. */
  railStyle?: "crm" | "sayr";
}

export function SayrNewRecordPage({ lifecycleHref, decisionTree, extraCards, railStyle = "crm", ...props }: SayrNewRecordPageProps) {
  return (
    <FrappeNewFamilyRecord {...props} layout="record"
      typeHelp={decisionTree ? ({ types, choose }) => (
        <SayrTypeFinder tree={decisionTree} registry={props.family.registry} types={types} onChoose={choose} />
      ) : undefined}
      aside={(type) => <TypePreviewRail key={type?.doctype ?? ""} type={type} lifecycleHref={lifecycleHref} extraCards={extraCards} legacy={railStyle === "sayr"} />} />
  );
}

function TypePreviewRail({ type, lifecycleHref, extraCards, legacy }: {
  type?: FamilyType; lifecycleHref?: (lifecycle: string) => string; extraCards?: readonly RecordRailExtraCard[]; legacy?: boolean;
}) {
  const [diagram, setDiagram] = React.useState(false);
  const { t, isRTL } = useLocale();
  const doctype = type?.doctype ?? "";
  const preview = useSayrCall<TypePreviewData>(TYPE_PREVIEW_METHOD, { doctype }, doctype, !!doctype);
  // 0.12.0-record.5: the canonical rail and its one customization state (show / hide and order, same storage)
  const prefs = useRecordRailPreferences(doctype ? railStorageKeyOf(doctype) : undefined);
  const p = doctype ? preview.data : undefined;
  const loading = !!doctype && preview.pending;
  const later = <Empty>{t("rpAfterCreate")}</Empty>;
  const choose = <Empty>{t("rpChooseTypePreview")}</Empty>;
  const lc = p?.lifecycle;

  const cards: Record<string, React.ReactNode> = {
    ...Object.fromEntries((extraCards ?? []).map((c) => [c.id, <RailCard id={c.id} icon={c.icon} title={c.label}>{doctype ? later : choose}</RailCard>])),
    assignment: (
      <RailCard id="assignment" icon={ShieldCheck} title={t("rpAssignment")}>
        {!doctype ? choose : loading ? <Skeleton className="h-8" /> : !p?.assignment.length ? <Empty>{t("rpNoAssignmentProfile")}</Empty> : (
          <ul className="space-y-1.5 text-xs">
            {p.assignment.map((a) => (
              <li key={a.profile} className="flex items-center justify-between gap-2">
                <span className="truncate font-medium">{a.profile_name}</span>
                <Badge variant="outline" className="h-5 px-1.5 text-[10px]">{a.strategy}</Badge>
              </li>
            ))}
          </ul>
        )}
      </RailCard>
    ),
    sla: (
      <RailCard id="sla" icon={Timer} title={t("rpSla")}>
        {!doctype ? choose : loading ? <Skeleton className="h-16" /> : <SlaPreview sla={p?.sla} t={t} />}
      </RailCard>
    ),
    playbook: <RailCard id="playbook" icon={ListChecks} title={t("rpPlaybook")}>{doctype ? later : choose}</RailCard>,
    tasks: <RailCard id="tasks" icon={CheckSquare} title={t("rpTasks")}>{doctype ? later : choose}</RailCard>,
    notes: <RailCard id="notes" icon={StickyNote} title={t("rpNotes")}>{doctype ? later : choose}</RailCard>,
    attachments: <RailCard id="attachments" icon={Paperclip} title={t("rpAttachments")}>{doctype ? later : choose}</RailCard>,
  };

  const lifecycleCard = (
      <RailCard id="lifecycle" icon={GitBranch} title={lc?.title ? `${t("rpLifecycle")} · ${lc.title}` : t("rpLifecycle")}>
        {!doctype ? choose : loading ? <Skeleton className="h-16" /> : !lc ? <Empty>{t("rpNoLifecycle")}</Empty> : (
          <div className="space-y-2">
            {lc.initial ? (
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                {fmt(t("rpStartsIn"), "")}
                <Badge variant={PHASE_VARIANT[lc.initial.phase as keyof typeof PHASE_VARIANT] ?? "outline"}>{(isRTL && lc.initial.name_ar) || lc.initial.name_en}</Badge>
                <span>· {fmt(t("rpStatusesCount"), lc.states_count)}</span>
              </div>
            ) : null}
            <LifecycleRail path={lc.initial ? [{ id: lc.initial.state_key, label: (isRTL && lc.initial.name_ar) || lc.initial.name_en }] : []}
              onViewAll={lifecycleHref ? () => {
                warnLifecycleHrefDeprecated("SayrNewRecordPage");
                openLifecycleHref(lifecycleHref, lc.lifecycle);
              } : lc.states ? () => setDiagram(true) : undefined} />
            {lc.states && !lifecycleHref ? (
              <LifecycleGraphDialog open={diagram} onOpenChange={setDiagram} lifecycle={{ ...lc, states: lc.states }}
                title={fmt(t("rpLifecycleOf"), type?.name ?? "", lc.title || lc.lifecycle)} />
            ) : null}
          </div>
        )}
      </RailCard>
  );
  const labelOf = (id: string) => extraCards?.find((c) => c.id === id)?.label ?? railLabel(id as SayrRailCardId, t);
  return (
    <RecordRail look={legacy ? "sayr" : "crm"} className="contents"
      sections={[
        { id: "lifecycle", label: t("rpLifecycle"), pinned: true, render: () => lifecycleCard },
        ...railOrder(extraCards).map((id) => ({ id, label: labelOf(id), render: () => <div>{cards[id]}</div> })),
      ]}
      // nothing is hidden before a type is chosen (the cards say "choose a type")
      hidden={doctype ? prefs.hidden : new Set<string>()} onHiddenChange={prefs.setHidden}
      order={doctype ? prefs.order : undefined} onOrderChange={doctype ? prefs.setOrder : undefined}
      customize={!!doctype} customizeLabels={{ trigger: t("rpCustomize"), heading: t("rpVisibleSections") }}
      // 0.11.0: a refused preview (no create right on the type — type_preview checks it, tickets.py:105) is not a line of
      // its own (no permission-reason placeholder); any other failure without the raw server text
      before={preview.error && (preview.error as { kind?: string }).kind !== "permission" ? <p role="alert" className="text-xs text-destructive">{safeErrorText(preview.error, t("rpLoadFailed"))}</p> : null} />
  );
}

function SlaPreview({ sla, t }: { sla?: TypePreviewData["sla"]; t: T }) {
  const frappeTr = useFrappeTranslate();
  if (!sla || !sla.deployed) return <Empty>{t("rpNoSla")}</Empty>;
  // 0.12.0-record.4: any level — the server's label, the package's words, else humanised (never a message key)
  const level = slaLevelLabel(sla, t, (x) => frappeTr(x, null));
  const pr = { urgent: t("rpPrUrgent"), high: t("rpPrHigh"), medium: t("rpPrMedium"), low: t("rpPrLow") };
  return (
    <div className="space-y-2 text-xs" data-sla-preview={sla.policy}>
      <div className="min-w-0">
        <p className="truncate text-sm font-medium">{sla.policy_name}</p>
        {level ? <Badge variant="outline" className="mt-1 h-5 px-1.5 text-[10px]">{level}</Badge> : null}
      </div>
      <table className="w-full border-t border-border/40 text-start">
        <thead>
          <tr className="text-[11px] text-muted-foreground">
            <th className="py-1.5 text-start font-normal">{t("rpPriority")}</th>
            <th className="py-1.5 text-end font-normal">{t("rpFirstResponse")}</th>
            <th className="py-1.5 text-end font-normal">{t("rpResolution")}</th>
          </tr>
        </thead>
        <tbody>
          {sla.targets.map((row) => (
            <tr key={row.priority}>
              <td className="py-0.5">{pr[row.priority]}</td>
              <td className="py-0.5 text-end font-medium">{duration(row.first_response, t)}</td>
              <td className="py-0.5 text-end font-medium">{duration(row.resolution, t)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {sla.calendar_name ? <p className="text-[11px] text-muted-foreground">{t("rpWorkingHours")}: {sla.calendar_name}</p> : null}
    </div>
  );
}
