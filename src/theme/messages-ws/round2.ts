/** 0.11.0-rc.3 — Sayr UI parity round 2 (owner decisions of 2026-11-29 evening): bulk row guard, rail extras,
 *  connections, field types, grid paste / reorder, breadcrumbs. en + ar; the ar object must have every en key. */
export const round2En = {
  // bulk: documents left out by the host's row guard / the docstatus rule
  listBulkSkipped: "Skipped {n}: {names}",
  listBulkSkipNotDraft: "not a draft",
  listBulkSkipNotSubmitted: "not submitted",
};
export const round2Ar: { [K in keyof typeof round2En]: string } = {
  listBulkSkipped: "تُرك {n}: {names}",
  listBulkSkipNotDraft: "ليس مسودة",
  listBulkSkipNotSubmitted: "غير مُرسَل",
};
