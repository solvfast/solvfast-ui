/**
 * 0.12.0 final consolidation — feature-preservation stream (FP). Capabilities added AFTER the record.5 inventory
 * (fad97b2 → 1c8364e) that had no test of their own, and n/a rows of the inventory that turned out to be checkable:
 *   ADD-r5-03 simulator compatibility: `FixtureTransport.realtime` / `fileAt` optional again — a hand-built transport
 *             without them goes through `withSubmitRules` / `withSimulatedSidebar` (the wrappers keep its type and add
 *             nothing); `createFixtureTransport` always has both and the wrappers carry them;
 *   CL-r2-10  the generated canonical mapping (docs/features/canonical-mapping-0.12.tsv) maps the 137 RP + 210 FV rows;
 *   CL-r1-15  the docs' canonical path and the "Icon sizes and touch targets" section;
 *   CL-r2-09  the e2e touch check is a 7 × 7 elementFromPoint lattice over the 44 × 44 hit box (the proof script exists).
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { createFrappeClient, type FrappeTransport } from "../src/frappe";
import { createFixtureTransport, withSimulatedSidebar, withSubmitRules, type FixtureTransport, type SimulatedFixtureTransport } from "../src/frappe/testing";

const ROOT = path.resolve(__dirname, "..");
const read = (f: string) => fs.readFileSync(path.join(ROOT, f), "utf8");
const META = { name: "Note", autoname: "hash", is_submittable: 1, fields: [{ fieldname: "title", fieldtype: "Data", label: "Title" }],
  permissions: [{ role: "System Manager", permlevel: 0, read: 1, write: 1, create: 1, submit: 1, cancel: 1 }] };

describe("FP.ADD-r5-03 simulator compatibility (FixtureTransport realtime / fileAt optional)", () => {
  it("FP.ADD-r5-03.hand a hand-written FixtureTransport (no realtime, no fileAt) compiles, goes through withSubmitRules + withSimulatedSidebar and still answers reads", async () => {
    const sim = createFixtureTransport({ meta: { Note: [META as never] }, docs: { Note: [{ doctype: "Note", name: "N-1", title: "Hello", docstatus: 0, modified: "2026-11-01 10:00:00" } as never] } });
    // the shape a host wrote before record.5 (no realtime / fileAt): must type-check as FixtureTransport
    const hand: FixtureTransport = Object.assign(((m: string, a: Record<string, unknown>) => sim(m, a)) as FrappeTransport, {
      store: sim.store, files: sim.files, permissions: sim.permissions,
    });
    const wrapped = withSimulatedSidebar(withSubmitRules(hand));
    expect("realtime" in wrapped).toBe(false);
    expect("fileAt" in wrapped).toBe(false);
    const client = createFrappeClient({ transport: wrapped });
    const { doc } = await client.getDoc("Note", "N-1");
    expect(doc.title).toBe("Hello");
  });
  it("FP.ADD-r5-03.sim createFixtureTransport returns SimulatedFixtureTransport (realtime + fileAt present); the wrappers keep its type and carry both", () => {
    const sim: SimulatedFixtureTransport = createFixtureTransport({ meta: {}, docs: {} });
    expect(typeof sim.realtime).toBe("object");
    expect(typeof sim.fileAt).toBe("function");
    const w: SimulatedFixtureTransport = withSimulatedSidebar(withSubmitRules(sim));
    expect(w.realtime).toBe(sim.realtime);
    expect(w.fileAt).toBe(sim.fileAt);
    expect(w.fileAt("/files/none.pdf")).toBeUndefined();
  });
});

describe("FP doc-only / proof-method rows of the inventory (n/a → checked as what they are)", () => {
  it("FP.CL-r2-10 docs/features/canonical-mapping-0.12.tsv maps the frozen inventory's 137 RP and 210 FV rows to a canonical entry", () => {
    const rows = read("docs/features/canonical-mapping-0.12.tsv").trim().split("\n").slice(1).map((l) => l.split("\t"));
    const ids = rows.map((r) => r[0]);
    expect(ids.filter((i) => /^RP-\d+$/.test(i))).toHaveLength(137);
    expect(ids.filter((i) => /^FV-\d+$/.test(i))).toHaveLength(210);
    for (const r of rows) expect(r.length, r[0]).toBeGreaterThan(2);
  });
  it("FP.CL-r1-15 the README names the canonical path and the docs carry an 'Icon sizes and touch targets' section", () => {
    const readme = read("README.md");
    expect(readme).toMatch(/FrappeRecordPage|RecordPage/);
    const docs = fs.readdirSync(path.join(ROOT, "docs"), { recursive: true }).map(String).filter((f) => f.endsWith(".md"));
    const withIcons = docs.filter((f) => /Icon sizes and touch targets/.test(fs.readFileSync(path.join(ROOT, "docs", f), "utf8")));
    expect(withIcons.length + (/Icon sizes and touch targets/.test(readme) ? 1 : 0)).toBeGreaterThan(0);
  });
  it("FP.CL-r2-09 e2e/record-experience/canonical-bindings.mjs probes touch targets with a 7 × 7 elementFromPoint lattice over the 44 × 44 box", () => {
    const src = read("e2e/record-experience/canonical-bindings.mjs");
    expect(src).toContain("elementFromPoint");
    expect(src).toMatch(/\b7\b/);
    expect(src).toMatch(/\b44\b/);
  });
});

describe("FP.CL-r5-36 no export removed (statement → checked against the published 0.11.0 API record)", () => {
  const ENTRIES: Record<string, () => Promise<Record<string, unknown>>> = {
    ".": () => import("../src"), "./frappe": () => import("../src/frappe"), "./frappe/testing": () => import("../src/frappe/testing"),
    "./toast": () => import("../src/toast"), "./chart": () => import("../src/chart"), "./form": () => import("../src/form"),
    "./lifecycle-diagram": () => import("../src/lifecycle-diagram"), "./sayr": () => import("../src/sayr"),
    "./fields/code": () => import("../src/fields/code"), "./fields/map": () => import("../src/fields/map"),
  };
  it("FP.CL-r5-36 every runtime export (kind value) of every 0.11.0 entry (api/0.11.0.json) is still exported by that entry", async () => {
    const api = JSON.parse(read("api/0.11.0.json")) as Record<string, Record<string, { kind: string }>>;
    expect(Object.keys(api).sort()).toEqual(Object.keys(ENTRIES).sort());
    const missing: string[] = [];
    for (const [entry, names] of Object.entries(api)) {
      const mod = await ENTRIES[entry]();
      for (const [name, info] of Object.entries(names)) if (info.kind === "value" && !(name in mod)) missing.push(`${entry}:${name}`);
    }
    expect(missing).toEqual([]);
  }, 60_000);
});
