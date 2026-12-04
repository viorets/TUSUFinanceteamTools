// Outline of the Markdown editor (js/md-edit.js): the headings of the formatted page at the side. Click one to go
// to it in the text and on the page; fold a section to hide it on the page and its sub-headings in the outline.
// The headings come from the page itself (each top-level block carries data-s, its place in the text), so headings
// underlined with === or --- count and a # inside code does not.

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const CHEV = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';

/** The page's headings: [{ el, level, text, s (offset in the text), key }]; key stays the same while the text is edited elsewhere. */
export function pageHeadings(doc) {
  const seen = new Map();
  return [...doc.children].filter((el) => /^H[1-6]$/.test(el.tagName) && el.dataset.s != null).map((el) => {
    const level = +el.tagName[1]; const text = el.textContent.trim(); const k = `${level}|${text}`; const n = (seen.get(k) || 0) + 1; seen.set(k, n);
    return { el, level, text, s: +el.dataset.s, key: `${k}|${n}` };
  });
}

// Folded headings are kept in this browser for each file (localStorage md-fold: { file: [key, …] }, the last 30 files).
const FOLD = 'md-fold';
const readFolds = () => { try { return JSON.parse(localStorage.getItem(FOLD) || '{}'); } catch { return {}; } };

/** The Outline panel in `el`. api: { doc, goTo(offset, el), file() (the open file's name) }. Returns { draw() } (call it after the page is drawn). */
export function mountOutline(el, api) {
  let folded = new Set(); let file = null;
  const keepFolds = () => {
    const all = readFolds(); delete all[file]; if (folded.size) all[file] = [...folded];
    const names = Object.keys(all); names.slice(0, Math.max(0, names.length - 30)).forEach((n) => delete all[n]);
    try { localStorage.setItem(FOLD, JSON.stringify(all)); } catch { /* not kept */ }
  };
  const style = document.createElement('style'); document.head.append(style);
  el.innerHTML = '<p class="md-sp-sum" id="mdOutSum"></p><ul class="md-out" id="mdOutList" role="tree" aria-label="Headings"></ul>';
  const list = el.querySelector('#mdOutList'); let hs = [];
  function draw() {
    hs = pageHeadings(api.doc);
    const f = api.file?.() ?? ''; if (f !== file) { file = f; folded = new Set(readFolds()[f] || []); } // another file: its own folds
    if (hs.length) [...folded].forEach((k) => { if (!hs.some((h) => h.key === k)) folded.delete(k); }); // a heading renamed or removed
    // the page: blocks under a folded heading, up to the next heading of the same or a higher level, are hidden
    const hide = []; let fold = null;
    [...api.doc.children].forEach((b) => {
      const h = hs.find((x) => x.el === b);
      if (h && fold && h.level <= fold.level) fold = null;
      if (fold) { if (b.dataset.s != null) hide.push(b.dataset.s); return; }
      if (h && folded.has(h.key)) fold = h;
    });
    style.textContent = hide.length ? `${hide.map((s) => `.md-doc > [data-s="${s}"]`).join(',\n')} { display: none; }` : '';
    el.querySelector('#mdOutSum').textContent = hs.length ? '' : 'No headings yet. Lines that start with # become headings here.';
    // the outline: sub-headings of a folded heading are hidden too
    let under = null; const min = Math.min(...hs.map((h) => h.level));
    list.innerHTML = hs.map((h, i) => {
      if (under && h.level <= under.level) under = null;
      const hidden = !!under; const kids = hs[i + 1] && hs[i + 1].level > h.level; const has = kids || (() => { let b = h.el.nextElementSibling; while (b && !/^H[1-6]$/.test(b.tagName)) { if (b.dataset.s != null) return true; b = b.nextElementSibling; } return false; })();
      const isF = folded.has(h.key); if (!under && isF) under = h;
      return `<li role="treeitem" aria-level="${h.level - min + 1}"${has ? ` aria-expanded="${!isF}"` : ''} style="--l:${h.level - min}"${hidden ? ' hidden' : ''}>${has ? `<button type="button" class="md-out-f" data-f="${i}" aria-label="${isF ? 'Unfold' : 'Fold'} ${esc(h.text)}" title="${isF ? 'Show this section' : 'Fold this section on the page'}">${CHEV}</button>` : '<span class="md-out-sp"></span>'}<button type="button" class="md-out-h" data-h="${i}">${esc(h.text || '(empty heading)')}</button></li>`;
    }).join('');
  }
  list.addEventListener('click', (e) => {
    const f = e.target.closest('[data-f]'); if (f) { const h = hs[+f.dataset.f]; if (folded.has(h.key)) folded.delete(h.key); else folded.add(h.key); keepFolds(); draw(); list.querySelector(`[data-f="${f.dataset.f}"]`)?.focus(); return; }
    const b = e.target.closest('[data-h]'); if (b) { const h = hs[+b.dataset.h]; if (folded.size) { /* a heading inside a folded section opens it */ let p = null; hs.slice(0, +b.dataset.h).forEach((x) => { if (x.level < h.level) p = x; }); if (p && folded.has(p.key)) { folded.delete(p.key); keepFolds(); draw(); } } api.goTo(h.s, h.el); }
  });
  list.addEventListener('keydown', (e) => { // up and down between headings
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const all = [...list.querySelectorAll('li:not([hidden]) .md-out-h')]; const i = all.indexOf(document.activeElement); if (i < 0) return;
    e.preventDefault(); all[Math.max(0, Math.min(all.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))].focus();
  });
  return { draw, unfoldAll: () => { folded.clear(); keepFolds(); draw(); } };
}
