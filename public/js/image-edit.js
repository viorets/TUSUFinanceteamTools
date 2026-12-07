// Image editor (Phase I): mark up a PNG or JPG with the PDF editor's own tools (text boxes, highlights, drawing,
// lines, arrows, rectangles, tables, stamp and sign). The picture is not turned into a PDF: js/image-page.js makes it
// a one-page document that js/pdf-markup.js draws, and the download draws the marks onto the picture's own pixels.
// No OCR and no Edit text here (owner's choice); the OCR tool reads pictures.
import { openPdfEditor } from './pdf-markup.js';
import { imageDoc } from './image-page.js';
import { actionMenu, askBox, helpPop, noticeBox, openCard, toast } from './view-tools.js';

const MAX_BYTES = 50 * 1048576;
// HEIC (iPhone photos): Safari can read it, Chrome cannot; a picture that does not open says how to get a JPG.
const ACCEPT = ['.png', '.jpg', '.jpeg', '.heic', '.heif', 'image/png', 'image/jpeg', 'image/heic', 'image/heif'];
const HEIC = /\.hei[cf]$/i;
const HEIC_HELP = 'This browser cannot open HEIC photos (Safari on an iPad, iPhone or Mac can). To get a JPG: on the iPhone, Settings > Camera > Formats > Most Compatible; or share the photo and choose JPG, or open it in Safari.';
// Copy picture and Share need the browser's support: a picture on the clipboard, and files in the share sheet.
const canCopy = () => typeof ClipboardItem === 'function' && !!navigator.clipboard?.write;
const canShare = () => { try { return !!navigator.canShare?.({ files: [new File([new Uint8Array(1)], 'x.png', { type: 'image/png' })] }); } catch { return false; } };
const two = (n) => String(n).padStart(2, '0');
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const mb = (n) => (n < 102400 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1048576).toFixed(2)} MB`);
const ICON = '<svg class="ed-ic" width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 16-5-5-9 9"/></svg>';
const TIPS = `<ul>
  <li>Tools: text box, highlight (drag a box over the picture), draw, line, arrow, rectangle, table, and <b>Sign</b> for a stamp or signature image. Hold <kbd>Shift</kbd> for straight lines and squares.</li>
  <li>Select a mark to move it, resize it from its corner, change its colour, or delete it. Hold or right-click a mark to copy or duplicate it.</li>
  <li>Zoom with <kbd>Ctrl</kbd> + mouse wheel, a pinch, or − / +. Undo <kbd>Ctrl</kbd>+<kbd>Z</kbd>, redo <kbd>Ctrl</kbd>+<kbd>Y</kbd>.</li>
  <li>Sizes are in points as on a page: a large photo counts as an A4 page on its longer side, so text and lines keep their usual sizes on it.</li>
  <li><b>Download</b>: PNG keeps transparent areas; JPG puts white under them and asks for a quality; PDF is the marked picture on one page. Each is the picture at its own size, with the marks drawn onto it. <b>Copy picture</b> puts it on the clipboard to paste into a chat; on an iPad or iPhone, <b>Share…</b> saves it to Photos or sends it.</li>
  <li>Paste a screenshot (<kbd>Ctrl</kbd>+<kbd>V</kbd>) before a picture is open to mark it up straight away. Drafts keep the picture and the marks on this device.</li>
  <li>To read the text in a picture, use the OCR tool.</li></ul>`;

/** The Image editor in `root` (#imageTool). drafts: { get(key), put(key, v) } (IndexedDB tusu-drafts).
 *  several(files): what to do with 2 or more pictures picked or dropped at once (the page's choice: receipt pack, OCR,
 *  or mark up the first); without it, the first is opened. */
export function openImage(root, { download, drafts, openIn = null, several = null }) {
  root.innerHTML = `<input type="file" id="imgFile" class="ed-file" accept="${ACCEPT.join(',')}" multiple tabindex="-1" aria-hidden="true">
    <div class="main-content ed-main"><div id="imageEditor" class="ed-box"></div><p class="ed-status" id="imageStatus" role="status"></p></div>`;
  const $ = (s) => root.querySelector(s);
  const box = $('#imageEditor'); const input = $('#imgFile');
  const say = (t) => { $('#imageStatus').textContent = t; const fs = box.querySelector('.mk-full'); if (fs && t) toast(fs, t); }; // full screen hides the status line
  let ed = null; let cur = null; // cur: { name, size, type, bytes, key }
  let jpgQ = 92; try { jpgQ = +localStorage.getItem('im-jpg-q') || 92; } catch { /* default */ }

  const card = () => openCard(box, { icon: ICON, title: 'Mark up an image',
    text: 'Add text, highlights, arrows, drawings, tables and a signature to a PNG or JPG, then download it as PNG, JPG or PDF at its own size. The original file is not changed.',
    accept: ACCEPT, what: 'PNG and JPG pictures (and HEIC in Safari)', limit: 'PNG or JPG up to 50 MB · very large photos are made smaller to fit · drafts stay on this device',
    help: 'A screenshot copied to the clipboard opens straight away with Ctrl+V. Hold Shift for straight lines and squares. Zoom with Ctrl + mouse wheel, a pinch, or − / +.',
    multiple: !!several, zone: root, onFiles: (fs) => take(fs) });
  card();
  const take = (fs) => { if (fs.length > 1 && several) several(fs); else if (fs[0]) openFile(fs[0]); };
  input.onchange = () => { const fs = [...input.files]; input.value = ''; take(fs); };
  // A pasted screenshot comes named image.png by the browser: it is named after the time it was pasted instead.
  let pastedAt = 0; document.addEventListener('paste', () => { pastedAt = Date.now(); }, true);
  const pastedName = (f) => { const d = new Date(); return `Screenshot ${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}.${two(d.getMinutes())}.${f.type === 'image/jpeg' ? 'jpg' : 'png'}`; };

  // file: a picked, dropped or pasted picture. fromDraft: a draft's { bytes, type, marks, at } (the start page's Continue).
  async function openFile(file, fromDraft = null) {
    if (!fromDraft && Date.now() - pastedAt < 2000 && /^image\.(png|jpe?g)$/i.test(file.name)) { pastedAt = 0; file = new File([file], pastedName(file), { type: file.type }); }
    if (!fromDraft && !/\.(png|jpe?g|hei[cf])$/i.test(file.name) && !/^image\/(png|jpeg|hei[cf])$/.test(file.type)) { say(`${file.name} is not a PNG or JPG picture.`); return; }
    if (file.size > MAX_BYTES) { say(`${file.name} is over 50 MB: too large for the Image editor.`); return; }
    if (ed?.isDirty() && !await askBox('Marks not saved', 'This picture has marks that are not downloaded or saved as a draft. Open another picture anyway?', { ok: 'Open the picture' })) return;
    const bytes = fromDraft?.bytes || await file.arrayBuffer(); const type = fromDraft?.type || file.type || (/\.png$/i.test(file.name) ? 'image/png' : HEIC.test(file.name) ? 'image/heic' : 'image/jpeg');
    const key = `image:${file.name}:${bytes.byteLength}`;
    let marks = fromDraft?.marks || null; let at = fromDraft?.at || 0;
    if (!fromDraft) {
      const d = await drafts.get(key);
      if (d?.marks?.length && await askBox('A draft is on this device', `A draft of ${file.name} saved on ${new Date(d.at).toLocaleString()} is on this device.`, { ok: 'Open the draft', cancel: 'Open the picture without it' })) { marks = d.marks; at = d.at; }
    }
    say(`Opening ${file.name} (${mb(bytes.byteLength)})…`);
    try {
      const doc = await imageDoc(new Blob([bytes], { type }));
      ed = await openPdfEditor(box, { doc, kind: 'image', name: file.name, draft: marks, onStatus: say, maxBytes: MAX_BYTES });
      cur = { name: file.name, size: bytes.byteLength, type, bytes, key };
      const { width: w, height: h, note } = doc.image;
      say(`${file.name} · ${w.toLocaleString()} × ${h.toLocaleString()} pixels · ${mb(bytes.byteLength)}${marks ? ' · draft restored' : ''}`);
      bind();
      if (note) noticeBox('This photo was made smaller', `<p>${esc(note)}</p><p>iPad Safari cannot draw a larger picture. The download is this smaller size.</p>`, [{ v: true, label: 'OK', primary: true }]);
    } catch (err) {
      ed = null; cur = null; card();
      if (HEIC.test(file.name) || /hei[cf]/.test(type)) { say(HEIC_HELP); noticeBox(`${file.name} cannot be opened here`, `<p>${esc(HEIC_HELP)}</p>`, [{ v: true, label: 'OK', primary: true }], { tone: 'warn' }); return; }
      say(err.message); console.error(err);
    }
  }

  // The bar's icons: Open, Save draft, Download (a menu: the type the picture came in as first), Tips.
  function bind() {
    const on = (id, fn) => { const b = box.querySelector(`#${id}`); if (b) b.onclick = fn; };
    on('mk-open', () => input.click());
    on('mk-draft', saveDraft);
    const h = box.querySelector('#mk-help'); if (h) helpPop(h, TIPS);
    const dl = box.querySelector('#mk-dl'); if (!dl) return;
    dl.title = 'Download the marked picture'; dl.setAttribute('aria-label', 'Download the marked picture');
    dl.onclick = () => {
      const png = ['png', 'PNG (.png)', 'Keeps transparent areas']; const jpg = ['jpg', 'JPG (.jpg)', `White under transparent areas · quality ${jpgQ}%`];
      const items = cur.type === 'image/png' ? [png, jpg] : [jpg, png];
      const more = [...(canCopy() ? [['copy', 'Copy picture', 'To paste into a chat or a document (PNG)']] : []), ...(canShare() ? [['share', 'Share…', 'Send it to another app; on an iPad or iPhone, Save Image puts it in Photos']] : [])];
      actionMenu(dl, [...items, ['pdf', 'PDF (.pdf)', 'The marked picture on one page'], ...(openIn ? [['pdfedit', 'Open in PDF editor', 'The marked picture as a PDF page, to add more pages or sign']] : []), ...more], (v) => saveAs(v).catch((err) => { say(err.message); console.error(err); }));
    };
  }

  async function saveDraft() {
    if (!ed) return;
    try {
      const at = Date.now(); await drafts.put(cur.key, { bytes: cur.bytes, type: cur.type, name: cur.name, marks: ed.marks(), at });
      ed.clean(); say(`Draft saved on this device (${ed.marks().length} marks). It is listed on the start page.`);
    } catch (err) { say(`Could not save the draft: ${err.message}`); }
  }

  async function saveAs(fmt) {
    const base = `${cur.name.replace(/\.[^.]+$/, '')}-edited`;
    if (fmt === 'copy') { // the clipboard is written in the tap itself (Safari needs that); the picture follows
      say('Copying the picture…');
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': ed.exportImage('image/png') })]);
      say('Picture copied: paste it into a chat or a document'); return;
    }
    if (fmt === 'share') { // the file is made first; the share sheet opens from a tap of its own
      say('Making the picture…'); const png = cur.type === 'image/png';
      const b = await ed.exportImage(png ? 'image/png' : 'image/jpeg', jpgQ / 100);
      const f = new File([b], `${base}.${png ? 'png' : 'jpg'}`, { type: b.type });
      say(`${f.name} is ready (${mb(b.size)})`);
      if (!await noticeBox('Share the picture', `<p>${esc(f.name)} is ready. Share opens the share sheet: <b>Save Image</b> puts it in Photos; or send it to a chat or another app.</p>`, [{ v: false, label: 'Cancel' }, { v: true, label: 'Share…', primary: true }], { none: false })) return;
      try { await navigator.share({ files: [f] }); say(`${f.name} shared`); } catch (err) { if (err.name !== 'AbortError') throw err; }
      return;
    }
    if (fmt === 'jpg') {
      let q = jpgQ;
      const ask = noticeBox('Download as JPG', `<p>Higher quality keeps more detail and makes a larger file. Transparent areas become white.</p>
        <label class="im-q"><span>Quality</span><input type="range" id="imQ" min="50" max="100" step="1" value="${jpgQ}"><output id="imQv">${jpgQ}%</output></label>`,
      [{ v: false, label: 'Cancel' }, { v: true, label: 'Download', primary: true }], { none: false });
      const r = document.querySelector('#imQ'); r?.addEventListener('input', () => { q = +r.value; document.querySelector('#imQv').textContent = `${q}%`; });
      if (!await ask) return;
      jpgQ = q; try { localStorage.setItem('im-jpg-q', String(q)); } catch { /* not kept */ }
      say('Making the JPG…'); const b = await ed.exportImage('image/jpeg', q / 100);
      download(new Uint8Array(await b.arrayBuffer()), `${base}.jpg`, 'image/jpeg'); say(`${base}.jpg downloaded (${mb(b.size)}, quality ${q}%)`); return;
    }
    if (fmt === 'pdfedit') { say('Making the PDF…'); const out = await ed.exportImagePdf(); await openIn('pdf', new File([out], `${base}.pdf`, { type: 'application/pdf' })); return; }
    if (fmt === 'pdf') { say('Making the PDF…'); const out = await ed.exportImagePdf(); download(out, `${base}.pdf`, 'application/pdf'); say(`${base}.pdf downloaded (${mb(out.byteLength)})`); return; }
    say('Making the PNG…'); const b = await ed.exportImage('image/png');
    download(new Uint8Array(await b.arrayBuffer()), `${base}.png`, 'image/png'); say(`${base}.png downloaded (${mb(b.size)})`);
  }

  return {
    openFile,
    isDirty: () => !!ed?.isDirty(),
    // The start page's Continue: the draft holds the picture itself, so it opens without choosing the file again.
    async openDraft(key, name) {
      const d = await drafts.get(key);
      if (!d) { say(`The draft of ${name} is no longer on this device.`); return; }
      await openFile(new File([d.bytes], d.name || name, { type: d.type }), d);
    },
    editor: () => ed,
  };
}
