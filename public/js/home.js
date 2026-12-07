// Start page: pick a tool by the result it gives. Each card shows a small picture of that result (img/home/, listed
// in img/home/pictures.json); SVG pictures are placed inline so their var(--s1..s3) colours follow the chart colour
// theme. A file dropped (or picked) here opens in the right tool, and drafts saved by the PDF, Word, Excel and
// Markdown editors are listed to continue.
import { currentTheme } from './themes.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// Rows by job; each card: picture id, tool view, name, what goes in and comes out.
const ROWS = [
  ['A chart, a table or a signature', [
    ['chart', 'svgTool', 'Chart (SVG)', 'from an Excel or CSV sheet · for Word, Illustrator, Canva'],
    ['table', 'wordTool', 'Word table', 'from an Excel sheet · .docx, or copy into Word'],
    ['gantt', 'ganttTool', 'Gantt chart', 'from tasks you type, or a sheet · PNG or SVG'],
    ['sign', 'signTool', 'Signature', 'drawn, or from a photo · for Sign, or PNG'],
  ]],
  ['An edited document', [
    ['pdf', 'pdfTool', 'Marked-up PDF', 'text boxes, highlights, edit text'],
    ['image', 'imageTool', 'Marked-up picture', 'PNG or JPG · text, arrows, a signature'],
    ['docx', 'docxTool', 'Word document', 'edit a .docx in its own layout · beta'],
    ['xlsx', 'xlsxTool', 'Excel workbook', 'cells and live formulas · beta'],
    ['md', 'mdTool', 'Text and to-do lists', 'Markdown → .md, Word, PDF'],
  ]],
  ['Text, and one result from many files', [
    ['ocr', 'ocrTool', 'Text from a scan', 'OCR of a PDF or photo · .txt, Word'],
    ['merge', 'mergeTool', 'One PDF', 'merge, order and turn pages'],
    ['rename', 'renameTool', 'Renamed files', 'by rules or a name list · ZIP'],
    ['receipts', 'receiptsTool', 'Receipt pack', 'receipt photos and PDFs · evidence PDF and Excel register'],
  ]],
];
const TOOL_OF = { xlsx: 'Excel', docx: 'Word', md: 'Markdown', pdf: 'PDF', image: 'Image' };

// A picture file from this site, placed inline. Scripts and event attributes are removed all the same.
function inlineSvg(text) {
  const doc = new DOMParser().parseFromString(text, 'image/svg+xml'); const svg = doc.documentElement;
  if (svg.nodeName !== 'svg' || doc.querySelector('parsererror')) return null;
  svg.querySelectorAll('script, foreignObject').forEach((n) => n.remove());
  svg.querySelectorAll('*').forEach((n) => [...n.attributes].forEach((a) => { if (/^on/i.test(a.name) || /javascript:/i.test(a.value)) n.removeAttribute(a.name); }));
  svg.setAttribute('aria-hidden', 'true'); svg.setAttribute('focusable', 'false');
  return document.importNode(svg, true);
}

async function loadPictures(root) {
  let list = {};
  try { list = (await (await fetch('img/home/pictures.json', { cache: 'no-cache' })).json()).pictures || {}; } catch { /* the cards still work without pictures */ }
  await Promise.all([...root.querySelectorAll('.hm-pv[data-pic]')].map(async (box) => {
    const file = list[box.dataset.pic]?.file; if (!file || /[\\/]|\.\./.test(file)) return;
    const url = `img/home/${file}`;
    try {
      if (/\.svg$/i.test(file)) { const svg = inlineSvg(await (await fetch(url)).text()); if (svg) box.replaceChildren(svg); }
      else { const img = new Image(); img.src = url; img.alt = ''; img.decoding = 'async'; await img.decode(); box.replaceChildren(img); }
    } catch { /* missing picture: the card keeps its empty paper */ }
  }));
}

// Drafts kept by the editors: Excel and Word files in IndexedDB (tusu-drafts), Markdown and PDF marks in localStorage.
async function officeDrafts() {
  const db = await new Promise((res) => {
    let q; try { q = indexedDB.open('tusu-drafts', 1); } catch { res(null); return; }
    q.onupgradeneeded = () => q.result.createObjectStore('files'); q.onsuccess = () => res(q.result); q.onerror = () => res(null);
  });
  if (!db) return [];
  return new Promise((res) => {
    const out = []; const tx = db.transaction('files', 'readonly'); const cur = tx.objectStore('files').openCursor();
    cur.onsuccess = () => { const c = cur.result; if (!c) return; const m = /^(xlsx|docx|image):(.+):(\d+)$/.exec(c.key); if (m) out.push({ kind: m[1], name: m[2], key: c.key, at: c.value?.at || 0 }); c.continue(); };
    tx.oncomplete = () => res(out); tx.onerror = () => res(out);
  });
}
function localDrafts() {
  const out = [];
  try {
    const md = JSON.parse(localStorage.getItem('md-drafts-v1') || '{}');
    Object.entries(md).forEach(([name, d]) => out.push({ kind: 'md', name, at: d?.at || 0 }));
    let times = {}; try { times = JSON.parse(localStorage.getItem('markup-draft-times') || '{}'); } catch { /* no dates */ }
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); const m = /^markup-draft:(.+):\d+$/.exec(k); if (m) out.push({ kind: 'pdf', name: m[1], at: +times[k] || 0 }); }
  } catch { /* storage off */ }
  return out;
}
function ago(t) {
  if (!t) return '';
  const d = Math.round((Date.now() - t) / 86400000);
  if (d < 1) { const h = Math.round((Date.now() - t) / 3600000); return h < 1 ? 'just now' : `${h} hour${h > 1 ? 's' : ''} ago`; }
  if (d === 1) return 'yesterday'; if (d < 7) return `${d} days ago`; if (d < 14) return 'last week';
  return new Date(t).toLocaleDateString();
}

/**
 * root: the #homeTool view. open(toolId) shows a tool; openFiles(files) opens files in the right tool;
 * continueDraft(draft) opens a listed draft. Returns { refresh() } to list the drafts again.
 */
export function openHome(root, { open, openFiles, continueDraft }) {
  root.innerHTML = `<div class="hm">
    <div class="hm-top">
      <div><h2 class="hm-title">What do you want to make?</h2><p class="hm-lead">Pick the result. Files stay on this device.</p></div>
      <label class="hm-drop" tabindex="0"><input type="file" id="hmFile" multiple accept=".pdf,.xlsx,.xls,.csv,.docx,.md,.markdown,.txt,.png,.jpg,.jpeg,.heic,.heif" hidden>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V3m-5 5 5-5 5 5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4"/></svg>
        <span class="hm-dl"><b>Drop a file here, or choose one</b><small>PDF, Excel, Word, Markdown or a picture opens in the right tool</small></span></label>
    </div>
    ${ROWS.map(([title, cards], r) => `<h3 class="hm-h">${title}</h3><div class="hm-row hm-r${cards.length}${r === ROWS.length - 1 ? ' hm-last' : ''}">
      ${cards.map(([pic, tool, name, note]) => `<a class="hm-card" href="#${tool.replace(/Tool$/, '')}" data-tool="${tool}"><span class="hm-pv" data-pic="${pic}"></span><b>${name}</b><span class="hm-note">${note}</span></a>`).join('')}
      ${r === ROWS.length - 1 ? '<section class="hm-drafts" aria-labelledby="hmDraftsH"><h3 id="hmDraftsH">Recent drafts</h3><div class="hm-dlist" id="hmDrafts"><p class="hm-muted">Looking for drafts…</p></div></section>' : ''}
    </div>`).join('')}
  </div>`;

  // Picture colours: the chart theme's first three series colours, now and whenever the theme changes.
  const paint = (t) => { (t?.chart || []).slice(0, 3).forEach((c, i) => root.style.setProperty(`--s${i + 1}`, c)); };
  paint(currentTheme()); addEventListener('site-theme', (e) => paint(e.detail));
  loadPictures(root);

  root.querySelectorAll('.hm-card').forEach((a) => a.addEventListener('click', (e) => { e.preventDefault(); open(a.dataset.tool); }));

  // Drop or choose a file.
  const drop = root.querySelector('.hm-drop'); const inp = root.querySelector('#hmFile');
  inp.addEventListener('change', () => { const fs = [...inp.files]; inp.value = ''; if (fs.length) openFiles(fs); });
  drop.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); inp.click(); } });
  const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  root.addEventListener('dragover', (e) => { if (!hasFiles(e)) return; e.preventDefault(); root.classList.add('hm-dragging'); });
  root.addEventListener('dragleave', (e) => { if (!root.contains(e.relatedTarget)) root.classList.remove('hm-dragging'); });
  root.addEventListener('drop', (e) => { root.classList.remove('hm-dragging'); if (!hasFiles(e) || !e.dataTransfer.files.length) return; e.preventDefault(); openFiles([...e.dataTransfer.files]); });

  // Recent drafts: newest first (PDF drafts saved before 1 Dec 2026 have no date and come last); five at most.
  const list = root.querySelector('#hmDrafts');
  async function refresh() {
    const all = [...await officeDrafts().catch(() => []), ...localDrafts()].sort((a, b) => b.at - a.at).slice(0, 5);
    if (!all.length) { list.innerHTML = '<p class="hm-muted">No drafts yet. Drafts you save in PDF markup and the Word, Excel and Markdown editors show here.</p>'; return; }
    list.innerHTML = all.map((d, i) => `<div class="hm-d"><span class="hm-dn" title="${esc(d.name)}">${esc(d.name)}</span><span class="hm-dw">${TOOL_OF[d.kind]}${d.at ? ` · ${ago(d.at)}` : ''}</span><button type="button" class="hm-go" data-i="${i}" aria-label="Continue ${esc(d.name)}${d.kind === 'pdf' ? ': choose the PDF again' : ''}">Continue</button></div>`).join('');
    list.querySelectorAll('.hm-go').forEach((b) => { b.onclick = () => continueDraft(all[+b.dataset.i]); });
  }
  refresh();
  return { refresh };
}
