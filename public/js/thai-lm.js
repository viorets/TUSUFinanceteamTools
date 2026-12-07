// Re-reads the letters the OCR model was unsure of, using how common Thai words are. Where the model gave a second
// letter a fair chance (ด or ต, ่ or ้), each choice is tried and the line keeps the one whose words are likelier,
// weighing the model's own odds against the words'. Letters the model was sure of never change.
// Word counts: Thai National Corpus via PyThaiNLP tnc_freq.txt (CC0 1.0), words seen at least twice, in models/ocr/.

const FREQ_URL = new URL('../models/ocr/words_freq.txt', import.meta.url).href;
let lmP = null;
export const loadLm = (fetchText = () => fetch(FREQ_URL).then((r) => { if (!r.ok) throw new Error('The Thai word counts are missing'); return r.text(); })) =>
  lmP ||= fetchText().then((t) => {
    const count = new Map(); let total = 0;
    for (const line of t.split('\n')) { const tab = line.indexOf('\t'); if (tab < 1) continue; const c = +line.slice(tab + 1); count.set(line.slice(0, tab), c); total += c; }
    return { count, logTotal: Math.log(total) };
  }).catch((e) => { lmP = null; throw e; });

const THAI = /[ก-ฺเ-๎]/; // letters, vowels and marks (not digits or ฯ); a Thai letter is only swapped for another, or dropped
const RUN = /[ก-ฺเ-๎]+/g;
const MAX_WORD = 20;
const UNKNOWN = Math.log(1e-8); // a letter that is part of no known word
const LM_WEIGHT = 0.5; // word odds against the model's letter odds
const ALT_MIN = 0.05; // a second letter the model gave at least this chance is tried
const MAX_TRIED = 24; // unsure places per line

// Log odds of the likeliest split of a Thai run into words; letters outside any known word cost UNKNOWN each.
function runScore(run, lm) {
  const best = new Float64Array(run.length + 1).fill(-Infinity); best[0] = 0;
  for (let i = 1; i <= run.length; i++) {
    best[i] = best[i - 1] + UNKNOWN;
    for (let j = Math.max(0, i - MAX_WORD); j < i; j++) {
      const c = lm.count.get(run.slice(j, i));
      if (c && best[j] + Math.log(c) - lm.logTotal > best[i]) best[i] = best[j] + Math.log(c) - lm.logTotal;
    }
  }
  return best[run.length];
}
const lineScore = (s, lm) => (s.match(RUN) || []).reduce((a, run) => a + runScore(run, lm), 0);

// r from ctc(): { s, conf, pos: [{ c, x0, x1, p, alt: [{ c, p }] }] } -> the same with unsure letters re-chosen.
export function rescore(r, lm) {
  if (!lm || !r.pos?.length) return r;
  const alts = r.pos.map((q) => (THAI.test(q.c) ? (q.alt || []).filter((a) => a.p >= ALT_MIN && (a.c === '' || THAI.test(a.c))) : []));
  const at = alts.map((a, i) => (a.length ? i : -1)).filter((i) => i >= 0)
    .sort((a, b) => alts[b][0].p - alts[a][0].p).slice(0, MAX_TRIED);
  if (!at.length) return r;
  const pick = r.pos.map((q) => ({ c: q.c, p: q.p }));
  const total = () => pick.reduce((a, q) => a + Math.log(Math.max(q.p, 1e-6)), 0) + LM_WEIGHT * lineScore(pick.map((q) => q.c).join(''), lm);
  let cur = total();
  for (let pass = 0; pass < 2; pass++) {
    let moved = false;
    for (const i of at) {
      const keep = pick[i];
      for (const a of [{ c: r.pos[i].c, p: r.pos[i].p }, ...alts[i]]) {
        if (a.c === pick[i].c) continue;
        const was = pick[i]; pick[i] = a; const t = total();
        if (t > cur + 1e-9) { cur = t; moved = true; } else pick[i] = was;
      }
      if (pick[i] !== keep) moved = true;
    }
    if (!moved) break;
  }
  const pos = r.pos.map((q, i) => ({ ...q, c: pick[i].c })).filter((q) => q.c !== '');
  return { ...r, s: pos.map((q) => q.c).join(''), pos };
}
