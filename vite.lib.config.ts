// Library build: ESM, one output module per source module (consumers bundle only what they import);
// every npm import stays external. Entry points: core (src/index.ts), src/frappe (5.4), src/toast (0.2.0), src/chart and
// src/form (0.3.0).
import fs from "node:fs";
import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const entries: Record<string, string> = { index: path.resolve(__dirname, "src/index.ts") };
if (fs.existsSync(path.resolve(__dirname, "src/frappe/index.ts"))) entries["frappe/index"] = path.resolve(__dirname, "src/frappe/index.ts");
if (fs.existsSync(path.resolve(__dirname, "src/frappe/testing/index.ts"))) entries["frappe/testing/index"] = path.resolve(__dirname, "src/frappe/testing/index.ts");
if (fs.existsSync(path.resolve(__dirname, "src/toast/index.ts"))) entries["toast/index"] = path.resolve(__dirname, "src/toast/index.ts");
for (const e of ["chart", "form", "sayr", "lifecycle-diagram"]) if (fs.existsSync(path.resolve(__dirname, `src/${e}/index.ts`))) entries[`${e}/index`] = path.resolve(__dirname, `src/${e}/index.ts`);
// 0.11.0-rc.4 optional field entries (CodeMirror 6 / Leaflet as optional peers, kept external like every npm import)
for (const e of ["fields/code", "fields/map"]) if (fs.existsSync(path.resolve(__dirname, `src/${e}/index.ts`))) entries[`${e}/index`] = path.resolve(__dirname, `src/${e}/index.ts`);

export default defineConfig({
  plugins: [react()],
  publicDir: false,
  build: {
    outDir: "dist",
    emptyOutDir: true,
    sourcemap: true,
    minify: false,
    lib: { entry: entries, formats: ["es"] },
    rollupOptions: {
      external: (id) => !id.startsWith(".") && !path.isAbsolute(id) && !id.startsWith("\0"),
      // Phase 27 (owner decision 2): maps keep line mappings and relative `src/` paths but never embed the TypeScript
      // source (`sourcesContent`). `scripts/check-package.mjs` fails the build if any shipped map carries source text.
      output: { preserveModules: true, preserveModulesRoot: "src", entryFileNames: "[name].js", sourcemapExcludeSources: true },
    },
  },
});
