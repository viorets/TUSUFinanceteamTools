// Signature Creator: draw a signature with a finger, pen or mouse, or clean up a photo or scan of one (paper made
// see-through, ink in one colour), then keep it with "My signatures" (js/signatures.js, this browser only). Kept
// signatures appear under Sign in the PDF and Image editors; they can also be downloaded as PNG or copied.
// Used as its own tool (#sign, openSignCreator) and as a box from Sign in the editors (createSignature).
import { askBox } from './view-tools.js';
import { STAMP_PX, clearPaper, clipboardImage, copyPicture, dropStamp, keepStamp, pasteFailed, pngOf, recentStamps, trimToInk, uid } from './signatures.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const INKS = [['#111827', 'Black', 'ดำ'], ['#1d3f99', 'Blue', 'น้ำเงิน']];
const PENS = [[3, 'Thin', 'เล็ก'], [5, 'Medium', 'กลาง'], [8, 'Thick', 'หนา']];
const W = 1200; const H = 400; // the drawing, in canvas pixels (shown at 3:1, any width)
const PREFS = 'tusu-sign-pad';
const prefs = () => { try { return { ink: INKS[0][0], pen: 5, cut: 215, tint: '', ...JSON.parse(localStorage.getItem(PREFS) || '{}') }; } catch { return { ink: INKS[0][0], pen: 5, cut: 215, tint: '' }; } };
const keepPrefs = (p) => { try { localStorage.setItem(PREFS, JSON.stringify(p)); } catch { /* not kept */ } };

/**
 * The drawing and photo area in `host`. t(en, th) picks the language. Returns
 * { result(): { src, w, h } | null, empty(), clear(), openFile(f), paste(), onChange }.
 */
export function signaturePad(host, { t = (en) => en, say = () => {} } = {}) {
  const p = prefs();
  const seg = (name, list, now, key) => `<span class="sg-seg" role="radiogroup" aria-label="${esc(name)}">${list.map(([v, en, th]) => `<button type="button" role="radio" aria-checked="${String(v) === String(now)}" data-${key}="${v}">${key === 'ink' || key === 'tint' ? `<i class="sg-dot" style="background:${v || 'linear-gradient(135deg,#7c5b3a,#1d3f99)'}"></i>` : ''}${esc(t(en, th))}</button>`).join('')}</span>`;
  host.innerHTML = `
    <div class="sg-modes" role="tablist" aria-label="${esc(t('How to make it', 'วิธีสร้าง'))}">
      <button type="button" role="tab" aria-selected="true" data-mode="draw">${esc(t('Draw', 'วาด'))}</button>
      <button type="button" role="tab" aria-selected="false" data-mode="photo">${esc(t('From a photo', 'จากรูปถ่าย'))}</button>
    </div>
    <div class="sg-pane" data-pane="draw">
      <div class="sg-paper"><canvas class="sg-canvas" width="${W}" height="${H}" role="img" aria-label="${esc(t('Signature drawing area: sign with a finger, an Apple Pencil or the mouse', 'พื้นที่วาดลายเซ็น: เซ็นด้วยนิ้ว ปากกา หรือเมาส์'))}"></canvas>
        <span class="sg-line" aria-hidden="true"></span><span class="sg-x" aria-hidden="true">×</span><p class="sg-hint">${esc(t('Sign here', 'เซ็นตรงนี้'))}</p></div>
      <div class="sg-row">${seg(t('Ink', 'สีหมึก'), INKS, p.ink, 'ink')}${seg(t('Pen', 'ขนาดปากกา'), PENS, p.pen, 'pen')}
        <span class="sg-acts"><button type="button" class="gc-btn gc-quiet" data-act="undo" disabled>${esc(t('Undo stroke', 'ย้อนเส้น'))}</button><button type="button" class="gc-btn gc-quiet" data-act="clear" disabled>${esc(t('Clear', 'ล้าง'))}</button></span></div>
    </div>
    <div class="sg-pane" data-pane="photo" hidden>
      <div class="sg-paper sg-check"><img class="sg-prev" alt="${esc(t('The signature from the photo, paper removed', 'ลายเซ็นจากรูปถ่าย ลบพื้นกระดาษแล้ว'))}" hidden>
        <div class="sg-pempty"><p>${esc(t('A photo or scan of your signature on white paper (PNG or JPG). The paper becomes see-through.', 'รูปถ่ายหรือสแกนลายเซ็นบนกระดาษขาว (PNG หรือ JPG) พื้นกระดาษจะโปร่งใส'))}</p>
          <span><button type="button" class="gc-btn gc-primary" data-act="open">${esc(t('Open a photo…', 'เปิดรูป…'))}</button><button type="button" class="gc-btn" data-act="paste">${esc(t('Paste', 'วาง'))}</button></span></div></div>
      <input type="file" class="sg-file" accept=".png,.jpg,.jpeg,image/png,image/jpeg" hidden>
      <div class="sg-row sg-prow" hidden>
        <label class="sg-cut">${esc(t('Remove paper', 'ลบพื้นกระดาษ'))} <input type="range" min="140" max="250" step="5" value="${p.cut}" data-act="cut"><output>${p.cut}</output></label>
        ${seg(t('Ink', 'สีหมึก'), [['', 'As in the photo', 'ตามรูป'], ...INKS], p.tint, 'tint')}
        <span class="sg-acts"><button type="button" class="gc-btn gc-quiet" data-act="open">${esc(t('Another photo…', 'รูปอื่น…'))}</button><button type="button" class="gc-btn gc-quiet" data-act="paste">${esc(t('Paste', 'วาง'))}</button></span></div>
    </div>`;
  const $ = (s) => host.querySelector(s);
  const cv = $('.sg-canvas'); const ctx = cv.getContext('2d');
  const strokes = []; let cur = null; let mode = 'draw'; let photo = null; let photoName = '';
  const pad = { onChange: () => {} };
  const changed = () => {
    host.classList.toggle('sg-drawn', strokes.length > 0);
    $('[data-act="undo"]').disabled = $('[data-act="clear"]').disabled = !strokes.length;
    pad.onChange();
  };

  // ---------- drawing: smooth strokes; an Apple Pencil's pressure changes the width ----------
  const line = (c, s) => {
    const pts = s.pts; c.strokeStyle = c.fillStyle = s.ink; c.lineCap = c.lineJoin = 'round';
    const wOf = (pt) => s.size * 2 * (s.pressure ? 0.45 + pt[2] * 1.1 : 1); // ×2: canvas pixels per shown pixel, about
    if (pts.length === 1) { c.beginPath(); c.arc(pts[0][0], pts[0][1], wOf(pts[0]) / 2, 0, Math.PI * 2); c.fill(); return; }
    for (let i = 1; i < pts.length; i++) { // each piece from the middle of the last segment to the middle of this one
      const a = pts[i - 1]; const b = pts[i]; const a0 = i > 1 ? pts[i - 2] : a;
      c.beginPath(); c.lineWidth = wOf(b);
      c.moveTo((a0[0] + a[0]) / 2, (a0[1] + a[1]) / 2); c.quadraticCurveTo(a[0], a[1], (a[0] + b[0]) / 2, (a[1] + b[1]) / 2); c.stroke();
    }
    const l = pts.at(-1); const m = pts.at(-2); c.beginPath(); c.lineWidth = wOf(l); c.moveTo((m[0] + l[0]) / 2, (m[1] + l[1]) / 2); c.lineTo(l[0], l[1]); c.stroke();
  };
  const paint = () => { ctx.clearRect(0, 0, W, H); strokes.forEach((s) => line(ctx, s)); if (cur) line(ctx, cur); };
  const at = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * W / r.width, (e.clientY - r.top) * H / r.height, e.pressure || 0.5]; };
  cv.addEventListener('pointerdown', (e) => {
    if (e.button > 0) return; e.preventDefault(); cv.setPointerCapture(e.pointerId);
    const q = prefs(); cur = { ink: q.ink, size: q.pen, pressure: e.pointerType === 'pen', pts: [at(e)], id: e.pointerId }; paint();
  });
  cv.addEventListener('pointermove', (e) => {
    if (!cur || e.pointerId !== cur.id) return;
    (e.getCoalescedEvents?.() || [e]).forEach((x) => { const pt = at(x); const l = cur.pts.at(-1); if (Math.hypot(pt[0] - l[0], pt[1] - l[1]) > 1.5) cur.pts.push(pt); });
    paint();
  });
  const end = (e) => { if (!cur || e.pointerId !== cur.id) return; strokes.push(cur); cur = null; paint(); changed(); };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);
  cv.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false }); // the page does not scroll under the pen (Safari)

  // ---------- from a photo ----------
  const photoOut = () => {
    if (!photo) return null; const q = prefs();
    const c = document.createElement('canvas'); c.width = photo.width; c.height = photo.height;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(photo, 0, 0); clearPaper(x, c.width, c.height, q.cut, q.tint || null);
    return trimToInk(c, 6);
  };
  const showPhoto = () => {
    const c = photoOut(); const img = $('.sg-prev');
    img.hidden = !c; $('.sg-pempty').hidden = !!photo; $('.sg-prow').hidden = !photo;
    if (c) img.src = c.toDataURL('image/png');
    else if (photo) { img.removeAttribute('src'); say(t('Nothing is left: move Remove paper to the left.', 'ไม่เหลือลายเซ็น เลื่อนลบพื้นกระดาษไปทางซ้าย')); }
    pad.onChange();
  };
  pad.openFile = async (f) => {
    if (!/^image\/(png|jpe?g)$/i.test(f.type) && !/\.(png|jpe?g)$/i.test(f.name)) { say(t(`${f.name} is not a PNG or JPG picture.`, `${f.name} ไม่ใช่รูป PNG หรือ JPG`)); return; }
    try {
      const bmp = await createImageBitmap(f); const k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
      c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height); bmp.close?.();
      photo = c; photoName = f.name; setMode('photo'); showPhoto(); say('');
    } catch { say(t(`${f.name} could not be read as a picture.`, `อ่าน ${f.name} เป็นรูปไม่ได้`)); }
  };
  pad.paste = async (e = null) => {
    try { const f = await clipboardImage(e); if (f) await pad.openFile(f); else say(t('There is no picture on the clipboard. Copy the photo first, then paste.', 'ไม่มีรูปในคลิปบอร์ด คัดลอกรูปก่อนแล้วจึงวาง')); } catch (err) { say(pasteFailed(err, t)); }
  };

  // ---------- controls ----------
  function setMode(m) {
    mode = m;
    host.querySelectorAll('[data-mode]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.mode === m)));
    host.querySelectorAll('[data-pane]').forEach((x) => { x.hidden = x.dataset.pane !== m; });
    pad.onChange();
  }
  host.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.mode) { setMode(b.dataset.mode); return; }
    const q = prefs();
    for (const k of ['ink', 'pen', 'tint']) if (k in b.dataset) {
      q[k] = k === 'pen' ? Number(b.dataset[k]) : b.dataset[k]; keepPrefs(q);
      b.parentElement.querySelectorAll('[role="radio"]').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
      if (k === 'tint') showPhoto();
      if (k === 'ink' && strokes.length) { strokes.forEach((s) => { s.ink = q.ink; }); paint(); } // the whole signature in one ink
      return;
    }
    const act = b.dataset.act;
    if (act === 'undo') { strokes.pop(); paint(); changed(); }
    else if (act === 'clear') { strokes.length = 0; paint(); changed(); }
    else if (act === 'open') $('.sg-file').click();
    else if (act === 'paste') pad.paste();
  });
  // Arrow keys move between the choices of a group (radio buttons).
  host.addEventListener('keydown', (e) => {
    const b = e.target.closest('[role="radio"], [role="tab"]'); if (!b || !['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    const all = [...b.parentElement.querySelectorAll('button')]; const n = all[(all.indexOf(b) + (e.key === 'ArrowRight' ? 1 : -1) + all.length) % all.length];
    e.preventDefault(); n.focus(); n.click();
  });
  $('.sg-file').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) pad.openFile(f); };
  const cut = $('[data-act="cut"]');
  cut.oninput = () => { cut.nextElementSibling.value = cut.value; const q = prefs(); q.cut = Number(cut.value); keepPrefs(q); showPhoto(); };
  host.addEventListener('dragover', (e) => { if ([...(e.dataTransfer?.types || [])].includes('Files')) e.preventDefault(); });
  host.addEventListener('drop', (e) => { const f = e.dataTransfer?.files?.[0]; if (!f) return; e.preventDefault(); pad.openFile(f); });

  pad.empty = () => (mode === 'draw' ? !strokes.length : !photo);
  pad.mode = () => mode;
  pad.photoName = () => photoName;
  pad.clear = () => { strokes.length = 0; paint(); changed(); photo = null; photoName = ''; $('.sg-prev').hidden = true; $('.sg-pempty').hidden = false; $('.sg-prow').hidden = true; pad.onChange(); };
  pad.result = () => {
    let c = null;
    if (mode === 'draw') { if (!strokes.length) return null; const d = document.createElement('canvas'); d.width = W; d.height = H; strokes.forEach((s) => line(d.getContext('2d'), s)); c = trimToInk(d, 10); }
    else c = photoOut();
    if (!c) return null;
    const out = { src: c.toDataURL('image/png'), w: c.width, h: c.height }; c.width = c.height = 0; return out;
  };
  return pad;
}

const nameField = (t, id, value) => `<label class="vt-modal-field sg-name" for="${id}">${esc(t('Name', 'ชื่อ'))}<input id="${id}" type="text" maxlength="60" value="${esc(value)}" autocomplete="off"></label>`;
const record = (r, name) => ({ id: uid(), at: Date.now(), mine: true, name: name.trim() || 'Signature', ...r });

/**
 * The Signature Creator in a box, from Sign in the PDF or Image editor. Resolves with the kept record
 * ({ id, src, w, h, name, at, mine }), or null if closed.
 */
export function createSignature({ t = (en) => en } = {}) {
  return new Promise((resolve) => {
    const back = document.createElement('div'); back.className = 'vt-modal-back';
    back.innerHTML = `<div class="vt-modal sg-modal" role="dialog" aria-modal="true" aria-labelledby="sg-m-h">
      <h2 id="sg-m-h">${esc(t('Create a signature', 'สร้างลายเซ็น'))}</h2><div class="sg-host"></div>
      ${nameField(t, 'sg-m-name', t('My signature', 'ลายเซ็นของฉัน'))}
      <p class="sg-say" role="status"></p>
      <p class="sg-note">${esc(t('Kept in this browser only, with your signatures (also in the Signature Creator tool).', 'เก็บไว้ในเบราว์เซอร์นี้เท่านั้น ร่วมกับลายเซ็นอื่นของคุณ (ดูได้ในเครื่องมือสร้างลายเซ็นด้วย)'))}</p>
      <div class="vt-modal-acts"><button type="button" class="vt-modal-btn" data-v="cancel">${esc(t('Cancel', 'ยกเลิก'))}</button><button type="button" class="vt-modal-btn primary" data-v="save" disabled>${esc(t('Save and use', 'บันทึกและใช้'))}</button></div></div>`;
    const say = (m) => { back.querySelector('.sg-say').textContent = m; };
    const pad = signaturePad(back.querySelector('.sg-host'), { t, say });
    const save = back.querySelector('[data-v="save"]');
    pad.onChange = () => { save.disabled = pad.empty(); };
    const before = document.activeElement;
    let open = true;
    const done = (v) => { if (!open) return; open = false; back.remove(); removeEventListener('keydown', key, true); removeEventListener('paste', onPaste, true); before?.focus?.({ preventScroll: true }); resolve(v); };
    const close = async () => { if (pad.empty() || await askBox(t('Discard this signature?', 'ทิ้งลายเซ็นนี้?'), t('It has not been saved.', 'ยังไม่ได้บันทึก'), { ok: t('Discard', 'ทิ้ง'), cancel: t('Keep editing', 'แก้ต่อ'), tone: 'warn' })) done(null); };
    const key = (e) => {
      if (!document.body.contains(back) || document.querySelectorAll('.vt-modal-back').length > 1 && back !== [...document.querySelectorAll('.vt-modal-back')].at(-1)) return; // a question on top answers its own keys
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
      if (e.key === 'Tab') {
        const all = [...back.querySelectorAll('button:not([disabled]), input:not([type="file"])')].filter((x) => x.getClientRects().length); const i = all.indexOf(document.activeElement);
        e.preventDefault(); all[(i + (e.shiftKey ? -1 : 1) + all.length) % all.length].focus();
      }
    };
    const onPaste = (e) => { if (e.target.tagName === 'INPUT') return; if ([...(e.clipboardData?.items || [])].some((it) => /^image\//.test(it.type))) { e.preventDefault(); pad.paste(e); } };
    back.addEventListener('click', async (e) => {
      const b = e.target.closest('[data-v]'); if (!b) return; // no close on the backdrop: a stroke may end there
      if (b.dataset.v === 'cancel') { close(); return; }
      const r = pad.result(); if (!r) { say(t('Draw or open a signature first.', 'วาดหรือเปิดลายเซ็นก่อน')); return; }
      const rec = record(r, back.querySelector('#sg-m-name').value);
      if (!(await keepStamp(rec))) say(t('This browser keeps nothing here (a private window?): it is used now, not kept.', 'เบราว์เซอร์นี้เก็บไว้ไม่ได้ (หน้าต่างส่วนตัว?) ใช้ได้ครั้งนี้แต่ไม่ได้เก็บ'));
      done(rec);
    });
    addEventListener('keydown', key, true); addEventListener('paste', onPaste, true);
    document.body.append(back);
    back.querySelector('[role="tab"]').focus();
  });
}

/** The Signature Creator tool in `root` (#signTool). opts: { download(bytes, name, type), openTool(id) }. */
export function openSignCreator(root, { download, openTool = () => {} }) {
  root.innerHTML = `
    <div class="sidebar bt-side sg-side">
      <h2 class="bt-label sg-h">My signatures</h2>
      <div class="sg-list" id="sgList"></div>
      <p class="help-text">Kept in this browser only: on another device or browser, make or open them again. They appear under <b>Sign</b> in the PDF editor and the Image editor.</p>
      <div class="sg-go"><button type="button" class="gc-btn" id="sgPdf">Sign a PDF</button><button type="button" class="gc-btn" id="sgImg">Sign a picture</button></div>
    </div>
    <div class="main-content bt-main sg-main">
      <div class="bt-top"><div class="gc-bar"><h2 class="gc-h">Create a signature</h2></div>
        <p class="gc-status" id="sgStatus" role="status"></p></div>
      <div class="sg-host" id="sgPad"></div>
      ${nameField((en) => en, 'sgName', 'My signature')}
      <div class="sg-save"><button type="button" class="gc-btn gc-primary" id="sgSave" disabled>Save to my signatures</button>
        <button type="button" class="gc-btn" id="sgDl" disabled>Download PNG</button><button type="button" class="gc-btn" id="sgCopy" disabled>Copy picture</button></div>
      <p class="help-text">The PNG has a see-through background, for Word, Canva, LINE or any PDF app. This is a picture of a signature, not a digital (certificate) signature.</p>
    </div>`;
  const $ = (s) => root.querySelector(s);
  const status = (m) => { $('#sgStatus').textContent = m; };
  const pad = signaturePad($('#sgPad'), { say: status });
  pad.onChange = () => { const none = pad.empty(); ['#sgSave', '#sgDl', '#sgCopy'].forEach((s) => { $(s).disabled = none; }); };
  const fileName = (n) => `${(n || 'signature').replace(/[\\/:*?"<>|]/g, '_').trim() || 'signature'}.png`;
  const dl = async (src, name) => download(await (await pngOf(src)).arrayBuffer(), fileName(name), 'image/png');
  const copy = async (src) => {
    try { await copyPicture(src); status('Copied. Paste it into Word, LINE or Canva, or under Sign in the PDF editor.'); }
    catch (err) { status(err?.message === 'unsupported' ? 'This browser cannot copy pictures. Use Download PNG.' : 'The picture could not be copied. Use Download PNG.'); }
  };

  async function showList() {
    const all = await recentStamps();
    $('#sgList').innerHTML = all.length ? all.map((x) => `<div class="sg-item" data-id="${x.id}"><span class="sg-thumb"><img src="${x.src}" alt=""></span>
      <span class="sg-iname">${esc(x.name)}${x.mine ? '' : ' <small>(added in an editor)</small>'}</span>
      <span class="sg-iacts"><button type="button" class="gc-btn gc-quiet" data-do="dl" aria-label="Download ${esc(x.name)} as PNG">Download</button><button type="button" class="gc-btn gc-quiet" data-do="copy" aria-label="Copy ${esc(x.name)}">Copy</button><button type="button" class="gc-btn gc-quiet sg-del" data-do="del" aria-label="Delete ${esc(x.name)}">Delete</button></span></div>`).join('')
      : '<p class="sg-none">None yet. Draw one, or open a photo of your signature, then Save.</p>';
  }
  $('#sgList').onclick = async (e) => {
    const b = e.target.closest('[data-do]'); if (!b) return;
    const id = b.closest('[data-id]').dataset.id; const x = (await recentStamps()).find((r) => r.id === id); if (!x) return;
    if (b.dataset.do === 'dl') dl(x.src, x.name);
    else if (b.dataset.do === 'copy') copy(x.src);
    else if (await askBox(`Delete ${x.name}?`, 'It is removed from this browser, and from Sign in the editors. A PDF already signed keeps it.', { ok: 'Delete', tone: 'warn' })) { await dropStamp(id); status(`${x.name} deleted.`); }
  };
  addEventListener('tusu-stamps', showList);
  const result = () => { const r = pad.result(); if (!r) status('Draw or open a signature first.'); return r; };
  $('#sgSave').onclick = async () => {
    const r = result(); if (!r) return;
    const rec = record(r, $('#sgName').value);
    if (await keepStamp(rec)) { status(`${rec.name} saved. In the PDF editor, press Sign and tap it. The pad is clear for another.`); pad.clear(); }
    else status('This browser keeps nothing here (a private window?). Use Download PNG instead.');
  };
  $('#sgDl').onclick = () => { const r = result(); if (r) dl(r.src, $('#sgName').value); };
  $('#sgCopy').onclick = () => { const r = result(); if (r) copy(r.src); };
  $('#sgPdf').onclick = () => openTool('pdfTool');
  $('#sgImg').onclick = () => openTool('imageTool');
  // Ctrl/⌘+V while the tool is shown: a picture becomes the photo.
  document.addEventListener('paste', (e) => {
    if (!root.getClientRects().length || e.target.tagName === 'INPUT' || e.target.isContentEditable) return;
    if ([...(e.clipboardData?.items || [])].some((it) => /^image\//.test(it.type))) { e.preventDefault(); pad.paste(e); }
  });
  showList();
  return { pad, STAMP_PX };
}
