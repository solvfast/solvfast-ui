/**
 * Phase 2 canonical consolidation (LIB): output-identical proofs. Every snapshot in this file was recorded against the
 * untouched baseline (28c240c line, acc/canon-lib before any src/ change) and must keep matching after the refactors:
 *  - LV F3: `importStatusLabel` / `importStatusTone` (Core) and `statusLabel` / `statusTone` (./frappe) answer the same.
 *  - RP F-3: SayrRecordPage's SLA card (`SlaBody`, private) and `SlaCountdown` render the same at several times.
 *  - RP F-8: RecordHeaderCard's existing `page` / `crm` / `default` output without `subtitle` / `nameAction`.
 * Never update these snapshots with `-u`: a mismatch means the refactor changed output.
 */
import { afterEach, beforeAll, describe, expect, it } from "vitest";
import * as React from "react";
import { cleanup, render, waitFor } from "@testing-library/react";
import { Building2, Calendar, FileText, Handshake, PhoneCall, Phone, Smile, Stethoscope, User } from "lucide-react";
import * as core from "../src";
import * as frappe from "../src/frappe";
import { statusLabel, statusTone } from "../src/frappe/list/importMapping";
import { RecordHeaderCard, RecordHeaderIcon, RecordQuickAction, ThemeProvider } from "../src";
import { SlaCountdown, type RecordPageData, type SlaTargetClock } from "../src/sayr";
import { slaDue, slaTiming } from "../src/sayr/presentational";
import * as sayrEntry from "../src/sayr";
import * as recordPageModule from "../src/sayr/recordPage";
import { polyfills } from "./helpers/form-harness";
import { PAGE, mountPage } from "./sayr-parity.test";
import { undoIconStandard } from "./helpers/icon-standard";

beforeAll(polyfills);
afterEach(() => { cleanup(); window.localStorage.clear(); });

// ---- LV F3 -------------------------------------------------------------------------------------------------------------

const STATUSES = ["Success", "Partial Success", "Error", "Timed Out", "Pending", undefined, "", "Something else"] as const;

describe("LV F3: one import-status implementation, every name answers the same", () => {
  for (const [lang, L] of [["en", core.DATA_IMPORT_LABELS_EN], ["ar", core.DATA_IMPORT_LABELS_AR]] as const) {
    it(`labels (${lang}): Core importStatusLabel = ./frappe importStatusLabel = importMapping statusLabel`, () => {
      for (const s of STATUSES) {
        const a = core.importStatusLabel(s, L);
        expect(frappe.importStatusLabel(s, L)).toBe(a);
        expect(statusLabel(s, L)).toBe(a);
      }
    });
  }
  it("labels: pinned values (en, ar)", () => {
    const en = core.DATA_IMPORT_LABELS_EN, ar = core.DATA_IMPORT_LABELS_AR;
    expect(STATUSES.map((s) => statusLabel(s, en))).toEqual(["Success", "Partial Success", "Error", "Timed Out", "Pending", "Pending", "Pending", "Pending"]);
    expect(STATUSES.map((s) => frappe.importStatusLabel(s, ar))).toEqual(["نجاح", "نجاح جزئي", "خطأ", "انتهت المهلة", "معلق", "معلق", "معلق", "معلق"]);
  });
  it("after F3: one implementation — the ./frappe names are the Core functions themselves (added with the refactor)", () => {
    expect(statusLabel).toBe(core.importStatusLabel);
    expect(statusTone).toBe(core.importStatusTone);
    expect(frappe.importStatusLabel).toBe(core.importStatusLabel);
    expect(frappe.importStatusTone).toBe(core.importStatusTone);
  });
  it("tones: every name answers the same, pinned", () => {
    const want = ["success", "warning", "destructive", "warning", "warning", "warning", "warning", "warning"];
    expect(STATUSES.map((s) => core.importStatusTone(s))).toEqual(want);
    expect(STATUSES.map((s) => frappe.importStatusTone(s))).toEqual(want);
    expect(STATUSES.map((s) => statusTone(s))).toEqual(want);
  });
});

// ---- RP F-3: SlaBody (through SayrRecordPage) ----------------------------------------------------------------------------

type Sla = Extract<RecordPageData["sla"], { deployed: true }>;
const at = (h: number, m = 0, s = 0) => Date.UTC(2026, 10, 11, h, m, s); // FR due 10:00 (1 h), resolution due 17:00 (8 h)
function page(fr: Record<string, unknown> = {}, res: Record<string, unknown> = {}, status?: "Running" | "Paused" | "Fulfilled"): RecordPageData {
  const p = PAGE();
  const sla = p.sla as Sla;
  sla.clock = { ...sla.clock!, ...(status ? { status } : {}), first_response: { ...sla.clock!.first_response, ...fr }, resolution: { ...sla.clock!.resolution, ...res } } as never;
  return p;
}
async function slaCard(p: RecordPageData, countdown: Record<string, unknown> | undefined, lang: "en" | "ar" = "en") {
  // "countdown off" is the explicit `slaCountdown={false}` since 0.12.0-record.3 (the default is on)
  const { container } = mountPage({ page: p, tz: "UTC", lang, props: { slaCountdown: countdown ?? false } });
  await waitFor(() => expect(container.querySelectorAll("[data-sla-target]").length).toBeGreaterThan(0));
  return container.querySelector("[data-sla-status]")!.outerHTML;
}

const SLA_CASES: Array<[string, () => RecordPageData, Record<string, unknown> | undefined, ("en" | "ar")?]> = [
  ["countdown off (due dates only)", () => page(), undefined],
  ["before due: both ok (ratio 0.4, 08:00)", () => page(), { atRiskRatio: 0.4, now: () => at(8) }],
  ["at risk by ratio (09:30: FR 50 % used)", () => page(), { atRiskRatio: 0.4, now: () => at(9, 30) }],
  ["at risk by ratio, ar", () => page(), { atRiskRatio: 0.4, now: () => at(9, 30) }, "ar"],
  ["left === 0 at the due time (10:00): overdue", () => page(), { atRiskRatio: 0.4, now: () => at(10) }],
  ["overdue by 31 min (10:31)", () => page(), { atRiskRatio: 0.4, now: () => at(10, 31) }],
  ["atRiskSeconds boundary: exactly 30 min left", () => page(), { atRiskSeconds: 1800, now: () => at(9, 30) }],
  ["atRiskSeconds: 30 min 1 s left (ok)", () => page(), { atRiskSeconds: 1800, now: () => at(9, 29, 59) }],
  ["met first response, resolution at risk by seconds (16:00)", () => page({ met_on: "2026-11-11 09:10:00" }), { atRiskSeconds: 7200, now: () => at(16) }],
  ["met first response, ar", () => page({ met_on: "2026-11-11 09:10:00" }), { atRiskSeconds: 7200, now: () => at(16) }, "ar"],
  ["breached with time left", () => page({ breached: true }), { atRiskRatio: 0.4, now: () => at(9, 30) }],
  ["breached and met", () => page({ breached: true, met_on: "2026-11-11 10:20:00" }), { atRiskRatio: 0.4, now: () => at(11) }],
  ["breached, countdown off", () => page({ breached: true }), undefined],
  ["paused with countdown on", () => page({}, {}, "Paused"), { atRiskRatio: 0.4, now: () => at(9, 30) }],
  ["paused and breached with countdown on", () => page({ breached: true }, {}, "Paused"), { atRiskRatio: 0.4, now: () => at(9, 30) }],
  ["fulfilled", () => page({ met_on: "2026-11-11 09:10:00" }, { met_on: "2026-11-11 15:00:00" }, "Fulfilled"), { atRiskRatio: 0.4, now: () => at(16) }],
  ["server at_risk 0 / 1 wins", () => page({ at_risk: 0 }, { at_risk: 1 }), { atRiskRatio: 0.4, now: () => at(9, 30) }],
  ["server at_risk true but overdue", () => page({ at_risk: true }), { atRiskRatio: 0.4, now: () => at(10, 5) }],
  ["used_percent with a ratio", () => page({ used_percent: 10 }, { used_percent: 85 }), { atRiskRatio: 0.4, now: () => at(9, 30) }],
  ["used_percent without a ratio (seconds fallback)", () => page({ used_percent: 99 }, { used_percent: 1 }), { atRiskSeconds: 1800, now: () => at(9, 30) }],
  ["no thresholds at all", () => page(), { now: () => at(9, 30) }],
  ["a target with no due time", () => page({ due: null }), { atRiskRatio: 0.4, now: () => at(9, 30) }],
  ["countdown: true (defaults), no due times", () => page({ due: null }, { due: null }), true as never],
];

describe("RP F-3: SayrRecordPage SLA card renders identically", () => {
  for (const [name, mk, cd, lang] of SLA_CASES) {
    it(name, async () => {
      expect(await slaCard(mk(), cd, lang)).toMatchSnapshot();
    });
  }
});

// ---- RP F-3: SlaCountdown -------------------------------------------------------------------------------------------------

const T = (o: Record<string, unknown> = {}): SlaTargetClock => ({ due: "2026-11-11 10:00:00", met_on: null, breached: false, ...o } as SlaTargetClock);
const COUNTDOWN_CASES: Array<[string, React.ComponentProps<typeof SlaCountdown>, ("en" | "ar")?]> = [
  ["before due, no thresholds", { target: T(), now: () => at(8) }],
  ["before due, ratio ok", { target: T(), totalSeconds: 3600, atRiskRatio: 0.4, now: () => at(9, 50) }],
  ["at risk by ratio", { target: T(), totalSeconds: 3600, atRiskRatio: 0.4, now: () => at(9, 30) }],
  ["at risk by ratio, ar", { target: T(), totalSeconds: 3600, atRiskRatio: 0.4, now: () => at(9, 30) }, "ar"],
  ["ratio without totalSeconds", { target: T(), atRiskRatio: 0.4, now: () => at(9, 59) }],
  ["at risk by seconds (boundary)", { target: T(), atRiskSeconds: 1800, now: () => at(9, 30) }],
  ["left === 0: overdue", { target: T(), atRiskSeconds: 1800, now: () => at(10) }],
  ["overdue by 1 d 2 h", { target: T(), now: () => at(12) + 86400000 }],
  ["breached with time left", { target: T({ breached: true }), atRiskSeconds: 1800, now: () => at(9, 30) }],
  ["met: nothing", { target: T({ met_on: "2026-11-11 09:00:00" }), now: () => at(9, 30) }],
  ["not running: nothing", { target: T(), running: false, now: () => at(9, 30) }],
  ["no due: nothing", { target: T({ due: null }), now: () => at(9, 30) }],
  ["server at_risk 1 without thresholds", { target: T({ at_risk: 1 }), now: () => at(8) }],
  ["server at_risk 0 beats the seconds rule", { target: T({ at_risk: 0 }), atRiskSeconds: 7200, now: () => at(9, 30) }],
  ["used_percent with ratio", { target: T({ used_percent: 75 }), atRiskRatio: 0.7, now: () => at(8) }],
  ["used_percent without ratio: seconds fallback", { target: T({ used_percent: 75 }), atRiskSeconds: 600, now: () => at(9, 55) }],
  ["system time zone Asia/Riyadh", { target: T(), systemTimeZone: "Asia/Riyadh", atRiskSeconds: 1800, now: () => at(6, 45) }],
  ["className", { target: T(), className: "block x", now: () => at(9) }],
];

describe("RP F-3: SlaCountdown renders identically", () => {
  for (const [name, props, lang] of COUNTDOWN_CASES) {
    it(name, () => {
      const { container } = render(<ThemeProvider defaultLanguage={lang ?? "en"} storageKeys={null}><SlaCountdown systemTimeZone="UTC" {...props} /></ThemeProvider>);
      expect(container.innerHTML).toMatchSnapshot();
    });
  }
});

// ---- RP F-8: RecordHeaderCard existing output ----------------------------------------------------------------------------

const wrap = (ui: React.ReactElement, language: "en" | "ar" = "en") => render(<ThemeProvider language={language}>{ui}</ThemeProvider>);
const HEADERS: Array<[string, () => React.ReactElement, ("en" | "ar")?]> = [
  ["page: Showcase record-page.tsx props", () => (
    <RecordHeaderCard variant="page" avatar={<RecordHeaderIcon icon={Handshake} />} title="Annual Corporate Travel Contract" name="1"
      statusNode={<span data-status-node="">Negotiation</span>} titleExtra={<span data-not-saved="">Not Saved</span>}
      facts={[{ icon: Building2, text: "Al-Faisaliah Group", onClick: () => {} }, { icon: User, text: "Sara Al-Otaibi" }, { icon: Calendar, text: "2026-11-15", title: "15 Nov" }]}
      value="12,500,000 USD" actions={<RecordQuickAction icon={PhoneCall} label="Log Call" onClick={() => {}} />} />
  )],
  ["page: Showcase record-page-dental.tsx props (ar)", () => (
    <RecordHeaderCard variant="page" avatar={<RecordHeaderIcon icon={Smile} />} title="مريم الغامدي" name="P-1042"
      statusNode={<span>Recall</span>} titleExtra={<i />}
      facts={[{ icon: User, text: "34 سنة" }, { icon: Stethoscope, text: "د. سارة", onClick: () => {} }, { icon: Phone, text: <span dir="ltr">+966</span> }]}
      value="الرصيد: 1,250 ريال" />
  ), "ar"],
  ["page: minimal (title only)", () => <RecordHeaderCard variant="page" title="Untitled" />],
  ["page: status badge, titlePrefix, plain fact, chips, children, className", () => (
    <RecordHeaderCard variant="page" title={<b>Mariam</b>} titlePrefix="Mrs." status={{ label: "Open", variant: "info", key: "open" }}
      facts={[{ text: "plain", title: "t" }]} chips={<span data-chip="" />} className="extra"><p data-child="" /></RecordHeaderCard>
  )],
  ["crm (deprecated alias): same as page", () => <RecordHeaderCard variant="crm" title="Deal" name="D-1" status={{ label: "Won" }} />],
  ["default: every prop incl. subtitle and nameAction", () => (
    <RecordHeaderCard title="Ticket" name="TKT-1" avatar="TK" status={{ label: "Open", variant: "info", key: "open" }} subtitle="Login does nothing"
      nameAction={<button type="button">Edit</button>} facts={[{ icon: User, text: "Omar" }, { text: "today" }]} chips={<span data-chip="" />}
      actions={<button type="button">Act</button>} className="c"><p data-child="" /></RecordHeaderCard>
  )],
  ["responsive-layout.tsx: page and default with actions", () => (
    <>{(["default", "page"] as const).map((variant) => (
      <RecordHeaderCard key={variant} variant={variant} avatar={<FileText className="h-6 w-6" />} name="CONT-00001" title="Fatima Al-Juhani"
        facts={[{ text: "Head of Accounts" }]} actions={<RecordQuickAction icon={PhoneCall} label="Log Call" onClick={() => {}} />} />
    ))}</>
  )],
];

describe("RP F-8: RecordHeaderCard existing output is unchanged", () => {
  for (const [name, ui, lang] of HEADERS) {
    it(name, () => {
      const { container } = wrap(ui(), lang);
      // 0.12 icon standard: the Button's deliberate class changes are mapped back (tests/helpers/icon-standard.ts)
      // + RecordQuickAction's icon: `h-3.5 w-3.5` → `size-4` (Button drew it at 16 px before and after; spelling only)
      // + 0.12.0-record.3 (G): the record ID's LTR isolation (`data-record-id`, `<bdi dir="ltr">`) mapped back (deliberate)
      const html = container.innerHTML.replace(/<span class="font-mono text-xs text-muted-foreground" data-record-id=""><bdi dir="ltr">([^<]*)<\/bdi><\/span>/g, '<span class="font-mono text-xs text-muted-foreground">$1</span>');
      expect(undoIconStandard(html, [['lucide-phone-call h-3.5 w-3.5"', 'lucide-phone-call size-4"']])).toMatchSnapshot();
    });
  }
});

// ---- RP F-3: the shared pure helper (added with the refactor) -------------------------------------------------------------

describe("RP F-3: slaDue / slaTiming (internal, one rule for both renderers)", () => {
  const due = Date.UTC(2026, 10, 11, 10, 0, 0);
  it("slaDue: NaN when met, without due or not running; else the system-time epoch", () => {
    expect(slaDue({ due: "2026-11-11 10:00:00", met_on: null, breached: false }, true, "UTC")).toBe(due);
    expect(slaDue({ due: "2026-11-11 10:00:00", met_on: "2026-11-11 09:00:00", breached: false }, true, "UTC")).toBeNaN();
    expect(slaDue({ due: "2026-11-11 10:00:00", met_on: null, breached: false }, false, "UTC")).toBeNaN();
    expect(slaDue(undefined, true, "UTC")).toBeNaN();
  });
  it("slaTiming: no due → nothing; overdue at 0; server verdict first; fallbacks", () => {
    const tg = { due: "x", met_on: null, breached: false };
    expect(slaTiming(tg, Number.NaN, 0, {})).toEqual({ left: null, overdue: false, atRisk: false });
    expect(slaTiming(tg, due, due, {})).toEqual({ left: 0, overdue: true, atRisk: false });
    expect(slaTiming({ ...tg, breached: true }, due, due - 1000, { atRiskSeconds: 3600 })).toEqual({ left: 1000, overdue: true, atRisk: false });
    expect(slaTiming({ ...tg, at_risk: false }, due, due - 1000, { atRiskSeconds: 3600 }).atRisk).toBe(false);
    expect(slaTiming({ ...tg, used_percent: 50 }, due, due - 3_000_000, { atRiskRatio: 0.4 }).atRisk).toBe(true);
    expect(slaTiming(tg, due, due - 1_800_000, { atRiskSeconds: 1800 }).atRisk).toBe(true);
    expect(slaTiming(tg, due, due - 1_800_000, { atRiskRatio: 0.5, totalSeconds: 3600 }).atRisk).toBe(true);
    expect(slaTiming(tg, due, due - 1_800_000, { atRiskRatio: 0.5 }).atRisk).toBe(false);
  });
});

// ---- RP F-8: the page look now renders subtitle / nameAction (added with the fix; fails on the baseline by design) ------

describe("RP F-8: RecordHeaderCard page renders subtitle and nameAction like the default look", () => {
  for (const variant of ["page", "crm", "default"] as const) {
    it(`${variant}: nameAction right after #name, before the status; subtitle under the title row (en, ar)`, () => {
      for (const lang of ["en", "ar"] as const) {
        const { container, unmount } = wrap(
          <RecordHeaderCard variant={variant} title="Ticket" name="TKT-1" status={{ label: "Open", key: "open" }} subtitle="Login does nothing"
            nameAction={<button type="button" data-edit="">Edit</button>} facts={[{ text: "Omar" }]} />, lang);
        const edit = container.querySelector("[data-edit]")!;
        expect(edit).toBeTruthy();
        expect(edit.previousElementSibling?.textContent).toBe("#TKT-1");
        expect(edit.nextElementSibling?.getAttribute("data-status")).toBe("open");
        const sub = container.querySelector("[data-record-subtitle]")!;
        expect(sub.tagName).toBe("P");
        expect(sub.textContent).toBe("Login does nothing");
        expect(sub.getAttribute("class")).toBe("truncate text-sm text-muted-foreground");
        expect(sub.previousElementSibling?.contains(container.querySelector("h1"))).toBe(true); // right after the title row
        expect(sub.nextElementSibling?.textContent).toContain("Omar"); // before the facts
        unmount();
      }
    });
  }
});

// ---- RP F-9: additive ./sayr exports (added with the change) --------------------------------------------------------------

describe("RP F-9: ./sayr exports the checklist method names", () => {
  it("OPEN_CHECKLIST_METHOD and TICK_STEP_METHOD are the strings SayrRecordPage calls", () => {
    expect(sayrEntry.OPEN_CHECKLIST_METHOD).toBe(recordPageModule.OPEN_CHECKLIST_METHOD);
    expect(sayrEntry.TICK_STEP_METHOD).toBe(recordPageModule.TICK_STEP_METHOD);
    expect(sayrEntry.OPEN_CHECKLIST_METHOD).toBe("sear_product.apis.sear_playbook_checklist.sear_playbook_checklist.open_checklist");
    expect(sayrEntry.TICK_STEP_METHOD).toBe("sear_product.apis.sear_playbook_checklist.sear_playbook_checklist.tick_step");
  });
});
