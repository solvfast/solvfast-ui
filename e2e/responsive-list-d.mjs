// Scenario D (R3) — list loading on a phone: 390×844, CPU 4× slower, network throttled via CDP. Records every /api/method
// request (start/end relative to navigation, method, doctype, duplicate args), time to usable rows, React commits,
// whether table AND cards are mounted, and refetches on breakpoint changes.
//   node e2e/responsive-list-d.mjs <url> <label> [runs]       env NET=fast3g|slow4g|none  CPU=4  WARM=1 (repeat visit)
// <url>: a page that mounts FrappeListView over REAL HTTP and sets window.__perf (the harness kept with the evidence:
// sayr-ui-parity-impl-2026-11-29/evidence/r3/responsive/perf/harness — `SRC_ROOT=<tree> PROFILING=1 vite build && vite preview`).
import { chromium } from "playwright-core";
import fs from "node:fs";
const [url, label = "run", runsArg = "3"] = process.argv.slice(2);
const OUT = process.env.OUT ?? ".";
const CHROME = process.env.CHROME ?? "/home/frappe/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome";
const NETS = {
  // DevTools presets (throughput already × 0.9 as DevTools applies): Fast 3G / Slow 4G share throughput, differ in RTT
  fast3g: { offline: false, latency: 562.5, downloadThroughput: (1.6 * 1024 * 1024 / 8) * 0.9, uploadThroughput: (750 * 1024 / 8) * 0.9 },
  slow4g: { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024 / 8) * 0.9, uploadThroughput: (750 * 1024 / 8) * 0.9 },
  none: null,
};
const netName = process.env.NET ?? "fast3g";
const cpu = Number(process.env.CPU ?? 4);
const browser = await chromium.launch({ executablePath: CHROME, headless: true });
const runs = [];
for (let i = 0; i < Number(runsArg); i++) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  if (process.env.WARM) { // a repeat visit: the first load fills localStorage (meta cache), the measured one is a reload
    await page.goto(url, { waitUntil: "load" });
    await page.waitForFunction(() => (window).__perf?.marks?.rows, null, { timeout: 30000, polling: 100 }).catch(() => null);
    await page.goto("about:blank");
  }
  await cdp.send("Network.enable");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  if (NETS[netName]) await cdp.send("Network.emulateNetworkConditions", NETS[netName]);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: cpu });
  const reqs = new Map(); let t0 = 0;
  cdp.on("Network.requestWillBeSent", (e) => { if (!t0 && e.type === "Document") t0 = e.timestamp; reqs.set(e.requestId, { url: e.request.url, post: e.request.postData ?? "", start: e.timestamp, type: e.type }); });
  cdp.on("Network.loadingFinished", (e) => { const r = reqs.get(e.requestId); if (r) { r.end = e.timestamp; r.bytes = e.encodedDataLength; } });
  cdp.on("Network.loadingFailed", (e) => { const r = reqs.get(e.requestId); if (r) { r.end = e.timestamp; r.failed = e.errorText; } });
  await page.goto(url, { waitUntil: "commit" });
  await page.waitForFunction(() => (window).__perf?.marks?.rows, null, { timeout: 90000, polling: 100 }).catch(() => null);
  await page.waitForTimeout(Number(process.env.TAIL_MS ?? 9000)); // keep recording past LIST_RETRY_MS / LIST_SLOW_MS
  const perf = await page.evaluate(() => {
    const p = (window).__perf; const nav = performance.getEntriesByType("navigation")[0];
    return { rowsAt: p.marks.rows ?? null, skeletonAt: p.marks.skeleton ?? null, commits: p.commits, renders: p.renders, dcl: nav?.domContentLoadedEventEnd ?? null,
      tables: document.querySelectorAll("table[data-list-rows], [data-list-rows] table, table").length, cards: document.querySelectorAll("[data-layout=cards]").length,
      hiddenLists: [...document.querySelectorAll("[data-list-rows]")].filter((e) => e.getClientRects().length === 0).length, slowShown: !!document.querySelector("[data-list-slow]") };
  });
  const api = [...reqs.values()].filter((r) => r.url.includes("/api/method/")).sort((a, b) => a.start - b.start).map((r) => {
    let doctype = ""; try { doctype = JSON.parse(r.post).doctype ?? ""; } catch { /* */ }
    return { method: decodeURIComponent(r.url.split("/api/method/")[1]), doctype, start: Math.round((r.start - t0) * 1000), end: r.end ? Math.round((r.end - t0) * 1000) : null, failed: r.failed, key: r.url + "|" + r.post };
  });
  const seen = new Map(); for (const a of api) seen.set(a.key, (seen.get(a.key) ?? 0) + 1);
  const dupes = [...seen.entries()].filter(([, n]) => n > 1).map(([k, n]) => `${k.split("/api/method/")[1].split("|")[0]} ×${n}`);
  const assets = [...reqs.values()].filter((r) => /\.(js|css)$/.test(r.url.split("?")[0]));
  const assetsDone = Math.round((Math.max(...assets.map((a) => a.end ?? a.start)) - t0) * 1000);
  // breakpoint changes: phone → tablet → phone; 1366 → 1367 (Desk's column limit bound)
  const before = api.length; const countApi = () => [...reqs.values()].filter((r) => r.url.includes("/api/method/")).length;
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: 1 });
  if (NETS[netName]) await cdp.send("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
  const resize = [];
  for (const w of [800, 390, 1366, 1367, 390]) { await page.setViewportSize({ width: w, height: 844 }); await page.waitForTimeout(1500); resize.push(`${w}:${countApi() - before}`); }
  runs.push({ i, net: netName, cpu, rowsAt: perf.rowsAt && Math.round(perf.rowsAt), skeletonAt: perf.skeletonAt && Math.round(perf.skeletonAt), dcl: Math.round(perf.dcl), assetsDone,
    apiCount: api.length, firstApi: api[0]?.start, lastApiBeforeRows: Math.max(...api.filter((a) => a.end && a.end <= (perf.rowsAt ?? 1e9) + 50).map((a) => a.end)),
    dupes, commits: perf.commits, renders: perf.renders, tables: perf.tables, cards: perf.cards, hiddenLists: perf.hiddenLists, slowShown: perf.slowShown, resizeRefetch: resize,
    api: api.map(({ key, ...a }) => a) });
  console.log(JSON.stringify({ label, i, net: netName, rowsAt: runs.at(-1).rowsAt, dcl: runs.at(-1).dcl, assetsDone, apiCount: api.length, dupes, commits: perf.commits, resize }));
  for (const a of api) console.log(`   ${String(a.start).padStart(6)}–${String(a.end).padStart(6)} ms  ${a.method} ${a.doctype}${a.failed ? " FAILED " + a.failed : ""}`);
  if (i === 0) await page.screenshot({ path: `${OUT}/${label}-${netName}.png` });
  await ctx.close();
}
await browser.close();
fs.writeFileSync(`${OUT}/${label}-${netName}.json`, JSON.stringify(runs, null, 1));
