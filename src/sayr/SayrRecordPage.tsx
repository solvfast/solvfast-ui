/**
 * SayrRecordPage — a Sayr record opened as a page: a header card (title, name, status, who created it and when), the
 * record's form with its own tabs as a full-width bar, and a side rail. The rail shows the Lifecycle card (always first),
 * then Assignment, SLA, Playbook, Tasks, Pinned Notes and Attachments, which the viewer can hide per DocType ("Customize
 * sections", kept in this browser). A card with nothing to show says so ("No SLA deployed") instead of disappearing.
 *
 * Reads Sayr's `record_page` (header, lifecycle, SLA, the assign comment, the record's ToDos) in one call; assignment,
 * comments and attachments are Frappe's own (docinfo). A next action runs Sayr's `execute_transition`, then the form
 * is read again.
 *
 * 0.12.0 (P1 record foundation, D1/D3): the page is the Frappe binding of the canonical record page (`FrappeRecordFrame`,
 * as `FrappeRecordPage`): one toolbar (Back, then the form's own controls drawn into it), the rail in a Details sheet on
 * phones (kept mounted across the breakpoint), the sections as cards (`sectionStyle="card"`) and the canonical rail
 * (`railStyle="crm"`). Every prop, card id, selector and saved choice of 0.11 is kept.
 */
import * as React from "react";
import { StickyNote } from "lucide-react";
import { Badge } from "../primitives/badge";
import { Skeleton } from "../primitives/skeleton";
import { sayrPhase } from "./lifecycleModel";
import { RecordRailCard } from "../record/RecordRail";
import type { RecordPageSurface } from "../record/RecordPage";
import { useLocale } from "../theme/ThemeProvider";
import type { FrappeDoc } from "../frappe/contract";
import type { FrappeFormProps } from "../frappe/form/FrappeForm";
import { FrappeRecordFrame } from "../frappe/record/FrappeRecordPage";
import type { FrappeRecordSectionsOptions } from "../frappe/record/recordSections";
import { useFormServices, type FormServices } from "../frappe/form/services";
import { useDoc, useMetaBundle } from "../frappe/hooks";
import { RECORD_PAGE_METHOD, type RecordPageData } from "./recordPage";
import { type SayrRailExtras } from "./railExtras";
import { PHASE_VARIANT, railStorageKeyOf, type RecordRailExtraCard } from "./rail";

export interface SayrRecordPageProps extends Omit<FrappeFormProps, "doctype" | "name" | "header" | "toolbarStart" | "tabBar"> {
  doctype: string;
  name: string;
  /** 0.12.0-record.5 (RP-086): the rail's sections, as on FrappeRecordPage (`useFrappeRecordSections` options) — the ONE
   *  standard opt-out: `{ sla: false, tasks: false }` leaves a built-in card out, `exclude` / `order` / `include` /
   *  `replace` / `extra` as there. Applied over the Sayr defaults; `railExtras` and `extraCards` stay (compatibility). */
  sections?: FrappeRecordSectionsOptions;
  onBack?: () => void;
  backLabel?: string;
  /** The record's type, shown as a chip in the header (e.g. "Bug"). */
  typeLabel?: string;
  /** Where "View full lifecycle" opens, in a new tab (0.9.0's behaviour). Without it the lifecycle diagram opens in
   *  place (`LifecycleGraphDialog`).
   *  @deprecated since 0.10.0 — to be removed in 0.12.0. The first use warns once in development. */
  lifecycleHref?: (lifecycle: string) => string;
  /** Where the hidden cards are kept (localStorage). Default `sf-record-rail:<doctype>`. */
  railStorageKey?: string;
  /** All fields as one form, no tabs (a family type without wizard mode). Default: the DocType's tabs as a
   *  full-width bar (a wizard type's steps). */
  oneForm?: boolean;
  /** The app's own cards (e.g. the record's CRM contact and organization), after Playbook. */
  extraCards?: readonly RecordRailExtraCard[];
  /** The fields open read-only, as section cards (FrappeForm `sectionEdit`); `editScope` says what an Edit opens. Opening
   *  is not a change: the record counts as not saved only once a value changes. Save saves every open section and
   *  closes them. Default true since 0.12.0-record.3 (read-first with per-section Edit, as FrappeRecordPage);
   *  `viewFirst={false}`: always editable (where the user may write), the default up to 0.12.0-record.2. */
  viewFirst?: boolean;
  /** With `viewFirst`: `"section"` (default) — each section has its own Edit and Cancel; `"record"` — one Edit by the
   *  record's name (`data-record-edit`) opens every editable section, the toolbar has Save and one Cancel
   *  (`data-record-cancel-edit`) that puts back the saved copy, and Save goes back to reading. */
  editScope?: "section" | "record";
  /** The page's surfaces. `"glass"` gives the page the record page's glass surfaces (`sf-record-page`, as `RecordPage`);
   *  `"plain"`: no glass class. 0.12.0: the default is `"glass"` (the canonical record page); with `railStyle="sayr"` the
   *  default stays `"plain"` and `"glass"` also adds `sf-sayr-record-glass` (the 0.10 Sayr panes, glass.css), as before.
   *  Needs glass.css. */
  surface?: RecordPageSurface;
  /** @deprecated 0.12.0 final — the rail has ONE look: the canonical rail (`RecordRail`, the CRM record page's cards), as
   *  the record page renders it. `"sayr"` no longer draws the 0.11 card chrome; it still keeps its other 0.11 defaults
   *  (surface "plain", no page padding, plain sections, the standalone Customize button, `sf-sayr-record-glass` with
   *  `surface="glass"` — now an alias of the record page's glass). Same cards, ids, order and saved hidden cards. */
  railStyle?: "crm" | "sayr";
  /** 0.12.0-record.4: the page frame's own padding (RecordPage's: 12 px on phones, 16 px, 24 px from 768 px; centred, at
   *  most 1600 px wide), so the page never touches the app's sidebar or the viewport edge inside AppShell (whose <main>
   *  does not pad). Default true with the canonical rail; false (the record.3 flush frame, for a host that pads its
   *  content itself) is the default with `railStyle="sayr"`. */
  pagePadding?: boolean;
  /** The record's state shows in the header card, by the title, and not in the form's toolbar (no state indicator, no
   *  workflow state badge). Default: true when the record has a Sayr lifecycle (the page's `record_page` data), else
   *  false — a Frappe Workflow's or a `status` field's state then shows in the toolbar, as in 0.9.0. */
  stateInHeader?: boolean;
  /** A key line in the header card, under the title (e.g. job title · organization), or made from the record. */
  headerLine?: React.ReactNode | ((doc: FrappeDoc) => React.ReactNode);
  /** The record's own buttons in the header card (e.g. Meeting, Note, More). */
  headerActions?: React.ReactNode;
  /** A change made in the rail is saved at once — a lifecycle move, the assignment, a playbook step: the page calls this
   *  with "Saved" (translated) after each, e.g. for the host's toast. The change is in the History tab too. */
  notify?: (message: string) => void;
  /** The page's tabs after the standard ones, e.g. the app's own. 0.12.0-record.4: the standard tabs About · History ·
   *  Activity show by default (one bar with the DocType's own tabs, as FrappeRecordPage); `false`: no page tabs (the
   *  record.3 default when none were given). */
  pageTabs?: readonly RecordPageTab[] | false;
  /** 0.12.0-record.4: the standard Activity tab (default true; see FrappeRecordPage `activityTab`). */
  activityTab?: boolean;
  /** 0.12.0-record.4: "Customize sections" in the record ⋯ menu (default true; `false`: not offered). */
  customize?: boolean;
  /** 0.12.0-record.4: also the standalone "Customize sections" button above the rail cards (record.3's). Default false.
   *  (`railStyle="sayr"` keeps its own button.) */
  customizeButton?: boolean;
  /** 0.12.0-record.4: rights count as known only once the session's roles are (default true; see FrappeRecordPage
   *  `requireKnownRoles`). `false`: trust getdoc's `docinfo.permissions` alone (record.3). */
  requireKnownRoles?: boolean;
  /** The open page tab, `about`, `history` or a `pageTabs` id (controlled; default: kept by the page, About first). */
  pageTab?: string;
  onPageTabChange?: (id: string) => void;
  /**
   * 0.11.0-rc.1 (GAP-07 / G-07), opt-in: the SLA card counts down to each open target ("2 h 15 min left", "Overdue by
   * 5 min"), ticking while the clock runs (a paused or fulfilled clock shows no countdown). A target is **At risk** (warning
   * style, `data-sla-at-risk`) when its time left is at most `atRiskSeconds`, or when at least `atRiskRatio` (0–1) of the
   * policy's target time is used (`sla.targets`). The host provides the threshold (e.g. Sayr's policy setting; the
   * audit's recommendation is 0.8). Due times are read in the site's system time zone (`FrappeProvider formatContext
   * .timeZone.system`), else as browser-local time. 0.12.0-record.3: default ON (the timers tick); `false` — the card
   * shows "Due {date}" (the record.2 default).
   */
  slaCountdown?: boolean | SlaCountdownOptions;
  /**
   * 0.12.0-record.3: ON by default (`DEFAULT_SAYR_RAIL_EXTRAS`: every extra but "See on Website"); `false` → none
   * (the record.2 default); an object → exactly those.
   * 0.11.0-rc.1 (GAP-08): Frappe's form-sidebar extras as rail cards / header parts — `tags`, `share`,
   * `followers`, `seenBy`, `likes` (cards after the built-in ones, hidden like them under Customize sections), `website`
   * ("See on Website" in the header) and `headerImage` (Change / Remove the image from the header). Each is off by
   * default and hides itself when the DocType lacks the feature (Single, no track_changes / track_seen / track_views, no
   * image_field, not a published website generator) or the user lacks the right (write for tags and the image). See
   * `SayrRailExtras`.
   */
  railExtras?: SayrRailExtras | false;
  /** 0.12.0-record.3 (A): a card whose capability is absent (no SLA deployed, no playbook for the status) is left out.
   *  `true`: the record.2 placeholder cards ("No SLA deployed", "No playbook for this status"). Default false. */
  railPlaceholders?: boolean;
}

/** 0.12.0-record.3 (A): the Frappe sidebar extras SayrRecordPage offers by default (each still hides itself without the
 *  DocType feature or the user's right). "See on Website" stays opt-in (`railExtras={{ website: true }}`). */
export const DEFAULT_SAYR_RAIL_EXTRAS: Readonly<SayrRailExtras> = Object.freeze({ tags: true, share: true, followers: true, seenBy: true, likes: true, headerImage: true });

export type { SlaCountdownOptions } from "./railCards";

/** A page tab of the app's (e.g. Activities): rendered only while open, for the record as loaded. */
export interface RecordPageTab {
  id: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  render: (doc: Record<string, unknown> | undefined) => React.ReactNode;
}

export { useSayrCall } from "./railCards";
import { useSayrCall, type SlaCountdownOptions } from "./railCards";

const PHASE_LABEL = { open: "lcPhaseOpen", on_hold: "lcPhaseOnHold", closed: "lcPhaseClosed" } as const;

export function SayrRecordPage({
  doctype, name, onBack, backLabel, typeLabel, lifecycleHref, railStorageKey, oneForm, extraCards, pageTabs, pageTab, sections: hostSections,
  onPageTabChange, onDirtyChange, onSaved, viewFirst, headerLine, headerActions, notify, railStyle = "crm", pagePadding, surface: surfaceProp, slaCountdown = true, railExtras: railExtrasProp, railPlaceholders = false,
  className, sectionStyle, pageTabBar: _pageTabBar, pageTabPanel: _pageTabPanel, toolbarContainer: _toolbarContainer, sectionEdit: _sectionEdit,
  activityTab = true, customize = true, customizeButton = false, requireKnownRoles = true, ...form
}: SayrRecordPageProps) {
  // 0.12.0-record.5: a CONFIGURATION of the canonical Frappe record page (FrappeRecordFrame → RecordPage + RecordRail over
  // useFrappeRecordSections): Sayr's record_page is read here once and given to the one section provider; this binding
  // draws no rail, toolbar, tabs, header or customization of its own.
  const { t, isRTL } = useLocale();
  const legacy = railStyle === "sayr";
  // 0.12.0: the canonical page's glass by default; the 0.11 rail (`railStyle="sayr"`) keeps its plain default
  const surface: RecordPageSurface = surfaceProp ?? (legacy ? "plain" : "glass");
  const meta = useMetaBundle(doctype);
  const loaded = useDoc(doctype, name);
  const doc = loaded.data?.doc as FrappeDoc | undefined;
  const [formKey, setFormKey] = React.useState(0);

  // The fields Sayr's deployment adds to every lifecycle DocType carry fixed English labels; a site without their
  // translation showed them (and a section titled from them) in English on an Arabic page. Only those labels, only while
  // the site has no translation of its own: the package's words for them.
  const outerServices = useFormServices();
  const sayrLabels = React.useMemo(() => {
    const own: Record<string, string> = { sear_lifecycle: "Lifecycle", sear_state_since: "Status Since" };
    const ours: Record<string, string> = { sear_lifecycle: t("rpLifecycle"), sear_state_since: t("rpStateSince") };
    const m = new Map<string, string>();
    for (const f of meta.data?.meta.fields ?? []) if (own[f.fieldname] && f.label === own[f.fieldname]) m.set(f.label, ours[f.fieldname]);
    return m;
  }, [meta.data, t]);
  const formServices = React.useMemo<Partial<FormServices>>(() => ({
    translate: (bundle, text) => {
      const done = outerServices.translate(bundle, text);
      return done === text ? (sayrLabels.get(text) ?? done) : done;
    },
  }), [outerServices, sayrLabels]);

  // Sayr's record_page, read once for the page (the header's state, the rail's Sayr sections, the footer)
  const page = useSayrCall<RecordPageData>(RECORD_PAGE_METHOD, { doctype, name }, `${doctype}\u0001${name}`);
  // A save, a toolbar workflow action or a transition changes `modified`: the header and cards follow.
  const seenModified = React.useRef<string | undefined>(undefined);
  React.useEffect(() => {
    const modified = doc?.modified as string | undefined;
    if (!modified) return;
    if (seenModified.current && seenModified.current !== modified) void page.reload();
    seenModified.current = modified;
  }, [doc?.modified]); // eslint-disable-line react-hooks/exhaustive-deps

  // GAP-08: Frappe's sidebar extras (record.3: on by default) → the one provider's sections
  const railExtras = railExtrasProp === false ? undefined : railExtrasProp ?? DEFAULT_SAYR_RAIL_EXTRAS;
  const tagsOpt = railExtras?.tags;
  const shareOpt = railExtras?.share;
  const data = page.data;
  const lc = data?.lifecycle ?? null;
  const current = lc?.states.find((s) => s.is_current);
  const stateLabel = (s?: { name_en: string; name_ar: string | null }) => (s ? (isRTL && s.name_ar) || s.name_en : "");
  // The state shows once: by the title when the record has a Sayr lifecycle, else in the form's toolbar. While record_page
  // loads the answer is not known: the toolbar state stays hidden until then (it only appears, never disappears).
  const stateInHeader = form.stateInHeader ?? (page.pending ? true : !!lc);

  const sayrSections: FrappeRecordSectionsOptions = {
    sayrPage: page,
    placeholders: railPlaceholders,
    slaCountdown,
    typeLabel,
    lifecycleHref,
    tags: !!tagsOpt, shared: !!shareOpt, followers: !!railExtras?.followers, seen: !!railExtras?.seenBy, likes: !!railExtras?.likes,
    tagsProps: typeof tagsOpt === "object" ? { addMethod: tagsOpt.addMethod, removeMethod: tagsOpt.removeMethod } : undefined,
    shareProps: typeof shareOpt === "object" ? { methods: shareOpt.methods } : undefined,
    assignProps: { threePriorities: true },
    commentsProps: { labels: { empty: t("rpNoNotes") } },
    labels: { notes: t("rpNotes") },
    icons: { notes: StickyNote },
    // after a transition the form is mounted again on the new copy (as before)
    onLifecycleMoved: () => setFormKey((k) => k + 1),
    // the app's cards: after Playbook (else after the last of SLA / Assignment), hidden like the built-ins; an id of a
    // built-in replaces it in its place
    extra: [...(extraCards ?? []).map((c) => ({
      id: c.id, label: c.label, after: ["playbook", "sla", "assignment", "lifecycle"],
      render: () => <RecordRailCard cardId={c.id} icon={c.icon} title={c.title ?? c.label} action={c.action}>{c.render(doc)}</RecordRailCard>,
    }))],
  };
  // the host's standard options over the Sayr defaults (its own `extra` after the app cards)
  const sections: FrappeRecordSectionsOptions = hostSections
    ? { ...sayrSections, ...hostSections, sayrPage: page, extra: [...(sayrSections.extra ?? []), ...(hostSections.extra ?? [])] }
    : sayrSections;

  return (
    <FrappeRecordFrame
      {...form}
      doctype={doctype}
      name={name}
      onBack={onBack}
      backLabel={backLabel}
      typeLabel={typeLabel}
      headerLine={headerLine}
      headerActions={headerActions}
      // the header: the lifecycle's state (and its phase in words) instead of the Frappe status indicator
      headerChips={current ? <Badge variant="outline" data-record-phase={sayrPhase(current.phase)}>{t(PHASE_LABEL[sayrPhase(current.phase)])}</Badge> : undefined}
      headerOverrides={{
        statusNode: undefined,
        status: current ? { label: stateLabel(current), variant: PHASE_VARIANT[current.phase as keyof typeof PHASE_VARIANT] ?? "outline", key: current.state_key } : undefined,
        children: data ? null : <Skeleton className="h-4 w-48" />,
      }}
      sections={sections}
      pageTabs={pageTabs === false ? false : pageTabs ?? []}
      activityTab={activityTab}
      customize={customize}
      customizeButton={customizeButton || legacy}
      railStorageKey={railStorageKey ?? railStorageKeyOf(doctype)}
      requireKnownRoles={requireKnownRoles}
      pageTab={pageTab}
      onPageTabChange={onPageTabChange}
      oneForm={oneForm}
      viewFirst={viewFirst ?? true} /* 0.12.0-record.3 (C): read-first like FrappeRecordPage; viewFirst={false} keeps every field editable */
      sectionStyle={sectionStyle ?? (legacy ? "plain" : "card")}
      surface={surface}
      notify={notify}
      stateInHeader={stateInHeader}
      onDirtyChange={onDirtyChange}
      onSaved={(doc2, action) => { void page.reload(); onSaved?.(doc2, action); }}
      className={legacy && surface === "glass" ? "sf-sayr-record-glass" : undefined}
      padding={pagePadding ?? !legacy}
      formKey={formKey}
      formServices={formServices}
      formClassName={className}
      headerImage={!!railExtras?.headerImage}
      headerWebLink={!!railExtras?.website}
      rootProps={{ "data-sayr-record-page": "", "data-surface": surface === "glass" ? "glass" : undefined, "data-rail-style": railStyle }}
    />
  );
}
