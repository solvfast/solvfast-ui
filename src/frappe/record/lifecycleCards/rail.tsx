// The Sayr record rail's card ids, order, labels and small helpers, shared by SayrRecordPage and SayrNewRecordPage.
// 0.12.0-record.5: the 0.11 card shell (`RailCard`), "Customize sections" popover and hidden-cards store are gone — the
// canonical RecordRail draws them (one look since 0.12.0 final; `useRecordRailPreferences` for the hidden
// cards, same storage key and format, plus the order).
import * as React from "react";
import { fmt } from "../../../record/format";
import { useLocale } from "../../../theme/ThemeProvider";
import { intlLocale } from "../../../lib/intlLocale";

/** The Sayr record page's own rail cards (ids). */
export type SayrRailCardId = "assignment" | "sla" | "playbook" | "tasks" | "notes" | "attachments";
/** @deprecated 0.8.0-dev.1 — use `SayrRailCardId`. The core `RecordRailCard` (from `@solvfast/ui`) is the CRM rail's card
 *  component; this Sayr-only type of card ids kept the same name until 0.8.0-dev.1. Kept as an alias for existing code. */
export type RecordRailCard = SayrRailCardId;
/** The rail's order (Lifecycle is always first and cannot be hidden). */
export const RECORD_RAIL_CARDS: readonly SayrRailCardId[] = ["assignment", "sla", "playbook", "tasks", "notes", "attachments"];

/** A card the app adds to the rail (e.g. the record's CRM contact): placed after Playbook, hidden and shown like the others.
 *  An `id` of a built-in card ("notes", "attachments", …) replaces that card in its place: the app's own notes, say. */
export interface RecordRailExtraCard {
  id: string;
  /** Its name in Customize sections, and its title unless `title` is given. */
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  /** The card's title (e.g. with a count). Default: `label`. */
  title?: React.ReactNode;
  /** Beside the title (e.g. an Add button). */
  action?: React.ReactNode;
  /** The card's body for the record as loaded (undefined until it is). */
  render: (doc: Record<string, unknown> | undefined) => React.ReactNode;
}

const isBuiltIn = (id: string) => (RECORD_RAIL_CARDS as readonly string[]).includes(id);

/** The rail's cards in order, the app's own after Playbook (as the reference: Playbook, Contacts, Organization, Tasks);
 *  an app card replacing a built-in one keeps that one's place. */
export function railOrder(extra: readonly RecordRailExtraCard[] = []): string[] {
  const at = RECORD_RAIL_CARDS.indexOf("playbook") + 1;
  const added = extra.filter((c) => !isBuiltIn(c.id)).map((c) => c.id);
  return [...RECORD_RAIL_CARDS.slice(0, at), ...added, ...RECORD_RAIL_CARDS.slice(at)];
}

export type T = ReturnType<typeof useLocale>["t"];

export const railStorageKeyOf = (doctype: string) => `sf-record-rail:${doctype}`;

export function railLabel(card: SayrRailCardId, t: T): string {
  return { assignment: t("rpAssignment"), sla: t("rpSla"), playbook: t("rpPlaybook"), tasks: t("rpTasks"), notes: t("rpNotes"), attachments: t("rpAttachments") }[card];
}

export const Empty = ({ children }: { children: React.ReactNode }) => <p className="text-xs text-muted-foreground">{children}</p>;

export const dateTime = (at: number, language: string) =>
  new Intl.DateTimeFormat(intlLocale(language, { numerals: "latn", english: "en" }), { dateStyle: "medium", timeStyle: "short" }).format(new Date(at));

export const duration = (seconds: number, t: T) =>
  seconds >= 3600 && seconds % 3600 === 0 ? fmt(t("rpHours"), seconds / 3600) : fmt(t("rpMinutes"), Math.round(seconds / 60));

export const PHASE_VARIANT = { open: "info", on_hold: "warning", closed: "success" } as const;
