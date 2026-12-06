// Finance Team Tools desktop app (Tauri): the bridge between the tools and the computer. index.html loads it only when
// window.__TAURI__ exists, so the website never requests it. Importing it installs, before any tool starts:
//  1. the File System Access pickers (showOpenFilePicker, showSaveFilePicker, showDirectoryPicker) on the app's own
//     dialogs and file commands (src-tauri/src/lib.rs), so Markdown save-in-place, Save as, folders, Find in files and
//     Rename in folder work the same on Windows and Mac;
//  2. every tool's Download (an <a download> of a blob: or data: link) as a native Save As;
//  3. web links in the system browser; a PDF opened to print (Organise PDFs) in the default PDF app;
//  4. on a Mac, print from the editors through a print window (WKWebView ignores print() in a page).
// start() then opens files from Explorer/Finder (right-click, Open with), asks before closing with unsaved changes,
// and checks for updates.

import { noticeBox } from './view-tools.js';

const T = window.__TAURI__;
const invoke = T.core.invoke;
const IS_MAC = /Mac/.test(navigator.platform || '');

const sepOf = (p) => (p.includes('\\') && !p.startsWith('/') ? '\\' : '/');
const baseName = (p) => p.split(/[\\/]/).filter(Boolean).pop() || p;
const dirName = (p) => { const i = Math.max(p.lastIndexOf('\\'), p.lastIndexOf('/')); return i > 0 ? p.slice(0, i) : p; };
const join = (dir, name) => (/[\\/]$/.test(dir) ? dir + name : dir + sepOf(dir) + name);
const samePath = (a, b) => (IS_MAC || sepOf(a) === '\\' ? a.toLowerCase() === b.toLowerCase() : a === b);
let lastDir = null; // Save As opens here: the folder of the last file opened or saved, else Downloads

const MIME = { md: 'text/markdown', markdown: 'text/markdown', txt: 'text/plain', csv: 'text/csv', pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', heic: 'image/heic', svg: 'image/svg+xml',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', xls: 'application/vnd.ms-excel', zip: 'application/zip', html: 'text/html', json: 'application/json' };
const extOf = (n) => (/\.([^.]+)$/.exec(n)?.[1] || '').toLowerCase();
const abort = () => new DOMException('The user aborted a request.', 'AbortError');
const notFound = (n) => new DOMException(`${n} was not found.`, 'NotFoundError');

async function toBytes(data) {
  if (data == null) return new Uint8Array(0);
  if (typeof data === 'string') return new TextEncoder().encode(data);
  if (data instanceof Blob) return new Uint8Array(await data.arrayBuffer());
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (ArrayBuffer.isView(data)) return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  if (typeof data === 'object' && 'data' in data) return toBytes(data.data); // { type: 'write', data }
  throw new TypeError('This data cannot be written to a file.');
}
const writeBytes = (path, bytes) => invoke('write_file', bytes, { headers: { 'x-path': encodeURIComponent(path) } });

// File System Access handles backed by paths.
class PathWritable {
  constructor(path) { this.path = path; this.parts = []; }
  async write(data) { if (data?.type === 'truncate' || data?.type === 'seek') return; this.parts.push(await toBytes(data)); }
  async close() {
    const size = this.parts.reduce((s, p) => s + p.byteLength, 0); const all = new Uint8Array(size); let at = 0;
    for (const p of this.parts) { all.set(p, at); at += p.byteLength; }
    await writeBytes(this.path, all); lastDir = dirName(this.path);
  }
  async abort() { this.parts = []; }
}

export class PathFileHandle {
  constructor(path) { this.kind = 'file'; this.path = path; this.name = baseName(path); }
  async getFile() {
    const [st, buf] = await Promise.all([invoke('stat', { path: this.path }), invoke('read_file', { path: this.path })]);
    return new File([buf], this.name, { type: MIME[extOf(this.name)] || '', lastModified: st.lastModified });
  }
  async createWritable() { return new PathWritable(this.path); }
  async queryPermission() { return 'granted'; }
  async requestPermission() { return 'granted'; }
  async isSameEntry(o) { return !!o && o.kind === this.kind && typeof o.path === 'string' && samePath(o.path, this.path); }
  // move(newName) or move(folderHandle, newName): a real rename (Rename files uses it when it is there).
  async move(a, b) {
    const name = typeof a === 'string' ? a : b; const dir = typeof a === 'string' ? dirName(this.path) : a.path;
    const to = join(dir, name); await invoke('rename', { from: this.path, to }); this.path = to; this.name = baseName(to);
  }
  async remove() { await invoke('remove', { path: this.path }); }
}

export class PathDirHandle {
  constructor(path) { this.kind = 'directory'; this.path = path; this.name = baseName(path); }
  async *entries() {
    for (const e of await invoke('list_dir', { path: this.path })) {
      const p = join(this.path, e.name);
      yield [e.name, e.kind === 'directory' ? new PathDirHandle(p) : new PathFileHandle(p)];
    }
  }
  async *values() { for await (const [, h] of this.entries()) yield h; }
  async *keys() { for await (const [n] of this.entries()) yield n; }
  [Symbol.asyncIterator]() { return this.entries(); }
  async getFileHandle(name, { create = false } = {}) {
    const p = join(this.path, name); let st = null;
    try { st = await invoke('stat', { path: p }); } catch { /* not there */ }
    if (st?.isDir) throw new DOMException(`${name} is a folder.`, 'TypeMismatchError');
    if (!st) { if (!create) throw notFound(name); await writeBytes(p, new Uint8Array(0)); }
    return new PathFileHandle(p);
  }
  async getDirectoryHandle(name, { create = false } = {}) {
    const p = join(this.path, name); let st = null;
    try { st = await invoke('stat', { path: p }); } catch { /* not there */ }
    if (st && !st.isDir) throw new DOMException(`${name} is a file.`, 'TypeMismatchError');
    if (!st) { if (!create) throw notFound(name); await invoke('make_dir', { path: p }); }
    return new PathDirHandle(p);
  }
  async removeEntry(name) { await invoke('remove', { path: join(this.path, name) }); }
  async queryPermission() { return 'granted'; }
  async requestPermission() { return 'granted'; }
  async isSameEntry(o) { return !!o && o.kind === this.kind && typeof o.path === 'string' && samePath(o.path, this.path); }
}

/** A handle kept in IndexedDB comes back as a plain { kind, name, path }: give it its methods again. */
export function revive(h) {
  if (!h || typeof h.path !== 'string' || typeof h.getFile === 'function' || typeof h.values === 'function') return h;
  return h.kind === 'directory' ? new PathDirHandle(h.path) : new PathFileHandle(h.path);
}

// The pickers' `types` ([{ description, accept: { mime: ['.ext'] } }]) as dialog filters.
const filtersOf = (types = []) => types.flatMap((t) => {
  const exts = Object.values(t.accept || {}).flat().map((e) => String(e).replace(/^\./, '')).filter(Boolean);
  return exts.length ? [{ name: t.description || exts.join(', '), extensions: exts }] : [];
});

window.showOpenFilePicker = async (o = {}) => {
  const paths = await invoke('pick_open', { multiple: !!o.multiple, filters: filtersOf(o.types) });
  if (!paths.length) throw abort();
  lastDir = dirName(paths[0]);
  return paths.map((p) => new PathFileHandle(p));
};
window.showSaveFilePicker = async (o = {}) => {
  const p = await invoke('pick_save', { name: o.suggestedName || '', filters: filtersOf(o.types), dir: lastDir });
  if (!p) throw abort();
  lastDir = dirName(p);
  return new PathFileHandle(p);
};
window.showDirectoryPicker = async () => {
  const p = await invoke('pick_folder');
  if (!p) throw abort();
  return new PathDirHandle(p);
};

// A short status message at the bottom of the window.
function say(text, ms = 4000) {
  let el = document.getElementById('deskNote');
  if (!el) {
    el = document.createElement('div'); el.id = 'deskNote'; el.setAttribute('role', 'status');
    el.style.cssText = 'position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:2147483000;max-width:min(560px,calc(100vw - 32px));padding:10px 16px;border-radius:12px;background:var(--surface,#fff);color:var(--ink,#1b4965);border:1px solid var(--border,#d5e3e9);box-shadow:0 8px 24px rgba(0,30,40,.18);font-size:14px;line-height:1.4;pointer-events:none';
    document.body.append(el);
  }
  el.textContent = text; el.hidden = false; clearTimeout(el.timer); if (ms) el.timer = setTimeout(() => { el.hidden = true; }, ms);
}
const clean = (t) => String(t).replace(/[&<>"]/g, '');
// next: what to do now, shown under the system's own message.
const showError = (title, e, next = '') => noticeBox(title, `<p>${clean(e?.message || e)}</p>${next ? `<p>${clean(next)}</p>` : ''}`, [{ v: true, label: 'OK', primary: true }], { tone: 'warn' });

async function saveDownload(href, name) {
  let bytes;
  try { bytes = new Uint8Array(await (await fetch(href)).arrayBuffer()); } catch (e) { showError('The file could not be made', e, 'Choose Download again.'); return; } // read now: tools revoke the link soon
  const ext = extOf(name);
  const filters = ext ? [{ name: ext.toUpperCase(), extensions: [ext] }] : [];
  let path;
  try { path = await invoke('pick_save', { name, filters, dir: lastDir }); } catch (e) { showError('Save As did not open', e); return; }
  if (!path) { say('Not saved'); return; }
  try { await writeBytes(path, bytes); lastDir = dirName(path); say(`Saved ${baseName(path)}`); } catch (e) { showError(`${baseName(path)} was not saved`, e, 'Choose Download again and save it in another folder, such as Documents.'); }
}
const isDownload = (a) => a.hasAttribute('download') && /^(blob|data):/i.test(a.href || '');
const isWeb = (a) => /^(https?|mailto):/i.test(a.href || '') && !(a.href || '').startsWith(location.origin);
const nativeClick = HTMLAnchorElement.prototype.click;
// Tools make a link and call click() on it, often without adding it to the page: catch that here.
HTMLAnchorElement.prototype.click = function click() {
  if (isDownload(this)) { saveDownload(this.href, this.download || 'download'); return; }
  if (isWeb(this)) { invoke('open_external', { url: this.href }).catch((e) => showError('The link did not open', e)); return; }
  return nativeClick.call(this);
};
// Links clicked on the page itself.
document.addEventListener('click', (e) => {
  const a = e.target.closest?.('a[href]'); if (!a || e.defaultPrevented) return;
  if (isDownload(a)) { e.preventDefault(); saveDownload(a.href, a.download || 'download'); return; }
  if (isWeb(a)) { e.preventDefault(); invoke('open_external', { url: a.href }).catch((err) => showError('The link did not open', err)); }
}, true);

// window.open: web pages go to the browser; a blank tab (print a PDF) becomes the default PDF app.
async function openInDefaultApp(url, name = 'Print.pdf') {
  try {
    const blob = await (await fetch(url)).blob();
    const n = extOf(name) ? name : `${name}.${blob.type === 'application/pdf' ? 'pdf' : 'html'}`;
    await invoke('open_temp', new Uint8Array(await blob.arrayBuffer()), { headers: { 'x-name': encodeURIComponent(n) } });
    say(`${n} opened in its own app: print it from there`, 6000);
  } catch (e) { showError('The file did not open', e); }
}
const nativeOpen = window.open.bind(window);
window.open = (url = '', target, features) => {
  const u = String(url || '');
  if (/^(https?|mailto):/i.test(u)) { invoke('open_external', { url: u }).catch((e) => showError('The link did not open', e)); return null; }
  if (/^blob:/i.test(u)) { openInDefaultApp(u); return null; }
  if (!u || u === 'about:blank') {
    // Organise PDFs opens a tab on the tap, then sets its address to the PDF: give it a stand-in that does the same.
    let closed = false;
    const loc = { assign(v) { if (!closed) openInDefaultApp(v); }, replace(v) { if (!closed) openInDefaultApp(v); } };
    Object.defineProperty(loc, 'href', { set(v) { loc.assign(v); }, get() { return 'about:blank'; } });
    return { get closed() { return closed; }, close() { closed = true; }, focus() {}, blur() {}, location: loc, document: document.implementation.createHTMLDocument('') };
  }
  return nativeOpen(url, target, features);
};

// Mac: print through a print window.
if (IS_MAC) {
  const printHtml = (doc) => {
    const html = `<!doctype html>${doc.documentElement.outerHTML}`;
    invoke('print_html', { html, title: doc.title || document.title }).catch((e) => showError('Print did not open', e, 'Choose Print again, or use Download and print the file from its own app.'));
  };
  const patch = (f) => { try { const w = f.contentWindow; if (w && !w.__deskPrint) { w.print = () => printHtml(w.document); w.__deskPrint = true; } } catch { /* another origin */ } };
  const watch = (n) => {
    if (n.nodeType !== 1) return;
    const frames = n.tagName === 'IFRAME' ? [n] : [...n.querySelectorAll('iframe')];
    frames.forEach((f) => { f.addEventListener('load', () => patch(f)); patch(f); });
  };
  new MutationObserver((ms) => ms.forEach((m) => m.addedNodes.forEach(watch))).observe(document.documentElement, { childList: true, subtree: true });
  window.print = () => printHtml(document);
}

let api = null;
const waiting = []; let groupT = 0;
// A multi-select right-click on Windows starts the app once per file: paths that arrive within 300 ms open together.
function queue(paths) {
  if (!paths?.length) return;
  waiting.push(...paths); clearTimeout(groupT); groupT = setTimeout(flush, 300);
}
async function flush() {
  const paths = waiting.splice(0); if (!paths.length || !api) return;
  lastDir = dirName(paths[0]);
  try {
    if (paths.length === 1 && /\.(md|markdown|txt)$/i.test(paths[0])) {
      api.showById('mdTool');
      const m = await api.startTool('mdTool');
      if (m?.openHandle) { await m.openHandle(new PathFileHandle(paths[0]), '', true); return; }
    }
    const files = await Promise.all(paths.map((p) => new PathFileHandle(p).getFile()));
    await api.openFiles(files);
  } catch (e) { showError('The file did not open', e); }
}

// "6 Dec 2026, build 3" from the version 2026.1206.3 (year.monthday.build, set by the release workflow).
function versionLabel(v) {
  const m = /^(\d{4})\.(\d{1,2})(\d{2})\.(\d+)/.exec(v || '');
  if (!m) return v || '';
  const d = new Date(+m[1], +m[2] - 1, +m[3]);
  const day = d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
  return +m[4] ? `${day}, build ${m[4]}` : `${day}, built on this computer`;
}

let checking = false;
async function checkUpdate({ quiet }) {
  const up = T.updater; if (!up?.check || checking) { if (!quiet && !up?.check) say('Updates are not available in this build'); return; }
  checking = true; let installing = false;
  try {
    const u = await up.check();
    if (!u) { if (!quiet) say('Finance Team Tools is up to date'); return; }
    const dirty = api?.isDirty?.();
    const go = await noticeBox('A new version of Finance Team Tools is ready', `<p>Version ${versionLabel(u.version)}. It installs in about a minute, then the app opens again with your drafts, theme and recent files.</p>${dirty ? '<p><b>Some changes are not saved.</b> Save them or keep them as a draft first: Install waits until then.</p>' : ''}`,
      [{ v: false, label: 'Later' }, { v: true, label: 'Install and restart', primary: true }], { none: false });
    if (!go) return;
    if (api?.isDirty?.()) { say('Save your changes or keep them as a draft, then choose Check for updates again.', 7000); return; }
    let got = 0; let total = 0; installing = true;
    await u.downloadAndInstall((ev) => {
      if (ev.event === 'Started') total = ev.data?.contentLength || 0;
      if (ev.event === 'Progress') { got += ev.data?.chunkLength || 0; say(total ? `Downloading the update… ${Math.round((got / total) * 100)}%` : 'Downloading the update…', 0); }
      if (ev.event === 'Finished') say('Installing the update…', 0);
    });
    await T.process?.relaunch?.();
  } catch (e) {
    // Offline, GitHub unreachable or no release yet: silent at launch; the updater's raw text goes to the console.
    console.warn('update check', e);
    if (installing) { say('', 1); showError('The update did not install', 'Finance Team Tools is still on this version. Check the internet connection, then choose Check for updates again.'); }
    else if (!quiet) showError('Could not check for updates', 'Finance Team Tools could not reach the update page. Check the internet connection and try again later. You can keep working on this version.');
  } finally { checking = false; }
}

// The version in the window's title bar, always in view; "Check for updates" under Updates in the Appearance panel.
async function versionRow() {
  let info = { version: '' }; try { info = await invoke('app_info'); } catch { /* old build */ }
  const ver = versionLabel(info.version);
  if (ver) T.window.getCurrentWindow().setTitle(`Finance Team Tools · ${ver}`).catch(() => {});
  const box = document.querySelector('#lookPick .theme-pick'); if (!box || document.getElementById('deskVer')) return;
  const label = document.createElement('span'); label.className = 'pick-label'; label.textContent = 'Updates';
  const row = document.createElement('div'); row.id = 'deskVer';
  row.style.cssText = 'display:grid;gap:8px;justify-items:start;font-size:13px;color:var(--ink-2)';
  row.innerHTML = '<span>The app checks when it opens and every 6 hours.</span><button type="button" class="find-btn" style="width:auto;min-height:44px;padding:0 14px;margin:0">Check for updates</button>';
  row.querySelector('button').onclick = () => checkUpdate({ quiet: false });
  box.append(label, row);
}

// An editor's Full screen (or F11) makes the window itself full screen, title bar hidden; leaving it brings the bar back.
function syncFullScreen() {
  const win = T.window.getCurrentWindow();
  const FULL = '.oe-full, .mk-full';
  let on = false;
  const apply = () => { const now = !!document.querySelector(FULL); if (now !== on) { on = now; win.setFullscreen(on).catch(() => {}); } };
  new MutationObserver(apply).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class'] });
  addEventListener('keydown', async (e) => {
    if (e.key !== 'F11') return; e.preventDefault();
    const full = await win.isFullscreen().catch(() => false);
    if (full && document.querySelector(FULL)) return; // an editor's full screen: its own button or Escape leaves it
    win.setFullscreen(!full).catch(() => {});
  });
}

/**
 * Called by index.html once its functions exist. hooks: { openFiles, showById, startTool, isDirty }.
 */
export async function start(hooks) {
  api = hooks;
  window.__ftDesktop = { revive }; // md-files.js gives remembered handles their methods back
  document.documentElement.classList.add('desktop-app');
  versionRow();
  syncFullScreen();
  try {
    const win = T.window.getCurrentWindow();
    await win.onCloseRequested(async (e) => {
      if (!api.isDirty?.()) return;
      const close = await noticeBox('Changes not saved', '<p>Some changes are not saved or kept as a draft. Close Finance Team Tools anyway?</p>',
        [{ v: false, label: 'Keep working', primary: true }, { v: true, label: 'Close without saving' }], { none: false });
      if (!close) e.preventDefault();
    });
  } catch (e) { console.warn('close check', e); }
  // Files from the system: those that started the app, then any that arrive while it is open.
  try { queue(await invoke('take_opened_files')); } catch (e) { console.warn('opened files', e); }
  try { await T.event.listen('open-files', (e) => queue(e.payload)); } catch (e) { console.warn('open-files', e); }
  // Updates: shortly after launch, then every 6 hours while the app is open.
  setTimeout(() => checkUpdate({ quiet: true }), 8000);
  setInterval(() => checkUpdate({ quiet: true }), 6 * 3600 * 1000);
}
