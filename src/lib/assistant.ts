/** The site's assistant as pages announce it (AssistantLauncher). Framework-free, so the shell and the Frappe layer can
 *  both use it. */
import type { Localized } from "./localized";

const isPath = (v: unknown): v is string => typeof v === "string" && v.startsWith("/") && !v.startsWith("//");
export const ANNOUNCE_EVENT = "sf-assistant:announce";

export interface ShellAssistant {
  /** The assistant's panel page, a same-origin path ("/senaiy-copilot/panel"). */
  url: string;
  /** The button's tooltip and the panel's name; default "Open the assistant" / "Assistant". */
  label?: Localized;
  /** The button's mark (an image, shown in the button's text colour); default a sparkle icon. */
  icon?: string;
  /** Path prefixes where the launcher stays hidden, e.g. the assistant's own full app ("/senaiy-copilot"). */
  exclude?: string[];
}

/** The assistant a page boot announces (`boot.assistant`), checked; undefined when there is none. */
export function readShellAssistant(source: unknown): ShellAssistant | undefined {
  if (!source || typeof source !== "object" || Array.isArray(source)) return undefined;
  const s = source as Record<string, unknown>;
  if (!isPath(s.url)) return undefined;
  const label =
    typeof s.label === "string" || (s.label && typeof s.label === "object" && typeof (s.label as { en?: unknown }).en === "string")
      ? (s.label as Localized)
      : undefined;
  const exclude = Array.isArray(s.exclude) ? s.exclude.filter(isPath) : [];
  return {
    url: s.url,
    ...(label ? { label } : {}),
    ...(isPath(s.icon) ? { icon: s.icon } : {}),
    ...(exclude.length ? { exclude } : {}),
  };
}

/** Tell every AppShell on the page which assistant the site has (the Frappe layer's FrappeProvider does it after asking
 *  the server's `sf_assistant` method; an app may call it itself). `null`: the site has none. */
export function announceShellAssistant(assistant: ShellAssistant | null): void {
  const g = globalThis as { __sf_boot?: Record<string, unknown> | null };
  g.__sf_boot = { ...(g.__sf_boot ?? {}), assistant };
  window.dispatchEvent(new CustomEvent(ANNOUNCE_EVENT, { detail: assistant }));
}

