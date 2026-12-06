// Libraries loaded the first time a tool needs them, not with the page. Each URL is fetched once; every caller gets
// the same promise, which resolves to the library's global. The PDF editor keeps its own loaders (pdf-markup.js
// loadLibs, pdf-realtext.js loadFontkit).
const loaded = new Map();

/** Add a <script> for `url` once; resolves when it has run, rejects (and can be tried again) if it fails. */
export function loadScript(url) {
  if (!loaded.has(url)) {
    loaded.set(url, new Promise((res, rej) => {
      const s = document.createElement('script'); s.src = url;
      s.onload = () => res();
      s.onerror = () => { loaded.delete(url); s.remove(); rej(new Error('A part of this tool could not be loaded. Reload the page and try again.')); };
      document.head.append(s);
    }));
  }
  return loaded.get(url);
}

// Pinned copies in vendor/ (SheetJS 0.18.5, Plotly 2.27.0, jsdiff 5.2.0, JSZip 3.10.1), so the site and the desktop
// app work offline.
const vendor = (p) => new URL(`../vendor/${p}`, import.meta.url).href;
const lib = (url, name) => () => (window[name] ? Promise.resolve(window[name]) : loadScript(url).then(() => window[name]));

/** SheetJS: reads Excel and CSV files. */
export const xlsx = lib(vendor('xlsx/xlsx.full.min.js'), 'XLSX');
/** Plotly: draws the charts of Chart from Excel and writes their SVG. */
export const plotly = lib(vendor('plotly/plotly-2.27.0.min.js'), 'Plotly');
/** jsdiff: line and word differences (Compare two versions). */
export const jsdiff = lib(vendor('jsdiff/diff.min.js'), 'Diff');
/** JSZip: reads and writes .docx, .xlsx and .zip files. */
export const jszip = lib(vendor('jszip/jszip.min.js'), 'JSZip');
