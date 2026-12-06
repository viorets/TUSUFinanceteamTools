// OCR tool (Phase O): text from scans, photos and screenshots, read on this device with OpenThai 2.2 (js/pdf-ocr.js).
// PDFs open with pdf.js; pictures with imageDoc (js/image-page.js), with no PDF in between. Each page goes through
// pdfToBlocks (js/pdf-text.js) as a one-page document, so paragraphs, lists and tables are built from the OCR lines
// as everywhere else on the site, and each page's text sits beside its picture. The text can be edited; downloads
// read it back with htmlToBlocks (js/md-edit.js), so edits are kept in .txt, .docx and .md alike.
import { loadLibs } from './pdf-markup.js';
import { imageDoc } from './image-page.js';
import { pdfToBlocks, blocksToMd, blocksToText, blocksToDocx } from './pdf-text.js';
import { htmlToBlocks } from './md-edit.js';
import { parseRange } from './pdf-pages.js';
import { actionMenu, askBox, noticeBox, openCard, progress } from './view-tools.js';

const ACCEPT = ['.pdf', '.png', '.jpg', '.jpeg', 'application/pdf', 'image/png', 'image/jpeg'];
const LOW = 0.85; // a line read with less confidence than this gets a light background
const FONTS = ['TH Sarabun New', 'Sarabun', 'LINE Seed Sans TH', 'Angsana New', 'Arial'];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const isPdf = (f) => /\.pdf$/i.test(f.name) || f.type === 'application/pdf';
const plainOf = (runs) => runs.map((r) => r.t).join('').replace(/\s+/g, '');
const ICON = '<svg class="ed-ic" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7V5a1 1 0 0 1 1-1h2M17 4h2a1 1 0 0 1 1 1v2M20 17v2a1 1 0 0 1-1 1h-2M7 20H5a1 1 0 0 1-1-1v-2"/><path d="M8 9h8M8 12h8M8 15h5"/></svg>';

// Blocks -> HTML for the editable text: headings, paragraphs, lists, tables; bold and italic kept. Lines OCR was unsure
// of (low) get class oc-low; words close to a real word but not changed (check: [word, suggestion]) are underlined.
// Each block's element carries data-b, its index in blocks, so a click can outline the block's box on the picture.
function blocksToHtml(blocks, { low = [], check = [] } = {}) {
  const runs = (rs) => rs.map((r) => { let t = esc(r.t).replace(/\n/g, '<br>'); if (r.b) t = `<b>${t}</b>`; if (r.i) t = `<i>${t}</i>`; return t; }).join('');
  const lowOf = (rs) => { const p = plainOf(rs); return p && low.some((l) => l.length > 3 && (p.includes(l) || l.includes(p))) ? ' class="oc-low" title="Read with less certainty: check it"' : ''; };
  let html = ''; let list = null;
  const close = () => { if (list) { html += `</${list}>`; list = null; } };
  for (const [bi, b] of blocks.entries()) {
    const at = b.box ? ` data-b="${bi}"` : '';
    if (b.type === 'li') { const k = b.ordered ? 'ol' : 'ul'; if (list !== k) { close(); html += `<${k}>`; list = k; } html += `<li${at}${lowOf(b.runs)}>${runs(b.runs)}</li>`; continue; }
    close();
    if (b.type === 'h') html += `<h${Math.min(4, b.level + 1)}${at}${lowOf(b.runs)}>${runs(b.runs)}</h${Math.min(4, b.level + 1)}>`;
    else if (b.type === 'table') html += `<table${at}>${b.rows.map((r) => `<tr>${r.map((c) => `<td${lowOf(c || [])}>${runs(c || [])}</td>`).join('')}</tr>`).join('')}</table>`;
    else html += `<p${at}${lowOf(b.runs)}>${runs(b.runs)}</p>`;
  }
  close();
  for (const [w, s] of check) { // underline the first place of each word to check, with its suggestion
    const e = esc(w); const i = html.indexOf(e); if (!w.trim() || i < 0) continue;
    html = `${html.slice(0, i)}<u class="oc-word" title="${s ? `Did OCR mean ${esc(s)}?` : 'Check this word'}">${e}</u>${html.slice(i + e.length)}`;
  }
  return html || '<p class="oc-none">No text was found on this page.</p>';
}

/** The OCR tool in `root` (#ocrTool). opts: { download, jszip, openInMd(name, text), openIn(kind, file) }. */
export function openOcr(root, { download, jszip, openInMd, openIn = null }) {
  root.innerHTML = `<div class="main-content oc-main"><div id="ocBox" class="oc-box"></div></div>`;
  const box = root.querySelector('#ocBox');
  let files = []; let results = []; // results: [{ name, pages: [{ n, pic, el (the text box) }] }]
  let busy = false; let font = FONTS[0]; try { font = localStorage.getItem('oc-font') || font; } catch { /* default */ }
  let every = false; try { every = localStorage.getItem('oc-every') === '1'; } catch { /* default */ }

  const card = () => { files = []; results = []; openCard(box, { icon: ICON, title: 'Read text from a scan or photo (OCR)',
    text: 'Turn scanned PDFs, phone photos and screenshots into text you can edit, then download it as text, Word or Markdown. Thai and English, printed text. Everything is read on this device: nothing is uploaded.',
    accept: ACCEPT, what: 'PDFs and PNG or JPG pictures', multiple: true, limit: 'PDF, PNG or JPG · several files at once · the Thai OCR models (about 8 MB) download the first time only',
    help: 'Printed Thai and English read best. Handwriting is not read. Words OCR is unsure of are underlined, and lines it is unsure of are shaded, so check those first.',
    zone: root, onFiles: (fs) => { files = fs; showSetup(); } }); };
  card();

  function showSetup() {
    const pdfs = files.filter(isPdf).length;
    box.innerHTML = `<div class="oc">
      <div class="oc-bar">
        <p class="oc-files"><b>${files.length === 1 ? esc(files[0].name) : `${files.length} files`}</b>${files.length > 1 ? `<span>${files.map((f) => esc(f.name)).join(' · ')}</span>` : ''}</p>
        ${pdfs ? `<label class="oc-ctl">Pages <input type="text" id="ocPages" placeholder="All" inputmode="numeric" autocomplete="off" title="Pages to read in each PDF, e.g. 1-3, 5. Empty: every page"></label>
        <label class="oc-chk"><input type="checkbox" id="ocEvery"${every ? ' checked' : ''}> Read every page by OCR</label>` : ''}
        <button type="button" class="action-btn" id="ocGo">Read the text</button>
        <button type="button" class="gc-btn" id="ocOther">Other files…</button>
      </div>
      ${pdfs ? '<p class="oc-hint">Pages that already hold good text use it; pages with none, or with damaged Thai, are read by OCR. Tick <b>Read every page by OCR</b> for a PDF whose text is wrong.</p>' : ''}
      <div class="oc-prog" id="ocProg" hidden></div>
      <p class="oc-status" id="ocStatus" role="status"></p>
      <div class="oc-acts" id="ocActs" hidden>
        <button type="button" class="action-btn" id="ocDl">Download…</button>
        <button type="button" class="gc-btn" id="ocCopy">Copy all</button>
        <button type="button" class="gc-btn" id="ocMd">Open in Markdown editor</button>
        ${openIn ? '<button type="button" class="gc-btn" id="ocDocx">Open in Word editor</button>' : ''}
        <label class="oc-ctl">Word font <select id="ocFont">${FONTS.map((f) => `<option${f === font ? ' selected' : ''}>${f}</option>`).join('')}</select></label>
      </div>
      <p class="oc-key" id="ocKey" hidden><span><span class="oc-low">Shaded line</span> check this line first</span><span><u class="oc-word">Wavy underline</u> a word to check (point at it for a suggestion)</span><span>Click a paragraph to outline it on the page</span></p>
      <div class="oc-out" id="ocOut"></div></div>`;
    const $ = (s) => box.querySelector(s);
    $('#ocEvery')?.addEventListener('change', (e) => { every = e.target.checked; try { localStorage.setItem('oc-every', every ? '1' : '0'); } catch { /* not kept */ } });
    $('#ocOther').onclick = async () => { if (!results.length || await askBox('Start again?', 'The text read here, and your edits, will go.', { ok: 'Start again' })) card(); };
    $('#ocGo').onclick = () => read().catch((err) => { say(err.message); console.error(err); });
    $('#ocFont').onchange = (e) => { font = e.target.value; try { localStorage.setItem('oc-font', font); } catch { /* not kept */ } };
    $('#ocDl').onclick = () => actionMenu($('#ocDl'), [['txt', 'Text (.txt)', 'Plain text; tables as tab-separated rows for Excel'], ['docx', 'Word (.docx)', 'Headings, lists and tables'], ['md', 'Markdown (.md)', 'Headings, lists and tables as Markdown']], (v) => save(v).catch((err) => { say(err.message); console.error(err); }));
    $('#ocCopy').onclick = async () => { try { await navigator.clipboard.writeText(blocksToText(allBlocks())); say('All the text copied'); } catch { say('The text could not be copied: this browser did not allow it.'); } };
    $('#ocDocx')?.addEventListener('click', async () => { try { const [name] = baseName(); await openIn('docx', new File([await asFile('docx', allBlocks(), name)], `${name}.docx`, { type: TYPE.docx })); } catch (err) { say(err.message); console.error(err); } });
    $('#ocMd').onclick = () => { const [name] = baseName(); openInMd?.(`${name}.md`, blocksToMd(allBlocks())); };
  }
  const say = (t) => { const s = box.querySelector('#ocStatus'); if (s) s.textContent = t; };

  async function read() {
    if (busy) return; busy = true;
    const $ = (s) => box.querySelector(s); const out = $('#ocOut'); out.innerHTML = ''; results = []; $('#ocActs').hidden = true; $('#ocKey').hidden = true;
    const range = $('#ocPages')?.value || '';
    const prog = progress($('#ocProg'), { label: 'Reading', onCancel: () => say('Stopped. The pages read so far are below.') });
    const { ocrPage, loadOcr } = await import('./pdf-ocr.js');
    let fixed = 0; let total = 0; let ocrPages = 0; const t0 = performance.now();
    try {
      prog.set(0, 0, 'Reading…'); // loadOcr reports loading only when the models are not loaded yet
      await loadOcr((t) => prog.set(0, 0, t));
      for (const [fi, f] of files.entries()) {
        if (prog.signal.aborted) break;
        let doc; const pdf = isPdf(f);
        if (pdf) { const [pdfjs] = await loadLibs(); doc = await pdfjs.getDocument({ data: new Uint8Array(await f.arrayBuffer()) }).promise; }
        else doc = await imageDoc(f);
        const want = pdf ? parseRange(range, doc.numPages) : [0];
        if (!want) { say(`"${range}" is not a page range: use numbers like 1-3, 5.`); break; }
        const res = { name: f.name, pages: [] }; results.push(res);
        const sec = document.createElement('section'); sec.className = 'oc-file'; sec.innerHTML = `<h3>${esc(f.name)}</h3>`; out.append(sec);
        for (const [k, i] of want.entries()) {
          if (prog.signal.aborted) break;
          const n = i + 1; const label = `Page ${k + 1} of ${want.length}${files.length > 1 ? `, file ${fi + 1} of ${files.length}` : ''}`;
          prog.set(k, want.length, `${label}…`);
          const page = await doc.getPage(n); let low = []; let check = [];
          const one = { numPages: 1, getPage: async () => page, getMetadata: () => doc.getMetadata() };
          const r = await pdfToBlocks(one, { boxes: true, ocrAll: !pdf || every, ocr: async (pg) => { const it = await ocrPage(pg, (t) => prog.set(k, want.length, `${label}: ${t}`)); ocrPages++; fixed += it.fixed || 0; check = it.check || []; low = it.filter((x) => x.conf < LOW).map((x) => x.str.replace(/\s+/g, '')); return it; } });
          if (prog.signal.aborted) break; // Cancel stops within one page: this page's reading is dropped
          const pic = await picture(page);
          const el = document.createElement('div'); el.className = 'oc-page';
          el.innerHTML = `<figure class="oc-pic"><div class="oc-img"><img alt="Page ${n} of ${esc(f.name)}" src="${pic}"><span class="oc-mark" hidden></span></div><figcaption>${pdf ? `Page ${n}` : 'Picture'}</figcaption></figure>
            <div class="oc-text" contenteditable="true" spellcheck="false" role="textbox" aria-multiline="true" aria-label="Text of ${pdf ? `page ${n}` : 'the picture'}, ${esc(f.name)}: edit it before downloading">${blocksToHtml(r.blocks, { low, check })}</div>`;
          sec.append(el); res.pages.push({ n, el: el.querySelector('.oc-text') }); total++;
          outline(el, r.blocks);
        }
      }
      prog.done();
      if (total) $('#ocKey').hidden = false;
      if (prog.signal.aborted) { if (total) $('#ocActs').hidden = false; say(`Stopped after ${total} page${total === 1 ? '' : 's'}. The pages read so far are below.`); }
      else if (total) {
        $('#ocActs').hidden = false;
        const s = Math.round((performance.now() - t0) / 100) / 10;
        say(`${total} page${total > 1 ? 's' : ''} read in ${s} s${ocrPages ? ` (${ocrPages} by OCR)` : ''}${fixed ? ` · ${fixed} word${fixed > 1 ? 's' : ''} put right by the Thai word list` : ''}. Check the shaded lines and underlined words first, edit the text, then download.`);
      } else say('No page was read.');
    } finally { busy = false; prog.done(); }
  }

  // Clicking (or moving the caret into) a block outlines its place on the page picture; the outline goes when the
  // text loses focus. A block typed in by hand (no data-b) outlines nothing.
  function outline(el, blocks) {
    const text = el.querySelector('.oc-text'); const mark = el.querySelector('.oc-mark');
    const show = () => {
      const sel = getSelection(); const node = sel?.anchorNode && text.contains(sel.anchorNode) ? sel.anchorNode : null;
      const b = blocks[(node?.nodeType === 1 ? node : node?.parentElement)?.closest('[data-b]')?.dataset.b]?.box;
      if (!b) { mark.hidden = true; return; }
      const pad = 0.006; const pc = (v) => `${(Math.max(0, Math.min(1, v)) * 100).toFixed(2)}%`;
      Object.assign(mark.style, { left: pc(b.x0 - pad), top: pc(b.y0 - pad), width: pc(b.x1 - b.x0 + 2 * pad), height: pc(b.y1 - b.y0 + 2 * pad) });
      mark.hidden = false;
    };
    text.addEventListener('click', show); text.addEventListener('keyup', show);
    text.addEventListener('focusout', () => { mark.hidden = true; });
  }

  // A page as a picture for the left side (about 900 px wide).
  async function picture(page) {
    const v = page.getViewport({ scale: 1 }); const k = Math.min(2, 900 / v.width); const vp = page.getViewport({ scale: k });
    const c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height); const ctx = c.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height); await page.render({ canvasContext: ctx, viewport: vp }).promise;
    const url = c.toDataURL('image/jpeg', 0.85); c.width = c.height = 0; return url;
  }

  // The text as it is now (edits included), per file, as blocks.
  const fileBlocks = (res) => res.pages.flatMap((p) => htmlToBlocks(p.el.innerHTML));
  const allBlocks = () => (results.length === 1 ? fileBlocks(results[0]) : results.flatMap((r) => [{ type: 'h', level: 1, runs: [{ t: r.name }] }, ...fileBlocks(r)]));
  const baseName = () => [results.length === 1 ? results[0].name.replace(/\.[^.]+$/, '') : 'OCR text'];
  const TYPE = { txt: 'text/plain;charset=utf-8', md: 'text/markdown;charset=utf-8', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' };
  async function asFile(fmt, blocks, title) {
    if (fmt === 'txt') return new TextEncoder().encode(`﻿${blocksToText(blocks).replace(/\n/g, '\r\n')}`); // Notepad and Excel read Thai with the mark
    if (fmt === 'md') return new TextEncoder().encode(blocksToMd(blocks));
    return blocksToDocx(blocks, { JSZip: await jszip(), font, size: /^TH |Angsana/.test(font) ? 16 : 12, title });
  }
  // Several files: one file with a heading for each, or a ZIP with one file each. Asked the first time, then kept.
  async function save(fmt) {
    if (!results.length) return;
    if (results.length === 1) { const n = baseName()[0]; download(await asFile(fmt, fileBlocks(results[0]), n), `${n}.${fmt}`, TYPE[fmt]); say(`${n}.${fmt} downloaded`); return; }
    let how = null; try { how = localStorage.getItem('oc-multi'); } catch { /* ask */ }
    if (!how) {
      how = await noticeBox('Several files', '<p>Download the text of every file in one file, with a heading for each, or a ZIP with one file each? This is kept for next time.</p>', [{ v: null, label: 'Cancel' }, { v: 'zip', label: 'A ZIP, one file each' }, { v: 'one', label: 'One file', primary: true }], { none: null });
      if (!how) return; try { localStorage.setItem('oc-multi', how); } catch { /* ask again */ }
    }
    if (how === 'one') { download(await asFile(fmt, allBlocks(), 'OCR text'), `OCR text.${fmt}`, TYPE[fmt]); say(`OCR text.${fmt} downloaded (${results.length} files, one heading each)`); return; }
    const JSZip = await jszip(); const z = new JSZip(); const used = new Set();
    for (const r of results) { let n = r.name.replace(/\.[^.]+$/, ''); while (used.has(n)) n += ' (2)'; used.add(n); z.file(`${n}.${fmt}`, await asFile(fmt, fileBlocks(r), n)); }
    download(await z.generateAsync({ type: 'uint8array' }), `OCR text (${fmt}).zip`, 'application/zip'); say(`A ZIP with ${results.length} .${fmt} files downloaded`);
  }

  return { addFiles: (fs) => { files = fs; showSetup(); }, isBusy: () => busy };
}
