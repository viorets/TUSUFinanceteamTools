// Find in files, the search itself (no DOM): text and the query are compared after the same clean-up, so Thai and
// Arabic digits, and figures with or without thousands commas, match each other (1250000, 1,250,000 and ๑,๒๕๐,๐๐๐).
import { normDigits } from './numbers.js';

/**
 * text → { s, map }: s is the text cleaned for searching, map[i] is where s[i] came from in the text.
 * Thai digits become Arabic, commas between digits go, runs of spaces become one, letters fold to lower case
 * (unless matchCase).
 */
export function fold(text, { matchCase = false } = {}) {
  const t = normDigits(String(text ?? '').normalize('NFC'));
  let s = ''; const map = [];
  for (let i = 0; i < t.length; i++) {
    let ch = t[i];
    if (ch === ',' && /\d/.test(t[i - 1] || '') && /\d/.test(t[i + 1] || '')) continue; // 1,250,000 -> 1250000
    if (/\s/.test(ch)) { if (s.endsWith(' ') || !s) continue; ch = ' '; }
    if (!matchCase) ch = ch.toLowerCase();
    s += ch; map.push(i);
  }
  if (s.endsWith(' ')) { s = s.slice(0, -1); map.pop(); }
  return { s, map };
}

/**
 * Every place a query is found in the records. records: [{ file, place, text, ... }]. Returns
 * [{ record, start, end, before, hit, after }] (start/end in the record's text; before/after: up to `around`
 * characters of context). A query that starts or ends with a digit matches only whole figures: 1250 is not found
 * inside 11250 or 12500, but is found in 1,250.00.
 */
export function search(records, query, { matchCase = false, around = 48, limit = 2000 } = {}) {
  const q = fold(query, { matchCase }).s.trim();
  if (!q) return [];
  const headDigit = /^\d/.test(q); const tailDigit = /\d$/.test(q);
  const out = [];
  for (const record of records) {
    if (!record._fold || record._case !== matchCase) { record._fold = fold(record.text, { matchCase }); record._case = matchCase; }
    const { s, map } = record._fold;
    let from = 0;
    while (out.length < limit) {
      const k = s.indexOf(q, from); if (k < 0) break;
      from = k + 1;
      const prev = s[k - 1] || ''; const next = s[k + q.length] || '';
      if (headDigit && (/\d/.test(prev) || (prev === '.' && /\d/.test(s[k - 2] || '')))) continue;
      if (tailDigit && /\d/.test(next)) continue;
      const t = record.text; const start = map[k]; const end = map[k + q.length - 1] + 1;
      const a = Math.max(0, start - around); const b = Math.min(t.length, end + around);
      const clip = (x) => x.replace(/\s+/g, ' ');
      out.push({ record, start, end, before: (a > 0 ? '…' : '') + clip(t.slice(a, start)).trimStart(), hit: clip(t.slice(start, end)), after: clip(t.slice(end, b)).trimEnd() + (b < t.length ? '…' : '') });
    }
    if (out.length >= limit) break;
  }
  return out;
}
