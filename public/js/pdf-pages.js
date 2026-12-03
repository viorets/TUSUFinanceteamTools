// Organise PDFs (js/pdf-merge.js): how the pages are split into files, page numbers written into the PDF as real
// text (searchable, copyable; Thai shaped by js/pdf-realtext.js textWriter), and scanned pages re-drawn as smaller
// JPEG pictures. Nothing here touches the screen.
import { textWriter } from './pdf-realtext.js';

// "1-3, 5, 8-" -> page indexes (0-based) of a file with n pages; empty means every page; null when it cannot be read.
export function parseRange(text, n) {
  const t = String(text || '').trim(); if (!t) return [...Array(n).keys()];
  const out = [];
  for (const part of t.split(/[,\s]+/).filter(Boolean)) {
    const m = /^(\d+)?\s*(?:[-–](\s*\d+)?)?$/.exec(part); if (!m || (!m[1] && !part.includes('-'))) return null;
    const a = m[1] ? +m[1] : 1; const b = part.includes('-') ? (m[2] ? +m[2] : n) : a;
    if (a < 1 || b < a || a > n) return null;
    for (let i = a; i <= Math.min(b, n); i++) out.push(i - 1);
  }
  return out;
}

// The files to save from n pages: { groups: [[index…]…] } or { error }.
//   one: every page in one file; ranges: "1-3, 4-10, 11-" (each part separated by a comma is one file);
//   every: k pages in each file (the last file may have fewer).
export function splitPlan(mode, n, { ranges = '', every = 1 } = {}) {
  if (!n) return { error: 'There are no pages.' };
  if (mode === 'every') {
    const k = Math.floor(+every); if (!(k >= 1)) return { error: 'Write how many pages go in each file (1 or more).' };
    const groups = []; for (let i = 0; i < n; i += k) groups.push([...Array(Math.min(k, n - i)).keys()].map((j) => i + j));
    return { groups };
  }
  if (mode === 'ranges') {
    const parts = String(ranges).split(/[,;]/).map((s) => s.trim()).filter(Boolean);
    if (!parts.length) return { error: `Write the page ranges, one file each, like 1-3, 4-${n}.` };
    const groups = [];
    for (const p of parts) {
      const g = parseRange(p.replace(/\s+/g, ''), n);
      if (!g || !g.length) return { error: `"${p}" is not a page range of these ${n} pages. Write them like 1-3, 4-${n}.` };
      groups.push(g);
    }
    return { groups };
  }
  return { groups: [[...Array(n).keys()]] };
}

// "1-3", "5", or "2, 5-7" for a list of 0-based indexes (shown 1-based).
export function pagesLabel(idx) {
  const runs = [];
  idx.forEach((i) => { const r = runs.at(-1); if (r && i === r[1] + 1) r[1] = i; else runs.push([i, i]); });
  return runs.map(([a, b]) => (a === b ? `${a + 1}` : `${a + 1}-${b + 1}`)).join(', ');
}

// ---------- page numbers ----------
const TH = '๐๑๒๓๔๕๖๗๘๙';
const thai = (n) => String(n).replace(/[0-9]/g, (d) => TH[+d]);
export const NUM_FORMATS = [
  ['n', '1, 2, 3'], ['th', '๑, ๒, ๓'], ['thof', 'หน้า 1 จาก 9'], ['thofth', 'หน้า ๑ จาก ๙'], ['of', 'Page 1 of 9'], ['dash', '- 1 -'],
];
export const NUM_PLACES = [
  ['bc', 'Bottom, centre'], ['br', 'Bottom, right'], ['bl', 'Bottom, left'], ['tc', 'Top, centre'], ['tr', 'Top, right'], ['tl', 'Top, left'],
];
export const NUM_FONTS = ['TH Sarabun New', 'Sarabun', 'LINE Seed Sans TH', 'Times New Roman', 'Arial'];
export function numberLabel(format, n, total) {
  switch (format) {
    case 'th': return thai(n);
    case 'thof': return `หน้า ${n} จาก ${total}`;
    case 'thofth': return `หน้า ${thai(n)} จาก ${thai(total)}`;
    case 'of': return `Page ${n} of ${total}`;
    case 'dash': return `- ${n} -`;
    default: return String(n);
  }
}

// Visible page (what a viewer shows, after /Rotate; origin bottom-left) -> the page's own space, as a PDF matrix.
// The crop box is the visible area.
export function visibleMatrix(rot, { x, y, width: W, height: H }) {
  switch (((rot % 360) + 360) % 360) {
    case 90: return [0, 1, -1, 0, x + W, y];
    case 180: return [-1, 0, 0, -1, x + W, y + H];
    case 270: return [0, -1, 1, 0, x, y + H];
    default: return [1, 0, 0, 1, x, y];
  }
}

// Writes the numbers on the pages of out (a pdf-lib document). opts: { format, place, start, skip: Set of page
// indexes that get no number, font, size }. The numbered pages count from start; "of N" counts them too.
export async function addPageNumbers(out, PDFLib, { format = 'n', place = 'bc', start = 1, skip = new Set(), font = NUM_FONTS[0], size = 14 } = {}) {
  const { pushGraphicsState, popGraphicsState, concatTransformationMatrix } = PDFLib;
  await document.fonts.load(`${size}px "${font}"`).catch(() => {}); // the writer lines text up with the browser's measure
  const writer = await textWriter(out, PDFLib);
  const pages = out.getPages(); const numbered = pages.map((_, i) => i).filter((i) => !skip.has(i));
  const total = start + numbered.length - 1; const margin = 28; const lh = 1.2;
  for (const [k, i] of numbered.entries()) {
    const pg = pages[i]; const box = pg.getCropBox(); const rot = pg.getRotation().angle;
    const [W, H] = rot % 180 ? [box.height, box.width] : [box.width, box.height];
    const y = place[0] === 't' ? margin * 0.75 : H - margin * 0.75 - size * lh;
    const align = { c: 'center', r: 'right', l: undefined }[place[1]];
    const m = { x: margin, y, size, color: '#000000', runs: [{ t: numberLabel(format, start + k, total) }], align, wrap: align ? W - 2 * margin : 0 };
    pg.pushOperators(pushGraphicsState(), concatTransformationMatrix(...visibleMatrix(rot, box)));
    await writer.draw(pg, m, (xx, yy) => ({ x: xx, y: H - yy }), { lineHeight: lh, fontFamily: () => font });
    pg.pushOperators(popGraphicsState());
  }
  return [...writer.notes];
}

// ---------- smaller scans ----------
export const SHRINK = { good: { dpi: 150, q: 0.75, label: 'Good (150 dpi)' }, small: { dpi: 120, q: 0.6, label: 'Smaller (120 dpi)' }, smallest: { dpi: 96, q: 0.5, label: 'Smallest (96 dpi)' } };

// A page with no text but a picture: a scan (a blank page is left as it is). page: pdf.js.
export async function isScan(page, OPS) {
  const tc = await page.getTextContent(); if (tc.items.some((it) => it.str && it.str.trim())) return false;
  const ops = await page.getOperatorList(); const img = new Set([OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageMaskXObject, OPS.paintJpegXObject].filter((x) => x != null));
  return ops.fnArray.some((f) => img.has(f));
}

// Draws a pdf.js page as one JPEG on a new page of out, the same size, and returns the new page (no /Rotate yet:
// the caller sets it). The text of the page is not kept.
export async function redrawPage(out, page, o = {}) { return placeJpeg(out, await pageJpeg(page, o)); }
// The page drawn as JPEG bytes: { bytes, W, H } (W, H: the page size in points), so the caller can weigh it first.
export async function pageJpeg(page, { dpi = 150, q = 0.75 } = {}) {
  const [x1, y1, x2, y2] = page.view; const W = x2 - x1; const H = y2 - y1;
  const k = Math.min(dpi / 72, Math.sqrt(16e6 / (W * H))); // under iPad Safari's canvas limit
  const vp = page.getViewport({ scale: k, rotation: 0 });
  const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
  const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', q)); c.width = c.height = 0;
  return { bytes: new Uint8Array(await blob.arrayBuffer()), W, H };
}
export async function placeJpeg(out, { bytes, W, H }) {
  const img = await out.embedJpg(bytes);
  const pg = out.addPage([W, H]); pg.drawImage(img, { x: 0, y: 0, width: W, height: H });
  return pg;
}
