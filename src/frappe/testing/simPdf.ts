/**
 * record.5 (§7.4): a small, spec-valid PDF built in JS for the SIMULATED print server (`download_multi_pdf`,
 * `download_multi_pdf_async`). PDF 1.4 (ISO 32000-1 §7.5): header, one Page object + content stream per page, the base-14
 * Helvetica font (WinAnsi), a byte-exact cross-reference table and trailer, an Info dictionary that names the simulator.
 * Text is drawn in 7-bit ASCII (a base-14 font has no Arabic glyphs): any other character is written as "?". Every page
 * carries a "SIMULATED" banner — the file is never evidence of a site's rendering.
 */

export interface SimPdfPage {
  heading: string;
  lines: string[];
}
export interface SimPdfOptions {
  title: string;
  pages: SimPdfPage[];
  /** Page size in PostScript points (1/72 in). Default A4 (595 × 842). */
  width?: number;
  height?: number;
}

const MM = 72 / 25.4;
export const mmToPt = (mm: number) => Math.round(mm * MM * 100) / 100;

/** 7-bit printable ASCII with PDF literal-string escapes (§7.3.4.2: `\`, `(`, `)`). */
export function pdfText(s: string): string {
  let out = "";
  for (const ch of String(s)) {
    const c = ch.codePointAt(0)!;
    const a = c >= 32 && c < 127 ? ch : c === 9 ? " " : "?";
    out += a === "\\" || a === "(" || a === ")" ? `\\${a}` : a;
  }
  return out;
}

const fmt = (n: number) => (Math.round(n * 100) / 100).toString();

export function buildSimulatedPdf(o: SimPdfOptions): Uint8Array {
  const W = o.width && o.width > 0 ? o.width : 595.28;
  const H = o.height && o.height > 0 ? o.height : 841.89;
  const pages = o.pages.length ? o.pages : [{ heading: "SIMULATED: no document could be printed", lines: [] }];
  // object numbers: 1 catalog, 2 pages, 3 font, 4 bold font, 5 info, then (page, content) pairs
  const objs: string[] = [];
  const kids = pages.map((_, i) => `${6 + i * 2} 0 R`).join(" ");
  objs[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objs[2] = `<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>`;
  objs[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";
  objs[4] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>";
  objs[5] = `<< /Title (${pdfText(o.title)}) /Producer (${pdfText("@solvfast/ui/frappe/testing - SIMULATED print server")}) /Subject (SIMULATED output - not rendered by a Frappe site) >>`;
  pages.forEach((p, i) => {
    const m = 40;
    const ops: string[] = [];
    // banner
    ops.push("q 1 0.96 0.84 rg", `${fmt(m)} ${fmt(H - m - 30)} ${fmt(W - 2 * m)} 26 re f Q`);
    ops.push("BT /F2 10 Tf", `${fmt(m + 8)} ${fmt(H - m - 21)} Td`, `(${pdfText(`SIMULATED PDF - in-browser Frappe simulator. Page ${i + 1} of ${pages.length}.`)}) Tj ET`);
    ops.push("BT /F2 16 Tf", `${fmt(m)} ${fmt(H - m - 62)} Td`, `(${pdfText(p.heading)}) Tj ET`);
    let y = H - m - 90;
    for (const line of p.lines) {
      if (y < m) break;
      ops.push("BT /F1 10 Tf", `${fmt(m)} ${fmt(y)} Td`, `(${pdfText(line)}) Tj ET`);
      y -= 15;
    }
    const stream = ops.join("\n");
    objs[6 + i * 2] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${fmt(W)} ${fmt(H)}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${7 + i * 2} 0 R >>`;
    objs[7 + i * 2] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`;
  });
  // everything is ASCII, so a string's length is its byte length
  let body = "%PDF-1.4\n%\xE2\xE3\xCF\xD3\n";
  const offsets: number[] = [];
  const bytesOf = (s: string) => s.length; // one byte per char (ASCII, plus the latin-1 binary comment)
  let pos = bytesOf(body);
  for (let n = 1; n < objs.length; n++) {
    const chunk = `${n} 0 obj\n${objs[n]}\nendobj\n`;
    offsets[n] = pos;
    body += chunk;
    pos += bytesOf(chunk);
  }
  const xref = [`xref`, `0 ${objs.length}`, "0000000000 65535 f \n" + offsets.slice(1).map((off) => `${String(off).padStart(10, "0")} 00000 n \n`).join("")].join("\n");
  body += `${xref}trailer\n<< /Size ${objs.length} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${pos}\n%%EOF\n`;
  // latin-1 → bytes (the binary comment's four bytes are > 0x7f, one byte each)
  const out = new Uint8Array(body.length);
  for (let k = 0; k < body.length; k++) out[k] = body.charCodeAt(k) & 0xff;
  return out;
}
