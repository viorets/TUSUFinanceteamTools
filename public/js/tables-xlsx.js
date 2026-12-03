// Tables to Excel: one sheet per table, written with SheetJS. A cell whose text is a figure (numbers.js parseNumber)
// becomes a number with a format that shows it as it was written: commas, decimals, (brackets) for minus, % and "-"
// (a "-" only in a column of figures).
import { parseNumber, normDigits, decimalsOf } from './numbers.js';

const zeros = (n) => (n ? `.${'0'.repeat(n)}` : '');
function cellOf(raw) {
  const t = String(raw ?? '').replace(/\r/g, '').trim();
  const v = parseNumber(t);
  if (v == null || /\n/.test(t)) return t ? { t: 's', v: t } : null;
  const s = normDigits(t).replace(/\s+/g, '');
  const dec = decimalsOf(s);
  if (s.endsWith('%') || s.endsWith('%)')) return { t: 'n', v, z: `0${zeros(dec)}%` };
  if (/^[-–—−]$/.test(s)) return { t: 'n', v: 0, z: '#,##0;(#,##0);"-"' };
  const base = `${s.includes(',') ? '#,##0' : '0'}${zeros(dec)}`;
  const paren = s.startsWith('(');
  if (!s.includes(',') && !dec && !paren) return { t: 'n', v }; // a plain whole number: a year, a note number, a count
  return { t: 'n', v, z: paren ? `${base};(${base});"-"` : `${base};-${base};"-"` };
}

/** A sheet name Excel accepts: at most 31 characters, none of []:*?/\, and not used yet. */
export function sheetName(name, used) {
  const base = String(name).replace(/[[\]:*?/\\]/g, ' ').trim().slice(0, 31) || 'Sheet';
  let n = base; let k = 2;
  while (used.has(n.toLowerCase())) { const tail = ` (${k++})`; n = base.slice(0, 31 - tail.length) + tail; }
  used.add(n.toLowerCase()); return n;
}

/** tables: [{ name, rows: string[][] }] → the .xlsx file's bytes (ArrayBuffer). XLSX: the SheetJS global. */
export function tablesToXlsx(XLSX, tables) {
  const wb = XLSX.utils.book_new(); const used = new Set();
  for (const { name, rows } of tables) {
    const ws = {}; let maxC = 0;
    const width = [];
    // A lone "-" is a zero only in a column of figures: most of the column's other filled cells are figures. In a
    // text column ("no change" in a list of amendments) it stays text, so sums and filters do not count it as 0.
    const dash = (raw) => /^[-–—−]$/.test(String(raw ?? '').trim());
    const figCols = new Set();
    for (let c = 0; c < Math.max(0, ...rows.map((row) => row.length)); c++) {
      const others = rows.map((row) => row[c]).filter((x) => String(x ?? '').trim() && !dash(x));
      if (others.filter((x) => cellOf(x)?.t === 'n').length * 2 > others.length) figCols.add(c);
    }
    rows.forEach((row, r) => row.forEach((raw, c) => {
      const cell = dash(raw) && !figCols.has(c) ? { t: 's', v: String(raw).trim() } : cellOf(raw); if (!cell) return;
      ws[XLSX.utils.encode_cell({ r, c })] = cell; maxC = Math.max(maxC, c);
      const len = Math.max(...String(raw).split('\n').map((l) => l.length));
      width[c] = Math.min(60, Math.max(width[c] || 6, len + 2));
    }));
    ws['!ref'] = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: { r: Math.max(0, rows.length - 1), c: maxC } });
    ws['!cols'] = Array.from({ length: maxC + 1 }, (_, c) => ({ wch: width[c] || 8 }));
    XLSX.utils.book_append_sheet(wb, ws, sheetName(name, used));
  }
  return XLSX.write(wb, { bookType: 'xlsx', type: 'array', cellStyles: true });
}
