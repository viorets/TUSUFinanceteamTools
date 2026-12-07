// Receipt pack: suggestions for a receipt's total and date from its text lines (OCR or the PDF's own text).
// Pure functions, no DOM. A suggestion always carries the line it came from, so the reviewer can see why; when the
// lines give more than one answer, nothing is suggested (the reviewer types the value).
import { normDigits, figuresIn } from './numbers.js';

// Words before the amount paid, strongest first. A line with one of these is a total candidate.
const TOTAL_WORDS = [
  [3, /ยอดรวมสุทธิ|รวมทั้งสิ้น|ยอดสุทธิ|ยอดชำระ|จำนวนเงินที่ชำระ|grand\s*total|net\s*total|total\s*due|amount\s*due|total\s*amount|net\s*amount/i],
  [2, /ยอดรวม|รวมเงิน|จำนวนเงินรวม|\btotal\b|ชำระ/i],
  [1, /รวม/],
];
// Lines that hold other amounts: subtotal, tax, discount, cash handed over, change.
const NOT_TOTAL = /sub-?\s*total|ก่อนภาษี|ก่อน\s*vat|ภาษี|\bvat\b|\btax\b|ส่วนลด|discount|เงินทอน|\bchange\b|เงินสด|\bcash\b|รับเงิน|received|tendered|จำนวน\s*\d+\s*รายการ|\bitems?\b|\bqty\b/i;

/**
 * lines: [{ text, page? }] in reading order. → { value, text (the figure as written), line, page } or
 * { value: null, why } when there is no total line or the total lines disagree.
 */
export function suggestTotal(lines) {
  const found = [];
  lines.forEach((l, i) => {
    const t = normDigits(l.text);
    if (NOT_TOTAL.test(t)) return;
    const rank = TOTAL_WORDS.find(([, re]) => re.test(t))?.[0]; if (!rank) return;
    // the last figure on the line with decimals (amounts are written 1,250.00), else the last figure
    const figs = figuresIn(t).filter((f) => f.value > 0);
    const f = [...figs].reverse().find((x) => /\.\d{2}$/.test(x.text)) || figs[figs.length - 1];
    if (f) found.push({ rank, value: f.value, text: f.text, line: l.text, page: l.page, i });
  });
  if (!found.length) return { value: null, why: 'No line names the total.' };
  const top = Math.max(...found.map((x) => x.rank)); const best = found.filter((x) => x.rank === top);
  const values = [...new Set(best.map((x) => x.value))];
  if (values.length > 1) return { value: null, why: `More than one total: ${best.map((x) => x.text).join(', ')}.` };
  const pick = best[best.length - 1];
  return { value: pick.value, text: pick.text, line: pick.line, page: pick.page };
}

const TH_MONTHS = [['มกราคม', 'ม.ค.'], ['กุมภาพันธ์', 'ก.พ.'], ['มีนาคม', 'มี.ค.'], ['เมษายน', 'เม.ย.'], ['พฤษภาคม', 'พ.ค.'], ['มิถุนายน', 'มิ.ย.'],
  ['กรกฎาคม', 'ก.ค.'], ['สิงหาคม', 'ส.ค.'], ['กันยายน', 'ก.ย.'], ['ตุลาคม', 'ต.ค.'], ['พฤศจิกายน', 'พ.ย.'], ['ธันวาคม', 'ธ.ค.']];
const EN_MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const reEsc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const TH_MONTH_RE = TH_MONTHS.flat().sort((a, b) => b.length - a.length).map(reEsc).join('|');
const monthOf = (word) => {
  const w = word.toLowerCase().replace(/\s+/g, '');
  const th = TH_MONTHS.findIndex((names) => names.some((n) => n.replace(/\s+/g, '') === w)); if (th >= 0) return th + 1;
  const en = EN_MONTHS.findIndex((m) => w.startsWith(m)); return en >= 0 ? en + 1 : 0;
};

/**
 * A written year → its year in the common era. 2569 (Buddhist era) → 2026. Two digits: 50-99 are read as Buddhist era
 * (69 → 2569 → 2026), 00-49 as common era (26 → 2026), the way Thai receipts print them.
 */
export function ceYear(y) {
  let n = Number(y); if (!Number.isFinite(n)) return null;
  if (String(y).length <= 2) n = n >= 50 ? 2500 + n : 2000 + n;
  if (n >= 2400) n -= 543;
  return n >= 1990 && n <= 2100 ? n : null;
}

const iso = (y, m, d) => {
  if (!y || m < 1 || m > 12 || d < 1) return null;
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate(); if (d > last) return null;
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
};

/** The dates written in one line: [{ text (as written), iso (YYYY-MM-DD, common era) }]. Day first, as in Thailand. */
export function datesIn(text) {
  const s = normDigits(text); const out = [];
  const add = (m, y, mo, d) => { const v = iso(ceYear(y), mo, Number(d)); if (v) out.push({ text: m[0].trim(), iso: v, index: m.index }); };
  for (const m of s.matchAll(/(?<![\d.])(\d{1,2})\s*[/.-]\s*(\d{1,2})\s*[/.-]\s*(\d{4}|\d{2})(?![\d])/g)) add(m, m[3], Number(m[2]), m[1]);
  for (const m of s.matchAll(/(?<![\d])(\d{4})-(\d{2})-(\d{2})(?![\d])/g)) add(m, m[1], Number(m[2]), m[3]);
  const word = new RegExp(`(?<![\\d])(\\d{1,2})\\s*(${TH_MONTH_RE}|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\\.?)\\s*(?:พ\\.\\s*ศ\\.\\s*|ค\\.\\s*ศ\\.\\s*)?(\\d{4}|\\d{2})(?![\\d])`, 'gi');
  for (const m of s.matchAll(word)) add(m, m[3], monthOf(m[2]), m[1]);
  return out.sort((a, b) => a.index - b.index).map(({ text, iso: v }) => ({ text, iso: v }));
}

/** lines → { iso, text (as written), line, page } when the lines name one date, else { iso: null, why }. */
export function suggestDate(lines) {
  const all = lines.flatMap((l) => datesIn(l.text).map((d) => ({ ...d, line: l.text, page: l.page })));
  if (!all.length) return { iso: null, why: 'No date found.' };
  const days = [...new Set(all.map((d) => d.iso))];
  if (days.length > 1) return { iso: null, why: `More than one date: ${[...new Set(all.map((d) => d.text))].join(', ')}.` };
  return all[0];
}

/**
 * Text items as pdf.js gives them ({ str, transform: [a, b, c, d, x, y], height }) → lines top to bottom, each
 * line's items left to right, joined with a space where there is a gap.
 */
export function linesOf(items, page = 1) {
  const its = items.filter((it) => it.str && it.str.trim()).map((it) => ({ s: it.str, x: it.transform[4], y: it.transform[5], h: Math.abs(it.height || it.transform[3]) || 10, w: it.width || 0 }));
  its.sort((a, b) => b.y - a.y || a.x - b.x);
  const rows = [];
  for (const it of its) {
    const row = rows.find((r) => Math.abs(r.y - it.y) < Math.min(r.h, it.h) * 0.5);
    if (row) row.items.push(it); else rows.push({ y: it.y, h: it.h, items: [it] });
  }
  return rows.sort((a, b) => b.y - a.y).map((r) => {
    r.items.sort((a, b) => a.x - b.x);
    let text = ''; let end = null;
    for (const it of r.items) { if (end != null && it.x - end > r.h * 0.15 && !/\s$/.test(text)) text += ' '; text += it.s; end = it.x + it.w; }
    return { text: text.replace(/\s+/g, ' ').trim(), page };
  });
}
