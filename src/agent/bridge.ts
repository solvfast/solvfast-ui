/**
 * The assistant panel ↔ page bridge (AssistantLauncher protocol v3, docs/guides/ai-copilot.md). The panel (a same-origin
 * frame) asks; the page's active agent answers:
 *   panel → page  { action: "agent_snapshot", id, full? }      page → panel { action: "agent_snapshot", id, snapshot, tools }
 *   panel → page  { action: "agent_call", id, tool, params }   page → panel { action: "agent_result", id, result }
 *   panel → page  { action: "agent_stop" }
 * `snapshot` is the full `context_v1` the first time (or with `full`), then only what changed (null = nothing).
 * Without an AgentProvider on the page, `snapshot` is null and every call answers `not_supported`.
 */
import { getActiveAgent } from "./registry";
import type { AgentToolResult } from "./types";
import { errorText } from "../lib/errorText";

export const AGENT_BRIDGE_ACTIONS = ["agent_snapshot", "agent_call", "agent_stop"] as const;

export function buildAgentBridge(post: (message: Record<string, unknown>) => void) {
  /** Handles one panel message; true when it was an agent message. */
  return function handle(data: { action?: string; id?: unknown; tool?: unknown; params?: unknown; full?: unknown }): boolean {
    if (!data || !AGENT_BRIDGE_ACTIONS.includes(data.action as never)) return false;
    const agent = getActiveAgent();
    const id = typeof data.id === "string" || typeof data.id === "number" ? data.id : null;
    if (data.action === "agent_stop") { agent?.stop(); return true; }
    if (data.action === "agent_snapshot") {
      if (!agent) { post({ action: "agent_snapshot", id, snapshot: null, tools: [] }); return true; }
      const snapshot = data.full ? agent.snapshot() : agent.snapshotForMessage();
      if (data.full && snapshot) agent.markSent(snapshot as never);
      post({ action: "agent_snapshot", id, snapshot, tools: agent.catalog() });
      return true;
    }
    const tool = typeof data.tool === "string" ? data.tool : "";
    const params = data.params && typeof data.params === "object" && !Array.isArray(data.params) ? (data.params as Record<string, unknown>) : {};
    const reply = (result: AgentToolResult) => post({ action: "agent_result", id, result });
    if (!agent) { reply({ ok: false, error: { code: "not_supported", message: "This page has no assistant layer (AgentProvider)." } }); return true; }
    agent.run(tool, params).then(reply, (e: unknown) => reply({ ok: false, error: { code: "failed", message: errorText(e) } }));
    return true;
  };
}
