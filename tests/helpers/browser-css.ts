/**
 * 0.12.0-record.5 (visual): computed-style tests in a real Chromium. The package CSS is built exactly as a consumer builds
 * it (path A: Tailwind's three layers + styles/theme.css + base.css through the package preset, then styles/glass.css as
 * a separate sheet), over the static markup of the real components. Media queries, :has(), backdrop-filter and hit
 * testing are evaluated by the browser, which jsdom cannot do. Skipped (not failed) when the pinned Chromium is absent.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const root = path.resolve(__dirname, "../..");
export const CHROME = path.join(os.homedir(), ".cache/ms-playwright/chromium-1255/chrome-linux64/chrome");
export const hasChrome = fs.existsSync(CHROME);

/** Tailwind (with the package preset) over `html`, then glass.css, as one stylesheet text. */
export async function buildPackageCss(html: string): Promise<string> {
  const postcss = (await import("postcss")).default;
  const tailwind = (await import("tailwindcss")).default;
  const preset = (await import(path.join(root, "tailwind-preset.ts"))).default;
  const read = (f: string) => fs.readFileSync(path.join(root, f), "utf8");
  const src = `@tailwind base;\n@tailwind components;\n@tailwind utilities;\n${read("styles/theme.css")}\n${read("styles/base.css")}`;
  const out = await postcss([tailwind({ presets: [preset], content: [{ raw: html, extension: "html" }] })]).process(src, { from: path.join(root, "styles/theme.css") });
  return `${out.css}\n${read("styles/glass.css")}`;
}

export interface Viewport { width: number; height?: number; touch: boolean }

/** Opens `html` with `css` in Chromium at each viewport and returns `probe`'s result per viewport. */
export async function inChromium<T>(html: string, css: string, viewports: Viewport[], probe: () => T): Promise<T[]> {
  const { chromium } = await import("playwright-core");
  const browser = await chromium.launch({ executablePath: CHROME });
  try {
    const out: T[] = [];
    for (const vp of viewports) {
      const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height ?? 800 }, hasTouch: vp.touch, isMobile: vp.touch && vp.width < 600 });
      const page = await ctx.newPage();
      await page.setContent(`<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>${css}</style></head><body>${html}</body></html>`);
      out.push((await page.evaluate(probe)) as T);
      await ctx.close();
    }
    return out;
  } finally {
    await browser.close();
  }
}
