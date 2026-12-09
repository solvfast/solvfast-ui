/**
 * 0.12.0-record.5 (dedup): THE rounding of the package — Frappe's `flt` / `_round` (number_format.js:204-260,
 * utils/data.py rounded) for its three methods. Was two copies that disagreed on the default (legacy) method at a
 * precision above 0: fields/lib/number.ts rounded an exact half to even (2.345 → 2.34, what NumberInput stored), Frappe
 * and frappe/services/format.ts round it up (2.35). Both names stay (`roundNumber` on the root and on /frappe).
 * Framework-free (src/lib).
 */
export type RoundingMethod = "Banker's Rounding (legacy)" | "Banker's Rounding" | "Commercial Rounding";

/** Round like Frappe's `flt` with the given method (number_format.js `_round`, described in docs 12 §8.1). */
export function frappeRound(num: number, precision: number, method: RoundingMethod = "Banker's Rounding (legacy)"): number {
  const negative = num < 0;
  const m = Math.pow(10, precision);
  if (method === "Commercial Rounding") {
    if (num === 0) return 0;
    const scaled = num * m;
    const eps = 2 ** (Math.log2(Math.abs(scaled)) - 52) * (negative ? -1 : 1);
    return Math.round(scaled + eps) / m;
  }
  if (method === "Banker's Rounding") {
    if (num === 0) return 0;
    const scaled = Math.abs(num) * m;
    const floor = Math.floor(scaled);
    const eps = 2 ** (Math.log2(scaled) - 52);
    const r = Math.abs(scaled - floor - 0.5) < eps ? (floor % 2 === 0 ? floor : floor + 1) : Math.round(scaled);
    return (negative ? -r : r) / m;
  }
  // legacy: half-to-even only at precision 0 for an exact .5; otherwise half away from zero (on the absolute value)
  const n = +(precision ? Math.abs(num) * m : Math.abs(num)).toFixed(8);
  const i = Math.floor(n);
  const r = !precision && n - i === 0.5 ? (i % 2 === 0 ? i : i + 1) : Math.round(n);
  const out = precision ? r / m : r;
  return negative ? -out : out;
}

