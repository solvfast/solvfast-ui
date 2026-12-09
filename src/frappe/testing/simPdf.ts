/**
 * record.5 (§7.4): a small, spec-valid PDF built in JS for the SIMULATED print server (`download_multi_pdf`,
 * `download_multi_pdf_async`). PDF 1.4 (ISO 32000-1 §7.5): header, Page objects + content streams, the base-14
 * Helvetica font (WinAnsi), a byte-exact cross-reference table and trailer, an Info dictionary that names the simulator.
 * Every page carries a "SIMULATED PDF" banner — the file is never evidence of a site's rendering.
 *
 * LIMITATION (no embedded font): a base-14 font draws Latin-1 only. Arabic runs are written as
 * "[Arabic text: preview only]", other non-Latin runs as "[non-Latin text: preview only]" — the simulated print preview
 * (HTML) shows them; on a real site the server renders the print format with its own fonts.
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

export const ARABIC_MARKER = "[Arabic text: preview only]";
export const NON_LATIN_MARKER = "[non-Latin text: preview only]";
const ARABIC = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

/** Text the base-14 font can draw: Latin-1 kept, Arabic / other non-Latin runs replaced by a marker (spaces and
 *  punctuation between two characters of one run stay inside the run). */
export function latinText(s: string): string {
  let out = "";
  let run: "arabic" | "other" | null = null;
  let gap = "";
  for (const ch of String(s)) {
    const c = ch.codePointAt(0)!;
    const latin = c < 256;
    const kind = latin ? null : ARABIC.test(ch) ? "arabic" : "other";
    if (kind) {
      if (run !== kind) { if (run) out += gap; out += kind === "arabic" ? ARABIC_MARKER : NON_LATIN_MARKER; }
      run = kind; gap = "";
      continue;
    }
    if (run && /[\s\-.,:;/()]/.test(ch)) { gap += ch; continue; }
    if (run) { out += gap; run = null; gap = ""; }
    out += ch;
  }
  return out + gap;
}

/** A PDF literal string body (§7.3.4.2): `\`, `(`, `)` escaped, Latin-1 above 126 as octal escapes (WinAnsi), tabs as
 *  spaces, other control characters dropped; non-Latin text through `latinText`. */
export function pdfText(s: string): string {
  let out = "";
  for (const ch of latinText(s)) {
    const c = ch.codePointAt(0)!;
    if (ch === "\\" || ch === "(" || ch === ")") out += `\\${ch}`;
    else if (c >= 32 && c < 127) out += ch;
    else if (c === 9) out += " ";
    else if (c >= 160 && c < 256) out += `\\${c.toString(8).padStart(3, "0")}`;
  }
  return out;
}

/** Wrap a line to at most `max` characters (at spaces when possible), continuation lines indented. */
function wrap(line: string, max: number): string[] {
  const text = latinText(line);
  if (text.length <= max) return [text];
  const out: string[] = [];
  let rest = text;
  let first = true;
  while (rest.length > (first ? max : max - 4)) {
    const lim = first ? max : max - 4;
    let cut = rest.lastIndexOf(" ", lim);
    if (cut < lim / 2) cut = lim;
    out.push((first ? "" : "    ") + rest.slice(0, cut).trimEnd());
    rest = rest.slice(cut).trimStart();
    first = false;
  }
  if (rest) out.push((first ? "" : "    ") + rest);
  return out;
}

const fmt = (n: number) => (Math.round(n * 100) / 100).toString();

export function buildSimulatedPdf(o: SimPdfOptions): Uint8Array {
  const W = o.width && o.width > 0 ? o.width : 595.28;
  const H = o.height && o.height > 0 ? o.height : 841.89;
  const docs = o.pages.length ? o.pages : [{ heading: "SIMULATED: no document could be printed", lines: [] }];
  // lines wrapped to the page width (Helvetica 10 pt ≈ 5 pt a character) and split over continuation pages
  const margin = 40;
  const maxChars = Math.max(20, Math.floor((W - 2 * margin) / 5.2));
  const perPage = Math.max(1, Math.floor((H - 2 * margin - 90) / 15));
  const pages: SimPdfPage[] = [];
  for (const d of docs) {
    const lines = d.lines.flatMap((l) => wrap(l, maxChars));
    if (!lines.length) { pages.push({ heading: d.heading, lines: [] }); continue; }
    for (let i = 0; i < lines.length; i += perPage) pages.push({ heading: i ? `${d.heading} (continued)` : d.heading, lines: lines.slice(i, i + perPage) });
  }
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
    const headMax = Math.max(10, Math.floor((W - 2 * m) / 8.6));
    const head = latinText(p.heading);
    ops.push("BT /F2 16 Tf", `${fmt(m)} ${fmt(H - m - 62)} Td`, `(${pdfText(head.length > headMax ? `${head.slice(0, headMax - 3)}...` : head)}) Tj ET`);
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
