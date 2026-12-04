// Organise PDFs (was Merge PDFs; Acrobat's Combine files and Organize pages): add one or more PDFs, keep a page range
// of each, put the pages in order, turn or remove pages, then save one PDF, several (split, in one ZIP), or print it.
// Saving can add page numbers (real text) and re-draw scanned pages smaller (js/pdf-pages.js). Pages are copied with pdf-lib, so text, links and fonts stay as
// they are; nothing leaves the device.
// Pages are chosen, then acted on: click a page to choose it (Ctrl/⌘-click adds one, Shift-click a run; a finger
// tap adds), and the bar above the pages turns, moves (one place, or to a page number) or removes the chosen ones.
// Keyboard: arrows move between pages, Space chooses, R turns, Delete removes, Ctrl/⌘ + arrows move the chosen
// pages, Ctrl/⌘ + A chooses all, Ctrl/⌘ + Z undoes. Pages can also be dragged. The bars stay in view while scrolling.
import { loadLibs } from './pdf-markup.js';
import { noticeBox, BI, openCard, progress } from './view-tools.js';
import { jszip } from './libs.js';
import { parseRange, splitPlan, pagesLabel, NUM_FORMATS, NUM_PLACES, NUM_FONTS, addPageNumbers, SHRINK, isScan, pageJpeg, placeJpeg } from './pdf-pages.js';
export { BI }; // the icons now live in view-tools.js
export { parseRange };

const WARN_BYTES = 12 * 1024 * 1024; // above this in all, iPad Safari may run short of memory
const CAP_BYTES = 100 * 1024 * 1024;
const THUMB = 132; // thumbnail width, px
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const size = (n) => (n < 102400 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(1)} MB`);
const isLocked = (bytes) => /\/Encrypt\b/.test(new TextDecoder('latin1').decode(bytes));


export function openPdfMerge(root, { download, openIn = null }) {
  // files: { id, name, bytes, doc, n, range, locked }; tiles: { key, fid, i, rot, ar } (ar: page width / height)
  const st = { files: [], tiles: [], nextId: 1, nextKey: 1, sel: new Set(), anchor: null, focus: 0, undo: [] };
  const $ = (s) => root.querySelector(s);
  root.innerHTML = `
    <div class="sidebar bt-side">
      <input type="file" id="mgFiles" accept=".pdf,application/pdf" multiple hidden>
      <div class="control-group"><span class="bt-label">Files</span><ol class="mg-files" id="mgList"></ol>
        <button type="button" class="gc-btn bt-add" id="mgAdd">${BI.add}<span>Add PDFs</span></button>
        <p class="help-text">Or drop PDFs on this page. Each file's pages go at the end.</p></div>
      <div class="control-group"><label for="mgName">File name</label><input type="text" id="mgName" value="merged.pdf" autocomplete="off" maxlength="120"></div>
      <div class="control-group"><label for="mgSplit" class="bt-label">Save as</label>
        <select id="mgSplit"><option value="one">One PDF</option><option value="ranges">Several PDFs, by page ranges</option><option value="every">Several PDFs, a set number of pages each</option></select>
        <div class="mg-sub" id="mgRangesBox" hidden><label for="mgRanges">Page ranges, one file each</label><input type="text" id="mgRanges" inputmode="numeric" placeholder="e.g. 1-3, 4-10, 11-" autocomplete="off" aria-describedby="mgSplitErr"></div>
        <div class="mg-sub" id="mgEveryBox" hidden><label for="mgEvery">Pages in each file</label><input type="number" id="mgEvery" min="1" value="1" inputmode="numeric" aria-describedby="mgSplitErr"></div>
        <p class="bt-err" id="mgSplitErr" hidden></p>
        <p class="help-text" id="mgSplitHelp" hidden>Page numbers here are the ones under the pages. The files come together in one ZIP.</p></div>
      <div class="control-group"><span class="bt-label">Page numbers</span>
        <label class="mg-chk"><input type="checkbox" id="mgNum"> Add page numbers</label>
        <div class="mg-sub" id="mgNumBox" hidden>
          <label for="mgNumFmt">Style</label><select id="mgNumFmt">${NUM_FORMATS.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>
          <label for="mgNumPos">Where</label><select id="mgNumPos">${NUM_PLACES.map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}</select>
          <span class="mg-two"><span><label for="mgNumStart">First number</label><input type="number" id="mgNumStart" min="0" value="1" inputmode="numeric"></span>
          <span><label for="mgNumSize">Size (pt)</label><input type="number" id="mgNumSize" min="6" max="36" value="16" inputmode="numeric"></span></span>
          <label for="mgNumFont">Font</label><select id="mgNumFont">${NUM_FONTS.map((f) => `<option>${f}</option>`).join('')}</select>
          <label for="mgNumSkip">No number on pages</label><input type="text" id="mgNumSkip" inputmode="numeric" placeholder="e.g. 1 (the cover)" autocomplete="off" aria-describedby="mgNumErr mgNumHelp">
          <p class="bt-err" id="mgNumErr" hidden></p>
          <p class="help-text" id="mgNumHelp">The numbers are text in the PDF, so they can be searched and copied. Pages left out are not counted. Split files each count from their own first page.</p>
        </div></div>
      <div class="control-group"><span class="bt-label">Smaller file</span>
        <label class="mg-chk"><input type="checkbox" id="mgShrink"> Make scanned pages smaller</label>
        <div class="mg-sub" id="mgShrinkBox" hidden>
          <label for="mgShrinkWhich">Pages</label><select id="mgShrinkWhich"><option value="scan">Scanned pages only (pages without text)</option><option value="all">Every page</option></select>
          <label for="mgShrinkQ">Quality</label><select id="mgShrinkQ">${Object.entries(SHRINK).map(([k, v]) => `<option value="${k}"${k === 'small' ? ' selected' : ''}>${v.label}</option>`).join('')}</select>
          <p class="mg-warn" id="mgShrinkWarn" role="note">These pages become pictures. Text on them can no longer be selected, searched or copied, so use this for scans.</p>
        </div></div>
      <div class="mg-prog" id="mgProg" hidden></div>
      <p class="gc-status bt-status" id="mgStatus" role="status"></p>
    </div>
    <div class="main-content bt-main">
      <div class="bt-top">
      <div class="gc-bar"><h2 class="gc-h">Pages <span class="bt-count" id="mgCount"></span></h2>
        <button type="button" class="gc-btn gc-quiet bt-jump" id="mgJump" hidden></button>
        <button type="button" class="bt-ic" id="mgUndo" aria-label="Undo (Ctrl+Z)" title="Undo (Ctrl+Z)" disabled>${BI.undo}</button>
        <button type="button" class="gc-btn gc-quiet" id="mgClear" disabled>Clear</button>
        <button type="button" class="gc-btn" id="mgPrint" disabled>Print</button>
        ${openIn ? '<button type="button" class="gc-btn" id="mgEdit" disabled title="Every page, in this order, as one PDF in the PDF editor">Open in PDF editor</button>' : ''}
        <button type="button" class="gc-btn gc-primary" id="mgSave" disabled>Download PDF</button></div>
      <div class="mg-selbar" id="mgSelbar" role="toolbar" aria-label="Chosen pages" hidden>
        <span class="mg-selcount" id="mgSelcount"></span>
        <button type="button" class="bt-tool" data-act="left" title="Move earlier (Ctrl+←)">${BI.left}<span>Earlier</span></button>
        <button type="button" class="bt-tool" data-act="right" title="Move later (Ctrl+→)">${BI.right}<span>Later</span></button>
        <span class="mg-to"><label for="mgTo">Move to page</label><input type="number" id="mgTo" min="1" inputmode="numeric"><button type="button" class="bt-tool" data-act="to">Move</button></span>
        <button type="button" class="bt-tool" data-act="turn" title="Turn a quarter (R)">${BI.turn}<span>Turn</span></button>
        <button type="button" class="bt-tool bt-danger" data-act="del" title="Remove (Delete)">${BI.remove}<span>Remove</span></button>
        <button type="button" class="bt-tool" data-act="save" title="Download the chosen pages as one PDF">${BI.save}<span>Download these</span></button>
        <button type="button" class="bt-tool" data-act="none" title="Choose none (Esc)">${BI.close}<span>Done</span></button>
      </div></div>
      <div class="mg-grid" id="mgGrid" role="listbox" aria-multiselectable="true" aria-label="Pages of the merged PDF, in order" tabindex="-1"></div>
      <div id="mgEmpty"></div>
    </div>`;
  const grid = $('#mgGrid'); const list = $('#mgList');
  const status = (t) => { $('#mgStatus').textContent = t; };
  const fileOf = (id) => st.files.find((f) => f.id === id);
  $('#mgAdd').onclick = () => $('#mgFiles').click();
  // Before any file: the shared open-a-file card (js/view-tools.js). It also takes PDFs dropped on this tool or pasted,
  // whether or not pages are already in, and says when a file is not a PDF (in the card, and in the status line).
  openCard($('#mgEmpty'), { icon: BI.merge, heading: 'h3', title: 'Organise PDFs',
    text: 'Merge PDFs, split one into several, take out or turn pages, add page numbers, or make scans smaller. Add one or more PDFs to start.',
    button: 'Add PDFs', buttonId: 'mgAdd2', multiple: true, accept: ['.pdf', 'application/pdf'], what: 'PDF files',
    limit: 'The files stay on this device', zone: root, onFiles: (fs) => addFiles(fs), onSkip: status });

  // ---------- undo: the file list and the pages before each change ----------
  const snap = (label) => {
    st.undo.push({ label, files: st.files.map((f) => ({ ...f })), tiles: st.tiles.map((t) => ({ ...t })) });
    if (st.undo.length > 50) st.undo.shift();
  };
  function undo() {
    const s = st.undo.pop(); if (!s) return;
    const inGrid = grid.contains(document.activeElement); // keep the keyboard on the pages after Ctrl+Z
    st.files = s.files; st.tiles = s.tiles; st.sel.clear(); draw(); status(`Undone: ${s.label}`);
    if (inGrid && st.tiles.length) focusTile(st.focus);
  }
  $('#mgUndo').onclick = undo;
  // iPad and narrow windows: the file list is under the pages; this goes to it (its first page range field)
  root.addEventListener('click', (e) => { if (e.target.closest('#mgJump')) { const side = $('.bt-side'); side.scrollIntoView({ behavior: 'smooth', block: 'start' }); side.querySelector('.mg-range input')?.focus({ preventScroll: true }); } });

  // ---------- adding files ----------
  async function addFiles(fs) {
    const pdfs = [...fs].filter((f) => /\.pdf$/i.test(f.name) || f.type === 'application/pdf');
    if (!pdfs.length) { status('Choose PDF files.'); return; }
    const [pdfjs] = await loadLibs();
    let added = 0;
    for (const f of pdfs) {
      const total = st.files.reduce((s, x) => s + x.bytes.length, 0) + f.size;
      if (total > CAP_BYTES) { status(`${f.name} not added: all the files together would pass ${size(CAP_BYTES)}.`); continue; }
      status(`Opening ${f.name}…`);
      try {
        const bytes = new Uint8Array(await f.arrayBuffer());
        const doc = await pdfjs.getDocument({ data: bytes.slice(0) }).promise;
        if (!added++) snap(`adding ${pdfs.length > 1 ? `${pdfs.length} files` : f.name}`);
        const file = { id: st.nextId++, name: f.name, bytes, doc, n: doc.numPages, range: '', locked: isLocked(bytes) };
        st.files.push(file);
        for (let i = 0; i < file.n; i++) st.tiles.push({ key: st.nextKey++, fid: file.id, i, rot: 0 });
        sizeOf(file);
      } catch (err) { status(`${f.name} could not be opened${/password/i.test(err.message) ? ' (it needs a password)' : ''}.`); continue; }
    }
    draw();
    const total = st.files.reduce((s, x) => s + x.bytes.length, 0);
    const locked = st.files.filter((x) => x.locked).map((x) => x.name);
    status([`${st.files.length} file${st.files.length === 1 ? '' : 's'}, ${st.tiles.length} pages (${size(total)})`,
      total > WARN_BYTES ? 'large files: on iPad, saving may take a while' : '',
      locked.length ? `locked by its author: ${locked.join(', ')} (its pages are copied if the PDF allows it)` : ''].filter(Boolean).join(' · '));
  }
  $('#mgFiles').addEventListener('change', (e) => { addFiles(e.target.files); e.target.value = ''; }); // dropped files: openCard's zone

  // Each page's shape before its thumbnail is drawn (no jump from portrait to landscape while scrolling).
  async function sizeOf(file) {
    for (let i = 0; i < file.n; i++) {
      try { const vp = (await file.doc.getPage(i + 1)).getViewport({ scale: 1 }); const ar = vp.width / vp.height;
        st.tiles.forEach((t) => { if (t.fid === file.id && t.i === i && !t.ar) { t.ar = ar; const el = grid.querySelector(`.mg-tile[data-key="${t.key}"]`); if (el) shape(el, t); } });
      } catch { /* drawn later */ }
    }
  }
  // ---------- the file list: page range, order, remove ----------
  function drawList() {
    list.innerHTML = st.files.map((f, k) => `<li class="mg-file" data-id="${f.id}">
      <span class="mg-fname" title="${esc(f.name)}">${esc(f.name)}</span><span class="mg-fmeta">${f.n} page${f.n === 1 ? '' : 's'} · ${size(f.bytes.length)}${f.locked ? ' · locked' : ''}</span>
      <label class="mg-range">Pages to keep <input type="text" inputmode="numeric" value="${esc(f.range)}" placeholder="all, or e.g. 1-3, 5" aria-describedby="mgErr${f.id}"></label>
      <p class="bt-err" id="mgErr${f.id}" hidden></p>
      <span class="mg-fbtns"><button type="button" class="bt-ic" data-act="up" aria-label="Move ${esc(f.name)} up"${k ? '' : ' disabled'}>${BI.up}</button><button type="button" class="bt-ic" data-act="down" aria-label="Move ${esc(f.name)} down"${k < st.files.length - 1 ? '' : ' disabled'}>${BI.down}</button><button type="button" class="bt-ic" data-act="remove" aria-label="Take ${esc(f.name)} out">${BI.close}</button></span></li>`).join('');
  }
  list.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-act]'); if (!b) return; const id = +b.closest('.mg-file').dataset.id; const f = fileOf(id);
    if (b.dataset.act === 'remove') { snap(`taking out ${f.name}`); st.files = st.files.filter((x) => x.id !== id); st.tiles = st.tiles.filter((t) => t.fid !== id); st.sel.clear(); draw(); status(`${f.name} taken out · Undo puts it back`); return; }
    // the file and its pages move together, before or after the next file's pages
    const k = st.files.findIndex((x) => x.id === id); const j = b.dataset.act === 'up' ? k - 1 : k + 1; if (j < 0 || j >= st.files.length) return;
    snap(`moving ${f.name}`); [st.files[k], st.files[j]] = [st.files[j], st.files[k]];
    const order = st.files.map((x) => x.id); st.tiles.sort((a, c) => order.indexOf(a.fid) - order.indexOf(c.fid)); draw();
  });
  list.addEventListener('change', (e) => {
    const inp = e.target.closest('.mg-range input'); if (!inp) return; const f = fileOf(+inp.closest('.mg-file').dataset.id);
    const err = $(`#mgErr${f.id}`); const keep = parseRange(inp.value, f.n);
    if (!keep) { inp.setAttribute('aria-invalid', 'true'); err.textContent = `Write the pages like 1-3, 5 (this file has ${f.n}).`; err.hidden = false; return; }
    inp.removeAttribute('aria-invalid'); err.hidden = true;
    snap(`pages of ${f.name}`); f.range = inp.value.trim();
    // the file's pages, in the order asked for, where its first page was
    const at = st.tiles.findIndex((t) => t.fid === f.id); const old = new Map(st.tiles.filter((t) => t.fid === f.id).map((t) => [t.i, t]));
    st.tiles = st.tiles.filter((t) => t.fid !== f.id);
    st.tiles.splice(at < 0 ? st.tiles.length : at, 0, ...keep.map((i) => old.get(i) || { key: st.nextKey++, fid: f.id, i, rot: 0 }));
    st.sel.clear(); draw(); status(`${f.name}: ${keep.length} of ${f.n} pages`);
  });

  // ---------- the pages: thumbnails, choosing, order, turn, remove ----------
  const seen = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { seen.unobserve(e.target); paint(e.target); } }), { root: null, rootMargin: '300px' });
  async function paint(tile) {
    const t = st.tiles.find((x) => x.key === +tile.dataset.key); const f = t && fileOf(t.fid); if (!f) return;
    try {
      const page = await f.doc.getPage(t.i + 1); const vp0 = page.getViewport({ scale: 1 }); const vp = page.getViewport({ scale: (THUMB * 2) / vp0.width });
      const cv = document.createElement('canvas'); cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
      await page.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
      t.ar = vp0.width / vp0.height; shape(tile, t);
      tile.querySelector('.mg-thumb').replaceChildren(cv);
    } catch { /* a page that will not draw keeps its blank card */ }
  }
  // the thumbnail's box follows the page (a landscape slide gets a landscape box), turned or not
  const shape = (tile, t) => { const th = tile.querySelector('.mg-thumb'); const ar = t.ar || 1 / 1.414; th.style.aspectRatio = String(t.rot % 180 ? 1 / ar : ar); th.style.setProperty('--rot', `${t.rot}deg`); th.toggleAttribute('data-quarter', t.rot % 180 !== 0); th.style.setProperty('--fit', String(t.rot % 180 ? Math.min(ar, 1 / ar) : 1)); };
  const selected = () => st.tiles.filter((t) => st.sel.has(t.key));
  function draw() {
    drawList();
    const many = st.tiles.length; const several = new Set(st.tiles.map((t) => t.fid)).size > 1;
    st.sel.forEach((k) => { if (!st.tiles.some((t) => t.key === k)) st.sel.delete(k); });
    st.focus = Math.min(st.focus, Math.max(0, many - 1));
    $('#mgCount').textContent = many ? `(${many})` : '';
    const jump = $('#mgJump'); jump.hidden = !st.files.length; jump.textContent = `${st.files.length} file${st.files.length === 1 ? '' : 's'} · page ranges`;
    ['#mgSave', '#mgPrint', '#mgClear', '#mgEdit'].forEach((s) => { if ($(s)) $(s).disabled = !many; });
    $('#mgUndo').disabled = !st.undo.length;
    $('#mgEmpty').hidden = !!many; grid.hidden = !many;
    grid.replaceChildren(...st.tiles.map((t, k) => {
      const f = fileOf(t.fid); const el = document.createElement('figure'); el.className = 'mg-tile'; el.dataset.key = t.key; el.draggable = true;
      el.setAttribute('role', 'option'); el.setAttribute('aria-selected', String(st.sel.has(t.key))); el.tabIndex = k === st.focus ? 0 : -1;
      el.setAttribute('aria-label', `Page ${k + 1}: ${f.name} page ${t.i + 1}${t.rot ? `, turned ${t.rot}°` : ''}`);
      el.innerHTML = `<div class="mg-thumb" aria-hidden="true"></div><figcaption aria-hidden="true"><b>${k + 1}</b> <span title="${esc(f.name)}">${several ? `${esc(f.name.replace(/\.pdf$/i, ''))} · ` : ''}p.${t.i + 1}</span></figcaption>`;
      shape(el, t); seen.observe(el); return el;
    }));
    const n = st.sel.size; $('#mgSelbar').hidden = !n;
    $('#mgSelcount').textContent = n ? `${n} page${n === 1 ? '' : 's'} chosen` : '';
  }
  const tileAt = (k) => grid.children[k];
  function focusTile(k, opts = {}) { st.focus = Math.max(0, Math.min(st.tiles.length - 1, k)); [...grid.children].forEach((c, i) => { c.tabIndex = i === st.focus ? 0 : -1; }); tileAt(st.focus)?.focus(opts); }
  function choose(k, { range = false, only = false } = {}) {
    const key = st.tiles[k].key;
    if (range && st.anchor != null) {
      const a = st.tiles.findIndex((t) => t.key === st.anchor); const [lo, hi] = a < k ? [a, k] : [k, a];
      for (let i = lo; i <= hi; i++) st.sel.add(st.tiles[i].key);
    } else if (only) { st.sel.clear(); st.sel.add(key); st.anchor = key; } else { if (st.sel.has(key)) st.sel.delete(key); else st.sel.add(key); st.anchor = key; }
    st.focus = k; draw(); tileAt(k)?.focus({ preventScroll: true });
  }
  let lastPointer = 'mouse'; grid.addEventListener('pointerdown', (e) => { lastPointer = e.pointerType; });
  grid.addEventListener('click', (e) => {
    const el = e.target.closest('.mg-tile'); if (!el) return; const k = [...grid.children].indexOf(el);
    // a mouse click chooses that page only (Ctrl/⌘ adds, Shift a run), as in a file list; a finger or pen tap adds
    choose(k, { range: e.shiftKey, only: !e.shiftKey && !(e.ctrlKey || e.metaKey) && lastPointer === 'mouse' });
  });
  // the chosen pages: move one place earlier or later, turn, remove
  function act(a) {
    const chosen = selected(); if (!chosen.length) return;
    if (a === 'none') { st.sel.clear(); draw(); focusTile(st.focus); return; }
    if (a === 'save') { saveChosen(chosen); return; }
    if (a === 'turn') { snap('turning pages'); chosen.forEach((t) => { t.rot = (t.rot + 90) % 360; }); draw(); focusTile(st.focus); status(`${chosen.length} page${chosen.length === 1 ? '' : 's'} turned`); return; }
    if (a === 'del') {
      snap(`removing ${chosen.length} page${chosen.length === 1 ? '' : 's'}`);
      st.tiles = st.tiles.filter((t) => !st.sel.has(t.key)); st.sel.clear(); draw(); focusTile(st.focus);
      status(`${chosen.length} page${chosen.length === 1 ? '' : 's'} removed · Undo puts ${chosen.length === 1 ? 'it' : 'them'} back`); return;
    }
    if (a === 'to') {
      const to = Math.round(+$('#mgTo').value); if (!(to >= 1)) { $('#mgTo').focus(); return; }
      snap('moving pages'); const rest = st.tiles.filter((t) => !st.sel.has(t.key)); const at = Math.min(to - 1, rest.length);
      rest.splice(at, 0, ...chosen); st.tiles = rest; draw(); focusTile(at); status(`Moved to page ${at + 1}`); return;
    }
    const d = a === 'left' ? -1 : 1; const idx = st.tiles.map((t, i) => (st.sel.has(t.key) ? i : -1)).filter((i) => i >= 0);
    if ((d < 0 && idx[0] === 0) || (d > 0 && idx.at(-1) === st.tiles.length - 1)) return;
    snap('moving pages');
    for (const i of d < 0 ? idx : idx.reverse()) [st.tiles[i], st.tiles[i + d]] = [st.tiles[i + d], st.tiles[i]];
    draw(); const first = st.tiles.findIndex((t) => st.sel.has(t.key)); focusTile(d < 0 ? first : st.tiles.findLastIndex((t) => st.sel.has(t.key)));
    status(`Moved to page ${first + 1}`);
  }
  $('#mgSelbar').addEventListener('click', (e) => { const b = e.target.closest('button[data-act]'); if (b) act(b.dataset.act); });
  $('#mgTo').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); act('to'); } });
  grid.addEventListener('keydown', (e) => {
    const mod = e.ctrlKey || e.metaKey; const k = st.focus; const cols = Math.max(1, Math.round(grid.clientWidth / (tileAt(0)?.offsetWidth || 150)));
    const go = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols, Home: -Infinity, End: Infinity }[e.key];
    if (mod && (e.key === 'ArrowLeft' || e.key === 'ArrowUp' || e.key === 'ArrowRight' || e.key === 'ArrowDown')) { e.preventDefault(); if (!st.sel.size) choose(k, { only: true }); act(e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? 'left' : 'right'); return; }
    if (go != null) { e.preventDefault(); const to = Math.max(0, Math.min(st.tiles.length - 1, k + (Number.isFinite(go) ? go : go < 0 ? -k : st.tiles.length))); if (e.shiftKey) choose(to, { range: true }); else focusTile(to); return; }
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); choose(k); return; }
    if ((e.key === 'r' || e.key === 'R') && !mod) { e.preventDefault(); if (!st.sel.size) choose(k, { only: true }); act('turn'); return; }
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); if (!st.sel.size) choose(k, { only: true }); act('del'); return; }
    if (e.key === 'Escape' && st.sel.size) { e.preventDefault(); act('none'); return; }
    if (mod && e.key.toLowerCase() === 'a') { e.preventDefault(); st.tiles.forEach((t) => st.sel.add(t.key)); draw(); focusTile(k); }
  });
  root.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && !e.target.closest('input')) { e.preventDefault(); undo(); } });
  // dragging a page (and the other chosen pages with it) to a new place
  let dragKey = null;
  grid.addEventListener('dragstart', (e) => { const el = e.target.closest('.mg-tile'); if (!el) return; dragKey = +el.dataset.key; el.classList.add('mg-dragging'); e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(dragKey)); });
  grid.addEventListener('dragend', () => { dragKey = null; grid.querySelectorAll('.mg-dragging, .mg-over').forEach((x) => x.classList.remove('mg-dragging', 'mg-over')); });
  grid.addEventListener('dragover', (e) => { if (dragKey == null) return; e.preventDefault(); e.stopPropagation(); grid.querySelectorAll('.mg-over').forEach((x) => x.classList.remove('mg-over')); e.target.closest('.mg-tile')?.classList.add('mg-over'); });
  grid.addEventListener('drop', (e) => {
    if (dragKey == null) return; e.preventDefault(); e.stopPropagation();
    const target = e.target.closest('.mg-tile'); const toKey = target ? +target.dataset.key : null;
    const moving = st.sel.has(dragKey) ? selected() : st.tiles.filter((t) => t.key === dragKey);
    if (moving.some((t) => t.key === toKey)) { dragKey = null; return; }
    snap('moving pages');
    st.tiles = st.tiles.filter((t) => !moving.includes(t)); const at = toKey == null ? st.tiles.length : st.tiles.findIndex((t) => t.key === toKey);
    st.tiles.splice(at, 0, ...moving); dragKey = null; draw(); status(`Moved to page ${at + 1}`);
  });
  $('#mgClear').onclick = async () => {
    if (st.tiles.length > 10 && !(await noticeBox('Clear all pages?', `<p>${st.files.length} file${st.files.length === 1 ? '' : 's'} and ${st.tiles.length} pages come off the list. Undo puts them back.</p>`, [{ v: false, label: 'Keep them' }, { v: true, label: 'Clear', primary: true }], { none: false }))) return;
    snap('clearing'); st.files = []; st.tiles = []; st.sel.clear(); draw(); status('Cleared · Undo puts the files back');
  };

  // ---------- the options for saving ----------
  const show = (id, on) => { $(id).hidden = !on; };
  function syncOpts() {
    const sp = $('#mgSplit').value;
    show('#mgRangesBox', sp === 'ranges'); show('#mgEveryBox', sp === 'every'); show('#mgSplitHelp', sp !== 'one');
    show('#mgNumBox', $('#mgNum').checked); show('#mgShrinkBox', $('#mgShrink').checked);
    $('#mgShrinkWarn').classList.toggle('mg-warn-all', $('#mgShrinkWhich').value === 'all');
    $('#mgSave').textContent = sp === 'one' ? 'Download PDF' : 'Download PDFs';
    if (sp !== 'ranges') clearErr('#mgSplitErr', '#mgRanges');
  }
  ['#mgSplit', '#mgNum', '#mgShrink', '#mgShrinkWhich'].forEach((s) => $(s).addEventListener('change', syncOpts));
  const showErr = (id, field, text) => { $(id).textContent = text; $(id).hidden = false; $(field).setAttribute('aria-invalid', 'true'); $(field).focus(); };
  function clearErr(id, field) { $(id).hidden = true; $(field).removeAttribute('aria-invalid'); }
  ['#mgRanges', '#mgEvery'].forEach((s) => $(s).addEventListener('input', () => clearErr('#mgSplitErr', s)));
  $('#mgNumSkip').addEventListener('input', () => clearErr('#mgNumErr', '#mgNumSkip'));
  // The options as set: { num, shrink } (false when off), or null after showing what to put right.
  function opts() {
    let num = false;
    if ($('#mgNum').checked) {
      const skipText = $('#mgNumSkip').value.trim(); const skip = skipText ? parseRange(skipText, st.tiles.length) : [];
      if (!skip) { showErr('#mgNumErr', '#mgNumSkip', `Write the pages like 1 or 1-2 (there are ${st.tiles.length}).`); return null; }
      const start = Math.round(+$('#mgNumStart').value); const sz = Math.round(+$('#mgNumSize').value);
      num = { format: $('#mgNumFmt').value, place: $('#mgNumPos').value, font: $('#mgNumFont').value,
        start: $('#mgNumStart').value !== '' && start >= 0 ? start : 1, size: sz >= 6 && sz <= 36 ? sz : 16,
        skipKeys: new Set(skip.map((i) => st.tiles[i].key)) };
    }
    const shrink = $('#mgShrink').checked && { which: $('#mgShrinkWhich').value, ...SHRINK[$('#mgShrinkQ').value] };
    return { num, shrink };
  }
  // The files to save: { groups: [[tile…]…], names } or null after showing what to put right.
  function plan() {
    const sp = $('#mgSplit').value; const p = splitPlan(sp, st.tiles.length, { ranges: $('#mgRanges').value, every: $('#mgEvery').value });
    if (p.error) { showErr('#mgSplitErr', sp === 'every' ? '#mgEvery' : '#mgRanges', p.error); return null; }
    const base = outName().replace(/\.pdf$/i, '');
    return { groups: p.groups.map((g) => g.map((i) => st.tiles[i])), names: p.groups.length > 1 ? p.groups.map((g) => `${base} (pages ${pagesLabel(g)}).pdf`) : [outName()] };
  }
  // The page number and smaller-scan choices are kept in this browser (not whether they are on).
  const KEEP = ['#mgNumFmt', '#mgNumPos', '#mgNumSize', '#mgNumFont', '#mgShrinkWhich', '#mgShrinkQ']; const keepKey = 'mg-options';
  try {
    const kept = JSON.parse(localStorage.getItem(keepKey) || '{}');
    KEEP.forEach((s) => { const el = $(s); const v = kept[s.slice(1)]; if (v == null) return; if (el.tagName !== 'SELECT' || [...el.options].some((x) => x.value === v)) el.value = v; });
  } catch { /* nothing kept */ }
  KEEP.forEach((s) => $(s).addEventListener('change', () => {
    try { localStorage.setItem(keepKey, JSON.stringify(Object.fromEntries(KEEP.map((k) => [k.slice(1), $(k).value])))); } catch { /* not kept */ }
  }));
  syncOpts();

  // ---------- writing the PDF ----------
  // tiles -> { bytes, redrawn, notes }: the pages copied with pdf-lib (or re-drawn smaller), then numbered.
  const scans = new Map(); // `${fid}:${i}` -> is that page a scan
  // job: the progress bar of the save or print under way (Cancel stops between pages).
  let job = null;
  const STOPPED = 'Stopped. Nothing was saved.';
  const startJob = (label) => { job = progress($('#mgProg'), { label, onCancel: () => status(STOPPED) }); return job; };
  const endJob = () => { job?.done(); job = null; };
  async function build(tiles, o, say = status) {
    const [pdfjs, PDFLib] = await loadLibs();
    const out = await PDFLib.PDFDocument.create(); const src = new Map(); let redrawn = 0; let kept = 0;
    for (const f of st.files) {
      if (!tiles.some((t) => t.fid === f.id)) continue;
      try { src.set(f.id, await PDFLib.PDFDocument.load(f.bytes, { ignoreEncryption: true })); }
      catch { throw new Error(`${f.name} could not be read.`); }
    }
    for (const [k, t] of tiles.entries()) {
      if (job?.signal.aborted) throw Object.assign(new Error(STOPPED), { name: 'AbortError' });
      job?.set(k, tiles.length);
      if (k % 20 === 0) { say(`Writing page ${k + 1} of ${tiles.length}…`); job?.set(k, tiles.length, `Writing page ${k + 1} of ${tiles.length}…`); }
      if (o.shrink) {
        const page = await fileOf(t.fid).doc.getPage(t.i + 1); const key = `${t.fid}:${t.i}`;
        if (o.shrink.which === 'scan' && !scans.has(key)) scans.set(key, await isScan(page, pdfjs.OPS));
        if (o.shrink.which === 'all' || scans.get(key)) {
          say(`Re-drawing page ${k + 1} of ${tiles.length}…`); job?.set(k, tiles.length, `Re-drawing page ${k + 1} of ${tiles.length}…`);
          // a page that is already a small scan can come out larger: weigh both and keep the smaller
          const jpg = await pageJpeg(page, o.shrink);
          const one = await PDFLib.PDFDocument.create(); const [cp] = await one.copyPages(src.get(t.fid), [t.i]); one.addPage(cp);
          if (jpg.bytes.length < (await one.save()).length) {
            const pg = await placeJpeg(out, jpg); pg.setRotation(PDFLib.degrees((page.rotate + t.rot) % 360)); redrawn++;
            continue;
          }
          kept++;
        }
      }
      const [pg] = await out.copyPages(src.get(t.fid), [t.i]);
      if (t.rot) pg.setRotation(PDFLib.degrees((pg.getRotation().angle + t.rot) % 360));
      out.addPage(pg);
    }
    let notes = [];
    if (o.num) {
      say('Adding page numbers…');
      const skip = new Set(tiles.map((t, k) => (o.num.skipKeys.has(t.key) ? k : -1)).filter((k) => k >= 0));
      notes = await addPageNumbers(out, PDFLib, { ...o.num, skip });
    }
    out.setProducer('TUSU Finance Team Tools');
    return { bytes: await out.save(), redrawn, kept, notes };
  }
  const outName = () => { const n = ($('#mgName').value.trim() || 'merged').replace(/[\\/:*?"<>|]/g, '_'); return /\.pdf$/i.test(n) ? n : `${n}.pdf`; };
  // Chrome and Edge ask where to save (Save as) before the work starts; elsewhere the file downloads under its name.
  async function saveAs(name, zip, make) {
    let handle = null;
    if (window.showSaveFilePicker) {
      const types = zip ? [{ description: 'ZIP', accept: { 'application/zip': ['.zip'] } }] : [{ description: 'PDF', accept: { 'application/pdf': ['.pdf'] } }];
      try { handle = await window.showSaveFilePicker({ suggestedName: name, types }); }
      catch (err) { if (err.name === 'AbortError') return; handle = null; }
    }
    startJob('Saving');
    try {
      const { bytes, what, was = 0 } = await make(); if (job?.signal.aborted) return; const sz = `${was ? `${size(was)} → ` : ''}${size(bytes.length)}`;
      if (handle) { const w = await handle.createWritable(); await w.write(bytes); await w.close(); status(`Saved ${handle.name} (${what}, ${sz})`); }
      else { download(bytes, name, zip ? 'application/zip' : 'application/pdf'); status(`${name} downloaded (${what}, ${sz})`); }
    } catch (err) { if (err.name !== 'AbortError') status(err.message); } finally { endJob(); }
  }
  // What else to say after saving: pages re-drawn, numbers' font notes.
  const extra = (o, rs) => {
    const r = rs.reduce((s, x) => s + x.redrawn, 0); const kept = rs.reduce((s, x) => s + x.kept, 0); const notes = [...new Set(rs.flatMap((x) => x.notes))];
    const shrunk = r ? `${r} page${r === 1 ? '' : 's'} re-drawn smaller` : kept ? '' : 'no scanned pages found, so nothing was re-drawn';
    const keptNote = kept ? `${kept} page${kept === 1 ? ' was' : 's were'} already small, so ${kept === 1 ? 'it was' : 'they were'} kept as ${kept === 1 ? 'it was' : 'they were'}` : '';
    return [o.shrink ? shrunk : '', o.shrink ? keptNote : '', ...notes].filter(Boolean).map((x) => ` · ${x}`).join('');
  };
  // The files' size before, for "4.2 MB → 1.1 MB" when scans are made smaller and every page is saved.
  const before = (o) => (o.shrink ? st.files.filter((f) => st.tiles.some((t) => t.fid === f.id)).reduce((s, f) => s + f.bytes.byteLength, 0) : 0);
  $('#mgSave').onclick = async () => {
    const o = opts(); if (!o) return; const p = plan(); if (!p) return;
    const zip = p.groups.length > 1;
    await saveAs(zip ? outName().replace(/\.pdf$/i, '.zip') : outName(), zip, async () => {
      const rs = [];
      for (const [k, g] of p.groups.entries()) rs.push(await build(g, o, zip ? (t) => status(`File ${k + 1} of ${p.groups.length}: ${t}`) : status));
      if (!zip) return { bytes: rs[0].bytes, what: `${st.tiles.length} pages${extra(o, rs)}`, was: before(o) };
      const JSZip = await jszip(); const z = new JSZip(); rs.forEach((r, k) => z.file(p.names[k], r.bytes));
      status('Putting the files in one ZIP…');
      return { bytes: await z.generateAsync({ type: 'uint8array' }), what: `${rs.length} PDFs${extra(o, rs)}` };
    });
  };
  // Download these: the chosen pages, in their order, as one PDF (with the numbers and smaller scans if those are on).
  async function saveChosen(chosen) {
    const o = opts(); if (!o) return;
    const idx = chosen.map((t) => st.tiles.indexOf(t)).sort((a, b) => a - b); const tiles = idx.map((i) => st.tiles[i]);
    await saveAs(`${outName().replace(/\.pdf$/i, '')} (pages ${pagesLabel(idx)}).pdf`, false, async () => {
      const r = await build(tiles, o); return { bytes: r.bytes, what: `${tiles.length} page${tiles.length === 1 ? '' : 's'}${extra(o, [r])}` };
    });
  }
  $('#mgEdit')?.addEventListener('click', async () => {
    const o = opts(); if (!o) return; startJob('Making the PDF');
    try { const { bytes } = await build(st.tiles, o); if (job?.signal.aborted) return; await openIn('pdf', new File([bytes], outName(), { type: 'application/pdf' })); }
    catch (err) { if (err.name !== 'AbortError') status(err.message); } finally { endJob(); }
  });
  $('#mgPrint').onclick = async () => {
    // The tab opens on the tap (Safari blocks one opened later); the PDF loads in it, where Print is a tap away.
    const o = opts(); if (!o) return;
    const w = window.open('', '_blank'); startJob('Making the PDF to print');
    try {
      const { bytes } = await build(st.tiles, o); const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
      if (w) { w.location.href = url; status('The PDF is open in a new tab: print it from there.'); }
      else { download(bytes, outName(), 'application/pdf'); status('Pop-ups are blocked: the PDF was downloaded instead; print it from there.'); }
      setTimeout(() => URL.revokeObjectURL(url), 10 * 60 * 1000);
    } catch (err) { w?.close(); if (err.name !== 'AbortError') status(err.message); } finally { endJob(); }
  };
  draw();
  return { addFiles };
}
