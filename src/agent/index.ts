/** AI Copilot layer (0.13.0): agent-core (registry, snapshot, redaction, tools) and its React bindings. */
export { AgentProvider } from "./AgentProvider";
export type { AgentProviderProps } from "./AgentProvider";
export {
  AgentContext, AgentIgnore, useAgent, useAgentContext, useAgentAction, useAgentElement, useAgentForm, useAgentList,
  useAgentTabs, useAgentDialog, useAgentButton, agentSlug,
} from "./hooks";
export { createAgentRegistry, getActiveAgent, setActiveAgent, ALWAYS_CONFIRM } from "./registry";
export type { AgentRegistry, AgentRegistryOptions, AgentUi, AgentAuditEntry } from "./registry";
export { buildAgentBridge, AGENT_BRIDGE_ACTIONS } from "./bridge";
export { capSnapshot, diffSnapshot, estimateTokens, TOKEN_CAP } from "./snapshot";
export { isSensitive, displayValue, redactParams, REDACTED } from "./redact";
export { validateSchema } from "./schema";
export { findPage } from "./sitemap";
export { findAgentElement, waitForAgentElement, flashElement } from "./dom";
export type * from "./types";
