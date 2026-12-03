// 0.11.0 final acceptance (CORE): a stress page for CORE-owned components with long EN/AR text, long URLs / emails,
// large numbers, empty / error / loading states and the SchedulingCalendar (no Showcase demo). Built and checked by
// e2e/final-stress.mjs; not part of the package or the Showcase.
import path from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "tailwindcss";
import autoprefixer from "autoprefixer";

export default defineConfig({
  root: __dirname,
  base: "./",
  plugins: [react()],
  resolve: { alias: [
    { find: /^@ui\/toast$/, replacement: path.resolve(__dirname, "../../src/toast/index.ts") },
    { find: /^@ui\/chart$/, replacement: path.resolve(__dirname, "../../src/chart/index.ts") },
    { find: /^@ui$/, replacement: path.resolve(__dirname, "../../src/index.ts") },
  ] },
  css: { postcss: { plugins: [tailwindcss({ config: path.resolve(__dirname, "tailwind.config.ts") }), autoprefixer()] } },
  build: { outDir: process.env.STRESS_OUT || path.resolve(__dirname, "../../node_modules/.final-stress"), emptyOutDir: true, chunkSizeWarningLimit: 4000 },
});
