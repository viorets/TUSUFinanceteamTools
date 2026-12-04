// Compare two versions: Excel with Excel (cell by cell, rows by order or by a key column), or text with text (PDF,
// Word, Markdown and plain text in any mix: paragraph by paragraph, then word by word, side by side). The logic is
// js/compare-core.js; jsdiff and SheetJS load the first time they are needed. Nothing is uploaded.
import { fileOk, notOurs, progress, BI } from './view-tools.js';
import { jsdiff, xlsx } from './libs.js';
import { diffParagraphs, compareRows, cellName, clauses } from './compare-core.js';
import { formatNumber } from './numbers.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const extOf = (n) => (/\.([^.]+)$/.exec(n)?.[1] || '').toLowerCase();
const SHEET = ['xlsx', 'xlsm', 'xls', 'csv']; const TEXT = ['pdf', 'docx', 'md', 'markdown', 'txt'];
const kindOf = (f) => (SHEET.includes(extOf(f.name)) ? 'sheet' : TEXT.includes(extOf(f.name)) ? 'text' : null);
const fig = (v) => (typeof v === 'number' ? formatNumber(v, Number.isInteger(v) ? 0 : 2) : String(v ?? ''));

// Markdown markup off a line, so a PDF (read as Markdown), a Word file and a Markdown file compare on their words.
const plain = (line) => line.replace(/^\s*#{1,6}\s+/, '').replace(/^\s*(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?/, '').replace(/\*\*|__/g, '').replace(/(^|[\s(])[*_](?=\S)/g, '$1').replace(/(\S)[*_](?=$|[\s).,:;])/g, '$1') // no lookbehind: Safari 15.4
  .replace(/<br\s*\/?>/gi, ' ').replace(/\\([\\`*_[\]<>|#])/g, '$1').replace(/^\s*\|(.*)\|\s*$/, (m, x) => x.split('|').map((c) => c.trim()).filter(Boolean).join('  ')).trim();
const isRule = (line) => /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(line);

// A text file → its paragraphs.
async function paragraphs(file, { say, stop, scans = false }) {
  const e = extOf(file.name);
  if (e === 'docx') { const { readDocx } = await import('./find-files.js'); return { paras: (await readDocx(file)).records.map((r) => r.text.replace(/\s+/g, ' ').trim()).flatMap(clauses), note: '' }; }
  if (e === 'pdf') {
    const [{ loadLibs }, { pdfToBlocks, blocksToMd }] = await Promise.all([import('./pdf-markup.js'), import('./pdf-text.js')]);
    const [pdfjs, PDFLib] = await loadLibs();
    const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    try {
      // scanned pages, and pages whose Thai is still damaged, are read by OCR only when asked, as OCR is slow
      const ocr = scans ? async (page) => { stop(); const { ocrPage } = await import('./pdf-ocr.js'); return ocrPage(page, (t) => say(t)); } : null;
      const r = await pdfToBlocks(doc, { PDFLib, ocr, onPage: (n, all) => { stop(); say(`page ${n} of ${all}`); }, onOcr: (k, all, n) => say(`reading scanned page ${n} (${k} of ${all})`) });
      const skipped = scans ? [] : [...new Set([...r.scanned, ...r.damaged])];
      const ocred = scans ? new Set([...r.scanned, ...r.damaged]).size : 0;
      // a PDF's lines of near-equal width can read as one paragraph: each clause (ข้อ N) is a paragraph of its own
      return { paras: blocksToMd(r.blocks).split('\n').filter((l) => l.trim() && !isRule(l)).map(plain).flatMap(clauses),
        note: skipped.length ? `${skipped.length} scanned page${skipped.length > 1 ? 's were' : ' was'} not read (tick Also read scans)` : ocred ? `${ocred} page${ocred > 1 ? 's were' : ' was'} read by OCR, so check ${ocred > 1 ? 'their' : 'its'} changes by eye` : '' };
    } finally { doc.destroy(); }
  }
  const text = new TextDecoder('utf-8').decode(await file.arrayBuffer()).replace(/^﻿/, '');
  return { paras: text.split(/\r?\n/).filter((l) => l.trim() && !isRule(l)).map(e === 'txt' ? (l) => l.trim() : plain).flatMap(clauses), note: '' };
}

export function openCompare(root, { download = () => {} } = {}) {
  const slot = (k, label) => `<div class="cp-slot" data-slot="${k}"><span class="bt-label">${label}</span><p class="cp-name" id="cp-${k}-name">No file yet</p>
    <div class="bt-actions"><button type="button" class="gc-btn" id="cp-${k}-pick">Open a file</button></div><input type="file" id="cp-${k}-file" accept=".pdf,.docx,.md,.markdown,.txt,.xlsx,.xlsm,.xls,.csv" hidden></div>`;
  root.innerHTML = `
    <div class="sidebar bt-side cp-side">
      ${slot('a', 'Before (the older version)')}
      <button type="button" class="gc-btn gc-quiet cp-swap" id="cp-swap" title="Swap Before and After">${BI.up}${BI.down}<span>Swap</span></button>
      ${slot('b', 'After (the newer version)')}
      <p class="help-text">Excel with Excel (.xlsx, .xls, .csv), or text with text: PDF, Word (.docx), Markdown and text, in any mix. Drop two files here: the older one becomes Before. Nothing is uploaded.</p>
      <div class="control-group cp-only-sheet" hidden><label for="cp-key">Match rows</label><select id="cp-key"><option value="">By their order</option></select>
        <p class="help-text">By their order finds rows added or removed. A key column, such as an account code, matches rows whatever their order.</p>
        <label class="ff-chk"><input type="checkbox" id="cp-forms"> Compare formulas too</label>
        <p class="help-text">Also lists a formula that changed but still gives the same result, such as =SUM(B2:B9) becoming =SUM(B2:B8)+B9.</p></div>
      <div class="control-group cp-only-text" hidden><label class="ff-chk"><input type="checkbox" id="cp-figs"> Only changes in figures</label>
        <label class="ff-chk"><input type="checkbox" id="cp-same"> Show unchanged paragraphs</label>
        <label class="ff-chk"><input type="checkbox" id="cp-scans"> Also read scans (OCR)</label>
        <p class="help-text">Scanned pages of a PDF are read by OCR on this device. It is slower; the first time it downloads about 15 MB.</p></div>
    </div>
    <div class="main-content bt-main cp-main">
      <div class="bt-top"><div class="gc-bar"><h2 class="gc-h">Changes <span class="bt-count" id="cp-count"></span></h2>
        <button type="button" class="gc-btn" id="cp-dl" disabled>Download the changes (.xlsx)</button></div>
        <div class="ff-prog" id="cp-prog" hidden></div><p class="gc-status" id="cp-status" role="status"></p></div>
      <div class="cp-out" id="cp-out"></div>
      <div class="cx-empty" id="cp-empty"><svg class="ed-ic" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="7" height="16" rx="1.5"/><rect x="14" y="4" width="7" height="16" rx="1.5"/><path d="M5.5 9h2M5.5 13h2M16.5 9h2M16.5 13h2"/></svg>
        <h3>Compare two versions</h3><p>Choose the older file as Before and the newer as After. Every change is listed: cells with the old and new value and the difference, or paragraphs side by side with the changed words marked.</p>
        <p class="bt-quiet">Or drop the two files here.</p></div>
    </div>`;
  const $ = (s) => root.querySelector(s);
  const status = (t) => { $('#cp-status').textContent = t; };
  const st = { a: null, b: null, result: null, run: 0 };

  // ---------- files in ----------
  const ACCEPT = ['.pdf', '.docx', '.md', '.markdown', '.txt', '.xlsx', '.xlsm', '.xls', '.csv']; const WHAT = 'PDF, Word (.docx), Markdown, text or Excel files';
  const set = (k, f) => { st[k] = f; $(`#cp-${k}-name`).textContent = f ? f.name : 'No file yet'; $(`#cp-${k}-name`).classList.toggle('cp-has', !!f); };
  ['a', 'b'].forEach((k) => {
    $(`#cp-${k}-pick`).onclick = () => $(`#cp-${k}-file`).click();
    $(`#cp-${k}-file`).onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; if (!f) return; if (!fileOk(f, ACCEPT)) { status(notOurs(f, WHAT)); return; } set(k, f); go(); };
  });
  $('#cp-swap').onclick = () => { const a = st.a; set('a', st.b); set('b', a); go(); };
  root.addEventListener('dragover', (e) => { if ([...(e.dataTransfer?.types || [])].includes('Files')) { e.preventDefault(); root.classList.add('ed-drop'); } });
  root.addEventListener('dragleave', (e) => { if (!root.contains(e.relatedTarget)) root.classList.remove('ed-drop'); });
  root.addEventListener('drop', (e) => {
    root.classList.remove('ed-drop'); const all = [...(e.dataTransfer?.files || [])]; if (!all.length) return; e.preventDefault();
    const fs = all.filter((f) => fileOk(f, ACCEPT)); if (!fs.length) { status(notOurs(all[0], WHAT, all.length > 1)); return; }
    const onSlot = e.target.closest?.('[data-slot]')?.dataset.slot;
    if (fs.length >= 2) { const [x, y] = fs.slice(0, 2).sort((p, q) => p.lastModified - q.lastModified); set('a', x); set('b', y); } // the older is Before
    else if (onSlot) set(onSlot, fs[0]); else set(st.a ? 'b' : 'a', fs[0]);
    go();
  });

  // ---------- compare ----------
  async function go() {
    $('#cp-empty').hidden = !!(st.a || st.b);
    if (!st.a || !st.b) { $('#cp-out').innerHTML = ''; $('#cp-dl').disabled = true; $('#cp-count').textContent = ''; status(st.a || st.b ? `Now choose the ${st.a ? 'After' : 'Before'} file.` : ''); return; }
    const ka = kindOf(st.a); const kb = kindOf(st.b);
    if (!ka || !kb || ka !== kb) {
      $('#cp-out').innerHTML = ''; $('#cp-dl').disabled = true; $('#cp-count').textContent = '';
      status(!ka || !kb ? `${(!ka ? st.a : st.b).name} cannot be compared: use Excel, CSV, PDF, Word, Markdown or text.` : 'Compare Excel with Excel, or text with text (PDF, Word, Markdown, text). These two are one of each.');
      return;
    }
    const run = ++st.run;
    root.querySelector('.cp-only-sheet').hidden = ka !== 'sheet'; root.querySelector('.cp-only-text').hidden = ka !== 'text';
    const bar = progress($('#cp-prog'), { label: 'Comparing', onCancel: () => status('Stopped.') });
    const stop = () => { if (bar.signal.aborted || run !== st.run) throw new DOMException('Stopped', 'AbortError'); };
    try {
      const Diff = await jsdiff();
      if (ka === 'sheet') st.result = await sheets(Diff, stop, bar);
      else {
        const read = async (f, n) => paragraphs(f, { stop, scans: $('#cp-scans').checked, say: (t) => bar.set(n, 2, `Reading ${f.name}${t ? `: ${t}` : ''}`) });
        const A = await read(st.a, 0); stop(); const B = await read(st.b, 1); stop();
        st.result = { kind: 'text', rows: diffParagraphs(A.paras, B.paras, Diff), notes: [A.note && `Before: ${A.note}`, B.note && `After: ${B.note}`].filter(Boolean) };
      }
      bar.done(); draw();
    } catch (err) {
      bar.done();
      if (err?.name === 'AbortError') { if (run === st.run) status('Stopped.'); return; }
      status(`Could not compare: ${/password/i.test(err?.message || '') ? 'a file has a password' : 'a file could not be read'}.`); console.error(err);
    }
  }

  // Sheets: by name; when each side has one sheet, those two whatever their names.
  let keyFor = null;
  async function sheets(Diff, stop, bar) {
    const XLSX = await xlsx();
    const read = async (f) => XLSX.read(new Uint8Array(await f.arrayBuffer()), { type: 'array' });
    bar.set(0, 2, `Reading ${st.a.name}`); const wa = await read(st.a); stop();
    bar.set(1, 2, `Reading ${st.b.name}`); const wb = await read(st.b); stop();
    const aoa = (w, n) => XLSX.utils.sheet_to_json(w.Sheets[n], { header: 1, raw: true, defval: '', blankrows: true });
    const pairs = wa.SheetNames.length === 1 && wb.SheetNames.length === 1 ? [[wa.SheetNames[0], wb.SheetNames[0]]]
      : [...wa.SheetNames.filter((n) => wb.SheetNames.includes(n)).map((n) => [n, n]), ...wa.SheetNames.filter((n) => !wb.SheetNames.includes(n)).map((n) => [n, null]), ...wb.SheetNames.filter((n) => !wa.SheetNames.includes(n)).map((n) => [null, n])];
    // the key column list, from the first sheet's header row
    const head = aoa(wa, pairs[0][0] ?? wa.SheetNames[0])[0] || [];
    const sig = `${st.a.name}|${st.b.name}`;
    if (keyFor !== sig) { keyFor = sig; $('#cp-key').innerHTML = `<option value="">By their order</option>${head.map((h, c) => `<option value="${c}">By column ${cellName(0, c).replace(/\d+$/, '')}${String(h).trim() ? `: ${esc(String(h).slice(0, 40))}` : ''}</option>`).join('')}`; }
    const key = $('#cp-key').value === '' ? null : +$('#cp-key').value;
    const withF = $('#cp-forms').checked; const { toR1C1 } = withF ? await import('./xlsx-check.js') : {};
    // the formulas of a sheet, on the same grid as aoa (which starts at the sheet's used range)
    const fgrid = (w, n) => {
      const ws = w.Sheets[n]; if (!ws?.['!ref']) return [];
      const rg = XLSX.utils.decode_range(ws['!ref']); const F = [];
      Object.keys(ws).forEach((a) => {
        if (a[0] === '!' || !ws[a].f) return; const { r, c } = XLSX.utils.decode_cell(a);
        (F[r - rg.s.r] ||= [])[c - rg.s.c] = { n: toR1C1(ws[a].f, r + 1, c + 1), t: ws[a].f };
      });
      return F;
    };
    return { kind: 'sheet', key, sheets: pairs.map(([na, nb]) => ({ na, nb, A: na != null ? aoa(wa, na) : null, B: nb != null ? aoa(wb, nb) : null }))
      .map((s) => ({ ...s, changes: s.A && s.B ? compareRows(s.A, s.B, Diff, { key, formulas: withF ? { A: fgrid(wa, s.na), B: fgrid(wb, s.nb) } : null }) : null })) };
  }
  $('#cp-key').onchange = () => go(); $('#cp-forms').onchange = () => go();
  $('#cp-figs').onchange = () => draw(); $('#cp-same').onchange = () => draw(); $('#cp-scans').onchange = () => go();

  // ---------- results ----------
  function draw() {
    const r = st.result; if (!r) return;
    let n = 0; let html = '';
    if (r.kind === 'sheet') {
      html = r.sheets.map((s) => {
        if (!s.A || !s.B) return `<section class="cp-sheet"><h3>${esc(s.na ?? s.nb)}</h3><p class="cp-note">${s.A ? 'This sheet is only in Before (removed).' : 'This sheet is only in After (added).'}</p></section>`;
        n += s.changes.length;
        const title = s.na === s.nb ? esc(s.na) : `${esc(s.na)} → ${esc(s.nb)}`;
        if (!s.changes.length) return `<section class="cp-sheet"><h3>${title}</h3><p class="cp-note">No changes.</p></section>`;
        const rowText = (row) => esc((row || []).map(fig).filter((x) => x !== '').join(' · '));
        return `<section class="cp-sheet"><h3>${title} <span class="bt-count">${s.changes.length} change${s.changes.length > 1 ? 's' : ''}</span></h3><div class="cp-tw"><table class="cp-t"><thead><tr><th scope="col">Where</th><th scope="col">Before</th><th scope="col">After</th><th scope="col">Difference</th></tr></thead><tbody>${s.changes.map((c) => (c.kind === 'changed'
          ? `<tr class="cp-ch"><th scope="row">${cellName(c.rb, c.c)}${c.ra !== c.rb ? `<small>was row ${c.ra + 1}</small>` : ''}</th><td class="cp-old">${esc(fig(c.before))}</td><td class="cp-new">${esc(fig(c.after))}</td><td class="cp-num">${c.diff != null ? `${c.diff > 0 ? '+' : ''}${esc(fig(c.diff))}` : ''}</td></tr>`
          : c.kind === 'formula' ? `<tr class="cp-ch cp-fx"><th scope="row">${cellName(c.rb, c.c)}<small>formula, same result</small></th><td class="cp-old"><code>${esc(c.before || 'a typed value')}</code></td><td class="cp-new"><code>${esc(c.after || 'a typed value')}</code></td><td></td></tr>`
          : c.kind === 'added' ? `<tr class="cp-add"><th scope="row">Row ${c.rb + 1}<small>added</small></th><td></td><td colspan="2" class="cp-new">${rowText(c.row)}</td></tr>`
            : `<tr class="cp-rem"><th scope="row">Row ${c.ra + 1}<small>removed</small></th><td colspan="2" class="cp-old">${rowText(c.row)}</td><td></td></tr>`)).join('')}</tbody></table></div></section>`;
      }).join('');
      $('#cp-count').textContent = `${n} in ${r.sheets.filter((s) => s.changes?.length || !s.A || !s.B).length} of ${r.sheets.length} sheet${r.sheets.length > 1 ? 's' : ''}`;
    } else {
      const onlyFigs = $('#cp-figs').checked; const showSame = $('#cp-same').checked;
      const changes = r.rows.filter((x) => x.op !== 'same');
      n = changes.length;
      const tok = (ts, side) => ts.filter((t) => t.op === ' ' || t.op === side).map((t) => (t.op === ' ' ? esc(t.t) : side === '-' ? `<del>${esc(t.t)}</del>` : `<ins>${esc(t.t)}</ins>`)).join('');
      const row = (x) => {
        if (x.op === 'same') return `<div class="cp-row cp-same"><div>${esc(x.a)}</div><div>${esc(x.b)}</div></div>`;
        if (x.op === 'changed') return `<div class="cp-row cp-chg" data-fig="${x.figures}"><div><span class="vt-sr">Before: </span>${tok(x.tokens, '-')}</div><div><span class="vt-sr">After: </span>${tok(x.tokens, '+')}</div></div>`;
        if (x.op === 'added') return `<div class="cp-row cp-add"><div class="cp-gap" aria-hidden="true"></div><div><span class="vt-sr">Added: </span><ins>${esc(x.b)}</ins></div></div>`;
        return `<div class="cp-row cp-rem"><div><span class="vt-sr">Removed: </span><del>${esc(x.a)}</del></div><div class="cp-gap" aria-hidden="true"></div></div>`;
      };
      const out = []; let run = 0; let hidden = 0; // unchanged, and changes without figures (Only changes in figures)
      const flush = () => {
        if (run || hidden) out.push(`<p class="cp-skip">${[run && `${run} unchanged paragraph${run > 1 ? 's' : ''}`, hidden && `${hidden} change${hidden > 1 ? 's' : ''} without figures`].filter(Boolean).join(' · ')}</p>`);
        run = 0; hidden = 0;
      };
      r.rows.forEach((x) => {
        const shown = x.op === 'same' ? showSame && !onlyFigs : !onlyFigs || x.figures;
        if (shown) { flush(); out.push(row(x)); } else if (x.op === 'same') run++; else hidden++;
      });
      flush();
      html = `<div class="cp-heads" aria-hidden="true"><b>Before</b><b>After</b></div>${out.join('')}`;
      const figs = changes.filter((x) => x.figures).length;
      $('#cp-count').textContent = `${n}: ${changes.filter((x) => x.op === 'changed').length} changed, ${changes.filter((x) => x.op === 'added').length} added, ${changes.filter((x) => x.op === 'removed').length} removed · ${figs} with figures`;
    }
    $('#cp-out').innerHTML = html;
    $('#cp-dl').disabled = !n;
    status(n ? `${st.a.name} → ${st.b.name}${r.notes?.length ? `. Note: ${r.notes.join('; ')}.` : ''}` : `No changes between ${st.a.name} and ${st.b.name}${r.notes?.length ? `. Note: ${r.notes.join('; ')}.` : '.'}`);
  }

  // ---------- download the list of changes ----------
  $('#cp-dl').onclick = async () => {
    const r = st.result; if (!r) return;
    const XLSX = await xlsx(); const rows = [];
    if (r.kind === 'sheet') {
      rows.push(['Sheet', 'Cell', 'Change', 'Row before', 'Row after', 'Before', 'After', 'Difference']);
      r.sheets.forEach((s) => {
        if (!s.A || !s.B) { rows.push([s.na ?? s.nb, '', s.A ? 'sheet removed' : 'sheet added']); return; }
        s.changes.forEach((c) => rows.push(c.kind === 'changed' ? [s.nb, cellName(c.rb, c.c), 'changed', c.ra + 1, c.rb + 1, c.before, c.after, c.diff ?? '']
          : c.kind === 'formula' ? [s.nb, cellName(c.rb, c.c), 'formula changed, same result', c.ra + 1, c.rb + 1, c.before || '(typed value)', c.after || '(typed value)', '']
          : c.kind === 'added' ? [s.nb, '', 'row added', '', c.rb + 1, '', c.row.map(fig).filter(Boolean).join(' · '), ''] : [s.na, '', 'row removed', c.ra + 1, '', c.row.map(fig).filter(Boolean).join(' · '), '', '']));
      });
    } else {
      rows.push(['Change', 'Paragraph before', 'Paragraph after', 'Before', 'After', 'Figures']);
      r.rows.filter((x) => x.op !== 'same').forEach((x) => rows.push([x.op, x.ai != null ? x.ai + 1 : '', x.bi != null ? x.bi + 1 : '', x.a ?? '', x.b ?? '', x.figures ? 'yes' : '']));
    }
    const ws = XLSX.utils.aoa_to_sheet(rows); ws['!cols'] = rows[0].map((h, i) => ({ wch: i >= 3 && r.kind === 'text' ? 60 : 14 }));
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Changes');
    const base = (n) => n.replace(/\.[^.]+$/, '');
    download(XLSX.write(wb, { bookType: 'xlsx', type: 'array' }), `${base(st.a.name)} vs ${base(st.b.name)} (changes).xlsx`.replace(/[\\/:*?"<>|]/g, '_'), 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    status('The list of changes was downloaded.');
  };
  return { setFiles: (a, b) => { set('a', a); set('b', b); go(); } };
}
