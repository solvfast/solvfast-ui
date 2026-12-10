// Probe: elementFromPoint at the 9 points (±21 px) around one control after scrolling it to the centre; also its scroll container.
//   node e2e/icon-standard/probes/corner-probe.mjs <base url> <section id> <width> <css selector> [lang]
import { launch, openTarget } from "../common.mjs";
const [,, base, id, width, sel, lang="en"] = process.argv;
const b = await launch();
const { ctx, page } = await openTarget(b, base, { id }, { width: +width, height: 1024, touch: true, lang, theme: "light" });
console.log(JSON.stringify(await page.evaluate((sel) => { const e = document.querySelector(sel); const C = e.closest(".overflow-x-auto"); if (C) console.log("x"); window.__c = C ? [C.scrollWidth, C.clientWidth, C.offsetHeight, C.clientHeight, JSON.stringify(C.getBoundingClientRect())] : null; e.scrollIntoView({block:"center",inline:"center"}); const r = e.getBoundingClientRect(); const cx=r.left+r.width/2, cy=r.top+r.height/2; const out=[]; for (const dx of [-21,0,21]) for (const dy of [-21,0,21]) { const h=document.elementFromPoint(cx+dx,cy+dy); out.push([dx,dy, h===e||e.contains(h) ? "own" : (h?.tagName+"."+String(h?.className).slice(0,60))]); } out.push(window.__c, JSON.stringify(e.getBoundingClientRect())); return out; }, sel)));
await ctx.close(); await b.close();
