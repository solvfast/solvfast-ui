// vitest with a worktree-local cache dir (node_modules is shared between worktrees: never write into it).
//   npx vitest run --config e2e/icon-standard/vitest.local.mts --pool=forks --poolOptions.forks.maxForks=4
import path from "node:path";
import { fileURLToPath } from "node:url";
import { mergeConfig } from "vitest/config";
import base from "../../vitest.config";
const here = path.dirname(fileURLToPath(import.meta.url));
export default mergeConfig(base, { root: path.resolve(here, "../.."), cacheDir: path.resolve(here, "../../.cache/vitest") });
