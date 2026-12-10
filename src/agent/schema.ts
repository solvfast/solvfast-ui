/** FR-TOOL-03: a small JSON Schema check (the subset in `JsonSchema`), so agent-core needs no validator dependency. */
import type { JsonSchema } from "./types";

const typeOf = (v: unknown): string =>
  v === null ? "null" : Array.isArray(v) ? "array" : Number.isInteger(v) ? "integer" : typeof v;

/** Returns the problems found (empty = valid). Paths read like `params.user`. */
export function validateSchema(schema: JsonSchema | undefined, value: unknown, path = "params"): string[] {
  if (!schema) return [];
  const out: string[] = [];
  const t = typeOf(value);
  if (schema.type) {
    const ok = schema.type === t || (schema.type === "number" && t === "integer");
    if (!ok) return [`${path} must be ${schema.type}`];
  }
  if (schema.enum && !schema.enum.some((e) => e === value)) out.push(`${path} must be one of ${schema.enum.map(String).join(", ")}`);
  if (typeof value === "number") {
    if (schema.minimum !== undefined && value < schema.minimum) out.push(`${path} must be ≥ ${schema.minimum}`);
    if (schema.maximum !== undefined && value > schema.maximum) out.push(`${path} must be ≤ ${schema.maximum}`);
  }
  if (typeof value === "string") {
    if (schema.minLength !== undefined && value.length < schema.minLength) out.push(`${path} is too short`);
    if (schema.maxLength !== undefined && value.length > schema.maxLength) out.push(`${path} is too long`);
  }
  if (t === "array" && schema.items) (value as unknown[]).forEach((v, i) => out.push(...validateSchema(schema.items, v, `${path}[${i}]`)));
  if (t === "object") {
    const obj = value as Record<string, unknown>;
    for (const k of schema.required ?? []) if (obj[k] === undefined) out.push(`${path}.${k} is required`);
    for (const [k, sub] of Object.entries(schema.properties ?? {})) if (obj[k] !== undefined) out.push(...validateSchema(sub, obj[k], `${path}.${k}`));
    if (schema.additionalProperties === false) {
      for (const k of Object.keys(obj)) if (!schema.properties?.[k]) out.push(`${path}.${k} is not allowed`);
    }
  }
  return out;
}
