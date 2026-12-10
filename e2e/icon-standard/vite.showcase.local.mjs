// Showcase build with a worktree-local cache dir (node_modules is shared between worktrees: never write into it).
//   npx vite build --config e2e/icon-standard/vite.showcase.local.mjs   → showcase/dist
import path from "node:path";
import { fileURLToPath } from "node:url";
import base from "../../showcase/vite.config.ts";
const here = path.dirname(fileURLToPath(import.meta.url));
export default { ...base, cacheDir: path.resolve(here, "../../.cache/vite-showcase") };
