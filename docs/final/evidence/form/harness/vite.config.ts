import path from "node:path";
import { defineConfig } from "vite";
import react from "/home/frappe/sfui-dev/rc6-form/node_modules/@vitejs/plugin-react";
import tailwindcss from "/home/frappe/sfui-dev/rc6-form/node_modules/tailwindcss";
import autoprefixer from "/home/frappe/sfui-dev/rc6-form/node_modules/autoprefixer";
const W = "/home/frappe/sfui-dev/rc6-form";
export default defineConfig({
  root: __dirname, base: "./", plugins: [react()],
  resolve: { alias: [
    { find: /^@ui\/frappe$/, replacement: W + "/src/frappe/index.ts" },
    { find: /^@ui\/sayr$/, replacement: W + "/src/sayr/index.ts" },
    { find: /^@ui$/, replacement: W + "/src/index.ts" },
    { find: /^react$/, replacement: W + "/node_modules/react" },
    { find: /^react-dom$/, replacement: W + "/node_modules/react-dom" },
    { find: /^react-dom\/client$/, replacement: W + "/node_modules/react-dom/client" },
    { find: /^@tanstack\/react-query$/, replacement: W + "/node_modules/@tanstack/react-query" },
  ] },
  css: { postcss: { plugins: [tailwindcss({ config: __dirname + "/tailwind.config.ts" }), autoprefixer()] } },
  server: { host: "127.0.0.1", port: 5233, strictPort: true, fs: { allow: ["/home/frappe/sfui-dev", __dirname] } },
  build: { outDir: __dirname + "/dist" },
});
