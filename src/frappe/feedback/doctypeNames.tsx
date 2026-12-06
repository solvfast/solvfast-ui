/**
 * 0.11.0-rc.4 (GAP-24 / G-13, app request "FrappeErrorState: run the bodies through the provider's DocType
 * translations"): a server sentence names a DocType by its internal name ("No permission for SRF Note", "Cannot delete
 * … because SRF Organization ORG-1 is linked with SRF Contact CONT-1"). Business users read the business name instead.
 *
 * Generic mechanism (extracted from ServeFast's `businessNames`, I-F5): only TEXT nodes are changed — every element,
 * link and `href` stays as the server sent it, so links to the linking records keep working. Longest names first
 * ("SRF Lead Type" before "SRF Lead"); a name matches only as a whole word (not inside "SRF Lead-1" or "XSRF Lead").
 * The label map is the app's data; the DS never knows an app's DocTypes.
 *
 * Where the labels come from: `<FrappeDoctypeNames doctypes={[…]}>` (names → `translate(name)` through the provider's
 * translations, e.g. ServeFast's `withDoctypeLabels`) or `labels={{ "SRF Lead": "Lead" }}` (explicit). Without either,
 * nothing is swapped (the behaviour of rc.3).
 */
import * as React from "react";
import { useFrappeSettings } from "../FrappeProvider";
import { translateText } from "../services/translate";

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** A swapper for `labels` (internal DocType name → shown name); identity when nothing differs. */
export function createDoctypeNameSwap(labels: Readonly<Record<string, string>> | undefined): (text: string) => string {
  const names = Object.keys(labels ?? {}).filter((n) => n && labels![n] && labels![n] !== n).sort((a, b) => b.length - a.length);
  if (!names.length) return (text) => text;
  // No lookbehind (an engine without it would throw at load): the character before the name is captured and put back.
  const re = new RegExp(`(^|[^\\w-])(${names.map(escapeRe).join("|")})(?![\\w-])`, "g");
  return (text) => (text ? text.replace(re, (_m, before: string, dt: string) => before + labels![dt]) : text);
}

/**
 * `html` with the DocType names of `labels` replaced in its text nodes only (tags, attributes and links untouched).
 * Plain text works too. Without a DOM (SSR) the swap runs over the string (names never occur inside tags in Frappe's
 * messages; links carry the name in their `href` path as a slug, which the whole-word rule leaves alone).
 */
export function translateDoctypeNames(html: string, labels: Readonly<Record<string, string>> | undefined): string {
  return swapTextNodes(html, createDoctypeNameSwap(labels));
}

function swapTextNodes(html: string, swap: (text: string) => string): string {
  if (!html) return html;
  if (swap(html) === html) return html; // nothing to change anywhere (cheap check before parsing)
  if (typeof DOMParser === "undefined") return swap(html);
  const body = new DOMParser().parseFromString(`<!doctype html><body>${html}`, "text/html").body;
  const walker = body.ownerDocument.createTreeWalker(body, 4 /* NodeFilter.SHOW_TEXT */);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const next = swap(n.nodeValue ?? "");
    if (next !== n.nodeValue) n.nodeValue = next;
  }
  return body.innerHTML;
}

export interface FrappeDoctypeNamesProps {
  /** DocTypes shown by their translated name (`translate(name)` through the provider's translations). */
  doctypes?: readonly string[];
  /** Explicit names (internal → shown); win over `doctypes`. */
  labels?: Readonly<Record<string, string>>;
  children: React.ReactNode;
}

const NamesContext = React.createContext<Readonly<Record<string, string>> | null>(null);

/** Sets the DocType names error states (and `useDoctypeNameSwap`) show below it. Nested: the inner one adds to / overrides the outer. */
export function FrappeDoctypeNames({ doctypes, labels, children }: FrappeDoctypeNamesProps) {
  const outer = React.useContext(NamesContext);
  const { translations } = useFrappeSettings();
  const value = React.useMemo(() => {
    const fromDoctypes = Object.fromEntries((doctypes ?? []).map((d) => [d, translateText(d, translations ?? {})]));
    return { ...(outer ?? {}), ...fromDoctypes, ...(labels ?? {}) };
  }, [outer, doctypes, labels, translations]);
  return <NamesContext.Provider value={value}>{children}</NamesContext.Provider>;
}

/** The labels of the nearest `FrappeDoctypeNames` (null without one). */
export function useDoctypeLabels(): Readonly<Record<string, string>> | null {
  return React.useContext(NamesContext);
}

/** `(html) => html` with the business DocType names of the nearest `FrappeDoctypeNames` (identity without one). */
export function useDoctypeNameSwap(override?: readonly string[] | Readonly<Record<string, string>>): (html: string) => string {
  const ctx = React.useContext(NamesContext);
  const { translations } = useFrappeSettings();
  return React.useMemo(() => {
    const labels = override === undefined ? ctx ?? undefined
      : Array.isArray(override) ? Object.fromEntries((override as readonly string[]).map((d) => [d, translateText(d, translations ?? {})]))
      : (override as Readonly<Record<string, string>>);
    const swap = createDoctypeNameSwap(labels);
    return (html: string) => swapTextNodes(html, swap);
  }, [ctx, override, translations]);
}
