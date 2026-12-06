// Files in place for the Markdown editor (js/md-edit.js), with the File System Access API: open a file and write
// back to it (Ctrl/⌘+S), open a folder and list its .md and .txt files, and remember recent files and folders in
// IndexedDB (tusu-md-handles). Chrome and Edge only: Safari and the iPad keep drafts and Download (canInPlace false).

export const canInPlace = typeof window !== 'undefined' && typeof window.showOpenFilePicker === 'function' && typeof window.showDirectoryPicker === 'function';
const TYPES = [{ description: 'Markdown or text', accept: { 'text/markdown': ['.md', '.markdown'], 'text/plain': ['.txt'] } }];
export const isTextName = (n) => /\.(md|markdown|txt)$/i.test(n);

/** A handle's file: { name, text, lastModified, handle } (line ends made \n, a leading BOM dropped). */
export async function readHandle(handle) {
  const f = await handle.getFile();
  return { name: f.name, text: (await f.text()).replace(/^﻿/, '').replace(/\r\n?/g, '\n'), lastModified: f.lastModified, size: f.size, handle };
}
/** The file picker; null when the user closes it. */
export async function pickFile() {
  try { const [h] = await window.showOpenFilePicker({ types: TYPES, multiple: false }); return h; } catch (err) { if (err.name === 'AbortError') return null; throw err; }
}
export async function pickSave(name) {
  try { return await window.showSaveFilePicker({ suggestedName: name, types: TYPES }); } catch (err) { if (err.name === 'AbortError') return null; throw err; }
}
export async function pickFolder() {
  try { return await window.showDirectoryPicker({ mode: 'readwrite' }); } catch (err) { if (err.name === 'AbortError') return null; throw err; }
}
/** Read or read-and-write permission; asks the browser when it is not granted yet (a remembered handle). */
export async function allowed(handle, mode = 'readwrite') {
  if (!handle.queryPermission) return true;
  if ((await handle.queryPermission({ mode })) === 'granted') return true;
  try { return (await handle.requestPermission({ mode })) === 'granted'; } catch { return false; }
}
/**
 * Writes text to handle. lastModified: the file's time when it was opened or last saved; when the file on disk is
 * newer, ask() decides (true: overwrite). Resolves the new lastModified, or null when not written.
 */
export async function writeHandle(handle, text, lastModified, ask) {
  if (!(await allowed(handle))) throw new Error('The browser did not allow writing to this file.');
  const now = await handle.getFile().catch(() => null);
  if (now && lastModified && now.lastModified > lastModified && !(await ask(now))) return null;
  const w = await handle.createWritable(); await w.write(text); await w.close();
  return (await handle.getFile()).lastModified;
}
/** A folder's .md, .markdown and .txt files, subfolders too (8 levels): [{ path, name, handle }], sorted by path. */
export async function listFolder(dir) {
  const out = [];
  const walk = async (d, pre, depth) => {
    for await (const h of d.values()) {
      if (h.name.startsWith('.') || h.name === 'node_modules') continue;
      if (h.kind === 'file') { if (isTextName(h.name)) out.push({ path: `${pre}${h.name}`, name: h.name, handle: h }); }
      else if (depth < 8) await walk(h, `${pre}${h.name}/`, depth + 1);
    }
  };
  await walk(dir, '', 0);
  return out.sort((a, b) => a.path.localeCompare(b.path, 'th', { numeric: true }));
}

// ---------- recent files and folders (IndexedDB; a handle can be stored there in Chrome and Edge) ----------
const DB = 'tusu-md-handles'; const MAX = 10;
const db = () => new Promise((res, rej) => { const q = indexedDB.open(DB, 1); q.onupgradeneeded = () => q.result.createObjectStore('recent', { keyPath: 'id' }); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
const tx = async (mode, fn) => { const d = await db(); return new Promise((res, rej) => { const t = d.transaction('recent', mode); const r = fn(t.objectStore('recent')); t.oncomplete = () => res(r?.result); t.onerror = () => rej(t.error); }); };
/** [{ id, kind: 'file'|'folder', name, handle, at }], newest first. In the desktop app a stored handle comes back as
 * plain data (its path), so it gets its methods back (window.__ftDesktop, js/desktop.js). */
const revive = (r) => (window.__ftDesktop ? { ...r, handle: window.__ftDesktop.revive(r.handle) } : r);
export const recent = async () => { try { return ((await tx('readonly', (s) => s.getAll())) || []).map(revive).sort((a, b) => b.at - a.at); } catch { return []; } };
export async function remember(handle, kind) {
  try {
    const all = await recent();
    for (const r of all) if (r.kind === kind && await r.handle.isSameEntry?.(handle)) await tx('readwrite', (s) => s.delete(r.id)); // once each
    await tx('readwrite', (s) => s.put({ id: Math.random().toString(36).slice(2, 10), kind, name: handle.name, handle, at: Date.now() }));
    const now = await recent(); if (now.length > MAX) await tx('readwrite', (s) => now.slice(MAX).forEach((r) => s.delete(r.id)));
  } catch { /* storage off: not remembered */ }
}
export const forget = (id) => tx('readwrite', (s) => s.delete(id)).catch(() => {});
