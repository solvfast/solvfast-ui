/**
 * React bindings of agent-core: the context the AgentProvider fills, and the hooks screens and DS components use.
 * Every hook is a no-op outside an AgentProvider (and inside `agentIgnore`), so components register unconditionally.
 * Registration never re-renders: adapters are read through refs when a snapshot is built.
 */
import * as React from "react";
import type { AgentRegistry } from "./registry";
import type {
  AgentDialogAdapter, AgentElementInfo, AgentFormAdapter, AgentListAdapter, AgentTabsAdapter, AgentToolSpec,
} from "./types";

export const AgentContext = React.createContext<AgentRegistry | null>(null);
/** `agentIgnore`: nothing inside registers (FR-CTX-10). */
export const AgentIgnoreContext = React.createContext(false);

/** The registry of the nearest AgentProvider, or null (outside one, or inside `agentIgnore`). */
export function useAgent(): AgentRegistry | null {
  const r = React.useContext(AgentContext);
  const ignored = React.useContext(AgentIgnoreContext);
  return ignored ? null : r;
}

/** Wrap a part of the page the assistant must not see: nothing inside registers, and `get_element_text` refuses it. */
export function AgentIgnore({ children }: { children: React.ReactNode }) {
  return React.createElement(AgentIgnoreContext.Provider, { value: true },
    React.createElement("div", { "data-agent-ignore": "", style: { display: "contents" } }, children));
}

/** FR-CTX-09: screen-specific context, sent as `extra[key]` (redacted). Re-sent whenever `data` changes. */
export function useAgentContext(key: string, data: unknown): void {
  const agent = useAgent();
  const json = safeJson(data);
  React.useEffect(() => (agent ? agent.setContext(key, data) : undefined), [agent, key, json]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** FR-TOOL-01/02: a tool of this screen, registered while the component is mounted. A data-changing tool must have
 *  `confirm: true`. The latest `handler` is always used. */
export function useAgentAction<P = Record<string, unknown>>(spec: AgentToolSpec<P>): void {
  const agent = useAgent();
  const ref = React.useRef(spec);
  ref.current = spec;
  const paramsJson = safeJson(spec.params);
  React.useEffect(() => {
    if (!agent) return;
    return agent.registerTool({
      name: spec.name, description: spec.description, params: spec.params, confirm: spec.confirm,
      summarize: (p: P) => ref.current.summarize?.(p) ?? spec.description,
      handler: (p: P) => ref.current.handler(p),
    });
  }, [agent, spec.name, spec.description, spec.confirm, paramsJson]); // eslint-disable-line react-hooks/exhaustive-deps
}

/** A custom element (not a DS component) the agent may point to: returns the props to spread on it
 *  (`data-agent-id`). `kind: "action"` with `onAction` also makes it pressable by `click_action`. */
export function useAgentElement(info: AgentElementInfo & { onAction?: () => void; confirm?: boolean }): { "data-agent-id": string } {
  const agent = useAgent();
  const act = React.useRef(info.onAction);
  act.current = info.onAction;
  React.useEffect(() => {
    if (!agent) return;
    const offs = [agent.registerElement({ id: info.id, label: info.label, kind: info.kind, description: info.description })];
    if (info.kind === "action" && info.onAction) offs.push(agent.registerAction({ id: info.id, label: info.label, confirm: info.confirm, run: () => act.current?.() }));
    return () => offs.forEach((o) => o());
  }, [agent, info.id, info.label, info.kind, info.description, info.confirm, !!info.onAction]); // eslint-disable-line react-hooks/exhaustive-deps
  return { "data-agent-id": info.id };
}

/** For components: register an adapter while mounted; `get` is read lazily, so it may close over fresh state. */
function useRegistered<T extends { id: string }>(register: ((r: AgentRegistry, a: T) => () => void), id: string | null | undefined, build: () => Omit<T, "id">): void {
  const agent = useAgent();
  const ref = React.useRef(build);
  ref.current = build;
  React.useEffect(() => {
    if (!agent || !id) return;
    const proxy = new Proxy({ id } as T, { get: (_t, k) => (k === "id" ? id : (ref.current() as Record<string | symbol, unknown>)[k]) });
    return register(agent, proxy);
  }, [agent, id]); // eslint-disable-line react-hooks/exhaustive-deps
}

export const useAgentForm = (id: string | null | undefined, build: () => Omit<AgentFormAdapter & { guardsLeave?: boolean }, "id">) =>
  useRegistered<AgentFormAdapter & { guardsLeave?: boolean }>((r, a) => r.registerForm(a), id, build);
export const useAgentList = (id: string | null | undefined, build: () => Omit<AgentListAdapter, "id">) =>
  useRegistered<AgentListAdapter>((r, a) => r.registerList(a), id, build);
export const useAgentTabs = (id: string | null | undefined, build: () => Omit<AgentTabsAdapter, "id">) =>
  useRegistered<AgentTabsAdapter>((r, a) => r.registerTabs(a), id, build);
export const useAgentDialog = (id: string | null | undefined, build: () => Omit<AgentDialogAdapter, "id">) =>
  useRegistered<AgentDialogAdapter>((r, a) => r.registerDialog(a), id, build);

/** Register a button as `click_action` target (the `agentAction` prop). */
export function useAgentButton(id: string | undefined, label: () => string, press: () => void, confirm?: boolean): void {
  const agent = useAgent();
  const ref = React.useRef({ label, press });
  ref.current = { label, press };
  React.useEffect(() => {
    if (!agent || !id) return;
    return agent.registerAction({ id, get label() { return ref.current.label(); }, confirm, run: () => ref.current.press() });
  }, [agent, id, confirm]);
}

function safeJson(v: unknown): string {
  try { return JSON.stringify(v) ?? ""; } catch { return String(Math.random()); }
}

/** A stable id from a label: lower case, words joined by "_" (Arabic kept). */
export function agentSlug(s: string): string {
  return s.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "_").replace(/^_|_$/g, "") || "item";
}

// ---- DS components: registration through callback refs (no effect, no re-render) ----

/** One ref callback that sets every given ref. Memoise it (`useComposedRefs`) so React does not re-attach each render. */
export function composeRefs<T>(...refs: (React.Ref<T> | undefined)[]): React.RefCallback<T> {
  return (el: T | null) => {
    for (const r of refs) {
      if (typeof r === "function") r(el);
      else if (r) (r as React.MutableRefObject<T | null>).current = el;
    }
  };
}
export function useComposedRefs<T>(...refs: (React.Ref<T> | undefined)[]): React.RefCallback<T> {
  return React.useMemo(() => composeRefs(...refs), refs); // eslint-disable-line react-hooks/exhaustive-deps
}

const text = (el: Element | null | undefined) => (el?.textContent ?? "").replace(/\s+/g, " ").trim();
let seq = 0;
const nextId = (kind: string) => `${kind}_${(++seq).toString(36)}`;

/** Dialog / AlertDialog / Sheet content (FR-CTX-04): registered while mounted (Radix mounts content only when open). */
export function useAgentSurface(kind: "dialog" | "drawer" | "alert"): React.RefCallback<HTMLElement> {
  const agent = useAgent();
  const off = React.useRef<(() => void) | undefined>(undefined);
  return React.useCallback((el: HTMLElement | null) => {
    off.current?.();
    off.current = undefined;
    if (!agent || !el || el.closest("[data-agent-overlay]")) return;
    off.current = agent.registerDialog({
      id: nextId(kind),
      getState: () => {
        const by = el.getAttribute("aria-labelledby");
        return { title: text(by ? el.ownerDocument.getElementById(by) : el.querySelector("h1,h2,h3")) || kind, kind };
      },
    });
  }, [agent, kind]);
}

/** A Tabs root (FR-CTX-04, `switch_tab`): its triggers are read from the DOM when asked. `agentId={false}` opts out. */
export function useAgentTabsRef(agentId?: string | false): React.RefCallback<HTMLElement> {
  const agent = useAgent();
  const off = React.useRef<(() => void) | undefined>(undefined);
  return React.useCallback((root: HTMLElement | null) => {
    off.current?.();
    off.current = undefined;
    if (!agent || !root || agentId === false) return;
    const triggers = () => Array.from(root.querySelectorAll<HTMLElement>("[role=tab]")).filter((t) => t.closest("[data-sf-tabs]") === root);
    off.current = agent.registerTabs({
      id: agentId ?? nextId("tabs"),
      getState: () => {
        const all = triggers();
        return { tabs: all.map(text), active: text(all.find((t) => t.getAttribute("aria-selected") === "true")) || null };
      },
      select: (label) => {
        const want = label.trim().toLowerCase();
        const t = triggers().find((x) => text(x).toLowerCase() === want);
        if (!t || t.hasAttribute("disabled")) return false;
        // Radix Tabs activate on mousedown (and on focus in automatic mode), not on click
        t.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, cancelable: true, button: 0 }));
        t.focus();
        return true;
      },
    });
  }, [agent, agentId]);
}

/** `agentAction` on a Button: `click_action` may press it (FR-ACT-05, NFR-SEC-04: registered ids only). */
export function useAgentActionRef(actionId: string | undefined, confirm?: boolean): React.RefCallback<HTMLElement> {
  const agent = useAgent();
  const off = React.useRef<(() => void) | undefined>(undefined);
  return React.useCallback((el: HTMLElement | null) => {
    off.current?.();
    off.current = undefined;
    if (!agent || !el || !actionId) return;
    off.current = agent.registerAction({
      id: actionId,
      get label() { return el.getAttribute("aria-label") || text(el) || actionId; },
      confirm,
      run: () => { if (!(el as HTMLButtonElement).disabled) el.click(); },
    });
  }, [agent, actionId, confirm]);
}
