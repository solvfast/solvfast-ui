/**
 * Code 128 barcode as SVG — 0.11.0-rc.3 (A-01 FT-33), dependency-free. Desk draws a Barcode field's value with JsBarcode
 * (format CODE128 by default, form/controls/barcode.js:44-78) and STORES the SVG markup with `data-barcode-value`; this
 * produces the same kind of value so the stored field stays Desk-readable:
 * `<svg … data-barcode-value="<text>" width="100%">` with the bars as `<rect>`s and the text under them.
 *
 * Encoding: code set C for runs of 4+ digits (even length), code set B otherwise (printable ASCII 32–126); the standard
 * mod-103 check symbol and the stop pattern. Characters outside 32–126 are refused (null). Only CODE128 is offered (Desk's
 * `df.options` may name another JsBarcode format; then the host keeps Desk for editing).
 */

// The 107 Code 128 patterns (bar/space widths), index = symbol value; 106 = stop (7 elements).
const PATTERNS = [
  "212222", "222122", "222221", "121223", "121322", "131222", "122213", "122312", "132212", "221213", "221312", "231212", "112232", "122132",
  "122231", "113222", "123122", "123221", "223211", "221132", "221231", "213212", "223112", "312131", "311222", "321122", "321221", "312212",
  "322112", "322211", "212123", "212321", "232121", "111323", "131123", "131321", "112313", "132113", "132311", "211313", "231113", "231311",
  "112133", "112331", "132131", "113123", "113321", "133121", "313121", "211331", "231131", "213113", "213311", "213131", "311123", "311321",
  "331121", "312113", "312311", "332111", "314111", "221411", "431111", "111224", "111422", "121124", "121421", "141122", "141221", "112214",
  "112412", "122114", "122411", "142112", "142211", "241211", "221114", "413111", "241112", "134111", "111242", "121142", "121241", "114212",
  "124112", "124211", "411212", "421112", "421211", "212141", "214121", "412121", "111143", "111341", "131141", "114113", "114311", "411113",
  "411311", "113141", "114131", "311141", "411131", "211412", "211214", "211232", "2331112",
];
const START_B = 104, START_C = 105, CODE_B = 100, CODE_C = 99, STOP = 106;

/** The symbol values (start … check, without stop) for `text`, or null when a character cannot be encoded. */
export function code128Symbols(text: string): number[] | null {
  if (!text || [...text].some((ch) => ch.charCodeAt(0) < 32 || ch.charCodeAt(0) > 126)) return null;
  const out: number[] = [];
  let set: "B" | "C" | null = null;
  let i = 0;
  const digitsAt = (k: number) => { let n = 0; while (k + n < text.length && text[k + n]! >= "0" && text[k + n]! <= "9") n++; return n; };
  while (i < text.length) {
    const run = digitsAt(i);
    const useC = run >= 4 || (run >= 2 && run === text.length - i && set === "C");
    if (useC) {
      const pairs = Math.floor(run / 2) * 2;
      if (set !== "C") { out.push(set === null ? START_C : CODE_C); set = "C"; }
      for (let k = 0; k < pairs; k += 2) out.push(Number(text.slice(i + k, i + k + 2)));
      i += pairs;
      continue;
    }
    if (set !== "B") { out.push(set === null ? START_B : CODE_B); set = "B"; }
    out.push(text.charCodeAt(i) - 32);
    i++;
  }
  const check = out.reduce((sum, v, k) => sum + v * (k === 0 ? 1 : k), 0) % 103;
  return [...out, check];
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The SVG Desk would store for `text` (CODE128, module width 2, height 100, text below), or null when not encodable. */
export function code128Svg(text: string, o: { height?: number; module?: number; displayValue?: boolean } = {}): string | null {
  const symbols = code128Symbols(text);
  if (!symbols) return null;
  const module = o.module ?? 2;
  const height = o.height ?? 100;
  const quiet = 10 * module;
  const widths = [...symbols, STOP].flatMap((v) => [...PATTERNS[v]!].map(Number));
  let x = quiet;
  const rects: string[] = [];
  widths.forEach((w, k) => {
    if (k % 2 === 0) rects.push(`<rect x="${x}" y="10" width="${w * module}" height="${height}"/>`);
    x += w * module;
  });
  const width = x + quiet;
  const textH = o.displayValue === false ? 0 : 24;
  const label = o.displayValue === false ? "" : `<text x="${width / 2}" y="${height + 30}" text-anchor="middle" font-family="monospace" font-size="20">${esc(text)}</text>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" viewBox="0 0 ${width} ${height + 20 + textH}" data-barcode-value="${esc(text)}">`
    + `<rect x="0" y="0" width="${width}" height="${height + 20 + textH}" fill="#ffffff"/><g fill="#000000">${rects.join("")}</g>${label}</svg>`;
}
