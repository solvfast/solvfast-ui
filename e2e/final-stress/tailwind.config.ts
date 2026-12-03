import type { Config } from "tailwindcss";
import sfPreset from "../../tailwind-preset";
export default { presets: [sfPreset], content: [__dirname + "/index.html", __dirname + "/*.tsx", __dirname + "/../../src/**/*.{ts,tsx}"] } satisfies Config;
