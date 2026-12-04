// Compare two versions, the logic (no DOM). Diff is jsdiff (window.Diff, or passed in), so this runs in tests too.
// Text: paragraphs are diffed, changed paragraphs are paired with their nearest likeness, then the words inside are
// diffed (Thai has no spaces: Intl.Segmenter splits words). Sheets: rows are diffed as sequences, so an inserted row is
// "added" and does not shift every row after it; paired rows are compared cell by cell. Or rows are matched by a key column.
import { normDigits, parseNumber } from './numbers.js';

// Two pieces of text are the same when they differ only in spacing, Unicode form, or Thai against Arabic digits.
export const same = (t) => normDigits(String(t ?? '').normalize('NFC')).replace(/\s+/g, ' ').trim();

// ---------- text ----------
const seg = typeof Intl !== 'undefined' && Intl.Segmenter ? new Intl.Segmenter('th', { granularity: 'word' }) : null;
/**
 * A paragraph that runs several clauses of a Thai regulation together ("…ผู้อนุมัติข้อ 4 ให้…": a PDF joins Thai lines
 * without a space) → one per clause. A reference such as "ตามข้อ 3" is split too, but on both versions alike, so it
 * makes no change of its own.
 */
export const clauses = (p) => String(p).replace(/(\S)\s*(?=ข้อ\s*[0-9๐-๙]+(?:\/[0-9๐-๙]+)?\s)/g, '$1\n').split('\n').map((x) => x.trim()).filter(Boolean);

/** Text → word tokens, spaces and punctuation kept as tokens of their own, so joined they give the text back. */
export function words(text) {
  const t = String(text ?? '');
  if (!seg) return t.split(/(\s+)/).filter(Boolean);
  // figures stay whole: 1,250,000.00 and (5,000) are one token each
  const out = []; let last = 0;
  for (const m of t.matchAll(/\(?[0-9๐-๙][0-9๐-๙,]*(?:\.[0-9๐-๙]+)?\)?%?/g)) {
    if (m.index > last) for (const s of seg.segment(t.slice(last, m.index))) out.push(s.segment);
    out.push(m[0]); last = m.index + m[0].length;
  }
  if (last < t.length) for (const s of seg.segment(t.slice(last))) out.push(s.segment);
  return out;
}
// Is there a figure in this text? Numbers that name a part of the text are not amounts: ข้อ 6/1, มาตรา 3, หมวด 2, (3),
// a leading "1.".
const PARTS = /(?:ข้อ|มาตรา|วรรค|หมวด|ส่วนที่|ภาคผนวก|หน้า|clause|section|article)\s*[0-9๐-๙]+(?:\/[0-9๐-๙]+)?|^\s*\(?[0-9๐-๙]+[.)]\s|\([0-9๐-๙]{1,2}\)/gi;
export const figIn = (t) => (String(t ?? '').replace(PARTS, ' ').match(/[0-9๐-๙][0-9๐-๙,.]*/g) || []).some((x) => parseNumber(x.replace(/[.,]$/, '')) != null);

// How alike two paragraphs are: the share of their word tokens they have in common (0-1).
function likeness(a, b) {
  const wa = words(same(a)).filter((w) => w.trim()); const wb = words(same(b)).filter((w) => w.trim());
  if (!wa.length || !wb.length) return 0;
  const count = new Map(); wa.forEach((w) => count.set(w, (count.get(w) || 0) + 1));
  let common = 0; wb.forEach((w) => { const n = count.get(w); if (n) { common++; count.set(w, n - 1); } });
  return (2 * common) / (wa.length + wb.length);
}

/** Inside a changed paragraph: [{ t, op: ' '|'-'|'+' }] word by word; figures marks whether a changed token is a figure. */
export function diffWords(a, b, Diff) {
  const parts = Diff.diffArrays(words(a), words(b), { comparator: (x, y) => same(x) === same(y) && (x.trim() === '') === (y.trim() === '') });
  const out = []; let figures;
  parts.forEach((p) => p.value.forEach((t) => {
    const op = p.added ? '+' : p.removed ? '-' : ' ';
    // next to the previous token of the same kind: one run, so a changed phrase is one mark
    const last = out.at(-1); if (last && last.op === op) last.t += t; else out.push({ t, op });
  }));
  // a lone space between two changes of the same kind belongs to them
  for (let i = out.length - 2; i > 0; i--) if (out[i].op === ' ' && !out[i].t.trim() && out[i - 1].op !== ' ' && out[i - 1].op === out[i + 1].op) { out[i - 1].t += out[i].t + out[i + 1].t; out.splice(i, 2); }
  figures = out.some((x) => x.op !== ' ' && figIn(x.t));
  return { tokens: out, figures };
}

/**
 * Two lists of paragraphs → rows for a side-by-side view: { op: 'same'|'changed'|'added'|'removed', a, b, ai, bi,
 * tokens?, figures }. ai/bi: the paragraph numbers (0-based) on each side.
 */
export function diffParagraphs(A, B, Diff) {
  const parts = Diff.diffArrays(A.map(same), B.map(same));
  const rows = []; let ai = 0; let bi = 0;
  const hasFig = figIn;
  for (let k = 0; k < parts.length; k++) {
    const p = parts[k];
    if (!p.added && !p.removed) { p.value.forEach(() => { rows.push({ op: 'same', a: A[ai], b: B[bi], ai: ai++, bi: bi++, figures: false }); }); continue; }
    // a block of removed and/or added paragraphs: pair them in order by likeness
    let rem = []; let add = [];
    if (p.removed) { rem = p.value.map(() => ai++); if (parts[k + 1]?.added) { add = parts[++k].value.map(() => bi++); } }
    else { add = p.value.map(() => bi++); if (parts[k + 1]?.removed) { rem = parts[++k].value.map(() => ai++); } }
    let i = 0; let j = 0;
    while (i < rem.length || j < add.length) {
      if (i < rem.length && j < add.length) {
        const here = likeness(A[rem[i]], B[add[j]]);
        if (here >= 0.35) { const d = diffWords(A[rem[i]], B[add[j]], Diff); rows.push({ op: 'changed', a: A[rem[i]], b: B[add[j]], ai: rem[i], bi: add[j], tokens: d.tokens, figures: d.figures }); i++; j++; continue; }
        // an added paragraph before the one that changed, or a removed one: whichever lets the next pair match
        const skipAdd = j + 1 < add.length && likeness(A[rem[i]], B[add[j + 1]]) > here;
        if (skipAdd) { rows.push({ op: 'added', b: B[add[j]], bi: add[j], figures: hasFig(B[add[j]]) }); j++; } else { rows.push({ op: 'removed', a: A[rem[i]], ai: rem[i], figures: hasFig(A[rem[i]]) }); i++; }
      } else if (i < rem.length) { rows.push({ op: 'removed', a: A[rem[i]], ai: rem[i], figures: hasFig(A[rem[i]]) }); i++; }
      else { rows.push({ op: 'added', b: B[add[j]], bi: add[j], figures: hasFig(B[add[j]]) }); j++; }
    }
  }
  return rows;
}

// ---------- sheets ----------
const colName = (n) => { let s = ''; for (n += 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s; }; // 0-based
export const cellName = (r, c) => `${colName(c)}${r + 1}`; // 0-based
const val = (v) => (v == null ? '' : v);
const eq = (x, y) => (typeof x === 'number' && typeof y === 'number' ? Math.abs(x - y) < 1e-9 * Math.max(1, Math.abs(x)) : same(val(x)) === same(val(y)));
const rowKey = (row) => (row || []).map((v) => same(val(v))).join('\u0001');

/**
 * Two sheets as arrays of rows (values: number, string, boolean) → changes:
 * [{ kind: 'changed', ra, rb, c, before, after, diff? } | { kind: 'added', rb, row } | { kind: 'removed', ra, row }]
 * (ra, rb: 0-based row numbers on each side; c: 0-based column). key: a 0-based column whose values match rows
 * (an account code) instead of their order.
 * formulas: { A, B } grids of the same shape with { n, t } per formula cell (n: the formula relative to its cell, so
 * copies read alike; t: as written). Then a cell whose value is the same but whose formula changed is listed too:
 * { kind: 'formula', ra, rb, c, before, after } (before, after: the formulas as written, '' for a typed value).
 */
export function compareRows(A, B, Diff, { key = null, formulas = null } = {}) {
  const out = [];
  const fOf = (F, r, c) => F?.[r]?.[c] || null;
  const cells = (ra, rb) => {
    const a = A[ra] || []; const b = B[rb] || [];
    for (let c = 0; c < Math.max(a.length, b.length); c++) {
      if (eq(a[c], b[c])) {
        if (!formulas) continue;
        const fa = fOf(formulas.A, ra, c); const fb = fOf(formulas.B, rb, c);
        if ((fa?.n || '') !== (fb?.n || '')) out.push({ kind: 'formula', ra, rb, c, before: fa ? `=${fa.t}` : '', after: fb ? `=${fb.t}` : '' });
        continue;
      }
      const ch = { kind: 'changed', ra, rb, c, before: val(a[c]), after: val(b[c]) };
      if (typeof a[c] === 'number' && typeof b[c] === 'number') ch.diff = b[c] - a[c];
      out.push(ch);
    }
  };
  const blank = (row) => !(row || []).some((v) => same(val(v)) !== '');
  if (key != null) {
    const index = (R) => { const m = new Map(); R.forEach((row, r) => { const k = same(val(row?.[key])); if (k && !m.has(k)) m.set(k, r); }); return m; };
    const ia = index(A); const ib = index(B);
    ia.forEach((ra, k) => { if (ib.has(k)) cells(ra, ib.get(k)); else out.push({ kind: 'removed', ra, row: A[ra] }); });
    ib.forEach((rb, k) => { if (!ia.has(k)) out.push({ kind: 'added', rb, row: B[rb] }); });
    // rows without a key value: compared by place
    A.forEach((row, r) => { if (!same(val(row?.[key])) && !blank(row) && B[r] && !same(val(B[r]?.[key]))) cells(r, r); });
    return out.sort((x, y) => (x.rb ?? x.ra) - (y.rb ?? y.ra) || (x.c ?? -1) - (y.c ?? -1));
  }
  const parts = Diff.diffArrays(A.map(rowKey), B.map(rowKey));
  let ra = 0; let rb = 0;
  const likeRow = (x, y) => { const a = A[x] || []; const b = B[y] || []; const n = Math.max(a.length, b.length) || 1; let s = 0; for (let c = 0; c < n; c++) if (eq(a[c], b[c]) && same(val(a[c])) !== '') s++; return s / n; };
  for (let k = 0; k < parts.length; k++) {
    const p = parts[k];
    if (!p.added && !p.removed) { if (formulas) for (let n = 0; n < p.count; n++) cells(ra + n, rb + n); ra += p.count; rb += p.count; continue; }
    let rem = []; let add = [];
    if (p.removed) { rem = p.value.map(() => ra++); if (parts[k + 1]?.added) add = parts[++k].value.map(() => rb++); }
    else { add = p.value.map(() => rb++); if (parts[k + 1]?.removed) rem = parts[++k].value.map(() => ra++); }
    // as many rows removed as added (cells edited in place): paired row by row
    if (rem.length === add.length) { rem.forEach((x, n) => cells(x, add[n])); continue; }
    let i = 0; let j = 0;
    while (i < rem.length || j < add.length) {
      if (i < rem.length && j < add.length) {
        const here = likeRow(rem[i], add[j]);
        if (here >= 0.34) { cells(rem[i], add[j]); i++; j++; continue; }
        if (j + 1 < add.length && likeRow(rem[i], add[j + 1]) > here) { if (!blank(B[add[j]])) out.push({ kind: 'added', rb: add[j], row: B[add[j]] }); j++; } else { if (!blank(A[rem[i]])) out.push({ kind: 'removed', ra: rem[i], row: A[rem[i]] }); i++; }
      } else if (i < rem.length) { if (!blank(A[rem[i]])) out.push({ kind: 'removed', ra: rem[i], row: A[rem[i]] }); i++; }
      else { if (!blank(B[add[j]])) out.push({ kind: 'added', rb: add[j], row: B[add[j]] }); j++; }
    }
  }
  return out;
}
