// Find in files: a word, a phrase or a figure across many PDF, Word, Excel, Markdown and text files at once. The files
// are read one at a time (with progress and Cancel) into records { file, place, text } kept in memory only; the search
// itself is js/find-core.js. A hit opens its file in its own editor at that page, cell, paragraph or line
// (opts.openAt, from index.html). Nothing is uploaded or stored.
import { findingsPanel, progress, BI } from './view-tools.js';
import { xlsx, jszip } from './libs.js';
import { fold, search } from './find-core.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const KINDS = { pdf: 'pdf', docx: 'docx', xlsx: 'xlsx', xlsm: 'xlsx', xls: 'xlsx', csv: 'xlsx', md: 'text', markdown: 'text', txt: 'text' };
const extOf = (n) => (/\.([^.]+)$/.exec(n)?.[1] || '').toLowerCase();
export const ACCEPT = Object.keys(KINDS).map((e) => `.${e}`).join(',');
const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

// ---------- readers: a file -> records ----------
// PDF: each page's whole text (js/pdf-text.js, which puts damaged Thai right from the PDF's own ActualText).
// Scanned pages, and pages whose Thai is still damaged, are read by OCR only when asked (scans), as OCR is slow.
async function readPdf(file, { scans, say, stop }) {
  const [{ loadLibs }, { pdfToBlocks }] = await Promise.all([import('./pdf-markup.js'), import('./pdf-text.js')]);
  const [pdfjs, PDFLib] = await loadLibs();
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  try {
    const r = await pdfToBlocks(doc, {
      PDFLib,
      onPage: (n, all) => { stop(); say(`page ${n} of ${all}`); },
      ocr: scans ? async (page) => { stop(); const { ocrPage } = await import('./pdf-ocr.js'); return ocrPage(page, (t) => say(t)); } : null,
      onOcr: (k, all, n) => { stop(); say(`page ${n} with OCR (${k} of ${all})`); },
    });
    const ocred = new Set(r.ocred);
    const skipped = scans ? [] : [...new Set([...r.scanned, ...r.damaged])].sort((a, b) => a - b);
    return {
      records: r.fullTexts.map((text, i) => ({ place: `Page ${i + 1}`, at: { page: i + 1 }, text, ocr: ocred.has(i + 1) })).filter((x) => x.text.trim()),
      note: `${r.pages} page${r.pages > 1 ? 's' : ''}`, skipped,
    };
  } finally { doc.destroy(); }
}

// Word: the paragraphs of the body in reading order (tables' cells included), as the Word editor shows them.
export async function readDocx(file) {
  const zip = await (await jszip()).loadAsync(await file.arrayBuffer());
  const xml = await zip.file('word/document.xml')?.async('string');
  if (!xml) throw new Error('not a Word document');
  const dom = new DOMParser().parseFromString(xml, 'application/xml');
  const out = [];
  const textOf = (p) => { let s = ''; const walk = (n) => { for (const c of n.children) { if (c.namespaceURI !== W) continue; if (c.localName === 't') s += c.textContent; else if (c.localName === 'tab') s += '\t'; else if (c.localName === 'br' || c.localName === 'cr') s += '\n'; else if (!['pPr', 'rPr', 'txbxContent', 'drawing', 'pict', 'del', 'instrText'].includes(c.localName)) walk(c); } }; walk(p); return s; };
  const block = (el) => { for (const c of el.children) { if (c.namespaceURI !== W) continue; if (c.localName === 'p') out.push(textOf(c)); else if (c.localName === 'tbl') { for (const tr of c.children) if (tr.localName === 'tr') for (const tc of tr.children) if (tc.localName === 'tc') block(tc); } else if (c.localName === 'sdt') block([...c.children].find((x) => x.localName === 'sdtContent') || c); else if (c.localName === 'customXml') block(c); } };
  const body = dom.getElementsByTagNameNS(W, 'body')[0]; if (body) block(body);
  return { records: out.map((text, i) => ({ place: `Paragraph ${i + 1}`, at: { para: i, text }, text })).filter((x) => x.text.trim()), note: `${out.length} paragraph${out.length === 1 ? '' : 's'}` };
}

// Excel (and .xls, .csv): every filled cell, as shown (its formatted text) and as its value.
async function readSheet(file) {
  const XLSX = await xlsx();
  const wb = XLSX.read(new Uint8Array(await file.arrayBuffer()), { type: 'array', cellText: true, cellDates: false });
  const records = [];
  for (const name of wb.SheetNames) {
    const ws = wb.Sheets[name];
    for (const [k, c] of Object.entries(ws)) {
      if (k[0] === '!' || c.v == null || c.v === '') continue;
      const shown = c.w ?? String(c.v); const raw = String(c.v);
      // the value too, when the shown text does not already hold it (12% for 0.12; not 1,250,000.00 for 1250000)
      records.push({ place: `${name}!${k}`, at: { sheet: name, cell: k }, text: c.t !== 'n' || fold(shown).s.includes(fold(raw).s) ? shown : `${shown}  ${raw}` });
    }
  }
  return { records, note: `${wb.SheetNames.length} sheet${wb.SheetNames.length > 1 ? 's' : ''}` };
}

// Markdown and text: line by line.
async function readText(file) {
  const lines = new TextDecoder('utf-8').decode(await file.arrayBuffer()).replace(/^﻿/, '').split(/\r?\n/);
  return { records: lines.map((text, i) => ({ place: `Line ${i + 1}`, at: { line: i + 1 }, text })).filter((x) => x.text.trim()), note: `${lines.length} line${lines.length === 1 ? '' : 's'}` };
}
const READ = { pdf: readPdf, docx: readDocx, xlsx: readSheet, text: readText };

export function openFindFiles(root, { openAt = () => {} } = {}) {
  const canPick = typeof window.showDirectoryPicker === 'function';
  root.innerHTML = `
    <div class="sidebar bt-side ff-side">
      <input type="file" id="ffFiles" multiple accept="${ACCEPT}" hidden><input type="file" id="ffFolder" webkitdirectory multiple hidden>
      <div class="control-group"><span class="bt-label">Files</span>
        <div class="bt-actions"><button type="button" class="gc-btn bt-add" id="ffAdd">${BI.add}<span>Add files</span></button><button type="button" class="gc-btn" id="ffDir">Add a folder</button></div>
        <p class="help-text">PDF, Word (.docx), Excel (.xlsx, .xls, .csv), Markdown and text. Or drop them here. A folder brings its subfolders too. Nothing is uploaded or kept: the files are read on this device, for as long as this page is open.</p></div>
      <div class="control-group"><label class="ff-chk"><input type="checkbox" id="ffScans"> Also read scans (OCR)</label>
        <p class="help-text">Scanned pages, and pages whose Thai is damaged in the PDF, are read from their picture. It is slow: about a page every few seconds.</p></div>
      <div class="control-group"><span class="bt-label">Read <span class="bt-count" id="ffCount"></span></span><ul class="ff-files" id="ffList"></ul>
        <button type="button" class="gc-btn gc-quiet" id="ffClear" hidden>Clear the list</button></div>
    </div>
    <div class="main-content bt-main ff-main">
      <div class="bt-top"><div class="ff-q"><label class="vt-sr" for="ffQ">Find</label><input type="search" id="ffQ" placeholder="A word, a phrase or a figure: 1,250,000 also finds 1250000 and ๑,๒๕๐,๐๐๐" autocomplete="off" spellcheck="false">
        <label class="ff-chk"><input type="checkbox" id="ffCase"> Match case</label>
        <button type="button" class="gc-btn ff-qadd" id="ffAdd3">${BI.add}<span>Add files</span></button></div>
        <div class="ff-prog" id="ffProg" hidden></div><p class="gc-status" id="ffStatus" role="status"></p></div>
      <div class="ff-results" id="ffResults" hidden></div>
      <div class="cx-empty" id="ffEmpty"><svg class="ed-ic" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m20 20-4.8-4.8"/><path d="M8 10.5h5"/></svg>
        <h3>Find a word or a figure in many files</h3><p>Add files or a folder, then type what to find. Each match shows its file and page, cell or line; click it to open the file there.</p>
        <div class="cx-acts"><button type="button" class="action-btn" id="ffAdd2">Add files</button><button type="button" class="gc-btn" id="ffDir2">Add a folder</button></div><p class="bt-quiet">Or drop them here.</p></div>
    </div>`;
  const $ = (s) => root.querySelector(s);
  const status = (t) => { $('#ffStatus').textContent = t; };
  const st = { files: [], records: [], queue: [], busy: false };
  // files: { id, name, path, file, kind, state: 'wait'|'read'|'fail'|'skip', note, skipped }

  // ---------- results ----------
  const panel = findingsPanel($('#ffResults'), { title: 'Matches', empty: 'Not found in these files.', noun: ['match', 'matches'], onPick: (it) => openAt(it.file.file, { ...it.at, find: it.hit }, it.file.kind) });
  let timer = 0;
  function find() {
    const q = $('#ffQ').value.trim();
    $('#ffResults').hidden = !q || !st.records.length;
    if (!q || !st.records.length) { panel.set([]); return; }
    const hits = search(st.records, q, { matchCase: $('#ffCase').checked });
    const ids = new Set(hits.map((h) => h.record.f.id));
    panel.set(hits.map((h) => ({
      kind: 'info', group: h.record.f.path, file: h.record.f, at: h.record.at, hit: h.hit,
      text: `${h.before}${h.hit}${h.after}`, detail: `${h.record.place}${h.record.ocr ? ' · read by OCR, check by eye' : ''}`,
    })), `${hits.length >= 2000 ? 'The first 2,000 matches' : `${hits.length.toLocaleString()} match${hits.length === 1 ? '' : 'es'}`} in ${ids.size} of ${st.files.filter((f) => f.state === 'read').length} files.`);
  }
  $('#ffQ').addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(find, 180); });
  $('#ffQ').addEventListener('keydown', (e) => { if (e.key === 'Enter') { clearTimeout(timer); find(); } });
  $('#ffCase').onchange = find;
  // The matched words, marked inside each line (findingsPanel writes plain text), whenever the list is drawn: after a
  // search, and when the panel's own filter redraws it.
  new MutationObserver(() => {
    const q = $('#ffQ').value.trim(); if (!q) return;
    $('#ffResults').querySelectorAll('.vt-find-i b:not([data-m])').forEach((b) => {
      b.dataset.m = '1'; const t = b.textContent; const hits = search([{ text: t }], q, { matchCase: $('#ffCase').checked, around: 1e6 });
      if (hits[0]) b.innerHTML = `${esc(hits[0].before)}<mark>${esc(hits[0].hit)}</mark>${esc(hits[0].after)}`;
    });
  }).observe($('#ffResults'), { childList: true, subtree: true });

  // ---------- the file list ----------
  function drawList() {
    const read = st.files.filter((f) => f.state === 'read').length;
    $('#ffCount').textContent = st.files.length ? `${read} of ${st.files.length}` : '';
    $('#ffList').innerHTML = st.files.map((f) => `<li class="ff-f ff-${f.state}"><span class="ff-n" title="${esc(f.path)}">${esc(f.path)}</span><small>${f.state === 'wait' ? 'waiting' : f.state === 'fail' ? esc(f.note) : f.state === 'skip' ? 'not a file type read here' : esc(f.note)}${f.skipped?.length ? ` · ${f.skipped.length} page${f.skipped.length > 1 ? 's' : ''} not read (scans: tick Also read scans)` : ''}</small></li>`).join('');
    $('#ffClear').hidden = !st.files.length || st.busy;
    $('#ffEmpty').hidden = !!st.files.length;
  }
  $('#ffClear').onclick = () => { st.files = []; st.records = []; drawList(); find(); status(''); };

  // ---------- reading, one file at a time ----------
  let nextId = 0;
  function add(list) {
    const seen = new Set(st.files.map((f) => `${f.path}:${f.file.size}:${f.file.lastModified}`));
    for (const { file, path } of list) {
      if (file.name.startsWith('.') || file.name.startsWith('~$')) continue; // hidden and Office lock files
      const key = `${path}:${file.size}:${file.lastModified}`; if (seen.has(key)) continue; seen.add(key);
      const kind = KINDS[extOf(file.name)];
      st.files.push({ id: nextId++, name: file.name, path, file, kind, state: kind ? 'wait' : 'skip', note: '' });
    }
    drawList(); readAll();
  }
  async function readAll() {
    if (st.busy) return; st.busy = true;
    const todo = () => st.files.filter((f) => f.state === 'wait');
    const total = () => st.files.filter((f) => f.kind).length;
    const bar = progress($('#ffProg'), { label: 'Reading the files' });
    const stop = () => { if (bar.signal.aborted) throw new DOMException('Stopped', 'AbortError'); };
    let stopped = false;
    try {
      for (let f = todo()[0]; f; f = todo()[0]) {
        stop();
        const n = total() - todo().length + 1;
        const say = (t) => bar.set(n - 1, total(), `Reading ${f.name} (${n} of ${total()})${t ? `: ${t}` : ''}`);
        say('');
        try {
          const r = await READ[f.kind](f.file, { scans: $('#ffScans').checked, say, stop });
          r.records.forEach((x) => { x.f = f; x.kind = f.kind; st.records.push(x); });
          f.state = 'read'; f.note = r.note; f.skipped = r.skipped;
        } catch (err) {
          if (err?.name === 'AbortError') { stopped = true; break; }
          f.state = 'fail'; f.note = /password/i.test(err?.message || '') ? 'has a password: not read' : 'could not be read'; console.warn(f.name, err);
        }
        drawList(); if ($('#ffQ').value.trim()) find();
      }
    } catch (err) { if (err?.name === 'AbortError') stopped = true; else throw err; }
    finally { bar.done(); st.busy = false; }
    if (stopped) { st.files = st.files.filter((f) => f.state !== 'wait'); status('Stopped. The files read so far can be searched.'); }
    else status(st.files.some((f) => f.state === 'fail') ? 'Some files could not be read: see the list.' : ''); // the list's own count says how many were read
    drawList(); find();
    if (!stopped && !$('#ffQ').value.trim()) $('#ffQ').focus({ preventScroll: true });
  }

  // ---------- files in ----------
  const pickFiles = () => $('#ffFiles').click();
  const pathOf = (f) => f.webkitRelativePath || f.name;
  $('#ffAdd').onclick = pickFiles; $('#ffAdd2').onclick = pickFiles; $('#ffAdd3').onclick = pickFiles;
  $('#ffFiles').onchange = (e) => { add([...e.target.files].map((file) => ({ file, path: file.name }))); e.target.value = ''; };
  $('#ffFolder').onchange = (e) => { add([...e.target.files].map((file) => ({ file, path: pathOf(file) }))); e.target.value = ''; };
  // A folder: the browser's folder picker where there is one (Chrome, Edge), with its subfolders; else the file input's folder mode.
  async function pickFolder() {
    if (!canPick) { $('#ffFolder').click(); return; }
    let dir; try { dir = await window.showDirectoryPicker({ mode: 'read' }); } catch (err) { if (err.name !== 'AbortError') status(err.message); return; }
    const list = [];
    const walk = async (d, pre, depth) => {
      for await (const h of d.values()) {
        if (h.name.startsWith('.')) continue;
        if (h.kind === 'file') { if (KINDS[extOf(h.name)]) list.push({ file: await h.getFile(), path: `${pre}${h.name}` }); }
        else if (depth < 8) await walk(h, `${pre}${h.name}/`, depth + 1);
      }
    };
    status(`Looking in ${dir.name}…`); await walk(dir, `${dir.name}/`, 0);
    list.sort((a, b) => a.path.localeCompare(b.path, 'th', { numeric: true }));
    if (!list.length) { status(`${dir.name} has no PDF, Word, Excel, Markdown or text files.`); return; }
    add(list);
  }
  $('#ffDir').onclick = pickFolder; $('#ffDir2').onclick = pickFolder;
  root.addEventListener('dragover', (e) => { if ([...(e.dataTransfer?.types || [])].includes('Files')) { e.preventDefault(); root.classList.add('ed-drop'); } });
  root.addEventListener('dragleave', (e) => { if (!root.contains(e.relatedTarget)) root.classList.remove('ed-drop'); });
  root.addEventListener('drop', (e) => { root.classList.remove('ed-drop'); if (!e.dataTransfer?.files.length) return; e.preventDefault(); add([...e.dataTransfer.files].map((file) => ({ file, path: file.name }))); });
  drawList();
  return { addFiles: (fs) => add([...fs].map((file) => ({ file, path: pathOf(file) }))), find: (q) => { $('#ffQ').value = q; find(); } };
}
