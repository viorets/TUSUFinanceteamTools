// Receipt pack: receipts (phone photos and PDFs) → one numbered evidence PDF and an Excel register.
// Each receipt is a row: its pages, and the date, vendor, amount and note the reviewer types or confirms. "Read the
// receipts" reads each receipt's text (the PDF's own text, else OCR on this device) and suggests the total and the
// date, each with the line it came from; a suggestion is marked until the reviewer confirms it or types over it.
// Nothing leaves the device.
import { loadLibs } from './pdf-markup.js';
import { imageDoc } from './image-page.js';
import { addPageNumbers } from './pdf-pages.js';
import { parseNumber, formatNumber } from './numbers.js';
import { suggestTotal, suggestDate, datesIn, linesOf } from './receipt-read.js';
import { xlsx } from './libs.js';
import { BI, askBox, noticeBox, openCard, progress } from './view-tools.js';

const GRIP = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg>';
const ACCEPT = ['.pdf', '.png', '.jpg', '.jpeg', 'application/pdf', 'image/png', 'image/jpeg'];
const WHAT = 'PDFs and PNG or JPG photos';
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const isPdf = (f) => /\.pdf$/i.test(f.name) || f.type === 'application/pdf';
const A4 = [595.28, 841.89]; const MARGIN = 36; const PHOTO_SIDE = 2000; // longest side of a photo in the PDF, pixels
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const showIso = (v) => { const [y, m, d] = v.split('-').map(Number); return `${d} ${MONTHS[m - 1]} ${y}`; };
const ICON = '<svg class="ed-ic" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 2h12v20l-2-1.5L14 22l-2-1.5L10 22l-2-1.5L6 22z"/><path d="M9 7h6M9 11h6M9 15h4"/></svg>';
const RI = {
  up: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 15 6-6 6 6"/></svg>',
  down: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>',
  rot: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M21 12a9 9 0 1 1-3-6.7L21 8"/><path d="M21 3v5h-5"/></svg>',
  del: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>',
};

/** The tool in `root` (#receiptsTool). opts: { download(data, name, mime), jszip() }. Returns { addFiles(files) }. */
export function openReceiptPack(root, { download, jszip }) {
  // files: { id, name, pdf (bool), bytes, doc (pdf.js or imageDoc) }. receipts: { id, pages: [{ f, i, rot }], date,
  // vendor, amount, note, sug: { date, amount } (the suggestion, or { why }), ok: { date, amount } (confirmed) }.
  const st = { files: [], receipts: [], next: 1, busy: false };
  const $ = (s) => root.querySelector(s);
  root.innerHTML = `
    <div class="sidebar bt-side">
      <input type="file" id="rpFiles" accept="${ACCEPT.join(',')}" multiple hidden>
      <div class="control-group"><span class="bt-label">Receipts</span>
        <button type="button" class="gc-btn bt-add" id="rpAdd">${BI.add}<span>Add receipts</span></button>
        <p class="help-text">Photos and PDFs. Or drop them on this page. Each file is one receipt; a PDF with one receipt a page can be split.</p></div>
      <div class="control-group"><span class="bt-label">Suggestions</span>
        <button type="button" class="gc-btn gc-primary rp-main" id="rpRead" disabled>Read the receipts</button>
        <p class="help-text">Reads each receipt on this device and suggests its total and date, with the line it came from. Check each one: a suggestion is outlined until you confirm it or type over it.</p></div>
      <div class="control-group"><label for="rpName">File name</label><input type="text" id="rpName" value="receipt pack" autocomplete="off" maxlength="120"></div>
      <div class="control-group"><span class="bt-label">Download</span>
        <button type="button" class="gc-btn gc-primary rp-main" id="rpBoth" disabled>Evidence PDF and register (ZIP)</button>
        <div class="rp-two"><button type="button" class="gc-btn gc-quiet" id="rpPdf" disabled>Evidence PDF</button><button type="button" class="gc-btn gc-quiet" id="rpXlsx" disabled>Register (.xlsx)</button></div>
        <p class="help-text">The PDF has the receipts in this order, with page numbers. The register lists each receipt with its pages in that PDF, and adds up the amounts.</p></div>
      <div class="mg-prog" id="rpProg" hidden></div>
      <p class="gc-status bt-status" id="rpStatus" role="status"></p>
    </div>
    <div class="main-content bt-main">
      <div class="gc-bar"><h2 class="gc-h">Receipts <span class="bt-count" id="rpCount"></span></h2>
        <button type="button" class="gc-btn gc-quiet" id="rpClear" disabled>Clear</button></div>
      <div id="rpCard"></div>
      <ol class="rp-list" id="rpList" aria-label="Receipts"></ol>
      <p class="rp-sum" id="rpSum" hidden></p>
    </div>`;
  const say = (t) => { $('#rpStatus').textContent = t; };
  const pics = new WeakMap(); // page → its drawn thumbnail

  openCard($('#rpCard'), { icon: ICON, title: 'Make a receipt pack', heading: 'h3',
    text: 'Put receipt photos and PDFs in order, type or confirm each date and amount, then download one numbered evidence PDF and an Excel register that adds them up.',
    accept: ACCEPT, what: WHAT, multiple: true, limit: 'PDF, PNG or JPG · several at once · the files stay on this device',
    zone: root, onFiles: (fs) => addFiles(fs) });
  $('#rpAdd').onclick = () => $('#rpFiles').click();
  $('#rpFiles').addEventListener('change', (e) => { const fs = [...e.target.files]; e.target.value = ''; if (fs.length) addFiles(fs); });

  async function addFiles(fs) {
    const ok = fs.filter((f) => ACCEPT.some((a) => (a.startsWith('.') ? f.name.toLowerCase().endsWith(a) : f.type === a)));
    const bad = fs.length - ok.length;
    let pdfjs = null; const added = [];
    for (const f of ok) {
      try {
        const bytes = new Uint8Array(await f.arrayBuffer()); const pdf = isPdf(f);
        if (pdf && !pdfjs) [pdfjs] = await loadLibs();
        const doc = pdf ? await pdfjs.getDocument({ data: bytes.slice() }).promise : await imageDoc(f);
        const file = { id: st.next++, name: f.name, pdf, bytes, doc };
        st.files.push(file);
        st.receipts.push(blank(Array.from({ length: doc.numPages }, (_, i) => ({ f: file, i, rot: 0 }))));
        added.push(f.name);
      } catch (err) { console.warn(err); say(`${f.name} could not be opened: ${err.message}`); }
    }
    draw();
    if (added.length) say(`${added.length} receipt${added.length > 1 ? 's' : ''} added${bad ? `; ${bad} file${bad > 1 ? 's' : ''} skipped (only ${WHAT})` : ''}. Press Read the receipts for suggestions, or type the values.`);
    else if (bad) say(`Only ${WHAT} can be added.`);
  }
  const blank = (pages) => ({ id: st.next++, pages, date: '', vendor: '', amount: '', note: '', sug: {}, ok: {} });

  // ---------- the list ----------
  const drawn = new WeakMap(); // page → a promise of its drawing, unturned
  const source = (p) => {
    if (!drawn.has(p)) drawn.set(p, (async () => {
      const page = await p.f.doc.getPage(p.i + 1); const vp1 = page.getViewport({ scale: 1 });
      const k = 220 / Math.max(vp1.width, vp1.height); const vp = page.getViewport({ scale: k * (devicePixelRatio || 1) });
      const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
      const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
      try { await page.render({ canvasContext: ctx, viewport: vp }).promise; } catch { /* a page that will not draw keeps its white paper */ }
      return c;
    })());
    return drawn.get(p);
  };
  async function thumb(p, cv) { // the page's drawing, turned as the reviewer turned it
    const src = await source(p); const q = p.rot % 180;
    cv.width = q ? src.height : src.width; cv.height = q ? src.width : src.height;
    const ctx = cv.getContext('2d'); ctx.translate(cv.width / 2, cv.height / 2); ctx.rotate((p.rot * Math.PI) / 180); ctx.drawImage(src, -src.width / 2, -src.height / 2);
  }
  function draw() {
    const n = st.receipts.length;
    $('#rpCard').hidden = n > 0; $('#rpCount').textContent = n ? `(${n})` : '';
    ['#rpRead', '#rpBoth', '#rpPdf', '#rpXlsx', '#rpClear'].forEach((s) => { $(s).disabled = !n || st.busy; });
    let page = 1;
    $('#rpList').innerHTML = st.receipts.map((r, k) => {
      const first = page; page += r.pages.length; const pages = r.pages.length > 1 ? `pages ${first}–${page - 1}` : `page ${first}`;
      const names = [...new Set(r.pages.map((p) => p.f.name))].join(', ');
      return `<li class="rp-row" data-id="${r.id}">
        <div class="rp-pics">${r.pages.map((p, j) => `<button type="button" class="rp-view" data-view="${j}" aria-label="Receipt ${k + 1}, page ${j + 1}: view larger" title="View larger"><canvas class="rp-pic" data-j="${j}" aria-hidden="true"></canvas></button>`).join('')}</div>
        <div class="rp-body">
          <div class="rp-head"><b>Receipt ${k + 1}</b><span class="rp-meta">${esc(names)} · ${pages} in the PDF</span>
            <span class="rp-acts">
              ${n > 1 ? `<button type="button" class="bt-ic rp-grip" data-act="grip" aria-label="Drag to move receipt ${k + 1}; or use Move up and Move down" title="Drag to move">${GRIP}</button>` : ''}
              <button type="button" class="bt-ic" data-act="up" aria-label="Move receipt ${k + 1} up" title="Move up"${k ? '' : ' disabled'}>${RI.up}</button>
              <button type="button" class="bt-ic" data-act="down" aria-label="Move receipt ${k + 1} down" title="Move down"${k < n - 1 ? '' : ' disabled'}>${RI.down}</button>
              <button type="button" class="bt-ic" data-act="rot" aria-label="Turn receipt ${k + 1} a quarter turn" title="Turn a quarter turn">${RI.rot}</button>
              <button type="button" class="bt-ic" data-act="del" aria-label="Remove receipt ${k + 1}" title="Remove">${RI.del}</button>
            </span></div>
          ${r.pages.length > 1 || k ? `<div class="rp-more">${r.pages.length > 1 ? `<button type="button" class="gc-btn gc-quiet rp-split" data-act="split">One receipt per page (${r.pages.length})</button>` : ''}${k ? `<button type="button" class="gc-btn gc-quiet rp-split" data-act="join" title="This receipt's pages go to the end of receipt ${k}">Join to receipt ${k}</button>` : ''}</div>` : ''}
          <div class="rp-fields">
            ${field(r, 'date', 'Date', 'e.g. 07/12/2569')}
            ${field(r, 'vendor', 'Vendor', 'Shop or company')}
            ${field(r, 'amount', 'Amount (฿)', '0.00')}
            ${field(r, 'note', 'Note', 'What it was for')}
          </div></div></li>`;
    }).join('');
    $('#rpList').querySelectorAll('.rp-row').forEach((li) => { // each page is drawn once, then moved with its row
      const r = st.receipts.find((x) => x.id === +li.dataset.id);
      li.querySelectorAll('.rp-pic').forEach((cv) => {
        const p = r.pages[+cv.dataset.j]; const had = pics.get(p);
        if (had && had.dataset.rot === String(p.rot)) cv.replaceWith(had); else { cv.dataset.rot = String(p.rot); pics.set(p, cv); thumb(p, cv); }
      });
    });
    sum();
  }
  function field(r, key, label, ph) {
    const id = `rp-${r.id}-${key}`; const s = r.sug[key]; const open = s && !s.why && !r.ok[key];
    const hint = key === 'date' && r.date ? dateHint(r.date) : key === 'amount' && r.amount && parseNumber(r.amount) == null ? '<span class="rp-bad">Not a number</span>' : '';
    return `<div class="rp-f"><label for="${id}">${label}</label>
      <input type="text" id="${id}" data-key="${key}" value="${esc(r[key])}" placeholder="${ph}" autocomplete="off"${key === 'amount' ? ' inputmode="decimal"' : ''}${open ? ' class="rp-sug" aria-describedby="' + id + '-s"' : ''}>
      ${open ? `<span class="rp-from" id="${id}-s">Suggested from “${esc(s.line)}”${s.page ? ` (page ${s.page})` : ''} <button type="button" class="rp-ok" data-ok="${key}">Confirm</button></span>` : ''}
      ${s?.why && !r[key] ? `<span class="rp-from rp-none">Not suggested: ${esc(s.why)}</span>` : ''}
      <span class="rp-hint">${hint}</span></div>`;
  }
  const dateHint = (text) => { const d = datesIn(text)[0]; return d ? `= ${showIso(d.iso)}` : '<span class="rp-bad">Not a date this tool reads; it goes in the register as written</span>'; };
  function sum() {
    const n = st.receipts.length; const el = $('#rpSum'); el.hidden = !n; if (!n) return;
    const amounts = st.receipts.map((r) => parseNumber(r.amount)); const total = amounts.reduce((t, v) => t + (v || 0), 0);
    const missing = amounts.filter((v) => v == null).length; const open = unconfirmed();
    el.textContent = `Total ${formatNumber(total)} ฿ · ${n} receipt${n > 1 ? 's' : ''}${missing ? ` · ${missing} without an amount` : ''}${open ? ` · ${open} suggestion${open > 1 ? 's' : ''} to confirm` : ''}`;
  }
  const unconfirmed = () => st.receipts.reduce((t, r) => t + ['date', 'amount'].filter((k) => r.sug[k] && !r.sug[k].why && !r.ok[k]).length, 0);

  $('#rpList').addEventListener('input', (e) => {
    const inp = e.target.closest('input[data-key]'); if (!inp) return;
    const r = st.receipts.find((x) => x.id === +inp.closest('.rp-row').dataset.id); const key = inp.dataset.key;
    r[key] = inp.value; if (r.sug[key] && !r.sug[key].why) { r.ok[key] = true; inp.classList.remove('rp-sug'); inp.removeAttribute('aria-describedby'); inp.parentElement.querySelector('.rp-from')?.remove(); }
    const hint = inp.parentElement.querySelector('.rp-hint');
    if (key === 'date') hint.innerHTML = r.date ? dateHint(r.date) : '';
    if (key === 'amount') hint.innerHTML = r.amount && parseNumber(r.amount) == null ? '<span class="rp-bad">Not a number</span>' : '';
    sum();
  });
  $('#rpList').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || st.busy) return;
    const li = b.closest('.rp-row'); const k = st.receipts.findIndex((x) => x.id === +li.dataset.id); const r = st.receipts[k];
    if (b.dataset.ok) { r.ok[b.dataset.ok] = true; draw(); focusField(r, b.dataset.ok); return; }
    if (b.dataset.view) { view(r, k, +b.dataset.view); return; }
    const act = b.dataset.act; const R = st.receipts;
    if (act === 'up' && k > 0) [R[k - 1], R[k]] = [R[k], R[k - 1]];
    if (act === 'down' && k < R.length - 1) [R[k + 1], R[k]] = [R[k], R[k + 1]];
    if (act === 'rot') r.pages.forEach((p) => { p.rot = (p.rot + 90) % 360; });
    if (act === 'del') R.splice(k, 1);
    if (act === 'split') R.splice(k, 1, ...r.pages.map((p, j) => (j ? blank([p]) : { ...r, pages: [p] })));
    if (act === 'join' && k > 0) { R[k - 1].pages.push(...r.pages); R.splice(k, 1); }
    draw();
    const moved = { up: k - 1, down: k + 1 }[act];
    if (moved != null) { root.querySelectorAll('.rp-row')[moved]?.querySelector(`[data-act="${act}"]:not(:disabled)`)?.focus(); say(`Receipt moved to position ${moved + 1}.`); }
    else if (act === 'rot') root.querySelectorAll('.rp-row')[k]?.querySelector('[data-act="rot"]')?.focus();
  });
  // Dragging a receipt by its grip (mouse, finger or pencil): the row follows, a line shows where it will go.
  let drag = null;
  const list = $('#rpList');
  const others = () => [...list.children].filter((x) => x !== drag.li);
  const clearMarks = () => list.querySelectorAll('.rp-before, .rp-after').forEach((x) => x.classList.remove('rp-before', 'rp-after'));
  list.addEventListener('pointerdown', (e) => {
    const g = e.target.closest('.rp-grip'); if (!g || st.busy || e.button > 0) return;
    e.preventDefault(); const li = g.closest('.rp-row'); const rows = [...list.children];
    const top = (x) => x.getBoundingClientRect().top + scrollY;
    drag = { li, g, id: e.pointerId, from: rows.indexOf(li), to: rows.indexOf(li), y0: e.clientY + scrollY, mids: null };
    drag.mids = others().map((x) => top(x) + x.offsetHeight / 2);
    g.setPointerCapture(e.pointerId); li.classList.add('rp-dragging');
  });
  list.addEventListener('pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    if (e.clientY < 70) scrollBy(0, -14); else if (e.clientY > innerHeight - 70) scrollBy(0, 14);
    const dy = e.clientY + scrollY - drag.y0; drag.li.style.transform = `translateY(${dy}px)`;
    const y = e.clientY + scrollY; drag.to = drag.mids.filter((m) => m < y).length; // goes where the pointer is
    clearMarks(); const o = others();
    if (drag.to !== drag.from) { if (drag.to < o.length) o[drag.to].classList.add('rp-before'); else o[o.length - 1]?.classList.add('rp-after'); }
  });
  const endDrag = (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const { li, from, to } = drag; drag = null; li.style.transform = ''; li.classList.remove('rp-dragging'); clearMarks();
    if (e.type === 'pointercancel' || to === from) return;
    const [r] = st.receipts.splice(from, 1); st.receipts.splice(to, 0, r); draw();
    root.querySelectorAll('.rp-row')[to]?.querySelector('.rp-grip')?.focus(); say(`Receipt moved to position ${to + 1}.`);
  };
  list.addEventListener('pointerup', endDrag); list.addEventListener('pointercancel', endDrag);

  async function view(r, k, j) { // the page large enough to read: zoom in to check the small print, then close
    const p = r.pages[j]; const page = await p.f.doc.getPage(p.i + 1); const vp1 = page.getViewport({ scale: 1 });
    const vp = page.getViewport({ scale: 2400 / Math.max(vp1.width, vp1.height) });
    const src = document.createElement('canvas'); src.width = Math.round(vp.width); src.height = Math.round(vp.height);
    const c0 = src.getContext('2d'); c0.fillStyle = '#fff'; c0.fillRect(0, 0, src.width, src.height);
    try { await page.render({ canvasContext: c0, viewport: vp }).promise; } catch { /* white paper */ }
    const q = p.rot % 180; const c = document.createElement('canvas'); c.width = q ? src.height : src.width; c.height = q ? src.width : src.height;
    const ctx = c.getContext('2d'); ctx.translate(c.width / 2, c.height / 2); ctx.rotate((p.rot * Math.PI) / 180); ctx.drawImage(src, -src.width / 2, -src.height / 2);
    const url = c.toDataURL('image/jpeg', 0.9); src.width = src.height = c.width = c.height = 0;
    const alt = `Receipt ${k + 1}${r.pages.length > 1 ? `, page ${j + 1}` : ''}`;
    const shown = noticeBox(`Receipt ${k + 1}${r.pages.length > 1 ? `, page ${j + 1} of ${r.pages.length}` : ''}`,
      `<div class="rp-zoom" role="group" aria-label="Zoom"><button type="button" class="bt-ic" data-z="out" aria-label="Zoom out" title="Zoom out">−</button><span class="rp-zl" aria-live="polite">Fit</span><button type="button" class="bt-ic" data-z="in" aria-label="Zoom in" title="Zoom in">+</button><button type="button" class="gc-btn gc-quiet rp-fit" data-z="fit">Fit</button></div>
      <div class="rp-bigbox"><img class="rp-big" src="${url}" alt="${alt}"></div>`, [{ v: true, label: 'Close', primary: true }]);
    const box = [...document.querySelectorAll('.rp-bigbox')].pop(); const img = box?.querySelector('img');
    if (img) {
      let z = 1; let fitW = 0; const label = box.previousElementSibling.querySelector('.rp-zl');
      const set = (nz, cx = 0.5, cy = 0.5) => { // keeps the point under (cx, cy) of the box in place
        if (!fitW) fitW = img.getBoundingClientRect().width; nz = Math.min(6, Math.max(1, nz));
        const px = (box.scrollLeft + box.clientWidth * cx) / (img.offsetWidth || 1); const py = (box.scrollTop + box.clientHeight * cy) / (img.offsetHeight || 1);
        z = nz; box.classList.toggle('rp-zoomed', z > 1); img.style.width = z > 1 ? `${Math.round(fitW * z)}px` : '';
        box.scrollLeft = px * img.offsetWidth - box.clientWidth * cx; box.scrollTop = py * img.offsetHeight - box.clientHeight * cy;
        label.textContent = z > 1 ? `${Math.round(z * 100)}%` : 'Fit';
      };
      box.previousElementSibling.addEventListener('click', (e) => { const b = e.target.closest('[data-z]'); if (!b) return; const d = b.dataset.z; set(d === 'fit' ? 1 : d === 'in' ? z * 1.5 : z / 1.5); });
      img.addEventListener('dblclick', (e) => { const b = box.getBoundingClientRect(); set(z > 1 ? 1 : 2.5, (e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height); });
      box.addEventListener('wheel', (e) => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); const b = box.getBoundingClientRect(); set(z * (e.deltaY < 0 ? 1.25 : 0.8), (e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height); }, { passive: false });
    }
    await shown;
    root.querySelectorAll('.rp-row')[k]?.querySelector(`[data-view="${j}"]`)?.focus();
  }
  const focusField = (r, key) => $(`#rp-${r.id}-${key}`)?.focus();
  $('#rpClear').onclick = async () => {
    if (!await askBox('Clear the receipts?', 'Every receipt and what was typed for it is removed from this page.', { ok: 'Clear' })) return;
    st.receipts = []; st.files.forEach((f) => f.doc.destroy?.()); st.files = []; draw(); say('');
  };

  // ---------- reading: the PDF's own text, else OCR ----------
  async function rotatedDoc(p) { // a photo turned by the reviewer is read the right way up
    const { bitmap } = p.f.doc.image; const q = p.rot % 180; const c = document.createElement('canvas');
    c.width = q ? bitmap.height : bitmap.width; c.height = q ? bitmap.width : bitmap.height;
    const ctx = c.getContext('2d'); ctx.translate(c.width / 2, c.height / 2); ctx.rotate((p.rot * Math.PI) / 180); ctx.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2);
    const blob = await new Promise((res) => c.toBlob(res, 'image/png')); c.width = c.height = 0;
    return imageDoc(new File([blob], p.f.name, { type: 'image/png' }));
  }
  $('#rpRead').onclick = async () => {
    const todo = st.receipts.filter((r) => !r.ok.date || !r.ok.amount); if (!todo.length) { say('Every date and amount is confirmed already.'); return; }
    st.busy = true; draw();
    const prog = progress($('#rpProg'), { label: 'Reading', onCancel: () => say('Stopped. The receipts read so far have their suggestions.') });
    let ocrN = 0; let found = 0;
    try {
      const { ocrPage } = await import('./pdf-ocr.js');
      for (const [k, r] of todo.entries()) {
        if (prog.signal.aborted) break;
        prog.set(k, todo.length, `Receipt ${st.receipts.indexOf(r) + 1} of ${st.receipts.length}`);
        const lines = [];
        for (const [j, p] of r.pages.entries()) {
          if (prog.signal.aborted) break;
          let items = [];
          if (p.f.pdf) items = (await (await p.f.doc.getPage(p.i + 1)).getTextContent()).items;
          if (items.map((it) => it.str || '').join('').replace(/\s+/g, '').length < 10) { // a scan or a photo: OCR
            const doc = !p.f.pdf && p.rot ? await rotatedDoc(p) : p.f.doc;
            items = await ocrPage(await doc.getPage(p.f.pdf ? p.i + 1 : 1), (t) => prog.set(k, todo.length, `Receipt ${st.receipts.indexOf(r) + 1}: ${t}`));
            if (doc !== p.f.doc) doc.destroy(); ocrN++;
          }
          lines.push(...linesOf(items, j + 1));
        }
        if (prog.signal.aborted) break;
        if (r.pages.length === 1) lines.forEach((l) => { l.page = 0; }); // one page: no page to name
        const t = suggestTotal(lines); const d = suggestDate(lines);
        if (!r.ok.amount && !r.amount) { r.sug.amount = t; if (t.value != null) { r.amount = formatNumber(t.value); found++; } }
        if (!r.ok.date && !r.date) { r.sug.date = d.iso ? { ...d, line: d.line } : d; if (d.iso) { r.date = d.text; found++; } }
      }
      prog.done();
      if (!prog.signal.aborted) say(`${todo.length} receipt${todo.length > 1 ? 's' : ''} read${ocrN ? ` (${ocrN} page${ocrN > 1 ? 's' : ''} by OCR)` : ''}: ${found} value${found === 1 ? '' : 's'} suggested. Check each outlined value against its receipt, then Confirm it or type the right one.`);
    } catch (err) { prog.fail(); console.error(err); say(`Could not read the receipts: ${err.message}`); }
    finally { st.busy = false; draw(); }
  };

  // ---------- downloads ----------
  const base = () => ($('#rpName').value.trim() || 'receipt pack').replace(/\.(pdf|xlsx|zip)$/i, '').replace(/[\\/:*?"<>|]/g, '_');
  async function ready() {
    const open = unconfirmed(); if (!open) return true;
    return askBox('Suggestions not confirmed', `${open} suggested value${open > 1 ? 's are' : ' is'} not confirmed. They go into the register as they are. Download anyway?`, { ok: 'Download anyway', cancel: 'Go back and check' });
  }
  async function photoJpeg(p) { // the photo, turned, at most PHOTO_SIDE pixels on its longest side
    const { bitmap } = p.f.doc.image; const k = Math.min(1, PHOTO_SIDE / Math.max(bitmap.width, bitmap.height));
    const w = Math.round(bitmap.width * k); const h = Math.round(bitmap.height * k); const q = p.rot % 180;
    const c = document.createElement('canvas'); c.width = q ? h : w; c.height = q ? w : h;
    const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.translate(c.width / 2, c.height / 2); ctx.rotate((p.rot * Math.PI) / 180); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(bitmap, -w / 2, -h / 2, w, h);
    const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.82)); const W = c.width; const H = c.height; c.width = c.height = 0;
    return { bytes: new Uint8Array(await blob.arrayBuffer()), W, H };
  }
  async function buildPdf(prog) {
    const [, PDFLib] = await loadLibs(); const { PDFDocument, degrees } = PDFLib;
    const out = await PDFDocument.create(); const srcs = new Map(); const all = st.receipts.flatMap((r) => r.pages); let k = 0;
    for (const p of all) {
      if (prog?.signal.aborted) return null;
      prog?.set(k++, all.length, `Page ${k} of ${all.length}`);
      if (p.f.pdf) {
        if (!srcs.has(p.f.id)) srcs.set(p.f.id, await PDFDocument.load(p.f.bytes, { ignoreEncryption: true }));
        const [pg] = await out.copyPages(srcs.get(p.f.id), [p.i]); pg.setRotation(degrees((pg.getRotation().angle + p.rot) % 360)); out.addPage(pg);
      } else { // on an A4 page, turned to suit, inside a margin
        const { bytes, W, H } = await photoJpeg(p); const img = await out.embedJpg(bytes);
        const [pw, ph] = W > H ? [A4[1], A4[0]] : A4; const s = Math.min((pw - 2 * MARGIN) / W, (ph - 2 * MARGIN - 24) / H);
        const pg = out.addPage([pw, ph]); pg.drawImage(img, { x: (pw - W * s) / 2, y: (ph - H * s) / 2 + 12, width: W * s, height: H * s });
      }
    }
    await addPageNumbers(out, PDFLib, { format: 'of', place: 'br', font: 'LINE Seed Sans TH', size: 10 });
    out.setTitle(base()); out.setCreator('TUSU Finance Team Tools: Receipt pack');
    return out.save();
  }
  async function buildXlsx() {
    const XLSX = await xlsx(); const head = ['No.', 'Date (as written)', 'Date', 'Vendor', 'Amount (THB)', 'Pages in the PDF', 'File', 'Note', 'Checked'];
    const rows = [head]; let page = 1; const MONEY = '#,##0.00';
    st.receipts.forEach((r, k) => {
      const first = page; page += r.pages.length; const d = datesIn(r.date)[0]; const v = parseNumber(r.amount);
      const serial = d ? (Date.UTC(...d.iso.split('-').map((x, i) => Number(x) - (i === 1 ? 1 : 0))) - Date.UTC(1899, 11, 30)) / 86400000 : null;
      const checked = ['date', 'amount'].every((key) => !r.sug[key] || r.sug[key].why || r.ok[key]);
      rows.push([k + 1, r.date, serial == null ? '' : { t: 'n', v: serial, z: 'd mmm yyyy' }, r.vendor, v == null ? '' : { t: 'n', v, z: MONEY },
        r.pages.length > 1 ? `${first}-${page - 1}` : String(first), [...new Set(r.pages.map((p) => p.f.name))].join(', '), r.note, checked ? 'Yes' : 'Suggested, not checked']);
    });
    const n = st.receipts.length; const total = st.receipts.reduce((t, r) => t + (parseNumber(r.amount) || 0), 0);
    rows.push(['', '', '', 'Total', { t: 'n', f: `SUM(E2:E${n + 1})`, v: total, z: MONEY }, '', '', '', '']);
    const ws = XLSX.utils.aoa_to_sheet(rows);
    ws['!cols'] = [6, 16, 12, 28, 14, 12, 24, 30, 20].map((w) => ({ wch: w }));
    ws['!autofilter'] = { ref: `A1:I${n + 1}` };
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Register');
    return XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
  }
  const XMIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  async function run(kind) {
    if (st.busy || !st.receipts.length || !await ready()) return;
    st.busy = true; draw();
    const prog = progress($('#rpProg'), { label: 'Making the pack', onCancel: () => say('Stopped. Nothing was downloaded.') });
    try {
      const name = base();
      if (kind === 'xlsx') { download(await buildXlsx(), `${name}.xlsx`, XMIME); prog.done(); say(`${name}.xlsx downloaded.`); return; }
      const pdf = await buildPdf(prog); if (!pdf) return;
      if (kind === 'pdf') { download(pdf, `${name}.pdf`, 'application/pdf'); prog.done(); say(`${name}.pdf downloaded (${(pdf.byteLength / 1048576).toFixed(1)} MB).`); return; }
      const JSZip = await jszip(); const zip = new JSZip();
      zip.file(`${name}.pdf`, pdf); zip.file(`${name}.xlsx`, await buildXlsx());
      download(await zip.generateAsync({ type: 'uint8array' }), `${name}.zip`, 'application/zip'); prog.done();
      say(`${name}.zip downloaded: the evidence PDF and the register.`);
    } catch (err) { prog.fail(); console.error(err); say(`Could not make the pack: ${err.message}`); }
    finally { st.busy = false; draw(); }
  }
  $('#rpBoth').onclick = () => run('zip'); $('#rpPdf').onclick = () => run('pdf'); $('#rpXlsx').onclick = () => run('xlsx');

  draw();
  return { addFiles, isBusy: () => st.busy };
}
